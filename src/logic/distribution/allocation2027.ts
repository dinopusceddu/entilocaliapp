import type { CalculationResult, FundData, FundLedgerEntry } from '../../domain';
import {
  allocationInstitutes,
  allocationKeys,
  performanceInstitutes,
  type AllocationInstitute,
  type AllocationRow2027,
  type OrganisationalProject2027,
  type PerformanceConsuntivo2027,
} from '../../domain/allocation2027';
import type { StatutoryLawSelection } from '../../domain/constitution2027';
import { resolveUses2027 } from './uses2027';
import { resolveDistributionPersonnel } from './resolveDistributionDraftProposal';
import { projectPerformancePlan2027, type PerformancePlan2027Available } from './performancePlan2027';
import { calculateVacationAccessoryDailyAllowance } from '../ccnl2025_2027PayslipEngine';
import { formatCurrency } from '../../utils/formatters';

export const AUTO_PERFORMANCE_ROW_PREFIX = 'proposta-performance-2027:';

function splitCents(totalVal: number | undefined, partA: number, totalAmt: number): [number | undefined, number | undefined] {
  if (totalVal == null) return [undefined, undefined];
  const valCents = Math.round(totalVal * 100);
  const aCents = totalAmt > 0 ? Math.round((valCents * partA) / totalAmt) : 0;
  return [aCents / 100, (valCents - aCents) / 100];
}

function buildAutoPerformanceRows(params: {
  plan: PerformancePlan2027Available;
  availableVariableCents: number;
  projects: readonly OrganisationalProject2027[];
  consuntivo?: PerformanceConsuntivo2027;
  mirrorAgreed: boolean;
}): AllocationRow2027[] {
  const { plan, availableVariableCents, projects, consuntivo, mirrorAgreed } = params;
  const items: { idSuffix: string; institute: AllocationInstitute; amount: number; paid?: number; savings?: number; act?: string }[] = [
    {
      idSuffix: 'individual',
      institute: 'individual',
      amount: plan.individualOrdinary,
      paid: consuntivo?.individualPaid,
      savings: consuntivo?.individualSavings,
    },
    ...(plan.premiumTotal > 0
      ? [{
          idSuffix: 'individualPremium',
          institute: 'individualPremium' as const,
          amount: plan.premiumTotal,
          paid: consuntivo?.premiumPaid,
          savings: consuntivo?.premiumSavings,
        }]
      : []),
    ...(plan.organisationalNet > 0
      ? [{
          idSuffix: 'organisational',
          institute: 'organisational' as const,
          amount: plan.organisationalNet,
          paid: consuntivo?.organisationalPaid,
          savings: consuntivo?.organisationalSavings,
          act: projects.length > 0 ? 'Performance organizzativa al netto dei progetti' : undefined,
        }]
      : []),
    ...projects
      .filter(p => p.amount != null && p.amount > 0)
      .map(p => ({
        idSuffix: `project:${p.id}`,
        institute: 'organisational' as const,
        amount: p.amount!,
        paid: p.paid,
        savings: p.savings,
        act: p.title?.trim() ? `Progetto: ${p.title.trim()}` : 'Progetto di performance organizzativa',
      })),
  ];

  let remainingVarCents = Math.max(0, availableVariableCents);
  const generated: AllocationRow2027[] = [];

  for (const item of items) {
    const centsAmt = Math.round(item.amount * 100);
    if (centsAmt <= 0) continue;
    if (remainingVarCents >= centsAmt) {
      const proposed = centsAmt / 100;
      generated.push({
        id: AUTO_PERFORMANCE_ROW_PREFIX + item.idSuffix,
        institute: item.institute,
        source: 'variable',
        proposed,
        ...(mirrorAgreed ? { agreed: proposed } : {}),
        ...(item.paid != null ? { paid: item.paid } : {}),
        ...(item.savings != null ? { savings: item.savings } : {}),
        ...(item.act ? { act: item.act } : {}),
      });
      remainingVarCents -= centsAmt;
    } else if (remainingVarCents > 0) {
      const varPart = remainingVarCents;
      const stablePart = centsAmt - varPart;
      const [varPaid, stablePaid] = splitCents(item.paid, varPart, centsAmt);
      const [varSavings, stableSavings] = splitCents(item.savings, varPart, centsAmt);
      const varProposed = varPart / 100;
      const stableProposed = stablePart / 100;
      generated.push({
        id: AUTO_PERFORMANCE_ROW_PREFIX + item.idSuffix,
        institute: item.institute,
        source: 'variable',
        proposed: varProposed,
        ...(mirrorAgreed ? { agreed: varProposed } : {}),
        ...(varPaid != null ? { paid: varPaid } : {}),
        ...(varSavings != null ? { savings: varSavings } : {}),
        ...(item.act ? { act: item.act } : {}),
      });
      generated.push({
        id: AUTO_PERFORMANCE_ROW_PREFIX + item.idSuffix + ':stable',
        institute: item.institute,
        source: 'stable',
        proposed: stableProposed,
        ...(mirrorAgreed ? { agreed: stableProposed } : {}),
        ...(stablePaid != null ? { paid: stablePaid } : {}),
        ...(stableSavings != null ? { savings: stableSavings } : {}),
        ...(item.act ? { act: item.act } : {}),
      });
      remainingVarCents = 0;
    } else {
      const proposed = centsAmt / 100;
      generated.push({
        id: AUTO_PERFORMANCE_ROW_PREFIX + item.idSuffix,
        institute: item.institute,
        source: 'stable',
        proposed,
        ...(mirrorAgreed ? { agreed: proposed } : {}),
        ...(item.paid != null ? { paid: item.paid } : {}),
        ...(item.savings != null ? { savings: item.savings } : {}),
        ...(item.act ? { act: item.act } : {}),
      });
    }
  }

  return generated;
}

// Use integer cents for both thresholds. A tie at half never satisfies prevalence.
const cents = (amount?: number | null) => Math.round((amount ?? 0) * 100);
const total = (amounts: number[]) => amounts.reduce((sum, amount) => sum + amount, 0);
const amount = (value: number) => value / 100;
const euro = (value: number) => formatCurrency(amount(value));

const legacyRestrictedSources: Record<string, string> = {
  p_compensiMessiNotificatori: 'vn_art54_art67c3f_rimborsoSpeseNotifica',
  p_compensiCaseGioco: 'vs_art67c3g_personaleCaseGioco',
  p_incentiviIMUTARI: 'vn_l145_art1c1091_incentiviRiscossioneIMUTARI',
  p_incentiviFunzioniTecnichePost2018: 'vn_art15c1k_art67c3c_incentiviTecniciCondoni',
  p_incentiviCondonoFunzioniTecnichePre2018: 'vn_art15c1k_art67c3c_incentiviTecniciCondoni',
};

type LedgerEvidence = { kind?: string; code?: string; statutoryCode?: StatutoryLawSelection; statutorySource?: string; title?: string; description?: string; act?: string; source?: string; target?: string; included?: number; reason?: string };
const evidence = (entry?: FundLedgerEntry) => (entry?.provenance ?? {}) as LedgerEvidence;
const exclusion = (entry: FundLedgerEntry) => {
  const { kind } = evidence(entry);
  if (kind === 'e') return 'Art. 37, comma 4, lett. e) · Risorse previste da disposizioni di legge';
  if (kind === 'messi' || kind === 'gioco') return 'Art. 37, comma 6, ultimo periodo · Risorse confermate dall’art. 67, comma 3, lett. f) e g), CCNL 21.05.2018';
};

export function recoverAllocationRows(fund: Pick<FundData, 'distribuzioneRisorseData'>): AllocationRow2027[] {
  return allocationKeys.flatMap(institute => allocationInstitutes[institute].legacy.flatMap(key => {
    const saved = fund.distribuzioneRisorseData[key];
    const proposed = typeof saved === 'number' ? saved : typeof saved === 'object' ? saved.stanziate : undefined;
    const savings = typeof saved === 'object' ? saved.risparmi : undefined;
    const budget = typeof saved === 'object' ? saved.aBilancio : undefined;
    if (!proposed && !savings && !budget) return [];
    return [{ id: 'storico:' + key, institute, proposed, savings, budget, recovered: key }];
  }));
}

export type AllocationSource = {
  id: string;
  name: string;
  capacity?: number; // cents
  component: 'STABLE' | 'VARIABLE';
  counted: boolean;
  reserved?: boolean;
  destination?: string;
  act?: string;
  allowed?: AllocationInstitute;
  statutoryCode?: StatutoryLawSelection;
  normativeSource?: string;
  year?: number;
};

export function projectVacationAllowance2027(input?: AllocationRow2027['vacation']) {
  const { previousYearCombinedTotal, previousYearShift, previousYearExternalService, previousYearWorkingConditions, vacationDays } = input ?? {};
  if (vacationDays == null || !Number.isSafeInteger(vacationDays) || vacationDays < 0) return undefined;
  if (previousYearCombinedTotal != null) {
    if (!Number.isFinite(previousYearCombinedTotal) || previousYearCombinedTotal < 0) return undefined;
    return calculateVacationAccessoryDailyAllowance({
      previousYearShift: previousYearCombinedTotal,
      previousYearExternalService: 0,
      previousYearWorkingConditions: 0,
      vacationDays,
      prorateThresholdForPartTime: false,
    }, 'DAL_GEN_2027_REGIME');
  }
  if (previousYearShift == null || previousYearExternalService == null || previousYearWorkingConditions == null
    || ![previousYearShift, previousYearExternalService, previousYearWorkingConditions].every(value => Number.isFinite(value) && value >= 0)) return undefined;
  return calculateVacationAccessoryDailyAllowance({
    previousYearShift, previousYearExternalService, previousYearWorkingConditions, vacationDays, prorateThresholdForPartTime: false,
  }, 'DAL_GEN_2027_REGIME');
}

export function resolveAllocation2027(fund: Pick<FundData, 'annualData' | 'distribuzioneRisorseData'> & Partial<Pick<FundData, 'personaleServizio'>>, result?: CalculationResult | null) {
  const annual = fund.annualData;
  const draft = annual.riparto2027;
  const uses = resolveUses2027(annual, fund.distribuzioneRisorseData, result, fund.personaleServizio?.dettagli);
  const ledger = (result?.canonicalFund?.entries ?? []).filter(entry => entry.economicEffect !== false);
  const valid = ledger.filter(entry => entry.status === 'VALID');
  const currentCuts = (id: string) => total(valid.filter(entry => entry.operation === 'DEDUCTION' && evidence(entry).target === id).map(entry => cents(entry.amount)));
  const variable = ledger.filter(entry => entry.component === 'VARIABLE');
  const basisRows = variable.filter(entry => entry.operation === 'ADDITION').map(entry => ({
    id: entry.id, title: evidence(entry).title || evidence(entry).description || entry.normativeRef || entry.id,
    act: evidence(entry).act, exclusion: exclusion(entry),
    net: entry.status === 'VALID' && entry.amount != null ? cents(entry.amount) - currentCuts(entry.id) : undefined,
  }));
  const capAdjustments = valid.filter(entry => entry.component === 'VARIABLE' && entry.operation === 'DEDUCTION'
    && cents(entry.amount) !== 0 && !evidence(entry).target && evidence(entry).code === 'D.03');
  const unidentifiedCuts = valid.filter(entry => entry.component === 'VARIABLE' && entry.operation === 'DEDUCTION'
    && cents(entry.amount) !== 0 && !evidence(entry).target && evidence(entry).code !== 'D.03');
  const excluded = total(basisRows.filter(row => row.exclusion).map(row => row.net ?? 0));
  const documented = result?.compliance?.art23c2?.status !== 'STALE' && !!result?.canonicalFund
    && variable.every(entry => entry.status === 'VALID' && entry.amount != null)
    && (!unidentifiedCuts.length || !basisRows.some(row => row.exclusion && (row.net ?? 0) > 0));
  const knownBase = total(basisRows.filter(row => !row.exclusion).map(row => row.net ?? 0))
    - total(unidentifiedCuts.map(entry => cents(entry.amount)))
    - total(capAdjustments.map(entry => cents(entry.amount)));
  const basis = documented && knownBase >= 0 ? knownBase : undefined;

  const sources: AllocationSource[] = [
    { id: 'stable', name: 'Stabile corrente libera', component: 'STABLE', counted: false, capacity: uses.stableFree == null ? undefined : cents(uses.stableFree) },
    { id: 'variable', name: 'Variabile corrente libera', component: 'VARIABLE', counted: true, capacity: uses.variableFree == null ? undefined : cents(uses.variableFree) },
  ];
  const priority = valid.find(row => row.id === 'ART37_A' && row.operation === 'ADDITION');
  const priorityCapacity = priority?.amount == null ? undefined : Math.max(0, cents(priority.amount) + cents(evidence(priority).included) - currentCuts(priority.id));
  sources.push({ id: 'priority', name: 'Stabile prioritaria · art. 37, comma 3, lett. a)', component: 'STABLE',
    counted: false, capacity: priorityCapacity, act: evidence(priority).source });
  for (const row of uses.restrictions.filter(item => item.amount > 0)) {
    const entry = ledger.find(item => item.id === row.id);
    const ev = evidence(entry);
    const kind = ev.kind;
    const allowed = kind === 'e' ? 'statutory' : kind === 'messi' ? 'notices' : kind === 'gioco' ? 'gaming' : undefined;
    sources.push({ id: row.id, name: ev.title || ev.description || row.destination,
      component: row.component, capacity: cents(row.amount), counted: row.component === 'VARIABLE' && !!entry && !exclusion(entry),
      reserved: true, destination: row.destination, act: row.act, allowed,
      statutoryCode: ev.statutoryCode,
      normativeSource: ev.statutorySource || (kind === 'e' ? ev.reason : undefined) });
  }
  for (const row of uses.residues.filter(item => !item.issue && item.origin)) sources.push({
    id: 'residue:' + row.id, name: 'Residuo ' + row.year + (row.reference ? ' · ' + row.reference : ''), component: row.origin!,
    capacity: cents(row.amount), counted: false, reserved: !!row.restriction?.trim(),
    destination: row.restriction, act: row.act, year: row.year,
  });

  const knownSourceIds = new Set(sources.map(source => source.id));
  const rawBaseRows = (draft?.rows ?? recoverAllocationRows(fund).map(row => {
    const source = sources.find(item => item.reserved && item.allowed === row.institute && row.recovered
      && item.id === 'LEGACY_FAD_RESOURCE:' + legacyRestrictedSources[row.recovered]);
    return source ? { ...row, source: source.id } : row;
  })).filter(
    row =>
      !row.id.startsWith(AUTO_PERFORMANCE_ROW_PREFIX) &&
      !(row.id.startsWith('vincolo:') && !knownSourceIds.has(row.source ?? '') && row.agreed == null && row.paid == null)
  );
  const reservedRows: AllocationRow2027[] = sources.filter(source => source.reserved)
    .filter(source => !rawBaseRows.some(row => row.id === 'vincolo:' + source.id || row.recovered && row.source === source.id)).map(source => ({
      id: 'vincolo:' + source.id, institute: source.allowed, source: source.id,
      proposed: source.allowed ? amount(source.capacity!) : undefined,
    }));
  const manualRows = [...reservedRows, ...rawBaseRows];
  const sourceById = new Map(sources.map(source => [source.id, source]));

  // Calcolo automatico del Budget Performance residuo (dopo F01-F06, vincoli e tutte le altre destinazioni libere)
  const isPerformanceRow = (row: AllocationRow2027) =>
    row.id.startsWith(AUTO_PERFORMANCE_ROW_PREFIX) ||
    (row.institute != null && performanceInstitutes.has(row.institute));
  const nonPerformanceFreeRows = manualRows.filter(
    row => !isPerformanceRow(row) && !sourceById.get(row.source ?? '')?.reserved
  );
  const nonPerfStable = total(
    nonPerformanceFreeRows
      .filter(row => row.source === 'stable' || row.source === 'priority')
      .map(row => cents(row.proposed))
  );
  const nonPerfVariable = total(
    nonPerformanceFreeRows
      .filter(row => row.source === 'variable')
      .map(row => cents(row.proposed))
  );
  const nonPerfTotal = total(nonPerformanceFreeRows.map(row => cents(row.proposed)));
  const performanceBudget = {
    availableTotal: uses.free == null ? undefined : Math.max(0, cents(uses.free) - nonPerfTotal),
    availableVariable: uses.variableFree == null ? undefined : Math.max(0, cents(uses.variableFree) - nonPerfVariable),
    availableStable: uses.stableFree == null ? undefined : Math.max(0, cents(uses.stableFree) - nonPerfStable),
    nonPerformanceAllocated: nonPerfTotal,
  };

  const simulation = uses.issues.length > 0 || basis == null;
  const personnelInfo = resolveDistributionPersonnel(draft?.performanceParticipants);
  const criteria = fund.distribuzioneRisorseData;
  const projects = draft?.organisationalProjects ?? [];
  const performancePlan = projectPerformancePlan2027({
    availableTotal: performanceBudget.availableTotal == null ? undefined : performanceBudget.availableTotal / 100,
    availableVariable: performanceBudget.availableVariable == null ? undefined : performanceBudget.availableVariable / 100,
    availableStable: performanceBudget.availableStable == null ? undefined : performanceBudget.availableStable / 100,
    individualPercent: criteria.criteri_percPerfIndividuale ?? 0,
    premiumPercent: criteria.criteri_percMaggiorazionePremio ?? 0,
    beneficiariesPercent: criteria.criteri_percDipendentiBonus ?? 0,
    personnelCount: personnelInfo.count,
    entityObjectives: !!criteria.art48_applicaObiettiviEnte,
    projects,
    simulation,
  });

  const hasManualPerfRows = rawBaseRows.some(r => r.institute != null && performanceInstitutes.has(r.institute));
  const shouldActivateAutoPerformance =
    !hasManualPerfRows &&
    (criteria.criteri_percPerfIndividuale != null ||
      projects.some(p => (p.amount ?? 0) > 0) ||
      draft?.performanceConsuntivo != null);
  const hasManualAgreement = manualRows.some(row => row.agreed != null);
  const autoPerformanceRows =
    shouldActivateAutoPerformance && performancePlan.status === 'AVAILABLE' && performancePlan.projectsOverflow === 0
      ? buildAutoPerformanceRows({
          plan: performancePlan,
          availableVariableCents: Math.min(performanceBudget.availableVariable ?? 0, performanceBudget.availableTotal ?? 0),
          projects,
          consuntivo: draft?.performanceConsuntivo,
          mirrorAgreed: hasManualAgreement,
        })
      : [];
  const autoPerformanceActive = autoPerformanceRows.length > 0;
  const rows = [...manualRows, ...autoPerformanceRows];

  const issues: { target: string; message: string }[] = [];
  const issue = (target: string, message: string) => issues.push({ target, message });
  if (personnelInfo.count == null || !Number.isSafeInteger(personnelInfo.count)) {
    issue('participants', 'Indicare il numero intero dei partecipanti prima di concludere il riparto.');
  } else if (personnelInfo.count === 0) {
    if (!draft?.zeroParticipantsReason?.trim()) issue('participants', 'Motivare l’assenza di partecipanti.');
    if (rows.some(row => isPerformanceRow(row) && [row.proposed, row.agreed, row.paid].some(amount => (amount ?? 0) > 0))) {
      issue('participants', 'Con zero partecipanti non è possibile assegnare o liquidare premi di performance.');
    }
  }
  const hasAgreement = rows.some(row => row.agreed != null);
  const isDistributionPhase = (draft?.phase ?? (hasAgreement || rows.some(r => r.paid != null || r.savings != null) || draft?.closeout?.savings != null ? 'distribution' : 'planning')) === 'distribution';
  const rowBudgetRef = (row: AllocationRow2027) =>
    row.agreed != null
      ? row.agreed
      : !hasAgreement && isDistributionPhase
        ? row.proposed
        : undefined;
  const rowSavings = (row: AllocationRow2027) => {
    const saved = cents(row.savings);
    const ref = rowBudgetRef(row);
    const remaining = ref != null ? cents(ref) - cents(row.paid) : 0;
    return saved > 0 && saved <= remaining ? saved : 0;
  };
  const outstandingFor = (row: AllocationRow2027) => Math.max(0, cents(rowBudgetRef(row)) - cents(row.paid) - rowSavings(row));
  for (const row of rows) {
    const source = sourceById.get(row.source ?? '');
    const ref = rowBudgetRef(row);
    if (cents(row.savings) > 0 && (ref == null || cents(row.savings) > cents(ref) - cents(row.paid)))
      issue(row.id, 'Per acquisire l’economia verifica che la quota rientri nel budget ancora da liquidare.');
    const active = cents(row.proposed) > 0 || cents(row.agreed) > 0 || cents(row.paid) > 0;
    if (!active && !source?.reserved) continue;
    if (!row.institute || row.institute === 'legacy') issue(row.id, 'Individua l’istituto applicabile e acquisisci il titolo che consente questa destinazione.');
    if (!source) issue(row.id, 'Seleziona la fonte di finanziamento. La fonte precedente può essere cambiata nella costituzione o nelle disponibilità.');
    if (row.institute === 'newProgressions' && (!source || source.component !== 'STABLE' || source.year))
      issue(row.id, 'Copri i nuovi differenziali con risorse stabili correnti per ' + euro(Math.max(cents(row.proposed), cents(row.agreed))) + '.');
    if (row.institute === 'personal' && source?.component !== 'STABLE')
      issue(row.id, 'Copri l’assegno ad personam riassorbibile (O/N15) con risorse stabili correnti coerenti con la sua natura continuativa.');
    if (row.institute === 'statutory' && source?.allowed !== 'statutory') issue(row.id, 'Collega i compensi alla risorsa vincolata prevista dall’art. 37, comma 4, lett. e).');
    if (row.institute === 'notices' && source?.allowed !== 'notices') issue(row.id, 'Usa esclusivamente le risorse vincolate ai messi notificatori.');
    if (row.institute === 'gaming' && source?.allowed !== 'gaming' && source?.id !== 'stable')
      issue(row.id, 'Usa le risorse delle case da gioco e, per l’eventuale quota scoperta, la stabile corrente generale.');
    if (source?.reserved && source.allowed && row.institute !== source.allowed)
      issue(row.id, 'Mantieni ' + euro(source.capacity!) + ' per «' + source.destination + '». Cambia l’istituto o la fonte.');
    if (source?.reserved && !source.allowed && !row.restrictionVerified)
      issue(row.id, 'Verifica nell’atto che l’istituto rispetti la destinazione «' + source.destination + '».');
    if (row.agreed != null && cents(row.paid) > cents(row.agreed)) issue(row.id, 'La liquidazione supera il concordato di ' + euro(cents(row.paid) - cents(row.agreed)) + '. Verifica entrambi gli atti.');
  }

  const checkPhase = (phase: 'proposed' | 'agreed') => {
    const values = rows.map(row => ({ row, source: sourceById.get(row.source ?? ''), value: cents(row[phase]) }));
    const allocated = total(values.map(item => item.value));
    const unrestricted = total(values.filter(item => !item.source?.reserved).map(item => item.value));
    const stable = total(values.filter(item => item.source?.id === 'stable' || item.source?.id === 'priority').map(item => item.value));
    const sumSource = (id: string) => total(values.filter(item => item.source?.id === id).map(item => item.value));
    const checkedSources = sources.filter(source => source.id !== 'priority');
    const over = checkedSources.flatMap(source => {
      const used = source.id === 'stable' ? stable : sumSource(source.id);
      if (source.capacity == null || used <= Math.max(0, source.capacity)) return [];
      const row = values.find(item => item.value > 0 && (item.source === source || source.id === 'stable' && item.source?.id === 'priority'));
      return [{ id: row?.row.id ?? 'riepilogo-riparto-2027', source, difference: used - Math.max(0, source.capacity) }];
    });
    if (sumSource('priority') > 0 && (priorityCapacity == null || sumSource('priority') > priorityCapacity)) {
      over.push({ id: values.find(item => item.source?.id === 'priority' && item.value > 0)!.row.id, source: sourceById.get('priority')!,
        difference: sumSource('priority') - (priorityCapacity ?? 0) });
    }
    const eligible = values.filter(item => item.source?.counted && (!item.source.reserved
      || (item.source.allowed ? item.source.allowed === item.row.institute : item.row.restrictionVerified)));
    const group = total(eligible.filter(item => item.row.institute && allocationInstitutes[item.row.institute].countsForMajority).map(item => item.value));
    const performance = total(eligible.filter(item => item.row.institute && performanceInstitutes.has(item.row.institute))
      .map(item => item.value));
    const majorityMinimum = basis == null ? undefined : basis === 0 ? 0 : Math.floor(basis / 2) + 1;
    const performanceMinimum = basis == null ? undefined : Math.ceil(basis * 3 / 10);
    const restrictions = sources.filter(source => source.reserved).map(source => ({
      source, allocated: sumSource(source.id), unassigned: Math.max(0, source.capacity! - sumSource(source.id)),
    }));
    const freeBalance = uses.free == null ? undefined : cents(uses.free) - unrestricted;
    return { allocated, unrestricted, over, group, performance, majorityMinimum, performanceMinimum, restrictions, freeBalance,
      reconciled: unrestricted + cents(uses.restricted) + total(restrictions.map(item => Math.max(0, item.allocated - item.source.capacity!))),
      majorityGap: majorityMinimum == null ? undefined : Math.max(0, majorityMinimum - group),
      performanceGap: performanceMinimum == null ? undefined : Math.max(0, performanceMinimum - performance) };
  };
  const proposal = checkPhase('proposed');
  const agreed = checkPhase('agreed');
  const paid = total(rows.map(row => cents(row.paid)));
  const outstanding = total(rows.map(outstandingFor));
  for (const check of [proposal, ...(hasAgreement ? [agreed] : [])]) {
    const period = check === proposal ? 'Proposta' : 'Accordo';
    for (const item of check.over) issue(item.id, period + ' · La fonte «' + item.source.name + '» è superata di ' + euro(item.difference) + '. Rivedi la destinazione o correggi la fonte.');
    for (const item of check.restrictions) {
      if (item.source.allowed === 'statutory' && item.unassigned > 0) {
        const targetRow = rows.find(row => row.source === item.source.id);
        issue(
          targetRow?.id ?? 'riepilogo-riparto-2027',
          `${period} · La voce «${item.source.name}» deve corrispondere all’importo in costituzione (${euro(item.source.capacity!)}): risultano ${euro(item.allocated)} (mancano ${euro(item.unassigned)}).`,
        );
      }
    }
  }

  const budget = total(rows.map(row => cents(row.budget)));
  const savingsOnAgreed = total(rows.map(rowSavings));
  const effectivePhaseCheck = hasAgreement ? agreed : proposal;
  const hasEffectiveAllocation = hasAgreement || (isDistributionPhase && rows.some(row => cents(row.proposed) > 0));
  const unallocated = uses.available == null || !hasEffectiveAllocation
    ? undefined
    : Math.max(0, cents(uses.available) - effectivePhaseCheck.allocated);
  const expectedSavings = unallocated == null ? undefined : unallocated + savingsOnAgreed;
  const declaredSavings = draft?.closeout?.savings == null ? undefined : cents(draft.closeout.savings);
  const difference = expectedSavings == null || declaredSavings == null ? undefined : expectedSavings - declaredSavings;

  // Controllo art. 48 maggiorazione premio individuale (solo se riga active e criteri incoerenti)
  const premiumRows = rows.filter(row => row.institute === 'individualPremium' && (cents(row.proposed) > 0 || cents(row.agreed) > 0));
  if (premiumRows.length > 0) {
    const personnelCheck = personnelInfo;
    const pctMagg = fund.distribuzioneRisorseData.criteri_percMaggiorazionePremio;
    const pctBenef = fund.distribuzioneRisorseData.criteri_percDipendentiBonus;
    if (personnelCheck.count !== null && !personnelCheck.art48Applicable) {
      issue(premiumRows[0].id, 'La maggiorazione del premio individuale (art. 48 CCNL 23.02.2026) non si applica agli enti fino a 5 dipendenti.');
    } else {
      const minPct = personnelCheck.count == null
        ? (fund.distribuzioneRisorseData.art48_applicaObiettiviEnte ? 20 : 25)
        : (fund.distribuzioneRisorseData.art48_applicaObiettiviEnte ? 20 : personnelCheck.count <= 10 ? 25 : 30);
      if (pctMagg != null && pctMagg > 0 && pctMagg < minPct) {
        issue(premiumRows[0].id, `La percentuale di maggiorazione (${pctMagg}%) è inferiore al minimo contrattuale del ${minPct}% previsto dall’art. 48.`);
      }
      if (pctBenef != null && pctBenef >= 100) {
        issue(premiumRows[0].id, 'La maggiorazione art. 48 va riservata a una quota limitata di beneficiari (< 100%), non attribuita a tutti i dipendenti.');
      }
    }
  }

  // Avvisi informativi non bloccanti (es. verifica Normattiva V04 IMU/TARI al 1.1.2027)
  const advisories: { target: string; message: string }[] = [];
  for (const source of sources) {
    if (source.statutoryCode === 'art1c1091_l145_2018') {
      const linked = rows.find(r => r.source === source.id);
      advisories.push({
        target: linked?.id ?? source.id,
        message: 'Incentivi IMU/TARI (art. 1, c. 1091, L. 145/2018): verificare la versione consolidata vigente su Normattiva al 1° gennaio 2027 prima della liquidazione.',
      });
    }
  }

  // Ripartizione economie per l'anno successivo (D.Lgs. 118/2011, all. 4/2, p. 5.2)
  const rowSource = (row: AllocationRow2027) => sourceById.get(row.source ?? '');
  const refValue = (row: AllocationRow2027) => cents(hasAgreement ? row.agreed : row.proposed);
  const agreedFreeStable = hasEffectiveAllocation
    ? total(rows.filter(r => { const s = rowSource(r); return !s?.reserved && (s?.id === 'stable' || s?.id === 'priority'); }).map(refValue))
    : undefined;
  const agreedFreeVariable = hasEffectiveAllocation
    ? total(rows.filter(r => { const s = rowSource(r); return !s?.reserved && s?.id === 'variable'; }).map(refValue))
    : undefined;
  const agreedFreeResidue = hasEffectiveAllocation
    ? total(rows.filter(r => { const s = rowSource(r); return !s?.reserved && Boolean(s?.year); }).map(refValue))
    : undefined;

  const stableUnallocated = uses.stableFree == null || agreedFreeStable == null ? 0 : Math.max(0, cents(uses.stableFree) - agreedFreeStable);
  const variableUnallocated = uses.variableFree == null || agreedFreeVariable == null ? 0 : Math.max(0, cents(uses.variableFree) - agreedFreeVariable);
  const residueUnallocated = agreedFreeResidue == null ? 0 : Math.max(0, cents(uses.residueFree) - agreedFreeResidue);

  const stableRowSavings = total(rows.filter(r => { const s = rowSource(r); return !s?.reserved && (s?.id === 'stable' || s?.id === 'priority'); }).map(rowSavings));
  const variableRowSavings = total(rows.filter(r => { const s = rowSource(r); return !s?.reserved && s?.id === 'variable'; }).map(rowSavings));
  const residueRowSavings = total(rows.filter(r => { const s = rowSource(r); return !s?.reserved && Boolean(s?.year); }).map(rowSavings));
  const restrictedUnallocated = hasEffectiveAllocation ? total(effectivePhaseCheck.restrictions.map(r => r.unassigned)) : 0;
  const restrictedRowSavings = total(rows.filter(r => rowSource(r)?.reserved).map(rowSavings));

  const stableCarryoverSavings = stableUnallocated + stableRowSavings;
  const variableBudgetSavings = variableUnallocated + variableRowSavings;
  const restrictedSavings = restrictedUnallocated + restrictedRowSavings;
  const residueSavings = residueUnallocated + residueRowSavings;

  const closeoutBaseReady = !simulation && hasEffectiveAllocation && unallocated != null
    && unallocated >= 0 && !issues.length && !effectivePhaseCheck.majorityGap && !effectivePhaseCheck.performanceGap
    && effectivePhaseCheck.restrictions.every(item => !item.unassigned);
  const closeoutStatus = !closeoutBaseReady
    ? 'DA_VERIFICARE'
    : declaredSavings == null
      ? 'AUTOMATICO'
      : difference === 0
        ? 'QUADRATO'
        : 'SCOSTAMENTO';
  const closeout = {
    act: draft?.closeout?.act, budget, savingsOnAgreed, unallocated, expectedSavings, declaredSavings, difference,
    stableCarryoverSavings, variableBudgetSavings, restrictedSavings, residueSavings,
    status: closeoutStatus,
  };
  return { uses, rows, sources, basisRows, excluded, basis, knownBase, unidentifiedCuts, proposal, agreed, hasAgreement, paid, outstanding,
    outstandingFor, performanceBudget, performancePlan, autoPerformanceActive, hasManualPerfRows, personnelCount: personnelInfo.count, art48Applicable: personnelInfo.art48Applicable,
    closeout, advisories,
    issues, simulation, allowanceChecks: [] as never[], priorityCapacity, hasRecovered: rows.some(row => row.recovered) };
}
