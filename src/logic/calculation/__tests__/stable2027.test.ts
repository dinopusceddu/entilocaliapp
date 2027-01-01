import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normalizeInput } from '../../../application/input/inputNormalizer';
import { createEmptyFundData } from '../../../domain/emptyFund';
import { overtimeFadKeys } from '../../../domain/overtime2027';
import type { Stable2027Evidence } from '../../../domain/stable2027';
import { calculateFundCompletely } from '../fundEngine';
import { resolveStable2027 } from '../stable2027';
import { validateFundData } from '../../validation';
import { resolveCabinaViewModel } from '../../cabina/resolveCabinaViewModel';

const normative = JSON.parse(readFileSync('public/normativa.json', 'utf8'));

function fixture() {
  const fund = createEmptyFundData(2027, 'Ente sintetico');
  const absent = { absent: true, source: 'Riscontro sintetico', confirmed: true };
  fund.annualData.entityClassification = { entityType: 'COMUNE', territorialContext: 'ORDINARY_REGIME' };
  fund.annualData.hasDirigenza = false;
  fund.annualData.aperturaFondo2027 = { source: 'external', stableAmount: 10000, review: 'Verbale',
    determination: 'Determina 2026', schedule: 'Prospetto 2026', area: 'employees', outcome: 'favorable', confirmed: true };
  fund.annualData.fondoLavoroStraordinario = 10000;
  fund.annualData.quadroRisorse2027 = { overtimeExcluded: 0 };
  fund.annualData.straordinario2027 = { stable: { act: 'R-1', consolidated: false, ordinaryNet: false, confirmed: true } };
  fund.fondoAccessorioDipendenteData = {
    st_art79c1_art67c1_unicoImporto2017: 4000,
    st_art60c2_CCNL2026_decurtazioneIndennitaComparto: 100,
    st_art58c1_CCNL2026_incremento014_MS2021: 140,
    [overtimeFadKeys.stable]: 2000,
  };
  const info: Stable2027Evidence = {
    baseSubject: 9000, baseSource: 'Prospetto, quota rilevante al netto del figurativo',
    census: 10, censusSource: 'Elenco 31/12/2023',
    rows: { a: { included: 0, confirmed: true }, b: { amount: 200, included: 100, source: 'Riparto', confirmed: true },
      d: absent, e: absent, f: absent, g: absent },
  };
  fund.annualData.risorseStabili2027 = info;
  return { fund, info };
}

describe('art. 37, stabile 2027', () => {
  it('conferma base, riparto, scorporo e variabili senza trascrivere gli atti', () => {
    const { fund, info } = fixture();
    const a = fund.annualData;
    a.aperturaFondo2027 = { source: 'external', stableAmount: 10000, area: 'employees',
      outcome: 'favorable', actsVerified: true, confirmed: true, missingEvidence: 'Annotare il protocollo', compartment60: { actAmount: 100, included: 100 } };
    delete info.baseSource;
    delete info.censusSource;
    info.ripartoStatus = 'recipient';
    for (const row of Object.values(info.rows!)) delete row!.source;
    delete a.straordinario2027!.stable!.act;
    a.straordinario2027!.savings = { origin: 2026, used: 0, confirmed: true };
    fund.fondoAccessorioDipendenteData.vn_art15c1m_art67c3e_risparmiStraordinario = 0;
    a.costituzione2027 = {
      split2018: { amount: 0, confirmed: true }, split2021: { amount: 0, confirmed: true },
      resources: [{ id: 'one', kind: 'a', amount: 6500, amountStatus: 'allocated', title: 'Bilancio', confirmed: true }],
      reductions: [{ id: 'cut', target: 'ART37_VAR:one', amount: 1000, absorbed: 0, title: 'Riduzione', reason: 'Rettifica', confirmed: true }],
    };
    expect(validateFundData(fund)).toEqual({});
    const result = calculateFundCompletely(normalizeInput(fund), normative);
    expect(result.canonicalFund).toMatchObject({ stableTotal: 12620, total: 18120 });
    expect(result.compliance.art23c2.valoreSoggetto).toBe(24600);
  });

  it('accepts a saved draft with only some row qualifications', () => {
    const { fund } = fixture();
    delete fund.annualData.risorseStabili2027!.rows!.b;
    expect(validateFundData(fund)).toEqual({});
  });

  it('uses the 2026 base as the single economic opening and projects the linked transfer once', () => {
    const { fund } = fixture();
    const result = calculateFundCompletely(normalizeInput(fund), normative);
    const ledger = result.canonicalFund;
    expect(ledger.stableTotal).toBe(12620);
    expect(ledger.entries.filter(entry => entry.id === 'OVERTIME_STABLE_TRANSFER')).toHaveLength(1);
    expect(ledger.entries.some(entry => ['ART60_CONSOLIDATION', 'CCNL_014_CURRENT'].includes(entry.id))).toBe(false);
    expect(ledger.entries.find(entry => entry.id === 'ART37_A')).toMatchObject({ amount: 520, art23Treatment: 'EXCLUDED' });
    expect(ledger.entries.find(entry => entry.id === 'ART37_B')).toMatchObject({ amount: 100, art23Treatment: 'EXCLUDED' });
    expect(result.compliance.art23c2.valoreSoggetto).toBe(19100);
  });

  it('leaves a conditional base provisional and keeps documented new amounts separately', () => {
    const { fund } = fixture();
    fund.annualData.aperturaFondo2027!.outcome = 'conditional';
    const result = calculateFundCompletely(normalizeInput(fund), normative);
    expect(result.canonicalFund.stableTotal).toBeNull();
    expect(result.canonicalFund.verifiedStableTotal).toBe(2620);
    expect(result.compliance.art23c2.comparisonReady).toBe(false);
  });

  it('calculates half-year competence, uses the confirmed ASP classification without act details and lists pending riparto', () => {
    const { fund, info } = fixture();
    const { annualData: annual, fondoAccessorioDipendenteData: fad } = fund;
    info.rows!.b = undefined;
    expect(resolveStable2027(annual, fad).rows.find(row => row.letter === 'b')?.issue).toContain('provvedimento di riparto');
    annual.entityClassification!.entityType = 'ISTITUZIONE';
    info.assimilated = true;
    info.rows!.c = { included: 0, confirmed: true };
    expect(resolveStable2027(annual, fad).rows[0].newAmount).toBe(1040);
    info.assimilationSource = 'Atto di attestazione del perimetro CCNQ';
    const model = resolveStable2027(annual, fad);
    expect(model.rows[0].newAmount).toBe(1040);
    expect(model.cAnnual).toBe(1647.5);
    expect(model.rows.find(row => row.letter === 'c')?.newAmount).toBe(823.75);
  });

  it('mostra un solo prerequisito per il riparto in Cabina e mantiene sospese entrambe le voci', () => {
    const { fund, info } = fixture();
    info.ripartoStatus = 'pending';
    const result = calculateFundCompletely(normalizeInput(fund), normative);
    const cases = result.canonicalFund.entries.filter(entry => ['ART37_B', 'ART37_C'].includes(entry.id));
    expect(cases).toHaveLength(2);
    expect(cases.every(entry => entry.status === 'UNDETERMINED' && entry.amount === null)).toBe(true);

    const view = resolveCabinaViewModel({ calculationResult: result });
    const issues = view.issues.filter(issue => issue.message.includes('provvedimento di riparto ex art. 43'));
    expect(issues).toEqual([expect.objectContaining({
      severity: 'MISSING_PREREQUISITE',
      message: expect.stringContaining('lettere b) e c)'),
      target: 'fondoDipendenti',
    })]);
  });

  it('qualifies the annual cessation amount once, rejects duplicate lines and keeps the third-party title separate', () => {
    const { fund, info } = fixture();
    const { annualData: annual, fondoAccessorioDipendenteData: fad } = fund;
    info.rows!.e = { included: 100, source: 'Prospetto cessazioni', confirmed: true };
    info.rows!.f = { amount: 1000, included: 200, source: 'Accordo di finanziamento', treatment: 'excluded', confirmed: true };
    const person = { id: 'one', reference: 'Riga 4', year: 2026, ria: 100, personal: 20, thirteenth: 110 };
    info.cessations = [person];
    const resolve = (letter: string) => resolveStable2027(annual, fad).rows.find(row => row.letter === letter);
    expect(resolve('e')?.newAmount).toBe(1450);
    info.cessations.push({ ...person, id: 'copy' });
    expect(resolve('e')?.newAmount).toBeUndefined();
    expect(resolve('f')?.newAmount).toBeUndefined();
    info.rows!.f!.exclusionSource = 'Titolo specifico di esclusione attestato';
    expect(resolve('f')).toMatchObject({ newAmount: 800, excluded: true });
  });

  it('distinguishes a municipality awaiting allocation from a documented non-recipient', () => {
    const { fund, info } = fixture();
    const resolve = () => resolveStable2027(fund.annualData, fund.fondoAccessorioDipendenteData);
    expect(resolve().ripartoStatus).toBe('recipient');
    info.ripartoStatus = 'pending';
    expect(resolve().rows.filter(row => ['b', 'c'].includes(row.letter)).every(row => row.newAmount == null)).toBe(true);
    info.ripartoStatus = 'nonRecipient';
    info.rows!.c = { included: 0, confirmed: true };
    expect(resolve().ripartoStatus).toBe('nonRecipient');
    expect(resolve().rows.find(row => row.letter === 'c')?.newAmount).toBe(823.75);
    info.ripartoSource = 'Elenco degli enti destinatari · riscontro sintetico';
    const resolved = resolve();
    expect(resolved.rows.find(row => row.letter === 'b')).toMatchObject({ inapplicable: true });
    expect(resolved.rows.find(row => row.letter === 'c')).toMatchObject({ newAmount: 823.75 });
    expect(resolved.ripartoSource).toBe(info.ripartoSource);
  });

  it('qualifies new-in-2027 letters a, b, c automatically with included undefined (default 0)', () => {
    const { fund, info } = fixture();
    info.rows!.a = { confirmed: true };
    info.rows!.b = { amount: 250, source: 'Riparto', confirmed: true };
    const recRes = resolveStable2027(fund.annualData, fund.fondoAccessorioDipendenteData);
    expect(recRes.rows.find(r => r.letter === 'a')).toMatchObject({ included: 0, newAmount: 520, qualified: true });
    expect(recRes.rows.find(r => r.letter === 'b')).toMatchObject({ included: 0, newAmount: 250, qualified: true });

    info.ripartoStatus = 'nonRecipient';
    info.rows!.c = { confirmed: true };
    const nonRecRes = resolveStable2027(fund.annualData, fund.fondoAccessorioDipendenteData);
    expect(nonRecRes.rows.find(r => r.letter === 'c')).toMatchObject({ included: 0, newAmount: 823.75, qualified: true });
  });
});
