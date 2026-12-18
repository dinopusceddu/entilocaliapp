import { describe, expect, it } from 'vitest';
import type { AnnualData } from '../../../domain';
import { createEmptyAnnualData } from '../../../domain/emptyFund';
import { overtimeFadKeys } from '../../../domain/overtime2027';
import { resolveOvertime2027 } from '../overtime2027';

const ordinary: AnnualData = { ...createEmptyAnnualData(2027), hasDirigenza: false, fondoLavoroStraordinario: 10000 };

describe('istruttoria straordinario 2027', () => {
  it('projects both sides of a transfer without counting a movement already in the opening amounts', () => {
    const fad = { [overtimeFadKeys.stable]: 2000 };
    const annual = { ...ordinary, straordinario2027: { stable: { act: 'R-1', ordinaryNet: false, consolidated: false } } };
    expect(resolveOvertime2027(annual, fad)).toMatchObject({ ordinary: 10000, stableAddition: 0 });
    expect(resolveOvertime2027(annual, fad, true)).toMatchObject({ ordinary: 8000, stableAddition: 2000 });
    const reconciled = { ...ordinary, fondoLavoroStraordinario: 8000, straordinario2027: {
      stable: { act: 'R-1', ordinaryNet: true, consolidated: true, confirmed: true },
    } };
    expect(resolveOvertime2027(reconciled, fad)).toMatchObject({ ordinary: 8000, stableAddition: 0 });
    expect(resolveOvertime2027(reconciled, fad)).toEqual(resolveOvertime2027(reconciled, fad));
  });

  it('qualifies the agreed funding share separately from the gross increment already in the opening amount', () => {
    const annual = { ...ordinary, incrementoFondoStraordinario: 2000, straordinario2027: {
      increment: { act: 'I-1', ordinaryIncludes: true, confirmed: true },
    } };
    const fad = { [overtimeFadKeys.deduction]: 1000 };
    const pending = resolveOvertime2027(annual, fad);
    expect(pending).toMatchObject({ ordinary: 10000, fundDeduction: 0 });
    expect(pending.incrementIssue).toContain('previa contrattazione');
    const agreed = { ...annual, straordinario2027: { increment: { ...annual.straordinario2027.increment, agreement: 'CCI-1' } } };
    expect(resolveOvertime2027(agreed, fad)).toMatchObject({ ordinary: 10000, fundDeduction: 1000 });
    expect(resolveOvertime2027({ ...agreed, hasDirigenza: true }, fad)).toMatchObject({ ordinary: 10000, fundDeduction: 0 });
  });

  it('consumes only the residual balance of the previous year and leaves a forecast in draft', () => {
    const fad = { [overtimeFadKeys.savings]: 2000 };
    const annual = { ...ordinary, straordinario2027: { savings: { origin: 2026, act: 'C-1', used: 700, confirmed: true } } };
    expect(resolveOvertime2027(annual, fad)).toMatchObject({ variableAddition: 1300, subject: 10000 });
    annual.straordinario2027.savings.origin = 2027;
    expect(resolveOvertime2027(annual, fad)).toMatchObject({ variableAddition: 0 });
    expect(resolveOvertime2027(ordinary, fad, true)).toMatchObject({ variableAddition: 0 });
  });

  it('distinguishes the funding source and the exclusion title', () => {
    const annual: AnnualData = { ...ordinary, straordinario2027: { specific: [
      { id: 'one', kind: 'elezioni', amount: 800, treatment: 'excluded', confirmed: true, fundingTitle: 'E-1', exclusionTitle: 'R-1' },
      { id: 'two', kind: 'calamita', amount: 400, treatment: 'excluded', confirmed: true, fundingTitle: 'C-1' },
      { id: 'three', kind: 'altro', amount: 200, treatment: 'included', confirmed: true, fundingTitle: 'A-1' },
    ] } };
    const result = resolveOvertime2027(annual, {});
    expect(result).toMatchObject({ excluded: 800, total: undefined, subject: 10200 });
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toContain('titolo di esclusione');
    annual.straordinario2027!.specific!.splice(1, 1);
    expect(resolveOvertime2027(annual, {})).toMatchObject({ total: 11000 });
  });

  it('esclude automaticamente S.17 e S.18 ex lege e applica le riduzioni R.04 e R.09 su quote soggette ed escluse', () => {
    const annual: AnnualData = {
      ...ordinary,
      straordinario2027: {
        specific: [
          { id: 'tax', sourceCode: 'S.17', amount: 3000, confirmed: true },
          { id: 'cds', sourceCode: 'S.18', amount: 2000, confirmed: true },
        ],
        reductions: [
          { id: 'cap-cut', code: 'R.04', amount: 1500, confirmed: true },
          { id: 'ext-rev', code: 'R.09', amount: 500, treatment: 'excluded', confirmed: true },
        ],
      },
    };
    const res = resolveOvertime2027(annual, {});
    expect(res.issues).toEqual([]);
    expect(res).toMatchObject({
      ordinary: 10000,
      subject: 8500,
      excluded: 4500,
      total: 13000,
      reductionSubject: 1500,
      reductionExcluded: 500,
      totalReductions: 2000,
    });

    // Riduzione oltre la capienza delle risorse soggette -> segnala in issues
    annual.straordinario2027!.reductions = [
      { id: 'over', code: 'R.04', amount: 12000, confirmed: true },
    ];
    const over = resolveOvertime2027(annual, {});
    expect(over.issues.some(msg => msg.includes('superano la dotazione ordinaria'))).toBe(true);
    expect(over.subject).toBe(0);
  });
});
