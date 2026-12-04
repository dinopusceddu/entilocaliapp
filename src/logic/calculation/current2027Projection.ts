import type { CalculationResult, FundData } from '../../domain';
import { current2027Labels, type Current2027Component } from '../../domain/current2027';
import FinancialMath from '../../utils/financialMath';

export function projectCurrent2027(data: FundData, result?: CalculationResult) {
  const { annualData, fondoSegretarioComunaleData: secretary, fondoElevateQualificazioniData: eq } = data;
  const review = annualData.quadroRisorse2027;
  const comp = result?.compliance.art23Compliance?.art23Componenti;
  const ledger = result?.canonicalFund;
  const available = !!comp && !result?.monetaryIssues?.length;
  const secretaryPercent = secretary.fin_percentualeCoperturaPostoSegretario;
  const secretaryReady = review?.secretaryMode === 'shared'
    ? secretaryPercent != null && secretaryPercent > 0 && secretaryPercent < 100
    : review?.secretaryMode === 'entity' && (secretaryPercent == null || secretaryPercent === 100);
  const overtimeOrdinary = annualData.fondoLavoroStraordinario;
  const overtimeExcluded = review?.overtimeExcluded;
  const existingOvertimeIncrement = annualData.incrementoFondoStraordinario ?? 0;
  const hasResource = (fields: object, prefixes: RegExp) => Object.entries(fields).some(([key, amount]) =>
    prefixes.test(key) && typeof amount === 'number');
  const entered = {
    dipendente: hasResource(data.fondoAccessorioDipendenteData, /^(st|vs|vn)_/),
    eq: hasResource(eq, /^(ris|va)_/),
    dirigenza: hasResource(data.fondoDirigenzaData, /^(st|va)_/),
    segretario: hasResource(secretary, /^(st|va)_/),
    straordinario: overtimeOrdinary != null || overtimeExcluded != null,
  };
  const values = {
    dipendente: { total: ledger?.verifiedTotal, subject: comp?.comparto, excluded: ledger?.verifiedArt23Excluded },
    eq: { total: result?.fondi.eq.summary.totaleFondo, subject: comp?.eq,
      excluded: available ? FinancialMath.sumAll(eq.ris_incremento022MonteSalari2018 ?? 0, eq.va_incremento022_ms2021_eq ?? 0) : undefined },
    dirigenza: { total: result?.fondi.dirigenza.summary.totaleFondo, subject: result?.compliance.dirigenzaArt23?.subjectAmount ?? undefined,
      excluded: result?.compliance.dirigenzaArt23?.excludedAmount ?? undefined },
    segretario: { total: secretaryReady ? result?.fondi.segretario.summary.totaleFondo : undefined,
      subject: secretaryReady ? comp?.segretario : undefined, excluded: secretaryReady ? comp?.segretarioQuotaEsclusaDL19_2026 : undefined },
    straordinario: { total: overtimeOrdinary != null && overtimeExcluded != null && comp
      ? FinancialMath.sumAll(comp.straordinario, overtimeExcluded) : undefined,
    subject: overtimeOrdinary != null ? comp?.straordinario : undefined, excluded: overtimeExcluded },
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
    if (id === 'segretario' && notApplicable && result?.fondi.segretario.summary.totaleFondo) {
      issues.push('Sono presenti importi nella pagina Segretario. Verificarli prima di escludere la componente dal confronto.');
    }
    if (!notApplicable) {
      if (!available || subject == null) issues.push('Quota rilevante da acquisire o verificare');
      if (!hasInput) issues.push('Acquisire un importo o registrare uno zero attestato nella voce competente');
      if (id === 'dirigenza' && annualData.hasDirigenza == null) issues.push('Indicare se l’ente ha dirigenza nel 2027');
      if (id === 'segretario' && !secretaryReady) issues.push('Indicare l’attribuzione e verificare la percentuale a carico dell’ente');
      if (id === 'segretario' && secretary.segretarioDerogaMode && secretary.segretarioDerogaMode !== 'ordinario' && !excluded)
        issues.push('Verificare l’applicabilità della deroga scelta per il segretario');
      if (id === 'straordinario' && overtimeExcluded == null) issues.push('Indicare le quote escluse oppure attestare che non ve ne sono');
      if (id === 'straordinario' && existingOvertimeIncrement) issues.push('Verificare se lo stanziamento comprende già l’incremento. Raccordo al passo 09');
      if (id === 'dipendente' && ledger?.entries.some(entry => entry.id !== 'OVERTIME_ART23_CURRENT' && entry.status !== 'VALID'))
        issues.push('Completare le istruttorie delle voci del Fondo dipendenti');
      if (id === 'dipendente' && ledger?.entries.some(entry => entry.economicEffect === false && entry.id !== 'OVERTIME_ART23_CURRENT' && entry.amount))
        issues.push('Il confronto comprende poste figurative del Fondo dipendenti');
      if (id !== 'dipendente' && reconciliation) issues.push('Riconciliare la differenza tra importo corrente e quote classificate');
      if (!evidence?.source?.trim() || !evidence.reason?.trim()) issues.push('Acquisire l’atto e motivare il trattamento delle quote');
    }
    const documented = !notApplicable && !issues.length && evidence?.confirmed === true;
    const status = notApplicable ? 'Inapplicabile'
      : documented ? total === 0 && subject === 0 && excluded === 0 ? 'Zero attestato' : 'Documentato'
      : hasInput ? 'Proposto in bozza' : 'Da acquisire';
    return { id, evidence, status, notApplicable, documented, issues, total, subject, excluded, hasInput,
      reconciliation: id === 'dipendente' || notApplicable ? undefined : reconciliation };
  });
}
