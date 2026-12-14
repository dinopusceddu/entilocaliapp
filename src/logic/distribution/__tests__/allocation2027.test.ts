import { describe, expect, it } from 'vitest';
import { createEmptyFundData } from '../../../domain/emptyFund';
import type { CalculationResult, FundLedgerEntry } from '../../../domain';
import { FundDataSchema } from '../../../schemas/fundDataSchemas';
import { deriveCanonicalFundResult } from '../../calculation/canonicalFundLedger';
import { projectVacationAllowance2027, resolveAllocation2027 } from '../allocation2027';
import { projectPerformancePlan2027 } from '../performancePlan2027';

function setup() {
  const fund = createEmptyFundData(2027);
  const a = fund.annualData;
  a.costituzione2027 = { adoption: 'adopted', constitutiveAct: 'Atto 2027', enactedTotal: 107000 };
  a.utilizzi2027 = { residuesReview: 'Ricognizione contabile', fixed: {
    progression: { mode: 'document', source: 'Prospetto 2027', period: '2027' },
    allowance: { mode: 'notApplicable', source: 'Prospetto 2027' },
    formerVIII: { mode: 'notApplicable', source: 'Prospetto 2027' },
    nursery: { mode: 'notApplicable', source: 'Prospetto 2027' },
  }};
  fund.distribuzioneRisorseData.u_diffProgressioniStoriche = 30000;
  const proto = { source: 'MANUAL', operation: 'ADDITION', art23Treatment: 'SUBJECT', status: 'VALID', competenceYear: 2027 } as const;
  const entries: FundLedgerEntry[] = [
    { ...proto, id: 'stable', amount: 100000, component: 'STABLE' },
    { ...proto, id: 'ART37_A', amount: 0, component: 'STABLE', art23Treatment: 'EXCLUDED',
      provenance: { included: 130, source: 'Prospetto stabile e quota già consolidata' } },
    { ...proto, id: 'a', amount: 6000, component: 'VARIABLE', provenance: { kind: 'a', act: 'Bilancio 2027' } },
    { ...proto, id: 'cut', amount: 1000, operation: 'DEDUCTION', component: 'VARIABLE', provenance: { target: 'a' } },
    { ...proto, id: 'tech', amount: 2000, component: 'VARIABLE', art23Treatment: 'EXCLUDED',
      provenance: { kind: 'e', destination: 'Funzioni tecniche', act: 'Titolo tecnico' } },
  ];
  const run = () => resolveAllocation2027(fund, { canonicalFund: deriveCanonicalFundResult(entries) } as CalculationResult);
  return { fund, a, entries, run };
}

describe('Prospetto annuale di utilizzo 2027', () => {
  it('riconcilia il disponibile con liquidato, debiti residui ed economie documentate', () => {
    const { fund, a, run } = setup();
    a.riparto2027 = { agreement: 'CCI 2027', closeout: { act: 'Consuntivo 2027', savings: 69000 }, rows: [
      { id: 'p', institute: 'organisational', source: 'variable', agreed: 3000, proposed: 3000, paid: 1200, savings: 600, budget: 50, act: 'CCI', paymentAct: 'L1' },
      { id: 's', institute: 'individual', source: 'stable', agreed: 3600, proposed: 3600, act: 'CCI' },
      { id: 'vincolo:tech', institute: 'statutory', source: 'tech', proposed: 2000, agreed: 2000 },
    ] };
    expect(FundDataSchema.safeParse(fund).success).toBe(true);
    expect(run()).toMatchObject({ paid: 120000, outstanding: 680000, closeout: {
      budget: 5000, savingsOnAgreed: 60000, expectedSavings: 6900000, difference: 0, status: 'QUADRATO',
    } });
    delete a.costituzione2027!.constitutiveAct;
    delete a.utilizzi2027!.residuesReview;
    for (const fixed of Object.values(a.utilizzi2027!.fixed!)) delete fixed!.source;
    delete a.riparto2027.agreement;
    delete a.riparto2027.closeout!.act;
    for (const row of a.riparto2027.rows!) {
      delete row.act;
      delete row.paymentAct;
    }
    expect(run()).toMatchObject({ paid: 120000, outstanding: 680000,
      closeout: { expectedSavings: 6900000, difference: 0, status: 'QUADRATO' } });
    a.riparto2027.closeout!.savings = 68999.99;
    expect(run().closeout).toMatchObject({ status: 'SCOSTAMENTO', difference: 1 });
    a.riparto2027.rows![0].savings = 1801;
    expect(run()).toMatchObject({ outstanding: 740000, closeout: { status: 'DA_VERIFICARE', savingsOnAgreed: 0 } });
  });

  it('calcola ferie e ripartisce una proposta senza intaccare le altre destinazioni', () => {
    expect(projectVacationAllowance2027({ previousYearShift: 936, previousYearExternalService: 0,
      previousYearWorkingConditions: 0, vacationDays: 20 })).toMatchObject({ dailyAmount: 3, amount: 60, eligible: true });
    expect(projectVacationAllowance2027({ previousYearShift: 936, vacationDays: 20 })).toBeUndefined();
    expect(projectPerformancePlan2027({ available: 5500, total: 3000, individual: 50, premium: 30,
      beneficiaries: 20, personnel: 10, simulation: true, entityObjectives: false })).toMatchObject({
      count: 2, proposal: { individuale: 1455, organizzativa: 1455, maggiorazione: 90 },
    });
  });
  it('riconcilia la riserva una volta e calcola prevalenza e performance separatamente', () => {
    const { fund, a, run } = setup();
    a.riparto2027 = { rows: [
      { id: 'p', institute: 'organisational', source: 'variable', proposed: 1400, act: 'P1' },
      { id: 'r', institute: 'responsibilities', source: 'variable', proposed: 1200, act: 'P1' },
      { id: 'w', institute: 'welfare', source: 'variable', proposed: 2400, act: 'P1' },
      { id: 's', institute: 'individual', source: 'stable', proposed: 70000, act: 'P1' },
    ] };
    expect(FundDataSchema.safeParse(fund).success).toBe(true);
    expect(run()).toMatchObject({ basis: 500000, excluded: 200000, uses: { available: 77000 },
      proposal: { unrestricted: 7500000, reconciled: 7700000, allocated: 7700000, performanceGap: 10000, majorityGap: 0 } });
    a.riparto2027.rows![0].proposed = 1500;
    a.riparto2027.rows![1].proposed = 1000;
    a.riparto2027.rows![2].proposed = 2500;
    expect(run().proposal).toMatchObject({ freeBalance: 0, performanceGap: 0, majorityGap: 1 });
  });

  it('usa i centesimi e le esclusioni contrattuali, distingue base zero da base incompleta', () => {
    const { entries, run } = setup();
    entries[2] = { ...entries[2], amount: 1000.01, art23Treatment: 'EXCLUDED' };
    entries.push({ ...entries[4], id: 'messo', amount: 300, art23Treatment: 'SUBJECT',
      provenance: { kind: 'messi', destination: 'Notifiche', act: 'Prospetto' } });
    expect(run()).toMatchObject({ basis: 1, excluded: 230000, proposal: { majorityMinimum: 1, performanceMinimum: 1 } });
    entries[2] = { ...entries[2], amount: 1000 };
    expect(run()).toMatchObject({ basis: 0, proposal: { majorityMinimum: 0, performanceMinimum: 0 } });
    entries[2] = { ...entries[2], amount: null, status: 'MISSING' };
    expect(run()).toMatchObject({ basis: undefined, simulation: true, proposal: { performanceMinimum: undefined } });
  });

  it('verifica la fonte dei nuovi differenziali e conserva il concordato e il liquidato', () => {
    const { a, run } = setup();
    a.riparto2027 = { agreement: 'CCI 2027', rows: [
      { id: 'x', institute: 'newProgressions', source: 'variable', proposed: 500 },
      { id: 'y', institute: 'welfare', source: 'tech', proposed: 2000 },
      { id: 'z', institute: 'individual', source: 'stable', proposed: 4000, agreed: 3000, paid: 1200, paymentAct: 'Liquidazione 1', act: 'P1' },
    ] };
    expect(run()).toMatchObject({ hasAgreement: true, paid: 120000, outstanding: 180000 });
    expect(run().issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ target: 'x', message: expect.stringContaining('risorse stabili correnti') }),
      expect.objectContaining({ target: 'y', message: expect.stringContaining('Funzioni tecniche') }),
    ]));
    a.riparto2027.rows![2].proposed = 0;
    expect(run()).toMatchObject({ paid: 120000, outstanding: 180000, agreed: { allocated: 300000 } });
  });

  it('verifica la fonte prioritaria anche quando la lettera a) è già compresa nella stabile', () => {
    const { a, run } = setup();
    a.riparto2027 = { allowances: { conditions: { applicable: true, daily: 1.50, days: 200, act: 'Turni' } },
      rows: [{ id: 'r', institute: 'conditions', source: 'stable', proposed: 100, topUp: 100, act: 'P1' }] };
    expect(run()).toMatchObject({ priorityCapacity: 13000, allowanceChecks: [{ required: 10000, pledged: 10000 }, {}] });
    expect(run().issues.some(issue => issue.target === 'priorita-indennita-2027')).toBe(true);
    a.riparto2027.rows![0].source = 'priority';
    expect(run().issues).toEqual([]);
    a.riparto2027.allowances!.conditions!.days = undefined;
    expect(run().issues[0]).toMatchObject({ target: 'adeg-conditions', message: expect.stringContaining('giornate pertinenti') });
  });

  it('recupera le proposte già salvate senza riscrivere gli importi storici', () => {
    const { fund, run } = setup();
    fund.distribuzioneRisorseData.p_pianiWelfare = { stanziate: 562, risparmi: 12 };
    const before = structuredClone(fund);
    expect(run().rows).toContainEqual(expect.objectContaining({ institute: 'welfare', proposed: 562, recovered: 'p_pianiWelfare' }));
    expect(fund).toEqual(before);
  });
});
