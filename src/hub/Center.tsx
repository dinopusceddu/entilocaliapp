import React, { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { supabase } from '../services/supabase';
import { useAppContext } from '../contexts/AppContext';
import { useGo, changed, useLoad, useAction, Status, access, date } from './core';
import { Profile } from './Access';
const labels: Record<string, string> = {
  userManagement: 'Richieste di accesso',
  adminPareri: 'Pareri ARAN da valutare',
  documents: 'Schede da pubblicare',
  pdf: 'PDF da autorizzare',
  missing: 'Originali da verificare',
  feedbackAdmin: 'Segnalazioni da esaminare',
  sync: 'Problemi di sincronizzazione',
  messages: 'Messaggi ricevuti',
  notifications: 'Notifiche personali',
};
export function Center() {
  const {
    state: { currentUser },
  } = useAppContext();
  const { rows, error, loading } = useLoad<Record<string, number>>('counts', {}, {}),
    go = useGo();
  const modal = useRef<HTMLDialogElement>(null);
  const total = Object.values(rows).reduce((a, b) => a + b, 0);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) changed();
    }, 60000);
    const channel = supabase
      .channel?.('fl24-' + currentUser.id)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'fl24_refresh' }, changed)
      .subscribe();
    return () => {
      clearInterval(timer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [currentUser.id]);
  return (
    <div className="fl24">
      <button
        type="button"
        aria-label={'Centro notifiche · ' + (error ? 'non disponibile' : total)}
        className="relative"
        onClick={() => {
          changed();
          modal.current?.showModal();
        }}
      >
        <Bell size={19} />
        {(error || total > 0) && (
          <span className="absolute -top-2 -right-2 bg-[#C8102E] text-white text-xs rounded-full px-1.5">
            {error ? '!' : total}
          </span>
        )}
      </button>
      <dialog ref={modal} aria-label="Centro notifiche">
        <div className="fl24">
          <div className="row justify-between">
            <h2>Centro notifiche</h2>
            <button onClick={() => modal.current?.close()}>Chiudi</button>
          </div>
          {error ? (
            <p role="alert">
              Conteggio non disponibile. <button onClick={changed}>Riprova</button>
            </p>
          ) : loading ? (
            'Aggiornamento…'
          ) : (
            Object.entries(labels).map(
              ([k, title]) =>
                k in rows &&
                (k !== 'sync' || rows[k] > 0) && (
                  <React.Fragment key={k}>
                    {k === 'userManagement' && <h3>Attività amministrative</h3>}
                    {k === 'messages' && <h3>Comunicazioni personali</h3>}
                    <button
                      className="flex justify-between"
                      onClick={() => {
                        modal.current?.close();
                        go(k);
                      }}
                    >
                      {title}
                      <b className="text-[#C8102E]">{rows[k]} →</b>
                    </button>
                  </React.Fragment>
                ),
            )
          )}
          <button
            onClick={() => {
              modal.current?.close();
              go('feedback');
            }}
          >
            Assistenza e segnalazioni →
          </button>
          <details>
            <summary>Profilo e informativa privacy</summary>
            <Profile />
          </details>
        </div>
      </dialog>
    </div>
  );
}
export function Requests() {
  const { rows, loading, error } = useLoad<any>('requests', {}, {}),
    { busy, run, notice } = useAction();
  const { rows: users } = useLoad<any[]>('users', {}, []);
  const [filter, set] = useState('Da valutare'),
    [search, query] = useState('');
  const email = (id: string) => (!id ? 'Richiedente' : users.find((u) => u.id === id)?.email || id);
  const todo = ['Da valutare', 'Integrata', 'Invito da reinviare'];
  const data = (rows.requests || []).filter(
    (a: any) =>
      (filter === 'Tutte' || (filter === 'Da valutare' ? todo.includes(a.state) : a.state === filter)) &&
      JSON.stringify(a).toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <section className="fl24">
      <h2>Richieste di accesso</h2>
      <Status {...{ error, loading }} />
      <div className="grid2">
        <select aria-label="Stato richiesta" value={filter} onChange={(e) => set(e.target.value)}>
          {['Da valutare', 'Integrazione', 'Invitata', 'Attiva', 'Respinta', 'Invio in corso', 'Tutte'].map(
            (x) => (
              <option key={x}>{x}</option>
            ),
          )}
        </select>
        <input
          placeholder="Nome, e-mail, federazione, qualifica o data"
          value={search}
          onChange={(e) => query(e.target.value)}
        />
      </div>
      {notice}
      {!error && !loading && !data.length && <p>Nessuna richiesta con questi criteri.</p>}
      {data.map((a: any) => (
        <article key={a.id}>
          <h3>
            {a.details.name} · {a.state}
          </h3>
          <p>
            {a.email} · {date(a.created)} · E-mail verificata · Informativa {a.version}
          </p>
          <p>
            {[a.details.federation, a.details.job, a.details.other, a.details.entity]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p>{a.details.motivation}</p>
          {a.state === 'Integrata' && (
            <p className="note">
              {rows.history?.find((h: any) => h.request === a.id && h.action === 'Integrata')?.reason}
            </p>
          )}
          <details>
            <summary>Storico</summary>
            {rows.history
              ?.filter((h: any) => h.request === a.id)
              .map((h: any) => (
                <p key={h.id}>
                  {date(h.created)} · {email(h.actor)} · {h.action} {h.reason}
                </p>
              ))}
          </details>
          {!['Respinta', 'Attiva'].includes(a.state) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const op = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value;
                const reason = String(new FormData(e.currentTarget).get('reason') || '').trim();
                if (confirm('Confermi la decisione per ' + a.email + '?'))
                  run(() => access(op, { id: a.id, reason }));
              }}
            >
              {['Invitata', 'Invito da reinviare', 'Invio in corso'].includes(a.state) ? (
                <button value="resend" disabled={busy}>
                  Reinvia invito
                </button>
              ) : (
                <>
                  <textarea
                    name="reason"
                    maxLength={1500}
                    placeholder="Motivazione obbligatoria per integrazione o diniego"
                    required
                  />
                  <div className="row">
                    <button
                      className="primary"
                      value="approve"
                      formNoValidate
                      disabled={busy || a.state === 'Integrazione'}
                    >
                      Approva
                    </button>
                    <button value="ask" disabled={busy}>
                      Chiedi integrazione
                    </button>
                    <button value="reject" disabled={busy}>
                      Respingi
                    </button>
                  </div>
                </>
              )}
            </form>
          )}
        </article>
      ))}
      <details>
        <summary>Storico incarichi regionali</summary>
        {rows.audit?.map((e: any) => (
          <p key={e.id}>
            {date(e.created)} · {e.action} · {email(e.target)} · {e.reason} · {email(e.actor)}
          </p>
        ))}
      </details>
    </section>
  );
}
