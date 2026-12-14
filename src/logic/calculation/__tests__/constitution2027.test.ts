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
});
