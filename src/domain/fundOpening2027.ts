import { reconcileCompartmentOpening, type CompartmentOpening2027 } from './compartmentOpening2027';

/** Documentary opening of the 2027 employees' fund. All monetary values refer to 2026. */
export interface FundOpening2027 {
  source?: 'internal' | 'external';
  stableAmount?: number;
  compartment60?: CompartmentOpening2027;
  determination?: string;
  schedule?: string;
  previousAct?: string;
  review?: string;
  area?: 'employees' | 'management';
  outcome?: 'favorable' | 'conditional' | 'unfavorable' | 'other';
  conditions?: string;
  missingEvidence?: string;
  fundTotal?: number;
  fundNotes?: string;
  limitAmount?: number;
  limitNotes?: string;
  confirmed?: boolean;
  actsVerified?: boolean;
}

export function openingRequirements(draft: FundOpening2027): string[] {
  const missing: string[] = [];
  if (draft.stableAmount == null) missing.push('Importo della parte stabile 2026');
  if (!draft.actsVerified && !(draft.determination?.trim() && draft.schedule?.trim() && draft.review?.trim()))
    missing.push('Verifica sugli atti 2026 e sul verbale del revisore');
  if (draft.area !== 'employees') missing.push('Riscontro per il personale non dirigente');
  if (draft.outcome !== 'favorable') missing.push(draft.outcome === 'conditional'
    ? 'Conferma delle condizioni poste dal revisore' : 'Parere favorevole sulla parte stabile');
  if (draft.missingEvidence?.trim()) missing.push(draft.missingEvidence.trim());
  if (draft.compartment60) missing.push(...reconcileCompartmentOpening(draft).blocking);
  return missing;
}
