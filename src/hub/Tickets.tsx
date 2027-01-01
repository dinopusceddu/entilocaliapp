import { useEffect, useRef, useState } from 'react';
import { APP_VERSION } from '../constants';
import { supabase } from '../services/supabase';
import { useAppContext } from '../contexts/AppContext';
import { hub, date, route, Options, useAction, useLoad, Status } from './core';
const categories = [
  'Errore di funzionamento',
  'Errore di calcolo',
  'Segnalazione normativa o contrattuale',
  'Richiesta di chiarimento sull’utilizzo',
  'Proposta di miglioramento',
  'Problema di accesso',
];
const states = [
  'Ricevuta',
  'Presa in carico',
  'In lavorazione',
  'In attesa di informazioni',
  'Risolta',
  'Chiusa',
  'Riaperta',
];
const priorities = ['Normale', 'Alta', 'Urgente', 'Bassa'];
const bucket = () => supabase.storage.from('fl24-images');
export function validateImages(files: { type: string; size: number }[]) {
  if (
    files.length > 5 ||
    files.some((f) => !['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 5242880) ||
    files.reduce((v, f) => v + f.size, 0) > 15728640
  )
    throw Error('Massimo 5 immagini PNG, JPEG o WebP da 5 MB ciascuna e 15 MB totali.');
}
async function sanitize(file: File) {
  const image = await createImageBitmap(file);
  try {
    const c = document.createElement('canvas');
    if (image.width * image.height > 24000000) throw Error('Immagine troppo grande.');
    c.width = image.width;
    c.height = image.height;
    c.getContext('2d')!.drawImage(image, 0, 0);
    return await new Promise<Blob>((ok, no) =>
      c.toBlob((blob) => (blob ? ok(blob) : no(Error('Immagine non valida'))), file.type, 0.9),
    );
  } finally {
    image.close();
  }
}
function NewIssue({ close }: { close: () => void }) {
  const { state } = useAppContext(),
    { run, busy, notice } = useAction();
  const [images, set] = useState<{ blob: Blob; url: string }[]>([]),
    ref = useRef(new Set<string>());
  useEffect(() => () => ref.current.forEach((url) => URL.revokeObjectURL(url)), []);
  const context = {
    version: APP_VERSION,
    module: sessionStorage.getItem('fl24.last') || 'Toolbox',
    year: state.currentYear,
    browser: navigator.userAgent.slice(0, 200),
    device: window.innerWidth < 768 ? 'Mobile' : 'Desktop',
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const p = Object.fromEntries(new FormData(e.currentTarget));
        run(async () => {
          const paths: string[] = [];
          try {
            for (const img of images) {
              const path =
                state.currentUser.id + '/' + crypto.randomUUID() + '.' + img.blob.type.split('/')[1];
              const { error } = await bucket().upload(path, img.blob, { contentType: img.blob.type });
              if (error) throw error;
              paths.push(path);
            }
            await hub('open', { ...p, context, images: paths });
            close();
          } catch (e) {
            if (paths.length) await bucket().remove(paths);
            throw e;
          }
        });
      }}
    >
      <h3>Nuova segnalazione</h3>
      <label>
        Categoria
        <select name="category">
          <Options values={categories} />
        </select>
      </label>
      <label>
        Oggetto
        <input name="title" required maxLength={140} />
      </label>
      <label>
        Descrizione
        <textarea
          name="body"
          placeholder="Indica i passaggi eseguiti, il risultato ottenuto e quello atteso."
          required
          maxLength={8000}
        />
      </label>
      <small>Dati tecnici inclusi · {Object.values(context).join(' · ')}</small>
      <p>
        Oscura nomi, importi riservati e credenziali prima di allegare le schermate. Fino a 5 immagini, 5 MB
        ciascuna e 15 MB totali.
      </p>
      <input
        disabled={busy}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        aria-label="Schermate"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = '';
          run(async () => {
            validateImages([...images.map((x) => x.blob), ...files]);
            const blobs: Blob[] = [];
            for (const f of files) blobs.push(await sanitize(f));
            validateImages([...images.map((x) => x.blob), ...blobs]);
            set([
              ...images,
              ...blobs.map((blob) => {
                const url = URL.createObjectURL(blob);
                ref.current.add(url);
                return { url, blob };
              }),
            ]);
            return '';
          });
        }}
      />
      <div className="row">
        {images.map((img) => (
          <button
            type="button"
            key={img.url}
            onClick={() => {
              URL.revokeObjectURL(img.url);
              set(images.filter((x) => x !== img));
            }}
          >
            <img width={128} alt="Anteprima" src={img.url} />
            Rimuovi
          </button>
        ))}
      </div>
      {notice}
      <div className="row">
        <button className="primary" disabled={busy}>
          Invia segnalazione
        </button>
        <button type="button" disabled={busy} onClick={close}>
          Annulla
        </button>
      </div>
    </form>
  );
}
function Detail({ t, manage, staff }: { t: any; manage: boolean; staff: any[] }) {
  const { busy, run, notice } = useAction();
  const [image, set] = useState('');
  const { state } = useAppContext();
  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image);
    },
    [image],
  );
  return (
    <>
      <p className="note">{t.description}</p>
      <small>{Object.values(t.context || {}).join(' · ')}</small>
      <div className="row">
        {t.images?.map((path: string, i: number) => (
          <button
            key={path}
            onClick={() =>
              run(async () => {
                const { data, error } = await bucket().download(path);
                if (error) throw error;
                set(URL.createObjectURL(data));
                return '';
              })
            }
          >
            Schermata {i + 1}
          </button>
        ))}
      </div>
      {image && (
        <button onClick={() => set('')}>
          <img alt="Schermata allegata" src={image} />
          Chiudi immagine
        </button>
      )}
      {t.events?.map((e: any) => (
        <p key={e.id} className={e.private ? 'bg-amber-50 p-3 whitespace-pre-wrap' : 'note'}>
          {date(e.created)} ·{' '}
          {e.private
            ? 'Nota interna'
            : e.actor === state.currentUser.id
              ? 'Tu'
              : e.actor === t.owner_id
                ? 'Segnalante'
                : 'Assistenza'}{' '}
          · {e.status}
          <br />
          {e.body}
        </p>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = e.currentTarget,
            p = Object.fromEntries(new FormData(f));
          const action = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value;
          run(async () => {
            await hub('ticket', {
              ...p,
              id: t.id,
              changed: t.changed,
              manage,
              status: manage ? p.status : action,
            });
            f.reset();
          });
        }}
      >
        {manage && (
          <div className="grid2">
            <label>
              Stato
              <select name="status" defaultValue={t.status}>
                <Options values={states} />
              </select>
            </label>
            <label>
              Priorità
              <select name="priority" defaultValue={t.priority}>
                <Options values={priorities} />
              </select>
            </label>
            <label>
              Incaricato
              <select name="assignee" defaultValue={t.assignee || ''}>
                <option value="">Da assegnare</option>
                {staff
                  .filter((u) => u.role === 'ADMIN')
                  .map((u) => (
                    <option value={u.id} key={u.id}>
                      {u.email}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Versione prevista
              <input name="release" defaultValue={t.release || ''} />
            </label>
          </div>
        )}
        <label>
          {manage ? 'Risposta visibile al segnalante' : 'Messaggio all’assistenza'}
          <textarea name="body" maxLength={8000} />
        </label>
        {manage && (
          <label>
            Nota riservata agli incaricati regionali
            <textarea name="note" maxLength={8000} />
          </label>
        )}
        {notice}
        <div className="row">
          {!manage && t.status === 'Risolta' && (
            <button value="Chiusa" disabled={busy}>
              Conferma soluzione
            </button>
          )}
          <button className="primary" disabled={busy} value="Riaperta">
            {manage
              ? 'Salva intervento'
              : ['Risolta', 'Chiusa'].includes(t.status)
                ? 'Riapri segnalazione'
                : 'Invia integrazione'}
          </button>
        </div>
      </form>
    </>
  );
}
export function Tickets({ manage = false }: { manage?: boolean }) {
  const { rows, error, loading } = useLoad<any[]>('tickets', { manage }, []);
  const staff = useLoad<any[]>(manage ? 'users' : 'account', {}, []);
  const [creating, show] = useState(false),
    [search, query] = useState(''),
    [filters, set] = useState<Record<string, string>>({}),
    [focus, pick] = useState(route().id);
  const [pending, toggle] = useState(manage && route().key === 'feedbackAdmin');
  useEffect(() => {
    const move = () => {
      pick(route().id);
      toggle(manage);
      set({});
      query('');
    };
    window.addEventListener('fl24-route', move);
    return () => window.removeEventListener('fl24-route', move);
  }, []);
  const values = (t: any) => ({
    Stato: t.status,
    Priorità: t.priority,
    Categoria: t.category,
    Modulo: t.context?.module,
    Versione: t.context?.version,
    Incaricato: (manage && staff.rows.find((u) => u.id === t.assignee)?.email) || 'Da assegnare',
  });
  const filtered = rows.filter(
    (t) =>
      (!pending || t.needs_reply) &&
      Object.entries(filters).every(([k, v]) => !v || (values(t) as any)[k] === v) &&
      JSON.stringify(t).toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <main className="fl24 mx-auto max-w-5xl">
      <h2>{manage ? 'Gestione segnalazioni' : 'Assistenza e segnalazioni'}</h2>
      {!manage && !creating && (
        <button className="primary" onClick={() => show(true)}>
          Nuova segnalazione
        </button>
      )}
      {creating && <NewIssue close={() => show(false)} />}
      <Status {...{ error, loading }} />
      {manage && (
        <>
          <div className="row">
            {states.map((s) => (
              <button
                key={s}
                onClick={() => {
                  toggle(false);
                  set({ Stato: s });
                }}
              >
                {s} · {rows.filter((t) => t.status === s).length}
              </button>
            ))}
          </div>
          <label>
            <input type="checkbox" checked={pending} onChange={(e) => toggle(e.target.checked)} />
            Solo da esaminare
          </label>
          <div className="grid2">
            {Object.keys(values({})).map((k) => (
              <label key={k}>
                {k}
                <select value={filters[k] || ''} onChange={(e) => set({ ...filters, [k]: e.target.value })}>
                  <option value="">Tutti</option>
                  <Options
                    values={[...new Set<string>(rows.map((t) => (values(t) as any)[k]).filter(Boolean))]}
                  />
                </select>
              </label>
            ))}
          </div>
        </>
      )}
      <input placeholder="Cerca segnalazione" value={search} onChange={(e) => query(e.target.value)} />
      {!error && !loading && !filtered.length && <p>Nessuna segnalazione con questi filtri.</p>}
      {filtered.map((t) => (
        <article key={t.id}>
          <small>
            {date(t.created)} · {t.category} · {manage ? t.email : ''}
          </small>
          <button onClick={() => pick(focus === t.id ? '' : t.id)}>
            N. {new Date(t.created).toLocaleDateString('it-IT', { year: 'numeric', timeZone: 'Europe/Rome' })}
            -{String(t.num).padStart(4, '0')} · {t.title} · {t.status}
          </button>
          {focus === t.id && <Detail key={t.changed} {...{ t, manage, staff: manage ? staff.rows : [] }} />}
        </article>
      ))}
    </main>
  );
}
