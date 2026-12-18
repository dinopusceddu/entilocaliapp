import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { FundOpening2027 } from '../../domain/fundOpening2027';
import { FundOpening2027Card } from '../FundOpening2027Card';

beforeEach(() => {
  cleanup();
});

describe('FundOpening2027Card - verifica semplificata della parte stabile certificata 2026', () => {
  it('mostra Parte stabile certificata 2026 e il flag revisori senza Area contrattuale, Esito o Condizioni, e abilita la conferma', () => {
    const Wrapper = () => {
      const [draft, setDraft] = useState<FundOpening2027>({ source: 'external' });
      return (
        <FundOpening2027Card
          draft={draft}
          disabled={false}
          onChange={setDraft}
          readPrevious={vi.fn().mockResolvedValue(undefined)}
        />
      );
    };

    render(<Wrapper />);

    expect(
      screen.getByLabelText(/Parte stabile certificata 2026 \(€\)/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Area contrattuale del verbale/i)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Esito del verbale/i)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Condizioni del revisore/i)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Altri dati dei prospetti 2026/i)
    ).not.toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', {
      name: /Conferma la parte stabile/i,
    }) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    const amountInput = screen.getByLabelText(/Parte stabile certificata 2026 \(€\)/i);
    fireEvent.change(amountInput, { target: { value: '100000' } });

    const verifyCheckbox = screen.getByRole('checkbox', {
      name: /Ho verificato che la parte stabile 2026 inserita è certificata dall’Organo di revisione/i,
    }) as HTMLInputElement;
    expect(verifyCheckbox.checked).toBe(false);
    expect(confirmBtn.disabled).toBe(true);

    fireEvent.click(verifyCheckbox);
    expect(verifyCheckbox.checked).toBe(true);
    expect(confirmBtn.disabled).toBe(false);

    fireEvent.click(confirmBtn);
    expect(screen.getByTestId('opening-2027-summary')).toHaveTextContent(/Confermata/i);
  });

  it('nasconde gli estremi atti 2026 per default, li apre al clic o se già valorizzati', () => {
    const { rerender } = render(
      <FundOpening2027Card
        draft={{ source: 'external' }}
        disabled={false}
        onChange={vi.fn()}
        readPrevious={vi.fn().mockResolvedValue(undefined)}
      />
    );

    const toggleActs = screen.getByRole('checkbox', {
      name: /Vuoi introdurre gli estremi degli atti 2026\?/i,
    }) as HTMLInputElement;
    expect(toggleActs.checked).toBe(false);
    expect(
      screen.queryByLabelText(/Determina o atto di costituzione vigente/i)
    ).not.toBeInTheDocument();

    fireEvent.click(toggleActs);
    expect(toggleActs.checked).toBe(true);
    expect(
      screen.getByLabelText(/Determina o atto di costituzione vigente/i)
    ).toBeInTheDocument();

    rerender(
      <FundOpening2027Card
        key="populated"
        draft={{ source: 'external', determination: 'Determina n. 12/2026' }}
        disabled={false}
        onChange={vi.fn()}
        readPrevious={vi.fn().mockResolvedValue(undefined)}
      />
    );

    expect(
      screen.getByLabelText(/Determina o atto di costituzione vigente/i)
    ).toBeInTheDocument();
  });
});
