import { beforeEach, describe, expect, it, vi } from 'vitest';
import { supabase } from '../services/supabase';
import { authErrorMessage } from '../utils/authFeedback';
import { access } from './core';

vi.mock('../services/supabase', () => ({ supabase: { functions: { invoke: vi.fn() } } }));
vi.mock('../contexts/AppContext', () => ({ useAppContext: vi.fn() }));

describe('Messaggi di accesso', () => {
  it('traduce i codici di autenticazione e riconosce le credenziali errate anche senza codice', () => {
    const invalid = 'E-mail o password non corretta.';
    expect(authErrorMessage({ code: 'invalid_credentials', message: 'Unexpected detail' }, 'login')).toBe(invalid);
    expect(authErrorMessage(new Error('Invalid login credentials'), 'login')).toBe(invalid);
    expect(authErrorMessage({ code: 'email_not_confirmed' }, 'login')).toContain('posta indesiderata');
    expect(authErrorMessage({ status: 429 }, 'login')).toBe('Troppe richieste. Riprova più tardi.');
  });

  it('spiega gli errori di collegamento e password', () => {
    expect(authErrorMessage({ code: 'otp_expired' }, 'link')).toContain('scaduto');
    expect(authErrorMessage({ code: 'weak_password' }, 'password')).toContain('requisiti di sicurezza');
    expect(authErrorMessage({ code: 'same_password' }, 'password')).toContain('diversa da quella attuale');
    expect(authErrorMessage({ code: 'session_expired' }, 'password')).toContain('Accedi di nuovo');
  });

  it('usa messaggi contestuali per gli errori sconosciuti', () => {
    const providerError = new Error('Unexpected database constraint');
    expect(authErrorMessage(providerError, 'login')).toBe('Accesso non riuscito. Riprova.');
    expect(authErrorMessage(providerError, 'registration')).toContain('richiesta di accesso');
    expect(authErrorMessage(providerError, 'link')).toContain('verificare il collegamento');
    expect(authErrorMessage(providerError, 'password')).toContain('aggiornare la password');
  });
});

describe('Avvisi sugli invii e-mail', () => {
  const invoke = vi.mocked(supabase.functions.invoke);

  beforeEach(() => {
    invoke.mockReset();
  });

  it.each(['apply', 'recover', 'verify', 'integrate'])('ricorda lo spam a chi attende e-mail dopo %s', async (op) => {
    const message = 'Se la richiesta è valida, riceverai le istruzioni via e-mail.';
    invoke.mockResolvedValue({ data: { ok: true, message }, error: null });
    await expect(access(op, {})).resolves.toBe(
      message + ' Se non ricevi l’e-mail, controlla anche la cartella della posta indesiderata (spam).',
    );
  });

  it('mantiene l’errore applicativo e gestisce risposte mancanti', async () => {
    invoke.mockResolvedValueOnce({ data: { ok: false, message: 'Verificare i dati.' }, error: null });
    invoke.mockResolvedValueOnce({ data: null, error: null });
    await expect(access('apply', {})).rejects.toThrow('Verificare i dati.');
    await expect(access('apply', {})).rejects.toThrow('Non è stato possibile inviare la richiesta di accesso.');
  });

  it('mantiene il messaggio conclusivo dopo aver impostato la password', async () => {
    const message = 'Password impostata. Accedi con la nuova password.';
    invoke.mockResolvedValue({ data: { ok: true, message }, error: null });
    await expect(access('activate', {})).resolves.toBe(message);
  });
});
