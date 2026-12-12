import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FundLedgerEntry } from '../../domain';
import { createEmptyFundData } from '../../domain/emptyFund';
import { deriveCanonicalFundResult } from '../../logic/calculation/canonicalFundLedger';
import { Constitution2027Sections } from '../Constitution2027Sections';

const boundary = vi.hoisted(() => ({ state: {} }));
vi.mock('../../contexts/AppContext', () => ({ useAppContext: () => boundary }));
afterEach(cleanup);

function renderReduction(delta: number, treatment: 'SUBJECT' | 'EXCLUDED', stale = false) {
  const fundData = createEmptyFundData(2027, 'Comune sintetico');
  fundData.annualData.costituzione2027 = {
    reductions: [{
      id: 'cut', target: 'ART37_VAR:resource', amount: 1000, absorbed: 0,
      title: 'Rettifica', act: 'Atto sintetico', reason: 'Rettifica stanziamento',
    }],
  };
  const target: FundLedgerEntry = {
    id: 'ART37_VAR:resource', amount: 6500, source: 'MANUAL', operation: 'ADDITION',
    component: 'VARIABLE', art23Treatment: treatment, status: 'VALID', competenceYear: 2027,
  };
  boundary.state = {
    fundData,
    calculationResult: {
      canonicalFund: deriveCanonicalFundResult([target, {
        ...target, id: 'ART37_CUT:cut', amount: 1000, operation: 'DEDUCTION', status: 'UNDETERMINED',
      }]),
      compliance: {
        art23c2: {
          delta, status: stale ? 'STALE' : 'UNDETERMINED', comparisonReady: false,
          review2027: { limitReady: true },
        },
      },
    },
  };
  render(<Constitution2027Sections />);
}

describe('Margine stimato con una decurtazione pendente', () => {
  it.each([
    [73500, 'SUBJECT', '74.500,00'],
    [-2000, 'SUBJECT', '-1.000,00'],
    [73500, 'EXCLUDED', '73.500,00'],
  ] as const)('proietta il margine da %s con una riduzione %s', (delta, treatment, expected) => {
    renderReduction(delta, treatment);
    expect(screen.getByText('Margine dopo la proposta € ' + expected + '.')).toBeInTheDocument();
  });

  it('omette la proiezione quando il calcolo del limite è obsoleto', () => {
    renderReduction(73500, 'SUBJECT', true);
    expect(screen.queryByText(/Margine dopo la proposta/)).not.toBeInTheDocument();
  });
});
