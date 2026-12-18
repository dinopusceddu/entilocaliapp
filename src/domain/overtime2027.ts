export const overtimeFadKeys = {
  stable: 'st_art79c1_art14c3_art67c2g_riduzioneStraordinario',
  deduction: 'st_riduzioneFondoStraordinario',
  savings: 'vn_art15c1m_art67c3e_risparmiStraordinario',
} as const;

export const overtimeSourceCodeValues = [
  'S.01', 'S.02', 'S.03', 'S.04', 'S.05', 'S.06', 'S.07', 'S.08',
  'S.09', 'S.10', 'S.11', 'S.12', 'S.13', 'S.14', 'S.15', 'S.16',
  'S.17', 'S.18', 'S.19', 'S.20', 'S.21', 'S.22', 'S.23', 'S.24',
] as const;

export type OvertimeSourceCode = typeof overtimeSourceCodeValues[number];

export const overtimeSpecialSourceCodeValues = [
  'S.05', 'S.06', 'S.07', 'S.08', 'S.09', 'S.10', 'S.11', 'S.12',
  'S.13', 'S.14', 'S.15', 'S.16', 'S.17', 'S.18', 'S.19', 'S.20',
  'S.21', 'S.22', 'S.23', 'S.24',
] as const;

export type OvertimeSpecialSourceCode = typeof overtimeSpecialSourceCodeValues[number];

export type OvertimeSourceSection = 'ordinary' | 'special';
export type OvertimeLimitRegime = 'SUBJECT' | 'EXCLUDED' | 'CONDITIONAL';

export interface OvertimeSourceCatalogEntry {
  code: OvertimeSourceCode;
  section: OvertimeSourceSection;
  groupLabel: string;
  label: string;
  normativeSource: string;
  rgsCode: string;
  limitRegime: OvertimeLimitRegime;
  defaultTreatment?: 'included' | 'excluded';
  limitEffect: string;
  legacyKind: 'elezioni' | 'calamita' | 'altro';
  dirigenzaRule?: 'withDirigenza' | 'withoutDirigenza';
  operationalNote?: string;
}

export const overtimeSourceCatalog: readonly OvertimeSourceCatalogEntry[] = [
  {
    code: 'S.01',
    section: 'ordinary',
    groupLabel: 'Dotazione ordinaria e incrementi',
    label: 'Dotazione ordinaria storica di riferimento',
    normativeSource: 'Art. 14, comma 1 e comma 4, CCNL 01.04.1999',
    rgsCode: 'F15N',
    limitRegime: 'SUBJECT',
    defaultTreatment: 'included',
    limitEffect: 'Inclusa nel limite complessivo del trattamento accessorio ex art. 23, c. 2, D.Lgs. 75/2017.',
    legacyKind: 'altro',
    operationalNote: 'La riduzione storica del 3% dal 31.12.1999 è già incorporata nella base storica e non va ripetuta.',
  },
  {
    code: 'S.02',
    section: 'ordinary',
    groupLabel: 'Dotazione ordinaria e incrementi',
    label: 'Incremento con risorse proprie di bilancio – enti con dirigenza',
    normativeSource: 'Art. 7, comma 4, lett. al), CCNL 28.10.2026',
    rgsCode: 'F00O',
    limitRegime: 'SUBJECT',
    defaultTreatment: 'included',
    limitEffect: 'Incluso nel limite ex art. 23, c. 2, D.Lgs. 75/2017 (richiede capienza nel tetto e disponibilità di bilancio).',
    legacyKind: 'altro',
    dirigenzaRule: 'withDirigenza',
    operationalNote: 'Contrattazione integrativa obbligatoria; non è consentita la riduzione del Fondo risorse decentrate.',
  },
  {
    code: 'S.03',
    section: 'ordinary',
    groupLabel: 'Dotazione ordinaria e incrementi',
    label: 'Incremento con risorse proprie di bilancio – enti senza dirigenza',
    normativeSource: 'Art. 24, comma 1, lett. b), CCNL 28.10.2026',
    rgsCode: 'F00O',
    limitRegime: 'SUBJECT',
    defaultTreatment: 'included',
    limitEffect: 'Incluso nel limite complessivo ex art. 23, c. 2, D.Lgs. 75/2017.',
    legacyKind: 'altro',
    dirigenzaRule: 'withoutDirigenza',
    operationalNote: 'Non richiede previa contrattazione integrativa ai sensi dell’art. 24, c. 1, lett. b), se non viene ridotto il Fondo risorse decentrate.',
  },
  {
    code: 'S.04',
    section: 'ordinary',
    groupLabel: 'Dotazione ordinaria e incrementi',
    label: 'Incremento mediante riduzione del Fondo risorse decentrate – enti senza dirigenza',
    normativeSource: 'Art. 24, comma 1, lett. b), CCNL 28.10.2026',
    rgsCode: 'F00O',
    limitRegime: 'SUBJECT',
    defaultTreatment: 'included',
    limitEffect: 'Incluso, a invarianza complessiva delle risorse soggette al tetto (riduce di pari importo la parte stabile del Fondo dipendenti).',
    legacyKind: 'altro',
    dirigenzaRule: 'withoutDirigenza',
    operationalNote: 'Richiede previa contrattazione integrativa. La quota scala automaticamente dal Fondo dipendenti: non reinserirla in Decurtazioni 2027 (D.14).',
  },
  {
    code: 'S.05',
    section: 'special',
    groupLabel: 'Elettorale e referendario',
    label: 'Straordinario per elezioni politiche',
    normativeSource: 'Art. 14, c. 2, CCNL 01.04.1999; art. 39 CCNL 14.09.2000; art. 15 D.L. 8/1993',
    rgsCode: 'F15O',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: 'excluded',
    limitEffect: 'Escluso dal limite per le quote integralmente eterofinanziate (rimborso dello Stato).',
    legacyKind: 'elezioni',
    operationalNote: 'Contabilizzare separatamente dalla dotazione ordinaria; limiti elettorali medi di 40 ore/mese e individuali di 60 ore/mese.',
  },
  {
    code: 'S.06',
    section: 'special',
    groupLabel: 'Elettorale e referendario',
    label: 'Straordinario per elezioni europee',
    normativeSource: 'Art. 14, c. 2, CCNL 01.04.1999; art. 39 CCNL 14.09.2000; art. 15 D.L. 8/1993',
    rgsCode: 'F15O',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: 'excluded',
    limitEffect: 'Escluso dal limite per le quote integralmente eterofinanziate.',
    legacyKind: 'elezioni',
    operationalNote: 'Contabilizzare separatamente; l’esclusione dai limiti contrattuali ordinari richiede comunque la verifica della copertura eterofinanziata.',
  },
  {
    code: 'S.07',
    section: 'special',
    groupLabel: 'Elettorale e referendario',
    label: 'Straordinario per elezioni regionali',
    normativeSource: 'Art. 39 CCNL 14.09.2000 e legislazione regionale applicabile',
    rgsCode: 'F15O',
    limitRegime: 'CONDITIONAL',
    limitEffect: 'Escluso per le quote effettivamente rimborsate dalla Regione; incluso per eventuali quote a carico del bilancio dell’ente.',
    legacyKind: 'elezioni',
    operationalNote: 'Verificare l’atto regionale di rimborso; per consultazioni concomitanti ripartire le spese secondo la disciplina applicabile.',
  },
  {
    code: 'S.08',
    section: 'special',
    groupLabel: 'Elettorale e referendario',
    label: 'Straordinario per elezioni comunali',
    normativeSource: 'Art. 39 CCNL 14.09.2000; art. 15 D.L. 8/1993',
    rgsCode: 'F15O',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: 'included',
    limitEffect: 'Incluso nel limite art. 23, c. 2 per le quote a carico del bilancio comunale, salvo specifiche deroghe legislative.',
    legacyKind: 'elezioni',
    operationalNote: 'L’esclusione dal tetto orario contrattuale ordinario non comporta automaticamente l’esclusione dal tetto di spesa ex art. 23, c. 2.',
  },
  {
    code: 'S.09',
    section: 'special',
    groupLabel: 'Elettorale e referendario',
    label: 'Straordinario per altre consultazioni elettorali',
    normativeSource: 'Art. 39 CCNL 14.09.2000 e specifiche disposizioni elettorali',
    rgsCode: 'F15O',
    limitRegime: 'CONDITIONAL',
    limitEffect: 'Incluso o escluso secondo la provenienza delle risorse (rimborso esterno vs bilancio dell’ente) e le deroghe applicabili.',
    legacyKind: 'elezioni',
    operationalNote: 'Richiede autorizzazione preventiva del personale e rendicontazione distinta.',
  },
  {
    code: 'S.10',
    section: 'special',
    groupLabel: 'Elettorale e referendario',
    label: 'Straordinario per consultazioni referendarie',
    normativeSource: 'Art. 39 CCNL 14.09.2000; art. 17 L. 136/1976',
    rgsCode: 'F15O',
    limitRegime: 'CONDITIONAL',
    limitEffect: 'Escluso se eterofinanziato con rimborso statale/regionale; incluso per referendum locali a carico del bilancio dell’ente.',
    legacyKind: 'elezioni',
    operationalNote: 'Verificare l’atto di riparto in caso di consultazioni concomitanti.',
  },
  {
    code: 'S.11',
    section: 'special',
    groupLabel: 'Eventi eccezionali, calamità e sisma',
    label: 'Straordinario per eventi eccezionali e imprevedibili',
    normativeSource: 'Art. 14, c. 2, CCNL 01.04.1999; art. 39 CCNL 14.09.2000',
    rgsCode: 'F15P',
    limitRegime: 'CONDITIONAL',
    limitEffect: 'Incluso o escluso in base allo specifico titolo legislativo o provvedimento attuativo di copertura.',
    legacyKind: 'calamita',
    operationalNote: 'La sola dichiarazione di emergenza non autorizza autonomamente incrementi oltre i limiti applicabili.',
  },
  {
    code: 'S.12',
    section: 'special',
    groupLabel: 'Eventi eccezionali, calamità e sisma',
    label: 'Straordinario per calamità naturali e protezione civile',
    normativeSource: 'Artt. 24-25 e 44 D.Lgs. 1/2018; specifiche ordinanze e disposizioni legislative',
    rgsCode: 'F15P',
    limitRegime: 'CONDITIONAL',
    limitEffect: 'Escluso se coperto da ordinanze di protezione civile o Fondo emergenze nazionali con deroga espressa; altrimenti incluso.',
    legacyKind: 'calamita',
    operationalNote: 'Verificare copertura finanziaria, categorie interessate, periodo autorizzato ed eventuali deroghe espresse.',
  },
  {
    code: 'S.13',
    section: 'special',
    groupLabel: 'Eventi eccezionali, calamità e sisma',
    label: 'Straordinario per emergenze e ricostruzioni post-sisma',
    normativeSource: 'D.L. 189/2016 e disposizioni legislative e commissariali speciali',
    rgsCode: 'F15P',
    limitRegime: 'CONDITIONAL',
    limitEffect: 'Escluso nei limiti e per il personale espressamente coperti dalle ordinanze commissariali e leggi speciali.',
    legacyKind: 'calamita',
    operationalNote: 'Quantificare risorse e prestazioni autorizzabili secondo le ordinanze commissariali vigenti.',
  },
  {
    code: 'S.14',
    section: 'special',
    groupLabel: 'ISTAT e attività fuori orario',
    label: 'Prestazioni fuori orario per censimenti ISTAT',
    normativeSource: 'Art. 14, c. 5, CCNL 01.04.1999',
    rgsCode: 'F00O',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: 'excluded',
    limitEffect: 'Escluso dal limite se integralmente eterofinanziato attraverso specifici trasferimenti ISTAT.',
    legacyKind: 'altro',
    operationalNote: 'Tenere distinto dallo straordinario ordinario: comprende compensi speciali per attività fuori orario finanziate da terzi.',
  },
  {
    code: 'S.15',
    section: 'special',
    groupLabel: 'ISTAT e attività fuori orario',
    label: 'Prestazioni fuori orario per indagini statistiche e attività settoriali finanziate da altri enti pubblici',
    normativeSource: 'Art. 14, c. 5, CCNL 01.04.1999',
    rgsCode: 'F00O',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: 'excluded',
    limitEffect: 'Escluso solo alle condizioni dell’eterofinanziamento (entrate esterne vincolate, nessuna spesa netta per l’ente).',
    legacyKind: 'altro',
    operationalNote: 'Tenere distinto dallo straordinario ordinario e classificare secondo la concreta natura della prestazione.',
  },
  {
    code: 'S.16',
    section: 'special',
    groupLabel: 'Polizia Locale (D.L. 23/2026)',
    label: 'Straordinario Polizia Locale – Fondo sicurezza urbana',
    normativeSource: 'Art. 35-quater D.L. 113/2018; art. 6, c. 3, D.L. 23/2026; art. 39 CCNL 28.10.2026',
    rgsCode: 'F00O',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: 'excluded',
    limitEffect: 'Escluso alle condizioni del finanziamento vincolato e nei limiti delle deroghe previste dalla norma.',
    legacyKind: 'altro',
    operationalNote: 'Richiamato espressamente dall’art. 39 CCNL 28.10.2026; subordinato ai presupposti dell’eterofinanziamento.',
  },
  {
    code: 'S.17',
    section: 'special',
    groupLabel: 'Polizia Locale (D.L. 23/2026)',
    label: 'Straordinario Polizia Locale finanziato dall’imposta di soggiorno',
    normativeSource: 'Art. 4, c. 1, D.Lgs. 23/2011, come modificato dall’art. 6, c. 4, D.L. 23/2026 (conv. L. 54/2026)',
    rgsCode: 'F00O',
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'excluded',
    limitEffect: 'Escluso automaticamente per espressa disposizione legislativa (deroga al limite straordinario, all’art. 23 c. 2 D.Lgs. 75/2017 e all’art. 1 cc. 557/562 L. 296/2006).',
    legacyKind: 'altro',
    operationalNote: 'Nuova fonte di finanziamento autonoma per iniziative di sicurezza urbana della Polizia Locale.',
  },
  {
    code: 'S.18',
    section: 'special',
    groupLabel: 'Polizia Locale (D.L. 23/2026)',
    label: 'Straordinario Polizia Locale finanziato dai proventi del Codice della strada',
    normativeSource: 'Art. 6, c. 5, D.L. 23/2026 (conv. L. 54/2026); art. 208, cc. 4 lett. c) e 5-bis, D.Lgs. 285/1992',
    rgsCode: 'F00O',
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'excluded',
    limitEffect: 'Escluso automaticamente per espressa disposizione legislativa rispetto al limite dell’art. 23, c. 2, D.Lgs. 75/2017.',
    legacyKind: 'altro',
    operationalNote: 'Se inizialmente stanziate nel Fondo risorse decentrate per performance PL, evitare duplicazioni e rispettare la contrattazione integrativa.',
  },
  {
    code: 'S.19',
    section: 'special',
    groupLabel: 'Altre disposizioni e trasferimenti',
    label: 'Straordinario finanziato da altre specifiche disposizioni legislative statali',
    normativeSource: 'Art. 39 CCNL 28.10.2026',
    rgsCode: 'F00O',
    limitRegime: 'CONDITIONAL',
    limitEffect: 'Incluso o escluso secondo l’espressa previsione derogatoria della legge statale di riferimento.',
    legacyKind: 'altro',
  },
  {
    code: 'S.20',
    section: 'special',
    groupLabel: 'Altre disposizioni e trasferimenti',
    label: 'Straordinario finanziato da specifiche disposizioni legislative regionali',
    normativeSource: 'Art. 14, c. 2, CCNL 01.04.1999; art. 39 CCNL 28.10.2026',
    rgsCode: 'F00O',
    limitRegime: 'CONDITIONAL',
    limitEffect: 'Incluso o escluso secondo la specifica disciplina e i vincoli statali di finanza pubblica.',
    legacyKind: 'altro',
  },
  {
    code: 'S.21',
    section: 'special',
    groupLabel: 'Altre disposizioni e trasferimenti',
    label: 'Straordinario finanziato da programmi europei o altri finanziamenti vincolati',
    normativeSource: 'Specifiche disposizioni legislative e attuative; art. 39 CCNL 28.10.2026',
    rgsCode: 'F00O',
    limitRegime: 'CONDITIONAL',
    limitEffect: 'Escluso solo in presenza di idoneo titolo giuridico ed integrale copertura eterofinanziata.',
    legacyKind: 'altro',
  },
  {
    code: 'S.22',
    section: 'ordinary',
    groupLabel: 'Dotazione ordinaria e incrementi',
    label: 'Trasferimento di risorse per personale e funzioni trasferite',
    normativeSource: 'Specifica disciplina legislativa o convenzionale del trasferimento',
    rgsCode: 'F00O',
    limitRegime: 'CONDITIONAL',
    limitEffect: 'Segue la natura originaria delle risorse (rilevante o esclusa secondo le regole applicabili al trasferimento).',
    legacyKind: 'altro',
  },
  {
    code: 'S.23',
    section: 'ordinary',
    groupLabel: 'Dotazione ordinaria e incrementi',
    label: 'Ricostituzione di dotazioni precedentemente azzerate',
    normativeSource: 'Corte dei conti, Sez. Lombardia, n. 368/2025/PAR',
    rgsCode: 'F00O',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: 'included',
    limitEffect: 'Inclusa nel limite art. 23, c. 2, salvo specifiche deroghe normative.',
    legacyKind: 'altro',
    operationalNote: 'Ammessa solo se lo straordinario fu azzerato senza trasferire stabilmente le risorse al Fondo decentrato e in presenza di esigenze eccezionali documentate.',
  },
  {
    code: 'S.24',
    section: 'special',
    groupLabel: 'Altre disposizioni e trasferimenti',
    label: 'Altre risorse straordinarie previste da leggi speciali o emergenziali',
    normativeSource: 'Specifico titolo legislativo da indicare',
    rgsCode: 'F00O',
    limitRegime: 'CONDITIONAL',
    limitEffect: 'Incluso o escluso in relazione allo specifico titolo legislativo.',
    legacyKind: 'altro',
  },
] as const;

export const overtimeSourceByCode = new Map<string, OvertimeSourceCatalogEntry>(
  overtimeSourceCatalog.map(item => [item.code, item]),
);

export function findOvertimeSource(code?: string): OvertimeSourceCatalogEntry | undefined {
  return code ? overtimeSourceByCode.get(code) : undefined;
}

export const overtimeReductionCodeValues = [
  'R.01', 'R.02', 'R.03', 'R.04', 'R.05', 'R.06', 'R.07', 'R.08', 'R.09', 'R.10',
] as const;

export type OvertimeReductionCode = typeof overtimeReductionCodeValues[number];

export const overtimeListReductionCodeValues = [
  'R.01', 'R.03', 'R.04', 'R.05', 'R.06', 'R.07', 'R.08', 'R.09', 'R.10',
] as const;

export type OvertimeListReductionCode = typeof overtimeListReductionCodeValues[number];

export type OvertimeReductionNature = 'annual' | 'permanent' | 'temporary' | 'transfer' | 'historical';

export interface OvertimeReductionCatalogEntry {
  code: OvertimeReductionCode;
  label: string;
  normativeSource: string;
  rgsCode: string;
  nature: OvertimeReductionNature;
  natureLabel: string;
  limitEffect: string;
  forceTreatment?: 'included' | 'excluded';
  defaultTreatment?: 'included' | 'excluded';
  isHistorical?: boolean;
  showEndYear?: boolean;
  operationalNote?: string;
}

export const overtimeReductionCatalog: readonly OvertimeReductionCatalogEntry[] = [
  {
    code: 'R.02',
    label: 'Riduzione stabile a favore del Fondo risorse decentrate',
    normativeSource: 'Art. 37, comma 3, lett. h), CCNL 28.10.2026',
    rgsCode: 'F15R',
    nature: 'transfer',
    natureLabel: 'Permanente · trasferimento',
    limitEffect: 'Trasferimento permanente a invariabilità di tetto complessivo: conserva la natura di risorsa soggetta al limite (F15R → F00K).',
    forceTreatment: 'included',
    operationalNote: 'Verifica se la riduzione effettuata fino al 2026 è già incorporata nella parte stabile consolidata del Fondo 2027.',
  },
  {
    code: 'R.04',
    label: 'Riduzione annuale per rispetto del limite del trattamento accessorio',
    normativeSource: 'Art. 23, comma 2, D.Lgs. 75/2017',
    rgsCode: 'F01P',
    nature: 'annual',
    natureLabel: 'Annuale',
    limitEffect: 'Riduce esclusivamente le risorse dello straordinario soggette al tetto per l’esercizio corrente, senza consolidamento automatico.',
    forceTreatment: 'included',
    operationalNote: 'Indica espressamente negli atti che si tratta di contenimento riferito al solo esercizio 2027 e non di riduzione permanente.',
  },
  {
    code: 'R.06',
    label: 'Riduzione per trasferimento definitivo di personale e funzioni',
    normativeSource: 'Specifiche disposizioni sul trasferimento',
    rgsCode: 'F01P',
    nature: 'permanent',
    natureLabel: 'Permanente / titolo trasferimento',
    limitEffect: 'Segue la natura delle risorse trasferite rispetto al limite.',
  },
  {
    code: 'R.07',
    label: 'Riduzione conseguente all’esternalizzazione di servizi',
    normativeSource: 'Art. 6-bis, D.Lgs. 165/2001, ove applicabile allo specifico aggregato',
    rgsCode: 'F01P',
    nature: 'temporary',
    natureLabel: 'Temporanea',
    limitEffect: 'Riduzione temporanea per il periodo di esternalizzazione.',
    showEndYear: true,
  },
  {
    code: 'R.08',
    label: 'Riduzione per recupero o rettifica di risorse illegittimamente costituite',
    normativeSource: 'Specifico titolo di recupero o provvedimento di autotutela',
    rgsCode: 'F01P',
    nature: 'temporary',
    natureLabel: 'Temporanea o definitiva',
    limitEffect: 'Segue la qualificazione della quota oggetto di recupero o autotutela.',
    showEndYear: true,
  },
  {
    code: 'R.09',
    label: 'Riduzione o revoca di finanziamenti esterni vincolati',
    normativeSource: 'Disposizione legislativa o provvedimento di finanziamento',
    rgsCode: 'F01P',
    nature: 'annual',
    natureLabel: 'Annuale',
    limitEffect: 'Incide di norma sulle risorse escluse dal limite (se riferita a quote eterofinanziate).',
    defaultTreatment: 'excluded',
  },
  {
    code: 'R.10',
    label: 'Altre riduzioni per specifici obblighi normativi',
    normativeSource: 'Specifico titolo giuridico da indicare',
    rgsCode: 'F01P',
    nature: 'annual',
    natureLabel: 'Da determinare',
    limitEffect: 'Da classificare secondo lo specifico titolo giuridico.',
  },
  {
    code: 'R.01',
    label: 'Riduzione storica del 3%',
    normativeSource: 'Art. 14, comma 4, CCNL 01.04.1999',
    rgsCode: 'Storica',
    nature: 'historical',
    natureLabel: 'Permanente · già incorporata',
    limitEffect: 'Riduzione operata una sola volta dal 31.12.1999; non va ripetuta se la dotazione ordinaria è già al netto.',
    isHistorical: true,
    defaultTreatment: 'included',
  },
  {
    code: 'R.03',
    label: 'Riduzioni stabili effettuate negli anni precedenti',
    normativeSource: 'Art. 67, comma 2, lett. g), CCNL 21.05.2018',
    rgsCode: 'F15R',
    nature: 'historical',
    natureLabel: 'Permanente · storica',
    limitEffect: 'Già incorporate nella dotazione storica corrente e nella parte stabile 2026: evitare doppie sottrazioni.',
    isHistorical: true,
    defaultTreatment: 'included',
  },
  {
    code: 'R.05',
    label: 'Riduzioni storiche derivanti dalle misure di contenimento, ove imputate allo straordinario',
    normativeSource: 'Art. 9, c. 2-bis, D.L. 78/2010; L. 147/2013; L. 208/2015',
    rgsCode: 'F01P',
    nature: 'historical',
    natureLabel: 'Storica',
    limitEffect: 'Già recepite nella base consolidata 2016/2017; sottrarre solo se la dotazione di riferimento è esposta al lordo.',
    isHistorical: true,
    defaultTreatment: 'included',
  },
] as const;

export const overtimeReductionByCode = new Map<string, OvertimeReductionCatalogEntry>(
  overtimeReductionCatalog.map(item => [item.code, item]),
);

export function findOvertimeReduction(code?: string): OvertimeReductionCatalogEntry | undefined {
  return code ? overtimeReductionByCode.get(code) : undefined;
}

export const overtimeExcludedFromFundGuide: readonly { item: string; treatment: string }[] = [
  {
    item: 'Prestazioni della Polizia Locale per manifestazioni private (art. 22, c. 3-bis, D.L. 50/2017; art. 56-ter CCNL 21.05.2018)',
    treatment: 'Compensi aggiuntivi integralmente a carico dell’organizzatore: vanno tenuti in un aggregato separato e non concorrono né al limite individuale delle ore né al Fondo ordinario',
  },
  {
    item: 'Indennità di turno e indennità di reperibilità in quanto tale',
    treatment: 'Istituti finanziati sul Fondo risorse decentrate (non sul Fondo straordinario, salvo le ore effettive di straordinario da chiamata in reperibilità)',
  },
  {
    item: 'Maggiorazioni per mancato riposo settimanale / riposo compensativo',
    treatment: 'Non rientrano automaticamente nell’aggregato del Fondo lavoro straordinario',
  },
  {
    item: 'Elevazione del limite individuale di 180 ore (art. 7, c. 4, lett. s), CCNL 28.10.2026)',
    treatment: 'L’aumento fino al 2% dell’organico non genera automaticamente alcun incremento finanziario del Fondo straordinario',
  },
  {
    item: 'Economie annuali dello straordinario (art. 37, c. 4, lett. d), CCNL 28.10.2026)',
    treatment: 'Destinazione vincolata alla parte variabile del Fondo risorse decentrate dell’anno successivo; non possono essere riutilizzate per incrementare lo straordinario (ARAN)',
  },
];

export interface OvertimeReduction2027 {
  id: string;
  code?: OvertimeListReductionCode;
  amount?: number;
  absorbed?: number;
  treatment?: 'included' | 'excluded';
  endYear?: number;
  title?: string;
  act?: string;
  confirmed?: boolean;
}

export interface Overtime2027Evidence {
  stable?: { act?: string; consolidated?: boolean; ordinaryNet?: boolean; confirmed?: boolean };
  increment?: { act?: string; agreementVerified?: boolean; agreement?: string; ordinaryIncludes?: boolean; confirmed?: boolean };
  savings?: { origin?: number; act?: string; used?: number; confirmed?: boolean };
  specificNone?: boolean;
  specific?: {
    id: string;
    sourceCode?: OvertimeSpecialSourceCode;
    kind?: 'elezioni' | 'calamita' | 'altro';
    title?: string;
    amount?: number;
    fundingTitle?: string;
    treatment?: 'included' | 'excluded';
    exclusionVerified?: boolean; exclusionTitle?: string;
    confirmed?: boolean;
  }[];
  reductions?: OvertimeReduction2027[];
}
