import type { DistribuzioneRisorseData } from './types';

export type AllocationNatureCode = 'O' | 'N' | 'V' | 'O/N' | 'O/C' | 'V/C';

export interface AllocationInstituteSpec {
  code: string;
  title: string;
  ref: string;
  nature: AllocationNatureCode;
  countsForMajority: boolean;
  normativeRef: string;
  guidance?: string;
  legacy: (keyof DistribuzioneRisorseData)[];
}

export const allocationInstitutes = {
  organisational: {
    code: 'N01',
    title: 'Premi per la performance organizzativa',
    ref: 'a',
    nature: 'N',
    countsForMajority: true,
    normativeRef: 'Art. 38, c. 2, lett. a) e c. 3, CCNL 28.10.2026 · D.Lgs. 150/2009',
    guidance: 'Collegare a obiettivi misurati/validati (SMVP, PIAO) senza distribuzioni automatiche.',
    legacy: ['p_performanceOrganizzativa'],
  },
  individual: {
    code: 'N02',
    title: 'Premi per la performance individuale',
    ref: 'b',
    nature: 'N',
    countsForMajority: true,
    normativeRef: 'Art. 38, c. 2, lett. b) e c. 3, CCNL 28.10.2026 · art. 48 CCNL 23.02.2026',
    guidance: 'Valutazione individuale selettiva; nessuna penalizzazione delle assenze tutelate (art. 9, c. 3, D.Lgs. 150/2009).',
    legacy: ['p_performanceIndividuale'],
  },
  individualPremium: {
    code: 'N03',
    title: 'Maggiorazione del premio individuale',
    ref: 'b',
    nature: 'N',
    countsForMajority: true,
    normativeRef: 'Art. 48 CCNL 23.02.2026 · art. 7, c. 4, lett. ae), CCNL 28.10.2026',
    guidance: 'Minimo 30% (> 10 dip.), 25% (6–10 dip.), non applicabile ≤ 5 dip.; almeno 20% se art. 48, c. 4.',
    legacy: ['p_maggiorazionePerformanceIndividuale'],
  },
  conditions: {
    code: 'O/N04',
    title: 'Indennità per condizioni di lavoro',
    ref: 'c',
    nature: 'O/N',
    countsForMajority: true,
    normativeRef: 'Art. 70-bis CCNL 21.05.2018 · art. 84-bis CCNL 16.11.2022 · art. 38, c. 4, CCNL 28.10.2026',
    guidance: 'Forbice contrattuale dal 2027: € 2,00 – € 15,00/giorno per disagio, rischio e maneggio valori.',
    legacy: ['p_indennitaCondizioniLavoro'],
  },
  shifts: {
    code: 'O05',
    title: 'Indennità di turno',
    ref: 'd',
    nature: 'O',
    countsForMajority: true,
    normativeRef: 'Art. 25 CCNL 23.02.2026 · art. 38, c. 2, lett. d) e art. 7, c. 4, lett. l/ac), CCNL 28.10.2026',
    guidance: 'Maggiorazioni: 10% diurno, 30% notturno/festivo, 50% festivo-notturno, 100% festivo infrasettimanale (onere figurativo al Fondo anche se optato riposo ex art. 7, c. 4, lett. ac).',
    legacy: ['p_indennitaTurno'],
  },
  onCall: {
    code: 'O/N06',
    title: 'Indennità di reperibilità',
    ref: 'd',
    nature: 'O/N',
    countsForMajority: true,
    normativeRef: 'Art. 24 CCNL 21.05.2018 · art. 38, c. 2, lett. d) e art. 7, c. 4, lett. i/k), CCNL 28.10.2026',
    guidance: '€ 10,33/12h elevabili in CCI a € 13,00/12h; raddoppio festivo/riposo; frazioni ≥ 4h (+10%).',
    legacy: ['p_indennitaReperibilita'],
  },
  holidays: {
    code: 'O07',
    title: 'Lavoro nel giorno di riposo settimanale',
    ref: 'd',
    nature: 'O',
    countsForMajority: true,
    normativeRef: 'Art. 26, cc. 1 e 4, CCNL 23.02.2026 · art. 38, c. 2, lett. d), CCNL 28.10.2026',
    guidance: 'Maggiorazione del 50% sulla retribuzione base oraria + riposo compensativo di almeno 24 ore consecutive.',
    legacy: ['p_indennitaLavoroGiornoRiposo'],
  },
  ordinaryNightHoliday: {
    code: 'O08',
    title: 'Lavoro ordinario notturno o festivo non turnista',
    ref: 'd',
    nature: 'O',
    countsForMajority: true,
    normativeRef: 'Art. 26, c. 5, CCNL 23.02.2026 · art. 38, c. 2, lett. d), CCNL 28.10.2026',
    guidance: 'Maggiorazione del 20% (notturno o festivo) o 30% (notturno-festivo) per le sole ore effettive fuori turno.',
    legacy: [],
  },
  responsibilities: {
    code: 'N09',
    title: 'Indennità per specifiche responsabilità',
    ref: 'e',
    nature: 'N',
    countsForMajority: true,
    normativeRef: 'Art. 84 CCNL 16.11.2022 · art. 7, c. 4, lett. f), CCNL 28.10.2026',
    guidance: 'Fino a € 3.000 annui (fino a € 4.000 per Funzionari non EQ). Incompatibile con l’indennità di funzione PL ex art. 97.',
    legacy: ['p_compensiSpecificheResponsabilita'],
  },
  function: {
    code: 'N10',
    title: 'Indennità di funzione',
    ref: 'f',
    nature: 'N',
    countsForMajority: true,
    normativeRef: 'Art. 97 CCNL 16.11.2022 · art. 7, c. 4, lett. w), CCNL 28.10.2026',
    guidance: 'Personale Polizia Locale (Istruttori fino a € 3.000, Funzionari non EQ fino a € 4.000). Non cumulabile con art. 84.',
    legacy: ['p_indennitaFunzione'],
  },
  external: {
    code: 'O/N11',
    title: 'Indennità di servizio esterno',
    ref: 'f',
    nature: 'O/N',
    countsForMajority: true,
    normativeRef: 'Art. 47 CCNL 23.02.2026 · art. 38, c. 4 e art. 7, c. 4, lett. e), CCNL 28.10.2026',
    guidance: 'Forbice dal 2027: € 2,00 – € 15,00/giorno per vigilanza esterna; non duplicabile con condizioni di lavoro per i medesimi rischi.',
    legacy: ['p_indennitaServizioEsterno'],
  },
  statutory: {
    code: 'V12',
    title: 'Compensi previsti da disposizioni di legge',
    ref: 'g',
    nature: 'V',
    countsForMajority: false,
    normativeRef: 'Art. 38, c. 2, lett. g), CCNL 28.10.2026 · art. 37, c. 4, lett. e)',
    guidance: 'Imputare esclusivamente contro la corrispondente fonte vincolata in costituzione (V01–V10).',
    legacy: [
      'p_incentiviContoTerzi',
      'p_compensiAvvocatura',
      'p_incentiviCondonoFunzioniTecnichePre2018',
      'p_incentiviFunzioniTecnichePost2018',
      'p_incentiviIMUTARI',
    ],
  },
  newProgressions: {
    code: 'N13',
    title: 'Nuovi differenziali stipendiali attribuiti nel 2027',
    ref: 'h',
    nature: 'N',
    countsForMajority: false,
    normativeRef: 'Art. 18 e art. 38, c. 2, lett. h), CCNL 28.10.2026 · Tab. A CCNL 16.11.2022',
    guidance: 'Finanziamento obbligatorio esclusivamente da risorse stabili correnti (13 mensilità, decorrenza non anteriore al 1° gennaio anno CCI).',
    legacy: ['p_diffStipendialiAnnoCorrente'],
  },
  welfare: {
    code: 'N14',
    title: 'Piani di welfare integrativo',
    ref: 'i',
    nature: 'N',
    countsForMajority: false,
    normativeRef: 'Art. 40 e art. 7, c. 4, lett. h), CCNL 28.10.2026',
    guidance: 'Tenere distinto dal welfare vincolato ai proventi Codice della strada (V20b) e dai buoni pasto.',
    legacy: ['p_pianiWelfare'],
  },
  personal: {
    code: 'O/N15',
    title: 'Assegno ad personam riassorbibile per progressioni tra le aree',
    ref: 'k',
    nature: 'O/N',
    countsForMajority: false,
    normativeRef: 'Art. 13, c. 3, CCNL 23.02.2026 · art. 38, c. 2, lett. k), CCNL 28.10.2026',
    guidance: 'Voce obbligatoria a natura continuativa: richiede copertura su parte stabile e riassorbimento solo nelle progressioni economiche interne all’area.',
    legacy: ['u_assegnoAdPersonamRiassorbibile'],
  },
  leave: {
    code: 'O16',
    title: 'Indennità giornaliera durante le ferie',
    ref: 'l',
    nature: 'O',
    countsForMajority: false,
    normativeRef: 'Art. 30, cc. 1-bis e 18 · art. 38, c. 2, lett. l), CCNL 28.10.2026 (dal 1.1.2027)',
    guidance: 'Formula: (turno + servizio esterno + condizioni di lavoro 2026) ÷ 312. Spetta solo se il quoziente è ≥ € 3,00/giorno (€ 936/anno).',
    legacy: [],
  },
  union: {
    code: 'O/N17',
    title: 'Quota dell’elemento di garanzia per il distacco sindacale',
    ref: 'j',
    nature: 'O/N',
    countsForMajority: false,
    normativeRef: 'Art. 12 · art. 7, c. 4, lett. ai) · art. 38, c. 2, lett. j), CCNL 28.10.2026',
    guidance: 'Dal 1.1.2027 (e decorrenza CCI successivo): 60%–90% sulle voci accessorie eleggibili dell’anno precedente (escluse fisse, turno, reperibilità, condizioni lavoro, leggi speciali).',
    legacy: [],
  },
  notices: {
    code: 'V06',
    title: 'Compensi ai messi notificatori',
    ref: 'comma 5 · messi',
    nature: 'V',
    countsForMajority: false,
    normativeRef: 'Art. 54 CCNL 14.09.2000 · art. 38, c. 5, CCNL 28.10.2026',
    guidance: 'Finanziamento esclusivo con le quote rimborsate per notificazione atti dell’amministrazione finanziaria.',
    legacy: ['p_compensiMessiNotificatori'],
  },
  gaming: {
    code: 'V07',
    title: 'Compensi al personale delle case da gioco',
    ref: 'comma 5 · case da gioco',
    nature: 'V',
    countsForMajority: false,
    normativeRef: 'Art. 70-quater CCNL 21.05.2018 · art. 38, c. 5, CCNL 28.10.2026',
    guidance: 'Copertura con fonte dedicata e, per la quota scoperta, stabile ordinaria.',
    legacy: ['p_compensiCaseGioco', 'p_compensiCaseGiocoNonCoperti'],
  },
  educationalExtra: {
    code: 'N18',
    title: 'Incentivi per attività ulteriori oltre il calendario educativo e scolastico',
    ref: 'artt. 86–89',
    nature: 'N',
    countsForMajority: false,
    normativeRef: 'Artt. 86, 87, 88 e 89 CCNL 16.11.2022 · art. 7, c. 4, lett. ab), CCNL 28.10.2026',
    guidance: 'Fino a 4 settimane ulteriori previo confronto; non computabile nella prevalenza art. 38, c. 3.',
    legacy: [],
  },
  internalTeaching: {
    code: 'N19',
    title: 'Docenza interna, tutoraggio e mentoring',
    ref: 'artt. 33–34',
    nature: 'N',
    countsForMajority: false,
    normativeRef: 'Art. 33, c. 8 · art. 34, cc. 4–5 · art. 7, c. 4, lett. af), CCNL 28.10.2026',
    guidance: 'Evitare sovrapposizioni con specifiche responsabilità o performance per il medesimo incarico.',
    legacy: [],
  },
  cdsPrevidenza: {
    code: 'V20a',
    title: 'Proventi Codice della strada · contributi previdenza complementare',
    ref: 'art. 98 · lett. a)',
    nature: 'V/C',
    countsForMajority: false,
    normativeRef: 'Art. 98 CCNL 16.11.2022 · art. 208, cc. 4–5, D.Lgs. 285/1992 · Perseo-Sirio',
    guidance: 'Solo quote effettivamente destinate e transitanti per il Fondo; non duplicare se già fuori Fondo.',
    legacy: [],
  },
  cdsWelfare: {
    code: 'V20b',
    title: 'Proventi Codice della strada · finalità assistenziali e welfare',
    ref: 'art. 98 · lett. b)',
    nature: 'V/C',
    countsForMajority: false,
    normativeRef: 'Art. 98 CCNL 16.11.2022 · art. 208 D.Lgs. 285/1992 · art. 40 CCNL 28.10.2026',
    guidance: 'Riga separata dal welfare su risorse generali (N14).',
    legacy: [],
  },
  cdsProjects: {
    code: 'V20c',
    title: 'Proventi Codice della strada · progetti potenziamento controlli e sicurezza urbana',
    ref: 'art. 98 · lett. c)',
    nature: 'V',
    countsForMajority: false,
    normativeRef: 'Art. 98 CCNL 16.11.2022 · art. 208, cc. 4–5-bis, D.Lgs. 285/1992 · art. 7, c. 4, lett. am)',
    guidance: 'Progettazione preventiva, obiettivi misurati e rispetto dei vincoli del Codice della strada.',
    legacy: ['p_obiettiviPoliziaLocale'],
  },
  blindSwitchboard: {
    code: 'O/N21',
    title: 'Centralinisti non vedenti · maggiorazione indennità giornaliera',
    ref: 'art. 49',
    nature: 'O/N',
    countsForMajority: false,
    normativeRef: 'Art. 9, c. 1, L. 113/1985 · art. 49 CCNL 23.02.2026 · art. 7, c. 4, lett. ao)',
    guidance: 'A carico del Fondo grava la sola maggiorazione contrattata in CCI (fino al +20% della misura base di legge).',
    legacy: ['p_indennitaCentralinistiNonVedenti'],
  },
  sharedStaff: {
    code: 'N22',
    title: 'Personale utilizzato in convenzione o Unione di comuni',
    ref: 'artt. 18–19',
    nature: 'N',
    countsForMajority: false,
    normativeRef: 'Artt. 18–19 CCNL 23.02.2026 · art. 7, c. 4, lett. an), CCNL 28.10.2026',
    guidance: 'Incentivi legati alle prestazioni presso l’ente utilizzatore senza duplicazione con l’ente titolare.',
    legacy: ['p_incentiviServiziAssociatiInnovazione'],
  },
  bilingualism: {
    code: 'O/C23',
    title: 'Bilinguismo e tutela delle minoranze linguistiche',
    ref: 'art. 40 CCNL 2000',
    nature: 'O/C',
    countsForMajority: false,
    normativeRef: 'Art. 40 CCNL 14.09.2000 · art. 12 CCNL 5.10.2001 · L. 482/1999',
    guidance: 'Solo per enti con obbligo istituzionale di bilinguismo / minoranze linguistiche storiche.',
    legacy: [],
  },
  legacy: {
    code: 'C',
    title: 'Destinazione precedente da ricondurre al titolo applicabile',
    ref: 'da verificare',
    nature: 'O/C',
    countsForMajority: false,
    normativeRef: 'Ricognizione titoli contrattuali 2027',
    legacy: [],
  },
} satisfies Record<string, AllocationInstituteSpec>;

export type AllocationInstitute = keyof typeof allocationInstitutes;
export const allocationKeys = Object.keys(allocationInstitutes) as [AllocationInstitute, ...AllocationInstitute[]];
export const allowanceAllocationKinds = ['conditions', 'external'] as const;
export type AllowanceAllocationKind = typeof allowanceAllocationKinds[number];
export const performanceInstitutes = new Set<AllocationInstitute>(['organisational', 'individual', 'individualPremium']);

export interface ExternalNonFundItem2027 {
  item: string;
  reference: string;
  rule: string;
}

export const externalNonFundItems2027: readonly ExternalNonFundItem2027[] = [
  {
    item: 'Fondo Elevate Qualificazioni (posizione e risultato)',
    reference: 'Artt. 19–23 CCNL 28.10.2026 · art. 7, c. 4, lett. u)',
    rule: 'Bilancio separato nella scheda Fondo EQ (min. 15% a risultato); raccordo solo per eventuale riduzione FRD.',
  },
  {
    item: 'Fondo lavoro straordinario ordinario e incrementi',
    reference: 'Art. 14 CCNL 1.04.1999 · artt. 24 e 39 CCNL 28.10.2026',
    rule: 'Stanziamento distinto nella scheda Straordinario 2027; solo i risparmi a consuntivo alimentano il Fondo.',
  },
  {
    item: 'Indennità professionale base educativo/docente (€ 464,81 + € 200)',
    reference: 'Art. 37 CCNL 6.07.1995 · art. 94 CCNL 2022 · ARAN CFL176',
    rule: 'Interamente a carico del bilancio (nel Fondo vanno solo F04 e F05a/b).',
  },
  {
    item: 'Tempo potenziato insegnanti scuole materne (€ 103,29 × 10 mesi)',
    reference: 'Art. 37, cc. 2–3, CCNL 6.07.1995 · art. 94, c. 3, CCNL 2022',
    rule: 'Bilancio ente, non compreso nei prelievi fissi ex art. 38, c. 1.',
  },
  {
    item: 'Indennità di vigilanza Polizia Locale (€ 1.310,84 / € 980,30)',
    reference: 'Art. 37, c. 1, lett. b) CCNL 1995 · art. 99 CCNL 2022',
    rule: 'Trattamento nazionale fisso a carico del bilancio (distinto da N10 e O/N11).',
  },
  {
    item: 'Indennità ex categorie A e B1 (€ 64,56/anno)',
    reference: 'Art. 70-septies CCNL 21.05.2018',
    rule: 'Trattamento conservato fisso a bilancio, non contrattabile nel Fondo.',
  },
  {
    item: 'Stipendi tabellari, RIA e assegni personali non riassorbibili',
    reference: 'Artt. 73–78 CCNL 16.11.2022',
    rule: 'Bilancio dell’ente (salvo differenziali F01/F02 e assegno riassorbibile O/N15).',
  },
  {
    item: 'Lavoro aggiuntivo / supplementare part-time',
    reference: 'Art. 55, cc. 2–7, CCNL 23.02.2026',
    rule: 'Oneri sulle risorse dello straordinario (+15% / +25%), non sul Fondo decentrato.',
  },
  {
    item: 'Mensa, buoni pasto, missioni, mansioni superiori, diritti rogito vice-segretario',
    reference: 'Art. 27 CCNL 23.02.2026 · art. 52 D.Lgs. 165/2001 · art. 11 CCNL 9.05.2006',
    rule: 'Voci a disciplina autonoma o a bilancio; non costituiscono istituti ordinari del Fondo.',
  },
];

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
    previousYearCombinedTotal?: number;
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

export interface OrganisationalProject2027 {
  id: string;
  title?: string;
  amount?: number;
  paid?: number;
  savings?: number;
}

export interface PerformanceConsuntivo2027 {
  individualPaid?: number;
  individualSavings?: number;
  premiumPaid?: number;
  premiumSavings?: number;
  organisationalPaid?: number;
  organisationalSavings?: number;
}

export interface Allocation2027 {
  phase?: 'planning' | 'distribution';
  performanceParticipants?: number;
  zeroParticipantsReason?: string;
  rows?: AllocationRow2027[];
  organisationalProjects?: OrganisationalProject2027[];
  performanceConsuntivo?: PerformanceConsuntivo2027;
  agreement?: string;
  closeout?: { savings?: number; act?: string };
  allowances?: Partial<Record<AllowanceAllocationKind, {
    applicable?: boolean;
    daily?: number;
    days?: number;
    act?: string;
  }>>;
}
