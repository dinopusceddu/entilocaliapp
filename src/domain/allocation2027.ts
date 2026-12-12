import type { DistribuzioneRisorseData } from './types';

export const allocationInstitutes = {
  organisational: { title: 'Premi per la performance organizzativa', ref: 'a', legacy: ['p_performanceOrganizzativa'] },
  individual: { title: 'Premi per la performance individuale', ref: 'b', legacy: ['p_performanceIndividuale'] },
  individualPremium: { title: 'Maggiorazione del premio individuale', ref: 'b', legacy: ['p_maggiorazionePerformanceIndividuale'] },
  conditions: { title: 'Indennità per condizioni di lavoro', ref: 'c', legacy: ['p_indennitaCondizioniLavoro'] },
  shifts: { title: 'Indennità di turno', ref: 'd', legacy: ['p_indennitaTurno'] },
  onCall: { title: 'Indennità di reperibilità', ref: 'd', legacy: ['p_indennitaReperibilita'] },
  holidays: { title: 'Compensi per lavoro festivo o in giorno feriale non lavorativo', ref: 'd', legacy: ['p_indennitaLavoroGiornoRiposo'] },
  responsibilities: { title: 'Indennità per specifiche responsabilità', ref: 'e', legacy: ['p_compensiSpecificheResponsabilita'] },
  function: { title: 'Indennità di funzione', ref: 'f', legacy: ['p_indennitaFunzione'] },
  external: { title: 'Indennità di servizio esterno', ref: 'f', legacy: ['p_indennitaServizioEsterno'] },
  statutory: { title: 'Compensi previsti da disposizioni di legge', ref: 'g', legacy: ['p_incentiviContoTerzi', 'p_compensiAvvocatura',
    'p_incentiviCondonoFunzioniTecnichePre2018', 'p_incentiviFunzioniTecnichePost2018', 'p_incentiviIMUTARI'] },
  newProgressions: { title: 'Nuovi differenziali stipendiali attribuiti nel 2027', ref: 'h', legacy: ['p_diffStipendialiAnnoCorrente'] },
  welfare: { title: 'Piani di welfare integrativo', ref: 'i', legacy: ['p_pianiWelfare'] },
  union: { title: 'Quota dell’elemento di garanzia per il distacco sindacale', ref: 'j', legacy: [] },
  personal: { title: 'Assegno ad personam riassorbibile per progressioni tra le aree', ref: 'k', legacy: ['u_assegnoAdPersonamRiassorbibile'] },
  leave: { title: 'Indennità giornaliera durante le ferie', ref: 'l', legacy: [] },
  notices: { title: 'Compensi ai messi notificatori', ref: 'comma 5 · messi', legacy: ['p_compensiMessiNotificatori'] },
  gaming: { title: 'Compensi al personale delle case da gioco', ref: 'comma 5 · case da gioco', legacy: ['p_compensiCaseGioco', 'p_compensiCaseGiocoNonCoperti'] },
  legacy: { title: 'Destinazione precedente da ricondurre al titolo applicabile', ref: 'da verificare',
    legacy: ['p_obiettiviPoliziaLocale', 'p_indennitaCentralinistiNonVedenti', 'p_incentiviServiziAssociatiInnovazione'] },
} satisfies Record<string, { title: string; ref: string; legacy: (keyof DistribuzioneRisorseData)[] }>;

export type AllocationInstitute = keyof typeof allocationInstitutes;
export const allocationKeys = Object.keys(allocationInstitutes) as [AllocationInstitute, ...AllocationInstitute[]];
export const allowanceAllocationKinds = ['conditions', 'external'] as const;
export type AllowanceAllocationKind = typeof allowanceAllocationKinds[number];
export const performanceInstitutes = new Set<AllocationInstitute>(['organisational', 'individual', 'individualPremium']);

export interface AllocationRow2027 {
  id: string;
  institute?: AllocationInstitute;
  source?: string;
  proposed?: number;
  agreed?: number;
  paid?: number;
  savings?: number;
  budget?: number;
  vacation?: {
    previousYearShift?: number;
    previousYearExternalService?: number;
    previousYearWorkingConditions?: number;
    vacationDays?: number;
  };
  act?: string;
  paymentAct?: string;
  restrictionVerified?: boolean;
  topUp?: number;
  agreedTopUp?: number;
  recovered?: string;
}

export interface Allocation2027 {
  rows?: AllocationRow2027[];
  agreement?: string;
  closeout?: { savings?: number; act?: string };
  allowances?: Partial<Record<AllowanceAllocationKind, {
    applicable?: boolean;
    daily?: number;
    days?: number;
    act?: string;
  }>>;
}
