import type { CalculationResult, NormalizedInput } from '../../domain';
import { current2027Labels, type Current2027Component, type Current2027Row } from '../../domain/current2027';
import { affectsArt23, eqWith2027Splits } from './constitution2027';
import { resolveDirigenza2027Analysis } from './dirigenza2027';
import { resolveEq2027Analysis } from './eq2027';
import { resolveSegretario2027Analysis } from './segretario2027';
import FinancialMath from '../../utils/financialMath';
import { resolveOvertime2027 } from './overtime2027';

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
  const eqAnalysis = resolveEq2027Analysis(annualData, fondi.eq, fondi.dipendente, facts?.eqRecoveryExcluded ?? 0);
  const dirigenza2027 = resolveDirigenza2027Analysis(annualData, fondi.dirigenza);
  const segretario2027 = resolveSegretario2027Analysis(annualData, secretary, fondi.dirigenza);
  const available = !!comp;
  const secretaryPercent = secretary.fin_percentualeCoperturaPostoSegretario;
  const secretaryReady = review?.secretaryMode === 'shared'
    ? secretaryPercent != null && secretaryPercent > 0 && secretaryPercent < 100
    : review?.secretaryMode === 'scavalco'
      ? true
      : review?.secretaryMode === 'entity' && (secretaryPercent == null || secretaryPercent === 100);
  const overtime = facts?.overtime ?? resolveOvertime2027(annualData, fondi.dipendente);
  const hasResource = (fields: object, prefixes: RegExp) => Object.entries(fields).some(([key, amount]) =>
    prefixes.test(key) && typeof amount === 'number');
  const d27 = annualData.dirigenza2027;
  const hasDirigenza2027Input =
    Boolean(d27?.conditionalItems?.length) ||
    Boolean(
      d27 &&
        Object.entries(d27).some(
          ([key, value]) =>
            key !== 'conditionalItems' &&
            key !== 'base2020IncludesRia' &&
            key !== 'base2020Includes153' &&
            key !== 'pnrrExtensionConfirmed' &&
            typeof value === 'number'
        )
    );
  const s27 = annualData.segretario2027;
  const hasSegretario2027Input =
    Boolean(s27?.conditionalItems?.length) ||
    Boolean(
      s27 &&
        Object.entries(s27).some(
          ([key, value]) =>
            key !== 'conditionalItems' &&
            key !== 'ms2018' &&
            key !== 'ms2021' &&
            key !== 'welfareAlternativo080' &&
            key !== 'simulatoreLimite2016Convenzione' &&
            key !== 'simulatorePercentualeEnte2016' &&
            key !== 'dl19PosizioneBaseArt58c1' &&
            typeof value === 'number'
        )
    );
  const entered = {
    dipendente: hasResource(fondi.dipendente, /^(st|vs|vn)_/) ||
      (annualData.risorseStabili2027 != null && annualData.aperturaFondo2027?.stableAmount != null),
    eq:
      hasResource(eq, /^(ris_|va_incremento022|va_dl25)/) ||
      typeof eq.fin_art23c2_adeguamentoTetto2016 === 'number' ||
      (facts?.eqRecoveryExcluded ?? 0) > 0,
    dirigenza:
      hasResource(fondi.dirigenza, /^(st|va)_/) ||
      typeof fondi.dirigenza?.lim_art23c2_DLGS75_2017_adeguamentoAnnualeTetto2016 === 'number' ||
      typeof fondi.dirigenza?.lim_art4_DL16_2014_misureMancatoRispettoVincoli === 'number' ||
      hasDirigenza2027Input,
    segretario: hasResource(secretary, /^(st|va)_/) || hasSegretario2027Input,
    straordinario: overtime.start != null || overtime.excluded != null,
  };
  const sharedSecretary = review?.secretaryMode === 'shared' && secretaryReady && secretaryPercent != null && entered.segretario
    ? { gross: segretario2027.sharedGrossTotal, share: segretario2027.sharedEntityTotal } : undefined;
  const values = {
    dipendente: { total: ledger?.verifiedTotal, subject: comp?.comparto, excluded: ledger?.verifiedArt23Excluded },
    eq: { total: funds?.eq.summary.totaleFondo, subject: comp?.eq,
      excluded: available ? eqAnalysis.excludedNet : undefined },
    dirigenza: { total: funds?.dirigenza.summary.totaleFondo, subject: dirigenza?.subjectAmount ?? undefined,
      excluded: dirigenza?.excludedAmount ?? undefined },
    segretario: {
      total: secretaryReady ? segretario2027.entityTotal : undefined,
      subject: secretaryReady ? (available ? comp?.segretario : segretario2027.subjectAmount) : undefined,
      excluded: secretaryReady ? segretario2027.excludedTotal : undefined,
    },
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
    if (id === 'segretario' && notApplicable && segretario2027.hasResidualValues) {
      issues.push('Sono presenti importi nella pagina Segretario. Verificarli prima di escludere la componente dal confronto.');
    }
    if (id === 'dirigenza' && notApplicable && dirigenza2027.hasResidualValues) {
      issues.push('Sono presenti importi nella pagina Dirigenza per un ente senza dirigenza: verificarli o azzerarli.');
    }
    if (!notApplicable) {
      if (!available || subject == null) issues.push('Quota rilevante da acquisire o verificare');
      if (!hasInput) issues.push('Acquisire un importo o registrare uno zero attestato nella voce competente');
      if (id === 'dirigenza' && annualData.hasDirigenza == null) issues.push('Indicare se l’ente ha dirigenza nel 2027');
      if (id === 'dirigenza') issues.push(...dirigenza2027.validationIssues);
      if (id === 'segretario' && !secretaryReady) issues.push('Indicare l’attribuzione e verificare la percentuale a carico dell’ente');
      if (id === 'segretario') issues.push(...segretario2027.validationIssues);
      if (id === 'segretario' && secretary.segretarioDerogaMode && secretary.segretarioDerogaMode !== 'ordinario' && !segretario2027.derogaExcludedAmount && !segretario2027.validationIssues.length)
        issues.push('Verificare l’applicabilità della deroga scelta per il segretario');
      if (id === 'straordinario') {
        if (overtime.start == null) issues.push('Acquisire lo stanziamento ordinario o il relativo zero attestato');
        if (overtime.excluded == null && !overtime.legacyExcluded) issues.push('Registrare i finanziamenti specifici o attestarne l’assenza');
        issues.push(...overtime.issues);
      }
      if (id === 'eq') {
        issues.push(...eqAnalysis.issues);
      }
      if (id === 'dipendente' && ledger?.entries.some(entry => entry.id !== 'OVERTIME_ART23_CURRENT' && entry.status !== 'VALID' && (!annualData.costituzione2027 || affectsArt23(entry))))
        issues.push('Completare le istruttorie delle voci del Fondo dipendenti');
      if (id !== 'dipendente' && reconciliation) issues.push('Riconciliare la differenza tra importo corrente e quote classificate');
    }
    if (!notApplicable && evidence?.confirmed !== true) issues.push('Confermare le quote e gli eventuali zeri sugli atti');
    const documented = !notApplicable && !issues.length;
    const status = notApplicable ? 'Inapplicabile'
      : documented ? total === 0 && subject === 0 && excluded === 0 ? 'Zero attestato' : 'Documentato'
      : hasInput ? 'Proposto in bozza' : 'Da acquisire';
    return { id, evidence, status, notApplicable, documented, issues, total, subject, excluded, hasInput,
      sharedSecretary: id === 'segretario' && sharedSecretary && secretaryPercent != null
        ? { gross: sharedSecretary.gross, percent: secretaryPercent, share: sharedSecretary.share } : undefined,
      reconciliation: id === 'dipendente' || notApplicable ? undefined : reconciliation };
  });
}
