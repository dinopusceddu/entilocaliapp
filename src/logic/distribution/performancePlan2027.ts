import FinancialMath from '../../utils/financialMath';
import type { OrganisationalProject2027 } from '../../domain/allocation2027';

export interface PerformancePlan2027Input {
  availableTotal: number | undefined;
  availableVariable?: number;
  availableStable?: number;
  individualPercent: number;
  premiumPercent: number;
  beneficiariesPercent: number;
  personnelCount: number | null;
  entityObjectives: boolean;
  projects?: readonly OrganisationalProject2027[];
  simulation: boolean;
}

export interface PerformancePlan2027Available {
  status: 'AVAILABLE';
  availableTotal: number;
  availableVariable: number;
  availableStable: number;
  individualPercent: number;
  organisationalPercent: number;
  individualTotal: number;
  individualOrdinary: number;
  organisationalTotal: number;
  projectsTotal: number;
  organisationalNet: number;
  projectsOverflow: number;
  art48Applicable: boolean | null;
  minPremiumPercent: number;
  beneficiaryCount: number;
  averageIndividualAward: number;
  premiumPerBeneficiary: number;
  premiumTotal: number;
  art48Issues: string[];
  /** @deprecated Alias compatibilità con eventuali letture storiche */
  count: number;
  proposal: {
    individuale: number;
    organizzativa: number;
    maggiorazione: number;
  };
}

export interface PerformancePlan2027Unavailable {
  status: 'UNAVAILABLE';
  issue: string;
  art48Applicable: boolean | null;
  minPremiumPercent: number;
  organisationalPercent: number;
  projectsTotal: number;
  art48Issues: string[];
  proposal?: undefined;
  count?: undefined;
}

export type PerformancePlan2027Result = PerformancePlan2027Available | PerformancePlan2027Unavailable;

const round2 = FinancialMath.roundTo2DP;

/**
 * Calcola il riparto automatico della performance 2027 (Opzione A + Formula semplice):
 * - % Individuale / % Organizzativa dividono l'intero budget automatico disponibile.
 * - La maggiorazione art. 48 (N03) è scorporata esclusivamente dalla quota di Performance individuale.
 * - Se i dipendenti in servizio sono <= 5, l'art. 48 è disattivato (maggiorazione = 0).
 * - I progetti di performance organizzativa vengono scorporati dal totale della Performance organizzativa.
 */
export function projectPerformancePlan2027(input: PerformancePlan2027Input): PerformancePlan2027Result {
  const {
    availableTotal,
    availableVariable = 0,
    availableStable = 0,
    individualPercent,
    premiumPercent,
    beneficiariesPercent,
    personnelCount,
    entityObjectives,
    projects = [],
  } = input;

  const safeIndividualPct = Number.isFinite(individualPercent)
    ? Math.max(0, Math.min(100, individualPercent))
    : 0;
  const organisationalPercent = round2(100 - safeIndividualPct);
  const safePremiumPct = Number.isFinite(premiumPercent) && premiumPercent >= 0 ? premiumPercent : 0;
  const safeBeneficiariesPct = Number.isFinite(beneficiariesPercent) && beneficiariesPercent >= 0 ? beneficiariesPercent : 0;

  const art48Applicable: boolean | null = personnelCount !== null ? personnelCount > 5 : null;
  const minPremiumPercent =
    personnelCount == null
      ? entityObjectives
        ? 20
        : 25
      : personnelCount <= 5
        ? 0
        : entityObjectives
          ? 20
          : personnelCount <= 10
            ? 25
            : 30;

  const projectsTotal = round2(
    projects.reduce((sum, item) => sum + (item.amount != null && Number.isFinite(item.amount) && item.amount > 0 ? item.amount : 0), 0)
  );

  if (availableTotal == null || !Number.isFinite(availableTotal)) {
    return {
      status: 'UNAVAILABLE',
      issue: 'Completa costituzione e oneri fissi per calcolare automaticamente il budget destinabile alla performance.',
      art48Applicable,
      minPremiumPercent,
      organisationalPercent,
      projectsTotal,
      art48Issues: [],
    };
  }

  if (availableTotal <= 0) {
    return {
      status: 'UNAVAILABLE',
      issue: 'Nessun saldo libero disponibile per la performance dopo le altre destinazioni già inserite.',
      art48Applicable,
      minPremiumPercent,
      organisationalPercent,
      projectsTotal,
      art48Issues: [],
    };
  }

  if (![safeIndividualPct, safePremiumPct, safeBeneficiariesPct].every(v => Number.isFinite(v) && v >= 0 && v <= 100)) {
    return {
      status: 'UNAVAILABLE',
      issue: 'Indica percentuali comprese tra 0 e 100.',
      art48Applicable,
      minPremiumPercent,
      organisationalPercent,
      projectsTotal,
      art48Issues: [],
    };
  }

  const individualTotal = round2((availableTotal * safeIndividualPct) / 100);
  const organisationalTotal = round2(availableTotal - individualTotal);

  const art48Issues: string[] = [];
  let beneficiaryCount = 0;
  let averageIndividualAward = 0;
  let premiumPerBeneficiary = 0;
  let premiumTotal = 0;
  let individualOrdinary = individualTotal;

  if (art48Applicable === true && personnelCount && personnelCount > 0) {
    beneficiaryCount = safeBeneficiariesPct > 0 ? Math.ceil((personnelCount * safeBeneficiariesPct) / 100) : 0;
    averageIndividualAward = round2(individualTotal / personnelCount);
    premiumPerBeneficiary = round2((averageIndividualAward * safePremiumPct) / 100);

    if (safeBeneficiariesPct >= 100) {
      art48Issues.push('La maggiorazione art. 48 deve essere riservata a una quota limitata di beneficiari (< 100%).');
    }
    if ((safeBeneficiariesPct > 0 || safePremiumPct > 0) && safePremiumPct < minPremiumPercent) {
      art48Issues.push(`La percentuale di maggiorazione (${safePremiumPct}%) è inferiore al minimo contrattuale del ${minPremiumPercent}% previsto dall’art. 48.`);
    }
    if (beneficiaryCount > 0 && individualTotal <= 0) {
      art48Issues.push('Per applicare la maggiorazione occorre destinare una quota alla performance individuale.');
    }

    if (beneficiaryCount > 0 && safePremiumPct > 0 && individualTotal > 0) {
      premiumTotal = round2(Math.min(individualTotal, premiumPerBeneficiary * beneficiaryCount));
      individualOrdinary = round2(Math.max(0, individualTotal - premiumTotal));
    }
  } else if (art48Applicable === null && (safeBeneficiariesPct > 0 || safePremiumPct > 0)) {
    art48Issues.push('Indica il personale in servizio per verificare l’applicabilità e calcolare la maggiorazione art. 48.');
  }

  const organisationalNet = round2(Math.max(0, organisationalTotal - projectsTotal));
  const projectsOverflow = round2(Math.max(0, projectsTotal - organisationalTotal));

  return {
    status: 'AVAILABLE',
    availableTotal: round2(availableTotal),
    availableVariable: round2(Math.max(0, availableVariable)),
    availableStable: round2(Math.max(0, availableStable)),
    individualPercent: safeIndividualPct,
    organisationalPercent,
    individualTotal,
    individualOrdinary,
    organisationalTotal,
    projectsTotal,
    organisationalNet,
    projectsOverflow,
    art48Applicable,
    minPremiumPercent,
    beneficiaryCount,
    averageIndividualAward,
    premiumPerBeneficiary,
    premiumTotal,
    art48Issues,
    count: beneficiaryCount,
    proposal: {
      individuale: individualOrdinary,
      organizzativa: organisationalTotal,
      maggiorazione: premiumTotal,
    },
  };
}
