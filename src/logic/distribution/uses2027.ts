import Big from 'big.js';
import type { AnnualData, CalculationResult, CanonicalFundResult, DistribuzioneRisorseData, PersonaleServizioDettaglio } from '../../domain';
import { allowanceTable, fixedKeys, fixedUses, type FixedCohort, type FixedUse, type FixedUseEvidence2027 } from '../../domain/uses2027';
import { mapLegacyTipologiaEnteToArt33EntityType } from '../shared/art33ApplicationPolicy';
import FinancialMath from '../../utils/financialMath';
import { resolvePersonnelUses2027 } from './personnelUses2027';
import type { VariableEvidence2027 } from '../../domain/constitution2027';

const sum = FinancialMath.sumAll;
const round = FinancialMath.roundTo2DP;

export function readFixedAmounts(data: DistribuzioneRisorseData): Record<FixedUse, number | undefined> {
  return { progression: data.u_diffProgressioniStoriche, allowance: data.u_indennitaComparto,
    nursery: data.u_incrIndennitaEducatori?.stanziate, formerVIII: data.u_indennitaEx8QF?.stanziate,
    school: data.u_incrIndennitaScolastico?.stanziate };
}

export function fixedAmountPatch(data: DistribuzioneRisorseData, kind: FixedUse, amount?: number): Partial<DistribuzioneRisorseData> {
  switch (kind) {
    case 'progression': return { u_diffProgressioniStoriche: amount };
    case 'allowance': return { u_indennitaComparto: amount };
    case 'nursery': return { u_incrIndennitaEducatori: { ...data.u_incrIndennitaEducatori, stanziate: amount } };
    case 'formerVIII': return { u_indennitaEx8QF: { ...data.u_indennitaEx8QF, stanziate: amount } };
    case 'school': return { u_incrIndennitaScolastico: { ...data.u_incrIndennitaScolastico, stanziate: amount } };
  }
}

export function isAdoptedConstitution(annual: AnnualData) {
  return annual.costituzione2027?.adoption === 'adopted';
}

export function constitutionAdoptionLabel(annual: AnnualData): string {
  if (isAdoptedConstitution(annual)) return 'Adottato';
  return annual.costituzione2027?.adoption === 'draft' ? 'In preparazione' : 'Da verificare';
}

export function isDocumentedConstitution(annual: AnnualData, canonical?: CanonicalFundResult | null) {
  return canonical?.total != null && !canonical.entries.some(row => row.economicEffect !== false && row.status !== 'VALID')
    && isAdoptedConstitution(annual) && annual.costituzione2027?.enactedTotal === canonical.total;
}

function cohortFactor(row: FixedCohort) {
  if (row.units == null || !Number.isInteger(row.units) || row.units < 0 || row.percent == null || row.percent < 0 || row.percent > 100)
    return undefined;
  return new Big(row.units).times(row.percent).div(100);
}

export function calculateAllowance2027(cohorts: FixedCohort[] = []) {
  let first = new Big(0);
  let ordinarySecond = new Big(0);
  let increment = new Big(0);
  let complete = cohorts.length > 0;
  for (const row of cohorts) {
    const factor = cohortFactor(row);
    const rate = row.area ? allowanceTable[row.area] : undefined;
    if (!factor || !rate || row.firstMonths == null || row.secondMonths == null ||
      row.firstMonths < 0 || row.firstMonths > 6 || row.secondMonths < 0 || row.secondMonths > 6) {
      complete = false;
      continue;
    }
    first = first.plus(factor.times(row.firstMonths).times(rate.ordinary));
    ordinarySecond = ordinarySecond.plus(factor.times(row.secondMonths).times(rate.ordinary));
    increment = increment.plus(factor.times(row.secondMonths).times(rate.increment));
  }
  const ordinaryFirst = round(Number(first));
  const ordinarySecondAmount = round(Number(ordinarySecond));
  const additional = round(Number(increment));
  return { complete, ordinaryFirst, ordinarySecond: ordinarySecondAmount, increment: additional,
    first: ordinaryFirst, second: sum(ordinarySecondAmount, additional), annual: sum(ordinaryFirst, ordinarySecondAmount, additional) };
}

function aggregateFixed(evidence: FixedUseEvidence2027) {
  if (!evidence.cohorts?.length) return undefined;
  let amount = new Big(0);
  for (const row of evidence.cohorts) {
    const factor = cohortFactor(row);
    if (!factor || row.months == null || row.months < 0 || row.months > 12 || row.fundMonthly == null || row.fundMonthly < 0)
      return undefined;
    amount = amount.plus(factor.times(row.months).times(row.fundMonthly));
  }
  return round(Number(amount));
}

export function resolveUses2027(annual: AnnualData, distribution: DistribuzioneRisorseData, result?: CalculationResult | null,
  employees?: readonly PersonaleServizioDettaglio[]) {
  const review = annual.utilizzi2027 ?? {};
  const canonical = result?.canonicalFund;
  const inputs = readFixedAmounts(distribution);
  const uses = review.fixed ?? {};
  const personnel = resolvePersonnelUses2027(employees);
  const personnelAllowance = { ...calculateAllowance2027(personnel.allowanceCohorts), complete: !personnel.allowanceIssues.length };
  const allowance = uses.allowance?.mode === 'personnel' ? personnelAllowance : calculateAllowance2027(uses.allowance?.cohorts);
  const entity = annual.entityClassification?.entityType ?? mapLegacyTipologiaEnteToArt33EntityType(annual.tipologiaEnte);
  const riparto = annual.risorseStabili2027;
  const municipalNonRecipient = riparto?.ripartoStatus === 'nonRecipient';
  const needed = entity === 'COMUNE' && !municipalNonRecipient;
  const scoped = needed ? 'ART37_B' : 'ART37_C';
  const source = canonical?.entries.find(row => row.id === scoped && row.status === 'VALID');
  const currentReductions = (target: string) => sum(...(canonical?.entries.filter(row => row.operation === 'DEDUCTION' && row.status === 'VALID'
    && (row.provenance as { target?: string } | undefined)?.target === target).map(row => row.amount) ?? []));
  const priorityAvailable = source?.amount == null ? undefined : Math.max(0, sum(source.amount, -currentReductions(scoped)));
  const allowanceApplies = uses.allowance?.mode !== 'notApplicable' && allowance.increment > 0;
  const incrementEstimated = allowanceApplies && (!entity || priorityAvailable == null);
  const priorityUsed = allowanceApplies && priorityAvailable != null ? Math.min(allowance.increment, priorityAvailable) : undefined;
  const rows = fixedKeys.map(kind => {
    const e = uses[kind] ?? {};
    const document = inputs[kind];
    const aggregate = kind === 'allowance'
      ? allowance.complete ? allowance.annual : undefined
      : aggregateFixed(e);
    const additional = kind === 'allowance' && e.includesIncrement === false ? allowance.increment : 0;
    const comparableDocument = document == null ? undefined : sum(document, additional);
    const personnelIssues = kind === 'progression' ? personnel.progressionIssues : kind === 'allowance' ? personnel.allowanceIssues : [];
    const personnelAmount = kind === 'progression' ? personnel.progression : kind === 'allowance' && personnelAllowance.complete
      ? personnelAllowance.annual : undefined;
    const chosen = e.mode === 'notApplicable' ? 0 : e.mode === 'aggregate' ? aggregate : e.mode === 'document' ? comparableDocument
      : e.mode === 'personnel' && !personnelIssues.length ? personnelAmount : undefined;
    const ignoredSchool = kind === 'school' && !uses.school && !(document ?? 0);
    const released = e.releaseAmount != null && e.releaseAmount > 0 && e.releaseCause && e.releaseMode
      && !(e.mode === 'personnel' && e.releaseMode === 'before')
      && (e.releaseMode !== 'before' || (chosen != null && e.releaseAmount <= chosen)) ? e.releaseAmount : 0;
    const effective = ignoredSchool ? 0 : chosen == null ? undefined
      : sum(chosen, e.releaseMode === 'before' && e.mode !== 'personnel' ? -released : 0);
    const issues = ignoredSchool ? [] : [
      (!e.mode || (e.imported && e.mode !== 'personnel'))
        && 'Seleziona l’origine del dato del servizio personale o attesta l’inapplicabilità.',
      e.mode && chosen == null && e.mode !== 'personnel' && 'Completa il totale documentato o i dati aggregati selezionati.',
      ...(e.mode === 'personnel' ? personnelIssues : []),
      e.mode === 'personnel' && personnelAmount == null && !personnelIssues.length && 'Seleziona una fonte valida per questo onere.',
      e.mode === 'document' && kind === 'allowance' && e.includesIncrement == null
        && 'Indica se il totale documentato comprende già l’incremento di luglio.',
      e.mode && e.mode !== 'notApplicable' && e.mode !== 'personnel' && kind === 'allowance' && !allowance.complete
        && 'Acquisisci le unità, le percentuali e i periodi di spettanza dei due semestri.',
        kind === 'allowance' && incrementEstimated && 'Verifica la tipologia dell’ente e completa il finanziamento prioritario nelle risorse stabili.',
      e.mode === 'notApplicable' && ((document ?? 0) > 0 || released > 0)
        && 'Riconcilia gli importi presenti con l’inapplicabilità indicata.',
    ].filter((issue): issue is string => typeof issue === 'string');
    const comparisonIssues = [
      ...issues,
      ...personnelIssues,
      ...(e.releaseMode === 'before' && released > 0
        ? ['L’importo applicato è al netto di somme liberate. Riconciliale prima del confronto con il prospetto del personale.'] : []),
    ];
    const personnelComparable = personnelAmount != null && effective != null
      && e.mode !== 'notApplicable' && !comparisonIssues.length;
    const amountStatus = effective == null ? 'Da acquisire' : issues.length ? 'Provvisorio' : 'Verificato';
    return { kind, title: fixedUses[kind], document, comparableDocument, aggregate, personnelAmount, personnelIssues, mode: e.mode, released, effective,
      amountStatus, comparisonIssues,
      personnelDifference: personnelComparable ? sum(personnelAmount, -effective) : undefined,
      difference: comparableDocument != null && aggregate != null ? sum(comparableDocument, -aggregate) : undefined, issues };
  });
  const fixed = sum(...rows.map(row => row.effective));
  const fixedComplete = rows.every(row => row.amountStatus === 'Verificato');
  const fixedReportAmount = fixedComplete || rows.some(row => row.mode && row.effective != null) ? fixed : undefined;
  const fixedReportLabel = fixedComplete ? 'Oneri fissi già spettanti'
    : fixedReportAmount == null ? 'Oneri fissi · da acquisire' : 'Oneri fissi · subtotale provvisorio';
  const released = sum(...rows.map(row => row.released));
  const rowsWithResidues = review.residues ?? [];
  const residueIdentity = (row: typeof rowsWithResidues[number]) =>
    row.reference?.trim() ? row.year + '|' + row.reference.trim().toLowerCase() : row.id;
  const residues = rowsWithResidues.map(row => {
    const duplicate = rowsWithResidues.filter(other => residueIdentity(other) === residueIdentity(row)).length > 1;
    const issue = duplicate ? 'Riconcilia il residuo già registrato con lo stesso esercizio e riferimento contabile.'
      : row.year == null || row.year < 1900 || row.year >= 2027 || row.amount == null
        || !row.origin
        ? 'Acquisisci esercizio, fonte stabile o variabile e quota ancora utilizzabile.' : '';
    return { ...row, issue };
  });
  const usable = residues.filter(row => !row.issue);
  const residueTotal = sum(...usable.map(row => row.amount));
  const restrictions = canonical?.entries.flatMap(row => {
    const provenance = row.provenance as Pick<VariableEvidence2027, 'destination' | 'act' | 'kind' | 'destinationRestricted'> | undefined;
    if (row.status !== 'VALID' || row.economicEffect === false || row.operation !== 'ADDITION' ||
      !provenance?.destination?.trim() || row.amount == null || row.amount <= 0) return [];
    if (provenance.kind === 'a' && provenance.destinationRestricted === false) return [];
    return [{ id: row.id, act: provenance.act, destination: provenance.destination, component: row.component,
      classification: row.art23Treatment, amount: Math.max(0, sum(row.amount, -currentReductions(row.id))) }];
  }) ?? [];
  const restrictedStable = sum(...restrictions.filter(row => row.component === 'STABLE').map(row => row.amount));
  const restrictedVariable = sum(...restrictions.filter(row => row.component === 'VARIABLE').map(row => row.amount));
  const restrictedResidues = sum(...usable.filter(row => row.restriction?.trim()).map(row => row.amount));
  const restricted = sum(restrictedStable, restrictedVariable, restrictedResidues);
  const total = canonical?.total ?? canonical?.verifiedTotal;
  const stable = canonical?.stableTotal ?? canonical?.verifiedStableTotal;
  const variable = canonical?.variableTotal ?? canonical?.verifiedVariableTotal;
  const available = total == null ? undefined : sum(total, -fixed, residueTotal);
  const free = available == null ? undefined : sum(available, -restricted);
  const stableGap = stable == null ? undefined : Math.max(0, sum(fixed, restrictedStable, -stable));
  const stale = result?.compliance?.art23c2?.status === 'STALE';
  const constituted = !stale && isDocumentedConstitution(annual, canonical);
  const issues: { title: string; message: string; source: string }[] = rows.flatMap(row => row.issues.map(message => ({ title: row.title, message, source: 'fixed-' + row.kind })));
  for (const row of residues.filter(row => row.issue)) issues.push({ title: 'Residuo ' + (row.year ?? ''), message: row.issue, source: 'uses-residue-' + row.id });
  if (!constituted) issues.push({ title: 'Costituzione', message: stale
    ? 'Attendi il ricalcolo dopo la modifica del prospetto.'
    : 'Completa le voci e l’atto di costituzione nel prospetto. La disponibilità è una simulazione.',
    source: 'prospetto-costituzione-2027' });
  if (stableGap) issues.push({ title: 'Copertura stabile', message: 'Le risorse stabili utilizzabili sono insufficienti per gli oneri fissi. Verifica gli oneri e la composizione del Fondo.', source: 'prospetto-costituzione-2027' });
  return { constituted, rows, allowance: { ...allowance, needed, incrementEstimated, priorityAvailable, priorityUsed },
    personnelVacation: {
      total: personnel.vacationTotal,
      eligibleCount: personnel.vacationEligibleCount,
      evaluatedCount: personnel.vacationEvaluatedCount,
    },
    restrictions, restrictedStable, restrictedVariable, restrictedResidues, restricted, stable, variable, stableGap,
    stableFree: stable == null ? undefined : sum(stable, -fixed, -restrictedStable),
    variableFree: variable == null ? undefined : sum(variable, -restrictedVariable),
    residueFree: sum(residueTotal, -restrictedResidues), total, fixed, fixedComplete, fixedReportAmount, fixedReportLabel,
    released, residues, residueTotal, available, free, issues };
}
