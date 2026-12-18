import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import mockNormativeData from '../../../public/normativa.json';
import { createEmptyFundData } from '../../domain/emptyFund';
import { FondoElevateQualificazioniPage } from '../FondoElevateQualificazioniPage';

vi.mock('../../hooks/useNormativeData', () => ({
  useNormativeData: () => ({
    data: mockNormativeData,
    isLoading: false,
  }),
}));

let mockContextValue: any;

vi.mock('../../contexts/AppContext', () => ({
  useAppContext: () => mockContextValue,
}));

function renderEq2027(configure?: (fund: ReturnType<typeof createEmptyFundData>) => void) {
  const fund = createEmptyFundData(2027, 'Comune Esempio EQ');
  fund.metadata = { snapshotStatus: 'OPEN' };
  fund.annualData.entityClassification = {
    entityType: 'COMUNE',
    territorialContext: 'ORDINARY_REGIME',
  };
  fund.annualData.hasDirigenza = false;
  configure?.(fund);

  let latestFund = fund;

  const Wrapper = () => {
    const [fundState, setFundState] = useState(fund);
    latestFund = fundState;
    mockContextValue = {
      state: {
        currentUser: { id: 'u1', email: 'test@example.com' },
        currentEntity: { id: 'e1', name: 'Comune Esempio EQ' },
        currentYear: 2027,
        hydratedSnapshotKey: 'e1:2027',
        localSources: {},
        fundData: fundState,
        calculationResult: undefined,
      },
      dispatch: (action: any) => {
        if (action.type === 'UPDATE_FONDO_ELEVATE_QUALIFICAZIONI_DATA') {
          setFundState(prev => {
            const next = {
              ...prev,
              fondoElevateQualificazioniData: {
                ...prev.fondoElevateQualificazioniData,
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
      performLocalCalculation: vi.fn(),
      setScopeAndTab: vi.fn(),
    };
    return <FondoElevateQualificazioniPage />;
  };

  const view = render(<Wrapper />);
  return { ...view, getFund: () => latestFund };
}

describe('FondoElevateQualificazioniPage — Allineamento 2027', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('riproduce l’esempio completo del prospetto senza sommare scavalco e interim alle fonti e valida quadratura + 15%', () => {
    renderEq2027(fund => {
      fund.fondoElevateQualificazioniData = {
        ris_fondoPO2017: 100000,
        ris_incrementoConRiduzioneFondoDipendenti: 10000,
        ris_incrementoLimiteArt23c2_DL34: 5000,
        fin_art23c2_adeguamentoTetto2016: 4500,
        ris_incremento022MonteSalari2018: 7500,
        va_incremento022_ms2021_eq: 5000,
        va_dl25_2025_armonizzazione: 7000,
        st_art16c2_retribuzionePosizione: 109000,
        va_art18c5_CCNL2026_maggiorazioneSediLavoro: 4000,
        va_art16c3_retribuzioneRisultato: 21000,
        va_art16c5_CCNL2026_maggiorazioneInterim: 3000,
      };
    });

    // 115.000 - 4.500 = 110.500 rilevanti + 19.500 escluse = 130.000 netti
    expect(screen.getByTestId('eq-kpi-net-total')).toHaveTextContent('130.000,00');
    expect(screen.getByTestId('eq-kpi-subject-net')).toHaveTextContent('110.500,00');
    expect(screen.getByTestId('eq-kpi-excluded-net')).toHaveTextContent('19.500,00');
    expect(screen.getByTestId('eq-sticky-total')).toHaveTextContent('130.000,00');

    // Quadratura e minimo 15% verificati (21.000 / 130.000 = 16,15% >= 19.500)
    expect(screen.getByTestId('eq-allocated-total')).toHaveTextContent('130.000,00');
    expect(screen.getByTestId('eq-allocation-balance')).toHaveTextContent('Quadrato');
    expect(screen.getByTestId('eq-result-percentage')).toHaveTextContent('16,15%');
    expect(screen.queryByTestId('eq-validation-issues')).not.toBeInTheDocument();
  });

  it('rimuove i residui Wizard/0,14% dal 2027 e mostra la rete di sicurezza solo se esistono valori pregressi', () => {
    renderEq2027();
    expect(screen.queryByText(/Wizard Step 4/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('eq-legacy-014-alert')).not.toBeInTheDocument();

    cleanup();
    const { getFund } = renderEq2027(fund => {
      fund.fondoElevateQualificazioniData = { st_incremento014_ms2021_eq: 1200 };
    });
    const alert = screen.getByTestId('eq-legacy-014-alert');
    expect(alert).toHaveTextContent('1.200,00');
    fireEvent.click(within(alert).getByRole('button', { name: 'Azzera residui 0,14%' }));
    expect(getFund().fondoElevateQualificazioniData.st_incremento014_ms2021_eq).toBeUndefined();
  });

  it('nasconde D.L. 25/2025 per enti esclusi ma segnala eventuali importi pregressi permettendo di azzerarli', () => {
    renderEq2027(fund => {
      fund.annualData.entityClassification = {
        entityType: 'ASP',
        territorialContext: 'ORDINARY_REGIME',
      };
    });
    expect(screen.queryByTestId('eq-dl25-panel')).not.toBeInTheDocument();
    expect(screen.queryByTestId('eq-dl25-inapplicable-alert')).not.toBeInTheDocument();

    cleanup();
    const { getFund } = renderEq2027(fund => {
      fund.annualData.entityClassification = {
        entityType: 'ASP',
        territorialContext: 'ORDINARY_REGIME',
      };
      fund.fondoElevateQualificazioniData = { va_dl25_2025_armonizzazione: 5000 };
    });
    const alert = screen.getByTestId('eq-dl25-inapplicable-alert');
    expect(alert).toHaveTextContent('5.000,00');
    fireEvent.click(within(alert).getByRole('button', { name: 'Azzera valore non applicabile' }));
    expect(getFund().fondoElevateQualificazioniData.va_dl25_2025_armonizzazione).toBeUndefined();
  });

  it('segnala la possibile doppia decurtazione D.08 con il Fondo dipendenti e integra #risorse2027-eq nel Prospetto con atti opt-in', () => {
    const { getFund } = renderEq2027(fund => {
      fund.fondoElevateQualificazioniData = {
        ris_incrementoConRiduzioneFondoDipendenti: 10000,
      };
      fund.annualData.costituzione2027 = {
        reductions: [
          { id: 'r1', code: 'D.08', amount: 10000, absorbed: 0, title: 'D.08', reason: 'test' },
        ],
      };
    });

    expect(screen.getByTestId('eq-d08-duplication-alert')).toHaveTextContent('10.000,00');

    // Il vecchio cassetto separato in cima non esiste più; #risorse2027-eq è unico dentro #eq-prospetto-2027
    expect(screen.queryByText(/Atto e trattamento 2027 · Elevate qualificazioni/i)).not.toBeInTheDocument();
    const prospetto = document.getElementById('eq-prospetto-2027')!;
    const conferma = document.getElementById('risorse2027-eq')!;
    expect(prospetto.contains(conferma)).toBe(true);

    // Riferimenti documentali nascosti di default finché non spuntato il checkbox opt-in
    expect(within(conferma).queryByLabelText(/Atto e riferimento · Elevate qualificazioni/i)).not.toBeInTheDocument();
    fireEvent.click(
      within(conferma).getByRole('checkbox', {
        name: /Vuoi introdurre i riferimenti documentali e note delle Elevate Qualificazioni\?/i,
      })
    );
    expect(within(conferma).getByLabelText(/Atto e riferimento · Elevate qualificazioni/i)).toBeInTheDocument();

    fireEvent.click(
      within(conferma).getByRole('checkbox', {
        name: /Ho verificato sugli atti le quote indicate, compresi gli eventuali zeri/i,
      })
    );
    fireEvent.click(
      within(conferma).getByRole('checkbox', {
        name: /Importi previsionali, da verificare a consuntivo/i,
      })
    );
    expect(getFund().annualData.quadroRisorse2027?.evidence?.eq?.confirmed).toBe(true);
    expect(getFund().annualData.quadroRisorse2027?.evidence?.eq?.forecast).toBe(true);
  });
});
