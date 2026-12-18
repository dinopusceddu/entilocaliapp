import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normalizeInput } from '../../../application/input/inputNormalizer';
import type { NormativeData } from '../../../domain';
import { createEmptyFundData } from '../../../domain/emptyFund';
import { TipologiaEnte } from '../../../domain/enums';
import { overtimeFadKeys } from '../../../domain/overtime2027';
import { calculateFundCompletely } from '../fundEngine';
import { validateFundData } from '../../validation';

const normative = JSON.parse(readFileSync('public/normativa.json', 'utf8')) as NormativeData;

describe('Audit caso reale 2027 — Comune di Cantello (proiezione da Determina 178/2026 e Relazione TF 2026)', () => {
  it('quadra al centesimo Parte stabile, Art. 60 figurativo, CCNL 28.10.2026, Variabili, Decurtazioni, EQ, Segretario e Limite Art. 23', () => {
    const fund = createEmptyFundData(2027, 'Comune di Cantello');
    const absent = { absent: true, source: 'Ricognizione Cantello 2027', confirmed: true };

    fund.annualData.tipologiaEnte = TipologiaEnte.COMUNE;
    fund.annualData.entityClassification = {
      entityType: 'COMUNE',
      territorialContext: 'ORDINARY_REGIME',
    };
    fund.annualData.numeroAbitanti = 4800;
    fund.annualData.hasDirigenza = false;

    // 1. Quadro storico 2016 + Adeguamento Art. 33 D.L. 34/2019 (da Relazione TF Cantello 2026 Modulo 1)
    fund.historicalData = {
      ...fund.historicalData,
      manualPersonalFundLimit2016: 127528.68,
      quadroStorico2016: {
        scope: 'entity',
        perimeter: 'Comparto, EQ, Straordinario 2016 (Det. 178/2026 e Relazione TF)',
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
      perimeter: 'Personale non dirigente e EQ in servizio',
      staff2027Period: 'Previsione 2027 da PIAO',
      staff2027Kind: 'forecast',
      fundSource: 'Relazione TF Modulo 1',
      staff2018Source: 'Conto annuale 2018',
      staff2027Source: 'PIAO 2026-2028',
    };

    // 2. Apertura Parte stabile certificata 2026 + Scorporo Art. 60 recepito
    fund.annualData.aperturaFondo2027 = {
      source: 'external',
      stableAmount: 67115.09,
      actsVerified: true,
      area: 'employees',
      outcome: 'favorable',
      determination: 'Det. R.G. n. 178 del 19/05/2026',
      review: 'Parere Revisore dei Conti 2026',
      confirmed: true,
      compartment60: {
        actAmount: 2054.16,
        included: 2054.16,
      },
    };

    // 3. Stabile 2027: riparto voci escluse nell'Importo Unico Consolidato + incrementi CCNL 28.10.2026
    // Somma voci escluse nel consolidato 2026: 1248 + 1144.07 + 1742.85 + 1134.86 + 1352.50 + 666.05 + 20000 = 27.288,33
    // Quota consolidata soggetta = 67.115,09 - 27.288,33 = 39.826,76
    fund.annualData.risorseStabili2027 = {
      baseExcludedBreakdown: {
        incr8320: 1248.0,
        diff2018: 1144.07,
        incr8450: 1352.5,
        diff2022: 1742.85,
        diffB3D3: 1134.86,
        incr014Ms2021: 666.05,
        dl25UpTo2026: 20000.0,
      },
      baseSubject: 39826.76,
      census: 16,
      ripartoStatus: 'nonRecipient',
      rows: {
        a: { included: 0, confirmed: true }, // 16 * 52 = 832,00
        c: { included: 0, confirmed: true }, // 16 * 164,75 * 50% = 1.318,00
        d: absent, // Nessun ulteriore stanziamento DL 25 nel 2027 rispetto ai 20.000 già consolidati
        e: absent,
        f: absent,
        g: absent,
      },
    };

    // 4. Straordinario 2027 (Det. 35/2026 confermata) + risparmi 2026 a zero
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

    // 5. Variabili e Decurtazioni 2027
    fund.annualData.costituzione2027 = {
      split2018: { amount: 0, confirmed: true },
      split2021: { amount: 0, confirmed: true },
      resources: [
        {
          id: 'c-12',
          kind: 'a',
          amount: 5123.77,
          amountStatus: 'allocated',
          title: 'Integrazione facoltativa fino a 1,2% MS 1997 (art. 37 c. 3/art. 79 c. 2 lett. b)',
          confirmed: true,
        },
        {
          id: 'c-45',
          kind: 'e',
          statutoryCode: 'art45_dlgs36_2023',
          amount: 5000.0,
          amountStatus: 'allocated',
          title: 'Incentivi funzioni tecniche art. 45 D.Lgs. 36/2023',
          destination: 'Personale dipendente per incentivi funzioni tecniche (escluso art. 23 c. 2)',
          duration: '2027',
          treatment: 'EXCLUDED',
          confirmed: true,
        },
        {
          id: 'c-imutari',
          kind: 'e',
          statutoryCode: 'art1c1091_l145_2018',
          amount: 2000.0,
          amountStatus: 'allocated',
          title: 'Recupero evasione IMU/TARI art. 1 c. 1091 L. 145/2018',
          destination: 'Personale ufficio tributi per recupero evasione IMU/TARI (escluso art. 23 c. 2)',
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
          reason: 'Riduzione come da prospetto Cantello 2026',
          confirmed: true,
        },
      ],
    };

    // 6. Altre componenti dell'Ente: EQ (posizione + risultato >= 15%) + Segretario (in regime ordinario 2027 post scadenza D.L. 44/2023 al 31.12.2026)
    fund.fondoElevateQualificazioniData = {
      ris_fondoPO2017: 67761.0,
      st_art16c2_retribuzionePosizione: 57596.85,
      va_art16c3_retribuzioneRisultato: 10164.15,
    };
    fund.fondoSegretarioComunaleData = {
      st_art60c1_CCNL2024_retribuzionePosizioneClassi: 14796.8,
      va_art61c2_CCNL2024_retribuzioneRisultato10: 9800.0,
      segretarioDerogaMode: 'ordinario',
    };

    expect(validateFundData(fund)).toEqual({});
    const result = calculateFundCompletely(normalizeInput(fund), normative);

    // Parte stabile 2027 dopo la decurtazione D.01 (-971,44 su ART37_BASE_SUBJECT) = 67.115,09 + 832,00 (a) + 1.318,00 (c) - 971,44 = 68.293,65
    expect(result.canonicalFund.verifiedStableTotal).toBe(68293.65);
    expect(result.canonicalFund.missingPrerequisites).toEqual([]);
    expect(result.compliance.art23c2.missingPrerequisites).toEqual([]);
    expect(result.canonicalFund.entries.filter(e => e.status !== 'VALID')).toEqual([]);
    // Risorse variabili lorde = 5.123,77 + 5.000 + 2.000 = 12.123,77 -> Totale Fondo netto = 68.293,65 + 12.123,77 = 80.417,42
    expect(result.canonicalFund.status).toBe('VALID');
    expect(result.canonicalFund.total).toBe(80417.42);

    // Quote rilevanti Art. 23, c. 2:
    // - Dipendenti rilevante: 39.826,76 (stabile sogg.) + 5.123,77 (1,2%) - 971,44 (D.01) + 2.054,16 (figurativo Art. 60) = 46.033,25
    // - EQ rilevante: 67.761,00
    // - Straordinario rilevante: 4.692,82
    // - Segretario rilevante (regime ordinario 2027): 14.796,80 + 9.800,00 = 24.596,80
    // Totale soggetto ente = 46.033,25 + 67.761,00 + 4.692,82 + 24.596,80 = 143.083,87
    expect(result.compliance.art23c2.valoreSoggetto).toBe(143083.87);

    // Limite Art. 23 applicabile = 127.528,68 + Art. 33 ((36871.16 + 50037.16) / 13 * 3 = 20055.77) = 147.584,45
    expect(result.compliance.art23c2.limite).toBe(147584.45);
    expect(result.compliance.art23c2.status).toBe('VALID');
    expect(result.compliance.art23c2.isCompliant).toBe(true);
    expect(result.compliance.art23c2.delta).toBe(4500.58);
  });
});
