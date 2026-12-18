import { describe, expect, it } from 'vitest';
import { createEmptyFundData } from '../../../domain/emptyFund';
import { TipologiaEnte } from '../../../domain/enums';
import { normalizeInput } from '../../../application/input/inputNormalizer';
import { calculateFundCompletely } from '../fundEngine';
import { resolveSegretario2027Analysis } from '../segretario2027';
import { projectCurrent2027 } from '../current2027Projection';

const mockNormativeData = { riferimenti_normativi: {} } as any;

function base2027Fund() {
  const fund = createEmptyFundData(2027, 'Comune Segretario Test');
  fund.annualData.tipologiaEnte = TipologiaEnte.COMUNE;
  fund.annualData.entityClassification = {
    entityType: 'COMUNE',
    territorialContext: 'ORDINARY_REGIME',
  };
  fund.annualData.numeroAbitanti = 8000;
  fund.annualData.hasDirigenza = false;
  fund.annualData.quadroRisorse2027 = {
    secretaryMode: 'entity',
    evidence: { segretario: { confirmed: true } },
  };
  fund.historicalData = {
    ...fund.historicalData,
    fondoSalarioAccessorioPersonaleNonDirEQ2016: 100000,
    fondoElevateQualificazioni2016: 20000,
    risorseSegretarioComunale2016: 40000,
    fondoDirigenza2016: 0,
    fondoStraordinario2016: 0,
  };
  return fund;
}

describe('Segretario Comunale 2027 — Calcolo, convenzioni, scavalco, deroghe e riconciliazione', () => {
  it('ripartisce pro-quota (60%) le voci di titolarità e lascia al 100% ente diritti di rogito, incentivi tecnici e MS 2018/2021', () => {
    const fund = base2027Fund();
    fund.annualData.quadroRisorse2027!.secretaryMode = 'shared';
    fund.fondoSegretarioComunaleData = {
      fin_percentualeCoperturaPostoSegretario: 60,
      st_art60c1_CCNL2024_retribuzionePosizioneClassi: 40000, // 60% = 24.000 rilevante
      va_art61c2_CCNL2024_retribuzioneRisultato10: 5000, // 60% = 3.000 rilevante
      st_art36_CCNL2022_2024_incrementoRetribuzionePosizione: 2000, // 60% = 1.200 esclusa
      st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni: 10000, // 60% = 6.000 esclusa (RGS Tab. 15)
      va_art56c1f_CCNL2024_dirittiSegreteria: 3500, // 100% diretta esclusa
      va_art21c1m_CCNL2026_incentiviFunzioniTecniche: 1500, // 100% diretta esclusa
      va_art61c3_CCNL2024_incremento022MonteSalari2018: 220, // 100% diretta esclusa
      va_art40c1_CCNL2026_incremento080MS2021: 800, // 100% diretta esclusa
      va_art40c2_CCNL2026_incremento022MS2021_L207: 220, // 100% diretta esclusa
    };

    const res = resolveSegretario2027Analysis(
      fund.annualData,
      fund.fondoSegretarioComunaleData,
      fund.fondoDirigenzaData
    );

    expect(res.sharedGrossTotal).toBe(57000);
    expect(res.sharedSubjectEntity).toBe(27000);
    expect(res.sharedExcludedEntity).toBe(7200);
    expect(res.sharedEntityTotal).toBe(34200);
    expect(res.directEntityTotal).toBe(6240);
    expect(res.entityTotal).toBe(40440);
    expect(res.subjectAmount).toBe(27000);
    expect(res.excludedTotal).toBe(13440);

    // Riconciliazione esatta in projectCurrent2027 anche con voci escluse valorizzate
    const normalized = normalizeInput(fund);
    const engine = calculateFundCompletely(normalized, mockNormativeData);
    const rows = engine.compliance.art23c2.review2027!.rows;
    const segRow = rows.find(r => r.id === 'segretario')!;
    expect(segRow.total).toBe(40440);
    expect(segRow.subject).toBe(27000);
    expect(segRow.excluded).toBe(13440);
    expect(segRow.reconciliation).toBe(0);
    expect(segRow.status).toBe('Documentato');
  });

  it('deduplica i campi 0,80% e 0,22% MS 2021 ed esclude automaticamente la retribuzione aggiuntiva 25%', () => {
    const fund = base2027Fund();
    fund.fondoSegretarioComunaleData = {
      st_art60c1_CCNL2024_retribuzionePosizioneClassi: 30000,
      st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni: 7500,
      va_art40c1_CCNL2022_2024_incremento0_80MonteSalari2021: 900,
      va_art40c1_CCNL2026_incremento080MS2021: 900,
      va_art40c2_CCNL2022_2024_incremento0_22MonteSalari2021: 250,
      va_art40c2_CCNL2026_incremento022MS2021_L207: 250,
    };

    const res = resolveSegretario2027Analysis(fund.annualData, fund.fondoSegretarioComunaleData);
    expect(res.hasDuplicate080Ms2021).toBe(true);
    expect(res.hasDuplicate022Ms2021).toBe(true);
    expect(res.warnings).toHaveLength(2);
    // Mai sommati due volte: 30000 + 7500 + 900 + 250 = 38650 (non 39800!)
    expect(res.entityTotal).toBe(38650);
    // 25% convenzione esclusa automaticamente nel 2027
    expect(res.subjectAmount).toBe(30000);
    expect(res.excludedTotal).toBe(8650);
  });

  it('gestisce indennità di scavalco (art. 62) selezionabile con motivazione e computo prudenziale in bozza', () => {
    const fund = base2027Fund();
    fund.annualData.quadroRisorse2027!.secretaryMode = 'scavalco';
    fund.fondoSegretarioComunaleData = {
      st_art56c1h_CCNL2024_indennitaReggenzaSupplenza: 4500,
    };

    // 1) Non classificato -> prudenziale inclusa + issue -> Proposto in bozza
    const normalized1 = normalizeInput(fund);
    const rows1 = projectCurrent2027(normalized1);
    const row1 = rows1.find(r => r.id === 'segretario')!;
    expect(row1.total).toBe(4500);
    expect(row1.subject).toBe(4500);
    expect(row1.status).toBe('Proposto in bozza');

    // 2) Classificato ESCLUSA senza motivazione -> issue aperto
    fund.annualData.segretario2027 = { scavalcoStatus: 'ESCLUSA', scavalcoMotivation: '  ' };
    const res2 = resolveSegretario2027Analysis(fund.annualData, fund.fondoSegretarioComunaleData);
    expect(res2.excludedTotal).toBe(4500);
    expect(res2.subjectAmount).toBe(0);
    expect(res2.validationIssues.length).toBeGreaterThan(0);

    // 3) Classificato ESCLUSA con motivazione -> nessuna issue, Documentato
    fund.annualData.segretario2027 = {
      scavalcoStatus: 'ESCLUSA',
      scavalcoMotivation: 'Parere / provvedimento ente utilizzatore art. 62',
    };
    const engine3 = calculateFundCompletely(normalizeInput(fund), mockNormativeData);
    const row3 = engine3.compliance.art23c2.review2027!.rows.find(r => r.id === 'segretario')!;
    expect(row3.total).toBe(4500);
    expect(row3.subject).toBe(0);
    expect(row3.excluded).toBe(4500);
    expect(row3.reconciliation).toBe(0);
    expect(row3.status).toBe('Documentato');
  });

  it('applica D.L. 19/2026 nei Comuni <= 3.000 ab. anche in convenzione, escludendo solo posizione base art. 58 c. 1 e risultato 10%', () => {
    const fund = base2027Fund();
    fund.annualData.numeroAbitanti = 2400;
    fund.annualData.quadroRisorse2027!.secretaryMode = 'shared';
    fund.fondoSegretarioComunaleData = {
      fin_percentualeCoperturaPostoSegretario: 50,
      segretarioDerogaMode: 'dl19_2026_solo_corrente',
      st_art60c1_CCNL2024_retribuzionePosizioneClassi: 36000, // 50% = 18.000
      st_art60c5_CCNL2024_allineamentoDirigEQ: 4000, // galleggiamento 50% = 2.000 (RESTA RILEVANTE)
      va_art61c2_CCNL2024_retribuzioneRisultato10: 4000, // 50% = 2.000
      st_art36_CCNL2022_2024_incrementoRetribuzionePosizione: 1600, // già escluso Sez. B (50% = 800)
    };
    fund.annualData.segretario2027 = {
      dl19PosizioneBaseArt58c1: 32000, // solo 32.000 ex art. 58 c. 1 coperto da DL 19 (50% = 16.000)
    };

    const res = resolveSegretario2027Analysis(fund.annualData, fund.fondoSegretarioComunaleData);
    // Subject prima della deroga = (36000 + 4000 + 4000) * 50% = 22.000
    expect(res.subjectBeforeDeroga).toBe(22000);
    // Deroga DL 19 = (32000 + 4000) * 50% = 18.000
    expect(res.derogaExcludedAmount).toBe(18000);
    // Rilevante residuo = 2.000 (galleggiamento) + 2.000 (quota posizione eccedente art. 58 c. 1) = 4.000
    expect(res.subjectAmount).toBe(4000);
    expect(res.excludedTotal).toBe(18800);
    expect(res.entityTotal).toBe(22800);
  });

  it('blocca PNRR 5% e D.L. 44/2023 scaduti al 31.12.2026 senza conferma proroga e gestisce i 4 stati ex lege', () => {
    const fund = base2027Fund();
    fund.fondoSegretarioComunaleData = {
      va_art8c3_DL13_2023_incrementoPNRR: 2000,
      segretarioDerogaMode: 'dl44_2023_temporanea',
    };
    fund.annualData.segretario2027 = {
      contributoStatalePnrrPiccoliComuni: 10000,
      conditionalItems: [
        {
          id: 'c1',
          code: 'S.03',
          amount: 1000,
          status: 'MISTA',
          subjectAmount: 400,
          excludedAmount: 600,
          exclusionReference: 'Art. 43 L. 449/1997',
        },
        {
          id: 'c2',
          code: 'S.01',
          amount: 500,
          status: 'DA_VERIFICARE',
        },
      ],
    };

    const res = resolveSegretario2027Analysis(fund.annualData, fund.fondoSegretarioComunaleData);
    expect(res.validationIssues).toEqual(
      expect.arrayContaining([
        expect.stringContaining('PNRR'),
        expect.stringContaining('D.L. 44/2023'),
        expect.stringContaining('S.01'),
      ])
    );
    expect(res.conditionalSubject).toBe(900); // 400 + 500 prudenziale
    expect(res.conditionalExcluded).toBe(600);
    expect(res.conditionalPrudential).toBe(500);
    // D.L. 44 non confermata -> nessuna esclusione automatica sulla deroga
    expect(res.derogaExcludedAmount).toBe(0);
    expect(res.subjectAmount).toBe(900);
    expect(res.excludedTotal).toBe(12600); // 2000 PNRR + 10000 contributo + 600 mista
    expect(res.entityTotal).toBe(13500);
  });
});
