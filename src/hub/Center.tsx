import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { supabase } from '../services/supabase';
import { useAppContext } from '../contexts/AppContext';
import { useGo, changed, useLoad, useAction, Status, access, date } from './core';
import { Profile } from './Access';
const approval = {
  aranDrafts: 'Nuovi pareri ARAN',
  aranReviews: 'Revisioni ARAN',
  documents: 'Schede da pubblicare',
  pdf: 'PDF da autorizzare',
  userManagement: 'Richieste di accesso',
  feedbackAdmin: 'Segnalazioni',
};
const personal = { messages: 'Messaggi', notifications: 'Notifiche' };
const groups = [
  { title: 'Da approvare / pubblicare', entries: approval },
  { title: 'Diagnostica / anomalie', entries: {
    missing: 'Originali da verificare', sync: 'Problemi di sincronizzazione',
  } },
  { title: 'Comunicazioni personali', entries: personal },
];
const destinations: Record<string, string> = {
  aranDrafts: 'adminPareri/draft',
  aranReviews: 'adminPareri/review',
};
const deliveryLabels = {
  receipt: 'Ricevuta',
  integration: 'Richiesta di integrazione',
  rejection: 'Diniego',
  invitation: 'Invito',
};
const deliveryStatuses = {
  pending: 'Invio in corso',
  accepted: 'Accettata dal server e-mail',
  failed: 'Invio da riprovare',
  unknown: 'Esito non registrato',
};
interface Delivery {
  request: string;
  kind: keyof typeof deliveryLabels;
  status: keyof typeof deliveryStatuses;
  retry: boolean;
}
export function Center() {
  const {
    state: { currentUser },
  } = useAppContext();
  const { rows, error, loading } = useLoad<Record<string, number>>('counts', {}, {}),
    go = useGo();
  const modal = useRef<HTMLDialogElement>(null);
  const total = Object.keys({ ...approval, ...personal }).reduce((sum, key) => sum + (rows[key] ?? 0), 0);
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
          <span aria-hidden="true" className="fl24-count absolute -top-2 -right-2 bg-[#C8102E] text-white text-xs rounded-full px-1.5 whitespace-nowrap">
            {error ? '!' : total > 99 ? '99+' : total}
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
            groups.map(({ title, entries }) => {
              const items = Object.entries(entries).filter(([key]) => key in rows);
              if (!items.length) return null;
              return (
                <section key={title} aria-label={title} className="fl24-notification-group">
                  <h3>{title}</h3>
                  {items.map(([key, label]) => (
                    <button
                      key={key}
                      className="flex justify-between gap-3"
                      onClick={() => {
                        modal.current?.close();
                        go(destinations[key] || key);
                      }}
                    >
                      {label}
                      <b className="fl24-count whitespace-nowrap text-[#C8102E]">{rows[key]} →</b>
                    </button>
                  ))}
                </section>
              );
            })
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
  const history = [...(rows.history || [])].sort((a, b) => b.id - a.id);
  const deliveries = new Map<string, Delivery[]>();
  for (const delivery of (rows.deliveries || []) as Delivery[]) {
    const requestDeliveries = deliveries.get(delivery.request) || [];
    requestDeliveries.push(delivery);
    deliveries.set(delivery.request, requestDeliveries);
  }
  const data = (rows.requests || []).filter((a: any) => {
    const failed = deliveries.get(a.id)?.some((delivery) => delivery.status === 'failed' && delivery.retry);
    const matches =
      filter === 'Tutte' ||
      (filter === 'Da valutare' && (todo.includes(a.state) || failed)) ||
      (filter === 'Invii da riprovare' && failed) ||
      a.state === filter;
    return matches && JSON.stringify(a).toLowerCase().includes(search.toLowerCase());
  });
  return (
    <section className="fl24">
      <h2>Richieste di accesso</h2>
      <Status {...{ error, loading }} />
      <div className="grid2">
        <select aria-label="Stato richiesta" value={filter} onChange={(e) => set(e.target.value)}>
          {[
            'Da valutare',
            'Invii da riprovare',
            'Integrazione',
            'Invitata',
            'Attiva',
            'Respinta',
            'Invio in corso',
            'Tutte',
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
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
              {history.find((h) => h.request === a.id && h.action === 'Integrata')?.reason}
            </p>
          )}
          {deliveries.get(a.id)?.map((delivery) => (
            <div className="row" key={delivery.kind}>
              <p>
                <strong>{deliveryLabels[delivery.kind]}</strong> · {deliveryStatuses[delivery.status]}
              </p>
              {delivery.retry && (
                <button
                  type="button"
                  aria-label={'Reinvia e-mail · ' + deliveryLabels[delivery.kind] + ' · ' + a.email}
                  disabled={busy}
                  onClick={() => {
                    if (confirm('Confermi il reinvio a ' + a.email + '?'))
                      run(() => access('retry_delivery', { id: a.id, kind: delivery.kind }));
                  }}
                >
                  {delivery.kind === 'invitation' ? 'Reinvia invito' : 'Reinvia e-mail'}
                </button>
              )}
            </div>
          ))}
          <details>
            <summary>Storico</summary>
            {history
              .filter((h) => h.request === a.id)
              .map((h) => (
                <p key={h.id}>
                  {date(h.created)} · {email(h.actor)} · {h.action} {h.reason}
                </p>
              ))}
          </details>
          {['Da valutare', 'Integrata', 'Integrazione'].includes(a.state) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const op = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value;
                const reason = String(new FormData(e.currentTarget).get('reason') || '').trim();
                if (confirm('Confermi la decisione per ' + a.email + '?'))
                  run(() => access(op, { id: a.id, reason }));
              }}
            >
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
                <button
                  value="ask"
                  disabled={
                    busy || deliveries.get(a.id)?.some((d) => d.kind === 'integration' && d.status === 'pending')
                  }
                >
                  Chiedi integrazione
                </button>
                <button value="reject" disabled={busy}>
                  Respingi
                </button>
              </div>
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
