/**
 * Alias normativi e contabili ricorrenti nelle determine di costituzione
 * del Fondo risorse decentrate (RGS Circolare n. 25/2012, CCNL 2018/2022/2026,
 * D.Lgs. 75/2017 art. 23 c. 2, D.L. 34/2019 art. 33, D.L. 25/2025).
 * Usati per guidare il mapping semantico tra linguaggio eterogeneo dei PDF
 * e chiavi tecniche del modello Excel 2027.
 */
export const FONDO_2027_SEMANTIC_HINTS: Record<string, string> = {
  'annualData.denominazioneEnte': 'Nome del Comune, Provincia, Unione o Ente risultante dall’intestazione della determina.',
  'annualData.isEnteConDirigenza': 'Indica Sì se nella determina o nei prospetti compare un Fondo per la dirigenza; No per gli enti privi di dirigenza.',
  'annualData.numeroAbitanti': 'Popolazione residente dell’ente se citata nell’atto.',

  // Parte stabile 2026 e scorporo art. 60
  'annualData.aperturaFondo2027.source': 'Scegli "fromExternalActs" (atti esterni 2026) se i dati 2026 provengono dalla determina/prospetto PDF allegato.',
  'annualData.aperturaFondo2027.stableAmount': 'Unico importo consolidato / parte stabile netta certificata del Fondo 2026 (ex art. 79 c. 1 lett. a CCNL 16.11.2022, art. 67 c. 1 CCNL 21.05.2018, art. 37 c. 1 CCNL 23.02.2026). Non confondere con il totale complessivo comprensivo di parte variabile.',
  'annualData.aperturaFondo2027.compartment60.actAmount': 'Decurtazione/scorporo della parte stabile per il conglobamento parziale dell’indennità di comparto dal 01.01.2026 (art. 60 / art. 32 CCNL 23.02.2026). Indicare solo se riportato esplicitamente come quota stornata.',
  'annualData.aperturaFondo2027.compartment60.included': 'Quota di scorporo indennità di comparto già ricompresa / recepita nella parte stabile netta 2026 (inserire 0 solo se già interamente assorbita senza ulteriore decurtazione).',
  'annualData.aperturaFondo2027.outcome': 'Esito del parere dell’Organo di revisione economico-finanziaria sui dati 2026 (favorevole / favorevole con condizioni / contrario).',
  'annualData.aperturaFondo2027.conditions': 'Eventuali condizioni o prescrizioni formulate dal Revisore dei conti sulla costituzione 2026.',

  // Limite storico 2016 e adeguamento art. 33 D.L. 34/2019
  'historicalData.manualPersonalFundLimit2016': 'Tetto/limite complessivo del trattamento accessorio anno 2016 ex art. 23, comma 2, D.Lgs. 75/2017 (somma delle componenti rilevanti 2016 dell’ente).',
  'historicalData.fondoSalarioAccessorioPersonaleNonDirEQ2016': 'Quota 2016 riferita al solo Fondo risorse decentrate del personale non dirigente (comparto).',
  'historicalData.fondoElevateQualificazioni2016': 'Quota 2016 destinata a retribuzione di posizione e risultato delle Posizioni Organizzative (PO / EQ).',
  'historicalData.fondoDirigenza2016': 'Quota 2016 del Fondo per la retribuzione di posizione e risultato della dirigenza.',
  'historicalData.risorseSegretarioComunale2016': 'Quota 2016 del trattamento economico accessorio del Segretario comunale a carico dell’ente.',
  'historicalData.fondoStraordinario2016': 'Quota 2016 destinata al fondo per lavoro straordinario ordinario (art. 14 CCNL 1.4.1999).',
  'historicalData.fondoPersonaleNonDirEQ2018_Art23': 'Base risorse 2018 del Fondo personale non dirigente ai fini del calcolo pro-capite art. 33, c. 2, D.L. 34/2019.',
  'historicalData.fondoEQ2018_Art23': 'Base risorse 2018 PO/EQ ai fini del calcolo art. 33, c. 2, D.L. 34/2019.',
  'annualData.manualDipendentiEquivalenti2018': 'Personale in servizio al 31.12.2018 (unità equivalenti / FTE) per il calcolo dell’adeguamento art. 33 D.L. 34/2019.',
  'annualData.manualDipendentiEquivalentiAnnoRif': 'Personale in servizio / previsto nell’esercizio 2027 (unità equivalenti / FTE) per il calcolo art. 33 D.L. 34/2019.',
  'annualData.monteSalari2021': 'Monte salari anno 2021 utile per calcolare gli incrementi percentuali contrattuali (es. 0,22% art. 37/79, incremento 2026/2027).',

  // Incrementi stabili 2027
  'annualData.risorseStabili2027.baseSubject': 'Quota della parte stabile 2026 soggetta al limite art. 23, c. 2, D.Lgs. 75/2017.',
  'annualData.risorseStabili2027.census': 'Numero di unità di personale in servizio al 31.12.2023 destinatario delle disposizioni contrattuali.',

  // Atto e totale costituzione 2027
  'annualData.costituzione2027.enactedTotal': 'Totale complessivo del Fondo 2027 indicato nell’atto/determina (al netto delle decurtazioni se così esposto nel dispositivo finale).',
  'annualData.costituzione2027.adoption': 'Stato dell’atto: "adopted" se determina/delibera risulta adottata con numero e data definitivi; "draft" se è una proposta o schema.',

  // Quadro dell'ente: Straordinario, EQ, Dirigenza, Segretario
  'annualData.fondoLavoroStraordinario': 'Stanziamento ordinario Fondo lavoro straordinario (art. 14 CCNL 1.4.1999) rilevato nell’atto o nel quadro complessivo del limite.',
  'fondoElevateQualificazioniData.ris_fondoPosizioneRisultatoPO': 'Risorse destinate alla retribuzione di posizione e di risultato degli incarichi di Elevata Qualificazione / ex Posizioni Organizzative.',
  'fondoSegretarioComunaleData.st_art60c1_CCNL2024_retribuzionePosizioneClassi': 'Retribuzione di posizione del Segretario comunale prima dell’eventuale riparto in convenzione.',
  'fondoSegretarioComunaleData.st_art3c6_CCNL2011_retribuzionePosizione': 'Retribuzione di posizione del Segretario (classificazione storica se non riclassificata art. 60 CCNL 2024).',
  'fondoSegretarioComunaleData.fin_percentualeCoperturaPostoSegretario': 'Percentuale della spesa del Segretario a carico di questo ente (es. scrivere 40 per indicare 40% in convenzione di segreteria; 100 se sede singola non convenzionata).',

  // Tabelle dettaglio risorse variabili e decurtazioni
  'annualData.costituzione2027.resources': 'Elenco delle singole voci di risorse variabili 2027 (es. stanziamenti di bilancio, incentivi funzioni tecniche art. 45 D.Lgs. 36/2023 o art. 113 D.Lgs. 50/2016, PNRR, proventi CdS/evasione IMU-TARI, economie anni precedenti). Distinguere con attenzione "subject" (soggetto al limite 2016) vs "excluded" (escluso dal limite per legge).',
  'annualData.costituzione2027.reductions': 'Eventuali decurtazioni o riduzioni espresse sul Fondo (es. riduzione per rispetto limite art. 23 c. 2 D.Lgs. 75/2017, trattenute consolidate, riduzioni su stanziamenti).',
  'annualData.riparto2027.rows': 'Eventuali destinazioni di utilizzo già espresse nella determina o nel prospetto allegato (performance organizzativa/individuale, indennità condizioni lavoro, turno, reperibilità, specifiche responsabilità, incentivi tecnici).',

  // Atti principali (facoltativi)
  'annualData.aperturaFondo2027.determination': 'Riferimento sintetico alla determina di costituzione del Fondo 2026 (es. Determina n. ... del ...).',
  'annualData.aperturaFondo2027.review': 'Estremi del verbale dell’Organo di revisione sulla costituzione 2026.',
  'annualData.documentMetadata.numeroDetermina': 'Numero della determina di costituzione del Fondo 2027.',
  'annualData.documentMetadata.dataDetermina': 'Data della determina di costituzione del Fondo 2027 (formato YYYY-MM-DD).',
  'annualData.documentMetadata.numDeliberaGc': 'Numero della delibera di Giunta Comunale (es. bilancio / PEG / indirizzi parte variabile).',
  'annualData.documentMetadata.dataDeliberaGc': 'Data della delibera di Giunta Comunale (formato YYYY-MM-DD).',
  'annualData.documentMetadata.numVerbaleRevisori': 'Numero del verbale dell’Organo di revisione 2027.',
  'annualData.documentMetadata.dataVerbaleRevisori': 'Data del verbale dell’Organo di revisione 2027 (formato YYYY-MM-DD).',
};
