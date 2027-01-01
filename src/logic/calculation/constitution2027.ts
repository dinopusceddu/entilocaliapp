import Big from 'big.js';
import type { AnnualData, FondoAccessorioDipendenteData, FondoElevateQualificazioniData, FundLedgerEntry } from '../../domain';
import {
  findReductionType,
  findStatutoryLaw,
  resolveFixedLimitTreatment,
  variableCatalog,
  variableTitles,
  type FundReduction2027,
  type VariableEvidence2027,
  type VariableKind,
} from '../../domain/constitution2027';
import { overtimeFadKeys } from '../../domain/overtime2027';
import FinancialMath from '../../utils/financialMath';
import { resolveOvertime2027 } from './overtime2027';

export const split2018Fad = 'vn_art79c3_022MonteSalari2018_da2022Proporzionale';
export const savingsId = 'LEGACY_FAD_RESOURCE:' + overtimeFadKeys.savings;
const split2018Id = 'LEGACY_FAD_RESOURCE:' + split2018Fad;
const sum = FinancialMath.sumAll;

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
  const proportionalFund =
    amount === 0
      ? 0
      : amount != null && basis
      ? Number(new Big(amount).times(staffBase!).div(sum(staffBase, eqBase)).round(2))
      : undefined;
  const proportionalEq = proportionalFund == null ? undefined : sum(amount, -proportionalFund);
  const derogationRequested = evidence.derogationArt23c8 === true;
  const derogationIssue =
    derogationRequested && annual.hasDirigenza === true
      ? 'La deroga alla proporzione (art. 23, c. 8, CCNL 28.10.2026) è riservata agli enti privi di dirigenza.'
      : derogationRequested && annual.hasDirigenza !== false
      ? 'Specifica «Senza dirigenza» in Dati dell’ente per applicare la deroga alla proporzione (art. 23, c. 8).'
      : derogationRequested && amount != null && amount > 0
      ? evidence.derogationEqAmount == null
        ? 'Indica la quota destinata alle EQ in deroga alla proporzione (art. 23, c. 8).'
        : evidence.derogationEqAmount < 0 || evidence.derogationEqAmount > amount
        ? 'La quota EQ in deroga non può superare lo stanziamento complessivo 2027.'
        : !evidence.derogationAboveMinimaVerified
        ? 'Conferma il presupposto dell’art. 23, c. 8: valori di posizione EQ superiori ai minimi contrattuali ex art. 20 (€ 5.000 / € 3.000).'
        : evidence.derogationArt23c9 &&
          (!evidence.derogationNeverFundedEq || !evidence.derogationFirstArt23c1)
        ? 'La deroga alla contrattazione integrativa (art. 23, c. 9) richiede entrambi i presupposti cumulativi: nessuna risorsa EQ mai stanziata e prima attuazione dell’art. 23, c. 1.'
        : evidence.derogationArt23c9 && eqBase != null && eqBase > 0
        ? 'La base storica EQ è superiore a € 0,00: verifica il presupposto «nessuna risorsa EQ mai stanziata» (art. 23, c. 9).'
        : ''
      : '';

  let issue = '';
  if (amount == null) {
    issue = 'Indica lo stanziamento dell’esercizio 2027, anche se pari a zero.';
  } else if (derogationRequested && annual.hasDirigenza !== false) {
    issue = derogationIssue;
  } else if (amount > 0 && maximum == null) {
    issue = 'Acquisisci il monte salari di riferimento per verificare il limite massimo dello 0,22%.';
  } else if (amount > 0 && !derogationRequested && !basis) {
    issue = 'Acquisisci monte salari e prospetti di riparto Fondo ed EQ.';
  } else if (maximum != null && amount > maximum) {
    issue = 'Lo stanziamento supera lo 0,22% del monte salari indicato.';
  } else if (derogationIssue) {
    issue = derogationIssue;
  }

  const derogationActive = derogationRequested && annual.hasDirigenza === false;
  const derogationArt23c9Active = derogationActive && evidence.derogationArt23c9 === true;
  const eq = derogationActive
    ? amount === 0
      ? 0
      : evidence.derogationEqAmount != null &&
        amount != null &&
        evidence.derogationEqAmount >= 0 &&
        evidence.derogationEqAmount <= amount
      ? evidence.derogationEqAmount
      : undefined
    : proportionalEq;
  const fund = derogationActive
    ? amount === 0
      ? 0
      : eq != null && amount != null
      ? sum(amount, -eq)
      : undefined
    : proportionalFund;
  const fullFundZeroWarning = Boolean(
    derogationActive && amount != null && amount > 0 && fund === 0 && !evidence.derogationArt23c9
  );

  return {
    evidence,
    salary,
    staffBase,
    eqBase,
    amount,
    maximum,
    fund,
    eq,
    proportionalFund,
    proportionalEq,
    derogationActive,
    derogationArt23c9Active,
    fullFundZeroWarning,
    issue,
    qualified: !issue && evidence.confirmed === true,
  };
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
  const fixed = resolveFixedLimitTreatment(row);
  if (fixed) return fixed;
  const statutoryLaw = row?.kind === 'e' ? findStatutoryLaw(row.statutoryCode) : undefined;
  if (!row?.kind || (!statutoryLaw && !row.reason?.trim())) return 'UNDETERMINED';
  return row.treatment ?? 'UNDETERMINED';
}

export function variablePrerequisiteIssue(amount: number | null, evidence?: VariableEvidence2027) {
  if (!evidence?.kind || amount == null || !evidence.title?.trim()) {
    return 'Indica il titolo giuridico e l’importo. Puoi salvare i dati disponibili in bozza.';
  }
  if (evidence.amountStatus === 'estimated' || (!evidence.amountStatus && !evidence.confirmed)) {
    return 'Indica se l’importo è effettivamente stanziato. L’importo provvisorio resta nella simulazione.';
  }
  if (evidence.kind !== 'a') {
    const destination = evidence.destination?.trim();
    const duration = evidence.duration?.trim();
    if (!destination && !duration) return 'Indica i destinatari, il vincolo e il periodo finanziato.';
    if (!destination) return 'Indica i destinatari e il vincolo di destinazione.';
    if (!duration) return 'Indica il periodo finanziato.';
  }
  if (evidence.kind === 'a' && evidence.destinationRestricted && !evidence.destination?.trim()) {
    return 'Descrivi il vincolo di destinazione prima di confermare la voce.';
  }
  return evidenceTreatment(evidence) === 'UNDETERMINED'
    ? 'Qualifica il trattamento ai fini del limite e indica il titolo dell’eventuale esclusione.' : '';
}

function economicRow(id: string, amount: number | null, evidence: VariableEvidence2027 | undefined, previous?: FundLedgerEntry): FundLedgerEntry {
  const kind = evidence?.kind;
  const treatment = evidenceTreatment(evidence);
  const statutoryLaw = kind === 'e' ? findStatutoryLaw(evidence?.statutoryCode) : undefined;
  const issue = variablePrerequisiteIssue(amount, evidence)
    || (!evidence?.confirmed ? 'Conferma la voce dopo il riscontro dello stanziamento. Puoi proseguire in bozza.' : '');
  const normativeRef = kind ? variableCatalog[kind].shortRef : previous?.normativeRef;
  const statutorySource = statutoryLaw?.normativeSource ?? (kind === 'e' ? evidence?.reason : undefined);
  const limitReference = statutoryLaw?.limitReference ?? (kind ? variableCatalog[kind].limitReference : undefined);
  return { ...previous, id, amount, component: kind === 'regione' ? 'STABLE' : 'VARIABLE', operation: 'ADDITION',
    competenceYear: 2027, source: previous?.source ?? 'MANUAL', normativeRef, status: issue ? 'UNDETERMINED' : 'VALID',
    art23Treatment: treatment, provenance: { ...evidence, statutorySource, limitReference, description: kind ? variableTitles[kind] : undefined, reason: issue || evidence?.reason || statutoryLaw?.limitReference } };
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

export function variableResourceChecks(annual: AnnualData) {
  const facts = annual.costituzione2027;
  const resources = facts?.resources ?? [];
  const region = annual.entityClassification?.entityType === 'REGIONE';
  const identities = new Map<string, number>();
  const identity = (e?: VariableEvidence2027) => e?.act?.trim() && e.title?.trim()
    ? [e.act, e.title].map(x => x.trim().toLocaleLowerCase('it-IT')).join('|') : undefined;
  for (const e of [...Object.values(facts?.existing ?? {}), ...resources]) {
    const key = identity(e);
    if (key) identities.set(key, (identities.get(key) ?? 0) + 1);
  }
  const seenIds = new Set<string>();
  return resources.map(row => {
    const duplicate = (identities.get(identity(row) ?? '') ?? 0) > 1 || seenIds.has(row.id);
    seenIds.add(row.id);
    const specialIssue = duplicate ? 'Riconcilia la risorsa già registrata con lo stesso atto e titolo.'
      : regionalIssue(row, row.amount, region);
    return { specialIssue, issue: specialIssue || variablePrerequisiteIssue(row.amount ?? null, row) };
  });
}

export function resolveReduction2027(
  row: FundReduction2027,
  target?: FundLedgerEntry,
  subjectCapAvailable?: number,
) {
  const spec = findReductionType(row.code);
  const effectiveAbsorbed = spec ? (row.absorbed ?? 0) : row.absorbed;
  const delta = row.amount == null || effectiveAbsorbed == null ? undefined : sum(row.amount, -effectiveAbsorbed);
  const effectiveTitle = row.title?.trim() || (spec && spec.code !== 'D.15' ? spec.label : '');
  const effectiveReason = row.reason?.trim() || (spec && spec.code !== 'D.15' ? spec.normativeSource : row.title?.trim() ?? '');
  let issue = '';
  if (spec?.isCapAdjustment) {
    if (delta == null || delta < 0 || !effectiveTitle || !effectiveReason) {
      issue = 'Indica l’importo della decurtazione (non inferiore all’eventuale quota già assorbita).';
    } else if (subjectCapAvailable != null && delta > subjectCapAvailable) {
      issue = 'La decurtazione per rispetto del limite supera le risorse soggette al tetto attualmente documentate.';
    }
  } else if (!target || target.operation !== 'ADDITION' || target.economicEffect === false) {
    issue = 'Scegli la risorsa o la base interessata.';
  } else if (delta == null || delta < 0 || !effectiveTitle || !effectiveReason) {
    issue = spec
      ? spec.code === 'D.15'
        ? 'Indica il titolo giuridico e l’importo della decurtazione.'
        : 'Indica l’importo della decurtazione (non inferiore all’eventuale quota già assorbita).'
      : 'Acquisisci titolo, motivazione, importo e quota già assorbita, anche se pari a zero.';
  } else if (spec && !spec.allowedComponents.includes(target.component)) {
    issue = `Questa decurtazione (${spec.code}) deve essere imputata alla componente stabile.`;
  } else if (target.status !== 'VALID' || target.art23Treatment === 'UNDETERMINED' || delta > (target.amount ?? 0)) {
    issue = 'Riconcilia la riduzione con l’importo e il regime della voce di origine.';
  }
  const effectiveTreatment = spec?.forceArt23Treatment ?? target?.art23Treatment;
  return { delta, issue, spec, effectiveTreatment };
}

export function applyConstitution2027(annual: AnnualData, fad: Partial<FondoAccessorioDipendenteData>, entries: FundLedgerEntry[]) {
  const facts = annual.costituzione2027!;
  const overtime = resolveOvertime2027(annual, fad);
  const out = entries.flatMap(entry => {
    if (utilisation.has(entry.id) || entry.source === 'RECOVERY' || entry.id === 'CCNL_014_RECOVERY_LEGACY_2024_2025' || ['CCNL_022_CURRENT', 'CCNL_022_ANNUAL_CAP', split2018Id, savingsId].includes(entry.id)) return [];
    if (!entry.id.startsWith('LEGACY_FAD_RESOURCE:') || entry.component !== 'VARIABLE' || !entry.amount) return [entry];
    const evidence = facts.existing?.[entry.id];
    if (entry.operation === 'DEDUCTION') {
      return [{ ...entry, status: evidence?.title?.trim() && evidence?.reason?.trim() && evidence.confirmed
        ? 'VALID' as const : 'UNDETERMINED' as const, provenance: { ...evidence, reason: evidence?.reason || 'Acquisisci l’atto della decurtazione già registrata.' } }];
    }
    return [economicRow(entry.id, entry.amount, evidence, entry)];
  });
  for (const [year, letter] of [[2018, 'b'], [2021, 'c']] as const) {
    const split = resolveSplit2027(annual, year);
    const normativeRef = split.derogationActive
      ? variableCatalog[letter].shortRef + (split.derogationArt23c9Active ? ' · deroga art. 23, cc. 8 e 9' : ' · deroga art. 23, c. 8')
      : variableCatalog[letter].shortRef;
    out.push({ id: year === 2018 ? 'CCNL_022_2018_2027' : 'CCNL_022_CURRENT', component: 'VARIABLE', operation: 'ADDITION',
      competenceYear: 2027, originYear: year, amount: split.fund ?? null, art23Treatment: 'EXCLUDED',
      source: 'CALCULATED', status: split.qualified ? 'VALID' : 'UNDETERMINED', normativeRef,
      provenance: { ...split.evidence, limitReference: variableCatalog[letter].limitReference, description: variableTitles[letter], reason: split.issue || (!split.qualified ? 'Conferma il riparto.' : undefined) } });
  }
  const savings = annual.straordinario2027?.savings;
  const documentedSavings = savings?.confirmed && !overtime.savingsIssue;
  out.push({ id: savingsId, component: 'VARIABLE', operation: 'ADDITION', competenceYear: 2027, originYear: savings?.origin,
    amount: documentedSavings ? overtime.variableAddition : null, art23Treatment: 'EXCLUDED', source: 'MANUAL',
    status: documentedSavings ? 'VALID' : 'UNDETERMINED', normativeRef: variableCatalog.d.shortRef,
    provenance: { act: savings?.act, limitReference: variableCatalog.d.limitReference, description: variableTitles.d, reason: documentedSavings ? undefined : 'Acquisisci l’accertamento a consuntivo o il riscontro di assenza nella scheda straordinario.' } });
  const checks = variableResourceChecks(annual);
  (facts.resources ?? []).forEach((row, i) => {
    const entry = economicRow('ART37_VAR:' + row.id, row.amount ?? null, row);
    const issue = checks[i].specialIssue;
    out.push(issue ? { ...entry, id: entry.id + ':check:' + i, status: 'UNDETERMINED', art23Treatment: 'UNDETERMINED',
      provenance: { ...row, description: row.kind ? variableTitles[row.kind] : undefined, reason: issue } } : entry);
  });
  const validAdditions = out.filter(entry => entry.operation === 'ADDITION' && entry.economicEffect !== false);
  const additions = new Map(out.filter(entry => entry.operation === 'ADDITION').map(entry => [entry.id, entry]));
  const validSubjectAdditions = sum(
    ...validAdditions
      .filter(entry => entry.status === 'VALID' && entry.art23Treatment === 'SUBJECT')
      .map(entry => entry.amount ?? 0),
  );
  const variableSubjectAdditions = sum(
    ...validAdditions
      .filter(entry => entry.status === 'VALID' && entry.art23Treatment === 'SUBJECT' && entry.component === 'VARIABLE')
      .map(entry => entry.amount ?? 0),
  );
  const reductions = (facts.reductions ?? []).map((row, index) => {
    const target = additions.get(row.target ?? '');
    const { delta, issue, spec, effectiveTreatment } = resolveReduction2027(row, target, validSubjectAdditions);
    return { row, target, delta, issue, spec, effectiveTreatment, index };
  });
  const grouped = new Map<string, number>();
  let capAdjustmentGrouped = 0;
  let otherVariableSubjectCuts = 0;
  for (const { row, target, delta, issue, spec, effectiveTreatment } of reductions) {
    if (!row.confirmed || issue) continue;
    if (spec?.isCapAdjustment) {
      capAdjustmentGrouped = sum(capAdjustmentGrouped, delta);
    } else if (target) {
      grouped.set(target.id, sum(grouped.get(target.id), delta));
      if (target.component === 'VARIABLE' && effectiveTreatment === 'SUBJECT') {
        otherVariableSubjectCuts = sum(otherVariableSubjectCuts, delta);
      }
    }
  }
  let remainingVarSubject = sum(variableSubjectAdditions, -otherVariableSubjectCuts);
  for (const { row, target, delta, issue, spec, effectiveTreatment, index } of reductions) {
    const rowTitle = row.title?.trim() || spec?.label || '';
    const duplicate = reductions.some(other => other.index !== index && (
      other.row.id === row.id || (!!row.act?.trim() && !!rowTitle
      && other.row.act?.trim().toLowerCase() === row.act.trim().toLowerCase()
      && (other.row.title?.trim() || other.spec?.label || '').toLowerCase() === rowTitle.toLowerCase()
      && (spec?.isCapAdjustment && other.spec?.isCapAdjustment ? true : other.row.target === row.target))));
    const failure = issue || (duplicate ? 'Riconcilia le riduzioni dello stesso atto sulla stessa voce.'
      : spec?.isCapAdjustment
        ? (capAdjustmentGrouped > validSubjectAdditions
            ? 'Le riduzioni complessive per rispetto del limite superano le risorse soggette al tetto.'
            : !row.confirmed ? 'Conferma la riduzione dopo il riscontro dell’atto.' : '')
        : target && (grouped.get(target.id) ?? 0) > (target.amount ?? 0) ? 'Le riduzioni complessive superano la risorsa disponibile.'
          : !row.confirmed ? 'Conferma la riduzione dopo il riscontro dell’atto.' : '');
    let component: FundLedgerEntry['component'] = target?.component ?? 'VARIABLE';
    if (spec?.isCapAdjustment && !target) {
      if (remainingVarSubject >= (delta ?? 0)) {
        component = 'VARIABLE';
        if (row.confirmed && !failure) {
          remainingVarSubject = sum(remainingVarSubject, -(delta ?? 0));
        }
      } else {
        component = 'STABLE';
      }
    }
    const normativeRef = spec ? `${spec.code} · ${spec.normativeSource} (RGS ${spec.rgsCode})` : row.title;
    const description = spec
      ? `${spec.code} · ${spec.code === 'D.15' && row.title?.trim() ? row.title.trim() : spec.label}`
      : row.reason ? 'Decurtazione · ' + row.reason : 'Decurtazione';
    out.push({ id: 'ART37_CUT:' + row.id + (duplicate ? ':' + index : ''), amount: delta ?? null, source: 'MANUAL',
      component, operation: 'DEDUCTION', competenceYear: 2027,
      art23Treatment: effectiveTreatment ?? 'UNDETERMINED', status: failure ? 'UNDETERMINED' : 'VALID', normativeRef,
      provenance: { ...row, description, reason: failure || row.reason || spec?.limitEffect } });
  }
  return out;
}
