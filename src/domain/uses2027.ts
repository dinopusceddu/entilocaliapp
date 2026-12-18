import { TABELLA_C_INDENNITA_COMPARTO } from '../data/ccnl2025_2027Tables';

export const fixedUses = {
  progression: 'F01–F02 · Differenziali storici (ex PEO) e differenziali già attribuiti',
  allowance: 'F03 · Indennità di comparto a carico del Fondo (con incremento dal 1° luglio 2027)',
  nursery: 'F04–F05a · Personale educativo asili nido (indennità 10 mesi e incremento professionale)',
  formerVIII: 'F06 · Indennità ad esaurimento ex VIII qualifica funzionale non EQ',
  school: 'F05b · Personale docente scolastico · incremento indennità professionale',
} as const;

export type FixedUse = keyof typeof fixedUses;
export const fixedKeys = Object.keys(fixedUses) as FixedUse[];

export const fixedUseMeta: Record<
  FixedUse,
  { code: string; nature: 'F'; normativeRef: string; guidance: string }
> = {
  progression: {
    code: 'F01–F02',
    nature: 'F',
    normativeRef: 'Art. 78, cc. 3–5, CCNL 16.11.2022 · art. 18 e art. 38, c. 1, CCNL 28.10.2026',
    guidance:
      'Sommare i differenziali storici (ex PEO) e i differenziali già perfezionati entro il 2026 su 13 mensilità. I valori automatici usano le tabelle ufficiali del modulo Arretrati e Cedolino 2025–2027.',
  },
  allowance: {
    code: 'F03',
    nature: 'F',
    normativeRef: 'Art. 33 CCNL 22.01.2004 · art. 60 CCNL 23.02.2026 · art. 36-bis e Tabella C CCNL 28.10.2026',
    guidance:
      '12 mensilità (mai per 13): quota residua interamente a carico del Fondo da gennaio a giugno 2027 e incremento obbligatorio da luglio 2027, finanziato prioritariamente con art. 37, c. 3, lett. b) o c).',
  },
  nursery: {
    code: 'F04–F05a',
    nature: 'F',
    normativeRef: 'Art. 31, c. 7, CCNL 14.09.2000 (€ 61,97 × 10 mesi) · art. 6 CCNL 5.10.2001 (€ 340,86/anno)',
    guidance:
      'Esclusa l’indennità professionale base (€ 464,81 + € 200 CCNL 2022 ex ARAN CFL176), che resta interamente a carico del bilancio.',
  },
  formerVIII: {
    code: 'F06',
    nature: 'F',
    normativeRef: 'Art. 37, c. 4, CCNL 6.07.1995 · art. 45, c. 1, DPR 333/1990 · art. 38, c. 1, CCNL 28.10.2026',
    guidance:
      'Indennità di direzione e staff ad esaurimento (€ 774,69/anno) per i soli titolari storici non incaricati di EQ.',
  },
  school: {
    code: 'F05b',
    nature: 'F',
    normativeRef: 'Art. 6 CCNL 5.10.2001 · art. 94 CCNL 16.11.2022 (€ 340,86/anno) · art. 38, c. 1, CCNL 28.10.2026',
    guidance:
      'Solo incremento professionale del personale docente scolastico a carico del Fondo; base (€ 464,81) e incremento € 200 restano a bilancio.',
  },
};

export const allowanceTable = {
  officials: {
    label: 'Funzionari ed Elevata Qualificazione',
    ordinary: TABELLA_C_INDENNITA_COMPARTO.FUNZIONARI_EQ.mensile_dal_2026_01_01,
    increment: TABELLA_C_INDENNITA_COMPARTO.FUNZIONARI_EQ.incremento_dal_2027_07_01,
  },
  instructors: {
    label: 'Istruttori',
    ordinary: TABELLA_C_INDENNITA_COMPARTO.ISTRUTTORI.mensile_dal_2026_01_01,
    increment: TABELLA_C_INDENNITA_COMPARTO.ISTRUTTORI.incremento_dal_2027_07_01,
  },
  experts: {
    label: 'Operatori esperti',
    ordinary: TABELLA_C_INDENNITA_COMPARTO.OPERATORI_ESPERTI.mensile_dal_2026_01_01,
    increment: TABELLA_C_INDENNITA_COMPARTO.OPERATORI_ESPERTI.incremento_dal_2027_07_01,
  },
  operators: {
    label: 'Operatori',
    ordinary: TABELLA_C_INDENNITA_COMPARTO.OPERATORI.mensile_dal_2026_01_01,
    increment: TABELLA_C_INDENNITA_COMPARTO.OPERATORI.incremento_dal_2027_07_01,
  },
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
