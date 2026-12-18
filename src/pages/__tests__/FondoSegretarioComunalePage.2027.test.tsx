import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createEmptyFundData } from '../../domain/emptyFund';
import { FondoSegretarioComunalePage } from '../FondoSegretarioComunalePage';

let mockContextValue: any;

vi.mock('../../contexts/AppContext.tsx', () => ({
  useAppContext: () => mockContextValue,
}));

vi.mock('../../hooks/useNormativeData.ts', () => ({
  useNormativeData: () => ({ data: { riferimenti_normativi: {} } }),
}));

function renderSegretario2027(configure?: (fund: ReturnType<typeof createEmptyFundData>) => void) {
  const fund = createEmptyFundData(2027, 'Comune Segretario UI Test');
  fund.metadata = { snapshotStatus: 'OPEN' };
  fund.annualData.entityClassification = {
    entityType: 'COMUNE',
    territorialContext: 'ORDINARY_REGIME',
  };
  fund.annualData.numeroAbitanti = 2500;
  fund.annualData.quadroRisorse2027 = { secretaryMode: 'entity' };
  configure?.(fund);

  let latestFund = fund;

  const Wrapper = () => {
    const [fundState, setFundState] = useState(fund);
    latestFund = fundState;
    mockContextValue = {
      state: {
        currentUser: { id: 'u1', email: 'test@example.com' },
        currentEntity: { id: 'e1', name: 'Comune Segretario UI Test' },
        currentYear: 2027,
        hydratedSnapshotKey: 'e1:2027',
        localSources: {},
        fundData: fundState,
        calculationResult: undefined,
      },
      dispatch: (action: any) => {
        if (action.type === 'UPDATE_FONDO_SEGRETARIO_COMUNALE_DATA') {
          setFundState(prev => {
            const next = {
              ...prev,
              fondoSegretarioComunaleData: {
                ...prev.fondoSegretarioComunaleData,
                ...action.payload,
              },
            };
            latestFund = next;
            return next;
          });
        } else if (action.type === 'UPDATE_ANNUAL_DATA') {
          setFundState(prev => {
            const next = {
              ...prev,
              annualData: { ...prev.annualData, ...action.payload },
            };
            latestFund = next;
            return next;
          });
        }
      },
      setScopeAndTab: vi.fn(),
    };
    return <FondoSegretarioComunalePage />;
  };

  const view = render(<Wrapper />);
  return { ...view, getFund: () => latestFund };
}

describe('FondoSegretarioComunalePage — Allineamento 2027', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('mostra premessa normativa, sezioni A-D, raccordo Dirigenza interim, 25% convenzione esclusa e #risorse2027-segretario opt-in', () => {
    const { getFund } = renderSegretario2027(fund => {
      fund.fondoSegretarioComunaleData = {
        st_art60c1_CCNL2024_retribuzionePosizioneClassi: 40000,
        st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni: 10000,
      };
      fund.fondoDirigenzaData = {
        u_art64c1_CCNL2024_coperturaInterimDirigenziale: 3500,
      };
    });

    expect(screen.getByText(/non ha un Fondo autonomo distinto in parte stabile e variabile/i)).toBeInTheDocument();
    expect(screen.getByText(/D\.L\. 25\/2025 \(48%\) non applicabile al segretario/i)).toBeInTheDocument();
    expect(screen.getByText(/Idoneo a deroga D\.L\. 19\/2026/i)).toBeInTheDocument();

    // 25% convenzione esclusa dal limite: totale 50.000, rilevante 40.000, esclusa 10.000
    expect(screen.getByTestId('seg-kpi-entity-total')).toHaveTextContent('50.000,00');
    expect(screen.getByTestId('seg-kpi-subject')).toHaveTextContent('40.000,00');
    expect(screen.getByTestId('seg-kpi-excluded-law')).toHaveTextContent('10.000,00');

    // Raccordo read-only interim dirigenziale dal Fondo Dirigenza
    expect(screen.getByTestId('seg-interim-dirigenza-value')).toHaveTextContent('3.500,00');

    // Il vecchio cassetto chiuso in cima non c'è più; #risorse2027-segretario è dentro il Prospetto
    expect(screen.queryByText(/Atto e trattamento 2027 · Trattamento accessorio/i)).not.toBeInTheDocument();
    const prospetto = document.getElementById('seg-prospetto-2027')!;
    const conferma = document.getElementById('risorse2027-segretario')!;
    expect(prospetto.contains(conferma)).toBe(true);

    // Riferimenti documentali opt-in dietro checkbox facoltativo
    expect(within(conferma).queryByLabelText(/Atto e riferimento · Segretario comunale/i)).not.toBeInTheDocument();
    fireEvent.click(
      within(conferma).getByRole('checkbox', {
        name: /Vuoi introdurre i riferimenti documentali e note del Segretario\?/i,
      })
    );
    expect(within(conferma).getByLabelText(/Atto e riferimento · Segretario comunale/i)).toBeInTheDocument();

    fireEvent.click(
      within(conferma).getByRole('checkbox', {
        name: /Ho verificato sugli atti le quote indicate, compresi gli eventuali zeri/i,
      })
    );
    expect(getFund().annualData.quadroRisorse2027?.evidence?.segretario?.confirmed).toBe(true);
  });

  it('permette di calcolare MS 2018/2021, cambiare regime in convenzione, qualificare scavalco e aggiungere fonti ex lege', () => {
    const { getFund } = renderSegretario2027();

    // Attiva regime convenzione al 50% e verifica input percentuale
    fireEvent.change(screen.getByLabelText(/Attribuzione del segretario nel 2027/i), {
      target: { value: 'shared' },
    });
    const pctInput = screen.getByLabelText(/Percentuale a carico dell’ente in convenzione/i);
    fireEvent.change(pctInput, { target: { value: '50' } });

    // Compila MS 2021 = 100.000 -> 0,80% = 800,00 -> Applica 0,80%
    const ms2021Input = document.querySelector('input[name="segretario2027.ms2021"]') as HTMLInputElement;
    fireEvent.change(ms2021Input, { target: { value: '100000' } });
    fireEvent.click(screen.getByRole('button', { name: /Applica 0,80%/i }));
    expect(getFund().fondoSegretarioComunaleData.va_art40c1_CCNL2026_incremento080MS2021).toBe(800);

    // Qualifica indennità di scavalco come ESCLUSA con motivazione
    const scavalcoInput = document.querySelector(
      'input[name="st_art56c1h_CCNL2024_indennitaReggenzaSupplenza"]'
    ) as HTMLInputElement;
    fireEvent.change(scavalcoInput, { target: { value: '2000' } });
    fireEvent.change(screen.getByLabelText(/Trattamento indennità di reggenza o supplenza/i), {
      target: { value: 'ESCLUSA' },
    });
    fireEvent.change(screen.getByLabelText(/Motivazione classificazione indennità di reggenza/i), {
      target: { value: 'Art. 62 CCNL e atto ente utilizzatore' },
    });

    // Aggiungi una voce ex lege S.01 esclusa nel pannello condizionale
    fireEvent.change(screen.getByLabelText(/Fattispecie compenso ex lege/i), {
      target: { value: 'S.01' },
    });
    fireEvent.change(screen.getByLabelText(/Importo compenso ex lege/i), {
      target: { value: '500' },
    });
    fireEvent.change(screen.getByLabelText(/Stato compenso ex lege rispetto al limite/i), {
      target: { value: 'ESCLUSA' },
    });
    fireEvent.change(screen.getByLabelText(/Riferimento normativo compenso ex lege/i), {
      target: { value: 'L. 59/2019 fondi statali' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Aggiungi compenso ex lege/i }));

    // Totale = 800 (100% ente) + 2000 (scavalco 100% ente) + 500 (S.01) = 3300, tutti esclusi
    expect(screen.getByTestId('seg-kpi-entity-total')).toHaveTextContent('3.300,00');
    expect(screen.getByTestId('seg-kpi-excluded-law')).toHaveTextContent('3.300,00');
    expect(screen.getByTestId('seg-kpi-subject')).toHaveTextContent('0,00');
  });
});
