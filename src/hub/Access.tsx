import React, { useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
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
  const [verified, set] = useState(false),
    [done, finish] = useState(false);
  const restore = mode === 'recovery' || mode === 'invite';
  useEffect(() => {
    history.replaceState(null, '', location.pathname + location.search);
  }, []);
  return (
    <Frame>
      {!done && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            run(async () => {
              if (!key) throw Error('Collegamento incompleto.');
              if (!restore) {
                const result = await access(mode || '', { key, reason: form.get('reason') });
                finish(true);
                return result;
              }
              if (!verified) {
                const { error } = await supabase.auth.verifyOtp({
                  token_hash: key,
                  type: mode === 'invite' ? 'invite' : 'recovery',
                });
                if (error) throw Error('Collegamento scaduto o già utilizzato. Richiedine uno nuovo.');
                set(true);
                return '';
              }
              if (form.get('password') !== form.get('confirm')) throw Error('Le password non coincidono.');
              const { error } = await supabase.auth.updateUser({ password: String(form.get('password')) });
              if (error) throw error;
              const out = await supabase.auth.signOut();
              if (out.error) throw out.error;
              finish(true);
              return 'Password aggiornata. Accedi con la nuova password.';
            });
          }}
        >
          <h3>
            {restore
              ? 'Imposta la password'
              : mode === 'integrate'
                ? 'Integra la richiesta'
                : 'Conferma il tuo indirizzo e-mail'}
          </h3>
          {verified && (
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
            {verified ? 'Salva password' : 'Conferma e prosegui'}
          </button>
        </form>
      )}
      {notice}
      <a href={location.pathname}>Torna alla Toolbox</a>
    </Frame>
  );
}
export const isLink = ['invite', 'recovery', 'verify', 'integrate'].includes(mode || '');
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
