import { describe, expect, it } from 'vitest';
import { createEmptyFundData } from '../../../domain/emptyFund';
import { resolveDl25Instruction2027 } from '../dl25Instruction2027';
import { resolveStable2027 } from '../stable2027';
import { FundDataSchema } from '../../../schemas/fundDataSchemas';

function setup() {
  const fund = createEmptyFundData(2027, 'Comune sintetico');
  const annual = fund.annualData;
  const fad = fund.fondoAccessorioDipendenteData;
  annual.entityClassification = { entityType: 'COMUNE' };
  annual.aperturaFondo2027 = { stableAmount: 176400, source: 'external', area: 'employees',
    outcome: 'favorable', confirmed: true, determination: 'Determina 2026', schedule: 'Allegato A', review: 'Verbale 2026' };
  annual.risorseStabili2027 = { baseSubject: 175000, baseSource: 'Prospetto 2026', rows: { d: { source: 'Delibera 2027' } } };
  const instruction = { decision: 'ADDITIONAL' as 'ADDITIONAL' | 'TOTAL' | 'NOT_EXERCISED' | undefined, confirmed: true,
    salarySource: 'Prospetto tabellari 2023', stableSource: 'Stabile certificata 2025', eqSource: 'Bilancio EQ 2025',
    personnelSource: 'Prospetto 2027', spendingLimit: 700000, spendingAfter: 670000, budgetReview: 'Verbale 2027' };
  const facts = { stipendiTabellari2023NonDirigenti: 500000, fondoStabile2025Certificato: 198000, budgetEq2025: 30000,
    priorCumulativeApplied: 0, priorStockProvenance: 'Prospetto 2026', instruction2027: instruction };
  annual.dl25 = facts;
  fad.st_incrementoDL25_2025 = 5000;
  return { fund, annual, fad, instruction, facts };
}

describe('Istruttoria D.L. 25 nella stabile 2027', () => {
  it('riusa la base 2023/2025 e iscrive solo lo stanziamento, fuori limite', () => {
    const { fund, annual, fad } = setup();
    expect(FundDataSchema.safeParse(fund).success).toBe(true);
    expect(resolveDl25Instruction2027(annual, fad)).toMatchObject({
      threshold: 240000, baseline: 228000, maximum: 12000, remaining: 12000, after: 7000,
      status: 'Incremento disposto', amount: 5000,
    });
    expect(resolveStable2027(annual, fad).rows.find(row => row.letter === 'd')).toMatchObject({
      excluded: true, newAmount: 5000, qualified: true,
    });
  });
  it('riconcilia il totale atto con il consolidato e conserva intera la quota aggiuntiva', () => {
    const { annual, fad, facts, instruction } = setup();
    facts.priorCumulativeApplied = 3000;
    instruction.decision = 'TOTAL';
    expect(resolveDl25Instruction2027(annual, fad)).toMatchObject({ remaining: 9000, amount: 2000 });
    fad.st_incrementoDL25_2025 = 3000;
    expect(resolveDl25Instruction2027(annual, fad).amount).toBe(0);
    fad.st_incrementoDL25_2025 = 5000;
    instruction.decision = 'ADDITIONAL';
    expect(resolveDl25Instruction2027(annual, fad).amount).toBe(5000);
    instruction.decision = 'TOTAL';
    fad.st_incrementoDL25_2025 = 2999.99;
    expect(resolveDl25Instruction2027(annual, fad).amount).toBeUndefined();
  });
  it('separa l’assenza di decisione, lo zero disposto e la capacità esaurita', () => {
    const { annual, fad, facts, instruction } = setup();
    fad.st_incrementoDL25_2025 = undefined;
    instruction.decision = undefined;
    expect(resolveDl25Instruction2027(annual, fad).status).toBe('Istruttoria da completare');
    instruction.decision = 'NOT_EXERCISED';
    expect(resolveDl25Instruction2027(annual, fad)).toMatchObject({ status: 'Facoltà non esercitata', amount: 0 });
    facts.fondoStabile2025Certificato = 210000;
    instruction.decision = undefined;
    expect(resolveDl25Instruction2027(annual, fad)).toMatchObject({ status: 'Nessuna capacità residua', amount: 0 });
  });
  it('mantiene in bozza atti sopra capacità, spesa e asseverazione mancanti', () => {
    const { annual, fad, instruction } = setup();
    fad.st_incrementoDL25_2025 = 12000.01;
    expect(resolveDl25Instruction2027(annual, fad).amount).toBeUndefined();
    fad.st_incrementoDL25_2025 = 5000;
    instruction.spendingAfter = 700001;
    expect(resolveDl25Instruction2027(annual, fad).amount).toBeUndefined();
    instruction.spendingAfter = 670000;
    instruction.budgetReview = '';
    expect(resolveDl25Instruction2027(annual, fad)).toMatchObject({ remaining: 12000, status: 'Istruttoria da completare', amount: undefined });
  });
  it('ammette per la Comunità montana la sola quota trasferita, dopo i riscontri', () => {
    const { annual, fad, instruction } = setup();
    annual.entityClassification = { entityType: 'COMUNITA_MONTANA' };
    expect(resolveDl25Instruction2027(annual, fad)).toMatchObject({ scope: 'TRANSFER_ONLY', threshold: undefined, amount: undefined });
    Object.assign(instruction, { transferCeiling: 6000, transferActs: 'Atti Comuni aderenti', donorReview: 'Certificazione riduzione permanente pari importo',
      receiverReview: 'Riscontro ricevente', budgetReview: 'Asseverazione 2027' });
    expect(resolveDl25Instruction2027(annual, fad)).toMatchObject({ scope: 'TRANSFER_ONLY', remaining: 6000, amount: 5000 });
  });
});
