import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Archive } from '../../ccdi/model';
import { createEmptyFundData } from '../../domain/emptyFund';
import { AnnualSnapshotStatus } from '../../domain/snapshot';
import type { CalculationResult, FundData } from '../../domain';
import type { Current2027Row } from '../../domain/current2027';
import { deriveCanonicalFundResult } from '../../logic/calculation/canonicalFundLedger';
import { CcdiPage } from '../CcdiPage';

const mockContext = vi.hoisted(() => vi.fn());
vi.mock('../../contexts/AppContext', () => ({ useAppContext: mockContext }));
vi.mock('../../ccdi/word', () => ({ word: async () => new Uint8Array() }));

afterEach(cleanup);

describe('CCDI 2027 · risorse esterne nell’Allegato A', () => {
  it.each(['triennale', 'annuale'] as const)('compila importi e aggiorna l’anteprima nel %s', (mode) => {
    const fundData = createEmptyFundData(2027, 'Comune di Prova');
    fundData.metadata = { snapshotStatus: AnnualSnapshotStatus.OPEN, closedAt: null, closedBy: null, closureVersion: 0 };
    fundData.annualData.hasDirigenza = false;
    fundData.annualData.riparto2027 = { rows: [{ id: 'a', institute: 'individual', source: 'stable', proposed: 7000 }] };
    fundData.annualData.ccdi2027 = {
      active: mode,
      [mode]: { answers: { period: '2027-2029', edition: 'lunga' }, history: [] },
    };
    mockContext.mockReturnValue({
      state: { fundData, currentYear: 2027, calculationResult: null },
      dispatch: ({ payload }: { payload: { ccdi2027: Archive } }) => {
        fundData.annualData.ccdi2027 = payload.ccdi2027;
      },
    });

    const view = render(<CcdiPage />);
    const page = screen.getByRole('main');
    Object.defineProperty(page, 'scrollIntoView', { value: vi.fn() });
    const navigation = within(screen.getByRole('navigation', { name: 'Fasi della contrattazione' }));
    fireEvent.click(navigation.getByRole('button', { name: 'Sottoscrizione' }));
    const pl = screen.getByRole('spinbutton', { name: /Previdenza complementare e welfare della Polizia Locale fuori dal Fondo/ });
    const other = screen.getByRole('spinbutton', { name: /Altre risorse per trattamenti accessori fuori dal Fondo/ });
    expect(pl).toHaveValue(null);
    expect(other).toHaveValue(null);

    fireEvent.change(pl, { target: { value: '0' } });
    view.rerender(<CcdiPage />);
    fireEvent.change(other, { target: { value: '320.10' } });
    view.rerender(<CcdiPage />);
    expect(fundData.annualData.ccdi2027[mode]?.answers).toMatchObject({
      allegatoExternalPl: '0',
      allegatoExternalOther: '320.10',
    });

    fireEvent.click(navigation.getByRole('button', { name: 'Verifica' }));
    fireEvent.click(screen.getByText('Risorse esterne', { selector: 'summary' }));
    const table = within(screen.getByText('Risorse esterne', { selector: 'summary' }).parentElement!);
    expect(table.getByRole('row', { name: /Previdenza e welfare della Polizia Locale/ })).toHaveTextContent('€ 0,00');
    expect(table.getByRole('row', { name: /Altre risorse per trattamenti accessori/ })).toHaveTextContent('€ 320,10');
  });

  it('archivia l’ipotesi e consente il definitivo solo se il testo è conforme', async () => {
    const fundData = createEmptyFundData(2027, 'Comune di Prova');
    fundData.metadata = { snapshotStatus: AnnualSnapshotStatus.OPEN, closedAt: null, closedBy: null, closureVersion: 0 };
    const answers = {
      stage: 'Ipotesi', edition: 'breve', period: '2027-2029', reference: 'CCDI vigente, articolo 10', signed: '2027-01-05',
      place: 'Municipio', day: '2027-03-01', hour: '11:00', president0: 'Mario Rossi', rsu0: 'Anna Bianchi', union0: 'Luca Verdi',
      president0status: 'Presente e firmatario', rsu0status: 'Presente e firmatario', union0status: 'Presente e firmatario',
      attoUnico: 'Sì', allegatoExternalPl: '1250.50', allegatoExternalOther: '499.50',
      annualindividual: 'Riparto secondo i criteri del sistema di valutazione.',
      finalDay: '2027-04-04', finalHour: '11:00',
      pre: '2027-03-01', sent: '2027-03-02', outcome: 'Parere favorevole', opinion: 'Verbale n. 12', reviewed: '2027-03-20',
      auth: 'Deliberazione n. 27', authorized: '2027-03-25',
    };
    Object.assign(fundData.annualData, {
      hasDirigenza: false, fondoLavoroStraordinario: 0, straordinario2027: { specificNone: true },
      costituzione2027: { adoption: 'adopted', enactedTotal: 80000, constitutiveAct: 'Determina n. 12 del 03/03/2027' },
      utilizzi2027: { fixed: {
        progression: { mode: 'notApplicable' }, allowance: { mode: 'notApplicable' },
        nursery: { mode: 'notApplicable' }, formerVIII: { mode: 'notApplicable' },
      } },
      riparto2027: { performanceParticipants: 12, rows: [{ id: 'a', institute: 'individual', source: 'stable', proposed: 80000, agreed: 80000 }] },
      ccdi2027: { active: 'annuale', annuale: { answers, history: [] } },
    });
    const documented = (id: Current2027Row['id'], subject: number): Current2027Row => ({
      id, status: subject ? 'Documentato' : 'Zero attestato', notApplicable: false, documented: true,
      issues: [], total: subject, subject, excluded: 0, hasInput: true,
    });
    const notApplicable = (id: Current2027Row['id']): Current2027Row => ({
      id, status: 'Inapplicabile', notApplicable: true, documented: false, issues: [], hasInput: false,
    });
    const result = {
      canonicalFund: deriveCanonicalFundResult([{ source: 'MANUAL', component: 'STABLE', art23Treatment: 'SUBJECT',
        status: 'VALID', competenceYear: 2027, id: 'base', operation: 'ADDITION', amount: 80000 }]),
      compliance: { checks: [], art23c2: {
        status: 'VALID', comparisonReady: true, isCompliant: true, limite: 135000, valoreSoggetto: 80000, delta: 55000,
        review2027: { limitReady: true, forecast: false, issues: [], documentedSubtotal: 80000,
          rows: [documented('dipendente', 80000), documented('eq', 0), documented('straordinario', 0),
            notApplicable('segretario'), notApplicable('dirigenza')] },
      } },
    } satisfies Pick<CalculationResult, 'canonicalFund' | 'compliance'>;
    const saveState = vi.fn(async (_fund: FundData) => ({ success: true }));
    mockContext.mockReturnValue({
      state: { fundData, currentYear: 2027, calculationResult: result },
      saveState,
      dispatch: ({ payload }: { payload: { ccdi2027: Archive } }) => {
        fundData.annualData.ccdi2027 = payload.ccdi2027;
      },
    });
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = vi.fn(() => 'blob:ccdi-test');
      static revokeObjectURL = vi.fn();
    });
    const timeouts = vi.spyOn(globalThis, 'setTimeout');
    const clickDownload = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      const view = render(<CcdiPage />);
      Object.defineProperty(screen.getByRole('main'), 'scrollIntoView', { value: vi.fn() });
      const navigate = (name: string) => fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name }));
      navigate('Verifica');
      const hypothesis = screen.getByRole('button', { name: /Archivia e scarica Ipotesi/ });
      expect(hypothesis).toBeEnabled();
      fireEvent.click(hypothesis);
      await waitFor(() => expect(clickDownload).toHaveBeenCalledTimes(1));
      expect(fundData.annualData.ccdi2027?.annuale?.history.map(r => r.document.stage)).toEqual(['Ipotesi']);
      navigate('Impostazione');
      fireEvent.change(screen.getByLabelText('Fase della trattativa'), { target: { value: 'Definitivo' } });
      view.rerender(<CcdiPage />);
      navigate('Sottoscrizione');
      const conformity = /Confermare la conformità del testo all’ipotesi/;
      fireEvent.change(screen.getByLabelText(conformity), { target: { value: 'Confermo' } });
      view.rerender(<CcdiPage />);
      navigate('Verifica');
      expect(screen.getByRole('button', { name: /Archivia e scarica Definitivo/ })).toBeEnabled();

      navigate('Sottoscrizione');
      const pl = /Previdenza complementare e welfare della Polizia Locale fuori dal Fondo/;
      fireEvent.change(screen.getByRole('spinbutton', { name: pl }), { target: { value: '1350.50' } });
      view.rerender(<CcdiPage />);
      fireEvent.change(screen.getByLabelText(conformity), { target: { value: 'Confermo' } });
      view.rerender(<CcdiPage />);
      navigate('Verifica');
      expect(screen.getByText('Archivia l’ipotesi aggiornata prima di predisporre il definitivo.')).toBeVisible();
      expect(screen.getByRole('button', { name: /Archivia e scarica Definitivo/ })).toBeDisabled();

      navigate('Sottoscrizione');
      fireEvent.change(screen.getByRole('spinbutton', { name: pl }), { target: { value: '1250.50' } });
      view.rerender(<CcdiPage />);
      fireEvent.change(screen.getByLabelText(conformity), { target: { value: 'Confermo' } });
      view.rerender(<CcdiPage />);
      navigate('Verifica');
      fireEvent.click(screen.getByRole('button', { name: /Archivia e scarica Definitivo/ }));
      await waitFor(() => expect(clickDownload).toHaveBeenCalledTimes(2));
      expect(saveState).toHaveBeenCalledTimes(2);
      expect(fundData.annualData.ccdi2027?.annuale?.history.map(r => [r.document.stage, r.document.original?.tables[1][1][2]]))
        .toEqual([['Ipotesi', '€ 1.250,50'], ['Definitivo', '€ 1.250,50']]);
    } finally {
      timeouts.mock.calls.forEach(([, delay], index) => {
        if (delay === 60000) clearTimeout(timeouts.mock.results[index].value);
      });
      timeouts.mockRestore();
      vi.unstubAllGlobals();
      clickDownload.mockRestore();
    }
  });
});
