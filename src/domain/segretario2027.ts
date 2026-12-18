export const segretarioConditionalStatusValues = [
  'INCLUSA',
  'ESCLUSA',
  'MISTA',
  'DA_VERIFICARE',
] as const;

export type SegretarioConditionalStatus = (typeof segretarioConditionalStatusValues)[number];

export const segretarioScavalcoStatusValues = [
  'INCLUSA',
  'ESCLUSA',
  'DA_VERIFICARE',
] as const;

export type SegretarioScavalcoStatus = (typeof segretarioScavalcoStatusValues)[number];

export const segretarioRisultatoSogliaValues = [
  '10',
  '15',
  '20',
  'oltre_20_metro',
] as const;

export type SegretarioRisultatoSoglia = (typeof segretarioRisultatoSogliaValues)[number];

export const segretarioGraduazioneCriterioValues = [
  'nessuno',
  'lett_a',
  'lett_b',
  'lett_c',
] as const;

export type SegretarioGraduazioneCriterio = (typeof segretarioGraduazioneCriterioValues)[number];

export const segretarioConditionalCodeValues = [
  'S.01',
  'S.02',
  'S.03',
  'S.04',
  'S.05',
  'S.06',
] as const;

export type SegretarioConditionalCode = (typeof segretarioConditionalCodeValues)[number];

export interface SegretarioConditionalSpec {
  code: SegretarioConditionalCode;
  label: string;
  normativeSource: string;
  guidance: string;
  requiresTitle?: boolean;
}

export const segretarioConditionalCatalog: readonly SegretarioConditionalSpec[] = [
  {
    code: 'S.01',
    label: 'Compensi elettorali o referendari previsti da specifiche norme statali',
    normativeSource: 'Art. 56, c. 1, lett. i), CCNL 16.07.2024; L. 59/2019 / specifiche norme statali',
    guidance: 'Esclusi solo se integralmente finanziati con fondi statali dedicati ed espressamente imputabili al segretario.',
  },
  {
    code: 'S.02',
    label: 'Finanziamenti europei o statali espressamente destinati al segretario',
    normativeSource: 'Art. 56, c. 1, lett. i), CCNL 16.07.2024; specifica disposizione finanziaria',
    guidance: 'Verificare il titolo giuridico di destinazione al trattamento accessorio e l’integrale copertura eterofinanziata.',
  },
  {
    code: 'S.03',
    label: 'Proventi per sponsorizzazioni, accordi di collaborazione e servizi a terzi',
    normativeSource: 'Art. 43, L. 449/1997; art. 56, c. 1, lett. i), CCNL 16.07.2024',
    guidance: 'In caso di cofinanziamento ordinario di bilancio utilizzare lo stato MISTA separando quota inclusa e quota esclusa.',
  },
  {
    code: 'S.04',
    label: 'Compensi da convenzioni o accordi con altre PA integralmente rimborsati',
    normativeSource: 'Art. 56, c. 1, lett. i), CCNL 16.07.2024; accordo tra amministrazioni',
    guidance: 'L’esclusione richiede prova dell’integrale rimborso esterno e dell’assenza di oneri sul bilancio dell’ente.',
  },
  {
    code: 'S.05',
    label: 'Economie da piani triennali di razionalizzazione della spesa',
    normativeSource: 'Art. 16, cc. 4-5, D.L. 98/2011; Corte dei conti Sez. Autonomie n. 2/2013/QMIG',
    guidance: 'Escluse solo economie effettive, aggiuntive e certificate; generici risparmi di bilancio restano inclusi nel limite.',
  },
  {
    code: 'S.06',
    label: 'Ulteriore compenso previsto da specifica disposizione di legge',
    normativeSource: 'Art. 56, c. 1, lett. i), CCNL 16.07.2024 (titolo normativo obbligatorio)',
    guidance: 'Indicare sempre la disposizione legislativa primaria e la motivazione dell’eventuale esclusione dal limite art. 23, c. 2.',
    requiresTitle: true,
  },
];

export const segretarioConditionalByCode = Object.fromEntries(
  segretarioConditionalCatalog.map(item => [item.code, item])
) as Record<SegretarioConditionalCode, SegretarioConditionalSpec>;

export interface SegretarioConditionalItem2027 {
  id: string;
  code: SegretarioConditionalCode;
  title?: string;
  amount?: number;
  status?: SegretarioConditionalStatus;
  subjectAmount?: number;
  excludedAmount?: number;
  exclusionReference?: string;
  notes?: string;
}

export interface Segretario2027Data {
  // Calcolatore MS storici ente (imputazione diretta 100% ente, mai moltiplicati per % convenzione)
  ms2018?: number;
  ms2021?: number;
  welfareAlternativo080?: number;

  // Sezione A · Voci aggiuntive CCNL 23.02.2026 artt. 38-39 (ripartite pro-quota se in convenzione)
  graduazioneCriterio?: SegretarioGraduazioneCriterio;
  maggiorazioneCapoluogo15?: number;
  maggiorazioneMetropolitana20?: number;
  maggiorazioneUnione?: number;
  clausolaSalvaguardia?: number;
  posizioneDisponibilita30gg?: number;
  indennitaDirettoreGenerale?: number;
  risultatoSoglia?: SegretarioRisultatoSoglia;

  // Sezione B · Ulteriori voci escluse 2027
  incrementoPosizioneCCNL2020?: number;
  effettiDisapplicazioneArt107c3?: number;
  pnrrExtensionConfirmed?: boolean;

  // Sezione C · Voci condizionali, coperture esterne e deroghe
  scavalcoStatus?: SegretarioScavalcoStatus;
  scavalcoMotivation?: string;
  quotaRimborsataMinistero?: number;
  quotaEnteSuRimborsoMinistero?: number;
  contributoStatalePnrrPiccoliComuni?: number;
  dl19PosizioneBaseArt58c1?: number;
  dl44ExtensionConfirmed?: boolean;
  conditionalItems?: SegretarioConditionalItem2027[];

  // Sezione D · Simulatore rideterminazione limite storico 2016 in convenzione (codici SICI LEG433/LEG436/LEG428)
  simulatoreLimite2016Convenzione?: number;
  simulatorePercentualeEnte2016?: number;
}

export interface SegretarioNonApplicableNorm {
  institute: string;
  reference: string;
  treatment: string;
}

export const segretarioNonApplicableNorms: readonly SegretarioNonApplicableNorm[] = [
  {
    institute: 'Incremento fino al 48% delle spese tabellari (D.L. 25/2025)',
    reference: 'Art. 14, c. 1-bis, D.L. 25/2025 (conv. L. 69/2025)',
    treatment: 'Non applicabile ai segretari comunali e provinciali (riguarda solo personale non dirigente ed EQ)',
  },
  {
    institute: 'Incremento in deroga per assunzioni a tempo indeterminato (D.L. 135/2018)',
    reference: 'Art. 11-bis, c. 2, D.L. 135/2018',
    treatment: 'Non applicabile al trattamento accessorio del segretario',
  },
  {
    institute: 'Disciplina del Fondo risorse decentrate del comparto',
    reference: 'Art. 79 CCNL 16.11.2022 / art. 37 CCNL 28.10.2026',
    treatment: 'Il segretario non ha un Fondo stabile/variabile; le risorse sono stanziate a bilancio (Corte conti Lombardia n. 195/2024/PAR)',
  },
  {
    institute: 'Riporto di economie dell’esercizio precedente',
    reference: 'Principi contabili / assenza di Fondo decentrato',
    treatment: 'Le somme di bilancio non spese costituiscono economia di bilancio e non si trascinano al 2027',
  },
  {
    institute: 'RIA del personale cessato',
    reference: 'Istituti dei Fondi comparto e dirigenza',
    treatment: 'Non alimenta gli stanziamenti per il segretario comunale',
  },
  {
    institute: 'Retribuzione di risultato per incarichi ad interim dirigenziali',
    reference: 'Art. 64 CCNL 16.07.2024 / art. 40 CCNL 16.07.2024',
    treatment: 'Grava sul Fondo Dirigenza (non va sommata qui tra le voci del segretario)',
  },
];
