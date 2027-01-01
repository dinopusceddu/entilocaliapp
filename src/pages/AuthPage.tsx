import { LoginOptions, type AccessView } from '../hub/Access';
import { appPath } from '../utils/appPaths';
import { authErrorMessage } from '../utils/authFeedback';
import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabase';

import { Mail, Lock, AlertCircle } from 'lucide-react';
import { APP_NAME } from '../constants.ts';

export const AuthPage: React.FC = () => {
    const [view, setView] = useState<AccessView>('login');
    const previousView = useRef(view);
    const viewTitle = useRef<HTMLHeadingElement>(null);
    const [loading, setLoading] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (previousView.current !== view) {
            previousView.current = view;
            viewTitle.current?.focus();
        }
    }, [view]);

    const handleAuth = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            const { error } = await supabase.auth.signInWithPassword({
                email,
                password,
            });
            if (error) throw error;
        } catch (error) {
            setError(authErrorMessage(error, 'login'));
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F9FA] py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-lg w-full space-y-6 bg-white p-8 rounded-[8px] border border-slate-200">
                <div>
                    <div className="flex justify-center mb-5">
                        <img
                            src={appPath('/logo.png')}
                            alt="Logo FP CGIL"
                            className="h-20 w-auto object-contain"
                        />
                    </div>
                    <h2 className="mt-2 text-center text-xl font-bold text-slate-900 tracking-tight">
                        {APP_NAME}
                    </h2>
                    <h3 id="access-view-title" ref={viewTitle} tabIndex={-1} className="mt-1 text-center text-sm text-slate-600">
                        {view === 'apply' ? 'Richiesta di accesso' : view === 'recover' ? 'Recupero password' : 'Accedi alla piattaforma'}
                    </h3>
                </div>
                {view === 'login' && <form aria-labelledby="access-view-title" className="mt-6 space-y-5" onSubmit={handleAuth}>
                    <div className="space-y-4">
                        <div>
                            <label htmlFor="email-address" className="block text-xs font-medium text-slate-700 mb-1.5">Email</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                                    <Mail size={16} />
                                </span>
                                <input
                                    id="email-address"
                                    name="email"
                                    type="email"
                                    autoComplete="email"
                                    required
                                    className="appearance-none block w-full pl-9 pr-3 py-2 border border-slate-300 rounded-[6px] bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#C8102E]/15 focus:border-[#C8102E] text-sm transition-colors"
                                    placeholder="nome@esempio.it"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                />
                            </div>
                        </div>
                        <div>
                            <label htmlFor="password" className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                                    <Lock size={16} />
                                </span>
                                <input
                                    id="password"
                                    name="password"
                                    type="password"
                                    autoComplete="current-password"
                                    required
                                    className="appearance-none block w-full pl-9 pr-3 py-2 border border-slate-300 rounded-[6px] bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#C8102E]/15 focus:border-[#C8102E] text-sm transition-colors"
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                />
                            </div>
                        </div>
                    </div>

                    {error && (
                        <div role="alert" className="rounded-[8px] bg-[#FEF2F2] p-3.5 border border-[#FECACA]">
                            <div className="flex items-start gap-2.5">
                                <AlertCircle className="h-4 w-4 text-[#991B1B] shrink-0 mt-0.5" aria-hidden="true" />
                                <div>
                                    <h3 className="text-sm font-semibold text-[#991B1B]">Errore di accesso</h3>
                                    <p className="mt-0.5 text-sm text-[#991B1B]">{error}</p>
                                </div>
                            </div>
                        </div>
                    )}

                    <div>
                        <button
                            type="submit"
                            disabled={loading}
                            className="group relative w-full flex justify-center py-2.5 px-4 border border-transparent text-sm font-semibold rounded-[6px] text-white bg-[#C8102E] hover:bg-[#9E0B22] focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#C8102E]/40 disabled:opacity-60 transition-colors"
                        >
                            {loading ? (
                                <span className="flex items-center">
                                    <svg className="animate-spin -ml-1 mr-3 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                    Accesso in corso...
                                </span>
                            ) : 'Accedi'}
                        </button>
                    </div>
                </form>}
                <LoginOptions step={view} onChange={setView} />
            </div>
        </div>
    );
};
