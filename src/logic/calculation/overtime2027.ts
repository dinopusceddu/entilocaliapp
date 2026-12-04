import type { AnnualData, FondoAccessorioDipendenteData } from '../../domain';
import { overtimeFadKeys } from '../../domain/overtime2027';
import FinancialMath from '../../utils/financialMath';
import { calculateStraordinarioIncrement } from '../wizard2026/straordinarioIncrement';

const sum = FinancialMath.sumAll;

export function resolveOvertime2027(annual: AnnualData, fad: FondoAccessorioDipendenteData, preview = false) {
  const { stable, increment, savings, specific, specificNone } = annual.straordinario2027 ?? {};
  const start = annual.fondoLavoroStraordinario;
  const [cut, increase, economy] = [fad[overtimeFadKeys.stable], annual.incrementoFondoStraordinario, fad[overtimeFadKeys.savings]];
  const legacyDeduction = annual.riduzioneFondoParteStabile ? increase : undefined;
  const deduction = fad[overtimeFadKeys.deduction] ?? legacyDeduction;
  const legacyExcluded = annual.quadroRisorse2027?.overtimeExcluded;

  const stableIssue = cut == null ? 'Indicare l’importo della riduzione stabile.'
    : !stable?.act?.trim() ? 'Indicare l’atto che dispone la riduzione stabile.'
    : stable.consolidated == null || stable.ordinaryNet == null ? 'Verificare il consolidato e se lo stanziamento di partenza è già al netto.'
    : start == null || (!stable.ordinaryNet && cut > start) ? 'Verificare che lo stanziamento di partenza copra la riduzione.' : '';
  const incrementIssue = increase == null ? 'Indicare l’importo dell’incremento.'
    : start == null ? 'Acquisire lo stanziamento di partenza.'
    : !increment?.act?.trim() ? 'Indicare l’atto di finanziamento e la copertura di bilancio.'
    : increment.ordinaryIncludes == null ? 'Indicare se lo stanziamento di partenza comprende già l’incremento.'
    : increment.ordinaryIncludes && increase > start ? 'L’incremento già compreso supera lo stanziamento di partenza.'
    : annual.hasDirigenza == null ? 'Indicare nel quadro delle risorse se l’ente ha dirigenza.'
    : annual.hasDirigenza === false && deduction == null ? 'Indicare la quota finanziata da riduzione del Fondo, anche se attestata a zero.'
    : (deduction ?? 0) > increase ? 'La riduzione del Fondo supera l’incremento da finanziare.'
    : annual.hasDirigenza === true && deduction ? 'Per un ente con dirigenza la riduzione del Fondo deve essere pari a zero.'
    : deduction && !increment.agreement?.trim() ? 'Acquisire la previa contrattazione integrativa e inserirne gli estremi in questa scheda.' : '';
  const savingsIssue = economy == null ? 'Indicare le economie accertate a consuntivo.'
    : savings?.origin !== annual.annoRiferimento - 1 ? 'Indicare l’esercizio precedente come anno di provenienza.'
    : !savings.act?.trim() ? 'Acquisire l’atto di accertamento a consuntivo e inserirne gli estremi.'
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
    const issue = duplicateIds.has(row.id) ? 'Risorsa ripetuta. Riconciliare la registrazione.'
      : !row.kind || row.amount == null ? 'Indicare la fattispecie e l’importo documentato.'
      : !row.fundingTitle?.trim() ? 'Indicare la norma di finanziamento e l’atto di assegnazione.'
      : !row.treatment || (row.treatment === 'excluded' && !row.exclusionTitle?.trim())
        ? 'Acquisire il titolo di esclusione dal limite oppure qualificare la quota come rilevante.' : '';
    if (issue || !row.confirmed) issues.push(issue || 'Confermare la risorsa per disposizione di legge.');
    return { ...row, issue, applied: !issue && (preview || row.confirmed === true) };
  });
  if (legacyExcluded && !specific?.length) issues.push('Qualificare separatamente il totale preesistente delle esclusioni.');
  if (specificNone && specific?.length) issues.push('Riconciliare l’attestazione di assenza con le risorse specifiche registrate.');
  const specificKnown = !!specific?.length || specificNone || legacyExcluded === 0;
  const specificSubject = sum(...specificRows.filter(row => row.applied && row.treatment === 'included').map(row => row.amount));
  const excluded = specificKnown ? sum(...specificRows.filter(row => row.applied && row.treatment === 'excluded').map(row => row.amount)) : undefined;
  const ordinary = start == null ? undefined : sum(calculateStraordinarioIncrement({
    fondoStraordinarioOrdinarioAnnoCorrente: start, riduzioneStabileStraordinarioArt67: ordinaryCut,
    quotaFinanziataConCapienzaArt23: income, quotaFinanziataConRiduzioneFondo: 0,
  }).straordinarioOrdinarioSoggettoArt23);
  const subject = ordinary == null ? undefined : sum(ordinary, specificSubject);
  const specificComplete = specificKnown && !specificRows.some(row => !row.applied) && !(legacyExcluded && !specific?.length);
  const total = subject == null || !specificComplete ? undefined : sum(subject, excluded);
  return { start, ordinary, subject, excluded, total, issues, stableIssue, incrementIssue, savingsIssue, specificRows,
    stableAddition, fundDeduction, variableAddition, legacyExcluded, deduction, stablePending, deductionPending };
}
