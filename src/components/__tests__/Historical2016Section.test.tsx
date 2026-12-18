import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createEmptyFundData } from '../../domain/emptyFund';
import { Historical2016Section } from '../Historical2016Section';

beforeEach(() => {
  cleanup();
});

describe('Historical2016Section - flag fonti del quadro documentale', () => {
  it('accetta il totale ente senza richiedere le componenti e le rende consultabili', () => {
    const history = createEmptyFundData(2027).historicalData;
    history.manualPersonalFundLimit2016 = 2165071;
    history.quadroStorico2016 = { scope: 'entity', perimeter: 'Definito nella relazione' };
    const { rerender } = render(<Historical2016Section defaultOpen history={history} disabled={false} update={vi.fn()} />);
    expect(screen.getByText(/Limite storico 2016 acquisito.*2\.165\.071,00/)).toBeVisible();
    expect(screen.queryByText(/Da acquisire o qualificare/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Mostra componenti/ }));
    expect(screen.getAllByText(/Dettaglio facoltativo/)).toHaveLength(5);
    rerender(<Historical2016Section defaultOpen history={{...history, quadroStorico2016: {scope: 'partial'}}} disabled={false} update={vi.fn()} />);
    expect(screen.queryByText(/Limite storico 2016 acquisito/)).toBeNull();
    expect(screen.getAllByText(/Da acquisire o qualificare/)).toHaveLength(5);
  });
  it('nasconde il riquadro delle fonti per default e lo apre al clic sul flag', () => {
    const fund = createEmptyFundData(2027);

    render(
      <Historical2016Section
        history={fund.historicalData}
        disabled={false}
        update={vi.fn()}
      />
    );

    const checkbox = screen.getByRole('checkbox', {
      name: /Vuoi introdurre le fonti del quadro documentale\?/i,
    }) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    expect(screen.queryByLabelText(/Fonte del totale 2016/i)).not.toBeInTheDocument();

    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    expect(screen.getByLabelText(/Fonte del totale 2016/i)).toBeInTheDocument();
  });

  it('mostra automaticamente il riquadro se sono già presenti fonti salvate', () => {
    const fund = createEmptyFundData(2027);
    fund.historicalData.quadroStorico2016 = {
      source: 'Determina 12/2016',
    };

    render(
      <Historical2016Section
        history={fund.historicalData}
        disabled={false}
        update={vi.fn()}
      />
    );

    const checkbox = screen.getByRole('checkbox', {
      name: /Vuoi introdurre le fonti del quadro documentale\?/i,
    }) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    expect(screen.getByLabelText(/Fonte del totale 2016/i)).toBeInTheDocument();
  });

  it('nasconde il confronto tetto 2026 per default, lo apre al clic o se già valorizzato', () => {
    const emptyFund = createEmptyFundData(2027);

    const { rerender } = render(
      <Historical2016Section
        history={emptyFund.historicalData}
        disabled={false}
        update={vi.fn()}
      />
    );

    const toggle2026 = screen.getByRole('checkbox', {
      name: /Vuoi confrontare il tetto adeguato indicato in atti 2026 diversi\?/i,
    }) as HTMLInputElement;
    expect(toggle2026.checked).toBe(false);
    expect(
      screen.queryByLabelText(/Tetto adeguato da prospetto 2026/i)
    ).not.toBeInTheDocument();

    fireEvent.click(toggle2026);
    expect(toggle2026.checked).toBe(true);
    expect(screen.getByLabelText(/Tetto adeguato da prospetto 2026/i)).toBeInTheDocument();

    const populatedFund = createEmptyFundData(2027);
    populatedFund.historicalData.quadroStorico2016 = {
      adjustedReported: 210000,
    };

    rerender(
      <Historical2016Section
        key="populated"
        history={populatedFund.historicalData}
        disabled={false}
        update={vi.fn()}
      />
    );

    expect(screen.getByLabelText(/Tetto adeguato da prospetto 2026/i)).toBeInTheDocument();
  });
});
