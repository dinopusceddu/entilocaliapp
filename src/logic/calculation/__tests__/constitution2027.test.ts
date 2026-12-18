import { describe, expect, it } from 'vitest';
import { createEmptyFundData } from '../../../domain/emptyFund';
import type { FundLedgerEntry } from '../../../domain';
import { FundDataSchema } from '../../../schemas/fundDataSchemas';
import { applyConstitution2027, eqWith2027Splits, resolveSplit2027, savingsId } from '../constitution2027';
import { deriveCanonicalFundResult } from '../canonicalFundLedger';

const base: FundLedgerEntry = {
  id: 'ART37_BASE_SUBJECT', amount: 100000, source: 'MANUAL', operation: 'ADDITION', component: 'STABLE',
  art23Treatment: 'SUBJECT', status: 'VALID', competenceYear: 2027,
};

function fixture() {
  const fund = createEmptyFundData(2027, 'Comune sintetico');
  const annual = fund.annualData;
  const fad = fund.fondoAccessorioDipendenteData;
  const zeroSplit = { amount: 0, act: 'Verifica stanziamenti a zero', confirmed: true };
  annual.straordinario2027 = { savings: { act: 'Consuntivo precedente', origin: 2026, used: 0, confirmed: true } };
  fad.vn_art15c1m_art67c3e_risparmiStraordinario = 0;
  annual.costituzione2027 = {
    perimeterAct: 'Ricognizione 2027', split2018: zeroSplit, split2021: zeroSplit,
    resources: [
      { id: 'var1', kind: 'a', amount: 6000, title: 'Bilancio', act: 'Delibera 1', confirmed: true },
      { id: 'var2', kind: 'e', amount: 2000, title: 'Incentivo', act: 'Determina 2', duration: '2027', destination: 'Comparto',
        reason: 'Incentivi da quadro economico, art. 45 D.Lgs. 36/2023', treatment: 'EXCLUDED', confirmed: true },
    ],
    reductions: [{ id: 'cut', target: 'ART37_VAR:var1', amount: 1000, absorbed: 0, title: 'Atto di bilancio',
      act: 'Atto 3', reason: 'Rettifica', confirmed: true }],
  };
  const calculate = () => deriveCanonicalFundResult(applyConstitution2027(annual, fad, [base]));
  return { fund, annual, fad, calculate, facts: annual.costituzione2027 };
}

describe('Costituzione del comparto 2027', () => {
  it('proietta €108.000 lordi, €107.000 netti e €105.000 rilevanti', () => {
    const { fund, calculate } = fixture();
    expect(FundDataSchema.safeParse(fund).success).toBe(true);
    expect(calculate()).toMatchObject({ verifiedStableTotal: 100000, verifiedVariableTotal: 7000,
      total: 107000, art23Subject: 105000, art23Excluded: 2000 });
  });
  it('calcola il netto e il limite con stanziamenti confermati senza estremi', () => {
    const { annual, facts, calculate } = fixture();
    delete facts.perimeterAct;
    delete facts.split2018!.act;
    delete facts.split2021!.act;
    delete annual.straordinario2027!.savings!.act;
    for (const row of facts.resources!) {
      delete row.act;
      row.amountStatus = 'allocated';
    }
    delete facts.reductions![0].act;
    expect(calculate()).toMatchObject({ total: 107000, art23Subject: 105000, art23Excluded: 2000 });
    facts.resources![1].amountStatus = 'estimated';
    expect(calculate().total).toBeNull();
  });
  it('ripartisce le due disponibilità al centesimo senza duplicare le quote del catalogo EQ', () => {
    const { annual, facts, calculate } = fixture();
    facts.split2018 = { salary: 1000000, staffBase: 100000, eqBase: 50000, amount: 2000, source: 'Prospetti 2021', act: 'Atto B', confirmed: true };
    facts.split2021 = { amount: 3300, source: 'Prospetti 2024', act: 'Atto C', confirmed: true };
    annual.ccnl2024 = { ...annual.ccnl2024, monteSalari2021: 1500000 };
    annual.ccnlRecovery = { fondoRisorseDecentrate2024: 80000, risorseEQ2024: 20000 };
    expect(resolveSplit2027(annual, 2018)).toMatchObject({ maximum: 2200, fund: 1333.33, eq: 666.67, qualified: true });
    expect(resolveSplit2027(annual, 2021)).toMatchObject({ maximum: 3300, fund: 2640, eq: 660, qualified: true });
    expect(eqWith2027Splits(annual, { ris_incremento022MonteSalari2018: 888 })).toMatchObject({
      ris_incremento022MonteSalari2018: 666.67, va_incremento022_ms2021_eq: 660,
    });
    expect(calculate()).toMatchObject({ verifiedVariableTotal: 10973.33, art23Subject: 105000 });
  });
  it('iscrive la sola differenza della riduzione e non accetta un duplicato', () => {
    const { facts, calculate } = fixture();
    facts.reductions![0].absorbed = 400;
    expect(calculate().total).toBe(107400);
    facts.reductions!.push({ ...facts.reductions![0], id: 'duplicate' });
    expect(calculate()).toMatchObject({ total: null, verifiedTotal: 108000 });
  });
  it('rettifica le economie da €2.000 a €1.500 nella stessa voce', () => {
    const { annual, fad, calculate } = fixture();
    fad.vn_art15c1m_art67c3e_risparmiStraordinario = 2000;
    expect(calculate().total).toBe(109000);
    annual.straordinario2027!.savings!.used = 500;
    const result = calculate();
    expect(result.total).toBe(108500);
    expect(result.entries.filter(entry => entry.id === savingsId)).toHaveLength(1);
  });

  it('applica la deroga alla proporzione ex art. 23, c. 8 su MS 2018 e 2021 per ente senza dirigenza', () => {
    const { fund, annual, facts, calculate } = fixture();
    annual.hasDirigenza = false;
    annual.ccnl2024 = { ...annual.ccnl2024, monteSalari2021: 1500000 };
    annual.ccnlRecovery = { fondoRisorseDecentrate2024: 80000, risorseEQ2024: 20000 };
    facts.split2018 = {
      salary: 1000000,
      staffBase: 100000,
      eqBase: 50000,
      amount: 2000,
      derogationArt23c8: true,
      derogationEqAmount: 1200,
      derogationAboveMinimaVerified: true,
      confirmed: true,
    };
    facts.split2021 = {
      amount: 3300,
      derogationArt23c8: true,
      derogationEqAmount: 1500,
      derogationAboveMinimaVerified: true,
      confirmed: true,
    };

    expect(FundDataSchema.safeParse(fund).success).toBe(true);
    expect(resolveSplit2027(annual, 2018)).toMatchObject({
      proportionalFund: 1333.33,
      proportionalEq: 666.67,
      fund: 800,
      eq: 1200,
      derogationActive: true,
      qualified: true,
      issue: '',
    });
    expect(resolveSplit2027(annual, 2021)).toMatchObject({
      proportionalFund: 2640,
      proportionalEq: 660,
      fund: 1800,
      eq: 1500,
      derogationActive: true,
      qualified: true,
      issue: '',
    });
    expect(eqWith2027Splits(annual, {})).toMatchObject({
      ris_incremento022MonteSalari2018: 1200,
      va_incremento022_ms2021_eq: 1500,
    });
    const result = calculate();
    // 100000 + (6000 + 2000 - 1000) + 800 + 1800 = 109600; soggetti restano 105000
    expect(result).toMatchObject({ verifiedVariableTotal: 9600, total: 109600, art23Subject: 105000 });
    expect(result.entries.find(e => e.id === 'CCNL_022_2018_2027')?.normativeRef).toContain('deroga art. 23, c. 8');
    expect(result.entries.find(e => e.id === 'CCNL_022_CURRENT')?.normativeRef).toContain('deroga art. 23, c. 8');
  });

  it('blocca la deroga ex art. 23, c. 8 per enti con dirigenza o senza presupposto sui minimi', () => {
    const { annual, facts } = fixture();
    annual.hasDirigenza = true;
    annual.ccnl2024 = { ...annual.ccnl2024, monteSalari2021: 1500000 };
    annual.ccnlRecovery = { fondoRisorseDecentrate2024: 80000, risorseEQ2024: 20000 };
    facts.split2021 = {
      amount: 3300,
      derogationArt23c8: true,
      derogationEqAmount: 1500,
      derogationAboveMinimaVerified: true,
      confirmed: true,
    };

    const withDir = resolveSplit2027(annual, 2021);
    expect(withDir.derogationActive).toBe(false);
    expect(withDir.qualified).toBe(false);
    expect(withDir.issue).toMatch(/riservata agli enti privi di dirigenza/i);

    annual.hasDirigenza = false;
    facts.split2021.derogationAboveMinimaVerified = false;
    expect(resolveSplit2027(annual, 2021).issue).toMatch(/superiori ai minimi contrattuali/i);

    facts.split2021.derogationAboveMinimaVerified = true;
    facts.split2021.derogationEqAmount = 3500;
    expect(resolveSplit2027(annual, 2021).issue).toMatch(/non può superare lo stanziamento complessivo/i);
  });

  it('gestisce i presupposti cumulativi dell’art. 23, c. 9 e segnala l’azzeramento del Fondo senza c. 9', () => {
    const { annual, facts, calculate } = fixture();
    annual.hasDirigenza = false;
    annual.ccnl2024 = { ...annual.ccnl2024, monteSalari2021: 1000000 };
    facts.split2021 = {
      amount: 2200,
      derogationArt23c8: true,
      derogationEqAmount: 2200,
      derogationAboveMinimaVerified: true,
      derogationArt23c9: false,
      confirmed: true,
    };

    // Azzeramento completo del Fondo senza c. 9 produce avviso fullFundZeroWarning
    expect(resolveSplit2027(annual, 2021)).toMatchObject({
      fund: 0,
      eq: 2200,
      fullFundZeroWarning: true,
      qualified: true,
    });

    // Con c. 9 ma senza i due presupposti cumulativi è bloccato
    facts.split2021.derogationArt23c9 = true;
    facts.split2021.derogationNeverFundedEq = true;
    facts.split2021.derogationFirstArt23c1 = false;
    expect(resolveSplit2027(annual, 2021).issue).toMatch(/presupposti cumulativi/i);

    // Con base storica EQ > 0 è bloccato
    facts.split2021.derogationFirstArt23c1 = true;
    annual.ccnlRecovery = { fondoRisorseDecentrate2024: 50000, risorseEQ2024: 1000 };
    expect(resolveSplit2027(annual, 2021).issue).toMatch(/base storica EQ è superiore a € 0,00/i);

    // Con base EQ = 0 e entrambi i presupposti è valido anche senza storico EQ
    annual.ccnlRecovery = { fondoRisorseDecentrate2024: 50000, risorseEQ2024: 0 };
    expect(resolveSplit2027(annual, 2021)).toMatchObject({
      fund: 0,
      eq: 2200,
      derogationArt23c9Active: true,
      fullFundZeroWarning: false,
      qualified: true,
      issue: '',
    });
    expect(calculate().entries.find(e => e.id === 'CCNL_022_CURRENT')?.normativeRef).toContain('deroga art. 23, cc. 8 e 9');
  });

  it('classifica automaticamente nel limite le voci con regime univoco e rispetta la scelta su quelle condizionate', () => {
    const { facts, calculate } = fixture();
    facts.resources = [
      {
        id: 'm1', kind: 'messi', amount: 300, title: 'Messi', destination: 'Messi',
        duration: '2027', amountStatus: 'allocated', confirmed: true,
      },
      {
        id: 'e_excl', kind: 'e', statutoryCode: 'art45_dlgs36_2023', amount: 2000,
        title: 'Funzioni tecniche', destination: 'Funzioni tecniche', duration: '2027',
        amountStatus: 'allocated', treatment: 'SUBJECT', confirmed: true, // anche se fosse SUBJECT, la norma prevale -> EXCLUDED
      },
      {
        id: 'e_subj', kind: 'e', statutoryCode: 'art208_cds_polizia_locale', amount: 1500,
        title: 'Polizia locale CdS', destination: 'Polizia locale', duration: '2027',
        amountStatus: 'allocated', treatment: 'EXCLUDED', confirmed: true, // prevale -> SUBJECT
      },
      {
        id: 'e_cond_excl', kind: 'e', statutoryCode: 'art43_l449_1997_sponsorizzazioni', amount: 1000,
        title: 'Sponsorizzazioni', destination: 'Progetto', duration: '2027',
        amountStatus: 'allocated', treatment: 'EXCLUDED', confirmed: true,
      },
      {
        id: 'e_cond_unset', kind: 'e', statutoryCode: 'art43_l449_1997_collaborazione', amount: 500,
        title: 'Accordo collaborazione', destination: 'Progetto 2', duration: '2027',
        amountStatus: 'allocated', confirmed: true,
      },
    ];

    const res = calculate();
    expect(res.entries.find(e => e.id === 'ART37_VAR:m1')).toMatchObject({
      art23Treatment: 'SUBJECT',
      status: 'VALID',
      normativeRef: expect.stringContaining('Art. 37, c. 6, CCNL 28.10.2026'),
    });
    expect(res.entries.find(e => e.id === 'ART37_VAR:e_excl')).toMatchObject({
      art23Treatment: 'EXCLUDED',
      status: 'VALID',
    });
    expect(res.entries.find(e => e.id === 'ART37_VAR:e_subj')).toMatchObject({
      art23Treatment: 'SUBJECT',
      status: 'VALID',
    });
    expect(res.entries.find(e => e.id === 'ART37_VAR:e_cond_excl')).toMatchObject({
      art23Treatment: 'EXCLUDED',
      status: 'VALID',
    });
    expect(res.entries.find(e => e.id === 'ART37_VAR:e_cond_unset')).toMatchObject({
      art23Treatment: 'UNDETERMINED',
      status: 'UNDETERMINED',
    });
  });

  it('valida le fattispecie D.01-D.15: D.03 senza risorsa specifica sull’aggregato soggetto al limite, D.11 esclusa dal tetto e absorbed facoltativo', () => {
    const { facts, annual, fad, calculate } = fixture();
    // D.03 senza target con capienza dalle risorse soggette (100.000 + 6.000 = 106.000) -> valida su VARIABLE
    // D.11 su base stabile (ART37_BASE_SUBJECT) -> valida, riduce il Fondo ma art23Treatment EXCLUDED (non libera tetto)
    facts.reductions = [
      { id: 'ok-d03', code: 'D.03', amount: 1000, confirmed: true },
      { id: 'ok-d11', code: 'D.11', target: 'ART37_BASE_SUBJECT', amount: 2500, confirmed: true },
    ];
    const ok = calculate();
    expect(ok.entries.find(e => e.id === 'ART37_CUT:ok-d03')).toMatchObject({
      status: 'VALID',
      amount: 1000,
      component: 'VARIABLE',
      art23Treatment: 'SUBJECT',
      normativeRef: expect.stringContaining('RGS F00P'),
    });
    expect(ok.entries.find(e => e.id === 'ART37_CUT:ok-d11')).toMatchObject({
      status: 'VALID',
      amount: 2500,
      art23Treatment: 'EXCLUDED',
      normativeRef: expect.stringContaining('RGS F33Y'),
    });
    // Base 100000 - 2500 (D.11) = 97500 stabile; var1 (6000) + var2 (2000) - 1000 D.03 = 7000 variabile -> 104500 totale
    // Soggetti art. 23: 100000 + 6000 - 1000 (D.03) = 105000 (D.11 non libera tetto!)
    expect(ok).toMatchObject({
      verifiedStableTotal: 97500,
      verifiedVariableTotal: 7000,
      total: 104500,
      art23Subject: 105000,
    });

    // D.03 oltre le risorse soggette documentate (106.000) -> UNDETERMINED con messaggio di capienza
    facts.reductions = [
      { id: 'over-d03', code: 'D.03', amount: 107000, confirmed: true },
    ];
    expect(calculate().entries.find(e => e.id === 'ART37_CUT:over-d03')).toMatchObject({
      status: 'UNDETERMINED',
      provenance: expect.objectContaining({
        reason: expect.stringContaining('supera le risorse soggette al tetto'),
      }),
    });

    // D.03 con variabile pari a zero e sola base stabile soggetta (€ 100.000) -> si imputa a STABLE senza andare in negativo
    facts.resources = [];
    facts.reductions = [{ id: 'stable-d03', code: 'D.03', amount: 5000, confirmed: true }];
    const onlyStable = deriveCanonicalFundResult(applyConstitution2027(annual, fad, [base]));
    expect(onlyStable.entries.find(e => e.id === 'ART37_CUT:stable-d03')).toMatchObject({
      status: 'VALID',
      component: 'STABLE',
      art23Treatment: 'SUBJECT',
      amount: 5000,
    });
    expect(onlyStable).toMatchObject({
      verifiedStableTotal: 95000,
      verifiedVariableTotal: 0,
      total: 95000,
      art23Subject: 95000,
    });
  });
});
