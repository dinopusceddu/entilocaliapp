export const fixedUses = {
  progression: 'Differenziali di progressione già attribuiti',
  allowance: 'Indennità di comparto',
  nursery: 'Incrementi delle indennità del personale educativo degli asili nido',
  formerVIII: 'Trattamento del personale dell’ex VIII qualifica funzionale',
  school: 'Indennità del personale scolastico · voce pregressa da qualificare',
} as const;

export type FixedUse = keyof typeof fixedUses;
export const fixedKeys = Object.keys(fixedUses) as FixedUse[];

export const allowanceTable = {
  officials: { label: 'Funzionari ed Elevata Qualificazione', ordinary: 36.33, increment: 15.61 },
  instructors: { label: 'Istruttori', ordinary: 32.06, increment: 13.77 },
  experts: { label: 'Operatori esperti', ordinary: 27.52, increment: 11.82 },
  operators: { label: 'Operatori', ordinary: 22.68, increment: 9.74 },
} as const;
export type AllowanceArea = keyof typeof allowanceTable;

export interface FixedCohort {
  id: string;
  units?: number;
  percent?: number;
  months?: number;
  fundMonthly?: number;
  area?: AllowanceArea;
  firstMonths?: number;
  secondMonths?: number;
}
export interface FixedUseEvidence2027 {
  mode?: 'document' | 'aggregate' | 'personnel' | 'notApplicable';
  source?: string;
  period?: string;
  budget?: number;
  cohorts?: FixedCohort[];
  includesIncrement?: boolean;
  releaseMode?: 'before' | 'after';
  releaseAmount?: number;
  releaseSource?: string;
  releaseCause?: 'cessation' | 'higherArea' | 'both';
  imported?: boolean;
}
export interface UsableResidue2027 {
  id: string;
  year?: number;
  amount?: number;
  act?: string;
  reference?: string;
  origin?: 'STABLE' | 'VARIABLE';
  restriction?: string;
}
export interface Uses2027 {
  fixed?: Partial<Record<FixedUse, FixedUseEvidence2027>>;
  decree?: string;
  residues?: UsableResidue2027[];
  residuesReview?: string;
}
