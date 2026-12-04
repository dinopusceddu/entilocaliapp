export const overtimeFadKeys = {
  stable: 'st_art79c1_art14c3_art67c2g_riduzioneStraordinario',
  deduction: 'st_riduzioneFondoStraordinario',
  savings: 'vn_art15c1m_art67c3e_risparmiStraordinario',
} as const;

export interface Overtime2027Evidence {
  stable?: { act?: string; consolidated?: boolean; ordinaryNet?: boolean; confirmed?: boolean };
  increment?: { act?: string; agreement?: string; ordinaryIncludes?: boolean; confirmed?: boolean };
  savings?: { origin?: number; act?: string; used?: number; confirmed?: boolean };
  specificNone?: boolean;
  specific?: {
    id: string;
    kind?: 'elezioni' | 'calamita' | 'altro';
    amount?: number;
    fundingTitle?: string;
    treatment?: 'included' | 'excluded';
    exclusionTitle?: string;
    confirmed?: boolean;
  }[];
}
