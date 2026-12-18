import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createEmptyFundData } from '../../domain/emptyFund';
import { Stable2027Section } from '../Stable2027Section';

let mockCtxValue: any;

vi.mock('../../contexts/AppContext', () => ({
  useAppContext: () => mockCtxValue,
}));

function renderStatefulStable(initialBaseSubject?: number) {
  const fund = createEmptyFundData(2027);
  fund.annualData.entityClassification = {
    entityType: 'COMUNE',
    territorialContext: 'ORDINARY_REGIME',
  };
  fund.annualData.aperturaFondo2027 = {
    source: 'external',
    stableAmount: 100000,
    actsVerified: true,
    confirmed: true,
  };
  fund.annualData.risorseStabili2027 =
    initialBaseSubject != null ? { baseSubject: initialBaseSubject } : {};

  let latestFund = fund;

  const Wrapper = () => {
    const [fundState, setFundState] = useState(fund);
    latestFund = fundState;
    mockCtxValue = {
      state: {
        currentUser: { id: 'u1', email: 'test@example.com' },
        currentEntity: { id: 'e1', name: 'Comune Test' },
        currentYear: 2027,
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
        }
      },
      saveState: vi.fn().mockResolvedValue({ success: true }),
      setScopeAndTab: vi.fn(),
    };
    return <Stable2027Section read2026={vi.fn().mockResolvedValue(undefined)} />;
  };

  render(<Wrapper />);
  return { getFund: () => latestFund };
}

beforeEach(() => {
  cleanup();
});

describe('Stable2027Section - dettaglio voci escluse Importo Unico Consolidato e D.L. 25/2025', () => {
  it('mostra tutte le 8 voci contrattuali escluse, calcola baseSubject per differenza e sincronizza priorCumulativeApplied D.L. 25/2025', () => {
    const { getFund } = renderStatefulStable();

    expect(
      screen.getByRole('heading', {
        name: /Importo Unico Consolidato · art\. 37, comma 2, CCNL 28\.10\.2026/i,
      })
    ).toBeInTheDocument();

    const f8320 = screen.getByLabelText(/Incremento € 83,20\/unità/i);
    const f014 = screen.getByLabelText(/Incremento stabile 0,14% Monte Salari 2021/i);
    const fDl25 = screen.getByLabelText(/Incremento Decreto PA definito fino al 2026/i);
    const fOther = screen.getByLabelText(/Altre voci stabili 2026 escluse dal limite/i);
    expect(fOther).toBeInTheDocument();

    fireEvent.change(f8320, { target: { value: '5000' } });
    fireEvent.change(f014, { target: { value: '3000' } });
    fireEvent.change(fDl25, { target: { value: '7000' } });

    expect(screen.getByTestId('stable-2027-base-excluded')).toHaveTextContent('€ 15.000,00');
    expect(screen.getByTestId('stable-2027-base-subject')).toHaveTextContent('€ 85.000,00');
    expect(getFund().annualData.risorseStabili2027?.baseSubject).toBe(85000);
    expect(getFund().annualData.dl25?.priorCumulativeApplied).toBe(7000);

    // Verifica spiegazione per dipendenti al 31.12.2023 e flag fonti
    expect(
      screen.getByLabelText(
        /Dipendenti destinatari al 31 dicembre 2023 \(per incrementi CCNL 28\.10\.2026\)/i
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Serve al calcolo automatico degli incrementi stabili del CCNL 28\.10\.2026/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: /Finanziamento aumento indennità di comparto dal 1° luglio 2027/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/canali alternativi/i)).toBeInTheDocument();

    const toggleSources = screen.getByRole('checkbox', {
      name: /Vuoi introdurre le fonti del quadro documentale\?/i,
    }) as HTMLInputElement;
    expect(toggleSources.checked).toBe(false);
    fireEvent.click(toggleSources);
    expect(toggleSources.checked).toBe(true);
    expect(
      screen.getByLabelText(/Fonte del perimetro della base 2026/i)
    ).toBeInTheDocument();
  });

  it('consente di azzerare tutte le voci escluse con un clic impostando baseSubject = Importo Unico Consolidato', () => {
    const { getFund } = renderStatefulStable(85000);

    expect(screen.getByTestId('stable-2027-base-excluded')).toHaveTextContent('€ 15.000,00');

    fireEvent.click(
      screen.getByRole('button', { name: /Nessuna voce esclusa \(imposta € 0,00\)/i })
    );

    expect(screen.getByTestId('stable-2027-base-excluded')).toHaveTextContent('€ 0,00');
    expect(screen.getByTestId('stable-2027-base-subject')).toHaveTextContent('€ 100.000,00');
    expect(getFund().annualData.risorseStabili2027?.baseSubject).toBe(100000);
  });

  it('mostra spiegazione ASP allineata a sinistra e non chiede quota 2026 sulla voce a) CCNL 28.10.2026', () => {
    renderStatefulStable(100000);

    expect(
      screen.getByRole('checkbox', {
        name: /Ente assimilato alle ASP \(ex IPAB\) ai sensi del CCNQ/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/da € 52,00 a € 104,00 annui/i)).toBeInTheDocument();

    const censusInput = screen.getByLabelText(
      /Dipendenti destinatari al 31 dicembre 2023 \(per incrementi CCNL 28\.10\.2026\)/i
    );
    fireEvent.change(censusInput, { target: { value: '10' } });

    const letterA = within(screen.getByTestId('stable-letter-a'));
    expect(
      letterA.queryByLabelText(/Quota già compresa nella base 2026/i)
    ).not.toBeInTheDocument();
    expect(letterA.queryByText(/già compresa/i)).not.toBeInTheDocument();

    const confirmABtn = letterA.getByRole('button', { name: /Conferma voce a/i }) as HTMLButtonElement;
    expect(confirmABtn.disabled).toBe(false);
  });

  it('mostra i riferimenti contrattuali del CCNL 28.10.2026 su Importo Unico Consolidato e su tutte le lettere a)-h)', () => {
    renderStatefulStable(100000);

    expect(screen.getByText(/art\. 37, comma 2 e Dichiarazione Congiunta n\. 1, CCNL 28\.10\.2026/i)).toBeInTheDocument();

    for (const letter of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const) {
      const section = within(screen.getByTestId(`stable-letter-${letter}`));
      expect(
        section.getByText(new RegExp(`Art\\. 37, c\\. 3, lett\\. ${letter}\\)`, 'i'))
      ).toBeInTheDocument();
      expect(
        section.getByText(new RegExp(`Riferimento contrattuale:.*lett\\. ${letter}\\)`, 'i'))
      ).toBeInTheDocument();
    }
  });
});
