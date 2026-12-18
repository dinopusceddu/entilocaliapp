import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CompensatoreDelegatoPage } from '../CompensatoreDelegatoPage';

const mockCtx = vi.hoisted(() => ({
  state: {},
  dispatch: vi.fn(),
}));

vi.mock('../../contexts/AppContext', () => ({
  useAppContext: () => mockCtx,
}));

beforeEach(() => {
  cleanup();
  mockCtx.dispatch.mockClear();
});

describe('CompensatoreDelegatoPage — CCNL 28.10.2026 solo post 01.01.2027', () => {
  it('mostra subito live le tariffe orarie 2027 e le sole 2 decorrenze 2027 senza pulsante Calcola', () => {
    render(<CompensatoreDelegatoPage />);

    // Solo le 2 decorrenze 2027 presenti
    expect(screen.getByRole('button', { name: 'Gen – Giu 2027' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dal 1° Lug 2027' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Calcola Compensi/i })).not.toBeInTheDocument();

    // Tariffe orarie subito visibili con C1 = € 2.055,86
    expect(screen.getByText('€ 2055,86')).toBeInTheDocument();
    expect(screen.getByText(/Straord\. \(RBO \+ 13ª\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Riposo sett\. \(RB\)/i)).toBeInTheDocument();
  });

  it('aggiorna in tempo reale straordinario, Banca delle ore e riposo settimanale lavorato', () => {
    render(<CompensatoreDelegatoPage />);

    const totaleEl = () => screen.getByTestId('totale-complessivo-straordinari').textContent;
    expect(totaleEl()).toBe('€ 0,00');

    // Inserisci 2 ore straordinario diurno
    const straordDiurno = screen.getByLabelText(/Diurno \(\+15%\)/i);
    fireEvent.change(straordDiurno, { target: { value: '2' } });
    expect(totaleEl()).not.toBe('€ 0,00');
    const totalePagamentoPieno = totaleEl();

    // Passa a Banca delle ore: liquida subito la sola maggiorazione (importo minore del pagamento integrale, ma > 0)
    const modalitaSelect = screen.getByLabelText(/Modalità di recupero straordinario/i);
    fireEvent.change(modalitaSelect, { target: { value: 'BANCA_ORE' } });
    expect(screen.getByText(/ℹ️ Banca delle Ore/i)).toBeInTheDocument();
    expect(screen.getByText(/31 dicembre dell’anno successivo/i)).toBeInTheDocument();
    expect(totaleEl()).not.toBe('€ 0,00');
    expect(totaleEl()).not.toBe(totalePagamentoPieno);

    // Aggiungi 3 ore di riposo settimanale lavorato
    const riposoInput = screen.getByLabelText(/Ore lavorate in giorno di riposo settimanale/i);
    fireEvent.change(riposoInput, { target: { value: '3' } });
    expect(
      screen.getByRole('heading', { name: /Riposo settimanale lavorato — Art\. 26/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/⚠️ Riposo settimanale lavorato/i)).toBeInTheDocument();
  });

  it('permette di passare al simulatore Arretrati, Costo Orario e Cedolino 2025-2027 dal rimando', () => {
    render(<CompensatoreDelegatoPage />);

    fireEvent.click(
      screen.getByRole('button', {
        name: /Apri Arretrati, Costo Orario e Cedolino 2025-2027/i,
      })
    );

    expect(mockCtx.dispatch).toHaveBeenCalledWith({
      type: 'SET_ACTIVE_TAB',
      payload: 'simulatoreCcnl20252027',
    });
  });
});
