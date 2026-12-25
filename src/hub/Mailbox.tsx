import { useEffect, useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { date, hub, Options, route, Status, useAction, useGo, useLoad } from './core';
import { federations, jobs } from '../../supabase/functions/fl-access/fields';
export function recipients(users: any[], group: string, filter: string, ids: string[]) {
  return users
    .filter(
      (u) =>
        group === 'Tutti' ||
        (group === 'Selezione'
          ? ids.includes(u.id)
          : !!filter && u[group === 'Federazione' ? 'federation' : 'job'] === filter),
    )
    .map((u) => u.id);
}
function Compose({ kind, users, close }: { kind: string; users: any[]; close: () => void }) {
  const [group, change] = useState('Selezione'),
    [filter, set] = useState(''),
    [ids, choose] = useState<string[]>([]),
    [query, search] = useState('');
  const [preview, show] = useState<any>(null),
    { busy, run, notice } = useAction();
  const to = recipients(users, group, filter, ids);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const p = Object.fromEntries(new FormData(e.currentTarget));
        if (!to.length) return;
        if (preview) {
          run(async () => {
            await hub('send', preview);
            close();
          });
          return;
        }
        show({
          ...p,
          kind,
          ids: to,
          important: !!p.important,
          expires: p.expires ? new Date(String(p.expires)).toISOString() : '',
        });
      }}
    >
      <h3>{kind === 'messages' ? 'Nuovo messaggio' : 'Nuova notifica'}</h3>
      <div hidden={!!preview}>
        <label>
          Destinatari
          <select
            value={group}
            onChange={(e) => {
              change(e.target.value);
              set('');
              choose([]);
            }}
          >
            <Options values={['Selezione', 'Federazione', 'Qualifica', 'Tutti']} />
          </select>
        </label>
        {group === 'Selezione' ? (
          <>
            <input
              aria-label="Cerca destinatari"
              placeholder="Cerca indirizzo"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <div className="max-h-44 overflow-auto">
              {users
                .filter((u) => u.email?.toLowerCase().includes(query.toLowerCase()))
                .map((u) => (
                  <label key={u.id}>
                    <input
                      type="checkbox"
                      checked={ids.includes(u.id)}
                      onChange={(e) =>
                        choose(e.target.checked ? [...ids, u.id] : ids.filter((i) => i !== u.id))
                      }
                    />
                    {u.email}
                  </label>
                ))}
            </div>
          </>
        ) : (
          group !== 'Tutti' && (
            <select aria-label="Gruppo" value={filter} onChange={(e) => set(e.target.value)}>
              <option value="">Seleziona</option>
              <Options values={group === 'Federazione' ? federations : jobs} />
            </select>
          )
        )}
        <label>
          Oggetto
          <input name="title" maxLength={140} required />
        </label>
        <label>
          Testo
          <textarea name="body" maxLength={8000} required />
        </label>
        {kind === 'messages' ? (
          <>
            <label>
              <input type="checkbox" name="important" />
              In evidenza
            </label>
            <label>
              Scadenza facoltativa
              <input type="datetime-local" name="expires" />
            </label>
          </>
        ) : (
          <label>
            Link facoltativo HTTPS
            <input name="link" pattern="https://.*" type="url" />
          </label>
        )}
      </div>
      {preview && (
        <article>
          <h3>{preview.title}</h3>
          <p className="note">{preview.body}</p>
          <p>
            {preview.link} {preview.important ? 'In evidenza' : ''} {preview.expires && date(preview.expires)}
          </p>
          <details>
            <summary>Destinatari ({preview.ids.length})</summary>
            {users
              .filter((u) => preview.ids.includes(u.id))
              .map((u) => (
                <p key={u.id}>{u.email}</p>
              ))}
          </details>
          <button type="button" onClick={() => show(null)}>
            Modifica
          </button>
        </article>
      )}
      <div className="row">
        <button className="primary" disabled={busy || !to.length}>
          {preview ? 'Conferma invio a ' + preview.ids.length : 'Anteprima · ' + to.length + ' destinatari'}
        </button>
        <button type="button" disabled={busy} onClick={close}>
          Annulla
        </button>
      </div>
      {notice}
    </form>
  );
}
export function Mailbox({ kind }: { kind: 'messages' | 'notifications' }) {
  const {
      state: { currentUser: user },
    } = useAppContext(),
    admin = user.role === 'ADMIN',
    messages = kind === 'messages',
    go = useGo();
  const [mode, set] = useState(route().key === 'sent' && admin ? 'Inviati' : 'Ricevuti'),
    [compose, open] = useState(false),
    [query, search] = useState(''),
    [day, when] = useState(''),
    [focus, select] = useState(route().id);
  const sent = mode === 'Inviati';
  const { rows, error, loading } = useLoad<any[]>('mail', { kind, sent }, []);
  const people = useLoad<any[]>(admin ? 'users' : 'account', { kind: 'notifications' }, []);
  const users = admin ? people.rows : [];
  const { run, busy, notice } = useAction();
  useEffect(() => {
    const move = () => {
      set(route().key === 'sent' && admin ? 'Inviati' : 'Ricevuti');
      select(route().id);
      search('');
      when('');
    };
    window.addEventListener('fl24-route', move);
    return () => window.removeEventListener('fl24-route', move);
  }, [admin]);
  const filtered = rows.filter((m) => {
    const expired = m.expires && Date.parse(m.expires) < Date.now();
    return (
      (!focus || m.id === focus) &&
      (!day || date(m.created_at).slice(0, 10) === day.split('-').reverse().join('/')) &&
      (m.title + ' ' + (m.content || m.message)).toLowerCase().includes(query.toLowerCase()) &&
      (sent ||
        (mode === 'Archivio'
          ? m.archived || expired
          : !m.archived && !expired && (mode === 'Ricevuti' || (mode === 'Non letti' ? !m.seen : m.seen))))
    );
  });
  const mark = (id: string, mode: string) => hub('mark', { kind, id, mode });
  const email = (id: string) => users.find((u) => u.id === id)?.email || 'Utente';
  return (
    <main className="fl24 mx-auto max-w-5xl">
      <h2>{messages ? 'Messaggi' : 'Notifiche'}</h2>
      <div className="row">
        {['Ricevuti', 'Non letti', 'Letti', 'Archivio', ...(admin ? ['Inviati'] : [])].map((m) => (
          <button
            className={mode === m ? 'primary' : ''}
            key={m}
            onClick={() => {
              set(m);
              select('');
            }}
          >
            {m}
          </button>
        ))}
        {admin && (
          <button onClick={() => open(true)}>{messages ? 'Nuovo messaggio' : 'Invia nuova notifica'}</button>
        )}
      </div>
      {compose && (
        <Compose
          {...{ kind, users }}
          close={() => {
            open(false);
            set('Inviati');
            select('');
            search('');
            when('');
          }}
        />
      )}
      <div className="grid2">
        <input
          placeholder="Cerca per oggetto o contenuto"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <input aria-label="Data" type="date" value={day} onChange={(e) => when(e.target.value)} />
      </div>
      {focus && <button onClick={() => select('')}>Mostra tutti</button>}
      {!sent && filtered.some((m) => !m.seen) && (
        <button
          disabled={busy}
          onClick={() =>
            run(() => hub('readAll', { kind, ids: filtered.filter((m) => !m.seen).map((m) => m.id) }))
          }
        >
          Segna come letti i risultati
        </button>
      )}
      <Status {...{ error: error || people.error, loading }} />
      {notice}
      {!loading && !error && !filtered.length && <p>Nessuna comunicazione con questi filtri.</p>}
      {filtered.map((m) => (
        <article key={m.id}>
          <small>
            {date(m.created_at)} {m.expires && ' · Scadenza ' + date(m.expires)}{' '}
            {sent && (m.user_id ? email(m.user_id) : 'Tutti')} {sent && messages && ' · Letture ' + m.reads}
          </small>
          <h3>
            {!sent && !m.seen && '● '}
            {m.important && 'In evidenza · '}
            {m.title}
          </h3>
          <p className="whitespace-pre-wrap">{m.content || m.message}</p>
          {/^https:\/\//.test(m.link) && (
            <a target="_blank" rel="noopener noreferrer" href={m.link}>
              Apri collegamento
            </a>
          )}
          {m.target && (
            <button
              onClick={() =>
                run(async () => {
                  if (!sent) await mark(m.id, 'read');
                  go(m.target);
                })
              }
            >
              Apri dettaglio →
            </button>
          )}
          {!sent && (
            <div className="row">
              <button disabled={busy} onClick={() => run(() => mark(m.id, m.seen ? 'unread' : 'read'))}>
                {m.seen ? 'Da leggere' : 'Segna come letto'}
              </button>
              <button
                disabled={busy}
                onClick={() => run(() => mark(m.id, m.archived ? 'restore' : 'archive'))}
              >
                {m.archived ? 'Ripristina' : 'Archivia'}
              </button>
            </div>
          )}
          {messages &&
            [...new Set<string>(sent ? (m.replies || []).map((r: any) => r.thread_owner) : [user.id])].map(
              (owner) => (
                <details key={owner}>
                  <summary>
                    {sent
                      ? 'Conversazione con ' + email(owner)
                      : 'Rispondi in privato · ' +
                        (m.replies || []).filter((r: any) => r.thread_owner === owner).length +
                        ' risposte'}
                  </summary>
                  {(m.replies || [])
                    .filter((r: any) => r.thread_owner === owner)
                    .map((r: any) => (
                      <p key={r.id} className="note">
                        {date(r.created)} ·{' '}
                        {r.author === user.id ? 'Tu' : r.author === owner ? 'Utente' : 'Assistenza'}
                        <br />
                        {r.body}
                      </p>
                    ))}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      run(async () => {
                        await hub('reply', { id: m.id, body: new FormData(form).get('body'), owner });
                        form.reset();
                      });
                    }}
                  >
                    <textarea required name="body" maxLength={8000} aria-label="Risposta" />
                    <button disabled={busy}>Invia risposta</button>
                  </form>
                </details>
              ),
            )}
        </article>
      ))}
    </main>
  );
}
