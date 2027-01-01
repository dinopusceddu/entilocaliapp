import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { clearLocalAuthSession, getAuthSessionId, hasLocalAuthSessionChanged, isSameAuthSession, signOutAuthSession, supabase } from '../services/supabase';

interface AuthContextType {
    session: Session | null;
    user: User | null;
    signOut: () => Promise<void>;
    loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const initialSessionTimeout = 5000;
const signOutTimeout = 2000;

type SignOutResult = 'success' | 'failure' | 'timeout';

async function attemptSignOut(session: Session, scope: 'global' | 'local'): Promise<SignOutResult> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            signOutAuthSession(session, scope).then(({ error }): SignOutResult => error ? 'failure' : 'success'),
            new Promise<SignOutResult>((resolve) => { timer = setTimeout(() => resolve('timeout'), signOutTimeout); }),
        ]);
    } catch {
        return 'failure';
    } finally {
        clearTimeout(timer);
    }
}

function clearSession(session: Session) {
    try {
        clearLocalAuthSession(session);
    } catch {
        console.warn('[Auth] Impossibile rimuovere la sessione dal browser.');
    }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [session, setSession] = useState<Session | null>(null);
    const [loading, setLoading] = useState(true);
    const active = useRef(false);
    const currentSession = useRef<Session | null>(null);
    const authEpoch = useRef(0);
    const signedOutSessionId = useRef<string | null>(null);
    const pendingSignOut = useRef<{ session: Session; promise: Promise<void> } | null>(null);

    const publish = useCallback((nextSession: Session | null) => {
        currentSession.current = nextSession;
        setSession(nextSession);
        setLoading(pendingSignOut.current !== null);
    }, []);

    useEffect(() => {
        active.current = true;
        let subscribed = true;
        let receivedSession = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const events: { event: AuthChangeEvent; session: Session | null; epoch: number }[] = [];
        const initialTimer = setTimeout(() => setLoading(pendingSignOut.current !== null), initialSessionTimeout);

        function applyEvents() {
            timer = undefined;
            for (const { event, session: nextSession, epoch } of events.splice(0)) {
                if (epoch !== authEpoch.current || (event === 'INITIAL_SESSION' && (receivedSession || epoch !== 0))) continue;
                receivedSession = true;
                clearTimeout(initialTimer);
                const current = currentSession.current;
                const logout = pendingSignOut.current;
                if (event === 'SIGNED_OUT' && logout && current && !isSameAuthSession(logout.session, current)) continue;
                if (nextSession && signedOutSessionId.current && signedOutSessionId.current === getAuthSessionId(nextSession)) {
                    clearSession(nextSession);
                    continue;
                }
                if ((event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED' || event === 'MFA_CHALLENGE_VERIFIED')
                    && current && !isSameAuthSession(current, nextSession)) continue;
                if (event === 'SIGNED_OUT' && current) signedOutSessionId.current = getAuthSessionId(current);
                publish(nextSession);
            }
        }

        // Supabase invoca INITIAL_SESSION al momento della sottoscrizione. Gli aggiornamenti React
        // avvengono nel task successivo, fuori dalla callback delle notifiche del client Auth.
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
            if (!subscribed) return;
            events.push({ event, session: nextSession, epoch: authEpoch.current });
            timer ??= setTimeout(applyEvents, 0);
        });

        return () => {
            subscribed = false;
            active.current = false;
            clearTimeout(initialTimer);
            clearTimeout(timer);
            subscription.unsubscribe();
        };
    }, [publish]);

    const signOut = useCallback(() => {
        if (pendingSignOut.current) return pendingSignOut.current.promise;
        const departingSession = currentSession.current;
        if (!departingSession) return Promise.resolve();

        authEpoch.current += 1;
        signedOutSessionId.current = getAuthSessionId(departingSession);
        const promise = Promise.resolve().then(async () => {
            try {
                if (hasLocalAuthSessionChanged(departingSession)) return;
                const result = await attemptSignOut(departingSession, 'global');
                const current = currentSession.current;
                // Una richiesta SDK ancora sospesa potrebbe prendere in carico una sessione successiva.
                // In quel caso si usa la pulizia locale condizionale anziché accodare un secondo logout.
                if (result === 'failure' && (!current || isSameAuthSession(departingSession, current))
                    && !hasLocalAuthSessionChanged(departingSession)) {
                    await attemptSignOut(departingSession, 'local');
                }
            } finally {
                clearSession(departingSession);
                pendingSignOut.current = null;
                if (active.current) setLoading(false);
            }
        });
        pendingSignOut.current = { session: departingSession, promise };
        publish(null);
        return promise;
    }, [publish]);

    const value = {
        session,
        user: session?.user ?? null,
        signOut,
        loading,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
