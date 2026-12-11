import type { CalculationResult, NormalizedInput } from '../../domain';
import { current2027Labels, type Current2027Component, type Current2027Row } from '../../domain/current2027';
import { affectsArt23, eqWith2027Splits } from './constitution2027';
import FinancialMath from '../../utils/financialMath';
import { resolveOvertime2027 } from './overtime2027';
import { calculateSegretarioSubFund } from './fundCalculations';

type CurrentFacts = {
  comp: NonNullable<NonNullable<CalculationResult['compliance']['art23Compliance']>['art23Componenti']>;
  ledger: CalculationResult['canonicalFund'];
  funds: CalculationResult['fondi'];
  dirigenza: NonNullable<CalculationResult['compliance']['dirigenzaArt23']>;
  eqRecoveryExcluded: number;
  overtime?: ReturnType<typeof resolveOvertime2027>;
};

export function projectCurrent2027(data: Pick<NormalizedInput, 'annualData' | 'fondi'>, facts?: CurrentFacts): Current2027Row[] {
  const { annualData, fondi } = data;
  const { segretario: secretary } = fondi;
  const eq = eqWith2027Splits(annualData, fondi.eq);
  const review = annualData.quadroRisorse2027;
  const { comp, ledger, funds, dirigenza } = facts ?? {};
  const available = !!comp;
  const secretaryPercent = secretary.fin_percentualeCoperturaPostoSegretario;
  const secretaryReady = review?.secretaryMode === 'shared'
    ? secretaryPercent != null && secretaryPercent > 0 && secretaryPercent < 100
    : review?.secretaryMode === 'entity' && (secretaryPercent == null || secretaryPercent === 100);
  const overtime = facts?.overtime ?? resolveOvertime2027(annualData, fondi.dipendente);
  const hasResource = (fields: object, prefixes: RegExp) => Object.entries(fields).some(([key, amount]) =>
    prefixes.test(key) && typeof amount === 'number');
  const entered = {
    dipendente: hasResource(fondi.dipendente, /^(st|vs|vn)_/) ||
      (annualData.risorseStabili2027 != null && annualData.aperturaFondo2027?.stableAmount != null),
    eq: hasResource(eq, /^(ris|va)_/),
    dirigenza: hasResource(fondi.dirigenza, /^(st|va)_/),
    segretario: hasResource(secretary, /^(st|va)_/),
    straordinario: overtime.start != null || overtime.excluded != null,
  };
  const sharedSecretary = review?.secretaryMode === 'shared' && secretaryReady && secretaryPercent != null && entered.segretario
    ? calculateSegretarioSubFund(secretary) : undefined;
  const values = {
    dipendente: { total: ledger?.verifiedTotal, subject: comp?.comparto, excluded: ledger?.verifiedArt23Excluded },
    eq: { total: funds?.eq.summary.totaleFondo, subject: comp?.eq,
      excluded: available ? FinancialMath.sumAll(eq.ris_incremento022MonteSalari2018, eq.va_incremento022_ms2021_eq, facts?.eqRecoveryExcluded) : undefined },
    dirigenza: { total: funds?.dirigenza.summary.totaleFondo, subject: dirigenza?.subjectAmount ?? undefined,
      excluded: dirigenza?.excludedAmount ?? undefined },
    segretario: { total: secretaryReady ? funds?.segretario.summary.totaleFondo : undefined,
      subject: secretaryReady ? comp?.segretario : undefined, excluded: secretaryReady ? comp?.segretarioQuotaEsclusaDL19_2026 : undefined },
    straordinario: { total: overtime.total, subject: overtime.subject, excluded: overtime.excluded },
  };
  return (Object.keys(current2027Labels) as Current2027Component[]).map(id => {
    const evidence = review?.evidence?.[id];
    const notApplicable = (id === 'dirigenza' && annualData.hasDirigenza === false) ||
      (id === 'segretario' && review?.secretaryMode === 'none');
    const { total, subject, excluded } = values[id];
    const hasInput = entered[id] || !!total || !!subject || !!excluded;
    const reconciliation = total != null && subject != null && excluded != null
      ? FinancialMath.roundTo2DP(total - subject - excluded) : undefined;
    const issues: string[] = [];
    if (id === 'segretario' && notApplicable && funds?.segretario.summary.totaleFondo) {
      issues.push('Sono presenti importi nella pagina Segretario. Verificarli prima di escludere la componente dal confronto.');
    }
    if (!notApplicable) {
      if (!available || subject == null) issues.push('Quota rilevante da acquisire o verificare');
      if (!hasInput) issues.push('Acquisire un importo o registrare uno zero attestato nella voce competente');
      if (id === 'dirigenza' && annualData.hasDirigenza == null) issues.push('Indicare se l’ente ha dirigenza nel 2027');
      if (id === 'segretario' && !secretaryReady) issues.push('Indicare l’attribuzione e verificare la percentuale a carico dell’ente');
      if (id === 'segretario' && secretary.segretarioDerogaMode && secretary.segretarioDerogaMode !== 'ordinario' && !excluded)
        issues.push('Verificare l’applicabilità della deroga scelta per il segretario');
      if (id === 'straordinario') {
        if (overtime.start == null) issues.push('Acquisire lo stanziamento ordinario o il relativo zero attestato');
        if (overtime.excluded == null && !overtime.legacyExcluded) issues.push('Registrare i finanziamenti specifici o attestarne l’assenza');
        issues.push(...overtime.issues);
      }
      if (id === 'dipendente' && ledger?.entries.some(entry => entry.id !== 'OVERTIME_ART23_CURRENT' && entry.status !== 'VALID' && (!annualData.costituzione2027 || affectsArt23(entry))))
        issues.push('Completare le istruttorie delle voci del Fondo dipendenti');
      if (id !== 'dipendente' && reconciliation) issues.push('Riconciliare la differenza tra importo corrente e quote classificate');
      if (!evidence?.reason?.trim()) issues.push('Motivare il trattamento delle quote. Puoi proseguire in bozza.');
    }
    if (!notApplicable && evidence?.confirmed !== true) issues.push('Confermare le quote e gli eventuali zeri sugli atti');
    const documented = !notApplicable && !issues.length;
    const status = notApplicable ? 'Inapplicabile'
      : documented ? total === 0 && subject === 0 && excluded === 0 ? 'Zero attestato' : 'Documentato'
      : hasInput ? 'Proposto in bozza' : 'Da acquisire';
    return { id, evidence, status, notApplicable, documented, issues, total, subject, excluded, hasInput,
      sharedSecretary: id === 'segretario' && sharedSecretary && secretaryPercent != null
        ? { gross: sharedSecretary.lordo, percent: secretaryPercent, share: sharedSecretary.totale } : undefined,
      reconciliation: id === 'dipendente' || notApplicable ? undefined : reconciliation };
  });
}
