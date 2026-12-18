export const current2027Labels = {
  dipendente: 'Fondo dipendenti',
  eq: 'Elevate qualificazioni (posizione e risultato)',
  dirigenza: 'Fondo dirigenza',
  segretario: 'Trattamento accessorio del segretario',
  straordinario: 'Lavoro straordinario',
} as const;

export type Current2027Component = keyof typeof current2027Labels;
export interface Current2027Evidence {
  source?: string;
  reason?: string;
  confirmed?: boolean;
  forecast?: boolean;
}
export interface Current2027Review {
  evidence?: Partial<Record<Current2027Component, Current2027Evidence>>;
  secretaryMode?: 'entity' | 'shared' | 'scavalco' | 'none';
  overtimeExcluded?: number;
}

export interface Current2027Row {
  id: Current2027Component;
  evidence?: Current2027Evidence;
  status: 'Inapplicabile' | 'Zero attestato' | 'Documentato' | 'Proposto in bozza' | 'Da acquisire';
  notApplicable: boolean;
  documented: boolean;
  issues: string[];
  total?: number;
  subject?: number;
  excluded?: number;
  hasInput: boolean;
  sharedSecretary?: { gross: number; percent: number; share: number };
  reconciliation?: number;
}
