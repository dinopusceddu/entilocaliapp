import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FondoAccessorioDipendentePage } from '../FondoAccessorioDipendentePage';
import mockNormativeData from '../../../public/normativa.json';

// Mock Lucide icons
vi.mock('lucide-react', () => ({
  Undo2: (props: any) => <span data-testid="icon-Undo2" {...props} />,
  AlertCircle: (props: any) => <span data-testid="icon-AlertCircle" {...props} />,
  CheckCircle2: (props: any) => <span data-testid="icon-CheckCircle2" {...props} />,
  AlertTriangle: (props: any) => <span data-testid="icon-AlertTriangle" {...props} />,
  Info: (props: any) => <span data-testid="icon-Info" {...props} />,
}));

// Mock useNormativeData with full normative data
vi.mock('../../hooks/useNormativeData', () => ({
  useNormativeData: () => ({
    data: mockNormativeData,
    isLoading: false,
  }),
}));

const mockDispatch = vi.fn();
const mockSaveState = vi.fn().mockResolvedValue(undefined);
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

function setupState(stArt79Value?: number, source?: string, snapshot?: any, snapshotStatus = 'OPEN') {
  currentMockState = {
    currentUser: { id: 'u1', email: 'test@example.com' },
    currentEntity: { id: 'e1', name: 'Ente Test' },
    currentYear: 2026,
    localSources: source
      ? { 'fondoAccessorioDipendenteData.st_art79c1c_incrementoStabileConsistenzaPers': source }
      : {},
    fundData: {
      metadata: { snapshotStatus },
      annualData: {
        annoRiferimento: 2026,
        denominazioneEnte: 'Ente Test',
        hasDirigenza: false,
        personale2018PerArt23: [{ id: '1', partTimePercentage: 100 }],
        personaleAnnoRifPerArt23: [
          { id: '1', partTimePercentage: 100 },
          { id: '2', partTimePercentage: 100 },
        ],
        fondoCertificatoParteStabile2018: 100000,
      },
      historicalData: {
        fondoSalarioAccessorioPersonaleNonDirEQ2016: 100000,
      },
      fondoAccessorioDipendenteData: {
        st_art79c1c_incrementoStabileConsistenzaPers: stArt79Value,
        cl_art23c2_decurtazioneIncrementoAnnualeTetto2016: 4321,
      },
      fondoElevateQualificazioniData: {},
      fondoSegretarioComunaleData: {},
      fondoDirigenzaData: {},
      distribuzioneRisorseData: {},
      personaleServizio: { dettagli: [] },
      wizard2026TransferSnapshot: snapshot,
    },
  };
}

describe('FondoAccessorioDipendentePage — Art. 79 c. 1 lett. c Safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  it('A. mount con valore undefined: nessun dispatch automatico che aggiorni o popoli il campo Art. 79 c. 1 lett. c', () => {
    setupState(undefined);
    render(<FondoAccessorioDipendentePage />);

    // Verifica che nessun dispatch UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA imposti st_art79c1c
    const art79Dispatches = mockDispatch.mock.calls.filter(
      ([action]) =>
        action.type === 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA' &&
        action.payload?.st_art79c1c_incrementoStabileConsistenzaPers !== undefined
    );
    expect(art79Dispatches).toHaveLength(0);
  });

  it('B. mount con valore = 12345: nessun dispatch automatico lo sovrascrive o modifica', () => {
    setupState(12345);
    render(<FondoAccessorioDipendentePage />);

    const art79Dispatches = mockDispatch.mock.calls.filter(
      ([action]) =>
        action.type === 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA' &&
        action.payload?.st_art79c1c_incrementoStabileConsistenzaPers !== undefined
    );
    expect(art79Dispatches).toHaveLength(0);
  });

  it('C. input manuale: 12345 -> 15000: dispatch manuale corretto e valore aggiornato', () => {
    setupState(12345);
    const { container } = render(<FondoAccessorioDipendentePage />);

    // Espandi la sezione Parte Stabile (defaultCollapsed = true)
    const stabiliCardHeader = screen.getByText(/FONTI DI FINANZIAMENTO STABILI/i);
    fireEvent.click(stabiliCardHeader);

    const input = container.querySelector('input[name="st_art79c1c_incrementoStabileConsistenzaPers"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input).toHaveAccessibleName();
    expect(input).toHaveAccessibleDescription(/euro/);
    expect(input.value).toBe('12345');

    fireEvent.change(input, { target: { value: '15000' } });

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA',
      payload: { st_art79c1c_incrementoStabileConsistenzaPers: 15000 },
    });
  });

  it('D. source wizard2026 legacy: valore presente preservato e warning informativo visibile a video', () => {
    setupState(12345, 'wizard2026');
    const { container } = render(<FondoAccessorioDipendentePage />);

    // Espandi la sezione Parte Stabile
    const stabiliCardHeader = screen.getByText(/FONTI DI FINANZIAMENTO STABILI/i);
    fireEvent.click(stabiliCardHeader);

    const input = container.querySelector('input[name="st_art79c1c_incrementoStabileConsistenzaPers"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.value).toBe('12345');

    // Verifica la presenza del messaggio di warning legacy
    expect(
      screen.getByText(/Questo valore risulta trasferito da una precedente versione del Wizard 2026/i)
    ).toBeInTheDocument();

    // Nessun dispatch automatico di modifica
    const art79Dispatches = mockDispatch.mock.calls.filter(
      ([action]) =>
        action.type === 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA' &&
        action.payload?.st_art79c1c_incrementoStabileConsistenzaPers !== undefined
    );
    expect(art79Dispatches).toHaveLength(0);
  });

  it('E. card snapshot Art. 79 c. 1 lett. c: etichettata come stima legacy non trasferita con trattamento SOLO CONTROLLO', () => {
    const mockSnapshot = {
      transferredAt: new Date().toISOString(),
      entityId: 'e1',
      input: {
        monteSalari2021: 1000000,
        fondoCertificatoParteStabile2018: 100000,
      },
      computed: {
        incrementoStabileAumentoPersonale: 20000,
        dipendentiEquivalenti2018: 10,
        dipendentiEquivalenti2026: 12,
      },
      transferPlan: [
        {
          source: 'art23.result.incrementoStabileAumentoPersonale',
          destinationPath: 'simulato.art79c1c.stimaLegacy',
          status: 'CONTROL_ONLY',
          proposedValue: 20000,
          currentValue: null,
          art23Treatment: 'SOLO_CONTROLLO',
        },
      ],
    };

    setupState(0, undefined, mockSnapshot);
    render(<FondoAccessorioDipendentePage />);

    // Verifica etichette corrette
    expect(screen.getByText(/Stima precedente non riportata nel Fondo/i)).toBeInTheDocument();
    expect(screen.queryByText(/Stima istruttoria legacy/i)).not.toBeInTheDocument();
    expect(screen.getByText('SOLO CONTROLLO')).toBeInTheDocument();
    expect(
      screen.getByText(/non modifica la voce effettiva del Fondo/i)
    ).toBeInTheDocument();

    // Verifica assenza delle vecchie diciture fuorvianti nella card
    expect(screen.queryByText(/Valore calcolato stabile:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/DENTRO LIMITE \(Soggetto\)/i)).not.toBeInTheDocument();
  });

  it('F. in CLOSED il rollback resta consultabile ma non è avviabile e il campo Art. 23 è sola lettura', () => {
    setupState(12345, undefined, undefined, 'OPEN');
    const successKey = 'wizard2026_transfer_success_u1_e1_2026';
    const snapshotKey = 'wizard2026_transfer_snapshot_u1_e1_2026';
    const snapshot = JSON.stringify({ historicalData: { manualPersonalFundLimit2016: 10 } });
    sessionStorage.setItem(successKey, 'true');
    sessionStorage.setItem(snapshotKey, snapshot);
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined);

    const view = render(<FondoAccessorioDipendentePage />);

    expect(screen.getByText(/Trasferimento completato/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Annulla trasferimento/i })).toBeEnabled();

    currentMockState = {
      ...currentMockState,
      fundData: {
        ...currentMockState.fundData,
        metadata: { snapshotStatus: 'CLOSED' },
      },
    };
    view.rerender(<FondoAccessorioDipendentePage />);

    expect(screen.getByText(/Rollback non disponibile per un’annualità chiusa/i)).toBeInTheDocument();
    const rollbackButton = screen.getByRole('button', { name: /Annulla trasferimento/i });
    expect(rollbackButton).toBeDisabled();
    fireEvent.click(rollbackButton);

    fireEvent.click(screen.getByText(/CALCOLO DEL RISPETTO DEI LIMITI DEL SALARIO ACCESSORIO/i));
    const art23Input = view.container.querySelector('input[name="cl_art23c2_decurtazioneIncrementoAnnualeTetto2016"]');
    expect(art23Input).toBeInstanceOf(HTMLInputElement);
    expect(art23Input).toBeDisabled();
    expect(art23Input).toHaveValue('4321');

    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'IMPORT_FUND_DATA' }));
    expect(mockSaveState).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(successKey)).toBe('true');
    expect(sessionStorage.getItem(snapshotKey)).toBe(snapshot);
    expect(alertSpy).not.toHaveBeenCalledWith(expect.stringMatching(/Rollback completato/i));
  });

  it.each([0, 125000.5])('PRR Art23 provenance renders valid numeric %s, including zero', (value) => {
    setupState(undefined, undefined, {transferredAt:'2026-01-01T00:00:00Z', entityId:'fixture', input:{monteSalari2021:1000000,limiteArt23Comma2Attualizzato:value,limiteArt23Storico2016:value}, computed:{annualita022Considerate:[]},transferPlan:[]});
    render(<FondoAccessorioDipendentePage />);
    expect(screen.getByText(/Limite storico 2016 certificato:/).textContent).not.toContain('Non importato');
    expect(screen.getByText(/Limite Art. 23 c. 2 attualizzato:/).textContent).not.toContain('Non importato');
    if (value === 0) expect(screen.getByText(/Limite storico 2016 certificato:/).textContent).toContain('0,00');
  });
  it('PRR Art23 provenance keeps missing data distinct from valid zero', () => {
    setupState(undefined, undefined, {transferredAt:'2026-01-01T00:00:00Z', entityId:'fixture', input:{monteSalari2021:1000000},computed:{annualita022Considerate:[]},transferPlan:[]});
    render(<FondoAccessorioDipendentePage />);
    expect(screen.getByText(/Limite storico 2016 certificato:/).textContent).toContain('Non importato');
    expect(screen.getByText(/Limite Art. 23 c. 2 attualizzato:/).textContent).toContain('Non determinabile');
  });

  it('PRR legacy compatibility-zero stays technical and unattested without rewriting snapshot', () => {
    const snapshot = { transferredAt:'2026-01-01T00:00:00Z',entityId:'fixture',
      input:{monteSalari2021:1000000,limiteArt23Comma2Attualizzato:0},
      computed:{annualita022Considerate:[]},transferPlan:[] };
    const before = structuredClone(snapshot);
    setupState(undefined, undefined, snapshot);
    render(<FondoAccessorioDipendentePage />);
    expect(screen.getByText(/Limite Art. 23 c. 2 attualizzato:/).textContent).toContain('0,00');
    expect(screen.getByText(/Limite Art. 23 c. 2 attualizzato:/).textContent).toContain('base storica non attestata');
    expect(snapshot).toEqual(before);
  });
});
