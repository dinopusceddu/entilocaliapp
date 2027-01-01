import { describe, expect, it } from 'vitest';
import { createEmptyFundData } from '../../../domain/emptyFund';
import { AreaQualifica, LivelloPeo, TipoMaggiorazione, type CalculationResult, type FundLedgerEntry } from '../../../domain';
import { FundDataSchema } from '../../../schemas/fundDataSchemas';
import { deriveCanonicalFundResult } from '../../calculation/canonicalFundLedger';
import { calculateAllowance2027, fixedAmountPatch, resolveUses2027 } from '../uses2027';

function setup() {
  const fund = createEmptyFundData(2027);
  const a = fund.annualData;
  const d = fund.distribuzioneRisorseData;
  const absent = { mode: 'notApplicable' as const, source: 'Prospetto personale 2027' };
  const doc = { mode: 'document' as const, source: 'Prospetto personale 2027', period: 'gennaio–dicembre 2027' };
  a.entityClassification = { entityType: 'COMUNE' };
  a.costituzione2027 = { adoption: 'adopted', constitutiveAct: 'Atto 2027', enactedTotal: 107000 };
  a.utilizzi2027 = { residuesReview: 'Contabilità 2027', fixed: { progression: doc, allowance: absent, nursery: absent, formerVIII: absent } };
  d.u_diffProgressioniStoriche = 30000;
  const base = { source: 'MANUAL', operation: 'ADDITION', art23Treatment: 'SUBJECT', status: 'VALID', competenceYear: 2027 } as const;
  const entries: FundLedgerEntry[] = [
    { ...base, id: 'stable', amount: 100000, component: 'STABLE' },
    { ...base, id: 'ART37_B', amount: 0, component: 'STABLE', art23Treatment: 'EXCLUDED' },
    { ...base, id: 'ordinary', amount: 5000, component: 'VARIABLE' },
    { ...base, id: 'legal', amount: 2000, component: 'VARIABLE', art23Treatment: 'EXCLUDED',
      provenance: { destination: 'Incentivo tecnico', act: 'Atto L1' } },
  ];
  const run = () => resolveUses2027(a, d, { canonicalFund: deriveCanonicalFundResult(entries) } as CalculationResult);
  return { fund, a, d, entries, run, review: a.utilizzi2027 };
}

describe('Disponibilità 2027 ex art. 38, comma 1', () => {
  it('alimenta gli oneri dall’elenco e applica la lettera c) a un Comune non destinatario', () => {
    const { a, d, review, entries } = setup();
    a.risorseStabili2027 = { ripartoStatus: 'nonRecipient', ripartoSource: 'Riscontro sintetico' };
    entries[1] = { ...entries[1], id: 'ART37_C', amount: 1000 };
    const mode = { mode: 'personnel', source: 'Prospetto paghe', period: '2027' } as const;
    review.fixed!.allowance = mode;
    review.fixed!.progression = mode;
    const employees = [{
      id: '1', fullYearService: true, areaQualifica: AreaQualifica.ISTRUTTORE,
      livelloPeoStoriche: LivelloPeo.C2, numeroDifferenziali: 1, tipoMaggiorazione: TipoMaggiorazione.POLIZIA_LOCALE,
    }, {
      id: '2', fullYearService: false, assunzioneDate: '2027-07-01', partTimePercentage: 50,
      areaQualifica: AreaQualifica.ISTRUTTORE, progressionOutsideFund: true,
    }];
    const result = { canonicalFund: deriveCanonicalFundResult(entries) } as CalculationResult;
    const model = resolveUses2027(a, d, result, employees);
    expect(model.allowance).toMatchObject({ first: 192.36, second: 412.47, increment: 123.93, annual: 604.83,
      priorityUsed: 123.93, incrementEstimated: false, needed: false });
    expect(model.rows.find(item => item.kind === 'progression')).toMatchObject({ personnelAmount: 1634.82, effective: 1634.82 });
    expect(model.fixed).toBe(2239.65);
    expect(resolveUses2027(a, d, result, []).rows.find(item => item.kind === 'allowance')).toMatchObject({ effective: undefined });
    Object.assign(review.fixed!.progression!, { releaseMode: 'before', releaseAmount: 100, releaseSource: 'Elenco', releaseCause: 'cessation' });
    expect(resolveUses2027(a, d, result, employees).fixed).toBe(2239.65);
  });
  it('riusa €107.000 e espone €77.000 disponibili, di cui €75.000 privi del vincolo', () => {
    const { fund, run } = setup();
    expect(FundDataSchema.safeParse(fund).success).toBe(true);
    expect(run()).toMatchObject({ total: 107000, stable: 100000, variable: 7000, fixed: 30000, available: 77000,
      restricted: 2000, restrictedVariable: 2000, free: 75000, stableFree: 70000, variableFree: 5000, issues: [] });
  });

  it('conserva lo zero documentato di F06 e lo distingue da un importo mancante', () => {
    const { fund, d, review, run } = setup();
    review.fixed!.formerVIII = { mode: 'document', source: 'Prospetto personale 2027', period: '2027' };
    expect(run().rows.find(row => row.kind === 'formerVIII')).toMatchObject({
      document: undefined,
      effective: undefined,
      issues: ['Completa il totale documentato o i dati aggregati selezionati.'],
    });

    Object.assign(d, fixedAmountPatch(d, 'formerVIII', 0));
    const saved = FundDataSchema.parse(JSON.parse(JSON.stringify(fund)));
    expect(saved.distribuzioneRisorseData?.u_indennitaEx8QF?.stanziate).toBe(0);
    expect(run().rows.find(row => row.kind === 'formerVIII')).toMatchObject({ document: 0, effective: 0, issues: [] });
    expect(run()).toMatchObject({ fixed: 30000, available: 77000 });
  });
  it('riconcilia €32.000 − €2.000 e il totale €30.000 già aggiornato', () => {
    const { review, d, run } = setup();
    const row = review.fixed!.progression!;
    Object.assign(row, { releaseMode: 'before', releaseAmount: 2000, releaseSource: 'Cessazioni 2026', releaseCause: 'cessation' });
    d.u_diffProgressioniStoriche = 32000;
    expect(run()).toMatchObject({ released: 2000, fixed: 30000, available: 77000 });
    row.releaseMode = 'after';
    d.u_diffProgressioniStoriche = 30000;
    expect(run()).toMatchObject({ released: 2000, fixed: 30000, available: 77000 });
  });
  it('calcola i semestri dai valori ufficiali e non somma l’incremento già compreso', () => {
    const { review, entries, d, run } = setup();
    const cohorts = [{ id: 'A', area: 'instructors', units: 10, percent: 100, firstMonths: 6, secondMonths: 6 },
      { id: 'B', area: 'instructors', units: 2, percent: 50, firstMonths: 0, secondMonths: 3 }] as const;
    expect(calculateAllowance2027([...cohorts])).toMatchObject({ first: 1923.60, second: 2887.29, increment: 867.51, annual: 4810.89 });
    review.fixed!.allowance = { ...review.fixed!.progression, cohorts: [...cohorts], includesIncrement: true };
    d.u_indennitaComparto = 4810.89;
    entries[1] = { ...entries[1], amount: 1000 };
    expect(run()).toMatchObject({ fixed: 34810.89, allowance: { incrementEstimated: false, priorityUsed: 867.51 } });
    review.decree = 'Decreto di riparto';
    expect(run().allowance.incrementEstimated).toBe(false);
    review.fixed!.allowance.includesIncrement = false;
    d.u_indennitaComparto = 3943.38;
    expect(run().fixed).toBe(34810.89);
  });
  it('separa residui con vincolo, blocca il doppio utilizzo e rileva lo scoperto stabile', () => {
    const { review, d, run } = setup();
    const one = { id: 'RES', year: 2025, amount: 1500, origin: 'VARIABLE' as const,
      reference: 'cap. 123, r. 4', act: 'Atto di riaccertamento', restriction: 'Progetto' };
    review.residues = [one];
    expect(run()).toMatchObject({ residueTotal: 1500, available: 78500, free: 75000 });
    review.residues.push({ ...one, id: 'dup' });
    expect(run()).toMatchObject({ residueTotal: 0, available: 77000 });
    review.residues = [];
    d.u_diffProgressioniStoriche = 105000;
    expect(run()).toMatchObject({ stableGap: 5000, available: 2000 });
  });
  it('mostra quale importo usa quando il calcolo aggregato differisce dal documento', () => {
    const { review, run } = setup();
    const row = review.fixed!.progression!;
    row.cohorts = [{ id: 'G', units: 10, percent: 100, months: 12, fundMonthly: 245 }];
    expect(run().rows[0]).toMatchObject({ difference: 600, document: 30000, aggregate: 29400, effective: 30000 });
    row.mode = 'aggregate';
    expect(run().rows[0]).toMatchObject({ difference: 600, effective: 29400 });
  });

  it('calcola l’indennità giornaliera ferie O16 dall’elenco personale usando somma 2026 e giorni ferie 2027', () => {
    const { a, d, entries } = setup();
    const employees = [
      {
        id: 'emp-1',
        fullYearService: true,
        areaQualifica: AreaQualifica.ISTRUTTORE,
        previousYearAllowancesTotal: 1560, // 1560 / 312 = € 5,00 >= 3,00 -> 28 * 5 = € 140,00
        vacationDays2027: 28,
      },
      {
        id: 'emp-2',
        fullYearService: true,
        areaQualifica: AreaQualifica.ISTRUTTORE,
        previousYearAllowancesTotal: 900, // 900 / 312 = € 2,88 < 3,00 -> € 0,00
        vacationDays2027: 28,
      },
    ];
    const result = { canonicalFund: deriveCanonicalFundResult(entries) } as CalculationResult;
    const model = resolveUses2027(a, d, result, employees);
    expect(model.personnelVacation).toEqual({
      total: 140,
      eligibleCount: 1,
      evaluatedCount: 2,
    });
  });
});
