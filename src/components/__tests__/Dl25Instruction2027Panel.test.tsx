import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createEmptyFundData } from '../../domain/emptyFund';
import { Dl25Instruction2027Panel } from '../Dl25Instruction2027Panel';

let mockCtxValue: any;

vi.mock('../../contexts/AppContext', () => ({
  useAppContext: () => mockCtxValue,
}));

function renderPanel(configure?: (fund: ReturnType<typeof createEmptyFundData>) => void, read2026 = vi.fn().mockResolvedValue(undefined)) {
  const fund = createEmptyFundData(2027);
  fund.annualData.entityClassification = {
    entityType: 'COMUNE',
    territorialContext: 'ORDINARY_REGIME',
  };
  fund.annualData.numeroAbitanti = 5000;
  fund.annualData.aperturaFondo2027 = {
    source: 'external',
    stableAmount: 100000,
    actsVerified: true,
    confirmed: true,
  };
  configure?.(fund);

  let latestFund = fund;

  const Wrapper = () => {
    const [fundState, setFundState] = useState(fund);
    latestFund = fundState;
    mockCtxValue = {
      state: {
        currentUser: { id: 'u1', email: 'test@example.com' },
        currentEntity: { id: 'e1', name: 'Comune Test' },
        currentYear: 2027,
        hydratedSnapshotKey: 'e1:2027',
        fundData: fundState,
        calculationResult: undefined,
      },
      dispatch: (action: any) => {
        if (action.type === 'UPDATE_ANNUAL_DATA') {
          setFundState((prev) => {
            const next = {
              ...prev,
              annualData: { ...prev.annualData, ...action.payload },
            };
            latestFund = next;
            return next;
          });
        } else if (action.type === 'UPDATE_SIMULATORE_INPUT') {
          setFundState((prev) => {
            const next = {
              ...prev,
              annualData: {
                ...prev.annualData,
                simulatoreInput: { ...prev.annualData.simulatoreInput, ...action.payload },
              },
            };
            latestFund = next;
            return next;
          });
        } else if (action.type === 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA') {
          setFundState((prev) => {
            const next = {
              ...prev,
              fondoAccessorioDipendenteData: {
                ...prev.fondoAccessorioDipendenteData,
                ...action.payload,
              },
            };
            latestFund = next;
            return next;
          });
        }
      },
      setScopeAndTab: vi.fn(),
      saveState: vi.fn().mockResolvedValue({ success: true }),
    };
    return <Dl25Instruction2027Panel read2026={read2026} legacyQualified={false} />;
  };

  render(<Wrapper />);
  return { getFund: () => latestFund, read2026 };
}

beforeEach(() => {
  cleanup();
});

describe('Dl25Instruction2027Panel - calcolatore D.L. 25/2025, D.L. 144/2026 e fonti facoltative', () => {
  it('mostra nota D.L. 144/2026, quota 2026 già consolidata senza doppio input e fonti nascoste dietro flag', () => {
    renderPanel((fund) => {
      fund.annualData.dl25 = {
        priorCumulativeApplied: 7000,
      };
    });

    expect(screen.getByText(/art\. 2, c\. 1, del D\.L\. n\. 144\/2026/i)).toBeInTheDocument();
    expect(screen.getByText(/commi 557, 557-quater e 562/i)).toBeInTheDocument();

    expect(
      screen.getByText(/Quota D\.L\. 25\/2025 già consolidata fino al 2026:/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Quota D\.L\. 25\/2025 già consolidata fino al 2026 \(€\)/i)
    ).not.toBeInTheDocument();

    const toggleSources = screen.getByRole('checkbox', {
      name: /Vuoi introdurre le fonti e i riferimenti documentali del Decreto PA\?/i,
    }) as HTMLInputElement;
    expect(toggleSources.checked).toBe(false);
    expect(screen.queryByLabelText(/Prospetto tabellari 2023/i)).not.toBeInTheDocument();

    fireEvent.click(toggleSources);
    expect(toggleSources.checked).toBe(true);
    expect(screen.getByLabelText(/Prospetto tabellari 2023/i)).toBeInTheDocument();
  });

  it('mostra esito visibile al clic su Importa dati dalla pratica 2026', async () => {
    const read2026 = vi.fn().mockResolvedValue(undefined);
    renderPanel(undefined, read2026);

    fireEvent.click(
      screen.getByRole('button', { name: /Importa dati dalla pratica 2026/i })
    );

    await waitFor(() => {
      expect(read2026).toHaveBeenCalledTimes(1);
      expect(
        screen.getByText(/Nessuna pratica 2026 salvata trovata per questo ente/i)
      ).toBeInTheDocument();
    });
  });

  it('apre il calcolatore integrato D.L. 25/2025, calcola il limite 48% + DM 17.03.2020 senza L. 296/2006 e riporta i dati', () => {
    const { getFund } = renderPanel((fund) => {
      fund.annualData.dl25 = {
        priorCumulativeApplied: 10000,
      };
    });

    expect(document.getElementById('calcolatore-dl25-2027')).toBeNull();

    fireEvent.click(
      screen.getByRole('button', {
        name: /Apri calcolatore del limite di incremento D\.L\. 25\/2025/i,
      })
    );

    const calc = document.getElementById('calcolatore-dl25-2027');
    expect(calc).not.toBeNull();

    // Plafond 48%: 500.000 * 48% = 240.000; - (180.000 + 20.000) = 40.000; - 10.000 pregressi = 30.000
    fireEvent.change(screen.getByLabelText(/Stipendi tabellari 2023 non dirigenti \(€\)/i), {
      target: { value: '500000' },
    });
    fireEvent.change(screen.getByLabelText(/Stabile certificata 2025 prima del D\.L\. 25 \(€\)/i), {
      target: { value: '180000' },
    });
    fireEvent.change(screen.getByLabelText(/Posizione e risultato EQ 2025 \(€\)/i), {
      target: { value: '20000' },
    });

    expect(screen.getByTestId('dl25-residual')).toHaveTextContent('€ 30.000,00');

    // Sostenibilità D.M. 17.03.2020 (Comune 5.000 ab -> soglia 26,90%)
    // 10.000.000 * 26,90% = 2.690.000; spesa 2.500.000 + 50.000 = 2.550.000; spazio lordo = 140.000
    // con 27,40% oneri -> spazio netto DM > 30.000 -> incremento massimo netto = € 30.000,00
    expect(
      screen.getByText(/Formula: \(spesa di personale U\.1\.01 \+ lavoro flessibile/i)
    ).toBeInTheDocument();
    fireEvent.change(
      screen.getByLabelText(/Spesa di personale ultimo consuntivo \(lordo ente, al netto IRAP, €\)/i),
      { target: { value: '2500000' } }
    );
    fireEvent.change(screen.getByLabelText(/Media entrate correnti nette FCDE \(€\)/i), {
      target: { value: '10000000' },
    });
    fireEvent.change(
      screen.getByLabelText(/Costo annuo nuove assunzioni PIAO \(lordo ente, al netto IRAP, €\)/i),
      { target: { value: '50000' } }
    );
    fireEvent.change(screen.getByLabelText(/Oneri riflessi al netto IRAP \+ INAIL \(%\)/i), {
      target: { value: '27.4' },
    });

    expect(
      screen.getByText(/Incremento massimo netto applicabile nel 2027:\s*€ 30\.000,00/i)
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', {
        name: /Riporta soglia e spesa nella verifica sostenibilità 2027/i,
      })
    );

    expect(getFund().annualData.dl25?.instruction2027?.spendingLimit).toBe(2690000);
    expect(getFund().annualData.dl25?.instruction2027?.spendingAfter).toBe(2550000);
  });

  it('indica D.M. 11.01.2022 quando l’ente è una Provincia o Città metropolitana', () => {
    renderPanel((fund) => {
      fund.annualData.entityClassification = {
        entityType: 'PROVINCIA',
        territorialContext: 'ORDINARY_REGIME',
      };
      fund.annualData.numeroAbitanti = 300000;
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: /Apri calcolatore del limite di incremento D\.L\. 25\/2025/i,
      })
    );

    expect(
      screen.getByText(/2\. Sostenibilità spesa di personale D\.M\. 11\.01\.2022 \(Art\. 33 D\.L\. 34\/2019\)/i)
    ).toBeInTheDocument();
  });
});
