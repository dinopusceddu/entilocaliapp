import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { access } from './core';
import { supabase } from '../services/supabase';
import { AuthPage } from '../pages/AuthPage';
import { useAuth } from '../contexts/AuthContext';
import { federations, jobs, version } from '../../supabase/functions/fl-access/fields';

vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn() }));
vi.mock('../services/supabase', () => ({ supabase: { rpc: vi.fn(), auth: { signInWithPassword: vi.fn(), signOut: vi.fn() } } }));
vi.mock('../contexts/AppContext', () => ({ useAppContext: vi.fn() }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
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

describe('Accesso, richiesta e recupero', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('mostra una vista alla volta e torna all’accesso con il focus sul titolo', async () => {
    render(<AuthPage />);
    const login = screen.getByRole('form', { name: 'Accedi alla piattaforma' });
    const email = 'prova@example.test';
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });

    fireEvent.click(screen.getByRole('button', { name: 'Richiedi l’accesso' }));
    expect(login).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Richiesta di accesso' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Password dimenticata?' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Email *')).toBeRequired();
    const acknowledgement = screen.getByRole('checkbox');
    expect(acknowledgement).toHaveAccessibleName(new RegExp(`versione ${version.replace(/\./g, '\\.')}`));
    expect(acknowledgement).toBeRequired();
    fireEvent.click(screen.getByRole('button', { name: 'Torna all’accesso' }));

    fireEvent.click(screen.getByRole('button', { name: 'Password dimenticata?' }));
    expect(screen.getByRole('heading', { name: 'Recupero password' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Richiedi l’accesso' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Torna all’accesso' }));
    expect(screen.getByRole('heading', { name: 'Accedi alla piattaforma' })).toHaveFocus();
    expect(screen.getByLabelText('Email')).toHaveValue(email);

    vi.mocked(supabase.auth.signInWithPassword).mockRejectedValueOnce({ code: 'invalid_credentials' });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
    fireEvent.submit(screen.getByRole('form', { name: 'Accedi alla piattaforma' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail o password non corretta.');
    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({ email, password });
  });

  it('mantiene la richiesta in caso di errore e mostra la conferma all’accesso dopo l’invio', async () => {
    render(<AuthPage />);
    const email = 'prova@example.test';
    const name = 'Utente Prova';
    fireEvent.click(screen.getByRole('button', { name: 'Richiedi l’accesso' }));
    const form = screen.getByRole('form', { name: 'Richiesta di accesso' });
    fireEvent.change(screen.getByLabelText('Nome e cognome *'), { target: { value: name } });
    fireEvent.change(screen.getByLabelText('Email *'), { target: { value: email } });
    fireEvent.change(screen.getByLabelText('Federazione territoriale di riferimento *'), {
      target: { value: federations[0] },
    });
    fireEvent.change(screen.getByLabelText('Qualifica o funzione *'), { target: { value: jobs[0] } });
    fireEvent.click(screen.getByRole('checkbox'));

    vi.mocked(access).mockRejectedValueOnce(Error('Riprova.')).mockResolvedValueOnce('Richiesta inviata.');
    fireEvent.submit(form);
    expect(await screen.findByRole('status')).toHaveTextContent('Riprova.');
    expect(form).toBeInTheDocument();
    fireEvent.submit(form);
    expect(await screen.findByRole('status')).toHaveTextContent('Richiesta inviata.');
    expect(access).toHaveBeenLastCalledWith('apply', expect.objectContaining({ email, name, accepted: true, version }));
    expect(screen.getByRole('form', { name: 'Accedi alla piattaforma' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Password dimenticata?' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Email *'), { target: { value: email } });
    vi.mocked(access).mockResolvedValueOnce('Collegamento inviato.');
    fireEvent.submit(screen.getByRole('form', { name: 'Recupero password' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Collegamento inviato.');
    expect(access).toHaveBeenLastCalledWith('recover', expect.objectContaining({ email, accepted: false, version }));
  });

  it('riapre l’informativa dal titolo e restituisce il focus al pulsante', async () => {
    const { Privacy } = await import('./Privacy');
    render(<Privacy />);
    const trigger = screen.getByRole('button', { name: 'Informativa sulla privacy' });
    const dialog = screen.getByRole<HTMLDialogElement>('dialog', { hidden: true });

    // Simula le operazioni native del dialog che dipendono dal browser.
    dialog.showModal = () => {
      dialog.open = true;
    };
    dialog.close = () => {
      dialog.open = false;
      dialog.dispatchEvent(new Event('close'));
    };

    fireEvent.click(trigger);
    const title = screen.getByRole('heading', { name: 'Informativa sul trattamento dei dati personali' });
    expect(dialog).toHaveAccessibleName(title.textContent);
    expect(title).toHaveFocus();
    expect(screen.getByText(`Art. 13 del Regolamento UE 2016/679 · ${version}`)).toBeInTheDocument();
    expect(screen.getAllByRole('button').filter((button) => dialog.contains(button))[0]).toHaveTextContent('Chiudi');

    dialog.scrollTop = 500;
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi' }));
    expect(dialog.open).toBe(false);
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    expect(dialog.scrollTop).toBe(0);
    expect(title).toHaveFocus();
  });
});

describe('Uscita dall’informativa', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it.each([
    Error('Failed to fetch'),
    new DOMException('The operation was aborted.', 'AbortError'),
  ])('rende Esci disponibile durante la lettura del profilo e recupera dal rifiuto (%j)', async (error) => {
    const { PrivacyGate } = await import('./Access');
    let rejectExit!: (reason: unknown) => void;
    const signOut = vi.fn().mockImplementationOnce(() => new Promise((_, reject) => { rejectExit = reject; }))
      .mockResolvedValueOnce(undefined);
    vi.mocked(useAuth).mockReturnValue({ signOut, session: null, user: null, loading: false });
    vi.mocked(supabase.rpc).mockImplementation(() => new Promise(() => {}) as unknown as ReturnType<typeof supabase.rpc>);
    render(<PrivacyGate><p>Contenuto riservato</p></PrivacyGate>);
    expect(screen.getByText('Caricamento…')).toBeInTheDocument();
    expect(screen.queryByText('Contenuto riservato')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Esci' }));
    const leaving = screen.getByRole('button', { name: 'Uscita in corso…' });
    expect(leaving).toBeDisabled();
    fireEvent.click(leaving);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(supabase.auth.signOut).not.toHaveBeenCalled();

    await act(async () => rejectExit(error));
    expect(screen.getByRole('alert')).toHaveTextContent('Non è stato possibile uscire. Riprova.');
    const retry = screen.getByRole('button', { name: 'Esci' });
    expect(retry).toBeEnabled();
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Esci' })).toBeEnabled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(signOut).toHaveBeenCalledTimes(2);
  });

  it('non monta il contenuto riservato se il profilo arriva durante l’uscita', async () => {
    const { PrivacyGate } = await import('./Access');
    let finishAccount!: (value: unknown) => void;
    const signOut = vi.fn(() => new Promise<void>(() => {}));
    vi.mocked(useAuth).mockReturnValue({ signOut, session: null, user: null, loading: false });
    vi.mocked(supabase.rpc).mockImplementation(() => new Promise(resolve => {
      finishAccount = resolve;
    }) as unknown as ReturnType<typeof supabase.rpc>);
    render(<PrivacyGate><p>Contenuto riservato</p></PrivacyGate>);
    fireEvent.click(screen.getByRole('button', { name: 'Esci' }));
    await act(async () => finishAccount({ data: { accepted: true, version }, error: null }));
    expect(screen.queryByText('Contenuto riservato')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Uscita in corso…' })).toBeDisabled();
  });
});
