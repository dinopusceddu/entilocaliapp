import type { NormalizedInput } from '../../domain';
import { calculateArt23c2Adjustment } from '../calculation/fundCalculations';
import { resolveArt33AnnualDataPolicy } from './art33ApplicationPolicy';

export function hasArt33Evidence(evidence: NormalizedInput['annualData']['art33Evidence']) {
  return !!evidence && [evidence.fundSource, evidence.poSource, evidence.perimeter,
    evidence.staff2018Source, evidence.staff2027Source, evidence.staff2027Period].every(value => value?.trim());
}

export function resolveFundArt33Instruction(input: NormalizedInput, references: Record<string, string>) {
  const { annualData, historicalData, calculatedInputs } = input;
  const policy = resolveArt33AnnualDataPolicy(annualData);
  const manual = calculatedInputs.isArt23FteManualMode ?? !!calculatedInputs.isManualMode;
  if (policy.action !== 'APPLY') {
    return { policy, manual, adjustment: {
      importo: 0,
      status: policy.action === 'SKIP' ? 'VALID' as const : 'UNDETERMINED' as const,
      missingPrerequisites: policy.action === 'SKIP' ? [] : ['ART33_APPLICABILITY_UNDETERMINED'],
    } };
  }
  const annualForCalculation = {
    ...annualData,
    manualDipendentiEquivalenti2018: manual ? annualData.manualDipendentiEquivalenti2018 : undefined,
    manualDipendentiEquivalentiAnnoRif: manual
      ? annualData.manualDipendentiEquivalentiAnnoRif ?? calculatedInputs.manualDipendentiEquivalentiAnnoRif : undefined,
  };
  if (annualData.annoRiferimento === 2027 && !manual && (
    annualData.personale2018PerArt23?.some(row => row.partTimePercentage == null) ||
    annualData.personaleAnnoRifPerArt23?.some(row => row.partTimePercentage == null || row.cedoliniEmessi == null)
  )) {
    return { policy, manual, adjustment: {
      importo: 0, status: 'UNDETERMINED' as const, missingPrerequisites: ['ART33_ANALYTICAL_FIELDS_MISSING'],
    } };
  }
  const adjustment = calculateArt23c2Adjustment(historicalData, annualForCalculation,
    calculatedInputs.dipendentiEquivalentiAnnoRif, manual, references);
  return { policy, manual, adjustment: annualData.annoRiferimento === 2027 && adjustment.status !== 'VALID'
    ? { ...adjustment, importo: 0, component: undefined } : adjustment };
}
