import { ALL_AREE_QUALIFICA, ALL_TIPI_MAGGIORAZIONE } from '../../constants';
import { AreaQualifica, LivelloPeo, TipoMaggiorazione, type PersonaleServizioDettaglio } from '../../domain';
import { PersonaleServizioDettaglioSchema } from '../../schemas/fundDataSchemas';
import { personnelOptions2027 } from './personnelUses2027';

export type PersonnelImportEmployee = Omit<PersonaleServizioDettaglio, 'id'>;

const columns = [
  ['sigla', 'Sigla', 'ID', 'Matricola'],
  ['areaQualifica', 'Area', 'Area/Qualifica', 'Inquadramento'],
  ['partTimePercentage', 'Orario %', '% orario', 'Part-time %', '% Part-Time'],
  ['fullYearService', 'Anno intero', 'Servizio per l’intero esercizio'],
  ['assunzioneDate', 'Assunzione', 'Data assunzione'],
  ['cessazioneDate', 'Cessazione', 'Data cessazione'],
  ['livelloPeoStoriche', 'Ex PEO', 'PEO'],
  ['numeroDifferenziali', 'Differenziali', 'Differenziali già attribuiti'],
  ['tipoMaggiorazione', 'Maggiorazione'],
  ['compartmentOutsideFund', 'Comparto fuori Fondo'],
  ['progressionOutsideFund', 'Differenziali fuori Fondo'],
  ['previousYearAllowancesTotal', 'Indennità 2026'],
  ['vacationDays2027', 'Giornate ferie 2027'],
] as const satisfies readonly (readonly [keyof PersonnelImportEmployee, string, ...string[]])[];
type Column = typeof columns[number][0];
export const personnelImportHeaders = columns.map(([, title]) => title);
export const maxPersonnelImportRows = 10_000;

type Value = string | number | boolean | Date | null;
export interface PersonnelImportCell {
  value: Value;
  format?: string;
  formula?: boolean;
  error?: string;
}

export interface PersonnelImportSourceRow {
  number: number;
  cells: readonly PersonnelImportCell[];
}

export interface PersonnelImportRow {
  number: number;
  employee: PersonnelImportEmployee;
  errors: string[];
  warnings: string[];
}

export interface PersonnelImportPreview {
  headers: string[];
  ignored: string[];
  inferredAreas: number;
  rows: PersonnelImportRow[];
}

const normalize = (value: string) => value.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLowerCase().replace(/[^a-z0-9%]/g, '');
const headerLookup = new Map(columns.flatMap(([key, ...labels]) => labels.map(label => [normalize(label), key] as const)));
const titles = Object.fromEntries(columns.map(([key, title]) => [key, title])) as Record<Column, string>;
const areaAliases = new Map(ALL_AREE_QUALIFICA.flatMap(({ value, label }) => [[normalize(value), value], [normalize(label), value]] as const));
for (const [label, value] of [
  ['Operatori', AreaQualifica.OPERATORE], ['Operatori Esperti', AreaQualifica.OPERATORE_ESPERTO],
  ['Istruttori', AreaQualifica.ISTRUTTORE], ['Funzionari ed EQ', AreaQualifica.FUNZIONARIO_EQ],
  ['Funzionari ed Elevata Qualificazione', AreaQualifica.FUNZIONARIO_EQ],
] as const) areaAliases.set(normalize(label), value);
const allowanceAliases = new Map(ALL_TIPI_MAGGIORAZIONE.flatMap(({ value, label }) => [[normalize(value), value], [normalize(label), value]] as const));
allowanceAliases.set('pl', TipoMaggiorazione.POLIZIA_LOCALE);
allowanceAliases.set('albi', TipoMaggiorazione.ISCRITTO_ALBI_ORDINI);
const areaByPeo = new Map(ALL_AREE_QUALIFICA.flatMap(({ value }) => personnelOptions2027(value).peo.map(peo => [peo, value] as const)));
const blank = (cell?: PersonnelImportCell) => !cell || (!cell.error && !cell.formula
  && (cell.value == null || (typeof cell.value === 'string' && !cell.value.trim())));
const text = (value: Value) => typeof value === 'string' ? value.trim() : undefined;

export function parsePersonnelTsv(input: string): PersonnelImportSourceRow[] {
  const rows: PersonnelImportSourceRow[] = [];
  let cells: PersonnelImportCell[] = [];
  let value = '';
  let quoted = false;
  let closedQuote = false;
  const source = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const pushCell = () => { cells.push({ value }); value = ''; closedQuote = false; };
  const pushRow = () => {
    pushCell();
    rows.push({ number: rows.length + 1, cells });
    cells = [];
    if (rows.length > maxPersonnelImportRows + 1) throw new Error('Il testo supera il limite di 10.000 righe dati.');
  };
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') { value += '"'; index++; }
      else if (char === '"') { quoted = false; closedQuote = true; }
      else value += char;
    } else if (char === '\t') pushCell();
    else if (char === '\n') pushRow();
    else if (closedQuote) throw new Error('Controlla le virgolette nella riga ' + (rows.length + 1) + '.');
    else if (char === '"' && !value) quoted = true;
    else value += char;
  }
  if (quoted) throw new Error('Una cella contiene virgolette senza chiusura.');
  if (value || closedQuote || cells.length) pushRow();
  return rows;
}

function dateValue(value: Value, date1904: boolean): string | undefined {
  let iso: string;
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : undefined;
  if (typeof value === 'number') {
    if (!Number.isInteger(value) || value < (date1904 ? 0 : 1) || value > 2_958_465 || (!date1904 && value === 60)) return undefined;
    const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, value < 60 ? 31 : 30);
    iso = new Date(epoch + value * 86_400_000).toISOString().slice(0, 10);
  } else {
    const raw = text(value);
    if (!raw) return undefined;
    const italian = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4})$/.exec(raw);
    iso = italian ? italian[4] + '-' + italian[3].padStart(2, '0') + '-' + italian[1].padStart(2, '0') : raw;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const date = new Date(iso + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : undefined;
}

function numberValue(value: Value, money = false): number {
  if (typeof value === 'number') return value;
  let raw = text(value)?.replace(/\s/g, '').replace(money ? /^€|€$/g : /%$/, '') ?? '';
  if (money && /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(raw)) raw = raw.replace(/\./g, '');
  if (!/^[+-]?\d+(?:[,.]\d+)?$/.test(raw)) return NaN;
  return Number(raw.replace(',', '.'));
}

function booleanValue(value: Value): boolean | undefined {
  if (typeof value === 'boolean') return value;
  const raw = normalize(String(value));
  if (['si', 'true', 'vero', '1'].includes(raw)) return true;
  if (['no', 'false', 'falso', '0'].includes(raw)) return false;
  return undefined;
}

export function readPersonnelImport(rows: readonly PersonnelImportSourceRow[], date1904 = false): PersonnelImportPreview {
  const populated = rows.filter(row => row.cells.some(cell => !blank(cell)));
  if (populated.length > maxPersonnelImportRows + 1) throw new Error('Il foglio supera il limite di 10.000 righe dati.');
  const header = populated[0];
  if (!header) throw new Error('Aggiungi le intestazioni e almeno una riga di personale.');
  const indexes = new Map<Column, number>();
  const ignored: string[] = [];
  header.cells.forEach((cell, index) => {
    if (blank(cell)) return;
    const title = text(cell.value);
    const key = !cell.formula && title ? headerLookup.get(normalize(title)) : undefined;
    if (!key) { ignored.push(title ?? 'Colonna ' + (index + 1)); return; }
    if (indexes.has(key)) throw new Error('Intestazione ripetuta: ' + titles[key] + '.');
    indexes.set(key, index);
  });
  if (!indexes.has('areaQualifica') && !indexes.has('livelloPeoStoriche')) {
    throw new Error('Manca l’intestazione Area o Ex PEO. Usa il modello del personale o copia anche la riga delle intestazioni.');
  }
  if (populated.length === 1) throw new Error('Il foglio contiene solo le intestazioni.');
  let inferredAreas = 0;
  const previewRows = populated.slice(1).map(row => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const cell = (key: Column) => row.cells[indexes.get(key) ?? -1];
    const get = (key: Column): Value => {
      const current = cell(key);
      if (blank(current)) return null;
      if (current.error || (current.formula && current.value == null)) {
        errors.push(titles[key] + ' · ' + (current.error ?? 'Formula senza risultato salvato. Incolla il valore.'));
        return null;
      }
      if (current.formula) warnings.push(titles[key] + ' · Risultato salvato della formula, da verificare.');
      return current.value;
    };
    const number = (key: Column, min: number, max: number, integer = false) => {
      const raw = get(key);
      if (raw == null) return undefined;
      const money = key === 'previousYearAllowancesTotal';
      let value = numberValue(raw, money);
      if (key === 'partTimePercentage' && typeof raw === 'number' && cell(key)?.format?.includes('%')) {
        value = Number((value * 100).toPrecision(15));
      }
      if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isSafeInteger(value))
        || (money && !Number.isSafeInteger(Number((value * 100).toPrecision(15))))) {
        errors.push(titles[key] + ' · Valore fuori intervallo o formato numerico non valido.');
        return undefined;
      }
      return value;
    };
    const date = (key: 'assunzioneDate' | 'cessazioneDate') => {
      const raw = get(key);
      if (raw == null) return undefined;
      const value = dateValue(raw, date1904);
      if (!value) errors.push(titles[key] + ' · Data non valida. Usa AAAA-MM-GG o GG/MM/AAAA.');
      return value;
    };
    const bool = (key: Column) => {
      const raw = get(key);
      if (raw == null) return undefined;
      const value = booleanValue(raw);
      if (value === undefined) errors.push(titles[key] + ' · Usa sì o no.');
      return value;
    };

    const rawSigla = get('sigla');
    let sigla = text(rawSigla);
    if (typeof rawSigla === 'number' && Number.isSafeInteger(rawSigla) && rawSigla >= 0) {
      const format = cell('sigla')?.format ?? '';
      sigla = /^0+$/.test(format) ? String(rawSigla).padStart(format.length, '0') : String(rawSigla);
      if (sigla === String(rawSigla)) {
        warnings.push('Sigla numerica · Se servono zeri iniziali, usa una cella di testo o un formato come 000.');
      }
    } else if (rawSigla != null && typeof rawSigla !== 'string') errors.push('Sigla · Inserisci una sigla di testo.');
    const rawPeo = get('livelloPeoStoriche');
    const peo = text(rawPeo)?.toUpperCase();
    const livelloPeoStoriche = peo && peo !== 'NESSUNA' && peo !== 'NESSUNA PEO' ? peo as LivelloPeo : undefined;
    const rawArea = get('areaQualifica');
    const areaQualifica = rawArea == null ? (livelloPeoStoriche ? areaByPeo.get(livelloPeoStoriche) : undefined)
      : areaAliases.get(normalize(text(rawArea) ?? ''));
    if (!areaQualifica) errors.push('Area · Indica un’area valida. Se manca, serve un codice ex PEO riconoscibile.');
    else if (rawArea == null) inferredAreas++;
    const options = personnelOptions2027(areaQualifica);
    if ((rawPeo != null && typeof rawPeo !== 'string') || (livelloPeoStoriche && !options.peo.includes(livelloPeoStoriche))) {
      errors.push('Ex PEO · Il codice non appartiene all’area.');
    }

    const assunzioneDate = date('assunzioneDate');
    const cessazioneDate = date('cessazioneDate');
    const fullYearService = bool('fullYearService') ?? (!assunzioneDate && !cessazioneDate);
    if (assunzioneDate && cessazioneDate && assunzioneDate > cessazioneDate) errors.push('Periodo · L’assunzione è successiva alla cessazione.');
    if (fullYearService && (assunzioneDate || cessazioneDate)) errors.push('Anno intero · Indica no oppure rimuovi le date.');
    if (!fullYearService && !assunzioneDate && !cessazioneDate) errors.push('Periodo · Inserisci almeno una data.');

    const rawAllowance = get('tipoMaggiorazione');
    const tipoMaggiorazione = rawAllowance == null ? TipoMaggiorazione.NESSUNA : allowanceAliases.get(normalize(text(rawAllowance) ?? ''));
    if (!tipoMaggiorazione || !options.allowances.includes(tipoMaggiorazione)) errors.push('Maggiorazione · Valore non ammesso per l’area.');
    const hours = number('partTimePercentage', 0, 100);
    if (hours === 0) errors.push('Orario % · Indica una percentuale maggiore di zero.');
    const employee: PersonnelImportEmployee = {
      sigla: sigla || undefined, areaQualifica, livelloPeoStoriche, assunzioneDate, cessazioneDate, fullYearService,
      partTimePercentage: hours ?? 100, tipoMaggiorazione,
      numeroDifferenziali: number('numeroDifferenziali', 0, options.differentialLimit, true) ?? 0,
      compartmentOutsideFund: bool('compartmentOutsideFund'), progressionOutsideFund: bool('progressionOutsideFund'),
      previousYearAllowancesTotal: number('previousYearAllowancesTotal', 0, Number.MAX_SAFE_INTEGER / 100),
      vacationDays2027: number('vacationDays2027', 0, Number.MAX_SAFE_INTEGER, true),
    };
    if ((employee.previousYearAllowancesTotal == null) !== (employee.vacationDays2027 == null)) {
      errors.push('Ferie · Indica entrambe le voci o lascia vuoti importo e giorni.');
    }
    if (!errors.length && !PersonaleServizioDettaglioSchema.safeParse({ id: 'preview', ...employee }).success) {
      errors.push('La riga contiene dati incompatibili con la pratica.');
    }
    return { number: row.number, employee, errors, warnings };
  });
  return { headers: [...indexes.keys()].map(key => titles[key]), ignored, inferredAreas, rows: previewRows };
}

const siglaKey = (sigla?: string) => sigla?.trim().toLocaleLowerCase('it-IT') || undefined;
const fingerprint = (employee: PersonnelImportEmployee) => JSON.stringify(columns.map(([key]) => {
  const value = employee[key];
  if (key === 'sigla') return siglaKey(employee.sigla);
  if (key === 'partTimePercentage') return value ?? 100;
  if (key === 'numeroDifferenziali') return value ?? 0;
  if (key === 'tipoMaggiorazione') return value ?? TipoMaggiorazione.NESSUNA;
  if (key === 'compartmentOutsideFund' || key === 'progressionOutsideFund') return value ?? false;
  return value ?? null;
}));

export function inspectPersonnelBatch(rows: readonly PersonnelImportRow[], existing: readonly PersonaleServizioDettaglio[]) {
  const labels = new Map<string, number>();
  for (const { employee } of rows) {
    const key = siglaKey(employee.sigla);
    if (key) labels.set(key, (labels.get(key) ?? 0) + 1);
  }
  const existingLabels = new Set(existing.map(row => siglaKey(row.sigla)));
  const duplicates = new Map<number, string>();
  for (const { number, employee } of rows) {
    const key = siglaKey(employee.sigla);
    if (key && existingLabels.has(key)) duplicates.set(number, 'Sigla già presente nella pratica.');
    else if (key && (labels.get(key) ?? 0) > 1) duplicates.set(number, 'Sigla ripetuta nel lotto.');
  }
  const existingCounts = new Map<string, number>();
  for (const employee of existing) {
    const key = fingerprint(employee);
    existingCounts.set(key, (existingCounts.get(key) ?? 0) + 1);
  }
  const repeatedBatch = rows.length > 0 && rows.every(({ employee }) => {
    const key = fingerprint(employee);
    const remaining = existingCounts.get(key) ?? 0;
    existingCounts.set(key, remaining - 1);
    return remaining > 0;
  });
  return { duplicates, repeatedBatch };
}
