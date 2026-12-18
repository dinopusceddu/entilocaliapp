import ExcelJS, { type CellValue, type Worksheet } from 'exceljs';
import type { FundData, NormativeData } from '../domain';
import { monetaryLocaleDecimal, parseMonetaryValue } from '../domain/monetaryBoundary';
import type {
  PdfScalarProposal,
  PdfTableRowProposal,
} from '../schemas/fondo2027PdfExtractionSchemas';
import { buildFieldIndex } from './fondo2027PdfCatalog';
import {
  makeFundWorkbook2027,
  readFundWorkbook2027,
  type FundWorkbookImport,
} from './fundWorkbook2027';
import type { WorkbookField } from './fundWorkbook2027Catalog';

export interface EditableScalarProposal extends PdfScalarProposal {
  id: string;
  included: boolean;
  fieldLabel: string;
  fieldKind: WorkbookField['kind'];
  options?: Record<string, string>;
}

export interface EditableTableRowProposal extends PdfTableRowProposal {
  id: string;
  included: boolean;
}

export interface FillWorkbookParams {
  baseFundData: FundData;
  includeBaseDataInFile: boolean;
  normativeData: NormativeData;
  entityName: string;
  scalars: EditableScalarProposal[];
  tableRows: EditableTableRowProposal[];
}

export interface FillWorkbookResult {
  ok: boolean;
  buffer?: ArrayBuffer;
  previewImport?: FundWorkbookImport;
  errors: string[];
  proposalErrors: Record<string, string>;
  appliedCount: number;
}

function isBlankCellValue(v: CellValue): boolean {
  return v == null || (typeof v === 'string' && v.trim() === '');
}

function normalizeCellForField(
  rawValue: string | number | boolean,
  field: WorkbookField
): string | number {
  const str = String(rawValue).trim();
  if (!str) {
    throw new Error('Valore vuoto.');
  }
  if (str.toUpperCase() === '#SVUOTA') {
    throw new Error('Il marcatore #SVUOTA non è consentito dalla compilazione automatica.');
  }

  switch (field.kind) {
    case 'boolean': {
      if (typeof rawValue === 'boolean') return rawValue ? 'Sì' : 'No';
      const lower = str.toLowerCase();
      if (['sì', 'si', 'true', '1'].includes(lower)) return 'Sì';
      if (['no', 'false', '0'].includes(lower)) return 'No';
      throw new Error('Valore booleano non valido: indicare Sì oppure No.');
    }
    case 'money': {
      const normalized = monetaryLocaleDecimal(rawValue);
      const parsed = parseMonetaryValue(normalized, field.monetaryPolicy, field.path);
      if (parsed.status === 'MISSING') throw new Error('Importo mancante.');
      if (parsed.status === 'INVALID') throw new Error(parsed.issue.message);
      return parsed.value;
    }
    case 'number': {
      const normalized = monetaryLocaleDecimal(rawValue);
      if (typeof normalized === 'boolean') {
        throw new Error('Inserire un numero valido.');
      }
      if (typeof normalized === 'string' && !/^[+-]?\d+(?:\.\d+)?$/.test(normalized)) {
        throw new Error('Inserire un numero valido.');
      }
      const num = Number(normalized);
      if (!Number.isFinite(num)) {
        throw new Error('Inserire un numero valido.');
      }
      const checked = field.schema.safeParse(num);
      if (!checked.success) {
        throw new Error(checked.error.issues[0]?.message ?? 'Numero non compatibile con il campo.');
      }
      return num;
    }
    case 'choice': {
      const lower = str.toLocaleLowerCase('it-IT');
      const matched = Object.entries(field.options ?? {}).find(
        ([code, label]) =>
          code.toLocaleLowerCase('it-IT') === lower ||
          label.toLocaleLowerCase('it-IT') === lower
      );
      if (!matched) {
        const allowed = Object.values(field.options ?? {}).join(', ');
        throw new Error(
          `Valore non ammesso («${str}»). Valori ammessi: ${allowed || 'nessuno'}.`
        );
      }
      return matched[1];
    }
    case 'text':
    default: {
      const checked = field.schema.safeParse(str);
      if (!checked.success) {
        throw new Error(checked.error.issues[0]?.message ?? 'Testo non compatibile con il campo.');
      }
      return str;
    }
  }
}

function findScalarRowInWorkbook(
  workbook: ExcelJS.Workbook,
  preferredSheet: string,
  path: string
): { sheet: Worksheet; rowNumber: number } | undefined {
  const candidates: Worksheet[] = [];
  const preferred = workbook.getWorksheet(preferredSheet);
  if (preferred) candidates.push(preferred);
  workbook.eachSheet((ws) => {
    if (ws !== preferred && ws.name !== 'Istruzioni') candidates.push(ws);
  });

  for (const ws of candidates) {
    if (ws.getCell('A1').value !== 'Voce di costituzione o riscontro') continue;
    for (let r = 2; r <= ws.rowCount; r++) {
      if (ws.getRow(r).getCell(4).value === path) {
        return { sheet: ws, rowNumber: r };
      }
    }
  }
  return undefined;
}

function findTableSheetInWorkbook(
  workbook: ExcelJS.Workbook,
  preferredSheet: string,
  tablePath: string
): Worksheet | undefined {
  const preferred = workbook.getWorksheet(preferredSheet);
  if (preferred && preferred.getCell('A2').value === tablePath) return preferred;
  for (const ws of workbook.worksheets) {
    if (ws.getCell('A1').value === 'Riferimento riga' && ws.getCell('A2').value === tablePath) {
      return ws;
    }
  }
  return undefined;
}

function findFirstEmptyTableRow(ws: Worksheet, columnCount: number): number {
  for (let r = 4; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    let emptyRow = true;
    for (let c = 1; c <= columnCount; c++) {
      if (!isBlankCellValue(row.getCell(c).value)) {
        emptyRow = false;
        break;
      }
    }
    if (emptyRow) return r;
  }
  return Math.max(4, ws.rowCount + 1);
}

export async function buildAndValidateFilledWorkbook2027(
  params: FillWorkbookParams
): Promise<FillWorkbookResult> {
  const index = buildFieldIndex(params.normativeData);
  const templateBuffer = await makeFundWorkbook2027(
    params.includeBaseDataInFile ? params.baseFundData : undefined,
    params.normativeData,
    params.entityName
  );

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(templateBuffer);

  const errors: string[] = [];
  const proposalErrors: Record<string, string> = {};
  let appliedCount = 0;

  // 1. Applica proposte scalari selezionate
  for (const proposal of params.scalars) {
    if (!proposal.included) continue;
    const pid = proposal.id;
    const fieldEntry = index.scalarByPath.get(proposal.path);
    if (!fieldEntry) {
      const msg = `Campo sconosciuto: ${proposal.path}`;
      errors.push(msg);
      proposalErrors[pid] = msg;
      continue;
    }

    let normalizedValue: string | number;
    try {
      normalizedValue = normalizeCellForField(proposal.value, fieldEntry.field);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Valore non valido.';
      errors.push(`${fieldEntry.field.label}: ${msg}`);
      proposalErrors[pid] = msg;
      continue;
    }

    const loc = findScalarRowInWorkbook(workbook, proposal.sheet || fieldEntry.sheet, proposal.path);
    if (!loc) {
      const msg = `Riga per «${fieldEntry.field.label}» non trovata nel modello Excel.`;
      errors.push(msg);
      proposalErrors[pid] = msg;
      continue;
    }

    loc.sheet.getRow(loc.rowNumber).getCell(2).value = normalizedValue;
    appliedCount++;
  }

  // 2. Applica proposte tabellari selezionate
  for (const rowProposal of params.tableRows) {
    if (!rowProposal.included) continue;
    const pid = rowProposal.id;
    const tableEntry = index.tableByPath.get(rowProposal.tablePath);
    if (!tableEntry) {
      const msg = `Tabella sconosciuta: ${rowProposal.tablePath}`;
      errors.push(msg);
      proposalErrors[pid] = msg;
      continue;
    }

    const ws = findTableSheetInWorkbook(workbook, rowProposal.sheet || tableEntry.sheet, rowProposal.tablePath);
    if (!ws) {
      const msg = `Foglio tabellare «${tableEntry.sheet}» non trovato nel modello Excel.`;
      errors.push(msg);
      proposalErrors[pid] = msg;
      continue;
    }

    const headerPathRow = ws.getRow(2);
    const totalCols = headerPathRow.cellCount;
    const targetRowNumber = findFirstEmptyTableRow(ws, totalCols);
    const targetRow = ws.getRow(targetRowNumber);
    targetRow.getCell(1).value = null;
    targetRow.getCell(2).value = null;

    let rowHasCellError = false;
    let rowCellCount = 0;

    for (let col = 3; col <= totalCols; col++) {
      const colPath = String(headerPathRow.getCell(col).value ?? '');
      if (!colPath) continue;
      const shortCol = colPath.split('.*.').pop() ?? colPath;
      const rawCellVal =
        rowProposal.valuesByPath[colPath] ?? rowProposal.valuesByPath[shortCol];
      if (rawCellVal === undefined || String(rawCellVal).trim() === '') continue;

      const fieldSpec = tableEntry.columnByPath.get(colPath);
      if (!fieldSpec) continue;

      try {
        targetRow.getCell(col).value = normalizeCellForField(rawCellVal, fieldSpec);
        rowCellCount++;
      } catch (e) {
        const msg = `${fieldSpec.label}: ${e instanceof Error ? e.message : 'Valore non valido.'}`;
        errors.push(`${tableEntry.sheet} · ${msg}`);
        proposalErrors[pid] = msg;
        rowHasCellError = true;
        break;
      }
    }

    if (!rowHasCellError && rowCellCount > 0) {
      appliedCount++;
    }
  }

  if (errors.length > 0) {
    return {
      ok: false,
      errors,
      proposalErrors,
      appliedCount,
    };
  }

  if (appliedCount === 0) {
    return {
      ok: false,
      errors: ['Seleziona almeno una voce o riga da applicare al modello Excel.'],
      proposalErrors: {},
      appliedCount: 0,
    };
  }

  const outBuffer = (await workbook.xlsx.writeBuffer()) as ArrayBuffer;

  // 3. Dry-run obbligatorio tramite l'importatore ufficiale dell'app
  try {
    const previewImport = await readFundWorkbook2027(
      outBuffer,
      params.baseFundData,
      params.normativeData,
      params.entityName
    );
    return {
      ok: true,
      buffer: outBuffer,
      previewImport,
      errors: [],
      proposalErrors: {},
      appliedCount,
    };
  } catch (e) {
    const rawMsg = e instanceof Error ? e.message : String(e);
    const lines = rawMsg.split('\n').filter(Boolean);
    return {
      ok: false,
      buffer: outBuffer,
      errors: lines,
      proposalErrors,
      appliedCount,
    };
  }
}

export async function downloadFilledWorkbook2027(
  buffer: ArrayBuffer,
  entityName = '',
  sourceTag = 'da-pdf'
): Promise<void> {
  const { saveAs } = await import('file-saver');
  const slug = entityName
    ? entityName.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
    : 'ente';
  const dateStr = new Date().toISOString().slice(0, 10);
  saveAs(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    `Fondo-risorse-decentrate-2027-${sourceTag}-${slug}-${dateStr}.xlsx`
  );
}
