import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createEmptyFundData } from '../../domain/emptyFund';
import { FondoDirigenzaPage } from '../FondoDirigenzaPage';

let mockContextValue: any;

vi.mock('../../contexts/AppContext.tsx', () => ({
  useAppContext: () => mockContextValue,
}));

function renderDirigenza2027(configure?: (fund: ReturnType<typeof createEmptyFundData>) => void) {
  const fund = createEmptyFundData(2027, 'Comune Dirigenza Test');
  fund.metadata = { snapshotStatus: 'OPEN' };
  fund.annualData.entityClassification = {
    entityType: 'COMUNE',
    territorialContext: 'ORDINARY_REGIME',
  };
  fund.annualData.hasDirigenza = true;
  configure?.(fund);

  let latestFund = fund;

  const Wrapper = () => {
    const [fundState, setFundState] = useState(fund);
    latestFund = fundState;
    mockContextValue = {
      state: {
        currentUser: { id: 'u1', email: 'test@example.com' },
        currentEntity: { id: 'e1', name: 'Comune Dirigenza Test' },
        currentYear: 2027,
        hydratedSnapshotKey: 'e1:2027',
        localSources: {},
        fundData: fundState,
        calculationResult: undefined,
      },
      dispatch: (action: any) => {
        if (action.type === 'UPDATE_FONDO_DIRIGENZA_DATA') {
          setFundState(prev => {
            const next = {
              ...prev,
              fondoDirigenzaData: {
                ...prev.fondoDirigenzaData,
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
    return <FondoDirigenzaPage />;
  };

  const view = render(<Wrapper />);
  return { ...view, getFund: () => latestFund };
}

describe('FondoDirigenzaPage — Allineamento 2027', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('mostra le sezioni A-G, corregge il testo PNRR (non Segretari), usa il calcolatore MS e integra #risorse2027-dirigenza con atti opt-in', () => {
    const { getFund } = renderDirigenza2027(fund => {
      fund.fondoDirigenzaData = {
        st_art57c2a_CCNL2020_unicoImporto2020: 250000,
        st_art57c2a_CCNL2020_riaPersonaleCessato2020: 12000,
        st_art56c1_CCNL2020_incremento1_53MonteSalari2015: 15300,
      };
      fund.annualData.dirigenza2027 = {
        base2020IncludesRia: true,
        base2020Includes153: true,
      };
    });

    // Niente testo copiato dai segretari ("art. 107")
    expect(screen.queryByText(/Per i segretari comunali e provinciali/i)).not.toBeInTheDocument();
    expect(screen.getByText(/D\.L\. 25\/2025 \(48%\) non applicabile/i)).toBeInTheDocument();

    // Scorporo 2020 senza duplicazione: totale 250.000, soggetto 234.700, escluso 15.300
    expect(screen.getByTestId('dir-kpi-net-total')).toHaveTextContent('250.000,00');
    expect(screen.getByTestId('dir-kpi-subject-net')).toHaveTextContent('234.700,00');
    expect(screen.getByTestId('dir-kpi-excluded-net')).toHaveTextContent('15.300,00');

    // Il vecchio cassetto separato in cima non esiste; #risorse2027-dirigenza è integrato nel Prospetto
    expect(screen.queryByText(/Atto e trattamento 2027 · Dirigenza/i)).not.toBeInTheDocument();
    const prospetto = document.getElementById('dir-prospetto-2027')!;
    const conferma = document.getElementById('risorse2027-dirigenza')!;
    expect(prospetto.contains(conferma)).toBe(true);

    // Riferimenti documentali opt-in dietro checkbox facoltativo
    expect(within(conferma).queryByLabelText(/Atto e riferimento · Fondo dirigenza/i)).not.toBeInTheDocument();
    fireEvent.click(
      within(conferma).getByRole('checkbox', {
        name: /Vuoi introdurre i riferimenti documentali e note del Fondo Dirigenza\?/i,
      })
    );
    expect(within(conferma).getByLabelText(/Atto e riferimento · Fondo dirigenza/i)).toBeInTheDocument();

    fireEvent.click(
      within(conferma).getByRole('checkbox', {
        name: /Ho verificato sugli atti le quote indicate, compresi gli eventuali zeri/i,
      })
    );
    expect(getFund().annualData.quadroRisorse2027?.evidence?.dirigenza?.confirmed).toBe(true);
  });

  it('consente di aggiungere una fonte condizionale MISTA nel pannello Sezione E e aggiorna i KPI', () => {
    const { getFund } = renderDirigenza2027(fund => {
      fund.fondoDirigenzaData = { st_art57c2a_CCNL2020_unicoImporto2020: 100000 };
    });

    const panel = screen.getByTestId('dirigenza-conditional-panel');
    fireEvent.change(within(panel).getByLabelText('Fattispecie della fonte condizionale'), {
      target: { value: 'C.07' },
    });
    fireEvent.change(within(panel).getByLabelText('Importo della fonte condizionale (€)'), {
      target: { value: '10000' },
    });
    fireEvent.change(within(panel).getByLabelText('Stato rispetto al limite art. 23, c. 2'), {
      target: { value: 'MISTA' },
    });
    fireEvent.change(within(panel).getByLabelText('Quota inclusa nel limite (€)'), {
      target: { value: '4000' },
    });
    fireEvent.change(within(panel).getByLabelText('Quota esclusa dal limite (€)'), {
      target: { value: '6000' },
    });
    fireEvent.change(within(panel).getByLabelText('Riferimento legislativo o giurisprudenziale'), {
      target: { value: 'Art. 208 CdS · Sez. Autonomie 5/2019' },
    });
    fireEvent.click(within(panel).getByRole('button', { name: 'Aggiungi fonte condizionale' }));

    expect(getFund().annualData.dirigenza2027?.conditionalItems).toHaveLength(1);
    expect(screen.getByTestId('dir-kpi-net-total')).toHaveTextContent('110.000,00');
    expect(screen.getByTestId('dir-kpi-subject-net')).toHaveTextContent('104.000,00');
    expect(screen.getByTestId('dir-kpi-excluded-net')).toHaveTextContent('6.000,00');
  });

  it('mostra lo stato inapplicabile quando hasDirigenza === false e consente di azzerare eventuali residui', () => {
    const { getFund } = renderDirigenza2027(fund => {
      fund.annualData.hasDirigenza = false;
      fund.fondoDirigenzaData = { st_art57c2a_CCNL2020_unicoImporto2020: 50000 };
    });

    expect(screen.getByTestId('dirigenza-inapplicable-card')).toBeInTheDocument();
    const alert = screen.getByTestId('dirigenza-residual-alert');
    fireEvent.click(within(alert).getByRole('button', { name: 'Azzera importi residui dirigenza' }));
    expect(getFund().fondoDirigenzaData.st_art57c2a_CCNL2020_unicoImporto2020).toBeUndefined();
    expect(screen.getByTestId('dir-sticky-total')).toHaveTextContent('0,00');
  });
});
