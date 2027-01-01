import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../AuthContext';

const auth = vi.hoisted(() => ({
    onAuthStateChange: vi.fn(),
    signOut: vi.fn(),
    unsubscribe: vi.fn(),
    clearLocalAuthSession: vi.fn(),
    hasLocalAuthSessionChanged: vi.fn(),
}));

vi.mock('../../services/supabase', () => ({
    supabase: { auth },
    clearLocalAuthSession: auth.clearLocalAuthSession,
    getAuthSessionId: (session: Session | null) => session?.refresh_token ?? null,
    hasLocalAuthSessionChanged: auth.hasLocalAuthSessionChanged,
    isSameAuthSession: (a: Session | null, b: Session | null) => !!a && !!b && a.refresh_token === b.refresh_token,
    signOutAuthSession: (_session: Session, scope: 'global' | 'local') => scope === 'global' ? auth.signOut() : auth.signOut({ scope }),
}));

const original = {
    user: { id: 'alice' }, access_token: 'access-original', refresh_token: 'refresh-original',
} as Session;
const refreshed = { ...original, access_token: 'access-refreshed' };
const replacement = { ...original, access_token: 'access-new', refresh_token: 'refresh-new' };

let state: ReturnType<typeof useAuth>;
let emit: (event: AuthChangeEvent, session: Session | null) => void;

function renderProvider() {
    function Probe() {
        state = useAuth();
        return null;
    }
    return render(<AuthProvider><Probe /></AuthProvider>);
}

async function deliver(event: AuthChangeEvent, session: Session | null) {
    act(() => emit(event, session));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    auth.onAuthStateChange.mockImplementation((listener) => {
        emit = listener;
        return { data: { subscription: { unsubscribe: auth.unsubscribe } } };
    });
    auth.signOut.mockResolvedValue({ error: null });
    auth.hasLocalAuthSessionChanged.mockReturnValue(false);
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('AuthProvider', () => {
    it('sblocca il bootstrap e pubblica il refresh in un task successivo alla callback Supabase', async () => {
        renderProvider();
        expect(state.loading).toBe(true);
        await act(async () => { await Promise.resolve().then(() => {
            expect(emit('INITIAL_SESSION', original)).toBeUndefined();
            expect(state.session).toBeNull();
        }); });
        expect(state.loading).toBe(true);

        await act(async () => { await vi.advanceTimersByTimeAsync(0); });
        expect(state.session).toBe(original);
        expect(state.user).toBe(original.user);
        expect(state.loading).toBe(false);

        await deliver('TOKEN_REFRESHED', refreshed);
        expect(state.session).toBe(refreshed);
    });

    it('ignora la sessione iniziale e il refresh obsoleti dopo un accesso più recente', async () => {
        renderProvider();
        await deliver('SIGNED_IN', replacement);
        await deliver('INITIAL_SESSION', original);
        await deliver('TOKEN_REFRESHED', refreshed);
        expect(state.session).toBe(replacement);
    });

    it('mostra l’accesso dopo il timeout iniziale e può ancora ripristinare una sessione valida', async () => {
        renderProvider();
        await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
        expect(state.loading).toBe(false);
        expect(state.session).toBeNull();
        await deliver('INITIAL_SESSION', original);
        expect(state.session).toBe(original);
    });

    it('annulla i task accodati allo smontaggio e ignora ulteriori notifiche', async () => {
        const view = renderProvider();
        emit('INITIAL_SESSION', original);
        view.unmount();
        emit('SIGNED_IN', replacement);
        await vi.runAllTimersAsync();
        expect(auth.unsubscribe).toHaveBeenCalledOnce();
        expect(state.session).toBeNull();
    });

    it('deduplica il logout e scarta notifiche accodate o refresh della sessione disconnessa', async () => {
        renderProvider();
        await deliver('INITIAL_SESSION', original);
        emit('TOKEN_REFRESHED', refreshed);

        await act(async () => {
            const first = state.signOut();
            expect(state.signOut()).toBe(first);
            await first;
        });
        expect(auth.signOut).toHaveBeenCalledOnce();
        expect(auth.clearLocalAuthSession).toHaveBeenCalledWith(original);
        expect(state.session).toBeNull();

        await deliver('TOKEN_REFRESHED', refreshed);
        await deliver('SIGNED_IN', original);
        expect(state.session).toBeNull();
        await deliver('SIGNED_IN', replacement);
        expect(state.session).toBe(replacement);
    });

    it.each(['returned', 'aborted', 'rejected'])('prova il logout locale quando quello globale fallisce (%s)', async (mode) => {
        if (mode === 'returned') auth.signOut.mockResolvedValueOnce({ error: new Error('SDK') });
        else auth.signOut.mockRejectedValueOnce(mode === 'aborted' ? new DOMException('Aborted', 'AbortError') : new Error('SDK'));
        auth.signOut.mockRejectedValueOnce(new Error('local')); // Anche questo errore consente la pulizia.
        renderProvider();
        await deliver('INITIAL_SESSION', original);

        await act(async () => { await state.signOut(); });
        expect(auth.signOut.mock.calls).toEqual([[], [{ scope: 'local' }]]);
        expect(auth.clearLocalAuthSession).toHaveBeenCalledWith(original);
        expect(state.session).toBeNull();
        expect(state.loading).toBe(false);
    });

    it('pulisce la sessione dopo uno stallo globale senza accodare un secondo tentativo', async () => {
        let fail!: (error: Error) => void;
        auth.signOut.mockReturnValue(new Promise((_resolve, reject) => { fail = reject; }));
        renderProvider();
        await deliver('INITIAL_SESSION', original);
        let logout!: Promise<void>;
        act(() => { logout = state.signOut(); });
        expect(state.session).toBeNull();

        await act(async () => { await vi.advanceTimersByTimeAsync(2000); await logout; });
        expect(auth.signOut).toHaveBeenCalledOnce();
        expect(auth.clearLocalAuthSession).toHaveBeenCalledWith(original);
        expect(state.loading).toBe(false);

        await deliver('SIGNED_IN', replacement);
        await act(async () => { fail(new Error('SDK')); });
        expect(auth.signOut).toHaveBeenCalledOnce();
        expect(state.session).toBe(replacement);
    });

    it('pulisce la sessione e sblocca l’interfaccia se il fallback locale si blocca', async () => {
        auth.signOut.mockResolvedValueOnce({ error: new Error('SDK') });
        auth.signOut.mockReturnValueOnce(new Promise(() => {}));
        renderProvider();
        await deliver('INITIAL_SESSION', original);
        let logout!: Promise<void>;
        act(() => { logout = state.signOut(); });

        await act(async () => { await vi.advanceTimersByTimeAsync(2000); await logout; });
        expect(auth.signOut.mock.calls).toEqual([[], [{ scope: 'local' }]]);
        expect(auth.clearLocalAuthSession).toHaveBeenCalledWith(original);
        expect(state.loading).toBe(false);
    });

    it('salta il fallback quando durante il logout arriva una sessione differente', async () => {
        let fail!: (result: { error: Error }) => void;
        auth.signOut.mockReturnValueOnce(new Promise((resolve) => { fail = resolve; }));
        renderProvider();
        await deliver('INITIAL_SESSION', original);
        let logout!: Promise<void>;
        act(() => { logout = state.signOut(); });
        await deliver('SIGNED_IN', replacement);
        await deliver('SIGNED_OUT', null);
        expect(state.session).toBe(replacement);

        await act(async () => { fail({ error: new Error('SDK') }); await logout; });
        expect(auth.signOut).toHaveBeenCalledOnce();
        expect(auth.clearLocalAuthSession).toHaveBeenCalledOnce();
        expect(auth.clearLocalAuthSession).toHaveBeenCalledWith(original);
        expect(state.session).toBe(replacement);
        expect(state.loading).toBe(false);
    });

    it('salta il fallback quando un’altra scheda ha già salvato una sessione differente', async () => {
        auth.signOut.mockResolvedValueOnce({ error: new Error('SDK') });
        auth.hasLocalAuthSessionChanged.mockReturnValueOnce(false).mockReturnValueOnce(true);
        renderProvider();
        await deliver('INITIAL_SESSION', original);

        await act(async () => { await state.signOut(); });
        expect(auth.signOut).toHaveBeenCalledOnce();
        expect(auth.clearLocalAuthSession).toHaveBeenCalledWith(original);
        expect(state.loading).toBe(false);
    });
});
