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
  it('distingue zero motivato da campo vuoto anche con personale storico', () => {
    const { a, run } = setup();
    Object.assign(a, { ccnl2024: { ...a.ccnl2024, personaleInServizio01012026: 12 } });
    const messages = () => run().issues.filter(i => i.target === 'participants').map(i => i.message).join(' ');
    expect(run().personnelCount).toBeNull();
    expect(messages()).toMatch(/numero/);
    a.riparto2027 = { performanceParticipants: 0, zeroParticipantsReason: '  ' };
    expect(messages()).toMatch(/Motivare/);
    a.riparto2027.zeroParticipantsReason = 'Nessun beneficiario';
    expect(messages()).not.toMatch(/Motivare/);
    a.riparto2027.rows = [{ id: 'p', institute: 'individual', agreed: 100, source: 'stable' }];
    expect(messages()).toMatch(/premi/);
    a.riparto2027.performanceParticipants = 8;
    expect(messages()).toBe('');
  });
  it('riconcilia il disponibile con liquidato, debiti residui ed economie documentate', () => {
    const { fund, a, run } = setup();
    a.riparto2027 = { performanceParticipants: 5, agreement: 'CCI 2027', closeout: { act: 'Consuntivo 2027', savings: 69000 }, rows: [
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
    expect(projectPerformancePlan2027({
      availableTotal: 10000,
      availableVariable: 10000,
      availableStable: 0,
      individualPercent: 50,
      premiumPercent: 30,
      beneficiariesPercent: 20,
      personnelCount: 10,
      entityObjectives: false,
      projects: [{ id: 'p1', title: 'Progetto A', amount: 1000 }],
      simulation: true,
    })).toMatchObject({
      status: 'AVAILABLE',
      individualTotal: 5000,
      organisationalTotal: 5000,
      projectsTotal: 1000,
      organisationalNet: 4000,
      averageIndividualAward: 500,
      premiumPerBeneficiary: 150,
      beneficiaryCount: 2,
      premiumTotal: 300,
      individualOrdinary: 4700,
      art48Applicable: true,
      art48Issues: [],
    });

    // Fino a 5 dipendenti l'art. 48 non si applica
    expect(projectPerformancePlan2027({
      availableTotal: 10000,
      individualPercent: 50,
      premiumPercent: 30,
      beneficiariesPercent: 20,
      personnelCount: 5,
      entityObjectives: false,
      simulation: false,
    })).toMatchObject({
      status: 'AVAILABLE',
      art48Applicable: false,
      premiumTotal: 0,
      individualOrdinary: 5000,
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

  it('non genera blocchi art. 38 c. 4, espone il budget automatico performance e calcola economie automatiche in Fase 2', () => {
    const { a, run } = setup();
    // Stabile libera = 70000, Variabile libera = 5000 -> Free = 75000
    // Inseriamo indennità condizioni lavoro su variable da 1000 e nessuna riga performance -> budget performance automatico = 74000 (4000 var + 70000 stab)
    a.riparto2027 = {
      phase: 'distribution',
      rows: [{ id: 'r', institute: 'conditions', source: 'variable', proposed: 1000, paid: 700, savings: 300, act: 'P1' }],
    };
    const res = run();
    expect(res.allowanceChecks).toEqual([]);
    expect(res.issues.some(issue => issue.target === 'priorita-indennita-2027' || issue.target.startsWith('adeg-'))).toBe(false);
    expect(res.performanceBudget).toEqual({
      availableTotal: 7400000,
      availableVariable: 400000,
      availableStable: 7000000,
      nonPerformanceAllocated: 100000,
    });
    expect(res.closeout).toMatchObject({
      savingsOnAgreed: 30000,
      unallocated: 7400000,
      expectedSavings: 7430000,
      status: 'DA_VERIFICARE', // qui manca almeno il 30% di Vnet in performance
    });
  });

  it('recupera le proposte già salvate senza riscrivere gli importi storici', () => {
    const { fund, run } = setup();
    fund.distribuzioneRisorseData.p_pianiWelfare = { stanziate: 562, risparmi: 12 };
    const before = structuredClone(fund);
    expect(run().rows).toContainEqual(expect.objectContaining({ institute: 'welfare', proposed: 562, recovered: 'p_pianiWelfare' }));
    expect(fund).toEqual(before);
  });

  it('garantisce corrispondenza esatta tra costituzione e distribuzione per le disposizioni di legge (in difetto e in eccesso)', () => {
    const { fund, a, entries, run } = setup();
    entries[4] = {
      ...entries[4],
      amount: 5000,
      provenance: {
        kind: 'e',
        statutoryCode: 'art45_dlgs36_2023',
        statutorySource: 'Art. 45, D.Lgs. 36/2023, come modificato dal D.Lgs. 209/2024 e dal D.L. 73/2025',
        title: 'Incentivi per funzioni tecniche relativi a lavori, servizi e forniture',
        destination: 'Incentivi per funzioni tecniche relativi a lavori, servizi e forniture',
        act: 'Titolo tecnico',
      },
    };
    expect(FundDataSchema.safeParse(fund).success).toBe(true);

    a.riparto2027 = { performanceParticipants: 5 };
    // Senza righe manuali in riparto2027, la riga vincolata generata rispecchia esattamente denominazione, norma e importo
    const initial = run();
    expect(initial.sources.find(s => s.id === 'tech')).toMatchObject({
      name: 'Incentivi per funzioni tecniche relativi a lavori, servizi e forniture',
      normativeSource: 'Art. 45, D.Lgs. 36/2023, come modificato dal D.Lgs. 209/2024 e dal D.L. 73/2025',
      capacity: 500000,
    });
    expect(initial.rows).toContainEqual(
      expect.objectContaining({ id: 'vincolo:tech', institute: 'statutory', source: 'tech', proposed: 5000 })
    );
    expect(initial.issues).toEqual([]);

    // In difetto (€ 4.000 invece di € 5.000) -> segnala scostamento
    a.riparto2027 = {
      performanceParticipants: 5,
      rows: [{ id: 'vincolo:tech', institute: 'statutory', source: 'tech', proposed: 4000 }],
    };
    expect(run().issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          target: 'vincolo:tech',
          message: expect.stringMatching(/deve corrispondere all’importo in costituzione \(€\s*5\.000,00\)/),
        }),
      ])
    );

    // In eccesso (€ 6.000 invece di € 5.000) -> segnala superamento
    a.riparto2027.rows![0].proposed = 6000;
    expect(run().issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          target: 'vincolo:tech',
          message: expect.stringMatching(/è superata di €\s*1\.000,00/),
        }),
      ])
    );

    // Allineato (€ 5.000) -> nessun rilievo
    a.riparto2027.rows![0].proposed = 5000;
    expect(run().issues).toEqual([]);
  });

  it('conserva la base variabile documentata quando è presente D.03 senza risorsa insieme a risorse escluse ex lett. e)', () => {
    const { entries, run } = setup();
    entries.push({
      id: 'ART37_CUT:d03-cap',
      component: 'VARIABLE',
      operation: 'DEDUCTION',
      competenceYear: 2027,
      amount: 1000,
      art23Treatment: 'SUBJECT',
      source: 'MANUAL',
      status: 'VALID',
      provenance: { code: 'D.03' },
    });
    // Variabili soggette = € 6.000 (entries[2]) - € 1.000 (entries[3]) - € 1.000 D.03 = basis € 4.000; esclusa = € 2.000
    const res = run();
    expect(res.basis).toBe(400000);
    expect(res.excluded).toBe(200000);
  });

  it('distingue O08 (in prevalenza a-f) dagli istituti ulteriori Sez. 5 (esclusi da prevalenza), verifica O/N15 stabile e separa economie 2028 in automatico', () => {
    const { fund, a, run } = setup();
    a.riparto2027 = {
      agreement: 'CCI 2027',
      rows: [
        // Vnet = 5000 euro -> performance min = 1500, majority min = 2501
        { id: 'r1', institute: 'individual', source: 'variable', proposed: 1500, agreed: 1500, paid: 1500 },
        { id: 'r2', institute: 'ordinaryNightHoliday', source: 'variable', proposed: 1100, agreed: 1100, paid: 1000, savings: 100 }, // O08 conta tra a-f -> group = 2600 >= 2501!
        { id: 'r3', institute: 'internalTeaching', source: 'variable', proposed: 400, agreed: 400, paid: 400 }, // N19 Sez. 5 NON conta in a-f
        { id: 'r4', institute: 'personal', source: 'variable', proposed: 200 }, // O/N15 su variabile -> issue copertura stabile
        { id: 'vincolo:tech', institute: 'statutory', source: 'tech', proposed: 2000, agreed: 2000, paid: 1500, savings: 500 },
      ],
    };
    const res = run();
    expect(res.proposal.group).toBe(260000);
    expect(res.proposal.majorityGap).toBe(0);
    expect(res.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ target: 'r4', message: expect.stringContaining('risorse stabili correnti') }),
      ])
    );
    // Ripartizione economie: stabile libero (70000), variabile libero unallocated (5000 - (1500+1100+400) = 2000) + 100 savings = 2100, vincolate = 500
    expect(res.closeout.stableCarryoverSavings).toBe(7000000);
    expect(res.closeout.variableBudgetSavings).toBe(210000);
    expect(res.closeout.restrictedSavings).toBe(50000);
    // Also verify projectVacationAllowance2027 accepts combined total
    expect(projectVacationAllowance2027({ previousYearCombinedTotal: 1560, vacationDays: 10 })).toMatchObject({
      dailyAmount: 5,
      eligible: true,
      amount: 50,
    });
    expect(FundDataSchema.safeParse(fund).success).toBe(true);
  });

  it('genera automaticamente in tempo reale performance, progetti e consuntivo Fase 2 con split variabile/stabile', () => {
    const { fund, a, run } = setup();
    // Stabile libera = 70.000, Variabile libera = 5.000 -> Free = 75.000.
    // Impostiamo 65.000 su shifts stabile -> residuo performance = 10.000 (5.000 variabile + 5.000 stabile).
    a.riparto2027 = {
      phase: 'distribution',
      rows: [{ id: 'shifts-1', institute: 'shifts', source: 'stable', proposed: 65000, paid: 65000 }],
      organisationalProjects: [
        { id: 'p1', title: 'Progetto sicurezza', amount: 1000, paid: 700, savings: 300 },
      ],
      performanceConsuntivo: {
        individualPaid: 5000,
        individualSavings: 0,
        organisationalPaid: 3500,
        organisationalSavings: 500,
      },
    };
    fund.distribuzioneRisorseData.criteri_percPerfIndividuale = 50; // 5.000 ind, 5.000 org (4.000 netta + 1.000 progetto)

    const res = run();
    expect(res.autoPerformanceActive).toBe(true);
    expect(res.proposal.freeBalance).toBe(0);
    expect(res.proposal.performance).toBe(500000); // tutta la variabile libera (5.000) coperta da N02
    expect(res.proposal.performanceGap).toBe(0);
    expect(res.rows.find(r => r.id === 'proposta-performance-2027:individual')).toMatchObject({
      institute: 'individual',
      source: 'variable',
      proposed: 5000,
      paid: 5000,
      savings: 0,
    });
    expect(res.rows.find(r => r.id === 'proposta-performance-2027:organisational')).toMatchObject({
      institute: 'organisational',
      source: 'stable',
      proposed: 4000,
      paid: 3500,
      savings: 500,
    });
    expect(res.rows.find(r => r.id === 'proposta-performance-2027:project:p1')).toMatchObject({
      institute: 'organisational',
      source: 'stable',
      proposed: 1000,
      paid: 700,
      savings: 300,
    });
    // Economie automatiche Fase 2: 500 (org netta) + 300 (progetto) = 800 su stabile; 2.000 vincolate non assegnate su tech
    expect(res.closeout.savingsOnAgreed).toBe(80000);
    expect(res.closeout.stableCarryoverSavings).toBe(80000);
    expect(res.closeout.variableBudgetSavings).toBe(0);
    expect(FundDataSchema.safeParse(fund).success).toBe(true);
  });
});
