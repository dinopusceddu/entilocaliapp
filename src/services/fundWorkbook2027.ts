import ExcelJS, { type Cell, type CellValue, type Worksheet } from 'exceljs';
import type { FundData, NormativeData } from '../domain';
import { monetaryLocaleDecimal, parseMonetaryValue } from '../domain/monetaryBoundary';
import { FundDataSchema } from '../schemas/fundDataSchemas';
import { actsSheet, collectionCatalog, secondaryReference, buildFundWorkbook2027Catalog, type WorkbookField } from './fundWorkbook2027Catalog';

const signature = 'FONDO-RISORSE-DECENTRATE-2027/1';
const instructions = 'Istruzioni';
const filename = 'Fondo-risorse-decentrate-2027';
const empty = '#SVUOTA';
const remove = 'Elimina';
const maxRows = 10_000;
const allocationSourceLabels: Record<string, string> = {
  stable: 'Stabile corrente libera', variable: 'Variabile corrente libera',
  priority: 'Stabile prioritaria · art. 37, comma 3, lett. a)',
};
const sourcePath = 'annualData.riparto2027.rows.*.source';
const legacyChoiceLabels: Record<string, string> = { OTHER: 'other' };
const essentialSheets = [
  'Dati generali e vincoli', 'Parte stabile 2026', 'Limite storico 2016 e 2018',
  'Incrementi stabili 2027', 'Risorse variabili e atto', 'Dettaglio risorse variabili',
  'Dettaglio decurtazioni', actsSheet,
];
const entitySheets = [
  'Quadro trattamento accessorio', 'Elevate qualificazioni', 'Dirigenza', 'Segretario', 'Straordinario',
];
type DataObject = Record<string, unknown>;

type ReadableCell = { address: string; value: CellValue };
type ReadableRow = { cellCount: number; values: CellValue[]; getCell: (col: number) => ReadableCell };
type ReadableSheet = { name: string; rowCount: number; getRow: (row: number) => ReadableRow; getCell: (address: string) => ReadableCell };
type ReadableWorkbook = { getWorksheet: (name: string) => ReadableSheet | undefined };

function splitEntityProvince(name: string): { base: string; province?: string } {
  const normalized = name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('it-IT');
  const match = normalized.match(/^(.*?)\s*\(([a-z]{2})\)$/);
  return match ? { base: match[1].trim(), province: match[2] } : { base: normalized };
}

function entityNamesMatch(fileEntity: string, appEntity: string): boolean {
  const a = splitEntityProvince(fileEntity);
  const b = splitEntityProvince(appEntity);
  if (a.province && b.province && a.province !== b.province) return false;
  return a.base.length > 0 && a.base === b.base;
}

function extractRichText(value: CellValue): CellValue {
  if (value && typeof value === 'object' && Array.isArray((value as { richText?: unknown }).richText)) {
    return (value as { richText: Array<{ text?: string }> }).richText.map(part => part.text ?? '').join('');
  }
  return value;
}

async function loadReadableWorkbook(buffer: ArrayBuffer): Promise<ReadableWorkbook> {
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    return workbook as unknown as ReadableWorkbook;
  } catch {
    const XLSX = await import('xlsx');
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const wb = XLSX.read(bytes, { type: 'array', cellDates: true, cellFormula: true });
    if (!wb?.SheetNames?.length) {
      throw new Error('Impossibile leggere il file Excel (.xlsx). Verificare che il file non sia danneggiato o protetto da password.');
    }
    const toCellValue = (cell: { v?: unknown; f?: string; t?: string; w?: string } | undefined): CellValue => {
      if (!cell) return null;
      if (cell.f) return { formula: cell.f, result: cell.v } as unknown as CellValue;
      if (cell.t === 'e') return { error: cell.w ?? String(cell.v ?? '') } as unknown as CellValue;
      return (cell.v ?? null) as CellValue;
    };
    const sheets = new Map<string, ReadableSheet>();
    for (const name of wb.SheetNames) {
      const ws = wb.Sheets[name];
      if (!ws) continue;
      const ref = ws['!ref'];
      const range = ref ? XLSX.utils.decode_range(ref) : undefined;
      const rowCount = range ? range.e.r + 1 : 0;
      const maxCol = range ? range.e.c : -1;
      const getSheetCell = (address: string): ReadableCell => ({
        address,
        value: toCellValue(ws[address] as { v?: unknown; f?: string; t?: string; w?: string } | undefined),
      });
      const getSheetRow = (rowNumber: number): ReadableRow => {
        const r = rowNumber - 1;
        const values: CellValue[] = [];
        let lastNonEmpty = 0;
        for (let c = 0; c <= maxCol; c++) {
          const val = getSheetCell(XLSX.utils.encode_cell({ r, c })).value;
          values[c + 1] = val;
          if (!isBlank(val)) lastNonEmpty = c + 1;
        }
        return {
          cellCount: lastNonEmpty,
          values,
          getCell: (colNumber: number) => getSheetCell(XLSX.utils.encode_cell({ r, c: colNumber - 1 })),
        };
      };
      sheets.set(name, { name, rowCount, getRow: getSheetRow, getCell: getSheetCell });
    }
    return { getWorksheet: (name: string) => sheets.get(name) };
  }
}

export type WorkbookChange = { sheet: string; label: string; before: string; after: string };
export type FundWorkbookImport = { data: FundData; changes: WorkbookChange[] };

function read(root: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((object, key) =>
    object && typeof object === 'object' && Object.prototype.hasOwnProperty.call(object, key) ? (object as DataObject)[key] : undefined, root);
}

function write(root: object, path: string, value: unknown) {
  const keys = path.split('.');
  const last = keys.pop()!;
  let target = root as DataObject;
  for (const key of keys) {
    if (!target[key] || typeof target[key] !== 'object') {
      if (value === undefined) return;
      target[key] = {};
    }
    target = target[key] as DataObject;
  }
  target[last] = value;
}

const tableColumnPath = (path: string) => path.split('.*.').pop()!;
const isBlank = (value: CellValue) => value == null || typeof value === 'string' && !value.trim();
const showValue = (value: unknown, field: WorkbookField): string | number => {
  if (value == null) return '';
  if (field.kind === 'boolean') return value === true ? 'Sì' : value === false ? 'No' : String(value);
  if (typeof value === 'number') return value;
  if (field.path === sourcePath) return allocationSourceLabels[String(value)] ?? String(value);
  return field.options?.[String(value)] ?? String(value);
};

function input(cell: Cell, field: WorkbookField) {
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F8F5' } };
  if (field.kind === 'money') cell.numFmt = '#,##0.00;[Red]-#,##0.00;0.00';
  if (field.kind === 'text' || field.kind === 'choice') cell.numFmt = '@';
}

function styleHeader(sheet: Worksheet, rowNumber: number) {
  const row = sheet.getRow(rowNumber);
  row.height = 30;
  row.eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF205344' } };
    cell.alignment = { vertical: 'middle', wrapText: true };
  });
  sheet.views = [{ state: 'frozen', ySplit: rowNumber }];
}

export async function makeFundWorkbook2027(data: FundData | undefined, normative: NormativeData, entity = '') {
  const book = new ExcelJS.Workbook();
  const { sections, tables } = collectionCatalog(buildFundWorkbook2027Catalog(normative), !!data);
  const guide = book.addWorksheet(instructions);
  guide.getColumn(1).width = 95;
  guide.getColumn(2).width = 38;
  guide.addRows([
    ['Fondo risorse decentrate · esercizio 2027'],
    ['Ente del file', data ? entity : ''],
    ['Esercizio', 2027],
    ['Modifica le celle della colonna «Valore» e aggiungi righe nei prospetti di dettaglio.'],
    ['Le celle vuote lasciano invariati i dati esistenti. Usa #SVUOTA per cancellare un singolo valore.'],
    ['Nei prospetti di dettaglio lascia vuoto il riferimento per aggiungere una riga. Mantieni i riferimenti già esportati.'],
    ['Per rimuovere una riga esistente scrivi Elimina nella colonna «Operazione» della riga.'],
    ['Per gli importi inserisci numeri con due decimali al massimo. Per le percentuali scrivi 40 per indicare 40%.'],
    ['Per incollare il risultato di una formula usa Incolla speciale → Valori.'],
    ['Compila importi, parametri e classificazioni. Gli atti sono facoltativi per il calcolo. Nell’esportazione i riferimenti di dettaglio sono nascosti.'],
    ['Terminologia della relazione tecnico-finanziaria · Circolare RGS n. 25/2012.'],
  ]);
  guide.getCell('C1').value = signature;
  guide.getColumn(3).hidden = true;
  styleHeader(guide, 1);
  guide.getColumn(1).alignment = { wrapText: true };
  for (let row = 4; row <= guide.rowCount; row++) guide.getRow(row).height = 30;

  const startingSheets = new Set([...essentialSheets, ...entitySheets]);
  const advancedSheets = [...sections, ...tables].map(({ name }) => name).filter(name => !startingSheets.has(name));
  guide.addRow([]);
  for (const [title, names] of [
    ['Percorso essenziale 2027', essentialSheets],
    ['Quadro dell’ente e componenti separate', entitySheets],
    ['Dettagli tabellari e voci avanzate', advancedSheets],
  ] as const) {
    const heading = guide.addRow([title]);
    heading.height = 24;
    heading.getCell(1).font = { bold: true, color: { argb: 'FF205344' } };
    heading.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F8F5' } };
    for (let offset = 0; offset < names.length; offset += 3) {
      const row = guide.addRow([names.slice(offset, offset + 3).join(' · ')]);
      row.height = 30;
    }
  }

  for (const section of sections) {
    const sheet = book.addWorksheet(section.name);
    sheet.columns = [{ width: 79 }, { width: 34 }, { width: 52 }, { width: 20, hidden: true }, { width: 39 }];
    sheet.addRow(['Voce di costituzione o riscontro', 'Valore', 'Unità / valori ammessi', 'Riferimento tecnico', 'Riferimento normativo']);
    for (const field of section.fields) {
      const help = field.options ? Object.values(field.options).join(' · ')
        : ({ money: 'Euro', number: 'Numero', boolean: 'Sì / No', text: 'Testo' } as const)[field.kind as 'money' | 'number' | 'boolean' | 'text'];
      const row = sheet.addRow([field.label, showValue(read(data, field.path), field), help, field.path, field.reference]);
      if (section.name !== actsSheet && secondaryReference(field)) row.hidden = true;
      input(row.getCell(2), field);
      row.alignment = { wrapText: true, vertical: 'top' };
      row.height = Math.max(19, Math.min(120, 16 * Math.max(Math.ceil(field.label.length / 72), Math.ceil(help.length / 47),
        Math.ceil((field.reference?.length ?? 0) / 35))));
    }
    sheet.autoFilter = { from: 'A1', to: `C${sheet.rowCount}` };
    styleHeader(sheet, 1);
  }

  for (const table of tables) {
    const sheet = book.addWorksheet(table.name);
    sheet.columns = [{ width: 24 }, { width: 15 }, ...table.fields.map(field => ({ width: 28, hidden: secondaryReference(field) }))];
    sheet.addRow(['Riferimento riga', 'Operazione', ...table.fields.map(field => field.label)]);
    const codes = sheet.addRow([table.path, 'operazione', ...table.fields.map(field => field.path)]);
    codes.hidden = true;
    const help = sheet.addRow(['Da lasciare vuoto per nuove righe', 'Elimina', ...table.fields.map(field => field.options
      ? Object.values(field.options).join(' · ') : field.kind === 'boolean' ? 'Sì / No' : field.kind === 'money' ? 'Euro' : '')]);
    help.alignment = { wrapText: true, vertical: 'top' };
    help.height = 50;
    const rows = read(data, table.path);
    const items = Array.isArray(rows) ? rows as DataObject[] : [];
    items.forEach((value, index) => {
      sheet.addRow([table.hasId ? value.id : String(index + 1), '', ...table.fields.map(field => showValue(read(value, tableColumnPath(field.path)), field))]);
    });
    for (let row = 4; row <= Math.max(sheet.rowCount, 9); row++) {
      for (let column = 0; column < table.fields.length; column++) input(sheet.getCell(row, column + 3), table.fields[column]);
    }
    styleHeader(sheet, 3);
    styleHeader(sheet, 1);
    sheet.views = [{ state: 'frozen', ySplit: 3, xSplit: 2 }];
    sheet.autoFilter = { from: 'A1', to: sheet.getRow(1).getCell(table.fields.length + 2).address };
  }
  return book.xlsx.writeBuffer();
}

export async function downloadFundWorkbook2027(data: FundData | undefined, normative: NormativeData, entity: string) {
  const file = await makeFundWorkbook2027(data, normative, entity);
  const { saveAs } = await import('file-saver');
  saveAs(new Blob([file], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${filename}-${data ? 'dati' : 'modello'}.xlsx`);
}

function decode(rawValue: CellValue, field: WorkbookField): unknown {
  const value = extractRichText(rawValue);
  if (value === empty) return undefined;
  if (value instanceof Date && field.kind === 'text') {
    const key = field.path.split('.').pop() ?? '';
    if (/^data|date$/i.test(key) && Number.isFinite(value.getTime())) return value.toISOString().slice(0, 10);
  }
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
    throw new Error('Inserire un valore. Per le formule incollare soltanto il risultato.');
  }
  let raw: unknown = value;
  switch (field.kind) {
    case 'boolean': {
      if (typeof value === 'boolean') break;
      const text = String(value).trim().toLowerCase();
      if (['sì', 'si', 'true'].includes(text)) raw = true;
      else if (['no', 'false'].includes(text)) raw = false;
      else throw new Error('Indicare Sì oppure No.');
      break;
    }
    case 'choice': {
      const text = String(value).trim().toLocaleLowerCase('it-IT');
      raw = Object.entries(field.options ?? {}).find(([code, label]) =>
        code.toLocaleLowerCase('it-IT') === text || label.toLocaleLowerCase('it-IT') === text || legacyChoiceLabels[code] === text)?.[0];
      if (raw === undefined) throw new Error('Scegliere uno dei valori ammessi indicati nel foglio.');
      break;
    }
    case 'money': {
      const parsed = parseMonetaryValue(monetaryLocaleDecimal(value), field.monetaryPolicy, field.path);
      if (parsed.status === 'INVALID') throw new Error(parsed.issue.message);
      raw = parsed.value;
      break;
    }
    case 'number': {
      const normalized = monetaryLocaleDecimal(value);
      if (typeof normalized === 'string' && !/^[+-]?\d+(?:\.\d+)?$/.test(normalized)) throw new Error('Inserire un numero valido.');
      if (typeof normalized === 'boolean' || !Number.isFinite(Number(normalized))) throw new Error('Inserire un numero valido.');
      raw = Number(normalized);
      break;
    }
    case 'text':
      raw = field.path === sourcePath
        ? Object.entries(allocationSourceLabels).find(([, label]) => label.toLocaleLowerCase('it-IT') === String(value).trim().toLocaleLowerCase('it-IT'))?.[0] ?? String(value)
        : String(value);
      break;
  }
  const parsed = field.schema.safeParse(raw);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Valore non compatibile con il campo.');
  return parsed.data;
}

export async function readFundWorkbook2027(buffer: ArrayBuffer, base: FundData, normative: NormativeData, entity: string): Promise<FundWorkbookImport> {
  if (base.annualData.annoRiferimento !== 2027 || base.metadata?.snapshotStatus === 'CLOSED') {
    throw new Error('Selezionare un’annualità 2027 aperta per importare i dati.');
  }
  const workbook = await loadReadableWorkbook(buffer);
  const guide = workbook.getWorksheet(instructions);
  if (!guide || extractRichText(guide.getCell('C1').value) !== signature || guide.getCell('B3').value !== 2027) {
    throw new Error('Usare il tracciato Excel del Fondo 2027 scaricato dall’app.');
  }
  const fileEntity = extractRichText(guide.getCell('B2').value);
  if (!isBlank(fileEntity) && (typeof fileEntity !== 'string' || !entityNamesMatch(fileEntity, entity))) {
    throw new Error('L’ente riportato nel file è diverso da quello della pratica aperta. Per un nuovo ente usare il modello vuoto.');
  }
  const full = buildFundWorkbook2027Catalog(normative);
  const lean = collectionCatalog(full, false);
  const sections = [...full.sections, ...lean.sections.filter(section => section.name === actsSheet)];
  const tables = full.tables.map((table, i) => {
    const sheet = workbook.getWorksheet(table.name);
    const count = sheet?.getRow(2).cellCount;
    if (count === lean.tables[i].fields.length + 2) return lean.tables[i];
    if (sheet && count && count < table.fields.length + 2) {
      const presentKeys = new Set(
        (sheet.getRow(2).values as CellValue[]).slice(3).filter((item): item is string => typeof item === 'string'),
      );
      const matched = table.fields.filter(field => presentKeys.has(field.path));
      if (matched.length > 0 && matched.length < table.fields.length) {
        return { ...table, fields: matched };
      }
    }
    return table;
  });
  const data = structuredClone(base);
  const changes: WorkbookChange[] = [];
  const errors: string[] = [];
  const update = (sheet: ReadableSheet, cell: ReadableCell, current: DataObject | FundData, path: string, field: WorkbookField, rowLabel = '') => {
    if (isBlank(cell.value)) return;
    try {
      const previous = read(current, path);
      const value = decode(cell.value, field);
      if (Object.is(previous, value)) return;
      write(current, path, value);
      changes.push({ sheet: sheet.name, label: rowLabel + field.label, before: String(showValue(previous, field)), after: String(showValue(value, field)) });
    } catch (error) {
      errors.push(`${sheet.name}, ${cell.address} (${field.label}) · ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const verifySize = (sheet: ReadableSheet) => {
    if (sheet.rowCount > maxRows) throw new Error(`${sheet.name} supera il massimo di ${maxRows} righe.`);
  };
  const scalarKeys = new Set<string>();
  for (const section of sections) {
    const sheet = workbook.getWorksheet(section.name);
    if (!sheet) continue;
    verifySize(sheet);
    const lookup = new Map(section.fields.map(field => [field.path, field]));
    const seen = scalarKeys;
    for (let index = 2; index <= sheet.rowCount; index++) {
      const row = sheet.getRow(index);
      if (isBlank(row.getCell(2).value)) continue;
      const key = row.getCell(4).value;
      const field = typeof key === 'string' ? lookup.get(key) : undefined;
      if (!field || seen.has(field.path)) {
        errors.push(`${sheet.name}, riga ${index} · Riferimento tecnico assente, sconosciuto o duplicato.`);
        continue;
      }
      seen.add(field.path);
      update(sheet, row.getCell(2), data, field.path, field);
    }
  }
  for (const table of tables) {
    const sheet = workbook.getWorksheet(table.name);
    if (!sheet) continue;
    verifySize(sheet);
    if (sheet.getRow(2).cellCount !== table.fields.length + 2 || sheet.getCell('A2').value !== table.path || table.fields.some((field, index) => sheet.getRow(2).getCell(index + 3).value !== field.path)) {
      errors.push(`${sheet.name} · Le colonne del prospetto non corrispondono al modello scaricato.`);
      continue;
    }
    const source = read(data, table.path);
    const rows = new Map<string, DataObject>();
    if (Array.isArray(source)) source.forEach((row, i) => rows.set(table.hasId ? row.id : String(i + 1), row));
    const seen = new Set<string>();
    const before = changes.length;
    for (let index = 4; index <= sheet.rowCount; index++) {
      const row = sheet.getRow(index);
      const key = row.getCell(1).value;
      const id = isBlank(key) ? '' : typeof key === 'string' || typeof key === 'number' ? String(key).trim() : '';
      const action = row.getCell(2).value;
      if ((!isBlank(key) && !id) || (!isBlank(action) && action !== remove) || (id && seen.has(id))) {
        errors.push(`${sheet.name}, riga ${index} · Riferimento duplicato o operazione non riconosciuta.`);
        continue;
      }
      if (id) seen.add(id);
      if (action === remove) {
        if (!id || !rows.delete(id)) errors.push(`${sheet.name}, riga ${index} · La riga da eliminare non esiste nella pratica.`);
        else changes.push({ sheet: sheet.name, label: `Riga ${index}`, before: 'Presente', after: 'Da eliminare' });
        continue;
      }
      const tableRow = rows.get(id) ?? {};
      const count = changes.length;
      table.fields.forEach((field, column) => update(sheet, row.getCell(column + 3), tableRow, tableColumnPath(field.path), field, `Riga ${index} · `));
      if (changes.length === count || rows.has(id)) continue;
      const rowId = id || crypto.randomUUID();
      if (table.hasId) tableRow.id = rowId;
      rows.set(rowId, tableRow);
    }
    if (changes.length !== before) write(data, table.path, [...rows.values()]);
    if (table.path === 'personaleServizio.dettagli') {
      for (const [id, row] of rows) {
        if (typeof row.fullYearService !== 'boolean') errors.push(`${sheet.name}, ${id} · Indicare se il servizio copre l’intero esercizio.`);
        const percent = row.partTimePercentage;
        if (typeof percent === 'number' && (percent <= 0 || percent > 100)) {
          errors.push(`${sheet.name}, ${id} · Indicare una percentuale di servizio maggiore di 0 e non superiore a 100.`);
        }
      }
    }
  }
  if (!errors.length && changes.length) {
    const validation = FundDataSchema.safeParse(data);
    if (!validation.success) {
      const labels = new Map([...sections, ...tables].flatMap(section => section.fields.map(field => [field.path, field.label] as const)));
      errors.push(...validation.error.issues.map(issue => {
        const path = issue.path.map(part => typeof part === 'number' ? '*' : String(part)).join('.');
        return `${labels.get(path) ?? path} · ${issue.message}`;
      }));
    }
  }
  if (errors.length) throw new Error(errors.join('\n'));
  return { data, changes };
}
