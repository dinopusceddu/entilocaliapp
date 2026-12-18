import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AdminPareriPage } from '../AdminPareriPage';

const defaultDraft = {
  record_id: 'draft-1',
  aran_id: '39695',
  version_no: 1,
  stato: 'draft',
  is_current: false,
  data_pubblicazione: '15 Dicembre 2026',
  updated_at: '2026-12-16',
  argomenti: ['Indennità per responsabilità'],
  quesito: 'Part-time e specifiche responsabilità, art. 84 CCNL 16.11.2022?',
  risposta: 'Art. 55 del CCNL del 23.02.2026 e art. 7, comma 4, lett. f), del CCNL del 28 ottobre 2026.',
  qa_flags: [],
};

const { rpc, from, setMockRows } = vi.hoisted(() => {
  let mockRows: Record<string, unknown>[] = [];
  const from = vi.fn(() => ({
    select() {
      return this;
    },
    order() {
      return this;
    },
    limit: async () => ({ data: [] }),
    range: async () => ({ data: mockRows }),
  }));
  return {
    rpc: vi.fn(async () => ({ error: null })),
    from,
    setMockRows: (next: Record<string, unknown>[]) => {
      mockRows = next;
    },
  };
});
vi.mock('../../contexts/AppContext', () => ({ useAppContext: () => ({ state: { currentUser: {} } }) }));
vi.mock('../../application/policies/authorizationPolicy', () => ({ canAccessAdminArea: () => true }));
vi.mock('../../services/supabase', () => ({ supabase: { from, rpc } }));

beforeEach(() => {
  vi.clearAllMocks();
  setMockRows([defaultDraft]);
});
afterEach(cleanup);

it('mostra tre articoli e due schede senza pubblicare e invia solo le scelte confermate', async () => {
  render(<AdminPareriPage />);
  fireEvent.click(await screen.findByText(/#39695/));
  const links = screen.getAllByRole('checkbox') as HTMLInputElement[];
  expect(links).toHaveLength(5);
  expect(links.every((c) => c.checked)).toBe(true);
  expect(rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText('Guida · Part time'));
  fireEvent.click(screen.getByRole('button', { name: 'Pubblica' }));
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith(
      'aran_decide',
      expect.objectContaining({
        rid: 'draft-1',
        decision: 'publish',
        item: expect.objectContaining({
          articoliCollegati: ['ccnl-16112022-art-84', 'ccnl-23022026-art-55', 'ccnl-28102026-art-7'],
          schedeCollegate: [expect.stringContaining('specifiche-responsabilit')],
        }),
      }),
    ),
  );
  await screen.findByText('Versione pubblicata');
});

it('pubblica in blocco solo le bozze pulite dopo conferma esplicita', async () => {
  setMockRows([
    defaultDraft,
    {
      record_id: 'review-2',
      aran_id: '39696',
      version_no: 2,
      stato: 'review',
      is_current: false,
      data_pubblicazione: '15 Dicembre 2026',
      updated_at: '2026-12-16',
      argomenti: [],
      quesito: 'Quesito in revisione su modifica precedente?',
      risposta: 'Risposta modificata da verificare manualmente.',
      qa_flags: [],
    },
    {
      record_id: 'flagged-3',
      aran_id: '39697',
      version_no: 1,
      stato: 'draft',
      is_current: false,
      data_pubblicazione: '15 Dicembre 2026',
      updated_at: '2026-12-16',
      argomenti: [],
      quesito: 'Quesito con avviso QA?',
      risposta: 'Risposta potenzialmente incompleta.',
      qa_flags: ['Risposta da verificare'],
    },
    {
      record_id: 'draft-4',
      aran_id: '39698',
      version_no: 1,
      stato: 'draft',
      is_current: false,
      data_pubblicazione: '15 Dicembre 2026',
      updated_at: '2026-12-16',
      argomenti: ['Ferie'],
      quesito: 'Ferie e permessi brevi nel comparto Funzioni Locali?',
      risposta: 'Si applica l’art. 42 del CCNL 16.11.2022 sui permessi brevi.',
      qa_flags: [],
    },
  ]);

  render(<AdminPareriPage />);
  const bulkButton = await screen.findByRole('button', { name: 'Pubblica bozze pulite (2)' });
  fireEvent.click(bulkButton);
  expect(rpc).not.toHaveBeenCalled();
  expect(screen.getByText(/Pubblicare 2 bozze pulite/i)).toBeTruthy();
  expect(screen.getByText(/2 pareri rimangono in coda per verifica manuale/i)).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Conferma pubblicazione (2)' }));

  await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
  expect(rpc).toHaveBeenNthCalledWith(
    1,
    'aran_decide',
    expect.objectContaining({
      rid: 'draft-1',
      decision: 'publish',
      item: expect.objectContaining({
        articoliCollegati: ['ccnl-16112022-art-84', 'ccnl-23022026-art-55', 'ccnl-28102026-art-7'],
      }),
    }),
  );
  expect(rpc).toHaveBeenNthCalledWith(
    2,
    'aran_decide',
    expect.objectContaining({
      rid: 'draft-4',
      decision: 'publish',
      item: expect.objectContaining({
        articoliCollegati: ['ccnl-16112022-art-42'],
      }),
    }),
  );
  await screen.findByText('Pubblicate 2 bozze pulite.');
});
