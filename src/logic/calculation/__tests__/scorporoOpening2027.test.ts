import { describe, expect, it } from 'vitest';
import { createEmptyFundData } from '../../../domain/emptyFund';
import { reconcileCompartmentOpening, type Art60OpeningCohort } from '../../../domain/compartmentOpening2027';
import { openingRequirements, type FundOpening2027 } from '../../../domain/fundOpening2027';
import { AnnualDataSchema } from '../../../schemas/fundDataSchemas';
import { buildCanonicalFundLedger } from '../canonicalFundLedger';
import { resolveDl25Instruction2027 } from '../dl25Instruction2027';
import { calculateAllowance2027 } from '../../distribution/uses2027';

const row = { units: 1, term: 'permanent', eligibility: 'inScope', area: 'ISTRUTTORE' } as const;
const population: Art60OpeningCohort[] = [
  { ...row, id: 'native', hours: 'native', percentage: 50 },
  { ...row, id: 'converted', hours: 'converted', percentage: 50 },
  { ...row, id: 'fixed', hours: 'full', term: 'fixed' },
  { ...row, id: 'later', term: 'fixed', eligibility: 'afterDate' },
];
function base(): FundOpening2027 {
  return { source: 'external', stableAmount: 100000, determination: 'Determina 2026', schedule: 'Allegato A', review: 'Verbale',
    area: 'employees', outcome: 'favorable', confirmed: true, compartment60: {
      actAmount: 282, included: 282, actSource: 'Allegato A, riga art. 60', rosterSource: 'Prospetto 1 gennaio 2026',
      rosterComplete: true, population, gross: 100382, deductions: 382, stockSource: 'Allegato A, stabile',
    } };
}

describe('Scorporo nel raccordo 2026–2027', () => {
  it('applica alla riduzione €9,40 per 12 mensilità e 2,5 unità di Istruttori', () => {
    const opening = base();
    expect(reconcileCompartmentOpening(opening)).toMatchObject({ analytic: 282, act: 282, included: 282, beforeScorporo: 100282,
      otherDeductions: 100, reconstructed: 100000, additional: 0, figurative: 282, difference: 0, blocking: [] });
    opening.compartment60 = { ...opening.compartment60, population: population.slice(0, 2) };
    const counted = reconcileCompartmentOpening(opening);
    expect(counted.result.ftePerArea.ISTRUTTORE).toBe(1.5);
    expect(counted.analytic).toBe(169.20);
  });

  it('conserva la netta con una pendenza documentale e impedisce la conferma in caso di scostamento', () => {
    const opening = base();
    opening.compartment60 = { ...opening.compartment60, rosterComplete: false };
    expect(reconcileCompartmentOpening(opening)).toMatchObject({ analytic: undefined, additional: 0, status: 'Importo riscontrato nell’atto' });
    expect(openingRequirements(opening)).toEqual([]);
    opening.compartment60 = { ...opening.compartment60, actAmount: 182, rosterComplete: true };
    expect(reconcileCompartmentOpening(opening)).toMatchObject({ difference: 100, status: 'Scostamento da chiarire' });
    expect(openingRequirements(opening)).toContain('Riconcilia lo scostamento tra il prospetto del personale e l’atto 2026.');
    expect(opening.stableAmount).toBe(100000);
    opening.compartment60.population = [population[0], { ...population[1], hours: undefined }];
    const incomplete = reconcileCompartmentOpening(opening);
    expect(incomplete.analytic).toBeUndefined();
    expect(incomplete.rowIssues[0].message).toContain('origine del part-time');
  });

  it('conserva il computo figurativo una volta e la capacità del D.L. 25 ancorata alla base 2025', () => {
    const fund = createEmptyFundData(2027);
    const annual = fund.annualData;
    annual.entityClassification = { entityType: 'COMUNE' };
    annual.aperturaFondo2027 = base();
    annual.risorseStabili2027 = { baseSubject: 100000, baseSource: 'Prospetto base' };
    annual.dl25 = { stipendiTabellari2023NonDirigenti: 500000, fondoStabile2025Certificato: 198000, budgetEq2025: 30000,
      priorCumulativeApplied: 0, priorStockProvenance: 'Certificato 2026' };
    const fad = fund.fondoAccessorioDipendenteData;
    fad.st_art60c2_CCNL2026_decurtazioneIndennitaComparto = 999;
    expect(AnnualDataSchema.parse(annual).aperturaFondo2027?.compartment60?.population).toHaveLength(4);
    const run = () => buildCanonicalFundLedger({ year: 2027, annualData: annual, fadData: fad, sections: {} });
    const withScorporo = run();
    expect(withScorporo.verifiedStableTotal).toBe(100000);
    expect(withScorporo.verifiedArt23Subject).toBe(100282);
    expect(withScorporo.entries.filter(entry => entry.id.startsWith('ART60'))).toMatchObject([
      { id: 'ART60_ART23_FIGURATIVE', amount: 282, economicEffect: false },
    ]);
    const capacity = resolveDl25Instruction2027(annual, fad);
    expect(capacity.maximum).toBe(12000);
    // Control without scorporo: the gross economic amount counts once.
    annual.aperturaFondo2027 = { ...base(), stableAmount: 100282, compartment60: { actAmount: 0, included: 0, actSource: 'Atto controllo' } };
    annual.risorseStabili2027.baseSubject = 100282;
    expect(run().verifiedStableTotal).toBe(100282);
    expect(run().verifiedArt23Subject).toBe(withScorporo.verifiedArt23Subject);
    expect(resolveDl25Instruction2027(annual, fad).maximum).toBe(capacity.maximum);
  });

  it('mantiene distinti il part-time nello scorporo storico e le spettanze dell’indennità 2027', () => {
    expect(calculateAllowance2027([{ id: 'in-i', area: 'instructors', units: 1, percent: 100, firstMonths: 6, secondMonths: 6 }]))
      .toMatchObject({ ordinaryFirst: 192.36, ordinarySecond: 192.36, increment: 82.62, annual: 467.34 });
  });

  it('conserva l’atto della rettifica e segnala una catena di importi incoerente', () => {
    const opening = base();
    opening.stableAmount = 99900;
    opening.compartment60 = { ...opening.compartment60, gross: 100282, stockSource: 'Allegato rettificato',
      originalBase: 100000, corrections: [{ from: 100000, to: 99900, act: 'Atto di rettifica', reason: 'Fonte corretta' }] };
    expect(reconcileCompartmentOpening(opening).blocking).toEqual([]);
    opening.compartment60.corrections![0].from = 200000;
    expect(reconcileCompartmentOpening(opening).blocking[0]).toContain('Riconcilia le rettifiche');
  });
});
