import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { buildRelazioneIllustrativa2027 } from '../../documents/relazioneIllustrativa2027';
import { describe, expect, it } from 'vitest';
import { normalizeInput } from '../../../application/input/inputNormalizer';
import type { FundData, NormativeData } from '../../../domain';
import { createEmptyFundData } from '../../../domain/emptyFund';
import { FundDataSchema } from '../../../schemas/fundDataSchemas';
import { TipologiaEnte } from '../../../domain/enums';
import { overtimeFadKeys } from '../../../domain/overtime2027';
import { calculateFundCompletely } from '../../../logic/calculation/fundEngine';
import { presentFundDossier2027 } from '../../../presenters/fundDocuments2027';
import { buildDocuments2027Pdf, document2027Text } from '../../documents/fundDocuments2027';
import {
  buildDeterminaCostituzione2027,
  renderDetermina2027Text,
  renderDetermina2027WordHtml,
} from '../determinaCostituzione2027';

const normative = JSON.parse(readFileSync('public/normativa.json', 'utf8')) as NormativeData;

function buildCantello2027Fixture() {
  const fund = createEmptyFundData(2027, 'Comune di Cantello');
  const absent = { absent: true, source: 'Ricognizione Cantello 2027', confirmed: true };
  fund.annualData.tipologiaEnte = TipologiaEnte.COMUNE;
  fund.annualData.entityClassification = {
    entityType: 'COMUNE',
    territorialContext: 'ORDINARY_REGIME',
  };
  fund.annualData.numeroAbitanti = 4800;
  fund.annualData.hasDirigenza = false;

  fund.historicalData = {
    ...fund.historicalData,
    manualPersonalFundLimit2016: 127528.68,
    quadroStorico2016: {
      scope: 'entity',
      perimeter: 'Comparto, EQ, Straordinario 2016',
      source: 'Relazione TF 2026 Modulo 1 riga 44',
    },
    fondoPersonaleNonDirEQ2018_Art23: 36871.16,
    fondoEQ2018_Art23: 50037.16,
  };
  fund.annualData.art33ManualDecision = 'APPLY';
  fund.annualData.isArt23FteManualMode = true;
  fund.annualData.manualDipendentiEquivalenti2018 = 13;
  fund.annualData.manualDipendentiEquivalentiAnnoRif = 16;
  fund.annualData.art33Evidence = {
    perimeter: 'Personale non dirigente e EQ',
    staff2027Period: 'Previsione 2027',
    staff2027Kind: 'actual',
    staff2027Source: 'PIAO 2026-2028',
  };
  fund.annualData.aperturaFondo2027 = {
    source: 'external',
    stableAmount: 67115.09,
    actsVerified: true,
    area: 'employees',
    outcome: 'favorable',
    determination: 'Det. R.G. n. 178 del 19/05/2026',
    review: 'Parere n. 12 del 26/05/2026',
    confirmed: true,
    compartment60: { actAmount: 2054.16, included: 2054.16 },
  };
  fund.annualData.risorseStabili2027 = {
    baseExcludedBreakdown: {
      incr8320: 1248,
      diff2018: 1144.07,
      incr8450: 1352.5,
      diff2022: 1742.85,
      diffB3D3: 1134.86,
      incr014Ms2021: 666.05,
      dl25UpTo2026: 20000,
    },
    baseSubject: 39826.76,
    census: 16,
    ripartoStatus: 'nonRecipient',
    rows: {
      a: { included: 0, confirmed: true },
      c: { included: 0, confirmed: true },
      d: { absent: true, source: 'Capacità residua non utilizzata nel 2027', confirmed: true },
      e: absent,
      f: absent,
      g: absent,
    },
  };
  fund.annualData.dl25 = {
    priorCumulativeApplied: 20000,
    instruction2027: { decision: 'NOT_EXERCISED', confirmed: true },
  };
  fund.annualData.fondoLavoroStraordinario = 4692.82;
  fund.annualData.quadroRisorse2027 = {
    overtimeExcluded: 0,
    secretaryMode: 'entity',
    evidence: {
      dipendente: { confirmed: true },
      eq: { confirmed: true },
      segretario: { confirmed: true },
      straordinario: { confirmed: true },
    },
  };
  fund.annualData.straordinario2027 = {
    stable: { consolidated: false, ordinaryNet: false, confirmed: true },
    savings: { origin: 2026, used: 0, confirmed: true },
  };
  fund.fondoAccessorioDipendenteData = {
    st_art60c2_CCNL2026_decurtazioneIndennitaComparto: 2054.16,
    vn_art15c1m_art67c3e_risparmiStraordinario: 0,
    [overtimeFadKeys.stable]: 0,
  };
  fund.annualData.costituzione2027 = {
    adoption: 'adopted',
    constitutiveAct: 'Determinazione in corso di adozione',
    enactedTotal: 80417.42,
    split2018: { amount: 0, confirmed: true },
    split2021: { amount: 0, confirmed: true },
    resources: [
      {
        id: 'c-12',
        kind: 'a',
        amount: 5123.77,
        amountStatus: 'allocated',
        title: 'Integrazione facoltativa fino a 1,2% MS 1997',
        act: 'Delibera G.C. n. 45 del 12/03/2027',
        confirmed: true,
      },
      {
        id: 'c-45',
        kind: 'e',
        statutoryCode: 'art45_dlgs36_2023',
        amount: 5000,
        amountStatus: 'allocated',
        title: 'Incentivi funzioni tecniche art. 45 D.Lgs. 36/2023',
        destination: 'Personale tecnico',
        duration: '2027',
        treatment: 'EXCLUDED',
        confirmed: true,
      },
      {
        id: 'c-imutari',
        kind: 'e',
        statutoryCode: 'art1c1091_l145_2018',
        amount: 2000,
        amountStatus: 'allocated',
        title: 'Recupero evasione IMU/TARI art. 1 c. 1091 L. 145/2018',
        destination: 'Personale tributi',
        duration: '2027',
        treatment: 'EXCLUDED',
        confirmed: true,
      },
    ],
    reductions: [
      {
        id: 'cut-stab',
        code: 'D.01',
        target: 'ART37_BASE_SUBJECT',
        amount: 971.44,
        absorbed: 0,
        title: 'Altre decurtazioni consolidate di parte stabile',
        confirmed: true,
      },
    ],
  };
  fund.annualData.utilizzi2027 = { residuesReview: 'Nessuna economia da esercizi precedenti' };
  fund.fondoElevateQualificazioniData = {
    ris_fondoPO2017: 67761,
    st_art16c2_retribuzionePosizione: 57596.85,
    va_art16c3_retribuzioneRisultato: 10164.15,
  };
  fund.fondoSegretarioComunaleData = {
    st_art60c1_CCNL2024_retribuzionePosizioneClassi: 14796.8,
    va_art61c2_CCNL2024_retribuzioneRisultato10: 9800,
    segretarioDerogaMode: 'ordinario',
  };
  fund.annualData.documentMetadata = {
    numDeliberaGc: '45',
    dataDeliberaGc: '12/03/2027',
  };
  return fund;
}

describe('Determina di costituzione del Fondo 2027 — compilazione automatica e clausole condizionali', () => {
  it('popola il caso reale Comune di Cantello 2027 escludendo le opzioni non pertinenti e mantenendo i segnaposto mancanti', () => {
    const fund = buildCantello2027Fixture();
    const result = calculateFundCompletely(normalizeInput(fund), normative);
    const doc = buildDeterminaCostituzione2027(fund, result, 'Comune di Cantello');
    const text = renderDetermina2027Text(doc);

    expect(doc.entityHeader).toBe('COMUNE DI CANTELLO');
    // Nessun marcatore di opzione/schema residuo nel testo finale
    expect(text).not.toMatch(/\[OPZIONE|\[SOTTO-OPZIONE|\[CLAUSOLE/);

    // Opzioni selezionate correttamente per Cantello 2027
    expect(text).toContain("l'Ente è privo di posizioni dirigenziali");
    expect(text).not.toContain("l'Ente è dotato di posizioni dirigenziali");
    expect(text).toContain("l'art. 33, comma 2, del D.L. n. 34/2019, nonché il relativo decreto ministeriale attuativo del 17 marzo 2020");
    expect(text).toContain('ammontano a euro 86.908,32');
    expect(text).toContain('complessivi euro 127.528,68');
    expect(text).toContain('n. 178 del 19/05/2026');
    expect(text).toContain('n. 12 del 26/05/2026');
    expect(text).toContain('amministrativa non vengono autorizzati ulteriori incrementi per l\'anno 2027'.replace('amministrativa ', ''));
    expect(text).toContain('non risultano economie disponibili relative alle risorse destinate al lavoro straordinario');
    expect(text).toContain("l'art. 45 del D.Lgs. n. 36/2023");
    expect(text).toContain('euro 5.000,00');
    expect(text).toContain('art. 1, comma 1091, della legge n. 145/2018');
    expect(text).toContain('euro 2.000,00');
    // Esclude le clausole ex lege non utilizzate (es. avvocatura, ISTAT, Codice della strada)
    expect(text).not.toContain("avvocatura interna");
    expect(text).not.toContain('rilevazioni statistiche');
    expect(text).not.toContain('Codice della strada');
    // Importi riepilogo Fondo Cantello
    expect(text).toContain('euro 80.417,42');
    // Verifica limite Art. 23 rispettato e regime spesa personale ex D.L. 34/2019
    expect(text).toContain('risulta rispettato il limite complessivo');
    expect(text).toContain('D.L. n. 144/2026');

    // Segnaposto mancanti ancora presenti per la compilazione prima della firma
    expect(text).toContain('[SETTORE / AREA / SERVIZIO COMPETENTE]');
    expect(text).toContain('DETERMINAZIONE N. [NUMERO] DEL [DATA]');
    expect(text).toContain('[CAPITOLO]');
    expect(text).toContain('[LUOGO], [DATA]');
    expect(text).toContain('[NOME E COGNOME]');
    expect(doc.remainingPlaceholders).toContain('[CAPITOLO]');
    expect(doc.remainingPlaceholders).toContain('[NOME E COGNOME]');
  });

  it('attiva i rami opposti per Ente con dirigenza, D.L. 25/2025 applicato con quota EQ, 0,22% e economie straordinario accertate', () => {
    const fund = createEmptyFundData(2027, 'Comune di Test Dirigenza');
    const absent = { absent: true, source: 'Ricognizione', confirmed: true };
    fund.annualData.tipologiaEnte = TipologiaEnte.COMUNE;
    fund.annualData.entityClassification = { entityType: 'COMUNE', territorialContext: 'ORDINARY_REGIME' };
    fund.annualData.hasDirigenza = true;
    fund.historicalData.manualPersonalFundLimit2016 = 500000;
    fund.historicalData.fondoPersonaleNonDirEQ2018_Art23 = 200000;
    fund.historicalData.fondoEQ2018_Art23 = 50000;
    fund.annualData.art33ManualDecision = 'APPLY';
    fund.annualData.isArt23FteManualMode = true;
    fund.annualData.manualDipendentiEquivalenti2018 = 50;
    fund.annualData.manualDipendentiEquivalentiAnnoRif = 55;
    fund.annualData.art33Evidence = { perimeter: 'Personale', staff2027Period: '2027', staff2027Kind: 'actual' };
    fund.annualData.aperturaFondo2027 = {
      source: 'external',
      stableAmount: 180000,
      actsVerified: true,
      area: 'employees',
      outcome: 'favorable',
      confirmed: true,
    };
    fund.annualData.dl25 = {
      stipendiTabellari2023NonDirigenti: 1000000,
      fondoStabile2025Certificato: 250000,
      budgetEq2025: 50000,
      priorCumulativeApplied: 20000,
      instruction2027: {
        decision: 'ADDITIONAL',
        confirmed: true,
        spendingLimit: 1200000,
        spendingAfter: 1100000,
        budgetVerified: true,
        budgetReview: 'Verbale n. 8 del 10/02/2027',
      },
    };
    fund.annualData.risorseStabili2027 = {
      baseSubject: 160000,
      ripartoStatus: 'nonRecipient',
      rows: { a: absent, c: absent, d: { absent: false, confirmed: true, source: 'Delibera G.C. n. 9 del 05/02/2027' }, e: absent, f: absent, g: absent },
    };
    fund.fondoAccessorioDipendenteData = {
      st_incrementoDL25_2025: 15000,
      vn_art15c1m_art67c3e_risparmiStraordinario: 1200,
      [overtimeFadKeys.stable]: 0,
    };
    fund.fondoElevateQualificazioniData = { va_dl25_2025_armonizzazione: 5000 };
    fund.annualData.fondoLavoroStraordinario = 8000;
    fund.annualData.straordinario2027 = {
      stable: { consolidated: false, ordinaryNet: false, confirmed: true },
      savings: { origin: 2026, used: 0, confirmed: true },
    };
    fund.annualData.costituzione2027 = {
      split2018: { salary: 900000, staffBase: 160000, eqBase: 40000, amount: 1980, confirmed: true },
      split2021: { amount: 0, confirmed: true },
      resources: [],
      reductions: [{ id: 'd3', code: 'D.03', amount: 3000, absorbed: 0, confirmed: true }],
    };
    fund.annualData.ccnl2024 = { monteSalari2021: 1000000 };
    fund.annualData.ccnlRecovery = { fondoRisorseDecentrate2024: 180000, risorseEQ2024: 45000 };
    fund.annualData.documentMetadata = {
      numeroDetermina: '99',
      dataDetermina: '15/04/2027',
      numDeliberaGc: '9',
      dataDeliberaGc: '05/02/2027',
      numVerbaleRevisori: '15',
      dataVerbaleRevisori: '20/04/2027',
      opinionOutcome: 'FAVORABLE',
      firmaDigitale: 'Dott. Mario Rossi',
    };

    const result = calculateFundCompletely(normalizeInput(fund), normative);
    const doc = buildDeterminaCostituzione2027(fund, result, 'Comune di Test Dirigenza');
    const text = renderDetermina2027Text(doc);

    expect(text).toContain("l'Ente è dotato di posizioni dirigenziali");
    expect(text).toContain('DETERMINAZIONE N. 99 DEL 15/04/2027');
    expect(text).toContain('prot. n. 175706 del 27 giugno 2025');
    expect(text).toContain('48% della predetta spesa ammonta a euro 480.000,00');
    expect(text).toContain('destinata alle risorse per la retribuzione di posizione e di risultato degli incaricati di Elevata Qualificazione');
    expect(text).toContain('euro 5.000,00');
    expect(text).toContain('0,22% del monte salari dell\'anno 2018');
    expect(text).toContain('lavoro straordinario dell\'anno 2026 ammontano a euro 1.200,00');
    expect(text).toContain('opere'.replace('opere', 'operare una decurtazione delle risorse soggette al limite'));
    expect(text).toContain('Dott. Mario Rossi');
  });

  it('distinguishes RIA, additional reductions and the figurative quota', () => {
    const fund = buildCantello2027Fixture();
    fund.annualData.risorseStabili2027!.rows!.e = { included: 0, confirmed: true };
    fund.annualData.risorseStabili2027!.cessations = [{ id: 'test', reference: 'Cessazione', year: 2026, ria: 100, personal: 0, thirteenth: 100 }];
    fund.annualData.costituzione2027!.reductions!.push({ id: 'cut-var', target: 'ART37_VAR:c-12', amount: 1000, absorbed: 0, title: 'Rettifica', reason: 'Riduzione stanziamento', confirmed: true });
    const result = calculateFundCompletely(normalizeInput(fund), normative);
    const text = renderDetermina2027Text(buildDeterminaCostituzione2027(fund, result, 'Comune di Cantello'));
    expect(text).toContain('quote di RIA e assegni ad personam del personale cessato nel 2026');
    expect(text).not.toContain('in conseguenza del trasferimento di personale o funzioni da parte di [ENTE]');
    expect(text).toContain('Riduzione stanziamento');
    expect(text).not.toContain('non ricorrono ulteriori fattispecie di decurtazione');
    expect(text).toContain('computo figurativo per il limite, esterno alle risorse economiche del Fondo');
    expect(result.compliance.checks.find(c => c.id === 'limite_022_ms2021_complessivo')?.isCompliant).toBe(true);
    fund.annualData.costituzione2027!.split2021 = { amount: 0, confirmed: false };
    const unconfirmed = calculateFundCompletely(normalizeInput(fund), normative);
    expect(unconfirmed.compliance.checks.find(c => c.id === 'limite_022_ms2021_complessivo')?.isCompliant).toBe(false);
  });

  it.each([undefined, true, false])('requires explicit ordinary status for positive 2027 allocation (%s)', deficit => {
    const fund = buildCantello2027Fixture();
    fund.annualData.ccnl2024 = { monteSalari2021: 1000000 };
    fund.annualData.ccnlRecovery = { fondoRisorseDecentrate2024: 180000, risorseEQ2024: 45000 };
    fund.annualData.costituzione2027!.split2021 = { amount: 1000, confirmed: true };
    fund.annualData.isEnteStrutturalmenteDeficitario = deficit;
    const result = calculateFundCompletely(normalizeInput(fund), normative);
    expect(result.compliance.checks.find(c => c.id === 'limite_022_ms2021_complessivo')?.isCompliant).toBe(deficit === false);
  });

  it('preserves the adopted act in the revision history through schema parsing and input normalization', () => {
    const fund = buildCantello2027Fixture();
    const previous = { act: 'Determina 14/2027', total: 80417.42, reason: 'Rettifica stanziamento', openedAt: '2027-05-01T10:00:00Z', numeroDetermina: '14', dataDetermina: '2027-04-15' };
    fund.annualData.costituzione2027!.revisionHistory = [previous];
    const parsed = FundDataSchema.parse(JSON.parse(JSON.stringify(fund)));
    expect(parsed.annualData.costituzione2027?.revisionHistory).toEqual([previous]);
    expect(normalizeInput(parsed as FundData).annualData.costituzione2027?.revisionHistory).toEqual([previous]);
  });

  it('builds the editable RGS draft even with incomplete data and removes all template tokens', async () => {
    const fund = createEmptyFundData(2027, 'Comune di Test');
    const template = readFileSync('src/services/templates/relazioneIllustrativa2027.docx');
    const data = template.buffer.slice(template.byteOffset, template.byteOffset + template.byteLength) as ArrayBuffer;
    const blob = await buildRelazioneIllustrativa2027(fund, null, 'Comune di Test', data);
    const bytes = typeof blob.arrayBuffer === 'function' ? await blob.arrayBuffer() : await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(blob);
    });
    const zip = await JSZip.loadAsync(new Uint8Array(bytes));
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('Comune di Test');
    expect(xml).toContain('BOZZA DA COMPLETARE');
    expect(xml).toContain('Modulo III');
    expect(xml).toContain('Modulo IV');
    expect(xml).toContain('[DA ACQUISIRE]');
    expect(xml).not.toMatch(/{{[A-Z0-9_]+}}/);
  });

  it('genera output coerenti per TXT, Word HTML e PDF su Unione di Comuni senza ulteriori decurtazioni', () => {
    const fund = createEmptyFundData(2027, 'Unione dei Comuni Valceresio');
    fund.annualData.tipologiaEnte = TipologiaEnte.UNIONE_COMUNI;
    fund.annualData.entityClassification = { entityType: 'UNIONE_COMUNI', territorialContext: 'ORDINARY_REGIME' };
    fund.annualData.hasDirigenza = false;

    const dossier = presentFundDossier2027(fund, null, 'Unione dei Comuni Valceresio');
    const det = dossier.DETERMINA.determina2027!;
    const txt = document2027Text(dossier.DETERMINA);
    const wordHtml = renderDetermina2027WordHtml(det, dossier.DETERMINA.sections, v => String(v ?? 'Da acquisire'));
    const pdfDoc = buildDocuments2027Pdf([dossier.DETERMINA], true);

    expect(txt).toContain('Unione di Comuni');
    expect(txt).toContain('art. 1, comma 562, della legge n. 296/2006');
    expect(txt).toContain("non rientra nell'ambito soggettivo di applicazione delle disposizioni concernenti l'adeguamento");
    expect(txt).toContain('non ricorrono ulteriori fattispecie di decurtazione');
    expect(wordHtml).toContain('Allegato A');
    expect(wordHtml).toContain('UNIONE DEI COMUNI VALCERESIO');
    expect(pdfDoc.getNumberOfPages()).toBeGreaterThanOrEqual(3);
  });
});
