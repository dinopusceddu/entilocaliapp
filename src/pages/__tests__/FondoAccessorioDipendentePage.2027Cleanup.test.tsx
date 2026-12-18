import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FondoAccessorioDipendentePage } from '../FondoAccessorioDipendentePage';
import mockNormativeData from '../../../public/normativa.json';
import { createEmptyFundData } from '../../domain/emptyFund';

vi.mock('../../hooks/useNormativeData', () => ({
  useNormativeData: () => ({
    data: mockNormativeData,
    isLoading: false,
  }),
}));

const mockDispatch = vi.fn();
const mockSaveState = vi.fn().mockResolvedValue({ success: true });
const mockPerformLocalCalculation = vi.fn();

let currentMockState: any = {};

vi.mock('../../contexts/AppContext', () => ({
  useAppContext: () => ({
    state: currentMockState,
    dispatch: mockDispatch,
    saveState: mockSaveState,
    performLocalCalculation: mockPerformLocalCalculation,
  }),
}));

function setup2027State(legacyCut?: number) {
  const fundData = createEmptyFundData(2027, 'Comune 2027');
  fundData.metadata = { snapshotStatus: 'OPEN' };
  fundData.annualData.risorseStabili2027 = {};
  fundData.annualData.costituzione2027 = {};
  if (legacyCut !== undefined) {
    fundData.fondoAccessorioDipendenteData.cl_art23c2_decurtazioneIncrementoAnnualeTetto2016 = legacyCut;
  }
  currentMockState = {
    currentUser: { id: 'u1', email: 'test@example.com' },
    currentEntity: { id: 'e1', name: 'Comune 2027' },
    currentYear: 2027,
    hydratedSnapshotKey: 'e1:2027',
    isYearSwitching: false,
    fundData,
  };
}

describe('FondoAccessorioDipendentePage — Pulizia parte bassa legacy sul 2027', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('nasconde le sezioni legacy 2025/2026 nella vista Fondo 2027', () => {
    setup2027State();
    render(<FondoAccessorioDipendentePage />);

    expect(screen.queryByText(/Riepilogo economico canonico Fondo Dipendenti/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Modifica le fonti della parte stabile 2027/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/FONTI DI FINANZIAMENTO VARIABILI SOGGETTE AL LIMITE/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/FONTI DI FINANZIAMENTO VARIABILI NON SOGGETTE AL LIMITE/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/RIDUZIONI, DECURTAZIONI E COMPUTI FIGURATIVI/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/CALCOLO DEL RISPETTO DEI LIMITI DEL SALARIO ACCESSORIO/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('legacy-art23-cut-notice-2027')).not.toBeInTheDocument();
    expect(screen.queryByText(/Atto e trattamento 2027 · Fondo dipendenti/i)).not.toBeInTheDocument();
    const prospetto = document.getElementById('prospetto-costituzione-2027');
    const anchors = document.querySelectorAll('#risorse2027-dipendente');
    expect(anchors).toHaveLength(1);
    expect(prospetto?.contains(anchors[0])).toBe(true);
    expect(screen.getByText(/FONDO DOPO LE DECURTAZIONI/i)).toBeInTheDocument();
  });

  it('mostra la rete di sicurezza se nel 2027 esiste una decurtazione legacy residua e permette di azzerarla', () => {
    setup2027State(1500);
    render(<FondoAccessorioDipendentePage />);

    const notice = screen.getByTestId('legacy-art23-cut-notice-2027');
    expect(notice).toBeInTheDocument();
    expect(notice).toHaveTextContent(/1\.500,00/);

    fireEvent.click(screen.getByRole('button', { name: 'Azzera voce legacy' }));
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA',
      payload: { cl_art23c2_decurtazioneIncrementoAnnualeTetto2016: undefined },
    });
  });
});
