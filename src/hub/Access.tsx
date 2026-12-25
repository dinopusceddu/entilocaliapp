import React, { useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import { authErrorMessage } from '../utils/authFeedback';
import { access, hub, useAction, useLoad, Status, Options } from './core';
import { federations, jobs, version } from '../../supabase/functions/fl-access/fields';
import { Check, Privacy } from './Privacy';
import { APP_NAME } from '../constants';
const params = new URLSearchParams(location.hash.slice(1));
const mode = params.get('fl24'),
  key = params.get('key');
export function Fields({
  initial = {},
  required = true,
}: {
  initial?: Record<string, string>;
  required?: boolean;
}) {
  const [job, set] = useState(initial.job || '');
  return (
    <>
      <label>
        Federazione territoriale di riferimento {required && '*'}
        <select name="federation" required={required} defaultValue={initial.federation || ''}>
          <option value="">Scegli la federazione</option>
          <Options values={federations} />
        </select>
      </label>
      <small>
        La selezione indica la struttura di riferimento e non costituisce dichiarazione di iscrizione
        sindacale.
      </small>
      <label>
        Qualifica o funzione {required && '*'}
        <select name="job" required={required} value={job} onChange={(e) => set(e.target.value)}>
          <option value="">Scegli la funzione</option>
          <Options values={jobs} />
        </select>
      </label>
      {job === 'Altro' && (
        <label>
          Specifica (facoltativo)
          <input name="other" maxLength={80} defaultValue={initial.other} />
        </label>
      )}
      <label>
        Ente di appartenenza (facoltativo)
        <input name="entity" maxLength={120} defaultValue={initial.entity} />
      </label>
    </>
  );
}
export function Profile() {
  const { rows, error, loading } = useLoad<any>('account', {}, null),
    { busy, notice, run } = useAction();
  return (
    <div className="fl24">
      <Privacy />
      <Status {...{ error, loading }} />
      {rows && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const p = Object.fromEntries(new FormData(e.currentTarget));
            run(() => hub('profile', p));
          }}
        >
          <Fields initial={rows.details || {}} required={false} />
          <button disabled={busy} className="primary">
            Salva profilo
          </button>
        </form>
      )}
      {notice}
    </div>
  );
}
export function LoginOptions() {
  const [step, set] = useState(''),
    { busy, notice, run } = useAction();
  return (
    <div className="fl24">
      {version.includes('revisione') && (
        <small>Ambiente di collaudo · Per le prove usa solo dati dimostrativi.</small>
      )}
      <button type="button" onClick={() => set('recover')}>
        Password dimenticata?
      </button>
      <button type="button" onClick={() => set('apply')}>
        Richiedi l’accesso
      </button>
      {step && (
        <form
          key={step}
          onSubmit={(e) => {
            e.preventDefault();
            const p = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              const result = await access(step, { ...p, version, accepted: !!p.accepted });
              set('');
              return result;
            });
          }}
        >
          <h2>{step === 'apply' ? 'Richiesta di accesso' : 'Recupero password'}</h2>
          {step === 'apply' && (
            <label>
              Nome e cognome *<input name="name" autoComplete="name" required maxLength={120} />
            </label>
          )}
          <label>
            E-mail *<input name="email" type="email" autoComplete="email" required maxLength={254} />
          </label>
          <input hidden tabIndex={-1} autoComplete="off" name="website" />
          {step === 'apply' && (
            <>
              <Fields />
              <label>
                Motivazione della richiesta (facoltativa)
                <textarea name="motivation" maxLength={1200} />
              </label>
              <Privacy />
              <Check />
            </>
          )}
          <button disabled={busy} className="primary">
            {step === 'apply' ? 'Invia richiesta' : 'Invia collegamento'}
          </button>
          <button type="button" onClick={() => set('')}>
            Annulla
          </button>
        </form>
      )}
      {notice}
      {step !== 'apply' && <Privacy />}
    </div>
  );
}
function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main className="fl24 mx-auto max-w-xl p-5">
      <h2>{APP_NAME}</h2>
      {children}
    </main>
  );
}
export function LinkFlow() {
  const { run, notice, busy } = useAction();
  const [done, finish] = useState(false);
  const recovery = useRef<typeof supabase.auth | null>(null);
  const setsPassword = mode === 'activate' || mode === 'recovery';
  const complete = () => {
    history.replaceState(null, '', location.pathname + location.search);
    finish(true);
  };
  return (
    <Frame>
      {mode === 'invite' && (
        <p>Chiedi all’amministrazione regionale di reinviare l’invito con il nuovo collegamento di attivazione.</p>
      )}
      {!done && mode !== 'invite' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            run(async () => {
              if (!key) throw Error('Collegamento incompleto.');
              if (!setsPassword) {
                const result = await access(mode || '', { key, reason: form.get('reason') });
                complete();
                return result;
              }
              const password = String(form.get('password'));
              if (password !== form.get('confirm')) throw Error('Le password non coincidono.');
              if (mode === 'activate') {
                const result = await access('activate', { key, password });
                complete();
                return result;
              }
              if (!recovery.current) {
                const client = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
                  auth: {
                    storageKey: 'fl24-password-recovery',
                    persistSession: false,
                    autoRefreshToken: false,
                    detectSessionInUrl: false,
                  },
                });
                const { error } = await client.auth.verifyOtp({ token_hash: key, type: 'recovery' });
                if (error) throw Error(authErrorMessage(error, 'link'));
                recovery.current = client.auth;
              }
              const { error } = await recovery.current.updateUser({ password });
              if (error) throw Error(authErrorMessage(error, 'password'));
              await recovery.current.signOut({ scope: 'local' });
              recovery.current = null;
              complete();
              return 'Password aggiornata. Accedi con la nuova password.';
            });
          }}
        >
          <h3>
            {setsPassword
              ? 'Imposta la password'
              : mode === 'integrate'
                ? 'Integra la richiesta'
                : 'Conferma il tuo indirizzo e-mail'}
          </h3>
          {setsPassword && (
            <>
              <label>
                Nuova password
                <input name="password" type="password" autoComplete="new-password" required minLength={10} />
              </label>
              <label>
                Ripeti password
                <input name="confirm" type="password" autoComplete="new-password" required minLength={10} />
              </label>
            </>
          )}
          {mode === 'integrate' && (
            <label>
              Informazioni richieste
              <textarea name="reason" maxLength={1500} required />
            </label>
          )}
          <button className="primary" disabled={busy}>
            {setsPassword ? 'Salva password' : 'Conferma e prosegui'}
          </button>
        </form>
      )}
      {notice}
      <a href={location.pathname}>Torna alla Toolbox</a>
    </Frame>
  );
}
export const isLink = ['activate', 'invite', 'recovery', 'verify', 'integrate'].includes(mode || '');
export function PrivacyGate({ children }: { children: React.ReactNode }) {
  const { rows, loading, error } = useLoad<any>('account', {}, null);
  const { notice, busy, run } = useAction();
  if (rows?.accepted && rows.version === version) return <>{children}</>;
  return (
    <Frame>
      <Status {...{ loading, error }} />
      {rows && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await hub('accept', { version });
              window.dispatchEvent(new Event('fl24'));
            });
          }}
        >
          <h3>Prima di proseguire</h3>
          <Privacy />
          <Check />
          <button className="primary" disabled={busy || version !== rows.version}>
            Prosegui
          </button>
        </form>
      )}
      {notice}
      <button onClick={() => supabase.auth.signOut()}>Esci</button>
    </Frame>
  );
}
