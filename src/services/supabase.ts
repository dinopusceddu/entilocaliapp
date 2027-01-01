import { createClient, type Session } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase URL or Anon Key is missing. Check your .env file.');
}

const projectUrl = supabaseUrl ? new URL(supabaseUrl) : undefined;
// Match the SDK default so sessions saved by existing releases remain readable.
const authStorageKey = `sb-${projectUrl?.hostname.split('.')[0]}-auth-token`;
const logoutUrl = supabaseUrl ? new URL(supabaseUrl.replace(/\/?$/, '/') + 'auth/v1/logout') : undefined;
const logoutRequestTimeout = 1500;

type SessionIdentity = Pick<Session, 'access_token' | 'refresh_token'> & { user?: Pick<Session['user'], 'id'> };

function readAuthSessionId(accessToken?: string): string | null {
  try {
    const payload = accessToken?.split('.')[1];
    if (!payload) return null;
    const { session_id: id } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof id === 'string' && id.length > 0 ? id : null;
  } catch {
    return null;
  }
}

// This identifier is for local session correlation only. Supabase still validates credentials.
export function getAuthSessionId(session: SessionIdentity | null): string | null {
  return readAuthSessionId(session?.access_token);
}

export function isSameAuthSession(expected: SessionIdentity | null, current: SessionIdentity | null): boolean {
  if (!expected?.user?.id || expected.user.id !== current?.user?.id) return false;
  const expectedId = getAuthSessionId(expected);
  const currentId = getAuthSessionId(current);
  if (expectedId && currentId) return expectedId === currentId;
  return Boolean(
    (expected.access_token && expected.access_token === current.access_token) ||
    (expected.refresh_token && expected.refresh_token === current.refresh_token),
  );
}

function readLocalAuthSession(): SessionIdentity | null | undefined {
  try {
    const stored = window.localStorage.getItem(authStorageKey);
    return stored === null ? null : JSON.parse(stored) as SessionIdentity;
  } catch {
    return undefined;
  }
}

export function hasLocalAuthSessionChanged(expected: SessionIdentity | null): boolean {
  const stored = readLocalAuthSession();
  return Boolean(stored && !isSameAuthSession(expected, stored));
}

export function clearLocalAuthSession(expected: SessionIdentity | null): void {
  if (!isSameAuthSession(expected, readLocalAuthSession() ?? null)) return;

  const storage = window.localStorage;
  storage.removeItem(authStorageKey);
  storage.removeItem(`${authStorageKey}-user`);
  storage.removeItem(`${authStorageKey}-code-verifier`);
}

function isSessionAccessToken(session: SessionIdentity | null, token: string): boolean {
  if (!session) return false;
  if (session.access_token === token) return true;
  const id = readAuthSessionId(token);
  return id !== null && getAuthSessionId(session) === id;
}

let pendingGlobalSignOut: { expected: SessionIdentity | null } | undefined;

async function fetchWithLogoutDeadline(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request = input instanceof Request ? input : undefined;
  const url = new URL(request?.url ?? String(input), projectUrl);
  if (!logoutUrl || url.origin !== logoutUrl.origin || url.pathname !== logoutUrl.pathname ||
      (init?.method ?? request?.method) !== 'POST') {
    return fetch(input, init);
  }

  const global = url.searchParams.get('scope') === 'global';
  const token = new Headers(init?.headers ?? request?.headers).get('authorization')?.replace(/^Bearer\s+/i, '');
  const rejectReplacedSession = () => {
    if (!global || !token) return;
    const stored = readLocalAuthSession();
    if ((pendingGlobalSignOut && !isSessionAccessToken(pendingGlobalSignOut.expected, token)) ||
        (stored !== undefined && !isSessionAccessToken(stored, token))) {
      throw new DOMException('The local authentication session changed during sign-out.', 'AbortError');
    }
  };

  rejectReplacedSession();
  const controller = new AbortController();
  const signal = init?.signal ?? request?.signal;
  const cancel = () => controller.abort(signal?.reason);
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => controller.abort(), logoutRequestTimeout);
  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    // The global SDK path removes storage after a successful response.
    rejectReplacedSession();
    return response;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

export const supabase = createClient(
  supabaseUrl || '',
  supabaseAnonKey || '',
  { global: { fetch: fetchWithLogoutDeadline } },
);

export async function signOutAuthSession(expected: Session | null, scope: 'global' | 'local') {
  if (hasLocalAuthSessionChanged(expected) || (scope === 'global' && pendingGlobalSignOut)) {
    return { error: new Error('The local authentication session changed or a sign-out is in progress.') };
  }
  const operation = { expected };
  if (scope === 'global') pendingGlobalSignOut = operation;
  try {
    return scope === 'global' ? await supabase.auth.signOut() : await supabase.auth.signOut({ scope });
  } finally {
    if (pendingGlobalSignOut === operation) pendingGlobalSignOut = undefined;
  }
}
