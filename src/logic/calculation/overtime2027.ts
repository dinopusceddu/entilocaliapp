import type { AnnualData, FondoAccessorioDipendenteData } from '../../domain';
import {
  findOvertimeReduction,
  findOvertimeSource,
  overtimeFadKeys,
} from '../../domain/overtime2027';
import FinancialMath from '../../utils/financialMath';
import { calculateStraordinarioIncrement } from '../wizard2026/straordinarioIncrement';

const sum = FinancialMath.sumAll;

export function resolveOvertime2027(annual: AnnualData, fad: FondoAccessorioDipendenteData, preview = false) {
  const { stable, increment, savings, specific, specificNone, reductions } = annual.straordinario2027 ?? {};
  const start = annual.fondoLavoroStraordinario;
  const [cut, increase, economy] = [fad[overtimeFadKeys.stable], annual.incrementoFondoStraordinario, fad[overtimeFadKeys.savings]];
  const legacyDeduction = annual.riduzioneFondoParteStabile ? increase : undefined;
  const deduction = fad[overtimeFadKeys.deduction] ?? legacyDeduction;
  const legacyExcluded = annual.quadroRisorse2027?.overtimeExcluded;

  const stableIssue = cut == null ? 'Indicare l’importo della riduzione stabile.'
    : stable?.consolidated == null || stable.ordinaryNet == null ? 'Verificare il consolidato e se lo stanziamento di partenza è già al netto.'
    : start == null || (!stable.ordinaryNet && cut > start) ? 'Verificare che lo stanziamento di partenza copra la riduzione.' : '';
  const incrementIssue = increase == null ? 'Indicare l’importo dell’incremento.'
    : start == null ? 'Acquisire lo stanziamento di partenza.'
    : increment?.ordinaryIncludes == null ? 'Indicare se lo stanziamento di partenza comprende già l’incremento.'
    : increment.ordinaryIncludes && increase > start ? 'L’incremento già compreso supera lo stanziamento di partenza.'
    : annual.hasDirigenza == null ? 'Indicare nella scheda Dati dell’ente se l’ente ha dirigenza.'
    : annual.hasDirigenza === false && deduction == null ? 'Indicare la quota finanziata da riduzione del Fondo, anche se attestata a zero.'
    : (deduction ?? 0) > increase ? 'La riduzione del Fondo supera l’incremento da finanziare.'
    : annual.hasDirigenza === true && deduction ? 'Per un ente con dirigenza la riduzione del Fondo deve essere pari a zero.'
    : deduction && !(increment.agreementVerified ?? increment.agreement?.trim()) ? 'Conferma la previa contrattazione integrativa.' : '';
  const savingsIssue = economy == null ? 'Indicare le economie accertate a consuntivo.'
    : savings?.origin !== annual.annoRiferimento - 1 ? 'Indicare l’esercizio precedente come anno di provenienza.'
    : savings.used == null ? 'Indicare la quota già utilizzata, anche se attestata a zero.'
    : savings.used > economy ? 'La quota già utilizzata supera le economie accertate.' : '';
  const applyStable = !stableIssue && (preview || stable?.confirmed);
  const applyIncrement = !incrementIssue && (preview || increment?.confirmed);
  const applySavings = !savingsIssue && (preview || savings?.confirmed);
  const ordinaryCut = applyStable && !stable?.ordinaryNet ? cut! : 0;
  const stableAddition = applyStable && !stable?.consolidated ? cut! : 0;
  const income = applyIncrement && !increment?.ordinaryIncludes ? increase! : 0;
  const fundDeduction = applyIncrement ? deduction ?? 0 : 0;
  const variableAddition = applySavings ? sum(economy, -(savings?.used ?? 0)) : 0;
  const issues: string[] = [];
  const stablePending = Boolean(((cut != null && cut > 0) || stable?.confirmed) && (stableIssue || !stable?.confirmed));
  const deductionPending = Boolean(deduction && (incrementIssue || !increment?.confirmed));
  if (stablePending) issues.push(stableIssue || 'Confermare la riduzione stabile nella scheda straordinario.');
  if ((increase != null && increase > 0) || deduction || increment?.confirmed) {
    if (incrementIssue || !increment?.confirmed) issues.push(incrementIssue || 'Confermare l’incremento nella scheda straordinario.');
  }
  if ((economy != null && economy > 0) || savings?.confirmed) {
    if (savingsIssue || !savings?.confirmed) issues.push(savingsIssue || 'Confermare le economie una volta accertate a consuntivo.');
  }

  const seen = new Set<string>();
  const duplicateIds = new Set((specific ?? []).filter(row => {
    if (seen.has(row.id)) return true;
    seen.add(row.id);
    return false;
  }).map(row => row.id));
  const specificRows = (specific ?? []).map(row => {
    const sourceSpec = findOvertimeSource(row.sourceCode);
    const effectiveTreatment = sourceSpec?.limitRegime === 'EXCLUDED' ? 'excluded' : row.treatment;
    const hasKindOrSource = Boolean(row.kind || row.sourceCode);
    const needsCustomTitle = row.sourceCode === 'S.24' && !row.title?.trim() && !row.fundingTitle?.trim();
    const exclusionOk = sourceSpec?.limitRegime === 'EXCLUDED' || Boolean(row.exclusionVerified ?? row.exclusionTitle?.trim());
    const issue = duplicateIds.has(row.id) ? 'Risorsa ripetuta. Riconciliare la registrazione.'
      : !hasKindOrSource || row.amount == null ? 'Indicare la fattispecie e l’importo documentato.'
      : needsCustomTitle ? 'Indicare il titolo giuridico della disposizione speciale.'
      : effectiveTreatment === 'excluded' && !exclusionOk
        ? 'Verifica il titolo di esclusione dal limite, poi apri Modifica e seleziona «Titolo di esclusione dal limite verificato».'
      : !effectiveTreatment
        ? 'Indicare se la quota è esclusa o rilevante ai fini del limite.' : '';
    if (issue || !row.confirmed) issues.push(issue || 'Confermare la risorsa per disposizione di legge.');
    return { ...row, sourceSpec, effectiveTreatment, issue, applied: !issue && (preview || row.confirmed === true) };
  });

  const seenReductions = new Set<string>();
  const duplicateReductionIds = new Set((reductions ?? []).filter(row => {
    if (seenReductions.has(row.id)) return true;
    seenReductions.add(row.id);
    return false;
  }).map(row => row.id));
  const reductionRows = (reductions ?? []).map(row => {
    const spec = findOvertimeReduction(row.code);
    const effectiveAbsorbed = row.absorbed ?? 0;
    const delta = row.amount == null ? undefined : sum(row.amount, -effectiveAbsorbed);
    const effectiveTreatment = spec?.forceTreatment ?? row.treatment;
    const issue = duplicateReductionIds.has(row.id) ? 'Riduzione ripetuta. Riconciliare la registrazione.'
      : !row.code ? 'Selezionare la tipologia di riduzione (R.01–R.10).'
      : delta == null || delta < 0 ? 'Indicare l’importo della riduzione (non inferiore all’eventuale quota già incorporata).'
      : row.code === 'R.10' && !row.title?.trim() ? 'Indicare il titolo giuridico della riduzione.'
      : !effectiveTreatment ? 'Indicare se la riduzione incide sulle risorse soggette o escluse dal limite.' : '';
    if (issue || !row.confirmed) issues.push(issue || 'Confermare la riduzione del Fondo straordinario.');
    return { ...row, spec, delta, effectiveTreatment, issue, applied: !issue && (preview || row.confirmed === true) };
  });

  if (legacyExcluded && !specific?.length) issues.push('Qualificare separatamente il totale preesistente delle esclusioni.');
  if (specificNone && specific?.length) issues.push('Riconciliare l’attestazione di assenza con le risorse specifiche registrate.');
  const specificKnown = !!specific?.length || specificNone || legacyExcluded === 0;
  const specificSubject = sum(...specificRows.filter(row => row.applied && row.effectiveTreatment === 'included').map(row => row.amount));
  const specificExcluded = specificKnown ? sum(...specificRows.filter(row => row.applied && row.effectiveTreatment === 'excluded').map(row => row.amount)) : 0;

  const ordinary = start == null ? undefined : sum(calculateStraordinarioIncrement({
    fondoStraordinarioOrdinarioAnnoCorrente: start, riduzioneStabileStraordinarioArt67: ordinaryCut,
    quotaFinanziataConCapienzaArt23: income, quotaFinanziataConRiduzioneFondo: 0,
  }).straordinarioOrdinarioSoggettoArt23);

  const reductionSubject = sum(...reductionRows.filter(row => row.applied && row.effectiveTreatment === 'included').map(row => row.delta));
  const reductionExcluded = sum(...reductionRows.filter(row => row.applied && row.effectiveTreatment === 'excluded').map(row => row.delta));
  const totalReductions = sum(ordinaryCut, reductionSubject, reductionExcluded);

  if (ordinary != null && reductionSubject > sum(ordinary, specificSubject)) {
    issues.push('Le riduzioni sulle risorse soggette al limite superano la dotazione ordinaria e le quote rilevanti.');
  }
  if (specificKnown && reductionExcluded > specificExcluded) {
    issues.push('Le riduzioni sulle risorse escluse dal limite superano gli stanziamenti esclusi documentati.');
  }

  const subject = ordinary == null ? undefined : Math.max(0, sum(ordinary, specificSubject, -reductionSubject));
  const excluded = specificKnown ? Math.max(0, sum(specificExcluded, -reductionExcluded)) : undefined;
  const specificComplete = specificKnown && !specificRows.some(row => !row.applied) && !reductionRows.some(row => !row.applied) && !(legacyExcluded && !specific?.length);
  const total = subject == null || !specificComplete ? undefined : sum(subject, excluded);

  return {
    start, ordinary, subject, excluded, total, issues, stableIssue, incrementIssue, savingsIssue,
    specificRows, reductionRows, reductionSubject, reductionExcluded, totalReductions,
    specificSubject, specificExcluded,
    stableAddition, fundDeduction, variableAddition, legacyExcluded, deduction, stablePending, deductionPending,
  };
}
