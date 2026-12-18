import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeInput } from '../../application/input/inputNormalizer';
import type { NormativeData } from '../../domain';
import { createEmptyFundData } from '../../domain/emptyFund';
import { overtimeFadKeys } from '../../domain/overtime2027';
import { calculateFundCompletely } from '../../logic/calculation/fundEngine';
import { Current2027EvidenceFields } from '../Current2027Section';

const boundary = vi.hoisted(() => ({
  state: {} as any,
  dispatch: vi.fn() as (action: any) => void,
  saveState: vi.fn(),
  setScopeAndTab: vi.fn(),
}));
vi.mock('../../contexts/AppContext', () => ({ useAppContext: () => boundary }));
afterEach(cleanup);

const normative = { riferimenti_normativi: {} } as NormativeData;

function renderStraordinario(setup?: (fund: ReturnType<typeof createEmptyFundData>) => void) {
  const initialFund = createEmptyFundData(2027, 'Comune sintetico');
  initialFund.metadata = {
    ...initialFund.metadata,
    snapshotStatus: 'OPEN',
  };
  setup?.(initialFund);
  let latestFund = initialFund;

  const Wrapper = () => {
    const [fundState, setFundState] = useState(initialFund);
    boundary.state = {
      currentYear: 2027,
      currentEntity: { id: 'ente-1', name: 'Comune sintetico' },
      hydratedSnapshotKey: 'ente-1:2027',
      fundData: fundState,
      calculationResult: calculateFundCompletely(normalizeInput(fundState), normative),
    };
    boundary.dispatch = (action: any) => {
      if (action.type === 'UPDATE_ANNUAL_DATA') {
        setFundState(prev => {
          const next = { ...prev, annualData: { ...prev.annualData, ...action.payload } };
          latestFund = next;
          return next;
        });
      } else if (action.type === 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA') {
        setFundState(prev => {
          const next = {
            ...prev,
            fondoAccessorioDipendenteData: { ...prev.fondoAccessorioDipendenteData, ...action.payload },
          };
          latestFund = next;
          return next;
        });
      }
    };
    boundary.saveState = vi.fn().mockResolvedValue({ success: true });
    boundary.setScopeAndTab = vi.fn();
    return <Current2027EvidenceFields id="straordinario" />;
  };

  render(<Wrapper />);
  return () => latestFund;
}

describe('Scheda Stanziamento per straordinario 2027 organizzata come Decurtazioni', () => {
  it('espone il pannello inline senza modale con i 4 tab normativi S.01-S.24, R.01-R.10 ed Economie e gestisce i flussi S.01, S.17, R.04 e calcolatore economie', () => {
    const getFund = renderStraordinario(fund => {
      fund.annualData.hasDirigenza = false;
    });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const panel = screen.getByTestId('overtime-panel');

    expect(within(panel).getByRole('tab', { name: /Dotazione e incrementi \(5\)/i })).toBeInTheDocument();
    expect(within(panel).getByRole('tab', { name: /Finanziamenti speciali \(18\)/i })).toBeInTheDocument();
    expect(within(panel).getByRole('tab', { name: /Riduzioni e trasferimenti \(10\)/i })).toBeInTheDocument();
    expect(within(panel).getByRole('tab', { name: /Economie a consuntivo/i })).toBeInTheDocument();

    // Tab 1 (ente senza dirigenza): mostra S.03 e S.04 ma nasconde S.02 (enti con dirigenza)
    const ordinaryListbox = within(panel).getByRole('listbox', { name: /Fonte di finanziamento straordinario/i });
    expect(within(ordinaryListbox).getAllByRole('option')).toHaveLength(5);
    expect(within(ordinaryListbox).getByRole('option', { name: /S\.03 · Incremento con risorse proprie di bilancio – enti senza dirigenza/i })).toBeInTheDocument();
    expect(within(ordinaryListbox).getByRole('option', { name: /S\.04 · Incremento mediante riduzione del Fondo/i })).toBeInTheDocument();
    expect(within(ordinaryListbox).queryByRole('option', { name: /S\.02 ·/i })).not.toBeInTheDocument();
    fireEvent.click(within(ordinaryListbox).getByRole('option', { name: /S\.01 · Dotazione ordinaria storica/i }));
    fireEvent.change(within(panel).getByLabelText(/^Dotazione ordinaria di riferimento \(€\)/i), {
      target: { value: '10000' },
    });
    fireEvent.click(within(panel).getByRole('button', { name: 'Aggiungi voce' }));

    expect(screen.getByTestId('overtime-ordinary')).toHaveTextContent(/€\s*10\.000,00/);
    expect(screen.getByTestId('overtime-subject')).toHaveTextContent(/€\s*10\.000,00/);
    expect(screen.getByTestId('overtime-excluded')).toHaveTextContent('Da acquisire');
    expect(screen.getByTestId('overtime-total')).toHaveTextContent('Da acquisire');

    // Attesta assenza finanziamenti specifici -> excluded € 0,00 e totale € 10.000,00
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /Attesta assenza di finanziamenti specifici \(straordinario elettorale, calamità, ecc\.\)/i,
      }),
    );
    expect(screen.getByTestId('overtime-excluded')).toHaveTextContent(/€\s*0,00/);
    expect(screen.getByTestId('overtime-total')).toHaveTextContent(/€\s*10\.000,00/);

    // Tab 2: Finanziamenti speciali (18) + ricerca + S.17 Imposta di soggiorno (€ 3.000, esclusa ex lege senza select Trattamento)
    fireEvent.click(within(panel).getByRole('tab', { name: /Finanziamenti speciali/i }));
    expect(within(panel).getAllByRole('option')).toHaveLength(18);
    fireEvent.change(within(panel).getByLabelText(/Cerca fonte di finanziamento/i), { target: { value: 'soggiorno' } });
    expect(within(panel).getAllByRole('option')).toHaveLength(1);
    fireEvent.click(within(panel).getByRole('option', { name: /S\.17 · Straordinario Polizia Locale finanziato dall’imposta di soggiorno/i }));

    expect(within(panel).queryByLabelText('Trattamento ai fini del limite')).not.toBeInTheDocument();
    expect(within(panel).getByText(/Esclusa automaticamente dal limite art\. 23, c\. 2/i)).toBeInTheDocument();
    fireEvent.change(within(panel).getByLabelText(/^Importo della risorsa \(€\)/i), { target: { value: '3000' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Aggiungi voce' }));

    expect(screen.getByTestId('overtime-excluded')).toHaveTextContent(/€\s*3\.000,00/);
    expect(screen.getByTestId('overtime-total')).toHaveTextContent(/€\s*13\.000,00/);

    // Tab 3: Riduzioni (10) -> R.04 (€ 1.000) senza select trattamento
    fireEvent.click(within(panel).getByRole('tab', { name: /Riduzioni e trasferimenti/i }));
    const redListbox = within(panel).getByRole('listbox', { name: /Tipologia di riduzione straordinario/i });
    expect(within(redListbox).getAllByRole('option')).toHaveLength(10);
    fireEvent.click(within(redListbox).getByRole('option', { name: /R\.04 · Riduzione annuale per rispetto del limite/i }));
    expect(within(panel).queryByLabelText('Risorse incise rispetto al limite')).not.toBeInTheDocument();
    fireEvent.change(within(panel).getByLabelText(/^Importo della riduzione \(€\)/i), { target: { value: '1000' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Aggiungi riduzione' }));

    expect(screen.getByTestId('overtime-subject')).toHaveTextContent(/€\s*9\.000,00/);
    expect(screen.getByTestId('overtime-total')).toHaveTextContent(/€\s*12\.000,00/);

    // Tab 4: Economie a consuntivo con calcolatore (100000 - 75000 - 5000 - 3000 = 17000)
    fireEvent.click(within(panel).getByRole('tab', { name: /Economie a consuntivo/i }));
    fireEvent.change(within(panel).getByLabelText(/^Dotazione ordinaria netta 2026 \(€\)/i), { target: { value: '100000' } });
    fireEvent.change(within(panel).getByLabelText(/^Compensi già liquidati \(€\)/i), { target: { value: '75000' } });
    fireEvent.change(within(panel).getByLabelText(/^Compensi maturati da liquidare \(€\)/i), { target: { value: '5000' } });
    fireEvent.change(within(panel).getByLabelText(/^Obbligazioni residue banca delle ore \(€\)/i), { target: { value: '3000' } });
    expect(within(panel).getByTestId('overtime-savings-calculated')).toHaveTextContent(/€\s*17\.000,00/);

    fireEvent.click(within(panel).getByRole('button', { name: 'Usa importo calcolato' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Salva economie a consuntivo' }));

    expect(getFund().fondoAccessorioDipendenteData[overtimeFadKeys.savings]).toBe(17000);
    expect(getFund().annualData.straordinario2027?.savings?.confirmed).toBe(true);
    expect(screen.getAllByTestId('overtime-registered-item')).toHaveLength(4);
  });

  it('nasconde di default i riferimenti documentali dietro flag opt-in e li apre se valorizzati', () => {
    renderStraordinario(fund => {
      fund.annualData.hasDirigenza = false;
    });

    expect(screen.queryByLabelText(/Atto e riferimento ·/i)).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('checkbox', { name: /Vuoi introdurre i riferimenti documentali e note\?/i }),
    );
    expect(screen.getByLabelText(/Atto e riferimento ·/i)).toBeInTheDocument();

    const panel = screen.getByTestId('overtime-panel');
    fireEvent.click(within(panel).getByRole('tab', { name: /Riduzioni e trasferimenti/i }));
    fireEvent.click(within(panel).getByRole('option', { name: /R\.04 · Riduzione annuale/i }));
    expect(within(panel).queryByLabelText(/Atto della riduzione/i)).not.toBeInTheDocument();
    fireEvent.click(
      within(panel).getByRole('checkbox', {
        name: /Vuoi introdurre il riferimento documentale di questa riduzione\?/i,
      }),
    );
    expect(within(panel).getByLabelText(/Atto della riduzione/i)).toBeInTheDocument();

    cleanup();
    renderStraordinario(fund => {
      fund.annualData.hasDirigenza = false;
      fund.annualData.quadroRisorse2027 = {
        evidence: { straordinario: { source: 'Delibera G.C. 12/2027' } },
      };
    });
    expect(screen.getByLabelText(/Atto e riferimento ·/i)).toHaveValue('Delibera G.C. 12/2027');
  });

  it('segna Documentato nel Quadro risorse 2027 quando ordinario e assenza specifici sono confermati', () => {
    const fund = createEmptyFundData(2027, 'Comune sintetico');
    fund.annualData.hasDirigenza = false;
    fund.annualData.fondoLavoroStraordinario = 10000;
    fund.annualData.straordinario2027 = { specificNone: true };
    fund.annualData.quadroRisorse2027 = {
      evidence: {
        straordinario: { confirmed: true },
      },
    };
    const result = calculateFundCompletely(normalizeInput(fund), normative);
    const overtimeRow = result.compliance.art23c2.review2027?.rows.find(r => r.id === 'straordinario');
    expect(overtimeRow).toMatchObject({
      status: 'Documentato',
      documented: true,
      subject: 10000,
      excluded: 0,
      total: 10000,
    });
  });

  it('mostra solo S.02 e nasconde S.03/S.04 negli enti con dirigenza', () => {
    renderStraordinario(fund => {
      fund.annualData.hasDirigenza = true;
    });

    const panel = screen.getByTestId('overtime-panel');
    expect(within(panel).getByRole('tab', { name: /Dotazione e incrementi \(4\)/i })).toBeInTheDocument();
    const listbox = within(panel).getByRole('listbox', { name: /Fonte di finanziamento straordinario/i });
    expect(within(listbox).getAllByRole('option')).toHaveLength(4);
    expect(within(listbox).getByRole('option', { name: /S\.02 · Incremento con risorse proprie di bilancio – enti con dirigenza/i })).toBeInTheDocument();
    expect(within(listbox).queryByRole('option', { name: /S\.03 ·/i })).not.toBeInTheDocument();
    expect(within(listbox).queryByRole('option', { name: /S\.04 ·/i })).not.toBeInTheDocument();
  });
});
