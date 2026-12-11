import Big from 'big.js';
import type { AnnualData, FondoAccessorioDipendenteData, FondoElevateQualificazioniData, FundLedgerEntry } from '../../domain';
import { variableTitles, type FundReduction2027, type VariableEvidence2027, type VariableKind } from '../../domain/constitution2027';
import { overtimeFadKeys } from '../../domain/overtime2027';
import FinancialMath from '../../utils/financialMath';
import { resolveOvertime2027 } from './overtime2027';

export const split2018Fad = 'vn_art79c3_022MonteSalari2018_da2022Proporzionale';
export const savingsId = 'LEGACY_FAD_RESOURCE:' + overtimeFadKeys.savings;
const split2018Id = 'LEGACY_FAD_RESOURCE:' + split2018Fad;
const sum = FinancialMath.sumAll;
const ref = (letter: string) => 'Art. 37, c. 4, lett. ' + letter + ') CCNL 28.10.2026';

export const legacyVariableKinds: Partial<Record<string, VariableKind>> = {
  vs_art79c2c_risorseScelteOrganizzative: 'a', vs_art79c2b_max1_2MonteSalari1997: 'a',
  vs_art4c3_art15c1k_art67c3c_recuperoEvasione: 'e', vn_art15c1k_art67c3c_incentiviTecniciCondoni: 'e',
  vn_art18h_art67c3c_incentiviSpeseGiudizioCensimenti: 'e', vs_art67c3g_personaleCaseGioco: 'gioco',
  vn_art54_art67c3f_rimborsoSpeseNotifica: 'messi',
};
const utilisation = new Set([
  'LEGACY_FAD_RESOURCE:vn_art80c1_sommeNonUtilizzateStabiliPrec',
  'LEGACY_FAD_RESOURCE:vs_art4c2_art67c3d_integrazioneRIAMensile',
  'LEGACY_FAD_RESOURCE:vn_art79c1b_euro8450_unaTantum2021_2022',
  'LEGACY_FAD_RESOURCE:vn_art79c3_022MonteSalari2018_da2022UnaTantum2022',
]);

export function resolveSplit2027(annual: AnnualData, year: 2018 | 2021) {
  const prior = year === 2018;
  const evidence = (prior ? annual.costituzione2027?.split2018 : annual.costituzione2027?.split2021) ?? {};
  const salary = prior ? evidence.salary : annual.ccnl2024?.monteSalari2021;
  const staffBase = prior ? evidence.staffBase : annual.ccnlRecovery?.fondoRisorseDecentrate2024;
  const eqBase = prior ? evidence.eqBase : annual.ccnlRecovery?.risorseEQ2024;
  const exactMaximum = salary == null ? undefined : new Big(salary).times('0.0022');
  // A rounded-up cent cannot be authorised above the legal maximum.
  const maximum = exactMaximum == null ? undefined : Number(exactMaximum.round(2, Big.roundDown));
  const amount = evidence.amount;
  const basis = staffBase != null && eqBase != null && sum(staffBase, eqBase) > 0;
  const issue = amount == null || !evidence.act?.trim() ? 'Indica l’atto e lo stanziamento dell’esercizio 2027, anche se pari a zero.'
    : amount > 0 && (maximum == null || !basis || !evidence.source?.trim()) ? 'Acquisisci monte salari e prospetti di riparto Fondo ed EQ.'
      : maximum != null && amount > maximum ? 'Lo stanziamento supera lo 0,22% del monte salari indicato.'
        : '';
  const fund = amount === 0 ? 0 : amount != null && basis
    ? Number(new Big(amount).times(staffBase!).div(sum(staffBase, eqBase)).round(2)) : undefined;
  const eq = fund == null ? undefined : sum(amount, -fund);
  return { evidence, salary, staffBase, eqBase, amount, maximum, fund, eq, issue, qualified: !issue && evidence.confirmed === true };
}

export function eqWith2027Splits(annual: AnnualData, eq: FondoElevateQualificazioniData) {
  if (annual.annoRiferimento !== 2027 || !annual.costituzione2027) return eq;
  const b = resolveSplit2027(annual, 2018);
  const c = resolveSplit2027(annual, 2021);
  return { ...eq, ris_incremento022MonteSalari2018: b.qualified ? b.eq : undefined,
    va_incremento022_ms2021_eq: c.qualified ? c.eq : undefined };
}

export function affectsArt23(entry: FundLedgerEntry) {
  return entry.art23Treatment !== 'EXCLUDED';
}

function evidenceTreatment(row?: VariableEvidence2027): FundLedgerEntry['art23Treatment'] {
  if (row?.kind === 'a') return 'SUBJECT';
  if (!row?.kind || !row.reason?.trim()) return 'UNDETERMINED';
  return row.treatment ?? 'UNDETERMINED';
}

function economicRow(id: string, amount: number | null, evidence: VariableEvidence2027 | undefined, previous?: FundLedgerEntry): FundLedgerEntry {
  const kind = evidence?.kind;
  const treatment = evidenceTreatment(evidence);
  const issue = !kind || amount == null || !evidence?.title?.trim()
    ? 'Indica il titolo giuridico e l’importo. Puoi salvare i dati disponibili in bozza.'
    : evidence.amountStatus === 'estimated' || (!evidence.amountStatus && !evidence.act?.trim())
      ? 'Indica se l’importo è effettivamente stanziato. L’importo provvisorio resta nella simulazione.'
    : (kind !== 'a' && (!evidence.destination?.trim() || !evidence.duration?.trim()))
      ? 'Indica i destinatari, il vincolo e il periodo finanziato.'
      : treatment === 'UNDETERMINED' ? 'Qualifica il trattamento ai fini del limite e indica il titolo dell’eventuale esclusione.'
      : !evidence.confirmed ? 'Conferma la voce dopo il riscontro dello stanziamento. Puoi proseguire in bozza.' : '';
  const normativeRef = kind === 'messi' ? 'Art. 67, c. 3, lett. f) CCNL 21.05.2018 e art. 54 CCNL 14.09.2000'
    : kind === 'gioco' ? 'Art. 67, c. 3, lett. g) CCNL 21.05.2018'
      : kind === 'regione' ? 'Art. 37, c. 6 CCNL 28.10.2026 e art. 67, c. 2, lett. f) CCNL 21.05.2018'
        : kind ? ref(kind) : previous?.normativeRef;
  return { ...previous, id, amount, component: kind === 'regione' ? 'STABLE' : 'VARIABLE', operation: 'ADDITION',
    competenceYear: 2027, source: previous?.source ?? 'MANUAL', normativeRef, status: issue ? 'UNDETERMINED' : 'VALID',
    art23Treatment: treatment, provenance: { ...evidence, description: kind ? variableTitles[kind] : undefined, reason: issue || evidence?.reason } };
}

function regionalIssue(row: VariableEvidence2027, amount: number | undefined, region: boolean) {
  if (row.kind !== 'regione') return '';
  if (!region) return 'Risorsa riservata alle Regioni. Verifica tipologia e quota non consolidata.';
  const { managementPayroll, managementSaving, consolidated } = row;
  if (managementPayroll == null || managementSaving == null || consolidated == null)
    return 'Acquisisci monte salari della dirigenza, minori oneri per la riduzione stabile dei posti e quota già consolidata.';
  const cap = new Big(managementPayroll).times('0.002').round(2, Big.roundDown);
  return new Big(amount ?? 0).plus(consolidated).gt(Math.min(Number(cap), managementSaving))
    ? 'La nuova quota e quella consolidata superano i minori oneri documentati o lo 0,2% del monte salari della dirigenza.' : '';
}

export function resolveReduction2027(row: FundReduction2027, target?: FundLedgerEntry) {
  const delta = row.amount == null || row.absorbed == null ? undefined : sum(row.amount, -row.absorbed);
  const issue = !target || target.operation !== 'ADDITION' || target.economicEffect === false
    ? 'Scegli la risorsa o la base interessata.'
    : delta == null || delta < 0 || !row.act?.trim() || !row.title?.trim() || !row.reason?.trim()
      ? 'Acquisisci titolo, atto, motivazione, importo e quota già assorbita, anche se pari a zero.'
      : target.status !== 'VALID' || target.art23Treatment === 'UNDETERMINED' || delta > (target.amount ?? 0)
        ? 'Riconcilia la riduzione con l’importo e il regime della voce di origine.' : '';
  return { delta, issue };
}

export function applyConstitution2027(annual: AnnualData, fad: Partial<FondoAccessorioDipendenteData>, entries: FundLedgerEntry[]) {
  const facts = annual.costituzione2027!;
  const region = annual.entityClassification?.entityType === 'REGIONE';
  const overtime = resolveOvertime2027(annual, fad);
  const out = entries.flatMap(entry => {
    if (utilisation.has(entry.id) || entry.source === 'RECOVERY' || entry.id === 'CCNL_014_RECOVERY_LEGACY_2024_2025' || ['CCNL_022_CURRENT', 'CCNL_022_ANNUAL_CAP', split2018Id, savingsId].includes(entry.id)) return [];
    if (!entry.id.startsWith('LEGACY_FAD_RESOURCE:') || entry.component !== 'VARIABLE' || !entry.amount) return [entry];
    const evidence = facts.existing?.[entry.id];
    if (entry.operation === 'DEDUCTION') {
      return [{ ...entry, status: evidence?.act?.trim() && evidence?.title?.trim() && evidence?.reason?.trim() && evidence.confirmed
        ? 'VALID' as const : 'UNDETERMINED' as const, provenance: { ...evidence, reason: evidence?.reason || 'Acquisisci l’atto della decurtazione già registrata.' } }];
    }
    return [economicRow(entry.id, entry.amount, evidence, entry)];
  });
  for (const [year, letter] of [[2018, 'b'], [2021, 'c']] as const) {
    const split = resolveSplit2027(annual, year);
    out.push({ id: year === 2018 ? 'CCNL_022_2018_2027' : 'CCNL_022_CURRENT', component: 'VARIABLE', operation: 'ADDITION',
      competenceYear: 2027, originYear: year, amount: split.fund ?? null, art23Treatment: 'EXCLUDED',
      source: 'CALCULATED', status: split.qualified ? 'VALID' : 'UNDETERMINED', normativeRef: ref(letter),
      provenance: { ...split.evidence, description: variableTitles[letter], reason: split.issue || (!split.qualified ? 'Conferma il riparto.' : undefined) } });
  }
  const savings = annual.straordinario2027?.savings;
  const documentedSavings = savings?.confirmed && !overtime.savingsIssue;
  out.push({ id: savingsId, component: 'VARIABLE', operation: 'ADDITION', competenceYear: 2027, originYear: savings?.origin,
    amount: documentedSavings ? overtime.variableAddition : null, art23Treatment: 'EXCLUDED', source: 'MANUAL',
    status: documentedSavings ? 'VALID' : 'UNDETERMINED', normativeRef: ref('d'),
    provenance: { act: savings?.act, description: variableTitles.d, reason: documentedSavings ? undefined : 'Acquisisci l’accertamento a consuntivo o il riscontro di assenza nella scheda straordinario.' } });
  const identities = new Map<string, number>();
  const identity = (e?: VariableEvidence2027) => e?.act?.trim() && e.title?.trim() ? [e.act, e.title].map(x => x.trim().toLocaleLowerCase('it-IT')).join('|') : undefined;
  for (const e of [...Object.values(facts.existing ?? {}), ...facts.resources ?? []]) {
    const key = identity(e);
    if (key) identities.set(key, (identities.get(key) ?? 0) + 1);
  }
  (facts.resources ?? []).forEach((row, i) => {
    const entry = economicRow('ART37_VAR:' + row.id, row.amount ?? null, row);
    const duplicate = identities.get(identity(row) ?? '')! > 1 || facts.resources!.findIndex(x => x.id === row.id) !== i;
    const issue = duplicate ? 'Riconcilia la risorsa già registrata con lo stesso atto e titolo.'
      : regionalIssue(row, row.amount, region);
    out.push(issue ? { ...entry, id: entry.id + ':check:' + i, status: 'UNDETERMINED', art23Treatment: 'UNDETERMINED',
      provenance: { ...row, description: row.kind ? variableTitles[row.kind] : undefined, reason: issue } } : entry);
  });
  if (!facts.perimeterAct?.trim()) out.push({ id: 'VAR_PERIMETER_2027', source: 'MANUAL', component: 'VARIABLE', operation: 'ADDITION',
    competenceYear: 2027, art23Treatment: 'UNDETERMINED', status: 'UNDETERMINED', amount: null,
    provenance: { description: 'Ricognizione delle risorse e delle riduzioni', reason: 'Acquisisci il prospetto 2027 che verifica il perimetro e le voci assenti.' } });
  const additions = new Map(out.filter(entry => entry.operation === 'ADDITION').map(entry => [entry.id, entry]));
  const reductions = (facts.reductions ?? []).map((row, index) => {
    const target = additions.get(row.target ?? '');
    const { delta, issue } = resolveReduction2027(row, target);
    return { row, target, delta, issue, index };
  });
  const grouped = new Map<string, number>();
  for (const { row, target, delta, issue } of reductions) if (row.confirmed && !issue && target)
    grouped.set(target.id, sum(grouped.get(target.id), delta));
  for (const { row, target, delta, issue, index } of reductions) {
    const duplicate = reductions.some(other => other.index !== index && (
      other.row.id === row.id || !!row.act?.trim() && !!row.title?.trim() && other.row.act?.trim().toLowerCase() === row.act.trim().toLowerCase()
      && other.row.title?.trim().toLowerCase() === row.title.trim().toLowerCase() && other.row.target === row.target));
    const failure = issue || (duplicate ? 'Riconcilia le riduzioni dello stesso atto sulla stessa voce.'
      : target && (grouped.get(target.id) ?? 0) > (target.amount ?? 0) ? 'Le riduzioni complessive superano la risorsa disponibile.'
        : !row.confirmed ? 'Conferma la riduzione dopo il riscontro dell’atto.' : '');
    out.push({ id: 'ART37_CUT:' + row.id + (duplicate ? ':' + index : ''), amount: delta ?? null, source: 'MANUAL',
      component: target?.component ?? 'VARIABLE', operation: 'DEDUCTION', competenceYear: 2027,
      art23Treatment: target?.art23Treatment ?? 'UNDETERMINED', status: failure ? 'UNDETERMINED' : 'VALID', normativeRef: row.title,
      provenance: { ...row, description: row.reason ? 'Decurtazione · ' + row.reason : 'Decurtazione', reason: failure || row.reason } });
  }
  return out;
}
