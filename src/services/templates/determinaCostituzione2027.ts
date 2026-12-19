import Big from 'big.js';
import type { CalculationResult, FundData } from '../../domain';
import { presentArt23Verification } from '../../domain/art23Verification';
import {
  findStatutoryLaw,
  type ReductionCode,
  type VariableResource2027,
} from '../../domain/constitution2027';
import { readHistorical2016 } from '../../domain/historical2016';
import { constitutionReport2027 } from '../../logic/calculation/constitutionReport2027';
import { resolveSplit2027 } from '../../logic/calculation/constitution2027';
import { resolveDl25Instruction2027 } from '../../logic/calculation/dl25Instruction2027';
import { resolveOvertime2027 } from '../../logic/calculation/overtime2027';
import { resolveStable2027 } from '../../logic/calculation/stable2027';
import { resolveUses2027 } from '../../logic/distribution/uses2027';
import { calculateArt23Fte } from '../../logic/shared/art23Fte';
import {
  mapLegacyTipologiaEnteToArt33EntityType,
  resolveArt33AnnualDataPolicy,
} from '../../logic/shared/art33ApplicationPolicy';
import { calculateHistoricalLimit2016Core } from '../../logic/shared/historicalLimit2016Core';
import type { DocumentSection2027 } from '../../presenters/fundDocuments2027';
import FinancialMath from '../../utils/financialMath';

export interface Determina2027Block {
  type: 'heading' | 'subheading' | 'paragraph' | 'bullets' | 'table' | 'divider';
  text?: string;
  leadBold?: string;
  items?: string[];
  headers?: string[];
  rows?: string[][];
}

export interface Determina2027Document {
  entityHeader: string;
  sectorHeader: string;
  titleLine: string;
  objectLine: string;
  authorityLine: string;
  blocks: Determina2027Block[];
  signaturePlaceDate: string;
  signatureRole: string;
  signatureName: string;
  digitalSignatureNote: string;
  allegatiTitle: string;
  allegatiItems: string[];
  draftBanner?: string;
  remainingPlaceholders: string[];
}

export type Determina2027LawSlot =
  | 'funzioni_tecniche'
  | 'evasione_tributaria'
  | 'avvocatura'
  | 'contenzioso_tributario'
  | 'condono_edilizio'
  | 'istat'
  | 'sponsorizzazioni'
  | 'razionalizzazione'
  | 'incarichi_non_autorizzati'
  | 'finanziamenti_ue_stato_regioni'
  | 'codice_strada'
  | 'altre_disposizioni';

const sum = FinancialMath.sumAll;

function formatItDecimal(value: number, fractionDigits: number): string {
  const rounded = new Big(value).round(fractionDigits).toFixed(fractionDigits);
  const [intPart, decPart] = rounded.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decPart !== undefined ? `${formattedInt},${decPart}` : formattedInt;
}

function euroVal(value?: number | null): string {
  if (value == null || !Number.isFinite(value)) return '[IMPORTO]';
  return formatItDecimal(value, 2);
}

function tableEuro(value?: number | null): string {
  return `€ ${euroVal(value)}`;
}

function countVal(value?: number | null): string {
  if (value == null || !Number.isFinite(value)) return '[NUMERO]';
  const rounded = Number(new Big(value).round(2).toString());
  if (Number.isInteger(rounded)) return formatItDecimal(rounded, 0);
  const raw = new Big(rounded).toString().replace('.', ',');
  const [intPart, decPart] = raw.split(',');
  return `${intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${decPart}`;
}

function textOr(value: string | undefined | null, placeholder: string): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : placeholder;
}

function formatActRef(raw?: string): { numero: string; data: string; suffix: string } {
  const trimmed = raw?.trim();
  if (!trimmed) return { numero: '[NUMERO]', data: '[DATA]', suffix: '' };
  const match = trimmed.match(/n\.?\s*([A-Za-z0-9/.-]+)\s*(?:del|in data)\s*([0-9./-]+)/i);
  if (match) {
    return { numero: match[1], data: match[2], suffix: '' };
  }
  return { numero: '[NUMERO]', data: '[DATA]', suffix: ` (${trimmed})` };
}

function mapStatutorySlot(resource: VariableResource2027): Determina2027LawSlot {
  const code = resource.statutoryCode;
  if (!code || code === 'other') return 'altre_disposizioni';
  if (
    code === 'art45_dlgs36_2023' ||
    code === 'art113_dlgs50_2016' ||
    code === 'art113_dlgs50_2016_ante2018' ||
    code === 'art18_l109_1994' ||
    code === 'art92_dlgs163_2006' ||
    code === 'art93_dlgs163_2006'
  ) {
    return 'funzioni_tecniche';
  }
  if (code === 'art1c1091_l145_2018' || code === 'art3c57_l662_1996_ici') {
    return 'evasione_tributaria';
  }
  if (code === 'art9_dl90_2014_recupero' || code === 'art9c6_dl90_2014_compensazione') {
    return 'avvocatura';
  }
  if (code === 'art12_dl437_1996_tributario') return 'contenzioso_tributario';
  if (code === 'art32c40_dl269_2003' || code === 'art2c46_l662_1996') return 'condono_edilizio';
  if (code === 'dlgs322_1989_istat' || code === 'dlgs322_1989_istat_altre') return 'istat';
  if (code.startsWith('art43_l449_1997') || code === 'art119_tuel_art43') return 'sponsorizzazioni';
  if (code === 'art16_dl98_2011_razionalizzazione') return 'razionalizzazione';
  if (code === 'art53c7_dlgs165_2001' || code === 'art53c8_dlgs165_2001') {
    return 'incarichi_non_autorizzati';
  }
  if (
    code === 'reg_ue_1303_2013' ||
    code === 'reg_ue_2021_1060' ||
    code === 'reg_ue_2021_241_pnrr' ||
    code === 'art1c13_l249_1997_agcom' ||
    code === 'leggi_statali_enti_pubblici' ||
    code === 'leggi_regionali_vincolate'
  ) {
    return 'finanziamenti_ue_stato_regioni';
  }
  if (
    code === 'art208_cds_polizia_locale' ||
    code === 'art208_cds_welfare_l207_2024' ||
    code === 'art142_cds_velocita'
  ) {
    return 'codice_strada';
  }
  return 'altre_disposizioni';
}

function uniqueJoined(values: Array<string | undefined>): string {
  return [...new Set(values.map(v => v?.trim()).filter((v): v is string => Boolean(v)))].join('; ');
}

function collectPlaceholders(doc: Omit<Determina2027Document, 'remainingPlaceholders'>): string[] {
  const parts: string[] = [
    doc.entityHeader,
    doc.sectorHeader,
    doc.titleLine,
    doc.objectLine,
    doc.authorityLine,
    doc.signaturePlaceDate,
    doc.signatureRole,
    doc.signatureName,
    doc.digitalSignatureNote,
    doc.allegatiTitle,
    ...doc.allegatiItems,
  ];
  for (const block of doc.blocks) {
    if (block.text) parts.push(block.text);
    if (block.leadBold) parts.push(block.leadBold);
    if (block.items) parts.push(...block.items);
    if (block.headers) parts.push(...block.headers);
    if (block.rows) {
      for (const row of block.rows) parts.push(...row);
    }
  }
  const found = parts.join('\n').match(/\[[A-Za-zÀ-ÖØ-öø-ÿ0-9 '’/._-]+\]/g) ?? [];
  return [...new Set(found)];
}

export function buildDeterminaCostituzione2027(
  fund: FundData,
  result?: CalculationResult | null,
  entityName?: string
): Determina2027Document {
  const annual = fund.annualData;
  const fad = fund.fondoAccessorioDipendenteData;
  const eq = fund.fondoElevateQualificazioniData;
  const opening = annual.aperturaFondo2027 ?? {};
  const metadata = annual.documentMetadata;
  const historyEvidence = fund.historicalData.quadroStorico2016;

  const resolvedEntityName = (entityName || annual.denominazioneEnte || '').trim();
  const entityHeader = resolvedEntityName ? resolvedEntityName.toUpperCase() : "[DENOMINAZIONE DELL'ENTE]";
  const sectorHeader = '[SETTORE / AREA / SERVIZIO COMPETENTE]';
  const detNum = textOr(metadata?.numeroDetermina, '[NUMERO]');
  const detDate = textOr(metadata?.dataDetermina, '[DATA]');
  const titleLine = `DETERMINAZIONE N. ${detNum} DEL ${detDate}`;
  const objectLine =
    "OGGETTO: Costituzione del Fondo risorse decentrate del personale non dirigente per l'anno 2027, ai sensi dell'art. 37 del CCNL del comparto Funzioni Locali del 28 ottobre 2026.";
  const authorityLine = 'IL DIRIGENTE / RESPONSABILE DEL SERVIZIO';

  const entityType =
    annual.entityClassification?.entityType ?? mapLegacyTipologiaEnteToArt33EntityType(annual.tipologiaEnte);
  const art33Policy = resolveArt33AnnualDataPolicy(annual);
  const art23 = presentArt23Verification(result);
  const check = result?.compliance?.art23c2;
  const review = art23.status !== 'STALE' ? check?.review2027 : undefined;
  const partitions = result && art23.status !== 'STALE' ? constitutionReport2027(result) : undefined;
  const dl25 = resolveDl25Instruction2027(annual, fad, eq);
  const stableModel = resolveStable2027(annual, fad, partitions?.ledger?.entries.find(e => e.id === 'DL25_CURRENT')?.status);
  const split2018 = resolveSplit2027(annual, 2018);
  const split2021 = resolveSplit2027(annual, 2021);
  const overtime = resolveOvertime2027(annual, fad);
  const uses = resolveUses2027(annual, fund.distribuzioneRisorseData, result, fund.personaleServizio?.dettagli);

  const histCore = calculateHistoricalLimit2016Core(readHistorical2016(fund.historicalData, 2027));
  const limit2016 = review?.initialLimit ?? (histCore.status === 'VALID' ? histCore.limite2016Base : undefined);

  const decreeKind =
    entityType === 'COMUNE'
      ? 'sindacale'
      : entityType === 'PROVINCIA' || entityType === 'CITTA_METROPOLITANA'
        ? 'presidenziale'
        : '[SINDACALE/PRESIDENZIALE/ALTRO]';

  const gcOrgan =
    entityType === 'COMUNE'
      ? 'Giunta Comunale'
      : entityType === 'PROVINCIA'
        ? 'Presidente della Provincia'
        : entityType === 'CITTA_METROPOLITANA'
          ? 'Sindaco Metropolitano'
          : '[ORGANO COMPETENTE]';
  const gcNum = textOr(metadata?.numDeliberaGc, '[NUMERO]');
  const gcDate = textOr(metadata?.dataDeliberaGc, '[DATA]');

  const openingDet = formatActRef(opening.determination);
  const openingRev = formatActRef(opening.review);

  const blocks: Determina2027Block[] = [];
  const p = (leadBold: string, text: string) => blocks.push({ type: 'paragraph', leadBold, text });
  const b = (items: string[]) => blocks.push({ type: 'bullets', items });

  // RICHIAMATI
  p('RICHIAMATI:', '');
  b([
    "il decreto legislativo 18 agosto 2000, n. 267, e successive modificazioni e integrazioni, recante il Testo unico delle leggi sull'ordinamento degli enti locali;",
    'il decreto legislativo 30 marzo 2001, n. 165, e successive modificazioni e integrazioni, recante norme generali sull’ordinamento del lavoro alle dipendenze delle amministrazioni pubbliche;',
    'il decreto legislativo 23 giugno 2011, n. 118, e successive modificazioni e integrazioni, concernente l’armonizzazione dei sistemi contabili e degli schemi di bilancio;',
    'il decreto legislativo 27 ottobre 2009, n. 150, e successive modificazioni e integrazioni, in materia di produttività del lavoro pubblico, efficienza e trasparenza delle pubbliche amministrazioni;',
    'il decreto legislativo 25 maggio 2017, n. 75, con particolare riferimento all’art. 23, comma 2, relativo al contenimento dell’ammontare complessivo delle risorse destinate annualmente al trattamento economico accessorio del personale;',
    'il decreto legislativo 14 marzo 2013, n. 33, e successive modificazioni e integrazioni, con particolare riferimento agli obblighi di pubblicazione concernenti la contrattazione integrativa;',
    'la legge 27 dicembre 2006, n. 296, con particolare riferimento alle disposizioni in materia di contenimento della spesa di personale;',
    'il decreto-legge 30 aprile 2019, n. 34, convertito, con modificazioni, dalla legge 28 giugno 2019, n. 58, con particolare riferimento all’art. 33;',
    'la legge 30 dicembre 2021, n. 234, con particolare riferimento all’art. 1, comma 604;',
    'la legge 30 dicembre 2024, n. 207, con particolare riferimento all’art. 1, comma 121;',
    'il decreto-legge 14 marzo 2025, n. 25, convertito, con modificazioni, dalla legge 9 maggio 2025, n. 69, con particolare riferimento all’art. 14, comma 1-bis;',
    'la legge 30 dicembre 2025, n. 199, per le disposizioni applicabili in materia di trattamento economico accessorio del personale;',
    "la legge di bilancio per l'anno 2027 [INDICARE ESTREMI ED EVENTUALI DISPOSIZIONI RILEVANTI];",
  ]);

  // VISTI
  p('VISTI:', '');
  b([
    "lo Statuto dell'Ente;",
    "il vigente Regolamento sull'ordinamento degli uffici e dei servizi;",
    'il vigente Regolamento di contabilità;',
    `il decreto ${decreeKind} n. [NUMERO] del [DATA], con il quale è stato conferito al sottoscritto l'incarico di [INCARICO];`,
  ]);

  // RICHIAMATE
  p('RICHIAMATE:', '');
  b([
    'la deliberazione di [ORGANO COMPETENTE] n. [NUMERO] del [DATA], dichiarata immediatamente eseguibile, di approvazione del Documento unico di programmazione 2027-2029;',
    'la deliberazione di [ORGANO COMPETENTE] n. [NUMERO] del [DATA], di approvazione del bilancio di previsione finanziario 2027-2029;',
    'la deliberazione di [ORGANO COMPETENTE] n. [NUMERO] del [DATA], di approvazione del Piano esecutivo di gestione;',
    'la deliberazione di [ORGANO COMPETENTE] n. [NUMERO] del [DATA], di approvazione del Piano integrato di attività e organizzazione 2027-2029;',
    `la deliberazione di ${gcOrgan} n. ${gcNum} del ${gcDate}, con la quale sono stati formulati gli indirizzi per la costituzione del Fondo risorse decentrate e per la contrattazione integrativa relativa all'anno 2027;`,
  ]);

  // RICHIAMATI ALTRESI'
  p('RICHIAMATI ALTRESÌ:', '');
  b([
    'il CCNL del comparto Regioni-Autonomie Locali del 1° aprile 1999;',
    'il CCNL del comparto Regioni-Autonomie Locali del 22 gennaio 2004;',
    'il CCNL del comparto Funzioni Locali del 21 maggio 2018;',
    'il CCNL del comparto Funzioni Locali del 16 novembre 2022;',
    'il CCNL del comparto Funzioni Locali del 23 febbraio 2026, relativo al triennio 2022-2024;',
    'il CCNL del comparto Funzioni Locali del 28 ottobre 2026, relativo al triennio 2025-2027;',
  ]);

  p(
    'VISTI,',
    "in particolare, gli artt. 37 e 38 del CCNL del 28 ottobre 2026, disciplinanti rispettivamente la costituzione e l'utilizzo del Fondo risorse decentrate del personale non dirigente;"
  );

  p('RICHIAMATI:', '');
  b([
    'il contratto collettivo decentrato integrativo relativo al triennio [TRIENNIO], sottoscritto in data [DATA];',
    `la propria precedente determinazione n. ${openingDet.numero} del ${openingDet.data}${openingDet.suffix}, avente ad oggetto la costituzione definitiva del Fondo risorse decentrate dell'anno 2026;`,
    `la certificazione dell'organo di revisione economico-finanziaria relativa al Fondo risorse decentrate dell'anno 2026, acquisita al protocollo dell'Ente n. ${openingRev.numero} del ${openingRev.data}${openingRev.suffix};`,
  ]);

  // PREMESSO CHE
  p('PREMESSO CHE:', '');
  b([
    'le amministrazioni del comparto Funzioni Locali provvedono annualmente alla costituzione del Fondo risorse decentrate destinato al finanziamento del trattamento economico accessorio del personale non dirigente;',
    "la costituzione del Fondo rappresenta un atto gestionale di competenza dell'amministrazione, preliminare alla definizione delle destinazioni delle risorse mediante contrattazione collettiva integrativa, nelle materie ad essa riservate;",
    "la costituzione del Fondo deve avvenire nel rispetto delle disposizioni legislative e contrattuali vigenti, dei vincoli di finanza pubblica e delle disponibilità del bilancio dell'Ente;",
    "la costituzione del Fondo non comporta, di per sé, l'attribuzione dei trattamenti economici accessori al personale, la cui erogazione rimane subordinata alla sussistenza dei presupposti normativi, contrattuali, organizzativi e finanziari previsti per i singoli istituti;",
    "a decorrere dall'anno 2027 trova applicazione la disciplina di costituzione del Fondo risorse decentrate prevista dall'art. 37 del CCNL del 28 ottobre 2026;",
    'le risorse del Fondo si distinguono in risorse aventi carattere di certezza, stabilità e continuità e risorse aventi carattere variabile, da determinarsi annualmente in relazione alla sussistenza dei rispettivi presupposti;',
    'le risorse destinate alla retribuzione di posizione e di risultato degli incaricati di Elevata Qualificazione e quelle destinate al pagamento del lavoro straordinario costituiscono aggregati retributivi distinti dal Fondo risorse decentrate, ferma restando la loro rilevanza ai fini della verifica complessiva dei limiti applicabili al trattamento economico accessorio;',
  ]);

  // Dirigenza
  if (annual.hasDirigenza === true) {
    p(
      'DATO ATTO CHE',
      "l'Ente è dotato di posizioni dirigenziali e provvede alla distinta quantificazione delle risorse destinate al trattamento economico accessorio del personale dirigente, degli incaricati di Elevata Qualificazione, del personale non dirigente e degli ulteriori aggregati retributivi rilevanti;"
    );
  } else if (annual.hasDirigenza === false) {
    p(
      'DATO ATTO CHE',
      "l'Ente è privo di posizioni dirigenziali e provvede alla distinta quantificazione delle risorse destinate al trattamento economico accessorio degli incaricati di Elevata Qualificazione, del personale non dirigente e degli ulteriori aggregati retributivi rilevanti;"
    );
  } else {
    p(
      'DATO ATTO CHE',
      "l'Ente è [dotato di / privo di] posizioni dirigenziali e provvede alla distinta quantificazione delle risorse destinate al trattamento economico accessorio del personale non dirigente, degli incaricati di Elevata Qualificazione e degli ulteriori aggregati retributivi rilevanti;"
    );
  }

  // Ente associativo
  if (entityType === 'UNIONE_COMUNI' || entityType === 'COMUNITA_MONTANA') {
    const labelAssoc = entityType === 'UNIONE_COMUNI' ? 'Unione di Comuni' : 'Comunità Montana';
    p(
      'DATO ATTO CHE',
      `l'Ente opera quale ${labelAssoc} e provvede alla costituzione del Fondo risorse decentrate tenendo conto delle risorse proprie e delle risorse eventualmente trasferite dagli enti aderenti, nel rispetto delle disposizioni legislative, contrattuali e convenzionali applicabili;`
    );
  }

  // Limite 2016 e Art. 33
  p(
    'RICHIAMATO',
    "l'art. 23, comma 2, del D.Lgs. n. 75/2017, il quale individua nell'ammontare delle risorse destinate al trattamento economico accessorio dell'anno 2016 il limite generale di riferimento, fatte salve le successive disposizioni legislative e contrattuali derogatorie;"
  );
  p(
    'DATO ATTO CHE',
    `il limite di riferimento dell'Ente relativo all'anno 2016 è stato determinato in complessivi euro ${euroVal(limit2016)}, secondo le risultanze degli atti di costituzione e certificazione dei pertinenti aggregati del trattamento economico accessorio${historyEvidence?.source ? ` (${historyEvidence.source})` : ''};`
  );

  // Calcolo dettagliato per Art. 33
  const has2018Base =
    fund.historicalData.fondoPersonaleNonDirEQ2018_Art23 != null ||
    fund.historicalData.fondoEQ2018_Art23 != null;
  const resources2018 = has2018Base
    ? sum(
        fund.historicalData.fondoPersonaleNonDirEQ2018_Art23 ?? 0,
        fund.historicalData.fondoEQ2018_Art23 ?? 0
      )
    : undefined;
  const fte2018Raw =
    annual.manualDipendentiEquivalenti2018 ??
    (annual.personale2018PerArt23?.length
      ? calculateArt23Fte(annual.personale2018PerArt23, 'REFERENCE_2018').totalFte
      : undefined);
  const fte2018 = fte2018Raw != null ? FinancialMath.roundTo2DP(fte2018Raw) : undefined;
  const perCapita2018 =
    resources2018 != null && fte2018 != null && fte2018 > 0
      ? FinancialMath.roundTo2DP(resources2018 / fte2018)
      : undefined;
  const fte2027Raw =
    annual.manualDipendentiEquivalentiAnnoRif ??
    (!annual.isArt23FteManualMode && annual.personaleAnnoRifPerArt23?.length
      ? calculateArt23Fte(annual.personaleAnnoRifPerArt23, 'CURRENT_YEAR').totalFte
      : undefined);
  const fte2027 = fte2027Raw != null ? FinancialMath.roundTo2DP(fte2027Raw) : undefined;

  if (art33Policy.action === 'SKIP') {
    p(
      'DATO ATTO CHE',
      "l'Ente non rientra nell'ambito soggettivo di applicazione delle disposizioni concernenti l'adeguamento del limite del trattamento economico accessorio ai sensi dell'art. 33 del D.L. n. 34/2019;"
    );
  } else if (art33Policy.action === 'APPLY' && review?.art33 === 0) {
    p(
      'DATO ATTO CHE',
      "sulla base delle risultanze istruttorie, per l'anno 2027 non ricorrono i presupposti per un incremento del limite del trattamento economico accessorio ai sensi dell'art. 33 del D.L. n. 34/2019;"
    );
  } else {
    const art33Comma =
      entityType === 'COMUNE'
        ? '2'
        : entityType === 'PROVINCIA' || entityType === 'CITTA_METROPOLITANA'
          ? '1-bis'
          : entityType === 'ALTRO' && art33Policy.effectiveEntityType === 'COMUNE'
            ? '2'
            : '[1/1-BIS/2]';
    const art33DecreeDate =
      entityType === 'COMUNE'
        ? '17 marzo 2020'
        : entityType === 'PROVINCIA' || entityType === 'CITTA_METROPOLITANA'
          ? '11 gennaio 2022'
          : '[DATA]';
    p(
      'RICHIAMATO',
      `l'art. 33, comma ${art33Comma}, del D.L. n. 34/2019, nonché il relativo decreto ministeriale attuativo del ${art33DecreeDate}, concernente l'adeguamento del limite del trattamento economico accessorio in relazione alla salvaguardia dell'invarianza del valore medio pro capite riferito all'anno 2018;`
    );
    p('DATO ATTO CHE,', 'sulla base delle risultanze istruttorie:');
    b([
      `le risorse rilevanti ai fini della determinazione del valore medio pro capite dell'anno 2018 ammontano a euro ${euroVal(resources2018)};`,
      `le unità di personale rilevanti dell'anno 2018 sono pari a ${countVal(fte2018)};`,
      `il valore medio pro capite di riferimento è pari a euro ${euroVal(perCapita2018)};`,
      `le unità di personale rilevanti dell'anno 2027 sono pari a ${countVal(fte2027)};`,
      `l'adeguamento del limite del trattamento economico accessorio, determinato secondo la disciplina applicabile, ammonta a euro ${euroVal(review?.art33)};`,
    ]);
  }

  const limit2027 = review?.limitReady || art23.ready ? check?.limite : undefined;
  p(
    'DATO ATTO ALTRESÌ CHE',
    `il limite complessivo del trattamento economico accessorio applicabile all'anno 2027, tenuto conto degli adeguamenti, delle variazioni e delle neutralizzazioni previste dalla normativa vigente, ammonta a euro ${euroVal(limit2027)};`
  );
  p(
    'PRECISATO CHE',
    "la verifica del rispetto del predetto limite deve essere effettuata con riferimento all'ammontare complessivo degli aggregati retributivi rilevanti dell'Ente e non esclusivamente con riferimento al Fondo risorse decentrate del personale non dirigente;"
  );
  p(
    'DATO ATTO CHE,',
    'ai fini della predetta verifica, sono state distintamente individuate le risorse soggette al limite e quelle escluse in forza di specifiche disposizioni legislative e contrattuali, tenuto altresì conto dei pertinenti orientamenti interpretativi della Ragioneria generale dello Stato e della magistratura contabile;'
  );

  // Parte Stabile 2027 (art. 37 c. 2 e 3)
  p(
    'RICHIAMATO',
    "l'art. 37, comma 2, del CCNL del 28 ottobre 2026, il quale disciplina la determinazione, a decorrere dall'anno 2027, dell'importo consolidato della componente stabile del Fondo risorse decentrate sulla base del valore certificato dall'organo di revisione nell'anno 2026;"
  );
  const consolidated2027 = stableModel.base ?? opening.stableAmount;
  p('DATO ATTO CHE:', '');
  b([
    `la componente stabile certificata relativa all'anno 2026 ammonta a euro ${euroVal(opening.stableAmount)};`,
    `l'importo consolidato assunto quale base per la costituzione del Fondo risorse decentrate dell'anno 2027 ammonta a euro ${euroVal(consolidated2027)};`,
    "nella determinazione dell'importo consolidato sono state considerate le riduzioni aventi carattere definitivo già incorporate nella componente stabile;",
    'sono state distintamente individuate le eventuali riduzioni annuali o temporanee, al fine di evitare duplicazioni o indebite trasformazioni delle stesse in riduzioni permanenti;',
    "è stata verificata la corretta contabilizzazione della riduzione definitiva derivante dal parziale conglobamento dell'indennità di comparto nello stipendio tabellare, prevista dall'art. 60 del CCNL del 23 febbraio 2026;",
  ]);

  p(
    'RICHIAMATO ALTRESÌ',
    "l'art. 37, comma 3, del CCNL del 28 ottobre 2026, concernente le ulteriori risorse destinate ad incrementare la componente stabile del Fondo risorse decentrate;"
  );
  p(
    'DATO ATTO CHE,',
    "ai fini della costituzione della componente stabile del Fondo dell'anno 2027, sono state considerate, ove applicabili e non già ricomprese nell'importo consolidato:"
  );
  b([
    'le risorse derivanti dagli incrementi contrattuali aventi carattere stabile;',
    'le risorse derivanti da specifiche disposizioni legislative di finanziamento;',
    'le risorse derivanti dalla rideterminazione del Fondo in relazione alle variazioni della consistenza del personale, ove consentito dalla disciplina vigente;',
    'le risorse derivanti dalla cessazione dal servizio di personale titolare di retribuzione individuale di anzianità e degli altri trattamenti economici rilevanti secondo la disciplina contrattuale;',
    'le risorse relative al personale trasferito in conseguenza di processi di trasferimento o delega di funzioni;',
    'le risorse derivanti da finanziamenti stabili di soggetti terzi, alle condizioni contrattualmente previste;',
    'le risorse derivanti dalla stabile riduzione della dotazione destinata al lavoro straordinario;',
    "le risorse derivanti dagli incrementi autorizzati ai sensi dell'art. 14, comma 1-bis, del D.L. n. 25/2025;",
    'le ulteriori risorse stabili previste dalla disciplina legislativa e contrattuale vigente;',
  ]);
  p(
    'DATO ATTO',
    "che la quantificazione delle predette risorse è riportata analiticamente nel prospetto allegato alla presente determinazione sotto la lettera A, con indicazione della disposizione che ne legittima l'inserimento e del relativo regime rispetto al limite del trattamento economico accessorio;"
  );

  // D.L. 25/2025 (4 opzioni mutuamente esclusive)
  const dl25Inst = annual.dl25?.instruction2027;
  const dl25AppliedIn2027 =
    dl25.scope === 'DIRECTLY_APPLICABLE' &&
    dl25Inst?.decision !== 'NOT_EXERCISED' &&
    ((dl25Inst?.decision === 'ADDITIONAL' || dl25Inst?.decision === 'TOTAL') ||
      (dl25.delta ?? 0) > 0 ||
      (dl25.eqDl25Direct ?? 0) > 0 ||
      (fad.st_incrementoDL25_2025 ?? 0) > 0);
  const dl25UsedBefore = dl25.used ?? 0;
  const dl25AnyEver = dl25AppliedIn2027 || dl25UsedBefore > 0 || (dl25.combinedDelta ?? 0) > 0;
  const dl25Ceded = sum(
    ...(annual.costituzione2027?.reductions ?? [])
      .filter(r => r.code === 'D.11')
      .map(r => Math.max(0, FinancialMath.subtractExact(r.amount ?? 0, r.absorbed ?? 0))),
    dl25Inst?.outgoingPrior ?? 0
  );

  if (dl25.scope === 'NOT_APPLICABLE') {
    p(
      'DATO ATTO CHE',
      "l'Ente non rientra nell'ambito soggettivo di applicazione diretta della predetta disposizione legislativa e non è destinatario di risorse trasferite ai sensi della stessa;"
    );
  } else if (dl25.scope === 'TRANSFER_ONLY') {
    const transferAmt = dl25.gross ?? dl25.maximum;
    if (transferAmt != null && transferAmt > 0 && dl25Inst?.decision !== 'NOT_EXERCISED') {
      p(
        'DATO ATTO CHE',
        `l'Ente è destinatario di risorse trasferite dagli enti aderenti ai sensi della disciplina prevista dall'art. 14, comma 1-bis, del D.L. n. 25/2025 e successive modificazioni e integrazioni, per complessivi euro ${euroVal(transferAmt)}, come risultanti dagli atti di trasferimento e dalle relative certificazioni;`
      );
    } else {
      p(
        'DATO ATTO CHE',
        "l'Ente non rientra nell'ambito soggettivo di applicazione diretta della predetta disposizione legislativa e non è destinatario di risorse trasferite ai sensi della stessa;"
      );
    }
  } else if (!dl25AppliedIn2027) {
    const noDl25Reason = textOr(
      annual.risorseStabili2027?.rows?.d?.source || dl25Inst?.budgetReview,
      '[MOTIVAZIONE]'
    );
    p(
      'DATO ATTO CHE,',
      `pur rientrando l'Ente nell'ambito soggettivo di applicazione dell'art. 14, comma 1-bis, del D.L. n. 25/2025, non vengono autorizzati ulteriori incrementi per l'anno 2027, per le seguenti motivazioni: ${noDl25Reason}, restando confermati, ove legittimamente autorizzati, gli incrementi strutturali disposti negli esercizi precedenti;`
    );
  } else {
    const dl25New2027 = dl25.combinedDelta ?? dl25.delta;
    const dl25Cumulative2027 =
      dl25.used != null || dl25New2027 != null ? sum(dl25.used ?? 0, dl25New2027 ?? 0) : undefined;
    p(
      'RICHIAMATO',
      "l'art. 14, comma 1-bis, del D.L. n. 25/2025, convertito, con modificazioni, dalla legge n. 69/2025, e successive modificazioni e integrazioni, concernente la possibilità di incrementare la componente stabile del Fondo risorse decentrate in deroga al limite di cui all'art. 23, comma 2, del D.Lgs. n. 75/2017;"
    );
    p(
      'RICHIAMATE',
      'le indicazioni operative della Ragioneria generale dello Stato contenute nella nota prot. n. 175706 del 27 giugno 2025;'
    );
    p('DATO ATTO CHE,', "ai fini dell'applicazione della predetta disposizione:");
    b([
      `la spesa per gli stipendi tabellari dell'anno 2023, determinata secondo la disciplina applicabile, ammonta a euro ${euroVal(annual.dl25?.stipendiTabellari2023NonDirigenti)};`,
      `il valore corrispondente al 48% della predetta spesa ammonta a euro ${euroVal(dl25.threshold)};`,
      `l'ammontare degli aggregati retributivi rilevanti ai fini della determinazione della capienza originaria ammonta a euro ${euroVal(dl25.baseline)};`,
      `la capienza teorica complessiva dell'incremento ammonta a euro ${euroVal(dl25.maximum)};`,
      `gli incrementi strutturali già autorizzati negli esercizi precedenti ammontano a euro ${euroVal(dl25.used)};`,
      `la capienza residua ammonta a euro ${euroVal(dl25.remaining)};`,
      `l'ulteriore incremento autorizzato per l'anno 2027 ammonta a euro ${euroVal(dl25New2027)};`,
      `l'incremento strutturale complessivamente operante nell'anno 2027 ammonta a euro ${euroVal(dl25Cumulative2027)};`,
    ]);
    const revRef = formatActRef(dl25Inst?.budgetReview);
    p(
      'VISTA',
      `la deliberazione di ${gcOrgan} n. ${gcNum} del ${gcDate}, con la quale è stato autorizzato il predetto incremento, previa verifica della sostenibilità finanziaria e del rispetto dell'equilibrio pluriennale di bilancio, asseverato dall'organo di revisione con atto n. ${revRef.numero} del ${revRef.data}${revRef.suffix};`
    );

    if (dl25.eqDl25 <= 0 && dl25Ceded <= 0) {
      p(
        'DATO ATTO CHE',
        "l'incremento complessivamente autorizzato è interamente destinato alla componente stabile del Fondo risorse decentrate del personale non dirigente;"
      );
    } else {
      if (dl25.eqDl25 > 0) {
        p(
          'DATO ATTO CHE',
          `una quota dell'incremento, pari a euro ${euroVal(dl25.eqDl25)}, è destinata alle risorse per la retribuzione di posizione e di risultato degli incaricati di Elevata Qualificazione, secondo la disciplina applicabile, con corrispondente contabilizzazione nei pertinenti aggregati retributivi ed esclusione di qualsiasi duplicazione;`
        );
      }
      if (dl25Ceded > 0) {
        const cededDest = textOr(dl25Inst?.outgoingSource, "[DENOMINAZIONE DELL'ENTE ASSOCIATIVO]");
        p(
          'DATO ATTO CHE',
          `una quota dell'incremento, pari a euro ${euroVal(dl25Ceded)}, è trasferita a ${cededDest}, nel rispetto della normativa vigente, con corrispondente riduzione permanente delle risorse del Comune cedente, certificata dall'organo di revisione economico-finanziaria;`
        );
      }
    }
  }

  // Risorse variabili 2027 (art. 37 c. 4)
  p(
    'RICHIAMATO',
    "l'art. 37, comma 4, del CCNL del 28 ottobre 2026, concernente le risorse variabili del Fondo risorse decentrate;"
  );
  p(
    'CONSIDERATO CHE',
    "le predette risorse sono determinate annualmente sulla base dei presupposti normativi, contrattuali, organizzativi e finanziari applicabili all'esercizio di riferimento;"
  );
  p(
    'DATO ATTO CHE,',
    "ai fini della costituzione della componente variabile del Fondo dell'anno 2027, sono state considerate, ove ne ricorrano i presupposti:"
  );
  b([
    'le risorse derivanti dalle facoltà di integrazione annuale previste dal CCNL;',
    "le risorse derivanti dall'incremento fino allo 0,22% del monte salari dell'anno 2018;",
    "le risorse derivanti dall'incremento fino allo 0,22% del monte salari dell'anno 2021;",
    "le economie accertate relative alle risorse destinate al lavoro straordinario dell'anno precedente;",
    'le risorse previste da specifiche disposizioni legislative e destinate alla corresponsione di trattamenti economici al personale;',
    'le risorse derivanti da contratti di sponsorizzazione, accordi di collaborazione, convenzioni onerose e prestazioni aggiuntive, nei limiti consentiti;',
    'le economie derivanti da piani di razionalizzazione e riqualificazione della spesa;',
    'le risorse variabili derivanti da finanziamenti di soggetti terzi;',
    'le eventuali quote di retribuzione individuale di anzianità e degli altri trattamenti economici cessati, riferite alla frazione di anno rilevante secondo la disciplina contrattuale;',
    'le ulteriori risorse variabili previste dalle disposizioni legislative e contrattuali vigenti;',
    'le eventuali risorse residue degli esercizi precedenti legittimamente riportabili ai sensi del CCNL e dei principi contabili applicabili;',
  ]);
  p(
    'PRECISATO CHE',
    "l'inserimento delle risorse variabili facoltative è subordinato alla disponibilità delle necessarie risorse di bilancio e al rispetto dei vincoli finanziari vigenti;"
  );

  // Integrazioni facoltative (kind === 'a')
  const resources = annual.costituzione2027?.resources ?? [];
  const facoltativeResources = resources.filter(r => r.kind === 'a' && (r.amount ?? 0) > 0);
  const facoltativeSum = sum(...facoltativeResources.map(r => r.amount ?? 0));
  if (facoltativeSum > 0) {
    const firstAct = formatActRef(facoltativeResources.find(r => r.act?.trim())?.act);
    const hasCustomAct = facoltativeResources.some(r => r.act?.trim());
    p(
      'RICHIAMATA',
      `la deliberazione di ${gcOrgan} n. ${hasCustomAct ? firstAct.numero : gcNum} del ${hasCustomAct ? firstAct.data : gcDate}${firstAct.suffix}, con la quale è stata autorizzata l'integrazione delle risorse variabili del Fondo per complessivi euro ${euroVal(facoltativeSum)}, secondo le facoltà previste dall'art. 37 del CCNL del 28 ottobre 2026;`
    );
    p(
      'DATO ATTO CHE',
      "le predette risorse risultano compatibili con le capacità di bilancio, con gli obiettivi programmati dall'Ente e con i limiti di spesa applicabili;"
    );
  } else {
    p(
      'DATO ATTO CHE',
      "per l'anno 2027 non sono autorizzate integrazioni facoltative ulteriori rispetto alle risorse analiticamente riportate nell'Allegato A;"
    );
  }

  // 0,22% MS 2018
  const applied2018 = (split2018.amount ?? 0) > 0;
  if (applied2018) {
    p(
      'RICHIAMATI',
      "l'art. 1, comma 604, della legge n. 234/2021 e l'art. 37, comma 4, lett. b), del CCNL del 28 ottobre 2026, concernenti la facoltà di incremento delle risorse destinate al trattamento economico accessorio in misura non superiore allo 0,22% del monte salari dell'anno 2018;"
    );
    p('DATO ATTO CHE:', '');
    b([
      `il monte salari dell'anno 2018 ammonta a euro ${euroVal(split2018.salary)};`,
      `l'incremento massimo teoricamente stanziabile ammonta a euro ${euroVal(split2018.maximum)};`,
      `l'incremento effettivamente autorizzato ammonta a euro ${euroVal(split2018.amount)};`,
      `la quota destinata al Fondo risorse decentrate ammonta a euro ${euroVal(split2018.fund)};`,
      `la quota destinata alle risorse per gli incarichi di Elevata Qualificazione ammonta a euro ${euroVal(split2018.eq)};`,
    ]);
  } else {
    p(
      'DATO ATTO CHE',
      "l'Ente non esercita, per l'anno 2027, la facoltà di incremento prevista dall'art. 37, comma 4, lett. b), del CCNL del 28 ottobre 2026;"
    );
  }

  // 0,22% MS 2021
  const applied2021 = (split2021.amount ?? 0) > 0;
  if (applied2021) {
    p(
      'RICHIAMATI',
      "l'art. 1, comma 121, della legge n. 207/2024 e l'art. 37, comma 4, lett. c), del CCNL del 28 ottobre 2026, concernenti la facoltà di incremento delle risorse destinate al trattamento economico accessorio in misura non superiore allo 0,22% del monte salari dell'anno 2021;"
    );
    p('DATO ATTO CHE:', '');
    b([
      `il monte salari dell'anno 2021 ammonta a euro ${euroVal(split2021.salary)};`,
      `l'incremento massimo teoricamente stanziabile ammonta a euro ${euroVal(split2021.maximum)};`,
      `l'incremento effettivamente autorizzato ammonta a euro ${euroVal(split2021.amount)};`,
      `la quota destinata al Fondo risorse decentrate ammonta a euro ${euroVal(split2021.fund)};`,
      `la quota destinata alle risorse per gli incarichi di Elevata Qualificazione ammonta a euro ${euroVal(split2021.eq)};`,
    ]);
  } else {
    p(
      'DATO ATTO CHE',
      "l'Ente non esercita, per l'anno 2027, la facoltà di incremento prevista dall'art. 37, comma 4, lett. c), del CCNL del 28 ottobre 2026;"
    );
  }

  // Riparto proporzionale vs deroga 0,22% (emesso se almeno uno tra 2018 e 2021 è applicato)
  if (applied2018 || applied2021) {
    if (split2018.derogationActive || split2021.derogationActive) {
      const derogaReason = textOr(
        uniqueJoined([split2018.evidence.derogationReason, split2021.evidence.derogationReason]),
        '[MOTIVAZIONE]'
      );
      p('RICHIAMATO', "l'art. 23, comma 8, del CCNL del 28 ottobre 2026;");
      p(
        'DATO ATTO CHE',
        `l'Ente, in quanto privo di dirigenza, ha esercitato la facoltà di derogare al criterio di ripartizione proporzionale per le seguenti motivazioni: ${derogaReason}, fermo restando il rispetto dell'importo massimo complessivamente stanziabile;`
      );
    } else {
      p(
        'DATO ATTO CHE',
        'le predette risorse sono state ripartite tra il Fondo risorse decentrate e le risorse destinate agli incarichi di Elevata Qualificazione secondo il criterio proporzionale previsto dalla disciplina contrattuale;'
      );
    }
  }

  // Economie lavoro straordinario 2026
  const overtimeSavings =
    overtime.variableAddition ??
    annual.straordinario2027?.savings?.used ??
    fad.vn_art15c1m_art67c3e_risparmiStraordinario ??
    0;
  if (overtimeSavings > 0) {
    p('RICHIAMATO', "l'art. 37, comma 4, lett. d), del CCNL del 28 ottobre 2026;");
    p(
      'DATO ATTO CHE',
      `le economie effettivamente accertate a consuntivo sulle risorse destinate al lavoro straordinario dell'anno 2026 ammontano a euro ${euroVal(overtimeSavings)}, al netto delle obbligazioni ancora esistenti, comprese quelle relative alle prestazioni accantonate nella banca delle ore;`
    );
    p(
      'RITENUTO,',
      "pertanto, di inserire le predette economie nella componente variabile del Fondo dell'anno 2027, secondo la disciplina contrattuale;"
    );
  } else if (annual.straordinario2027?.savings?.confirmed === true) {
    p(
      'DATO ATTO CHE',
      "non risultano economie disponibili relative alle risorse destinate al lavoro straordinario dell'anno 2026;"
    );
  } else {
    p(
      'DATO ATTO CHE',
      "le eventuali economie relative alle risorse destinate al lavoro straordinario dell'anno 2026 saranno inserite nel Fondo mediante successivo provvedimento, previa definitiva quantificazione;"
    );
  }

  // Art. 37 c. 4 lett. e) Specifiche disposizioni di legge (solo clausole presenti > 0)
  p(
    'RICHIAMATO',
    "l'art. 37, comma 4, lett. e), del CCNL del 28 ottobre 2026, concernente le risorse derivanti da specifiche disposizioni legislative;"
  );
  p(
    'DATO ATTO CHE',
    "nell'Allegato A sono analiticamente individuate le risorse derivanti dalle disposizioni legislative che consentono il finanziamento di specifici trattamenti economici in favore del personale dipendente;"
  );

  const lawResources = resources.filter(r => r.kind === 'e' && (r.amount ?? 0) > 0);
  const groupedLaw = new Map<Determina2027LawSlot, VariableResource2027[]>();
  for (const res of lawResources) {
    const slot = mapStatutorySlot(res);
    groupedLaw.set(slot, [...(groupedLaw.get(slot) ?? []), res]);
  }
  const slotSum = (slot: Determina2027LawSlot) =>
    sum(...(groupedLaw.get(slot) ?? []).map(r => r.amount ?? 0));
  const slotRefs = (slot: Determina2027LawSlot) =>
    uniqueJoined(
      (groupedLaw.get(slot) ?? []).map(r => findStatutoryLaw(r.statutoryCode)?.normativeSource ?? r.title)
    );
  const slotActs = (slot: Determina2027LawSlot) =>
    uniqueJoined((groupedLaw.get(slot) ?? []).map(r => r.act));

  if (groupedLaw.has('funzioni_tecniche')) {
    p(
      'RICHIAMATO',
      "l'art. 45 del D.Lgs. n. 36/2023, nonché le disposizioni previgenti applicabili alle procedure soggette alla relativa disciplina transitoria;"
    );
    p(
      'DATO ATTO CHE',
      `le risorse derivanti dalle predette disposizioni ammontano a euro ${euroVal(slotSum('funzioni_tecniche'))} e conservano il vincolo di destinazione previsto dalla normativa di riferimento;`
    );
  }
  if (groupedLaw.has('evasione_tributaria')) {
    p(
      'RICHIAMATO',
      "l'art. 1, comma 1091, della legge n. 145/2018, concernente la destinazione di una quota del maggior gettito accertato e riscosso, relativo agli accertamenti dell'IMU e della TARI, al potenziamento delle risorse strumentali e del trattamento accessorio del personale addetto alle attività di gestione delle entrate;"
    );
    p(
      'DATO ATTO CHE,',
      `verificata la sussistenza delle condizioni legislative e regolamentari previste per l'attribuzione degli incentivi, le relative risorse ammontano a euro ${euroVal(slotSum('evasione_tributaria'))};`
    );
  }
  if (groupedLaw.has('avvocatura')) {
    p('RICHIAMATO', "l'art. 9 del D.L. n. 90/2014, convertito, con modificazioni, dalla legge n. 114/2014;");
    p(
      'DATO ATTO CHE',
      `le risorse destinate alla corresponsione dei compensi professionali dell'avvocatura interna ammontano a euro ${euroVal(slotSum('avvocatura'))}, distintamente individuate in relazione ai compensi finanziati mediante recupero delle spese di giudizio e a quelli eventualmente finanziati a carico del bilancio dell'Ente;`
    );
  }
  if (groupedLaw.has('contenzioso_tributario')) {
    p(
      'DATO ATTO CHE',
      `le risorse derivanti dalle disposizioni legislative concernenti i compensi per il personale addetto alla difesa dell'Ente nel contenzioso tributario, ai sensi di ${textOr(slotRefs('contenzioso_tributario'), '[RIFERIMENTO NORMATIVO]')}, ammontano a euro ${euroVal(slotSum('contenzioso_tributario'))};`
    );
  }
  if (groupedLaw.has('condono_edilizio')) {
    p(
      'DATO ATTO CHE',
      `le risorse derivanti dalle disposizioni legislative in materia di incentivazione dell'attività istruttoria relativa alle pratiche di condono e sanatoria edilizia, ai sensi di ${textOr(slotRefs('condono_edilizio'), '[RIFERIMENTO NORMATIVO]')}, ammontano a euro ${euroVal(slotSum('condono_edilizio'))};`
    );
  }
  if (groupedLaw.has('istat')) {
    p(
      'DATO ATTO CHE',
      `le risorse derivanti da specifici finanziamenti destinati alla remunerazione delle attività connesse ai censimenti e alle rilevazioni statistiche ammontano a euro ${euroVal(slotSum('istat'))};`
    );
  }
  if (groupedLaw.has('sponsorizzazioni')) {
    p('RICHIAMATI', "l'art. 43 della legge n. 449/1997 e l'art. 119 del D.Lgs. n. 267/2000;");
    p(
      'DATO ATTO CHE',
      `le risorse derivanti da contratti di sponsorizzazione, accordi di collaborazione, convenzioni onerose e prestazioni aggiuntive ammontano a euro ${euroVal(slotSum('sponsorizzazioni'))}, come risultanti dagli atti e dai contratti di riferimento;`
    );
  }
  if (groupedLaw.has('razionalizzazione')) {
    p(
      'RICHIAMATO',
      "l'art. 16, commi 4, 5 e 6, del D.L. n. 98/2011, convertito, con modificazioni, dalla legge n. 111/2011;"
    );
    p(
      'DATO ATTO CHE,',
      `sulla base delle economie effettivamente conseguite e certificate, le risorse destinabili al Fondo risorse decentrate ammontano a euro ${euroVal(slotSum('razionalizzazione'))};`
    );
  }
  if (groupedLaw.has('incarichi_non_autorizzati')) {
    p('RICHIAMATO', "l'art. 53, commi 7 e 8, del D.Lgs. n. 165/2001;");
    p(
      'DATO ATTO CHE',
      `le risorse derivanti dal riversamento dei compensi relativi ad incarichi non autorizzati ammontano a euro ${euroVal(slotSum('incarichi_non_autorizzati'))};`
    );
  }
  if (groupedLaw.has('finanziamenti_ue_stato_regioni')) {
    const finDetails = uniqueJoined([slotActs('finanziamenti_ue_stato_regioni'), slotRefs('finanziamenti_ue_stato_regioni')]);
    p(
      'DATO ATTO CHE',
      `le risorse derivanti da specifiche disposizioni legislative e da finanziamenti vincolati al trattamento economico accessorio del personale ammontano a euro ${euroVal(slotSum('finanziamenti_ue_stato_regioni'))}, come individuate nei seguenti atti: ${textOr(finDetails, '[ESTREMI DEGLI ATTI E TITOLO GIURIDICO DEL FINANZIAMENTO]')};`
    );
  }
  if (groupedLaw.has('codice_strada')) {
    p(
      'RICHIAMATE',
      'le disposizioni del D.Lgs. n. 285/1992 concernenti la destinazione dei proventi delle sanzioni amministrative pecuniarie per violazioni del Codice della strada;'
    );
    p(
      'DATO ATTO CHE',
      `le risorse legittimamente destinabili al trattamento economico accessorio del personale, secondo la specifica disciplina legislativa e contrattuale applicabile, ammontano a euro ${euroVal(slotSum('codice_strada'))};`
    );
    p(
      'PRECISATO CHE',
      'tali risorse sono distintamente contabilizzate in relazione alla finalità perseguita, al relativo aggregato retributivo e al regime applicabile rispetto ai limiti del trattamento economico accessorio;'
    );
  }
  if (groupedLaw.has('altre_disposizioni')) {
    const otherDesc = uniqueJoined(
      (groupedLaw.get('altre_disposizioni') ?? []).map(r => r.title || r.reason || r.act)
    );
    p(
      'RICHIAMATO',
      `${textOr(otherDesc, '[INDICARE DISPOSIZIONE LEGISLATIVA, FINALITÀ E PRESUPPOSTI]')};`
    );
    p(
      'DATO ATTO CHE',
      `le risorse derivanti dalla predetta disposizione ammontano a euro ${euroVal(slotSum('altre_disposizioni'))};`
    );
    p(
      'PRECISATO CHE',
      "l'inserimento nel Fondo di risorse derivanti da specifiche disposizioni legislative non comporta automaticamente l'esclusione delle stesse dal limite del trattamento economico accessorio, dovendo tale esclusione essere verificata in relazione alla disciplina applicabile alla singola fattispecie;"
    );
  }

  // Finanziamenti di soggetti terzi
  const stableRowF = stableModel.rows.find(r => r.letter === 'f');
  const stableThirdPartyAmount =
    !stableRowF?.absent && (stableRowF?.newAmount ?? 0) > 0 ? stableRowF?.newAmount ?? 0 : 0;
  const variableThirdPartyResources = resources.filter(r => r.kind === 'f' && (r.amount ?? 0) > 0);
  const thirdPartySum = sum(stableThirdPartyAmount, ...variableThirdPartyResources.map(r => r.amount ?? 0));
  if (thirdPartySum > 0) {
    p(
      'DATO ATTO CHE',
      `l'Ente è destinatario di finanziamenti erogati da soggetti terzi, destinati alla remunerazione accessoria del personale, per complessivi euro ${euroVal(thirdPartySum)};`
    );
    p('VERIFICATO CHE', 'le predette risorse sono state distintamente individuate in relazione:');
    b([
      'alla natura stabile o variabile del finanziamento;',
      'alla tipologia di rapporto di lavoro del personale interessato;',
      "al titolo giuridico che consente l'attribuzione del trattamento economico accessorio;",
      'alla durata del finanziamento;',
      'al relativo vincolo di destinazione;',
      "alla sussistenza delle condizioni per l'eventuale esclusione dal limite del trattamento economico accessorio;",
    ]);
    p('DATO ATTO', "che i predetti finanziamenti sono analiticamente riportati nell'Allegato A;");
  } else {
    p(
      'DATO ATTO CHE',
      "non risultano finanziamenti di soggetti terzi destinati all'alimentazione del Fondo risorse decentrate dell'anno 2027;"
    );
  }

  // RIA e assegni ad personam dei cessati (art. 37, comma 3, lettera e)
  const stableRowE = stableModel.rows.find(r => r.letter === 'e');
  const cessationAmount =
    !stableRowE?.absent && (stableRowE?.newAmount ?? 0) > 0 ? stableRowE?.newAmount ?? 0 : 0;
  if (cessationAmount > 0) {
    p(
      'DATO ATTO CHE,',
      `ai sensi dell’art. 37, comma 3, lett. e), del CCNL 28 ottobre 2026 confluiscono nella parte stabile le quote di RIA e assegni ad personam del personale cessato nel 2026, comprensive della tredicesima, per euro ${euroVal(cessationAmount)};`
    );
  }

  // Decurtazioni 2027
  p(
    'DATO ATTO CHE,',
    "ai fini della costituzione del Fondo risorse decentrate dell'anno 2027, sono state verificate tutte le riduzioni obbligatorie e le ulteriori decurtazioni legittimamente disposte dall'Ente;"
  );
  p(
    'PRECISATO CHE',
    "le riduzioni già incorporate nell'importo consolidato della componente stabile non sono state nuovamente sottratte;"
  );
  p(
    'DATO ATTO CHE',
    "le eventuali decurtazioni applicabili all'anno 2027 sono analiticamente riportate nell'Allegato A, con distinzione della relativa natura stabile, annuale o temporanea e della classificazione rispetto al limite del trattamento economico accessorio;"
  );

  const reductions = annual.costituzione2027?.reductions ?? [];
  const netCut = (r: (typeof reductions)[number]) =>
    Math.max(0, FinancialMath.subtractExact(r.amount ?? 0, r.absorbed ?? 0));
  const cutsByCode = (...codes: ReductionCode[]) =>
    sum(...reductions.filter(r => r.code && codes.includes(r.code)).map(netCut));

  const historicalCut = cutsByCode('D.01', 'D.02', 'D.07');
  const capCut = cutsByCode('D.03');
  const eqCutExtra = cutsByCode('D.08');
  const eqCutFromEqPage = Math.max(
    0,
    eq?.ris_incrementoConRiduzioneFondoDipendenti ?? fad.st_riduzionePerIncrementoEQ ?? 0
  );
  const eqCutTotal = sum(eqCutExtra, eqCutFromEqPage);
  const overtimeCut = cutsByCode('D.14');
  const transferOutCut = cutsByCode('D.04', 'D.05');
  const outsourceCut = cutsByCode('D.06');
  const recoveryCut = cutsByCode('D.09', 'D.10');
  const dl25CedeCut = cutsByCode('D.11');
  const otherCut = sum(cutsByCode('D.15'), ...reductions.filter(r => !r.code).map(netCut));
  const anyExplicitCut =
    historicalCut +
    capCut +
    eqCutTotal +
    overtimeCut +
    transferOutCut +
    outsourceCut +
    recoveryCut +
    dl25CedeCut +
    otherCut >
    0;

  if (!anyExplicitCut) {
    p(
      'DATO ATTO CHE,',
      "oltre alle riduzioni eventualmente già incorporate nell'importo consolidato della componente stabile, non ricorrono ulteriori fattispecie di decurtazione del Fondo risorse decentrate dell'anno 2027;"
    );
  } else {
    if (historicalCut > 0) {
      p(
        'RICHIAMATE',
        "le disposizioni legislative concernenti le precedenti misure di contenimento del trattamento economico accessorio, con particolare riferimento all'art. 9, comma 2-bis, del D.L. n. 78/2010, all'art. 1, comma 456, della legge n. 147/2013 e all'art. 1, comma 236, della legge n. 208/2015;"
      );
      p(
        'DATO ATTO CHE',
        `le relative decurtazioni non già incorporate nell'importo consolidato ammontano a euro ${euroVal(historicalCut)};`
      );
    }
    if (capCut > 0) {
      p(
        'RILEVATA',
        `la necessità di operare una decurtazione delle risorse soggette al limite previsto dall'art. 23, comma 2, del D.Lgs. n. 75/2017, per un importo pari a euro ${euroVal(capCut)}, al fine di assicurare il rispetto del limite complessivo del trattamento economico accessorio dell'Ente;`
      );
    }
    if (eqCutTotal > 0) {
      const primaIstituzioneEq =
        annual.hasDirigenza === false &&
        Boolean(split2018.evidence.derogationArt23c9 || split2021.evidence.derogationArt23c9);
      if (primaIstituzioneEq) {
        p('RICHIAMATO', "l'art. 23, comma 9, del CCNL del 28 ottobre 2026;");
        p(
          'DATO ATTO CHE,',
          `ricorrendo i presupposti previsti dalla predetta disposizione contrattuale per la prima istituzione delle risorse destinate agli incarichi di Elevata Qualificazione negli enti privi di dirigenza, le risorse del Fondo sono ridotte di euro ${euroVal(eqCutTotal)};`
        );
      } else {
        p('RICHIAMATO', "l'art. 7, comma 4, lett. u), del CCNL del 28 ottobre 2026;");
        const eqActDate = formatActRef(
          uniqueJoined(reductions.filter(r => r.code === 'D.08').map(r => r.act)) || annual.riparto2027?.agreement
        ).data;
        p(
          'DATO ATTO CHE,',
          `in conseguenza dell'incremento delle risorse destinate alla retribuzione di posizione e di risultato degli incaricati di Elevata Qualificazione, secondo quanto definito nell'accordo integrativo sottoscritto in data ${eqActDate}, le risorse del Fondo sono ridotte di euro ${euroVal(eqCutTotal)};`
        );
      }
    }
    if (overtimeCut > 0) {
      p(
        'DATO ATTO CHE,',
        `in conseguenza dell'incremento dello stanziamento destinato alla corresponsione dei compensi per lavoro straordinario, nei casi consentiti dalla disciplina contrattuale e previa effettuazione delle relazioni sindacali previste, le risorse del Fondo sono ridotte di euro ${euroVal(overtimeCut)};`
      );
    }
    if (transferOutCut > 0) {
      const outTitle = textOr(
        uniqueJoined(reductions.filter(r => r.code === 'D.04' || r.code === 'D.05').map(r => r.act || r.reason)),
        '[TITOLO GIURIDICO]'
      );
      p(
        'DATO ATTO CHE,',
        `in conseguenza del trasferimento di personale e funzioni a [DENOMINAZIONE DELL'ENTE DESTINATARIO], disposto ai sensi di ${outTitle}, le risorse del Fondo sono ridotte di euro ${euroVal(transferOutCut)};`
      );
    }
    if (outsourceCut > 0) {
      const svcName = textOr(
        uniqueJoined(reductions.filter(r => r.code === 'D.06').map(r => r.title || r.reason)),
        '[DENOMINAZIONE DEL SERVIZIO]'
      );
      p('RICHIAMATO', "l'art. 6-bis del D.Lgs. n. 165/2001;");
      p(
        'DATO ATTO CHE,',
        `in conseguenza dell'esternalizzazione del servizio ${svcName}, le risorse del Fondo sono temporaneamente ridotte di euro ${euroVal(outsourceCut)};`
      );
    }
    if (recoveryCut > 0) {
      const recAct = formatActRef(
        uniqueJoined(reductions.filter(r => r.code === 'D.09' || r.code === 'D.10').map(r => r.act))
      );
      p(
        'RICHIAMATI',
        "l'art. 40, comma 3-quinquies, del D.Lgs. n. 165/2001 e, ove applicabile, l'art. 4 del D.L. n. 16/2014, nonché le ulteriori disposizioni legislative applicabili in materia di recupero delle somme illegittimamente costituite o utilizzate;"
      );
      p(
        'RICHIAMATO',
        `il piano di recupero approvato con atto n. ${recAct.numero} del ${recAct.data}${recAct.suffix};`
      );
      p(
        'DATO ATTO CHE,',
        `in attuazione del predetto piano, le risorse del Fondo dell'anno 2027 sono ridotte di euro ${euroVal(recoveryCut)};`
      );
    }
    if (dl25CedeCut > 0) {
      p(
        'DATO ATTO CHE,',
        `in conseguenza del trasferimento all'ente associativo di appartenenza di una quota delle risorse derivanti dall'incremento di cui all'art. 14, comma 1-bis, del D.L. n. 25/2025, la componente stabile del Fondo è permanentemente ridotta di euro ${euroVal(dl25CedeCut)};`
      );
    }
    if (otherCut > 0) {
      const otherTitle = textOr(
        uniqueJoined(reductions.filter(r => !r.code || r.code === 'D.15').map(r => r.reason || r.title || r.act)),
        '[TITOLO GIURIDICO E MOTIVAZIONE]'
      );
      p(
        'DATO ATTO CHE,',
        `in applicazione di ${otherTitle}, le risorse del Fondo sono ulteriormente ridotte di euro ${euroVal(otherCut)};`
      );
    }
  }

  // Economie esercizi precedenti
  if (uses.residueTotal > 0) {
    p(
      'DATO ATTO CHE,',
      `a seguito della verifica delle obbligazioni giuridicamente perfezionate, delle somme liquidate e di quelle ancora da liquidare, risultano economie relative al Fondo degli esercizi precedenti per euro ${euroVal(uses.residueTotal)};`
    );
    p(
      'VERIFICATO CHE',
      'le predette economie sono legittimamente riportabili nell’esercizio 2027, in relazione alla natura delle risorse originarie, alle disposizioni contrattuali e ai principi contabili applicabili;'
    );
    p(
      'PRECISATO CHE',
      "le somme riportate conservano gli eventuali vincoli di destinazione e sono distintamente individuate rispetto alle nuove risorse di competenza dell'anno 2027;"
    );
  } else if (annual.utilizzi2027?.residuesReview?.trim()) {
    p(
      'DATO ATTO CHE',
      "non risultano economie degli esercizi precedenti legittimamente riportabili nell'anno 2027;"
    );
  } else {
    p(
      'DATO ATTO CHE',
      "le eventuali economie degli esercizi precedenti legittimamente riportabili nell'anno 2027 saranno quantificate e inserite nel Fondo mediante successivo provvedimento;"
    );
  }

  // Vincoli di destinazione
  const hasRestrictedResources =
    lawResources.length > 0 || thirdPartySum > 0 || uses.restricted > 0;
  if (hasRestrictedResources) {
    p(
      'DATO ATTO CHE',
      "nell'ambito del Fondo risorse decentrate sono presenti risorse soggette a specifici vincoli legislativi o contrattuali di destinazione;"
    );
    p(
      'PRECISATO CHE',
      'tali risorse non possono essere utilizzate per finalità differenti da quelle previste dalle rispettive disposizioni di finanziamento;'
    );
    p(
      'DATO ATTO',
      "che la quantificazione delle predette risorse è riportata nell'Allegato A e che la loro destinazione sarà rappresentata distintamente nei successivi atti di utilizzo del Fondo e nella relazione tecnico-finanziaria;"
    );
  }

  // Aggregati retributivi e verifica Art. 23 c. 2
  p(
    'DATO ATTO CHE,',
    "ai fini della verifica del rispetto del limite complessivo del trattamento economico accessorio dell'Ente, sono stati considerati, ove presenti, i seguenti aggregati retributivi:"
  );
  b([
    'Fondo risorse decentrate del personale non dirigente;',
    'risorse destinate alla retribuzione di posizione e di risultato degli incaricati di Elevata Qualificazione;',
    'risorse destinate alla corresponsione dei compensi per lavoro straordinario;',
    ...(annual.hasDirigenza !== false ? ['Fondo per la retribuzione di posizione e di risultato del personale dirigente;'] : []),
    'risorse destinate al trattamento economico accessorio del segretario comunale o provinciale;',
    "ulteriori trattamenti economici accessori finanziati direttamente dal bilancio dell'Ente;",
  ]);

  const allRelevantArt23 =
    art23.ready && check?.valoreSoggetto != null ? check.valoreSoggetto : review?.documentedSubtotal;
  p(
    'DATO ATTO CHE',
    `le risorse soggette al limite di cui all'art. 23, comma 2, del D.Lgs. n. 75/2017, complessivamente considerate, ammontano a euro ${euroVal(allRelevantArt23)}, a fronte di un limite applicabile per l'anno 2027 pari a euro ${euroVal(limit2027)};`
  );

  if (art23.ready && !art23.forecast && !art23.isOverLimit) {
    p(
      'ACCERTATO CHE,',
      "sulla base degli stanziamenti definitivamente determinati, risulta rispettato il limite complessivo del trattamento economico accessorio dell'Ente;"
    );
  } else if (art23.isOverLimit) {
    p(
      'RILEVATO CHE,',
      `sulla base degli stanziamenti attuali, le risorse soggette al limite superano il tetto di euro ${euroVal(Math.abs(check?.delta ?? 0))} e richiedono la riconduzione al limite o l'adozione delle decurtazioni necessarie ai sensi dell'art. 23, comma 2, del D.Lgs. n. 75/2017;`
    );
  } else {
    p(
      'DATO ATTO CHE,',
      "sulla base degli stanziamenti previsionali disponibili, la verifica del limite complessivo del trattamento economico accessorio dell'Ente resta subordinata alla definitiva quantificazione e conferma di tutti gli aggregati retributivi interessati;"
    );
  }

  p(
    'ACCERTATO CHE',
    "la costituzione del Fondo risorse decentrate dell'anno 2027 trova copertura negli stanziamenti del bilancio di previsione finanziario 2027-2029;"
  );
  p(
    'DATO ATTO CHE',
    'le risorse sono state determinate nel rispetto delle disposizioni applicabili in materia di spesa di personale;'
  );

  // Contenimento spesa di personale
  if (entityType === 'COMUNE' || entityType === 'PROVINCIA' || entityType === 'CITTA_METROPOLITANA') {
    p(
      'VERIFICATO',
      "il rispetto dei limiti di spesa di personale previsti dalla seguente disciplina: art. 33 del D.L. n. 34/2019 (DM attuativo di sostenibilità) e art. 2, comma 1, del D.L. n. 144/2026 (conv. in L. n. 174/2026);"
    );
  } else if (entityType === 'UNIONE_COMUNI' || entityType === 'COMUNITA_MONTANA') {
    p(
      'VERIFICATO',
      "il rispetto delle disposizioni di cui all'art. 1, comma 562, della legge n. 296/2006, tenuto conto delle esclusioni e delle deroghe espressamente previste dalla normativa vigente;"
    );
  } else {
    p(
      'VERIFICATO',
      "il rispetto delle disposizioni di cui all'art. 1, commi 557 e seguenti, della legge n. 296/2006, tenuto conto delle esclusioni e delle deroghe espressamente previste dalla normativa vigente;"
    );
  }

  p('DATO ATTO ALTRESÌ CHE:', '');
  b([
    'gli importi delle risorse destinate al Fondo sono espressi al lordo dipendente;',
    "gli oneri previdenziali e assistenziali a carico dell'Ente sono distintamente quantificati e finanziati;",
    "l'IRAP, ove dovuta, trova separata copertura negli stanziamenti del bilancio dell'Ente;",
    "l'imputazione contabile delle risorse e delle relative obbligazioni avviene nel rispetto del D.Lgs. n. 118/2011 e del principio contabile applicato concernente la contabilità finanziaria;",
    'le risorse soggette a condizioni di maturazione, verifica o certificazione non potranno essere liquidate prima dell’accertamento dei relativi presupposti;',
  ]);

  if (dl25AnyEver) {
    p(
      'DATO ATTO CHE,',
      "con riferimento agli incrementi di cui all'art. 14, comma 1-bis, del D.L. n. 25/2025, sono verificati gli specifici obblighi informativi e gli eventuali vincoli temporanei di indisponibilità previsti dalla disposizione legislativa;"
    );
  }

  // Riepilogo Prospetto A
  const ledger = partitions?.ledger;
  const stableGross = partitions?.stable;
  const variableGross = partitions?.variable;
  const stableDeductions =
    ledger != null
      ? Math.abs(
          sum(
            ...ledger.entries
              .filter(e => e.component === 'STABLE' && e.operation === 'DEDUCTION' && e.status === 'VALID' && e.economicEffect !== false)
              .map(e => e.amount ?? 0)
          )
        )
      : undefined;
  const variableDeductions =
    ledger != null
      ? Math.abs(
          sum(
            ...ledger.entries
              .filter(e => e.component === 'VARIABLE' && e.operation === 'DEDUCTION' && e.status === 'VALID' && e.economicEffect !== false)
              .map(e => e.amount ?? 0)
          )
        )
      : undefined;
  const stableNet = ledger?.stableTotal ?? (stableGross != null && stableDeductions != null ? sum(stableGross, -stableDeductions) : undefined);
  const extraResidues = uses.residueTotal > 0 ? uses.residueTotal : 0;
  const variableNet =
    ledger?.variableTotal ?? (variableGross != null && variableDeductions != null ? sum(variableGross, -variableDeductions) : undefined);
  const totalFund = partitions?.total ?? partitions?.verifiedEconomicTotal;
  const quotaSoggetta =
    partitions?.ledger != null && !partitions.subjectPending ? partitions.knownSubject : undefined;
  const quotaEsclusa = ledger?.art23Excluded ?? undefined;
  const quotaFigurativa = ledger?.entries.find(row => row.id === 'ART60_ART23_FIGURATIVE' && row.status === 'VALID')?.amount;
  const quotaEconomica = quotaSoggetta != null && quotaFigurativa != null ? sum(quotaSoggetta, -quotaFigurativa) : quotaSoggetta;

  p(
    'VISTO',
    'il prospetto analitico di costituzione del Fondo risorse decentrate del personale non dirigente per l’anno 2027, allegato alla presente determinazione sotto la lettera A, della quale costituisce parte integrante e sostanziale;'
  );
  p('DATO ATTO CHE', 'dal predetto prospetto risultano i seguenti importi:');
  b([
    `risorse stabili lorde: euro ${euroVal(stableGross)};`,
    `decurtazioni della componente stabile: euro ${euroVal(stableDeductions)};`,
    `risorse stabili nette: euro ${euroVal(stableNet)};`,
    `risorse variabili lorde: euro ${euroVal(variableGross)};`,
    `decurtazioni della componente variabile: euro ${euroVal(variableDeductions)};`,
    `ulteriori risorse residue legittimamente riportabili, se non già ricomprese nella componente variabile: euro ${euroVal(extraResidues)};`,
    `risorse variabili nette: euro ${euroVal(variableNet)};`,
    `Fondo risorse decentrate complessivamente costituito: euro ${euroVal(totalFund)};`,
    `quota economica soggetta al limite del trattamento economico accessorio: euro ${euroVal(quotaEconomica)};`,
    `quota esclusa dal limite del trattamento economico accessorio: euro ${euroVal(quotaEsclusa)};`,
    `computo figurativo per il limite, esterno alle risorse economiche del Fondo: euro ${euroVal(quotaFigurativa)};`,
    `totale rilevante del comparto per il limite: euro ${euroVal(quotaSoggetta)};`,
  ]);
  p(
    'PRECISATO CHE',
    'le risorse residue degli esercizi precedenti, ove contabilizzate nella componente variabile, non sono ulteriormente sommate al totale del Fondo;'
  );
  p(
    'RICHIAMATI',
    'gli artt. 40 e 40-bis del D.Lgs. n. 165/2001, concernenti la contrattazione collettiva integrativa, i vincoli finanziari e i controlli sulla compatibilità dei relativi costi;'
  );
  p(
    'RICHIAMATA',
    'la circolare della Ragioneria generale dello Stato n. 25 del 19 luglio 2012, concernente gli schemi di relazione illustrativa e tecnico-finanziaria ai contratti integrativi;'
  );

  // Certificazione organo di revisione 2027
  const hasRev2027 = Boolean(
    metadata?.numVerbaleRevisori?.trim() ||
      metadata?.dataVerbaleRevisori?.trim() ||
      metadata?.opinionOutcome === 'FAVORABLE'
  );
  const stableOnlyConstitution =
    (variableGross ?? 0) === 0 && resources.length === 0 && (stableNet ?? stableGross ?? 0) > 0;
  const rev2027Num = textOr(metadata?.numVerbaleRevisori, '[NUMERO]');
  const rev2027Data = textOr(metadata?.dataVerbaleRevisori, '[DATA]');

  if (hasRev2027 && stableOnlyConstitution) {
    p(
      'DATO ATTO CHE',
      `l'organo di revisione economico-finanziaria ha effettuato le verifiche relative alla componente stabile del Fondo, come da certificazione n. ${rev2027Num} del ${rev2027Data}, e che le ulteriori verifiche saranno effettuate a seguito della quantificazione definitiva della componente variabile;`
    );
  } else if (hasRev2027) {
    p(
      'VISTA',
      `la certificazione dell'organo di revisione economico-finanziaria, acquisita al protocollo dell'Ente n. ${rev2027Num} del ${rev2027Data}, relativa alla costituzione del Fondo risorse decentrate dell'anno 2027 e al rispetto dei pertinenti vincoli finanziari;`
    );
  } else {
    p(
      'DATO ATTO CHE',
      "la presente determinazione e il relativo prospetto di costituzione saranno trasmessi all'organo di revisione economico-finanziaria per le verifiche di competenza, secondo la disciplina applicabile, ferma restando la certificazione della compatibilità dei costi della contrattazione integrativa prevista dall'art. 40-bis del D.Lgs. n. 165/2001;"
    );
  }

  p(
    'DATO ATTO CHE',
    'la costituzione del Fondo risorse decentrate sarà comunicata alla rappresentanza sindacale unitaria e alle organizzazioni sindacali territoriali titolari della contrattazione integrativa, secondo la disciplina delle relazioni sindacali prevista dal vigente CCNL;'
  );
  p(
    'RITENUTO',
    "di procedere, sulla base delle risultanze della predetta istruttoria, alla costituzione del Fondo risorse decentrate del personale non dirigente per l'anno 2027, secondo quanto analiticamente riportato nell'Allegato A alla presente determinazione;"
  );
  p(
    'ATTESTATA',
    "la regolarità e la correttezza dell'azione amministrativa ai sensi dell'art. 147-bis del D.Lgs. n. 267/2000, ove applicabile;"
  );
  p(
    'DATO ATTO',
    "dell'insussistenza di situazioni di conflitto di interessi, anche potenziale, in relazione all'adozione del presente provvedimento, ai sensi dell'art. 6-bis della legge n. 241/1990 e delle ulteriori disposizioni normative vigenti;"
  );
  p('VISTI,', "ove applicabili, gli artt. 107, 109, 147-bis, 151 e 183 del D.Lgs. n. 267/2000;");
  p('RITENUTA', "la propria competenza all'adozione del presente provvedimento;");

  // DETERMINA
  blocks.push({ type: 'subheading', text: 'DETERMINA' });
  p('DI RICHIAMARE', 'integralmente le premesse quale parte integrante e sostanziale del presente provvedimento;');
  p(
    'DI COSTITUIRE,',
    `ai sensi dell'art. 37 del CCNL del comparto Funzioni Locali del 28 ottobre 2026, il Fondo risorse decentrate del personale non dirigente per l'anno 2027, nell'importo complessivo di euro ${euroVal(totalFund)}, al lordo dipendente;`
  );
  p('DI DARE ATTO', 'che il Fondo risorse decentrate dell’anno 2027 risulta così articolato:');
  blocks.push({
    type: 'table',
    headers: ['Descrizione', 'Importo'],
    rows: [
      ['Componente stabile lorda', tableEuro(stableGross)],
      ['Decurtazioni della componente stabile', tableEuro(stableDeductions)],
      ['Componente stabile netta', tableEuro(stableNet)],
      ['Componente variabile lorda', tableEuro(variableGross)],
      ['Decurtazioni della componente variabile', tableEuro(variableDeductions)],
      [
        'Ulteriori risorse residue legittimamente riportabili, se non già ricomprese nella componente variabile',
        tableEuro(extraResidues),
      ],
      ['Componente variabile netta', tableEuro(variableNet)],
      ['TOTALE FONDO RISORSE DECENTRATE 2027', tableEuro(totalFund)],
    ],
  });

  p(
    'DI APPROVARE',
    "il prospetto analitico di costituzione del Fondo risorse decentrate del personale non dirigente per l'anno 2027, allegato alla presente determinazione sotto la lettera A – Prospetto di costituzione del Fondo risorse decentrate del personale non dirigente – Anno 2027, quale parte integrante e sostanziale del presente provvedimento;"
  );
  p(
    'DI DARE ATTO',
    "che nell'Allegato A sono distintamente individuate le fonti di finanziamento, le risorse stabili e variabili, le eventuali decurtazioni, le risorse soggette al limite del trattamento economico accessorio e quelle escluse dal medesimo;"
  );
  p(
    'DI DARE ATTO',
    `che la parte economica del Fondo soggetta al limite previsto dall'art. 23, comma 2, del D.Lgs. n. 75/2017 ammonta a euro ${euroVal(quotaEconomica)}, la quota esclusa a euro ${euroVal(quotaEsclusa)} e il computo figurativo, separato dalle risorse economiche, a euro ${euroVal(quotaFigurativa)}. Il totale rilevante del comparto è pari a euro ${euroVal(quotaSoggetta)};`
  );
  p(
    'DI DARE ATTO',
    `che il limite complessivo del trattamento economico accessorio applicabile all'Ente per l'anno 2027 ammonta a euro ${euroVal(limit2027)} e che le risorse complessivamente rilevanti ai fini del rispetto del medesimo limite ammontano a euro ${euroVal(allRelevantArt23)};`
  );
  p(
    'DI DARE ATTO',
    "che le risorse derivanti da specifiche disposizioni legislative o contrattuali conservano i rispettivi vincoli di destinazione e che l'erogazione dei relativi trattamenti economici è subordinata alla verifica della sussistenza dei presupposti previsti dalle singole discipline;"
  );
  p(
    'DI DARE ATTO',
    'che le risorse destinate alla retribuzione di posizione e di risultato degli incaricati di Elevata Qualificazione e quelle destinate alla corresponsione dei compensi per lavoro straordinario sono contabilizzate separatamente dal Fondo risorse decentrate, ferma restando la loro considerazione nella verifica dei vincoli complessivi del trattamento economico accessorio;'
  );
  p(
    'DI DARE ATTO',
    'che la presente costituzione non determina la distribuzione delle risorse tra i diversi istituti del trattamento economico accessorio, fatte salve le destinazioni obbligatorie previste dalla normativa e dalla contrattazione collettiva nazionale e gli specifici vincoli legislativi di destinazione;'
  );
  p(
    'DI DEMANDARE',
    "alla contrattazione collettiva integrativa la definizione delle destinazioni delle risorse disponibili nelle materie ad essa riservate, nel rispetto dell'art. 38 e delle ulteriori disposizioni del CCNL del 28 ottobre 2026;"
  );

  p(
    'DI DARE ATTO',
    'che il Fondo risorse decentrate trova copertura negli stanziamenti del bilancio di previsione finanziario 2027-2029, esercizio 2027, come di seguito individuati:'
  );
  blocks.push({
    type: 'table',
    headers: ['Descrizione della spesa', 'Capitolo', 'Importo'],
    rows: [
      ['Trattamento economico accessorio al lordo dipendente', '[CAPITOLO]', tableEuro(totalFund)],
      ["Oneri previdenziali e assistenziali a carico dell'Ente", '[CAPITOLO]', '€ [IMPORTO]'],
      ['IRAP', '[CAPITOLO]', '€ [IMPORTO]'],
      ['Ulteriori capitoli relativi a risorse con specifico vincolo di destinazione', '[CAPITOLO]', '€ [IMPORTO]'],
      ['TOTALE COMPLESSIVO A CARICO DEL BILANCIO', '', '€ [IMPORTO]'],
    ],
  });

  p(
    'DI DARE ATTO',
    'che la contabilizzazione delle risorse, la relativa imputazione temporale e l’assunzione delle obbligazioni di spesa saranno effettuate nel rispetto del D.Lgs. n. 118/2011 e dei pertinenti principi contabili applicati;'
  );

  // Natura determinazione (3 opzioni mutuamente esclusive)
  const definitiveReady =
    annual.costituzione2027?.adoption === 'adopted' &&
    uses.constituted &&
    art23.ready &&
    !art23.forecast &&
    !art23.isOverLimit;
  if (definitiveReady) {
    p(
      'DI DARE ATTO',
      'che la presente determinazione assume carattere definitivo, fatta salva la necessità di procedere a successive integrazioni o rettifiche derivanti da sopravvenute disposizioni normative, contrattuali o da ulteriori fatti gestionali rilevanti;'
    );
  } else if (stableOnlyConstitution) {
    p(
      'DI DARE ATTO',
      'che la presente determinazione costituisce la sola componente stabile del Fondo risorse decentrate dell’anno 2027 e che la componente variabile sarà determinata mediante successivo provvedimento;'
    );
  } else {
    p(
      'DI DARE ATTO',
      'che la presente determinazione assume carattere previsionale e sarà aggiornata mediante successivo provvedimento, a seguito della definitiva quantificazione delle risorse variabili, delle economie e degli ulteriori elementi rilevanti;'
    );
  }

  p(
    'DI TRASMETTERE',
    "la presente determinazione e il relativo Allegato A all'organo di revisione economico-finanziaria per gli adempimenti di competenza, ove non già effettuati;"
  );
  p(
    'DI TRASMETTERE',
    'copia della presente determinazione al presidente della delegazione trattante di parte datoriale, alla rappresentanza sindacale unitaria e alle organizzazioni sindacali territoriali titolari della contrattazione integrativa;'
  );
  p(
    'DI TRASMETTERE',
    'la presente determinazione al servizio finanziario e agli ulteriori uffici competenti per i conseguenti adempimenti;'
  );
  p(
    'DI PROVVEDERE',
    'agli obblighi di pubblicazione del presente provvedimento e dei relativi allegati, secondo la normativa vigente in materia di pubblicità legale e trasparenza amministrativa;'
  );
  p(
    'DI DARE ATTO',
    "che la presente determinazione acquista efficacia secondo le disposizioni legislative e regolamentari applicabili all'Ente, previa acquisizione del visto di regolarità contabile attestante la copertura finanziaria, ove previsto."
  );

  let draftBanner: string | undefined;
  if (art23.isOverLimit) {
    draftBanner = `ATTENZIONE — BOZZA ISTRUTTORIA: rilevato superamento del limite Art. 23, c. 2, D.Lgs. 75/2017 per euro ${euroVal(Math.abs(check?.delta ?? 0))}. Ricondurre le risorse al limite prima dell'adozione.`;
  } else if (!definitiveReady) {
    draftBanner =
      "BOZZA IN ISTRUTTORIA — Verificare e completare eventuali importi non ancora determinati e i campi segnaposto tra parentesi quadre prima della sottoscrizione definitiva.";
  }

  const baseDoc: Omit<Determina2027Document, 'remainingPlaceholders'> = {
    entityHeader,
    sectorHeader,
    titleLine,
    objectLine,
    authorityLine,
    blocks,
    signaturePlaceDate: `[LUOGO], ${detDate}`,
    signatureRole: 'IL DIRIGENTE / RESPONSABILE DEL SERVIZIO',
    signatureName: textOr(metadata?.firmaDigitale, '[NOME E COGNOME]'),
    digitalSignatureNote:
      'Documento sottoscritto digitalmente ai sensi del D.Lgs. n. 82/2005 e successive modificazioni e integrazioni.',
    allegatiTitle: 'ALLEGATI',
    allegatiItems: [
      'Allegato A – Prospetto di costituzione del Fondo risorse decentrate del personale non dirigente – Anno 2027.',
    ],
    draftBanner,
  };

  return {
    ...baseDoc,
    remainingPlaceholders: collectPlaceholders(baseDoc),
  };
}

export function renderDetermina2027Text(doc: Determina2027Document): string {
  const lines: string[] = [];
  if (doc.draftBanner) {
    lines.push(doc.draftBanner, '');
  }
  lines.push(
    doc.entityHeader,
    doc.sectorHeader,
    '',
    doc.titleLine,
    '',
    doc.objectLine,
    '',
    doc.authorityLine,
    ''
  );

  for (const block of doc.blocks) {
    if (block.type === 'subheading' && block.text) {
      lines.push('', block.text, '');
    } else if (block.type === 'paragraph') {
      const joined = block.leadBold
        ? block.text
          ? `${block.leadBold} ${block.text}`
          : block.leadBold
        : block.text ?? '';
      if (joined) lines.push(joined, '');
    } else if (block.type === 'bullets' && block.items?.length) {
      for (const item of block.items) lines.push(`- ${item}`);
      lines.push('');
    } else if (block.type === 'table' && block.headers?.length && block.rows?.length) {
      lines.push(block.headers.join(' | '));
      lines.push(block.headers.map(() => '---').join(' | '));
      for (const row of block.rows) lines.push(row.join(' | '));
      lines.push('');
    }
  }

  lines.push(
    doc.signaturePlaceDate,
    doc.signatureRole,
    doc.signatureName,
    doc.digitalSignatureNote,
    '',
    '---',
    '',
    doc.allegatiTitle,
    ...doc.allegatiItems,
    ''
  );

  return lines.join('\r\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderDetermina2027WordHtml(
  doc: Determina2027Document,
  allegatoASections: DocumentSection2027[],
  displayCell: (v: string | number | undefined) => string
): string {
  const blockHtml: string[] = [];

  for (const block of doc.blocks) {
    if (block.type === 'subheading' && block.text) {
      blockHtml.push(`<h2>${escapeHtml(block.text)}</h2>`);
    } else if (block.type === 'paragraph') {
      const lead = block.leadBold ? `<strong>${escapeHtml(block.leadBold)}</strong>` : '';
      const body = block.text ? escapeHtml(block.text) : '';
      blockHtml.push(`<p>${lead}${lead && body ? ' ' : ''}${body}</p>`);
    } else if (block.type === 'bullets' && block.items?.length) {
      blockHtml.push(
        `<ul>${block.items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
      );
    } else if (block.type === 'table' && block.headers?.length && block.rows?.length) {
      const thead = `<tr>${block.headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr>`;
      const tbody = block.rows
        .map(row => {
          const isTotal = row[0].startsWith('TOTALE') || row[0].includes('netta');
          return `<tr${isTotal ? ' class="total-row"' : ''}>${row
            .map((cell, idx) => `<td${idx === row.length - 1 ? ' class="num"' : ''}>${escapeHtml(cell)}</td>`)
            .join('')}</tr>`;
        })
        .join('');
      blockHtml.push(`<table><thead>${thead}</thead><tbody>${tbody}</tbody></table>`);
    }
  }

  const allegatoHtml = allegatoASections
    .filter(sec => sec.rows.length > 0)
    .map(sec => {
      const head = `<tr>${sec.headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr>`;
      const rows = sec.rows
        .map(
          row =>
            `<tr>${row
              .map((cell, idx) => {
                const text = displayCell(cell);
                const isNum = typeof cell === 'number' || idx > 0;
                return `<td${isNum && typeof cell === 'number' ? ' class="num"' : ''}>${escapeHtml(text)}</td>`;
              })
              .join('')}</tr>`
        )
        .join('');
      return `<h3>${escapeHtml(sec.title)}</h3><table><thead>${head}</thead><tbody>${rows}</tbody></table>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="it">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(doc.titleLine)}</title>
  <style>
    @page { size: A4; margin: 2.2cm 2cm; }
    body { font-family: "Times New Roman", Georgia, serif; font-size: 11pt; line-height: 1.42; color: #111827; }
    h1 { font-size: 13pt; text-align: center; margin: 0 0 4pt 0; text-transform: uppercase; }
    .sector { font-size: 11pt; font-weight: bold; text-align: center; margin: 0 0 12pt 0; }
    .det-title { font-size: 12pt; font-weight: bold; text-align: center; margin: 0 0 12pt 0; }
    .oggetto { font-weight: bold; margin: 0 0 14pt 0; text-align: justify; }
    .authority { font-size: 11pt; font-weight: bold; text-align: center; margin: 12pt 0 10pt 0; }
    h2 { font-size: 12pt; font-weight: bold; text-align: center; margin: 18pt 0 10pt 0; letter-spacing: 0.5pt; }
    h3 { font-size: 11pt; font-weight: bold; margin: 14pt 0 6pt 0; }
    p { margin: 0 0 7pt 0; text-align: justify; }
    ul { margin: 2pt 0 9pt 18pt; padding: 0; }
    li { margin: 0 0 4pt 0; text-align: justify; }
    table { width: 100%; border-collapse: collapse; margin: 8pt 0 12pt 0; font-size: 10pt; }
    th, td { border: 1px solid #374151; padding: 5pt 7pt; vertical-align: top; }
    th { background: #f3f4f6; font-weight: bold; text-align: left; }
    td.num { text-align: right; white-space: nowrap; }
    tr.total-row td { font-weight: bold; background: #f9fafb; }
    .signature { margin-top: 22pt; }
    .digital { font-size: 9.5pt; font-style: italic; color: #374151; margin-top: 8pt; }
    .draft-box { border: 1px solid #b45309; background: #fffbeb; color: #78350f; padding: 7pt 10pt; margin-bottom: 12pt; font-size: 9.5pt; }
    .page-break { page-break-before: always; }
  </style>
</head>
<body>
  ${doc.draftBanner ? `<div class="draft-box">${escapeHtml(doc.draftBanner)}</div>` : ''}
  <h1>${escapeHtml(doc.entityHeader)}</h1>
  <p class="sector">${escapeHtml(doc.sectorHeader)}</p>
  <p class="det-title">${escapeHtml(doc.titleLine)}</p>
  <p class="oggetto">${escapeHtml(doc.objectLine)}</p>
  <p class="authority">${escapeHtml(doc.authorityLine)}</p>
  ${blockHtml.join('\n  ')}
  <div class="signature">
    <p>${escapeHtml(doc.signaturePlaceDate)}</p>
    <p><strong>${escapeHtml(doc.signatureRole)}</strong></p>
    <p><strong>${escapeHtml(doc.signatureName)}</strong></p>
    <p class="digital">${escapeHtml(doc.digitalSignatureNote)}</p>
  </div>
  <hr />
  <p><strong>${escapeHtml(doc.allegatiTitle)}</strong></p>
  <p>${doc.allegatiItems.map(escapeHtml).join('<br />')}</p>
  ${allegatoHtml ? `<div class="page-break"></div><h2>Allegato A – Prospetto di costituzione del Fondo risorse decentrate – Anno 2027</h2>${allegatoHtml}` : ''}
</body>
</html>`;
}
