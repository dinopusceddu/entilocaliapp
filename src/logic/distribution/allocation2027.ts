import type { CalculationResult, FundData, FundLedgerEntry } from '../../domain';
import { allocationInstitutes, allocationKeys, allowanceAllocationKinds, performanceInstitutes, type AllocationInstitute, type AllocationRow2027 } from '../../domain/allocation2027';
import { resolveUses2027 } from './uses2027';
import { calculateVacationAccessoryDailyAllowance } from '../ccnl2025_2027PayslipEngine';
import { formatCurrency } from '../../utils/formatters';

// Use integer cents for both thresholds. A tie at half never satisfies prevalence.
const cents = (amount?: number | null) => Math.round((amount ?? 0) * 100);
const total = (amounts: number[]) => amounts.reduce((sum, amount) => sum + amount, 0);
const amount = (value: number) => value / 100;
const text = (value?: string) => !!value?.trim();
const euro = (value: number) => formatCurrency(amount(value));

const legacyRestrictedSources: Record<string, string> = {
  p_compensiMessiNotificatori: 'vn_art54_art67c3f_rimborsoSpeseNotifica',
  p_compensiCaseGioco: 'vs_art67c3g_personaleCaseGioco',
  p_incentiviIMUTARI: 'vn_l145_art1c1091_incentiviRiscossioneIMUTARI',
  p_incentiviFunzioniTecnichePost2018: 'vn_art15c1k_art67c3c_incentiviTecniciCondoni',
  p_incentiviCondonoFunzioniTecnichePre2018: 'vn_art15c1k_art67c3c_incentiviTecniciCondoni',
};

type LedgerEvidence = { kind?: string; title?: string; description?: string; act?: string; source?: string; target?: string; included?: number };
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
  year?: number;
};

export function projectVacationAllowance2027(input?: AllocationRow2027['vacation']) {
  const { previousYearShift, previousYearExternalService, previousYearWorkingConditions, vacationDays } = input ?? {};
  if (previousYearShift == null || previousYearExternalService == null || previousYearWorkingConditions == null || vacationDays == null
    || ![previousYearShift, previousYearExternalService, previousYearWorkingConditions].every(value => Number.isFinite(value) && value >= 0)
    || !Number.isSafeInteger(vacationDays) || vacationDays < 0) return undefined;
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
  const unidentifiedCuts = valid.filter(entry => entry.component === 'VARIABLE' && entry.operation === 'DEDUCTION'
    && cents(entry.amount) !== 0 && !evidence(entry).target);
  const excluded = total(basisRows.filter(row => row.exclusion).map(row => row.net ?? 0));
  const documented = result?.compliance?.art23c2?.status !== 'STALE' && !!result?.canonicalFund
    && variable.every(entry => entry.status === 'VALID' && entry.amount != null)
    && (!unidentifiedCuts.length || !basisRows.some(row => row.exclusion && (row.net ?? 0) > 0));
  const knownBase = total(basisRows.filter(row => !row.exclusion).map(row => row.net ?? 0))
    - total(unidentifiedCuts.map(entry => cents(entry.amount)));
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
    const kind = evidence(entry).kind;
    const allowed = kind === 'e' ? 'statutory' : kind === 'messi' ? 'notices' : kind === 'gioco' ? 'gaming' : undefined;
    sources.push({ id: row.id, name: evidence(entry).title || evidence(entry).description || row.destination,
      component: row.component, capacity: cents(row.amount), counted: row.component === 'VARIABLE' && !!entry && !exclusion(entry),
      reserved: true, destination: row.destination, act: row.act, allowed });
  }
  for (const row of uses.residues.filter(item => !item.issue && item.origin)) sources.push({
    id: 'residue:' + row.id, name: 'Residuo ' + row.year + ' · ' + row.reference, component: row.origin!,
    capacity: cents(row.amount), counted: false, reserved: !!row.restriction?.trim(),
    destination: row.restriction, act: row.act, year: row.year,
  });

  const baseRows = draft?.rows ?? recoverAllocationRows(fund).map(row => {
    const source = sources.find(item => item.reserved && item.allowed === row.institute && row.recovered
      && item.id === 'LEGACY_FAD_RESOURCE:' + legacyRestrictedSources[row.recovered]);
    return source ? { ...row, source: source.id } : row;
  });
  const reservedRows: AllocationRow2027[] = sources.filter(source => source.reserved)
    .filter(source => !baseRows.some(row => row.id === 'vincolo:' + source.id || row.recovered && row.source === source.id)).map(source => ({
      id: 'vincolo:' + source.id, institute: source.allowed, source: source.id,
      proposed: source.allowed ? amount(source.capacity!) : undefined,
    }));
  const rows = [...reservedRows, ...baseRows];
  const sourceById = new Map(sources.map(source => [source.id, source]));
  const issues: { target: string; message: string }[] = [];
  const issue = (target: string, message: string) => issues.push({ target, message });
  const closeoutAct = text(draft?.closeout?.act);
  const rowSavings = (row: AllocationRow2027) => {
    const saved = cents(row.savings);
    const remaining = cents(row.agreed) - cents(row.paid);
    return closeoutAct && saved > 0 && saved <= remaining ? saved : 0;
  };
  const outstandingFor = (row: AllocationRow2027) => Math.max(0, cents(row.agreed) - cents(row.paid) - rowSavings(row));
  for (const row of rows) {
    const source = sourceById.get(row.source ?? '');
    if (cents(row.savings) > 0 && (!closeoutAct || cents(row.savings) > cents(row.agreed) - cents(row.paid)))
      issue(row.id, 'Per acquisire l’economia indica il prospetto di consuntivo e verifica che la quota rientri nel concordato ancora da liquidare.');
    const active = cents(row.proposed) > 0 || cents(row.agreed) > 0 || cents(row.paid) > 0;
    if (!active && !source?.reserved) continue;
    if (!row.institute || row.institute === 'legacy') issue(row.id, 'Individua l’istituto applicabile e acquisisci il titolo che consente questa destinazione.');
    if (!source) issue(row.id, 'Seleziona la fonte di finanziamento. La fonte precedente può essere cambiata nella costituzione o nelle disponibilità.');
    if (row.institute === 'newProgressions' && (!source || source.component !== 'STABLE' || source.year))
      issue(row.id, 'Copri i nuovi differenziali con risorse stabili correnti per ' + euro(Math.max(cents(row.proposed), cents(row.agreed))) + '.');
    if (row.institute === 'statutory' && source?.allowed !== 'statutory') issue(row.id, 'Collega i compensi alla risorsa vincolata prevista dall’art. 37, comma 4, lett. e).');
    if (row.institute === 'notices' && source?.allowed !== 'notices') issue(row.id, 'Usa esclusivamente le risorse vincolate ai messi notificatori.');
    if (row.institute === 'gaming' && source?.allowed !== 'gaming' && source?.id !== 'stable')
      issue(row.id, 'Usa le risorse delle case da gioco e, per l’eventuale quota scoperta, la stabile corrente generale.');
    if (source?.reserved && source.allowed && row.institute !== source.allowed)
      issue(row.id, 'Mantieni ' + euro(source.capacity!) + ' per «' + source.destination + '». Cambia l’istituto o la fonte.');
    if (source?.reserved && !source.allowed && !row.restrictionVerified)
      issue(row.id, 'Verifica nell’atto che l’istituto rispetti la destinazione «' + source.destination + '».');
    if ((!source?.reserved || !source.allowed) && !text(row.act))
      issue(row.id, source?.destination ? 'Indica l’atto che collega questo istituto al vincolo «' + source.destination + '».'
        : 'Indica il prospetto, la proposta o l’atto di questa destinazione.');
    if (row.agreed != null && !text(draft?.agreement)) issue(row.id, 'Indica gli estremi del contratto integrativo per qualificare l’importo concordato.');
    if (cents(row.paid) > cents(row.agreed)) issue(row.id, 'La liquidazione supera il concordato di ' + euro(cents(row.paid) - cents(row.agreed)) + '. Verifica entrambi gli atti.');
    if (cents(row.paid) > 0 && !text(row.paymentAct)) issue(row.id, 'Acquisisci gli estremi dell’atto di liquidazione per ' + euro(cents(row.paid)) + '.');
    for (const [topUp, allocation] of [[row.topUp, row.proposed], [row.agreedTopUp, row.agreed]]) {
      if (cents(topUp) > 0 && ((!allowanceAllocationKinds.some(kind => kind === row.institute)) || cents(topUp) > cents(allocation)))
        issue(row.id, 'La quota per raggiungere € 2,00 deve essere compresa nello stanziamento di questa indennità.');
    }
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
      || (item.source.allowed ? item.source.allowed === item.row.institute : item.row.restrictionVerified && text(item.row.act))));
    const group = total(eligible.filter(item => item.row.institute && ['a','b','c','d','e','f']
      .some(letter => letter === allocationInstitutes[item.row.institute!].ref)).map(item => item.value));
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
  const hasAgreement = text(draft?.agreement) && rows.some(row => row.agreed != null);
  const paid = total(rows.map(row => cents(row.paid)));
  const outstanding = total(rows.map(outstandingFor));
  for (const check of [proposal, ...(hasAgreement ? [agreed] : [])]) {
    const period = check === proposal ? 'Proposta' : 'Accordo';
    for (const item of check.over) issue(item.id, period + ' · La fonte «' + item.source.name + '» è superata di ' + euro(item.difference) + '. Rivedi la destinazione o correggi la fonte.');
  }

  const allowanceChecks = allowanceAllocationKinds.map(kind => {
    const input = draft?.allowances?.[kind];
    const active = rows.some(row => row.institute === kind && (cents(row.proposed) || cents(row.agreed))) || input?.applicable != null;
    const required = input?.applicable === false ? 0 : input?.daily == null ? undefined
      : input.daily >= 2 ? 0 : input.days == null ? undefined : (200 - cents(input.daily)) * input.days;
    const selected = rows.filter(row => row.institute === kind);
    const pledged = total(selected.map(row => cents(row.topUp)));
    const fromPriority = total(selected.filter(row => row.source === 'priority').map(row => cents(row.topUp)));
    const agreedPledged = total(selected.map(row => cents(row.agreedTopUp)));
    const agreedPriority = total(selected.filter(row => row.source === 'priority').map(row => cents(row.agreedTopUp)));
    const id = 'adeg-' + kind;
    if (active && (input?.applicable == null || required == null || !text(input.act))) issue(id, 'Acquisisci il prospetto del personale con misura giornaliera e giornate pertinenti o documenta l’inapplicabilità.');
    if (active && (required ?? 0) > pledged) issue(id, 'Assegna ancora ' + euro(required! - pledged) + ' per raggiungere € 2,00 al giorno.');
    if (hasAgreement && input?.applicable && (required ?? 0) > agreedPledged)
      issue(id, 'Nell’accordo mancano ' + euro(required! - agreedPledged) + ' per raggiungere € 2,00 al giorno.');
    return { kind, id, required, pledged, fromPriority, agreedPledged, agreedPriority, active };
  });
  const required = total(allowanceChecks.map(check => check.required ?? 0));
  const priorityNeed = Math.min(required, priorityCapacity ?? 0, Math.max(0, cents(uses.stableFree)));
  for (const phase of ['fromPriority', ...(hasAgreement ? ['agreedPriority'] : [])] as const) {
    const missing = priorityNeed - total(allowanceChecks.map(check => phase === 'fromPriority' ? check.fromPriority : check.agreedPriority));
    if (missing > 0) issue('priorita-indennita-2027', (phase === 'fromPriority' ? 'Proposta' : 'Accordo')
      + ' · Usa ancora ' + euro(missing) + ' della fonte stabile prioritaria dell’art. 37, comma 3, lett. a).');
  }
  if (required > 0 && priorityCapacity == null) issue('priorita-indennita-2027', 'Verifica nella stabile la disponibilità della lettera a) prima di ricorrere ad altre fonti.');
  const simulation = uses.issues.length > 0 || basis == null;
  const budget = total(rows.map(row => cents(row.budget)));
  const savingsOnAgreed = total(rows.map(rowSavings));
  const unallocated = uses.available == null || !hasAgreement ? undefined : cents(uses.available) - agreed.allocated;
  const expectedSavings = unallocated == null ? undefined : unallocated + savingsOnAgreed;
  const declaredSavings = draft?.closeout?.savings == null ? undefined : cents(draft.closeout.savings);
  const difference = expectedSavings == null || declaredSavings == null ? undefined : expectedSavings - declaredSavings;
  const closeoutReady = !simulation && hasAgreement && closeoutAct && declaredSavings != null && unallocated != null
    && unallocated >= 0 && !issues.length && !agreed.majorityGap && !agreed.performanceGap
    && agreed.restrictions.every(item => !item.unassigned);
  const closeout = { act: draft?.closeout?.act, budget, savingsOnAgreed, unallocated, expectedSavings, declaredSavings, difference,
    status: !closeoutReady ? 'DA_VERIFICARE' : difference === 0 ? 'QUADRATO' : 'SCOSTAMENTO' };
  return { uses, rows, sources, basisRows, excluded, basis, knownBase, unidentifiedCuts, proposal, agreed, hasAgreement, paid, outstanding,
    outstandingFor, closeout,
    issues, simulation, allowanceChecks, priorityCapacity, hasRecovered: rows.some(row => row.recovered) };
}
