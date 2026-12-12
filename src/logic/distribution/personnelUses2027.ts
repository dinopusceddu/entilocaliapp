import Big from 'big.js';
import normative from '../../../public/normativa.json';
import { AreaQualifica, TipoMaggiorazione, type PersonaleServizioDettaglio } from '../../domain';
import type { AllowanceArea, FixedCohort } from '../../domain/uses2027';
import { NEW_DIFFERENTIALS_RULES, type ContractualArea, type SpecialSectionKey } from '../../data/ccnl2025_2027Tables';
import { money } from '../ccnl2025_2027Math';

const areas: Record<AreaQualifica, [AllowanceArea, ContractualArea]> = {
  OPERATORE: ['operators', 'OPERATORI'],
  OPERATORE_ESPERTO: ['experts', 'OPERATORI_ESPERTI'],
  ISTRUTTORE: ['instructors', 'ISTRUTTORI'],
  FUNZIONARIO_EQ: ['officials', 'FUNZIONARI_EQ'],
};
const specialSections: Record<TipoMaggiorazione, SpecialSectionKey> = {
  NESSUNA: 'NONE',
  EDUCATORE: 'EDUCATORI_INSEGNANTI_ART92',
  POLIZIA_LOCALE: 'POLIZIA_LOCALE_COORDINAMENTO_ART96',
  ISCRITTO_ALBI_ORDINI: 'ALBI_ORDINI_SANITARI_ART102_106',
};
const historical: Record<AreaQualifica, Record<string, number>> = normative.progression_economic_values;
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

export function resolvePersonnelUses2027(employees: readonly PersonaleServizioDettaglio[] = []) {
  const allowanceCohorts: FixedCohort[] = [];
  const allowanceIssues: string[] = [];
  const progressionIssues: string[] = [];
  let progression = new Big(0);
  let inService = false;
  for (const [index, employee] of employees.entries()) {
    const label = 'Dipendente ' + (index + 1);
    const area = employee.areaQualifica;
    const months = serviceMonths(employee);
    const percent = employee.partTimePercentage ?? 100;
    if (!area || !months || !Number.isFinite(percent) || percent <= 0 || percent > 100) {
      const message = label + ' · Verifica area, percentuale di lavoro e date di servizio.';
      if (!employee.compartmentOutsideFund) allowanceIssues.push(message);
      if (!employee.progressionOutsideFund) progressionIssues.push(message);
      continue;
    }
    const [first, second] = months;
    if (first.plus(second).eq(0)) continue;
    inService = true;
    if (!employee.compartmentOutsideFund) allowanceCohorts.push({ id: employee.id, area: areas[area][0], units: 1, percent,
      firstMonths: first.toNumber(), secondMonths: second.toNumber() });
    if (employee.progressionOutsideFund) continue;
    const rule = NEW_DIFFERENTIALS_RULES[areas[area][1]];
    const section = specialSections[employee.tipoMaggiorazione ?? TipoMaggiorazione.NESSUNA];
    const count = employee.numeroDifferenziali ?? 0;
    const peo = employee.livelloPeoStoriche ? historical[area][employee.livelloPeoStoriche] : 0;
    const addon = rule.specialAddonsAnnual13m[section];
    if (peo == null || !Number.isInteger(count) || count < 0 || count > rule.maxAllowedCount
      || (count > 0 && section !== 'NONE' && addon == null)) {
      progressionIssues.push(label + ' · Verifica PEO, differenziali già attribuiti e maggiorazione.');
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
  return { allowanceCohorts, allowanceIssues, progressionIssues, progression: money(progression) };
}
