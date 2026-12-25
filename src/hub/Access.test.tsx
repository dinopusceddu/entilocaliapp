import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { access } from './core';

vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn() }));
vi.mock('../services/supabase', () => ({ supabase: {} }));
vi.mock('../contexts/AppContext', () => ({ useAppContext: vi.fn() }));
vi.mock('./core', async () => ({
  ...await vi.importActual<typeof import('./core')>('./core'),
  access: vi.fn(),
}));

const password = 'Password di collaudo';

function submit(first: string, confirmation: string) {
  fireEvent.change(screen.getByLabelText('Nuova password'), { target: { value: first } });
  fireEvent.change(screen.getByLabelText('Ripeti password'), { target: { value: confirmation } });
  fireEvent.submit(screen.getByRole('button', { name: 'Salva password' }).closest('form')!);
}

describe('Collegamenti di attivazione e recupero 2.4', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
  });

  it('conserva il link fino alla riuscita e attiva senza creare un client Auth', async () => {
    const fragment = '#fl24=activate&key=prova';
    history.replaceState(null, '', fragment);
    const { LinkFlow, isLink } = await import('./Access');
    expect(isLink).toBe(true);
    render(<LinkFlow />);
    expect(location.hash).toBe(fragment);
    expect(access).not.toHaveBeenCalled();

    submit(password, 'Conferma errata');
    expect(await screen.findByText('Le password non coincidono.')).toBeInTheDocument();
    expect(access).not.toHaveBeenCalled();

    vi.mocked(access).mockRejectedValueOnce(Error('Non è stato possibile salvare la password. Riprova.'));
    submit(password, password);
    expect(await screen.findByText('Non è stato possibile salvare la password. Riprova.')).toBeInTheDocument();
    expect(location.hash).toBe(fragment);

    vi.mocked(access).mockResolvedValueOnce('Password impostata e accesso attivato.');
    submit(password, password);
    expect(await screen.findByText('Password impostata e accesso attivato.')).toBeInTheDocument();
    expect(access).toHaveBeenLastCalledWith('activate', { key: 'prova', password });
    expect(createClient).not.toHaveBeenCalled();
    expect(location.hash).toBe('');
  });

  it('verifica il recupero al salvataggio e riprova con la stessa sessione isolata', async () => {
    const auth = {
      verifyOtp: vi.fn().mockResolvedValue({ error: null }),
      updateUser: vi.fn()
        .mockResolvedValueOnce({ error: { code: 'weak_password' } })
        .mockResolvedValueOnce({ error: null }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    };
    vi.mocked(createClient).mockReturnValue({ auth } as unknown as ReturnType<typeof createClient>);
    history.replaceState(null, '', '#fl24=recovery&key=recupero');
    const { LinkFlow } = await import('./Access');
    render(<LinkFlow />);
    expect(auth.verifyOtp).not.toHaveBeenCalled();

    submit(password, password);
    await screen.findByText(/La password non rispetta i requisiti/);
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'recupero', type: 'recovery' });
    expect(vi.mocked(createClient).mock.calls[0]?.[2]?.auth).toMatchObject({
      persistSession: false,
      detectSessionInUrl: false,
    });

    submit(password, password);
    await screen.findByText('Password aggiornata. Accedi con la nuova password.');
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' }));
    expect(auth.verifyOtp).toHaveBeenCalledTimes(1);
    expect(auth.updateUser).toHaveBeenLastCalledWith({ password });
    expect(access).not.toHaveBeenCalled();
  });
});
