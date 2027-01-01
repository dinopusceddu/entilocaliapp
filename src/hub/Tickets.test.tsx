import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { version } from '../../package.json';
import { supabase } from '../services/supabase';
import { Tickets } from './Tickets';

vi.mock('../services/supabase', () => ({
  supabase: { rpc: vi.fn(async () => ({ data: [], error: null })) },
}));

vi.mock('../contexts/AppContext', () => ({
  useAppContext: () => ({ state: { currentUser: { id: 'test-user' }, currentYear: 2027 } }),
}));

it('mostra e invia la versione del pacchetto quando si apre una segnalazione', async () => {
  render(<Tickets />);
  await screen.findByText('Nessuna segnalazione con questi filtri.');
  fireEvent.click(screen.getByRole('button', { name: 'Nuova segnalazione' }));
  expect(screen.getByText(`Dati tecnici inclusi · ${version}`, { exact: false })).toBeVisible();

  fireEvent.change(screen.getByLabelText('Oggetto'), { target: { value: 'Prova versione' } });
  fireEvent.change(screen.getByLabelText('Descrizione'), { target: { value: 'Dati sintetici' } });
  fireEvent.click(screen.getByRole('button', { name: 'Invia segnalazione' }));

  await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('fl24_hub', expect.objectContaining({
    op: 'open',
    p: expect.objectContaining({ context: expect.objectContaining({ version }) }),
  })));
});
