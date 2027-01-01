import Big from 'big.js';
import { AreaQualifica, LivelloPeo, TipoMaggiorazione, type PersonaleServizioDettaglio } from '../../domain';
import type { AllowanceArea, FixedCohort } from '../../domain/uses2027';
import {
  HISTORICAL_LEVELS_MAP,
  NEW_DIFFERENTIALS_RULES,
  type ContractualArea,
  type HistoricalLevelCode,
  type SpecialSectionKey,
} from '../../data/ccnl2025_2027Tables';
import { calculateVacationAccessoryDailyAllowance } from '../ccnl2025_2027PayslipEngine';
import { money } from '../ccnl2025_2027Math';

const areaMapping: Record<AreaQualifica, [AllowanceArea, ContractualArea]> = {
  [AreaQualifica.OPERATORE]: ['operators', 'OPERATORI'],
  [AreaQualifica.OPERATORE_ESPERTO]: ['experts', 'OPERATORI_ESPERTI'],
  [AreaQualifica.ISTRUTTORE]: ['instructors', 'ISTRUTTORI'],
  [AreaQualifica.FUNZIONARIO_EQ]: ['officials', 'FUNZIONARI_EQ'],
};

const specialSections: Record<TipoMaggiorazione, SpecialSectionKey> = {
  [TipoMaggiorazione.NESSUNA]: 'NONE',
  [TipoMaggiorazione.EDUCATORE]: 'EDUCATORI_INSEGNANTI_ART92',
  [TipoMaggiorazione.POLIZIA_LOCALE]: 'POLIZIA_LOCALE_COORDINAMENTO_ART96',
  [TipoMaggiorazione.ISCRITTO_ALBI_ORDINI]: 'ALBI_ORDINI_SANITARI_ART102_106',
};

export function personnelOptions2027(area?: AreaQualifica) {
  const contractualArea = area ? areaMapping[area]?.[1] : undefined;
  const rule = contractualArea ? NEW_DIFFERENTIALS_RULES[contractualArea] : undefined;
  return {
    peo: Object.values(LivelloPeo).filter(level => HISTORICAL_LEVELS_MAP[level].area === contractualArea),
    differentialLimit: rule?.maxAllowedCount ?? 0,
    allowances: Object.values(TipoMaggiorazione).filter(value =>
      value === TipoMaggiorazione.NESSUNA || rule?.specialAddonsAnnual13m[specialSections[value]] != null),
  };
}

const day = 86400000;
const yearStart = Date.UTC(2027, 0, 1);
const yearEnd = Date.UTC(2028, 0, 1);

function dateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const date = Date.parse(value);
  return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === value ? date : NaN;
}

function serviceMonths(employee: PersonaleServizioDettaglio) {
  if (employee.fullYearService) return [new Big(6), new Big(6)] as const;
  if (!employee.assunzioneDate && !employee.cessazioneDate) return undefined;
  const start = employee.assunzioneDate ? dateOnly(employee.assunzioneDate) : yearStart;
  const end = employee.cessazioneDate ? dateOnly(employee.cessazioneDate) + day : yearEnd;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return undefined;
  const semester = (from: number) => {
    let total = new Big(0);
    for (let month = from; month < from + 6; month++) {
      const monthStart = Date.UTC(2027, month, 1);
      const nextMonth = Date.UTC(2027, month + 1, 1);
      const elapsed = Math.max(0, Math.min(end, nextMonth) - Math.max(start, monthStart));
      total = total.plus(new Big(elapsed).div(nextMonth - monthStart));
    }
    return total;
  };
  return [semester(0), semester(6)] as const;
}

export interface EmployeeVacationPreview2027 {
  dailyAmount: number;
  eligible: boolean;
  amount: number;
}

export function resolvePersonnelUses2027(employees: readonly PersonaleServizioDettaglio[] = []) {
  const allowanceCohorts: FixedCohort[] = [];
  const allowanceIssues: string[] = [];
  const progressionIssues: string[] = [];
  let progression = new Big(0);
  let vacationTotal = new Big(0);
  let vacationEligibleCount = 0;
  let vacationEvaluatedCount = 0;
  const vacationByEmployee: Record<string, EmployeeVacationPreview2027> = {};
  const issuesByEmployee = new Map<string, string[]>();
  let inService = false;

  for (const [index, employee] of employees.entries()) {
    // Calcolo automatico indennità giornaliera durante le ferie (Art. 30, c. 1-bis, CCNL 28.10.2026)
    if (
      employee.previousYearAllowancesTotal != null &&
      Number.isFinite(employee.previousYearAllowancesTotal) &&
      employee.previousYearAllowancesTotal >= 0 &&
      employee.vacationDays2027 != null &&
      Number.isSafeInteger(employee.vacationDays2027) &&
      employee.vacationDays2027 >= 0
    ) {
      const vac = calculateVacationAccessoryDailyAllowance(
        {
          previousYearShift: employee.previousYearAllowancesTotal,
          previousYearExternalService: 0,
          previousYearWorkingConditions: 0,
          vacationDays: employee.vacationDays2027,
          prorateThresholdForPartTime: false,
        },
        'DAL_GEN_2027_REGIME'
      );
      vacationByEmployee[employee.id] = {
        dailyAmount: vac.dailyAmount,
        eligible: vac.eligible,
        amount: vac.amount,
      };
      vacationEvaluatedCount += 1;
      if (vac.eligible) vacationEligibleCount += 1;
      vacationTotal = vacationTotal.plus(vac.amount);
    }

    const label = 'Dipendente ' + (index + 1);
    const area = employee.areaQualifica ? areaMapping[employee.areaQualifica] : undefined;
    const months = serviceMonths(employee);
    const percent = employee.partTimePercentage ?? 100;
    if (!area || !months || !Number.isFinite(percent) || percent <= 0 || percent > 100) {
      const issues = [
        !area && 'Seleziona l’area di inquadramento.',
        (!Number.isFinite(percent) || percent <= 0 || percent > 100) && 'Indica una percentuale maggiore di 0 e non superiore a 100.',
        !months && 'Completa o correggi le date di servizio.',
      ].filter((issue): issue is string => !!issue);
      issuesByEmployee.set(employee.id, issues);
      const message = label + ' · Verifica area, percentuale di lavoro e date di servizio.';
      if (!employee.compartmentOutsideFund) allowanceIssues.push(message);
      if (!employee.progressionOutsideFund) progressionIssues.push(message);
      continue;
    }
    const [first, second] = months;
    if (first.plus(second).eq(0)) continue;
    inService = true;
    const [allowanceArea, contractualArea] = area;
    if (!employee.compartmentOutsideFund) {
      allowanceCohorts.push({
        id: employee.id,
        area: allowanceArea,
        units: 1,
        percent,
        firstMonths: first.toNumber(),
        secondMonths: second.toNumber(),
      });
    }
    if (employee.progressionOutsideFund) continue;

    // Differenziali storici e nuovi già attribuiti — tabelle ufficiali del modulo Arretrati e Cedolino 2025-2027
    const rule = NEW_DIFFERENTIALS_RULES[contractualArea];
    const section = specialSections[employee.tipoMaggiorazione ?? TipoMaggiorazione.NESSUNA];
    const count = employee.numeroDifferenziali ?? 0;
    const rawPeo = employee.livelloPeoStoriche;
    const peoDef = rawPeo ? HISTORICAL_LEVELS_MAP[rawPeo as HistoricalLevelCode] : undefined;
    const peoInvalid = Boolean(rawPeo) && (!peoDef || peoDef.area !== contractualArea);
    const peo = peoDef ? peoDef.annualDifferential13m : 0;
    const addon = rule.specialAddonsAnnual13m[section];

    if (
      peoInvalid ||
      !Number.isInteger(count) ||
      count < 0 ||
      count > rule.maxAllowedCount ||
      (count > 0 && section !== 'NONE' && addon == null)
    ) {
      const issue = 'Verifica PEO, differenziali già attribuiti e maggiorazione.';
      issuesByEmployee.set(employee.id, [issue]);
      progressionIssues.push(label + ' · ' + issue);
      continue;
    }
    const annual = new Big(rule.baseAnnualAmount13m).plus(addon ?? 0).times(count).plus(peo);
    progression = progression.plus(annual.times(percent).div(100).times(first.plus(second)).div(12));
  }

  if (!employees.length) {
    allowanceIssues.push('Compila l’elenco del personale o attesta l’inapplicabilità.');
    progressionIssues.push(...allowanceIssues);
  } else if (!inService && !allowanceIssues.length && !progressionIssues.length) {
    allowanceIssues.push('Nessuna spettanza nell’anno. Verifica le date oppure attesta l’inapplicabilità.');
    progressionIssues.push(...allowanceIssues);
  }

  return {
    allowanceCohorts,
    allowanceIssues,
    progressionIssues,
    progression: money(progression),
    vacationTotal: money(vacationTotal),
    vacationEligibleCount,
    vacationEvaluatedCount,
    vacationByEmployee,
    issuesByEmployee,
  };
}
