import { atob as decodeBase64, Buffer } from 'node:buffer';
import type { Session } from '@supabase/supabase-js';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({}) }));

const key = 'sb-synthetic-project-auth-token';
let authService: typeof import('../supabase');

function session(sessionId: string, refresh = 'first'): Session {
  return {
    access_token: `synthetic.${Buffer.from(JSON.stringify({ session_id: sessionId, rotation: refresh })).toString('base64url')}.signature`,
    refresh_token: refresh,
    expires_in: 3600,
    token_type: 'bearer',
    user: { id: 'synthetic-user', app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' },
  };
}

beforeAll(async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://synthetic-project.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'synthetic-browser-key');
  try {
    authService = await import('../supabase');
  } finally {
    vi.unstubAllEnvs();
  }
});

beforeEach(() => {
  vi.stubGlobal('atob', decodeBase64);
  localStorage.clear();
});

afterEach(() => { vi.unstubAllGlobals(); });

describe('Pulizia locale di una sessione Supabase', () => {
  it('cancella soltanto le chiavi auth del progetto dopo il refresh della stessa sessione', () => {
    localStorage.setItem(key, JSON.stringify(session('same', 'rotated')));
    expect(authService.getAuthSessionId(session('same', 'rotated'))).toBe('same');
    const related = [`${key}-user`, `${key}-code-verifier`];
    for (const item of related) localStorage.setItem(item, 'value');
    localStorage.setItem(`${key}-flows-code-verifier`, JSON.stringify(['parallel-flow']));
    localStorage.setItem(`${key}-flow-parallel-flow-code-verifier`, 'verifier');
    localStorage.setItem('sb-elsewhere-auth-token', 'other-project');
    localStorage.setItem('fl24-password-recovery', 'different-client');
    localStorage.setItem('unrelated-pref', 'kept');

    authService.clearLocalAuthSession(session('same'));

    for (const item of [key, ...related]) expect(localStorage.getItem(item)).toBeNull();
    expect(localStorage.getItem('sb-elsewhere-auth-token')).toBe('other-project');
    expect(localStorage.getItem('fl24-password-recovery')).toBe('different-client');
    expect(localStorage.getItem(`${key}-flows-code-verifier`)).toBe(JSON.stringify(['parallel-flow']));
    expect(localStorage.getItem(`${key}-flow-parallel-flow-code-verifier`)).toBe('verifier');
    expect(localStorage.getItem('unrelated-pref')).toBe('kept');
  });

  it('preserva un nuovo accesso dello stesso utente e le chiavi collegate', () => {
    const successor = JSON.stringify(session('new-login'));
    localStorage.setItem(key, successor);
    localStorage.setItem(`${key}-code-verifier`, 'verifier');

    expect(authService.hasLocalAuthSessionChanged(session('old-login'))).toBe(true);
    authService.clearLocalAuthSession(session('old-login'));
    authService.clearLocalAuthSession(null);

    expect(localStorage.getItem(key)).toBe(successor);
    expect(localStorage.getItem(`${key}-code-verifier`)).toBe('verifier');
  });

  it('non rimuove una sessione dalla struttura non riconoscibile', () => {
    localStorage.setItem(key, 'invalid session');
    authService.clearLocalAuthSession(session('same'));
    expect(localStorage.getItem(key)).toBe('invalid session');
  });
});
