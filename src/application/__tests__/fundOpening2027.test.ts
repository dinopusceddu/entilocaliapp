import { describe, expect, it } from 'vitest';
import { createEmptyFundData } from '../../domain/emptyFund';
import { hasSavedFundWork } from '../../features/wizard2026/entry/detectFundDataPresence';
import type { NormativeData } from '../../domain';
import { openingRequirements } from '../../domain/fundOpening2027';
import { AnnualDataSchema } from '../../schemas/fundDataSchemas';
import { proposeFrom2026 } from '../readFundOpening2026';

const normative = { riferimenti_normativi: {} } as NormativeData;
function closedPractice() {
  const fund = createEmptyFundData(2026);
  fund.metadata = { snapshotStatus: 'CLOSED' };
  fund.annualData.art33ManualDecision = 'DO_NOT_APPLY';
  fund.annualData.hasDirigenza = false;
  fund.annualData.documentMetadata = { numeroDetermina: '12', numVerbaleRevisori: '4' };
  return fund;
}

describe('Apertura documentale del Fondo 2027', () => {
  it('distingue una pratica vuota da un importo di apertura salvato, compreso zero', () => {
    const annual2027 = createEmptyFundData(2027);
    expect(hasSavedFundWork(annual2027, 2027)).toBe(false);
    annual2027.annualData.aperturaFondo2027 = { source: 'external' };
    expect(hasSavedFundWork(annual2027, 2027)).toBe(false);
    annual2027.annualData.aperturaFondo2027.stableAmount = 0;
    expect(hasSavedFundWork(annual2027, 2027)).toBe(true);
    annual2027.annualData.aperturaFondo2027.stableAmount = 100000;
    expect(hasSavedFundWork(annual2027, 2027)).toBe(true);
    const prior = createEmptyFundData(2026);
    prior.fondoAccessorioDipendenteData.st_art79c1_art67c1_unicoImporto2017 = 100000;
    expect(hasSavedFundWork(prior, 2026)).toBe(true);
  });
  it('conserva i riferimenti di una pratica priva di importi e richiede il riscontro del revisore', () => {
    const source = closedPractice();
    const before = structuredClone(source);
    const proposal = proposeFrom2026(source, normative);
    expect(proposal.stableAmount).toBeUndefined();
    expect(proposal.determination).toBe('12');
    expect(openingRequirements(proposal)).toContain('Importo della parte stabile 2026');
    expect(proposal.confirmed).toBeUndefined();
    expect(source).toEqual(before);
  });
  it('conserva lo zero esplicito, la bozza incompleta e i rilievi nei rispettivi prospetti', () => {
    const annual = closedPractice().annualData;
    annual.annoRiferimento = 2027;
    annual.aperturaFondo2027 = { source: 'external', stableAmount: 0, fundNotes: 'verifica del riparto', limitNotes: 'acquisire allegato' };
    const saved = AnnualDataSchema.parse(JSON.parse(JSON.stringify(annual)));
    expect(saved.aperturaFondo2027).toEqual(annual.aperturaFondo2027);
    expect(openingRequirements(saved.aperturaFondo2027!)).toContain('Verifica sugli atti 2026 e sul verbale del revisore');
    expect(openingRequirements(saved.aperturaFondo2027!)).not.toContain('Importo della parte stabile 2026');
  });

  it('conserva il riscontro senza estremi e mantiene aperte le condizioni del revisore', () => {
    const saved = AnnualDataSchema.parse({ ...createEmptyFundData(2027).annualData, aperturaFondo2027: {
      stableAmount: 0, actsVerified: true, area: 'employees', outcome: 'favorable',
    } });
    expect(saved.aperturaFondo2027?.actsVerified).toBe(true);
    expect(openingRequirements(saved.aperturaFondo2027!)).toEqual([]);
    expect(openingRequirements({ ...saved.aperturaFondo2027, outcome: 'conditional' }))
      .toContain('Conferma delle condizioni poste dal revisore');
    expect(openingRequirements({ stableAmount: 100000, actsVerified: true })).toEqual([]);
  });
  it('rifiuta una pratica riferita a un esercizio diverso', () => {
    expect(() => proposeFrom2026(createEmptyFundData(2025), normative)).toThrow('Esercizio');
  });
});
