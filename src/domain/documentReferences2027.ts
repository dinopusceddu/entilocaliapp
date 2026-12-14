import type { FundData } from './types';

const separator = '\n— Riferimento documentale —\n';
export const documentSeparator = separator;

export function isDocumentPath(path: string) {
  // Provenienza dell’apertura e fonte di finanziamento sono classificazioni.
  if (path === 'annualData.aperturaFondo2027.source' || path === 'annualData.riparto2027.rows.*.source') return false;
  return /\.(?:source|reference|determination|schedule|previousAct|review|act|agreement|decree|transferActs|qualifiedResidualReference|priorStockProvenance|fundingTitle|exclusionTitle|[a-zA-Z]+(?:Source|Review|Act))$/.test(path);
}

// Una modifica esclusivamente documentale non revoca il riscontro economico.
// Una patch vuota è invece il comando esplicito di riapertura di una voce.
export function confirmationAfterEdit(patch: object, confirmed?: boolean) {
  const keys = Object.keys(patch);
  return keys.length && keys.every(key => isDocumentPath('.' + key)) ? confirmed : false;
}

export function collectReferences(data: FundData) {
  const values = new Set<string>();
  function visit(value: unknown, path: string) {
    if (typeof value === 'string' && value.trim() && isDocumentPath(path)) values.add(value);
    else if (Array.isArray(value)) value.forEach(item => visit(item, path + '.*'));
    else if (value && typeof value === 'object')
      Object.entries(value).forEach(([key, item]) => visit(item, path + '.' + key));
  }
  visit(data.annualData, 'annualData');
  visit(data.historicalData, 'historicalData');
  const meta = data.annualData?.documentMetadata;
  function add(name: string, number?: string, date?: string) {
    if (number || date) values.add(name + separator + [number && 'Numero: ' + number, date && 'Data: ' + date].filter(Boolean).join('\n'));
  }
  add('Determina 2027', meta?.numeroDetermina, meta?.dataDetermina);
  add('Delibera 2027', meta?.numDeliberaGc, meta?.dataDeliberaGc);
  add('Verbale revisori 2027', meta?.numVerbaleRevisori, meta?.dataVerbaleRevisori);
  return [...values];
}

export function documentReminder(data: FundData) {
  const a = data.annualData;
  if (a?.annoRiferimento !== 2027) return '';
  const m = a.documentMetadata;
  const missing = [
    !a.aperturaFondo2027?.determination?.trim() && 'costituzione 2026',
    !(m?.numDeliberaGc?.trim() && m.dataDeliberaGc) && 'bilancio / PEG 2027',
    !(a.costituzione2027?.constitutiveAct?.trim() || (m?.numeroDetermina?.trim() && m.dataDetermina)) && 'determina 2027',
    !(m?.numVerbaleRevisori?.trim() && m.dataVerbaleRevisori) && 'parere del revisore',
  ].filter(Boolean);
  return missing.length ? 'Prima della firma completa gli estremi di ' + missing.join(', ') + '. Puoi calcolare e stampare la bozza.' : '';
}
