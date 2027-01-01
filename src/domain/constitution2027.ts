export const variableTitles = {
  a: 'Stanziamento autonomo di bilancio',
  b: 'Incremento fino allo 0,22% · monte salari 2018',
  c: 'Incremento fino allo 0,22% · monte salari 2021',
  d: 'Economie dello straordinario accertate',
  e: 'Trattamenti previsti e finanziati da disposizioni di legge',
  f: 'Personale a tempo determinato finanziato da terzi',
  messi: 'Rimborsi per notifiche destinati ai messi',
  gioco: 'Trattamento accessorio del personale delle case da gioco',
  regione: 'Risorsa pregressa regionale non consolidata',
} as const;

export type VariableKey = keyof typeof variableTitles;
export type VariableKind = Exclude<VariableKey, 'b' | 'c' | 'd'>;

export type Art23LimitRegime = 'EXCLUDED' | 'SUBJECT' | 'CONDITIONAL' | 'VERIFY';
export type VariableLimitRegime = 'EXCLUDED' | 'SUBJECT' | 'CONDITIONAL' | 'BY_LAW';

export interface VariableCatalogEntry {
  title: string;
  shortRef: string;
  reference: string;
  limitRegime: VariableLimitRegime;
  limitLabel: string;
  limitReference: string;
}

export const variableCatalog: Record<VariableKey, VariableCatalogEntry> = {
  a: {
    title: variableTitles.a,
    shortRef: 'Art. 37, c. 4, lett. a), CCNL 28.10.2026',
    reference: 'Art. 37, comma 4, lett. a) e comma 5, CCNL 28.10.2026',
    limitRegime: 'SUBJECT',
    limitLabel: 'Inclusa nel limite art. 23, c. 2',
    limitReference:
      'Risorse autonomamente stanziate nei bilanci degli enti: concorrono sempre al limite del trattamento accessorio (art. 37, c. 5, CCNL 28.10.2026).',
  },
  b: {
    title: variableTitles.b,
    shortRef: 'Art. 37, c. 4, lett. b), CCNL 28.10.2026',
    reference: 'Art. 37, comma 4, lett. b) e comma 5, CCNL 28.10.2026 · Art. 1, c. 604, L. 234/2021',
    limitRegime: 'EXCLUDED',
    limitLabel: 'Esclusa dal limite art. 23, c. 2',
    limitReference:
      'Deroga legislativa espressa (art. 1, c. 604, L. 234/2021) confermata dall’art. 37, c. 5, CCNL 28.10.2026.',
  },
  c: {
    title: variableTitles.c,
    shortRef: 'Art. 37, c. 4, lett. c), CCNL 28.10.2026',
    reference: 'Art. 37, comma 4, lett. c) e comma 5, CCNL 28.10.2026 · Art. 1, c. 121, L. 207/2024',
    limitRegime: 'EXCLUDED',
    limitLabel: 'Esclusa dal limite art. 23, c. 2',
    limitReference:
      'Deroga legislativa espressa (art. 1, c. 121, L. 207/2024) confermata dall’art. 37, c. 5, CCNL 28.10.2026.',
  },
  d: {
    title: variableTitles.d,
    shortRef: 'Art. 37, c. 4, lett. d), CCNL 28.10.2026',
    reference: 'Art. 37, comma 4, lett. d) e comma 5, CCNL 28.10.2026',
    limitRegime: 'EXCLUDED',
    limitLabel: 'Esclusa dal limite art. 23, c. 2',
    limitReference:
      'Economie a consuntivo del fondo per lavoro straordinario: escluse dal limite ai sensi dell’art. 37, c. 5, CCNL 28.10.2026.',
  },
  e: {
    title: variableTitles.e,
    shortRef: 'Art. 37, c. 4, lett. e), CCNL 28.10.2026',
    reference: 'Art. 37, comma 4, lett. e) e comma 5, CCNL 28.10.2026',
    limitRegime: 'BY_LAW',
    limitLabel: 'Regime definito per singola disposizione di legge',
    limitReference:
      'Una norma può legittimare l’incremento del Fondo senza autorizzare il superamento del tetto (Corte dei conti, Sez. Liguria, n. 71/2026/PAR). Il regime è determinato automaticamente dalla disposizione scelta o selezionabile nei casi condizionati.',
  },
  f: {
    title: variableTitles.f,
    shortRef: 'Art. 37, c. 4, lett. f), CCNL 28.10.2026',
    reference: 'Art. 37, comma 4, lett. f), CCNL 28.10.2026',
    limitRegime: 'CONDITIONAL',
    limitLabel: 'Inclusa / Esclusa (a seconda dei presupposti)',
    limitReference:
      'Esclusa solo se ricorrono tutti i presupposti dell’eterofinanziamento (Corte dei conti, Sez. Autonomie, nn. 20/2017 e 23/2017; Sez. Lombardia, nn. 111/2022 e 116/2022; Sez. Liguria, n. 71/2026/PAR). In mancanza, inclusa nel limite.',
  },
  messi: {
    title: variableTitles.messi,
    shortRef: 'Art. 37, c. 6, CCNL 28.10.2026 · Art. 67, c. 3, lett. f), CCNL 21.05.2018',
    reference:
      'Art. 37, comma 6, CCNL 28.10.2026 · Art. 67, c. 3, lett. f), CCNL 21.05.2018 · Art. 54, CCNL 14.09.2000',
    limitRegime: 'SUBJECT',
    limitLabel: 'Inclusa nel limite art. 23, c. 2',
    limitReference:
      'Confermata dall’art. 37, c. 6, CCNL 28.10.2026; non beneficia di deroga al limite dell’art. 23, c. 2, D.Lgs. 75/2017.',
  },
  gioco: {
    title: variableTitles.gioco,
    shortRef: 'Art. 37, c. 6, CCNL 28.10.2026 · Art. 67, c. 3, lett. g), CCNL 21.05.2018',
    reference: 'Art. 37, comma 6, CCNL 28.10.2026 · Art. 67, c. 3, lett. g), CCNL 21.05.2018',
    limitRegime: 'SUBJECT',
    limitLabel: 'Inclusa nel limite art. 23, c. 2',
    limitReference:
      'Confermata dall’art. 37, c. 6, CCNL 28.10.2026; soggetta al limite dell’art. 23, c. 2, D.Lgs. 75/2017.',
  },
  regione: {
    title: variableTitles.regione,
    shortRef: 'Art. 37, c. 6, CCNL 28.10.2026 · Art. 67, c. 2, lett. f), CCNL 21.05.2018',
    reference: 'Art. 37, comma 6, CCNL 28.10.2026 · Art. 67, c. 2, lett. f), CCNL 21.05.2018',
    limitRegime: 'SUBJECT',
    limitLabel: 'Inclusa nel limite art. 23, c. 2',
    limitReference:
      'Quota pregressa regionale da riduzione stabile di posti dirigenziali: soggetta al limite dell’art. 23, c. 2, D.Lgs. 75/2017.',
  },
};

export type StatutoryLawGroup =
  | 'incentivi'
  | 'art43'
  | 'economie'
  | 'esterni'
  | 'cds_tributi'
  | 'straordinarie';

export const statutoryLawGroups: { id: StatutoryLawGroup; title: string; shortTitle: string }[] = [
  {
    id: 'incentivi',
    title: '1. Incentivi previsti da specifiche disposizioni legislative',
    shortTitle: '1. Incentivi',
  },
  {
    id: 'art43',
    title: '2. Sponsorizzazioni, convenzioni, servizi aggiuntivi e prestazioni conto terzi',
    shortTitle: '2. Art. 43 / Convenzioni',
  },
  {
    id: 'economie',
    title: '3. Economie di spesa e altre risorse legislative',
    shortTitle: '3. Economie',
  },
  {
    id: 'esterni',
    title: '4. Compensi ISTAT, finanziamenti europei e altri finanziamenti esterni',
    shortTitle: '4. ISTAT / UE / PNRR',
  },
  {
    id: 'cds_tributi',
    title: '5. Proventi del Codice della strada e altre entrate tributarie',
    shortTitle: '5. CdS / Tributi',
  },
  {
    id: 'straordinarie',
    title: '6. Ulteriori disposizioni legislative straordinarie o emergenziali',
    shortTitle: '6. Straordinarie',
  },
];

export const heterofinancingRequirements: readonly string[] = [
  'integrale copertura delle risorse attraverso il finanziamento esterno;',
  "assenza di maggiori oneri a carico del bilancio dell'ente;",
  "mantenimento dell'originario vincolo di destinazione;",
  'verifica della capienza delle risorse a preventivo e a consuntivo;',
  'individuazione del personale effettivamente coinvolto;',
  'svolgimento di attività aggiuntive e verificabili, nel rispetto della legislazione e della contrattazione collettiva.',
];

export interface StatutoryLawEntry {
  code: string;
  number: number;
  group: StatutoryLawGroup;
  normativeSource: string;
  label: string;
  limitRegime: Art23LimitRegime;
  defaultTreatment?: 'SUBJECT' | 'EXCLUDED';
  limitReference: string;
  requiresHeterofinancingChecklist?: boolean;
}

export const statutoryLawCatalog = [
  {
    code: 'art45_dlgs36_2023',
    number: 1,
    group: 'incentivi',
    normativeSource: 'Art. 45, D.Lgs. 36/2023, come modificato dal D.Lgs. 209/2024 e dal D.L. 73/2025',
    label: 'Incentivi per funzioni tecniche relativi a lavori, servizi e forniture',
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference:
      'Risorse gravanti sugli stanziamenti delle singole procedure di affidamento, soggette ad autonomi limiti legislativi.',
  },
  {
    code: 'art113_dlgs50_2016',
    number: 2,
    group: 'incentivi',
    normativeSource: 'Art. 113, D.Lgs. 50/2016 (dal 1° gennaio 2018)',
    label: 'Incentivi per funzioni tecniche relativi alle procedure soggette al precedente Codice dei contratti pubblici (dal 1° gennaio 2018)',
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference: 'Corte dei conti, Sezione Autonomie, n. 6/2018/QMIG.',
  },
  {
    code: 'art113_dlgs50_2016_ante2018',
    number: 3,
    group: 'incentivi',
    normativeSource: 'Art. 113, D.Lgs. 50/2016 (dal 19 aprile 2016 al 31 dicembre 2017)',
    label: 'Incentivi per funzioni tecniche dal 19 aprile 2016 al 31 dicembre 2017 (gestioni pregresse)',
    limitRegime: 'SUBJECT',
    defaultTreatment: 'SUBJECT',
    limitReference:
      'Disciplina antecedente alla modifica introdotta dalla L. 205/2017. Corte dei conti, Sezione Autonomie, n. 7/2017/QMIG e n. 24/2017/QMIG.',
  },
  {
    code: 'art18_l109_1994',
    number: 4,
    group: 'incentivi',
    normativeSource: 'Art. 18, L. 109/1994',
    label: 'Incentivi per progettazione interna (solo eventuali gestioni pregresse legittimamente maturate)',
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference:
      'Prestazioni professionali specialistiche. Solo per eventuali gestioni pregresse legittimamente maturate.',
  },
  {
    code: 'art92_dlgs163_2006',
    number: 5,
    group: 'incentivi',
    normativeSource: 'Art. 92, commi 5 e 6, D.Lgs. 163/2006',
    label: 'Incentivi per progettazione e pianificazione (gestioni pregresse)',
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference:
      'Corte dei conti, Sezioni riunite, n. 51/2011/CONTR, nei limiti delle attività effettivamente incentivabili.',
  },
  {
    code: 'art93_dlgs163_2006',
    number: 6,
    group: 'incentivi',
    normativeSource: 'Art. 93, commi 7-bis e seguenti, D.Lgs. 163/2006',
    label: 'Fondo progettazione e innovazione (gestioni pregresse)',
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference: 'Incentivi per prestazioni tecniche specialistiche, limitatamente alle gestioni pregresse.',
  },
  {
    code: 'art9_dl90_2014_recupero',
    number: 7,
    group: 'incentivi',
    normativeSource: 'Art. 9, comma 3, D.L. 90/2014, convertito dalla L. 114/2014',
    label: "Compensi professionali dell'avvocatura interna per sentenze favorevoli con condanna della controparte alle spese",
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference:
      'Prestazioni professionali specialistiche e finanziamento derivante dal recupero delle spese di giudizio (Sezioni riunite n. 51/2011/CONTR; parere RGS n. 257831 del 18.12.2018).',
  },
  {
    code: 'art9c6_dl90_2014_compensazione',
    number: 8,
    group: 'incentivi',
    normativeSource: 'Art. 9, comma 6, D.L. 90/2014, convertito dalla L. 114/2014',
    label: "Compensi professionali dell'avvocatura interna in caso di compensazione delle spese, alle condizioni di legge",
    limitRegime: 'VERIFY',
    defaultTreatment: 'SUBJECT',
    limitReference:
      "Da verificare (prudenzialmente inclusa): la RGS riconosce espressamente la deroga per i compensi derivanti dalla condanna della controparte (parere RGS n. 257831 del 18.12.2018); per quelli finanziati dal bilancio dell'ente occorre una valutazione specifica (verificare istruzioni aggiornate RGS / Conto annuale).",
  },
  {
    code: 'art1c1091_l145_2018',
    number: 9,
    group: 'incentivi',
    normativeSource: 'Art. 1, comma 1091, L. 145/2018',
    label: "Incentivi per il recupero dell'evasione IMU e TARI",
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference: "Deroga espressa al limite dell'art. 23, comma 2, D.Lgs. 75/2017 (valida per IMU e TARI).",
  },
  {
    code: 'art3c57_l662_1996_ici',
    number: 10,
    group: 'incentivi',
    normativeSource: 'Art. 3, comma 57, L. 662/1996 e art. 59, comma 1, lett. p), D.Lgs. 446/1997',
    label: 'Incentivi recupero ICI (solo gestioni pregresse)',
    limitRegime: 'SUBJECT',
    defaultTreatment: 'SUBJECT',
    limitReference: 'Corte dei conti, Sezioni riunite, n. 51/2011/CONTR. Solo gestioni pregresse.',
  },
  {
    code: 'art12_dl437_1996_tributario',
    number: 11,
    group: 'incentivi',
    normativeSource: 'Art. 12, comma 1, lett. b), D.L. 437/1996, convertito dalla L. 556/1996; art. 15, comma 2-sexies, D.Lgs. 546/1992',
    label: 'Compensi per il personale impegnato nel contenzioso tributario, finanziati attraverso le spese di giudizio recuperate',
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference:
      'Corte dei conti, Sezione Autonomie, n. 18/2024/QMIG: esclusi anche per i funzionari non avvocati, quando i compensi derivano dalla condanna della controparte alle spese.',
  },
  {
    code: 'art32c40_dl269_2003',
    number: 12,
    group: 'incentivi',
    normativeSource: 'Art. 32, comma 40, D.L. 269/2003, convertito dalla L. 326/2003',
    label: "Incentivi per l'istruttoria delle pratiche di condono edilizio",
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference:
      'Risorse vincolate derivanti dalle maggiorazioni previste dalla legge e destinate agli specifici progetti di istruttoria (Corte dei conti, Sez. Lombardia, n. 54/2021/PAR).',
  },
  {
    code: 'art2c46_l662_1996',
    number: 13,
    group: 'incentivi',
    normativeSource: 'Art. 2, commi 48 e 49, L. 662/1996 (riferimento rettificato rispetto al precedente comma 46)',
    label: 'Compensi incentivanti connessi alla definizione delle pratiche di sanatoria edilizia',
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference:
      "Nei limiti delle specifiche entrate vincolate e delle attività incentivabili previste dalla disciplina del condono (riferimento originario rettificato all'art. 2, commi 48 e 49, L. 662/1996).",
  },
  {
    code: 'art43_l449_1997_sponsorizzazioni',
    number: 14,
    group: 'art43',
    normativeSource: 'Art. 43, L. 449/1997',
    label: 'Risorse derivanti da contratti di sponsorizzazione',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    requiresHeterofinancingChecklist: true,
    limitReference:
      "Generalmente soggette al limite, salvo entrate aggiuntive da specifici contratti nel rispetto delle condizioni dell'eterofinanziamento (Corte dei conti, Sez. Liguria, n. 105/2018/PAR e n. 71/2026/PAR).",
  },
  {
    code: 'art43_l449_1997_collaborazione',
    number: 15,
    group: 'art43',
    normativeSource: 'Art. 43, L. 449/1997',
    label: 'Risorse derivanti da accordi di collaborazione',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    requiresHeterofinancingChecklist: true,
    limitReference:
      'Escluse solo con effettivo finanziamento esterno e specifica destinazione delle risorse (Corte dei conti, Sez. Liguria, n. 105/2018/PAR e n. 71/2026/PAR).',
  },
  {
    code: 'art43_l449_1997_convenzioni_pubbliche',
    number: 16,
    group: 'art43',
    normativeSource: 'Art. 43, comma 3, L. 449/1997',
    label: 'Risorse derivanti da convenzioni onerose per consulenze e servizi aggiuntivi resi a soggetti pubblici',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    requiresHeterofinancingChecklist: true,
    limitReference:
      "Escluse solo con integrale copertura esterna, attività aggiuntive e assenza di maggiori oneri per l'ente (Corte dei conti, Sez. Liguria, n. 105/2018/PAR e n. 71/2026/PAR).",
  },
  {
    code: 'art43_l449_1997_convenzioni_private',
    number: 17,
    group: 'art43',
    normativeSource: 'Art. 43, comma 3, L. 449/1997',
    label: 'Risorse derivanti da convenzioni onerose per consulenze e servizi aggiuntivi resi a soggetti privati',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    requiresHeterofinancingChecklist: true,
    limitReference:
      'Escluse solo con effettive entrate aggiuntive, copertura dei costi e specifica destinazione delle risorse (Corte dei conti, Sez. Liguria, n. 105/2018/PAR e n. 71/2026/PAR).',
  },
  {
    code: 'art43_l449_1997_contributi_utenza',
    number: 18,
    group: 'art43',
    normativeSource: 'Art. 43, comma 4, L. 449/1997',
    label: "Contributi dell'utenza per servizi pubblici non essenziali",
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    requiresHeterofinancingChecklist: true,
    limitReference:
      "Esclusione solo se ricorrono tutti i presupposti dell'eterofinanziamento; non basta che il servizio sia a pagamento (Corte dei conti, Sez. Liguria, n. 105/2018/PAR e n. 71/2026/PAR).",
  },
  {
    code: 'art43_l449_1997_terzi_paganti',
    number: 19,
    group: 'art43',
    normativeSource: 'Art. 43, L. 449/1997',
    label: 'Corrispettivi per prestazioni conto terzi e prestazioni aggiuntive verso terzi paganti, non connesse alla garanzia di diritti fondamentali',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    requiresHeterofinancingChecklist: true,
    limitReference:
      'Escluse solo per attività aggiuntive rispetto a quelle ordinariamente rese e integralmente finanziate attraverso specifiche entrate esterne (Corte dei conti, Sez. Liguria, n. 105/2018/PAR e n. 71/2026/PAR).',
  },
  {
    code: 'art119_tuel_art43',
    number: 20,
    group: 'art43',
    normativeSource: "Art. 119, D.Lgs. 267/2000, in combinato disposto con l'art. 43, L. 449/1997",
    label: 'Contratti di sponsorizzazione, accordi e convenzioni degli enti locali',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    requiresHeterofinancingChecklist: true,
    limitReference:
      "Medesime condizioni dell'eterofinanziamento ex art. 43, L. 449/1997. Non costituisce una fonte aggiuntiva autonoma (Corte dei conti, Sez. Liguria, n. 105/2018/PAR e n. 71/2026/PAR).",
  },
  {
    code: 'art16_dl98_2011_razionalizzazione',
    number: 21,
    group: 'economie',
    normativeSource: 'Art. 16, commi 4, 5 e 6, D.L. 98/2011, convertito dalla L. 111/2011',
    label: 'Economie derivanti da piani triennali di razionalizzazione e riqualificazione della spesa',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    limitReference:
      'Escluse quando le economie certificate derivano da specifici progetti di incremento della produttività, con coinvolgimento del personale in attività ulteriori rispetto agli ordinari carichi di lavoro (Corte dei conti, Sez. Autonomie, n. 2/2013/QMIG e n. 34/2016/QMIG).',
  },
  {
    code: 'art53c7_dlgs165_2001',
    number: 22,
    group: 'economie',
    normativeSource: 'Art. 53, comma 7, D.Lgs. 165/2001',
    label: 'Riversamento dei compensi relativi a incarichi retribuiti non autorizzati svolti dai dipendenti pubblici',
    limitRegime: 'VERIFY',
    defaultTreatment: 'SUBJECT',
    limitReference:
      "Da verificare (prudenzialmente inclusa): la legge dispone l'incremento del Fondo, ma non stabilisce un'espressa deroga al limite (Corte dei conti, Sez. Emilia-Romagna, n. 136/2017).",
  },
  {
    code: 'art53c8_dlgs165_2001',
    number: 23,
    group: 'economie',
    normativeSource: 'Art. 53, comma 8, D.Lgs. 165/2001',
    label: 'Riversamento delle somme relative a incarichi conferiti da pubbliche amministrazioni senza la prescritta autorizzazione',
    limitRegime: 'VERIFY',
    defaultTreatment: 'SUBJECT',
    limitReference:
      'Da verificare (prudenzialmente inclusa): medesima situazione del comma 7; assenza di deroga espressa al limite.',
  },
  {
    code: 'art1c59_l662_1996_mobilita',
    number: 24,
    group: 'economie',
    normativeSource: "Art. 1, comma 59, L. 662/1996, come modificato dall'art. 73 del D.L. 112/2008",
    label: 'Economie derivanti dalla trasformazione dei rapporti di lavoro da tempo pieno a tempo parziale, destinate a incentivare la mobilità interna, alle specifiche condizioni legislative',
    limitRegime: 'SUBJECT',
    defaultTreatment: 'SUBJECT',
    limitReference:
      "Non è prevista un'espressa deroga al limite. L'utilizzo è subordinato all'attivazione dei piani di mobilità e riallocazione del personale previsti dalla legge.",
  },
  {
    code: 'dlgs322_1989_istat',
    number: 25,
    group: 'esterni',
    normativeSource: 'D.Lgs. 322/1989 e art. 1, commi 227-237, L. 205/2017',
    label: "Compensi per censimenti permanenti e rilevazioni statistiche finanziate dall'ISTAT",
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference:
      "Compensi specificamente finanziati dall'ISTAT per lo svolgimento delle attività censuarie (Circolare RGS n. 16/2012).",
  },
  {
    code: 'dlgs322_1989_istat_altre',
    number: 26,
    group: 'esterni',
    normativeSource: 'D.Lgs. 322/1989',
    label: "Altre rilevazioni statistiche finanziate dall'ISTAT",
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference:
      'Limitatamente ai compensi finanziati attraverso gli specifici trasferimenti ISTAT (Circolare RGS n. 16/2012).',
  },
  {
    code: 'reg_ue_1303_2013',
    number: 27,
    group: 'esterni',
    normativeSource: 'Artt. 5 e 59, Regolamento UE 1303/2013',
    label: 'Fondi strutturali europei 2014-2020',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    requiresHeterofinancingChecklist: true,
    limitReference:
      'Escluse le risorse per specifici progetti e attività aggiuntive, nel rispetto delle condizioni individuate dalla Corte dei conti, Sez. Autonomie, n. 20/2017/QMIG.',
  },
  {
    code: 'reg_ue_2021_1060',
    number: 28,
    group: 'esterni',
    normativeSource: 'Artt. 36 e 37, Regolamento UE 2021/1060',
    label: 'Fondi europei 2021-2027 e assistenza tecnica',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    requiresHeterofinancingChecklist: true,
    limitReference:
      "Esclusione subordinata all'ammissibilità dei compensi e alla loro effettiva copertura attraverso risorse esterne vincolate (Sez. Autonomie n. 20/2017/QMIG; Sez. Lombardia n. 111/2022/PAR).",
  },
  {
    code: 'reg_ue_2021_241_pnrr',
    number: 29,
    group: 'esterni',
    normativeSource: 'Regolamento UE 2021/241 e disposizioni attuative del PNRR',
    label: 'Compensi per attività progettuali finanziate dal PNRR',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    requiresHeterofinancingChecklist: true,
    limitReference:
      'Esclusi se integralmente eterofinanziati e legittimamente destinati al trattamento accessorio (Corte dei conti, Sez. Lombardia, n. 116/2022/PAR).',
  },
  {
    code: 'art1c13_l249_1997_agcom',
    number: 30,
    group: 'esterni',
    normativeSource: 'Art. 1, comma 13, L. 249/1997 e disciplina delle funzioni delegate AGCOM',
    label: 'Compensi per attività dei Co.Re.Com.',
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference:
      'Limitatamente ai compensi coperti dagli specifici contributi AGCOM (Corte dei conti, Sez. Autonomie, n. 23/2017/QMIG).',
  },
  {
    code: 'leggi_statali_enti_pubblici',
    number: 31,
    group: 'esterni',
    normativeSource: 'Specifiche disposizioni legislative statali',
    label: 'Finanziamenti vincolati provenienti da altri enti pubblici',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    requiresHeterofinancingChecklist: true,
    limitReference:
      "Esclusi in presenza delle condizioni dell'eterofinanziamento (Sez. Autonomie n. 23/2017/QMIG; Sez. Lombardia n. 111/2022/PAR) o di una specifica deroga legislativa.",
  },
  {
    code: 'leggi_regionali_vincolate',
    number: 32,
    group: 'esterni',
    normativeSource: 'Specifiche disposizioni legislative regionali',
    label: 'Finanziamenti vincolati al trattamento accessorio',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    requiresHeterofinancingChecklist: true,
    limitReference:
      'Da valutare in relazione alla singola disposizione e alla compatibilità con i vincoli statali di finanza pubblica.',
  },
  {
    code: 'art208_cds_polizia_locale',
    number: 33,
    group: 'cds_tributi',
    normativeSource: 'Art. 208, commi 4 e 5-bis, D.Lgs. 285/1992',
    label: 'Proventi del Codice della strada — Incentivi monetari per il potenziamento dei servizi della Polizia Locale',
    limitRegime: 'SUBJECT',
    defaultTreatment: 'SUBJECT',
    limitReference:
      'La legge di bilancio 2025 non ha introdotto una deroga generalizzata: gli incentivi monetari per la Polizia Locale restano soggetti al limite (Corte dei conti, Sez. Lombardia, n. 373/2025/PAR).',
  },
  {
    code: 'art208_cds_welfare_l207_2024',
    number: 34,
    group: 'cds_tributi',
    normativeSource: 'Art. 208, D.Lgs. 285/1992 e art. 1, comma 124, L. 207/2024',
    label: 'Proventi del Codice della strada destinati al welfare integrativo',
    limitRegime: 'EXCLUDED',
    defaultTreatment: 'EXCLUDED',
    limitReference:
      "Deroga legislativa espressa relativa al welfare integrativo (art. 1, c. 124, L. 207/2024), distinta dall'erogazione di incentivi monetari (Corte dei conti, Sez. Lombardia, n. 373/2025/PAR).",
  },
  {
    code: 'art142_cds_velocita',
    number: 35,
    group: 'cds_tributi',
    normativeSource: 'Art. 142, commi 12-bis e 12-ter, D.Lgs. 285/1992',
    label: 'Proventi delle violazioni dei limiti di velocità (eventuali incentivi monetari)',
    limitRegime: 'SUBJECT',
    defaultTreatment: 'SUBJECT',
    limitReference:
      'Inclusa nel limite per gli eventuali incentivi monetari legittimamente finanziabili attraverso tali risorse.',
  },
  {
    code: 'art1_dl203_2005_tributi_erariali',
    number: 36,
    group: 'cds_tributi',
    normativeSource: 'Art. 1, D.L. 203/2005',
    label: "Partecipazione dei Comuni all'accertamento dei tributi erariali",
    limitRegime: 'SUBJECT',
    defaultTreatment: 'SUBJECT',
    limitReference:
      'Inclusa ove legittimamente destinata al trattamento accessorio mediante autonomo titolo contrattuale. La norma non attribuisce direttamente un incentivo al personale.',
  },
  {
    code: 'disposizioni_straordinarie_emergenziali',
    number: 37,
    group: 'straordinarie',
    normativeSource: 'Ulteriori disposizioni legislative straordinarie o emergenziali',
    label: 'Ulteriori disposizioni legislative straordinarie o emergenziali',
    limitRegime: 'CONDITIONAL',
    defaultTreatment: undefined,
    limitReference:
      'Secondo la specifica disciplina legislativa e i relativi presupposti. Le deroghe temporanee scadute (art. 8, cc. 3-4, D.L. 13/2023 fino al 2026; art. 1, c. 870, L. 178/2020 solo Fondo 2021) non possono essere utilizzate automaticamente per nuovi stanziamenti nel 2027.',
  },
] as const satisfies readonly StatutoryLawEntry[];

export type StatutoryLawCode = typeof statutoryLawCatalog[number]['code'];
export type StatutoryLawSelection = StatutoryLawCode | 'other';
export const STATUTORY_LAW_OTHER_LABEL = 'Altra disposizione di legge';
export const statutoryLawSelectionValues = [
  'other',
  ...statutoryLawCatalog.map(item => item.code),
] as [StatutoryLawSelection, ...StatutoryLawSelection[]];
export const statutoryLawByCode = new Map<string, StatutoryLawEntry>(
  statutoryLawCatalog.map(item => [item.code, item]),
);
export function findStatutoryLaw(code?: string): StatutoryLawEntry | undefined {
  return code ? statutoryLawByCode.get(code) : undefined;
}

export interface VariableEvidence2027 {
  kind?: VariableKind;
  statutoryCode?: StatutoryLawSelection;
  title?: string;
  act?: string;
  destination?: string;
  destinationRestricted?: boolean;
  duration?: string;
  managementPayroll?: number;
  managementSaving?: number;
  consolidated?: number;
  treatment?: 'SUBJECT' | 'EXCLUDED';
  reason?: string;
  confirmed?: boolean;
  reconfirmationAmount?: number;
  amountStatus?: 'estimated' | 'allocated';
}

export function resolveFixedLimitTreatment(
  row?: Pick<VariableEvidence2027, 'kind' | 'statutoryCode'>,
): 'SUBJECT' | 'EXCLUDED' | undefined {
  if (!row?.kind) return undefined;
  if (row.kind === 'a' || row.kind === 'messi' || row.kind === 'gioco' || row.kind === 'regione') {
    return 'SUBJECT';
  }
  if (row.kind === 'e') {
    const entry = findStatutoryLaw(row.statutoryCode);
    if (entry?.limitRegime === 'EXCLUDED') return 'EXCLUDED';
    if (entry?.limitRegime === 'SUBJECT') return 'SUBJECT';
    return undefined;
  }
  return undefined;
}

export interface VariableResource2027 extends VariableEvidence2027 {
  id: string;
  amount?: number;
}
export interface SplitEvidence2027 {
  salary?: number;
  staffBase?: number;
  eqBase?: number;
  amount?: number;
  source?: string;
  act?: string;
  confirmed?: boolean;
  derogationArt23c8?: boolean;
  derogationEqAmount?: number;
  derogationAboveMinimaVerified?: boolean;
  derogationArt23c9?: boolean;
  derogationNeverFundedEq?: boolean;
  derogationFirstArt23c1?: boolean;
  derogationReason?: string;
}
export type ReductionCode =
  | 'D.01'
  | 'D.02'
  | 'D.03'
  | 'D.04'
  | 'D.05'
  | 'D.06'
  | 'D.07'
  | 'D.08'
  | 'D.09'
  | 'D.10'
  | 'D.11'
  | 'D.12'
  | 'D.13'
  | 'D.14'
  | 'D.15';

export type ReductionNature = 'annual' | 'permanent' | 'temporary' | 'transfer' | 'historical';

export interface ReductionCatalogEntry {
  code: ReductionCode;
  label: string;
  normativeSource: string;
  rgsCode: string;
  nature: ReductionNature;
  natureLabel: string;
  allowedComponents: readonly ('STABLE' | 'VARIABLE')[];
  limitEffect: string;
  forceArt23Treatment?: 'SUBJECT' | 'EXCLUDED';
  isCapAdjustment?: boolean;
  isHistoricalOrManagedElsewhere?: boolean;
  showEndYear?: boolean;
  showAbsorbedByDefault?: boolean;
  operationalNote?: string;
}

export const reductionCatalog: readonly ReductionCatalogEntry[] = [
  {
    code: 'D.03',
    label: 'Decurtazione per rispetto del limite del trattamento accessorio',
    normativeSource: 'Art. 23, comma 2, D.Lgs. 75/2017',
    rgsCode: 'F00P',
    nature: 'annual',
    natureLabel: 'Annuale',
    allowedComponents: ['STABLE', 'VARIABLE'],
    limitEffect:
      'Riduce direttamente l’aggregato delle risorse soggette al tetto art. 23, c. 2 (RGS F00P), senza imputazione a una singola voce stabile o variabile; da determinare annualmente, senza consolidamento automatico.',
    forceArt23Treatment: 'SUBJECT',
    isCapAdjustment: true,
  },
  {
    code: 'D.04',
    label: 'Decurtazione per personale trasferito ad altri enti per disposizioni legislative',
    normativeSource: 'Art. 67, comma 2, lett. e), CCNL 21.05.2018; specifiche disposizioni legislative',
    rgsCode: 'F01Q',
    nature: 'permanent',
    natureLabel: 'Stabile',
    allowedComponents: ['STABLE', 'VARIABLE'],
    limitEffect: 'Segue la natura delle risorse trasferite e la disciplina applicabile al limite.',
  },
  {
    code: 'D.05',
    label: 'Decurtazione per personale trasferito in processi associativi, deleghe o trasferimenti di funzioni',
    normativeSource: 'Art. 67, comma 2, lett. e), e comma 3, lett. k), CCNL 21.05.2018',
    rgsCode: 'F01R',
    nature: 'permanent',
    natureLabel: 'Stabile / variabile',
    allowedComponents: ['STABLE', 'VARIABLE'],
    limitEffect: 'Segue la natura delle risorse trasferite e la disciplina applicabile al limite.',
  },
  {
    code: 'D.06',
    label: "Decurtazione conseguente all'esternalizzazione di servizi",
    normativeSource: 'Art. 6-bis, comma 2, D.Lgs. 165/2001',
    rgsCode: 'F01P',
    nature: 'temporary',
    natureLabel: 'Temporanea',
    allowedComponents: ['STABLE', 'VARIABLE'],
    limitEffect: 'Riduzione temporanea per espressa previsione di legge, con conservazione della classificazione originaria delle risorse.',
    showEndYear: true,
  },
  {
    code: 'D.08',
    label: 'Decurtazione per incremento delle risorse destinate alle EQ',
    normativeSource: 'Art. 7, comma 4, lett. u), CCNL 28.10.2026',
    rgsCode: 'F26J',
    nature: 'transfer',
    natureLabel: 'Trasferimento',
    allowedComponents: ['STABLE', 'VARIABLE'],
    limitEffect: 'Trasferimento di risorse tra aggregati senza variazione del tetto complessivo. Richiede previa contrattazione integrativa.',
    operationalNote: 'Gestita automaticamente dalla scheda Fondo Elevate Qualificazioni (voce «Incremento risorse EQ con contestuale riduzione del FRD»): non inserirla qui se già valorizzata in EQ per evitare doppie sottrazioni.',
    isHistoricalOrManagedElsewhere: true,
    showAbsorbedByDefault: true,
  },
  {
    code: 'D.09',
    label: 'Decurtazione per recupero di somme illegittimamente stanziate',
    normativeSource: 'Art. 40, comma 3-quinquies, D.Lgs. 165/2001',
    rgsCode: 'F01S',
    nature: 'temporary',
    natureLabel: 'Temporanea · piano di recupero',
    allowedComponents: ['STABLE', 'VARIABLE'],
    limitEffect: 'Secondo la natura delle risorse interessate e il piano di recupero. La quota 2027 non va consolidata come riduzione permanente.',
    showEndYear: true,
  },
  {
    code: 'D.10',
    label: 'Decurtazione per specifici piani di recupero degli enti territoriali',
    normativeSource: 'Art. 4, D.L. 16/2014',
    rgsCode: 'F01T',
    nature: 'temporary',
    natureLabel: 'Temporanea · piano di recupero',
    allowedComponents: ['STABLE', 'VARIABLE'],
    limitEffect: 'Secondo la natura delle risorse interessate e il piano di recupero. La quota 2027 non va consolidata come riduzione permanente.',
    showEndYear: true,
  },
  {
    code: 'D.11',
    label: 'Decurtazione per cessione alle Unioni di comuni delle risorse ex D.L. 25/2025 (48%)',
    normativeSource: 'Art. 14, comma 1-bis, D.L. 25/2025 e disciplina attuativa',
    rgsCode: 'F33Y',
    nature: 'permanent',
    natureLabel: 'Stabile · permanente',
    allowedComponents: ['STABLE'],
    limitEffect: "Riduzione permanente della parte stabile su risorse escluse dal limite, certificata dall'organo di revisione.",
    forceArt23Treatment: 'EXCLUDED',
  },
  {
    code: 'D.12',
    label: "Decurtazione quota dell'incremento D.L. 25/2025 destinata alle EQ (se contabilizzata nel Fondo)",
    normativeSource: 'Art. 14, comma 1-bis, D.L. 25/2025',
    rgsCode: 'F33Z',
    nature: 'transfer',
    natureLabel: 'Stabile · trasferimento',
    allowedComponents: ['STABLE'],
    limitEffect: 'Trasferimento verso EQ di risorse escluse dal limite (solo se inizialmente contabilizzate nel Fondo).',
    forceArt23Treatment: 'EXCLUDED',
  },
  {
    code: 'D.14',
    label: 'Decurtazione per incremento delle risorse destinate al lavoro straordinario',
    normativeSource: 'Art. 24, comma 1, lett. b), CCNL 28.10.2026',
    rgsCode: 'Da ricondurre',
    nature: 'transfer',
    natureLabel: 'Trasferimento',
    allowedComponents: ['STABLE', 'VARIABLE'],
    limitEffect: 'Trasferimento tra aggregati nel rispetto del tetto (enti senza dirigenza, previa contrattazione integrativa).',
    operationalNote: 'Verifica di non duplicare una riduzione già registrata nella scheda Straordinario 2027.',
  },
  {
    code: 'D.15',
    label: 'Altre decurtazioni per rettifiche, recuperi in autotutela o specifici obblighi normativi',
    normativeSource: 'Specifico titolo giuridico da indicare',
    rgsCode: 'F01P',
    nature: 'annual',
    natureLabel: 'Stabile / variabile',
    allowedComponents: ['STABLE', 'VARIABLE'],
    limitEffect: 'Da classificare in relazione alla fonte originaria; indicare il titolo giuridico.',
  },
  {
    code: 'D.01',
    label: 'Decurtazione permanente decorrente dal 2015 (storica)',
    normativeSource: 'Art. 9, comma 2-bis, D.L. 78/2010; art. 1, comma 456, L. 147/2013',
    rgsCode: 'F27I',
    nature: 'historical',
    natureLabel: 'Stabile · storica',
    allowedComponents: ['STABLE'],
    limitEffect: 'Già incorporata nella base storica; sottrarre solo se la base è esposta al lordo, altrimenti indicare la quota già assorbita per evitare doppie sottrazioni.',
    isHistoricalOrManagedElsewhere: true,
    showAbsorbedByDefault: true,
  },
  {
    code: 'D.02',
    label: "Decurtazione effettuata nell'anno 2016 (storica)",
    normativeSource: 'Art. 1, comma 236, L. 208/2015',
    rgsCode: 'Da ricondurre',
    nature: 'historical',
    natureLabel: 'Storica · limite 2016',
    allowedComponents: ['STABLE'],
    limitEffect: 'Effetti già incorporati nel limite 2016 e nel consolidato; non sottrarre nuovamente se la base 2026 è già al netto.',
    isHistoricalOrManagedElsewhere: true,
    showAbsorbedByDefault: true,
  },
  {
    code: 'D.07',
    label: 'Decurtazione storica per separazione delle risorse destinate alle posizioni organizzative',
    normativeSource: 'Art. 67, comma 1, CCNL 21.05.2018',
    rgsCode: 'Consolidato',
    nature: 'historical',
    natureLabel: 'Stabile · storica',
    allowedComponents: ['STABLE'],
    limitEffect: 'Funzione di ricostruzione storica; non sottrarre nuovamente se già recepita nel consolidato 2026.',
    isHistoricalOrManagedElsewhere: true,
    showAbsorbedByDefault: true,
  },
  {
    code: 'D.13',
    label: "Decurtazione per parziale conglobamento dell'indennità di comparto",
    normativeSource: 'Art. 60, commi 2 e 5, CCNL 23.02.2026',
    rgsCode: 'Da aggiornare',
    nature: 'historical',
    natureLabel: 'Stabile · definitiva',
    allowedComponents: ['STABLE'],
    limitEffect: 'Riduzione del Fondo senza liberazione di spazi sul limite Art. 23 (ARAN 27.03.2026). Già gestita nella scheda «Conglobamento indennità di comparto»: evitare doppie contabilizzazioni.',
    forceArt23Treatment: 'EXCLUDED',
    isHistoricalOrManagedElsewhere: true,
    showAbsorbedByDefault: true,
  },
];

export const reductionCodeValues = [
  'D.01',
  'D.02',
  'D.03',
  'D.04',
  'D.05',
  'D.06',
  'D.07',
  'D.08',
  'D.09',
  'D.10',
  'D.11',
  'D.12',
  'D.13',
  'D.14',
  'D.15',
] as [ReductionCode, ...ReductionCode[]];

export const reductionByCode = new Map<string, ReductionCatalogEntry>(
  reductionCatalog.map(item => [item.code, item]),
);

export function findReductionType(code?: string): ReductionCatalogEntry | undefined {
  return code ? reductionByCode.get(code) : undefined;
}

export const nonReductionItems: readonly { item: string; treatment: string }[] = [
  { item: 'Progressioni economiche pregresse e differenziali stipendiali', treatment: 'Utilizzo di risorse stabili' },
  { item: 'Indennità di comparto residua e incrementi ex art. 36-bis CCNL 28.10.2026', treatment: 'Utilizzo di risorse stabili / del Fondo' },
  { item: 'Indennità del personale educativo', treatment: 'Utilizzo di risorse stabili' },
  { item: 'Compensi derivanti da specifiche disposizioni legislative', treatment: 'Utilizzo di risorse vincolate' },
  { item: 'Cessazioni dal servizio e trasformazioni del rapporto a part-time', treatment: 'Non determinano automaticamente una decurtazione' },
  { item: 'Risorse variabili facoltative non stanziate', treatment: 'Mancata alimentazione del Fondo' },
  { item: 'Risorse escluse dal limite 2016', treatment: 'Da sottrarre solo nella verifica del tetto, non dalla consistenza del Fondo' },
];

export interface FundReduction2027 {
  id: string;
  code?: ReductionCode;
  target?: string;
  amount?: number;
  absorbed?: number;
  endYear?: number;
  title?: string;
  act?: string;
  reason?: string;
  confirmed?: boolean;
}
export interface Constitution2027 {
  resources?: VariableResource2027[];
  existing?: Record<string, VariableEvidence2027>;
  split2018?: SplitEvidence2027;
  split2021?: SplitEvidence2027;
  reductions?: FundReduction2027[];
  perimeterAct?: string;
  constitutiveAct?: string;
  adoption?: 'draft' | 'adopted';
  enactedTotal?: number;
  revisionHistory?: { act: string; total: number; reason: string; openedAt: string; numeroDetermina?: string; dataDetermina?: string }[];
}
