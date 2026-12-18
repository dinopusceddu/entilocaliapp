export const dirigenzaConditionalStatusValues = [
  'INCLUSA',
  'ESCLUSA',
  'MISTA',
  'DA_VERIFICARE',
] as const;

export type DirigenzaConditionalStatus = (typeof dirigenzaConditionalStatusValues)[number];

export const dirigenzaConditionalCodeValues = [
  'C.01',
  'C.02',
  'C.03',
  'C.04',
  'C.05',
  'C.06',
  'C.07',
  'C.08',
  'C.09',
  'C.10',
  'C.11',
  'C.12',
] as const;

export type DirigenzaConditionalCode = (typeof dirigenzaConditionalCodeValues)[number];

export interface DirigenzaConditionalSpec {
  code: DirigenzaConditionalCode;
  label: string;
  normativeSource: string;
  guidance: string;
  requiresTitle?: boolean;
}

export const dirigenzaConditionalCatalog: readonly DirigenzaConditionalSpec[] = [
  {
    code: 'C.01',
    label: 'Compensi derivanti dal principio di onnicomprensività',
    normativeSource: 'Art. 24, c. 3, D.Lgs. 165/2001; art. 57, c. 2, lett. b) e d), CCNL 17.12.2020; art. 43 CCNL 16.07.2024',
    guidance: 'Esclusi solo se integralmente finanziati da soggetti terzi, aggiuntivi, vincolati e privi di aggravio sul bilancio (Corte dei conti Marche n. 104/2025).',
  },
  {
    code: 'C.02',
    label: 'Contratti di sponsorizzazione',
    normativeSource: 'Art. 43, L. 449/1997; art. 57, c. 2, lett. b), CCNL 17.12.2020',
    guidance: 'Esclusione ammessa solo per entrate aggiuntive da specifici contratti con terzi con integrale copertura (Corte dei conti Liguria n. 105/2018).',
  },
  {
    code: 'C.03',
    label: 'Accordi di collaborazione con soggetti privati',
    normativeSource: 'Art. 43, L. 449/1997; art. 57, c. 2, lett. b), CCNL 17.12.2020',
    guidance: 'Verificare l’effettiva provenienza esterna delle somme ed escludere ogni finanziamento ordinario di bilancio.',
  },
  {
    code: 'C.04',
    label: 'Convenzioni con soggetti pubblici o privati per prestazioni aggiuntive',
    normativeSource: 'Art. 43, L. 449/1997; art. 57, c. 2, lett. b), CCNL 17.12.2020',
    guidance: 'In caso di finanziamento misto (parte terzi, parte Comune) utilizzare lo stato MISTA separando le due quote.',
  },
  {
    code: 'C.05',
    label: 'Proventi per servizi pubblici non essenziali e prestazioni a terzi',
    normativeSource: 'Art. 43, L. 449/1997; art. 57, c. 2, lett. b), CCNL 17.12.2020',
    guidance: 'I proventi ordinari dell’attività istituzionale restano inclusi nel limite art. 23, c. 2.',
  },
  {
    code: 'C.06',
    label: 'Risparmi derivanti da piani di razionalizzazione della spesa (max 50%)',
    normativeSource: 'Art. 16, cc. 4-5, D.L. 98/2011; Corte dei conti Sez. Autonomie n. 2/2013/QMIG',
    guidance: 'Escluse solo le economie effettive, aggiuntive e certificate con diretto coinvolgimento della dirigenza; generici risparmi restano inclusi.',
  },
  {
    code: 'C.07',
    label: 'Proventi delle sanzioni del Codice della strada destinati a incentivi',
    normativeSource: 'Art. 208, cc. 4-5, D.Lgs. 285/1992; art. 41 CCNL 16.07.2024; Sez. Autonomie n. 5/2019/QMIG',
    guidance: 'Esclusa la sola quota eccedente le riscossioni dell’esercizio precedente per specifici progetti di potenziamento; la quota ordinaria resta inclusa.',
  },
  {
    code: 'C.08',
    label: 'Compensi professionali dell’avvocatura interna con compensazione parziale',
    normativeSource: 'Art. 9, D.L. 90/2014; Corte dei conti SS.RR. n. 56/CONTR/2011',
    guidance: 'Suddividere tra spese recuperate da controparte soccombente (escluse) e quota a carico del bilancio comunale (inclusa e soggetta al limite 2013).',
  },
  {
    code: 'C.09',
    label: 'Finanziamenti europei espressamente destinabili a incentivi della dirigenza',
    normativeSource: 'Art. 57, c. 2, lett. b), CCNL 17.12.2020; disciplina specifica del programma',
    guidance: 'Verificare titolo giuridico idoneo a remunerare i dirigenti, carattere aggiuntivo delle somme e assenza di maggiori oneri ordinari.',
  },
  {
    code: 'C.10',
    label: 'Finanziamenti statali o regionali destinabili a incentivi della dirigenza',
    normativeSource: 'Art. 57, c. 2, lett. b), CCNL 17.12.2020; specifica disposizione di legge',
    guidance: 'In assenza di deroga legislativa o giurisprudenziale documentata, la risorsa concorre al limite art. 23, c. 2.',
  },
  {
    code: 'C.11',
    label: 'Altri finanziamenti esterni o trasferimenti di soggetti terzi',
    normativeSource: 'Art. 57, c. 2, lett. b), CCNL 17.12.2020',
    guidance: 'L’esclusione richiede prova dell’integrale eterofinanziamento e della specifica destinazione al trattamento accessorio dirigenziale.',
  },
  {
    code: 'C.12',
    label: 'Ulteriori risorse previste da specifiche disposizioni di legge',
    normativeSource: 'Art. 57, c. 2, lett. b), CCNL 17.12.2020 (titolo normativo obbligatorio)',
    guidance: 'Non costituisce autorizzazione generica: indicare sempre la norma primaria applicabile e l’eventuale base dell’esclusione.',
    requiresTitle: true,
  },
];

export const dirigenzaConditionalByCode = Object.fromEntries(
  dirigenzaConditionalCatalog.map(item => [item.code, item])
) as Record<DirigenzaConditionalCode, DirigenzaConditionalSpec>;

export interface DirigenzaConditionalItem2027 {
  id: string;
  code: DirigenzaConditionalCode;
  title?: string;
  amount?: number;
  status?: DirigenzaConditionalStatus;
  subjectAmount?: number;
  excludedAmount?: number;
  exclusionReference?: string;
  notes?: string;
}

export interface Dirigenza2027Data {
  base2020IncludesRia?: boolean;
  base2020Includes153?: boolean;
  ms2015?: number;
  ms2018?: number;
  ms2021?: number;
  primaIstituzione?: number;
  rateiRiaAnnoPrecedente?: number;
  avvocaturaSpeseCompensate?: number;
  incentiviImuTari?: number;
  incentiviFunzioniTecniche?: number;
  incentiviFunzioniTecnichePnrr?: number;
  avvocaturaSpeseRecuperate?: number;
  pnrrExtensionConfirmed?: boolean;
  arretrati153Ms2015?: number;
  arretrati305Ms2021?: number;
  arretrati022Ms2018?: number;
  arretrati022Ms2021?: number;
  welfareIntegrativo?: number;
  conditionalItems?: DirigenzaConditionalItem2027[];
}

export interface DirigenzaNonSourceInstitute {
  institute: string;
  reference: string;
  treatment: string;
}

export const dirigenzaNonSourceInstitutes: readonly DirigenzaNonSourceInstitute[] = [
  { institute: 'Incarichi dirigenziali ad interim', reference: 'Art. 40 CCNL 16.07.2024', treatment: 'Utilizzo del Fondo' },
  { institute: 'Differenziazione della retribuzione di posizione', reference: 'Art. 42 CCNL 16.07.2024', treatment: 'Utilizzo del Fondo' },
  { institute: 'Maggiorazione della retribuzione di risultato', reference: 'Art. 13 CCNL 23.02.2026', treatment: 'Utilizzo del Fondo' },
  { institute: 'Elemento di garanzia in distacco sindacale', reference: 'Art. 25 CCNL 23.02.2026', treatment: 'Utilizzo del Fondo' },
  { institute: 'Incarichi di RPCT, RTD e DPO', reference: 'Art. 21, c. 1, lett. c), CCNL 23.02.2026', treatment: 'Utilizzo del Fondo' },
  { institute: 'Incentivi alla mobilità territoriale del dirigente', reference: 'Art. 52 CCNL 17.12.2020', treatment: 'Utilizzo del Fondo' },
  { institute: 'Economie da posizioni dirigenziali vacanti', reference: 'Art. 57, c. 3, CCNL 17.12.2020', treatment: 'Redistribuzione interna nell’anno' },
  { institute: 'Incremento individuale di posizione di € 1.792,44', reference: 'Art. 22, c. 4, CCNL 23.02.2026', treatment: 'Finanziato dal Fondo ex art. 24' },
  { institute: 'Retribuzione di posizione e risultato segretari', reference: 'Disciplina specifica segretari', treatment: 'Estranea al Fondo dirigenza' },
  { institute: 'Incremento 48% D.L. 25/2025', reference: 'Art. 14, c. 1-bis, D.L. 25/2025', treatment: 'Non applicabile alla dirigenza' },
  { institute: 'Incarichi art. 110 TUEL e indennità ad personam', reference: 'Art. 110 D.Lgs. 267/2000', treatment: 'Fuori Fondo ma rilevanti sul limite complessivo' },
];
