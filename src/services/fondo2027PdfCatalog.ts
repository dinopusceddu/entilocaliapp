import type { NormativeData } from '../domain';
import {
  actsSheet,
  buildFundWorkbook2027Catalog,
  collectionCatalog,
  type WorkbookField,
  type WorkbookTable,
} from './fundWorkbook2027Catalog';
import { FONDO_2027_SEMANTIC_HINTS } from './fondo2027SemanticHints';

export interface PdfCatalogFieldEntry {
  path: string;
  label: string;
  kind: WorkbookField['kind'];
  options?: Array<{ code: string; label: string }>;
  reference?: string;
  semanticHint?: string;
}

export interface PdfCatalogSection {
  name: string;
  fields: PdfCatalogFieldEntry[];
}

export interface PdfCatalogTable {
  name: string;
  tablePath: string;
  semanticHint?: string;
  columns: PdfCatalogFieldEntry[];
}

export interface PdfExtractionCatalogPayload {
  sections: PdfCatalogSection[];
  tables: PdfCatalogTable[];
}

export interface PdfCatalogFieldIndex {
  scalarByPath: Map<string, { sheet: string; field: WorkbookField }>;
  tableByPath: Map<string, { sheet: string; table: WorkbookTable; columnByPath: Map<string, WorkbookField> }>;
  sections: PdfCatalogSection[];
  tables: PdfCatalogTable[];
}

const PRIORITY_SECTION_NAMES = new Set([
  'Dati generali e vincoli',
  'Parte stabile 2026',
  'Limite storico 2016 e 2018',
  'Incrementi stabili 2027',
  'Risorse variabili e atto',
  actsSheet,
  'Quadro trattamento accessorio',
  'Elevate qualificazioni',
  'Dirigenza',
  'Segretario',
  'Straordinario',
  'Oneri fissi e riparto',
  'Oneri dal personale',
]);

const PRIORITY_TABLE_NAMES = new Set([
  'Dettaglio risorse variabili',
  'Dettaglio decurtazioni',
  'Cessazioni',
  'Straordinario specifico',
  'Residui riutilizzabili',
  'Destinazioni per istituto',
  'Personale in servizio',
]);

function truncateLabel(text: string, maxLength = 90): string {
  const clean = text.trim();
  if (clean.length <= maxLength) return clean;
  return clean.slice(0, maxLength - 1).trimEnd() + '…';
}

function mapField(field: WorkbookField): PdfCatalogFieldEntry {
  const options =
    field.kind === 'choice' && field.options
      ? Object.entries(field.options).map(([code, label]) => ({
          code,
          label: truncateLabel(label),
        }))
      : undefined;

  const semanticHint = FONDO_2027_SEMANTIC_HINTS[field.path];
  const ref = field.reference?.trim();
  const omitRef =
    !ref ||
    field.label.toLowerCase().includes(ref.toLowerCase()) ||
    Boolean(semanticHint && semanticHint.toLowerCase().includes(ref.toLowerCase()));

  return {
    path: field.path,
    label: field.label,
    kind: field.kind,
    ...(options ? { options } : {}),
    ...(ref && !omitRef ? { reference: ref } : {}),
    ...(semanticHint ? { semanticHint } : {}),
  };
}

/**
 * Costruisce il catalogo snello per il prompt LLM a partire dal catalogo ufficiale Excel 2027.
 * Usa sempre `collectionCatalog(..., false)` così da escludere i campi `DERIVED_ONLY`
 * e i riferimenti documentali secondari fuori dal foglio `Atti principali (facoltativi)`.
 */
export function buildPdfExtractionCatalog(
  normativeData: NormativeData,
  options?: { includeAdvancedSheets?: boolean }
): PdfExtractionCatalogPayload {
  const includeAdvanced = options?.includeAdvancedSheets ?? false;
  const full = buildFundWorkbook2027Catalog(normativeData);
  const lean = collectionCatalog(full, false);

  const sections: PdfCatalogSection[] = lean.sections
    .filter((s) => includeAdvanced || PRIORITY_SECTION_NAMES.has(s.name))
    .map((s) => ({
      name: s.name,
      fields: s.fields.map(mapField),
    }))
    .filter((s) => s.fields.length > 0);

  const tables: PdfCatalogTable[] = lean.tables
    .filter((t) => includeAdvanced || PRIORITY_TABLE_NAMES.has(t.name))
    .map((t) => ({
      name: t.name,
      tablePath: t.path,
      ...(FONDO_2027_SEMANTIC_HINTS[t.path]
        ? { semanticHint: FONDO_2027_SEMANTIC_HINTS[t.path] }
        : {}),
      columns: t.fields.map(mapField),
    }))
    .filter((t) => t.columns.length > 0);

  return { sections, tables };
}

/**
 * Costruisce gli indici rapidi client-side su tutto il catalogo snello
 * per validazione UI, modifica inline delle proposte e compilazione Excel.
 */
export function buildFieldIndex(normativeData: NormativeData): PdfCatalogFieldIndex {
  const full = buildFundWorkbook2027Catalog(normativeData);
  const lean = collectionCatalog(full, false);

  const scalarByPath = new Map<string, { sheet: string; field: WorkbookField }>();
  for (const section of lean.sections) {
    for (const field of section.fields) {
      if (!scalarByPath.has(field.path)) {
        scalarByPath.set(field.path, { sheet: section.name, field });
      }
    }
  }

  const tableByPath = new Map<
    string,
    { sheet: string; table: WorkbookTable; columnByPath: Map<string, WorkbookField> }
  >();
  for (const table of lean.tables) {
    const columnByPath = new Map<string, WorkbookField>();
    for (const col of table.fields) {
      columnByPath.set(col.path, col);
      // Permetti lookup anche per singolo nome colonna finale dopo ".*."
      const shortKey = col.path.split('.*.').pop();
      if (shortKey && !columnByPath.has(shortKey)) {
        columnByPath.set(shortKey, col);
      }
    }
    tableByPath.set(table.path, { sheet: table.name, table, columnByPath });
  }

  const fullPayload = buildPdfExtractionCatalog(normativeData, { includeAdvancedSheets: true });

  return {
    scalarByPath,
    tableByPath,
    sections: fullPayload.sections,
    tables: fullPayload.tables,
  };
}
