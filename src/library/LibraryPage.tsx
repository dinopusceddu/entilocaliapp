import { useEffect, useRef, useState } from 'react';
import { NavigationScope } from '../domain/enums';
import { useAppContext } from '../contexts/AppContext';
import { canAccessAdminArea } from '../application/policies/authorizationPolicy';
import { changed } from '../hub/core';
import {
  areaName,
  areas,
  call,
  code,
  coverLimitBytes,
  coverLimitKb,
  date,
  extractPreview,
  getFile,
  invalidCoverMessage,
  originalIssue,
  uniquePdfs,
  ordered,
  pageNumber,
  score,
  topics,
  type Card,
  type Catalog,
  type Edit,
} from './library';

const button =
  'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:border-red-700 disabled:opacity-50';
const action = 'rounded-md bg-[#c8102e] text-white px-3 py-2 font-semibold text-sm disabled:opacity-50';
const panel = 'rounded-lg border border-slate-200 bg-white p-4 space-y-3';
const field = 'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm';
const key = 'library.open';
const modes = [
  'Documenti principali',
  'Archivio approfondimenti',
  'Ultimi aggiornamenti',
  'Gestione biblioteca e fonti',
  'Wiki · Anteprima',
];
const recent = (a: Card, b: Card) => b.acquired.localeCompare(a.acquired);
const reasonPresets = [
  'Documento pubblico / istituzionale',
  'Materiale sindacale FP CGIL',
  'Circolare / prassi liberamente diffondibile',
];
const pendingPdf = (item: Card) =>
  !item.main && !item.hidden && !originalIssue(item) && !item.available && item.decision?.version !== item.version;

function Reason({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {reasonPresets.map((preset) => (
          <button type="button" className={value === preset ? action : button} key={preset}
            aria-pressed={value === preset} onClick={() => onChange(preset)}>{preset}</button>
        ))}
      </div>
      <label className="block font-semibold">
        {label}
        <textarea required maxLength={500} className={field}
          value={value} onChange={(event) => onChange(event.target.value)} />
      </label>
    </div>
  );
}

function PdfApproval({ item, approve }: { item: Card; approve: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <form className="space-y-2" onSubmit={(event) => {
      event.preventDefault();
      if (reason.trim()) approve(reason);
    }}>
      <Reason value={reason} onChange={setReason} label={`Motivazione per ${item.title}`} />
      <button className={action} type="submit" disabled={!reason.trim()}>Autorizza PDF</button>
    </form>
  );
}
function useCatalog(manage: boolean, enabled: boolean) {
  const [result, set] = useState<Catalog>({ items: [] });
  const [loading, setLoading] = useState(false),
    [error, setError] = useState('');
  const [tick, refresh] = useState(0);
  const catalogMode = useRef(manage);
  useEffect(() => {
    let active = true;
    if (catalogMode.current !== manage || !enabled) set({ items: [] });
    catalogMode.current = manage;
    setError('');
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    call<Catalog>('list', { manage })
      .then((data) => {
        if (active) set(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [manage, enabled, tick]);
  return { result, loading, error, reload: () => refresh((n) => n + 1) };
}
export function LibraryLinks({ query }: { query?: string }) {
  const { state, dispatch } = useAppContext();
  const { result } = useCatalog(false, !!state?.currentUser && query !== '');
  const open = (mode: number, term = '', id = '') => {
    sessionStorage.setItem(key, JSON.stringify({ mode, term, id }));
    dispatch({ type: 'SET_ACTIVE_TAB', payload: 'biblioteca' });
  };
  const list = (items: Card[]) =>
    items.map((i) => (
      <button
        type="button"
        className="block text-left text-sm text-[#9e0b22] hover:underline"
        key={i.id}
        onClick={() => open(i.main ? 0 : 1, '', i.id)}
      >
        {i.title}
      </button>
    ));
  if (query !== undefined) {
    const found = result.items
      .filter((i) => score(i, query))
      .sort((a, b) => score(b, query) - score(a, query));
    return found.length ? (
      <section className={panel}>
        <button className="font-bold" onClick={() => open(2, query)}>
          Biblioteca · {found.length} risultati →
        </button>
        {list(found.slice(0, 4))}
      </section>
    ) : null;
  }
  const news = result.items
    .filter((i) => !i.main)
    .sort(recent)
    .slice(0, 5);
  const featured = result.items.filter((i) => i.main && i.featured).sort(ordered);
  return (
    <section className={panel}>
      <h2 className="font-bold text-lg">Biblioteca documentale</h2>
      <div className="flex flex-wrap gap-2">
        {modes.slice(0, canAccessAdminArea(state?.currentUser) ? 5 : 3).map((m, i) => (
          <button className={i === 0 ? action : button} key={m} onClick={() => open(i)}>
            {m}
          </button>
        ))}
      </div>
      {!!featured.length && (
        <>
          <h3 className="font-semibold">In evidenza</h3>
          {list(featured)}
        </>
      )}
      {!!news.length && (
        <>
          <h3 className="font-semibold">Ultime acquisizioni</h3>
          {list(news)}
        </>
      )}
    </section>
  );
}
function Editor({ item, save }: { item: Card; save: (edit: Edit, publish?: boolean) => void }) {
  const [edit, set] = useState<Edit>(item.edit || {});
  const description = edit.description ?? item.original?.description ?? item.description ?? '';
  const update = (patch: Edit) => set((e) => ({ ...e, ...patch }));
  const input = (k: 'title' | 'edition' | 'category', label: string) => (
    <label>
      {label}
      <input
        className={field}
        value={edit[k] || ''}
        placeholder={k === 'title' ? item.original?.title : ''}
        onChange={(e) => update({ [k]: e.target.value })}
      />
    </label>
  );
  return (
    <div className="bg-slate-50 p-4 space-y-3 border rounded-md">
      {input('title', 'Titolo visualizzato')}
      <label className="block">
        Descrizione {item.main ? 'obbligatoria' : 'editoriale'}
        <textarea
          rows={4}
          maxLength={1500}
          className={field}
          value={description}
          onChange={(e) => update({ description: e.target.value })}
        />
      </label>
      {!item.main && (
        <>
          <button className={button} onClick={() => update({ description: undefined })}>
            Ripristina sintesi canonica
          </button>
          <select
            aria-label="Macroarea della scheda"
            className={field}
            value={edit.area || item.area}
            onChange={(e) => update({ area: e.target.value })}
          >
            {areas.map((a, i) => (
              <option key={a} value={code(i)}>
                {a}
              </option>
            ))}
          </select>
        </>
      )}
      {item.main && (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            {input('category', 'Categoria')}
            {input('edition', 'Edizione')}
          </div>
          <label className="block">
            Copertina PNG o JPEG fino a {coverLimitKb} KB
            <input
              className={field}
              type="file"
              accept="image/png,image/jpeg"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (f.size > coverLimitBytes) {
                  e.target.value = '';
                  window.alert(invalidCoverMessage);
                  return;
                }
                const reader = new FileReader();
                reader.onload = () => update({ cover: String(reader.result) });
                reader.readAsDataURL(f);
              }}
            />
          </label>
          {edit.cover && (
            <>
              <img alt="Copertina" className="w-24" src={edit.cover} />
              <button className={button} onClick={() => update({ cover: '' })}>
                Rimuovi copertina
              </button>
            </>
          )}
          <label className="block">
            <input
              type="checkbox"
              checked={!!edit.featured}
              onChange={(e) => update({ featured: e.target.checked })}
            />{' '}
            In evidenza
          </label>
        </>
      )}
      <label className="block">
        <input
          type="checkbox"
          checked={!!edit.hidden}
          onChange={(e) => update({ hidden: e.target.checked })}
        />{' '}
        Sospendi pubblicazione
      </label>
      <div className={panel}>
        <small>Anteprima scheda</small>
        <h4 className="font-bold">{edit.title || item.original?.title}</h4>
        <p>{edit.description?.trim() || item.original?.description || 'Bozza in attesa di descrizione'}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {(item.main || item.visible || item.hidden || edit.hidden) && (
          <button className={button} onClick={() => save(edit)}>
            {item.main && !item.edit?.published ? 'Salva bozza' : 'Salva scheda'}
          </button>
        )}
        {(item.main || !item.visible) && (
          <button className={action}
            disabled={!!edit.hidden || !description.trim()}
            onClick={() => save({ ...edit, description }, true)}>
            Salva e pubblica
          </button>
        )}
      </div>
    </div>
  );
}
function start() {
  const raw = sessionStorage.getItem(key);
  try {
    return JSON.parse(raw || '{}') || {};
  } catch {
    return {};
  }
}
export function LibraryPage() {
  const { state, dispatch, setScopeAndTab } = useAppContext(),
    admin = canAccessAdminArea(state.currentUser);
  const [initial] = useState(start);
  const [areaExpanded, expand] = useState(true);
  const [mode, change] = useState<number>(
    Number.isInteger(initial.mode) && initial.mode >= 0 && initial.mode < (admin ? 5 : 3) ? initial.mode : 0,
  );
  const [term, search] = useState<string>(initial.term || ''),
    [focus, select] = useState<string>(initial.id || '');
  const manage = mode === 3 && admin;
  const { result, loading, error, reload } = useCatalog(manage, !!state.currentUser);
  const [filters, filter] = useState<Record<string, string>>({}),
    [sort, order] = useState(''),
    [limit, more] = useState(16);
  const [index, topic] = useState(0),
    [busy, wait] = useState(false),
    [notice, say] = useState('');
  const [batch, pick] = useState<string[]>([]),
    [reason, explain] = useState(''),
    [section, tab] = useState<number>(initial.section||0);
  const [queue,setQueue]=useState<string>(initial.queue||'');
  const [preview, show] = useState<{ url?: string; text?: string; name: string } | null>(null);
  const bulkDialog = useRef<HTMLDialogElement>(null);
  const [bulkReason, setBulkReason] = useState('');
  const drag = useRef('');
  useEffect(() => {
    sessionStorage.removeItem(key);
    const navigate = () => {
      if (!sessionStorage.getItem(key)) return;
      const next = start();
      sessionStorage.removeItem(key);
      reset();
      change(Number.isInteger(next.mode) && next.mode < (admin ? 5 : 3) ? next.mode : 0);
      tab(next.section ?? 0);
      setQueue(next.queue ?? '');
      search(next.term ?? '');
      select(next.id ?? '');
    };
    window.addEventListener('fl24-route', navigate);
    return () => window.removeEventListener('fl24-route', navigate);
  }, [admin]);
  useEffect(
    () => () => {
      if (preview?.url) URL.revokeObjectURL(preview.url.split('#')[0]);
    },
    [preview],
  );
  const reset = () => {
    expand(true);
    filter({});
    search('');
    select('');
    order('');
    more(16);
    pick([]);
    explain('');
    say('');
  };
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    wait(true);
    say('');
    try {
      await fn();
    } catch (err) {
      say((err as Error).message);
    } finally {
      wait(false);
    }
  };
  const post = (op: string, params: Record<string, unknown> = {}) =>
    run(async () => {
      const data = await call<Record<string, string>>(op, params);
      say(
        op === 'sync'
          ? [data.main, data.archive].join(' · ')
          : op === 'edit'
            ? params.publish === true ? 'Documento pubblicato.' : 'Scheda salvata.'
            : 'Operazione registrata.',
      );
      pick([]);
      explain('');
      reload();
      changed();
    });
  const open = (item: Card, view: boolean) =>
    run(async () => {
      const blob = await getFile(item.id, manage, view);
      if (view && blob.type !== 'application/pdf') {
        show({ name: item.title, text: await extractPreview(blob, item.format) });
        return;
      }
      const url = URL.createObjectURL(blob);
      if (view) show({ name: item.title, url: url + '#page=' + pageNumber(item.location) });
      else {
        const a = document.createElement('a');
        a.href = url;
        a.download = item.title.replace(/\.(pdf|docx|xlsx|pptx)$/i, '') + '.' + item.format.toLowerCase();
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    });
  const items = result.items.filter((i) => manage || !i.original),
    principals = items.filter((i) => i.main).sort(ordered),
    archive = items.filter((i) => !i.main);
  const library = mode === 0 || (manage && section === 1);
  const wiki = mode === 4 && admin;
  const approval = manage && section === 0;
  const diagnostics = manage && section === 4;
  const draft = (item: Card) => !item.hidden && !item.visible;
  const source = approval
    ? items.filter((item) => (queue !== 'pdf' && draft(item)) || (queue !== 'documents' && pendingPdf(item)))
    : library ? principals : mode === 2 ? items : archive;
  const results = source.filter(
    (i) =>
      (!focus || i.id === focus) &&
      score(i, term) &&
      (!wiki || new RegExp(topics[index][3], 'i').test(i.title + ' ' + i.tags)) &&
      Object.entries(filters).every(
        ([k, v]) =>
          !v ||
          (k === 'year'
            ? i.date.startsWith(v)
            : k === 'access'
              ? (v === 'Sì') === i.available
              : k === 'state'
                ? v === 'Nascondi'
                  ? !i.visible
                  : v === 'Descrizione'
                    ? !i.description
                    : v === 'File'
                      ? !i.file || !/^[a-f0-9]{64}$/.test(i.version)
                      : !i.available
                : i[k as keyof Card] === v),
      ),
  );
  if (sort === 'title') results.sort((a, b) => a.title.localeCompare(b.title, 'it'));
  else if (sort === 'score' || (!sort && term)) results.sort((a, b) => score(b, term) - score(a, term));
  else if (sort === 'date') results.sort((a, b) => b.date.localeCompare(a.date));
  else if (!library || sort === 'recent') results.sort(recent);
  const dropdown = (k: string, label: string, options: string[]) => (
    <select
      aria-label={label}
      className={field}
      value={filters[k] || ''}
      onChange={(e) => {
        pick([]);
        filter({ ...filters, [k]: e.target.value });
        more(16);
      }}
    >
      <option value="">{label}</option>
      {[...new Set(options.filter(Boolean))].sort().map((v) => (
        <option key={v} value={v}>
          {k === 'area'
            ? areaName(v)
            : k === 'state'
              ? (
                  {
                    Nascondi: 'Non pubblicati',
                    Descrizione: 'Senza descrizione',
                    File: 'Originale da verificare',
                    Permesso: 'Download disabilitato',
                  } as Record<string, string>
                )[v]
              : v}
        </option>
      ))}
    </select>
  );
  const move = (id: string, to: number) => {
    const ids = principals.map((i) => i.id);
    if (!ids.includes(id) || to < 0 || to >= ids.length) return;
    ids.splice(to, 0, ids.splice(ids.indexOf(id), 1)[0]);
    post('order', { id, ids });
  };
  const rights = manage && section === 3;
  const eligible = rights || approval ? uniquePdfs(results) : [];
  const selected = eligible.filter(i => batch.includes(i.file));
  const affected = rights ? archive.filter(i => batch.includes(i.file)) : [];
  const excluded = rights ? results.filter(i => originalIssue(i)).length : 0;
  const pending = approval && queue === 'documents' ? [] : uniquePdfs(results.filter(pendingPdf));
  const pdfCards = new Set(pending.map((item) => item.id));
  const displayed = approval
    ? results.filter((item) => pdfCards.has(item.id) || (queue !== 'pdf' && draft(item)))
    : results;
  const targets = approval ? pending : pending.slice(0, 500);
  const targetFiles = new Set(targets.map(i => i.file));
  const linked = rights || approval ? archive.filter(i => targetFiles.has(i.file)) : [];
  const permission = (allowed: boolean, source: boolean, pdfs: Card[], motivation: string) => ({
      allowed,
      source,
      reason: motivation.trim(),
      ids: pdfs.map(i => i.id),
      versions: Object.fromEntries(pdfs.map((i) => [i.id, i.version])),
    });
  const decision = (allowed: boolean, source = false, pdfs = selected, motivation = reason) =>
    post('permission', permission(allowed, source, pdfs, motivation));
  const authorizeFiltered = () => run(async () => {
    let completed = 0;
    try {
      for (let i = 0; i < targets.length; i += 500) {
        const group = targets.slice(i, i + 500);
        await call('permission', permission(true, false, group, bulkReason));
        completed += group.length;
      }
      say('Operazione registrata.');
    } catch (error) {
      throw new Error(`${completed} PDF autorizzati. ${(error as Error).message}`);
    } finally {
      pick([]);
      reload();
      changed();
    }
  });
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 text-sm text-slate-900">
      <button
        className="text-[#9e0b22]"
        onClick={() => dispatch({ type: 'SET_ACTIVE_TAB', payload: 'normativaHome' })}
      >
        ← Normativa e contratti
      </button>
      <h1 className="font-bold text-2xl">Biblioteca documentale</h1>
      <nav className="flex flex-wrap gap-2">
        {modes.slice(0, admin ? 5 : 3).map((m, i) => (
          <button
            key={m}
            disabled={busy}
            className={mode === i ? action : button}
            onClick={() => {
              reset();
              setQueue('');
              change(i);
              tab(0);
            }}
          >
            {m}
          </button>
        ))}
      </nav>
      {manage && (
        <div className="flex flex-wrap gap-2">
          {[
            'Coda da approvare',
            'Documenti principali',
            'Approfondimenti',
            'Autorizzazioni',
            'Diagnostica fonti',
          ].map((m, i) => (
            <button
              key={m}
              disabled={busy}
              className={section === i ? action : button}
              onClick={() => {
                reset();
                setQueue('');tab(i);
              }}
            >
              {m}
            </button>
          ))}
        </div>
      )}
      {approval && (
        <label className="block">
          Tipo di approvazione
          <select className={field} value={queue === 'documents' || queue === 'pdf' ? queue : ''}
            onChange={(e) => { setQueue(e.target.value); more(16); }}>
            <option value="">Tutta la coda</option>
            <option value="documents">Schede da pubblicare</option>
            <option value="pdf">PDF da autorizzare</option>
          </select>
        </label>
      )}
      {loading && <p role="status">Lettura del catalogo…</p>}
      {error && (
        <p role="alert">
          {error}{' '}
          <button className={button} onClick={reload}>
            Riprova
          </button>
        </p>
      )}
      {(busy || notice) && (
        <p role="status" className="sticky top-16 z-10 rounded border bg-white p-3">
          {busy ? 'Operazione in corso…' : notice}
        </p>
      )}
      {wiki && (
        <div className={panel}>
          <h2 className="font-bold">Wiki 2.4 · Prototipo riservato</h2>
          <div className="flex flex-wrap gap-2">
            {topics.map(([title], i) => (
              <button
                key={title}
                className={i === index ? action : button}
                onClick={() => {
                  reset();
                  topic(i);
                }}
              >
                {title}
              </button>
            ))}
          </div>
          <p className="text-[#9e0b22]">{areaName(topics[index][1])}</p>
          <h3 className="font-bold text-lg">{topics[index][0]}</h3>
          <p>{topics[index][2]}</p>
          <h3 className="font-semibold">Esempio operativo</h3>
          <p>
            {
              [
                'Vallechiara somma 330.000 € stabili e 90.000 € variabili. Con riduzioni per 7.000 € il Fondo costituito è di 413.000 €.',
                'Con un limite adeguato di 520.000 € e un totale soggetto di 517.250 €, il margine è di 2.750 €.',
                'Nella scheda Decreto PA confrontare il valore soglia e la capacità residua con la quota deliberata. Verificare anche la sostenibilità.',
                'Se si finanziano due differenziali dello stesso importo annuo, riportare nel riparto il costo complessivo dei due passaggi. Separare le progressioni pregresse.',
                'Nel Compensatore scegliere il profilo e distinguere le ore per fascia. Confrontare il totale dei compensi con la destinazione prevista nel riparto.',
              ][index]
            }
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className={button}
              onClick={() => {
                reset();
                filter({ area: topics[index][1] });
                change(1);
              }}
            >
              Archivio della materia
            </button>
            <button
              className={button}
              onClick={() => {
                sessionStorage.setItem(
                  'normativa_pending_search_query',
                  ['Fondo', 'limite', 'incremento', 'differenziali', 'turno'][index],
                );
                dispatch({ type: 'SET_ACTIVE_TAB', payload: 'ricercaNormativa' });
              }}
            >
              CCNL, guida e pareri ARAN
            </button>
            <button
              className={button}
              onClick={() =>
                void (index === 4
                  ? setScopeAndTab(NavigationScope.DASHBOARD, 'compensatoreDelegato')
                  : setScopeAndTab(NavigationScope.FONDO, 'fondiEnti'))
              }
            >
              {index === 4 ? 'Apri Compensatore' : 'Apri Fondi degli enti'}
            </button>
          </div>
          <p>
            Approfondimenti dimostrativi collegati per argomento. Verificare la data e le fonti di ciascuna
            scheda.
          </p>
        </div>
      )}
      {diagnostics && (
        <section className={panel}>
          <h2 className="font-bold">Sincronizzazione</h2>
          <p>
            {principals.length} documenti principali · {archive.length} articoli ·{' '}
            {new Set(archive.map((i) => i.file).filter(Boolean)).size} originali associati
          </p>
          <p>
            {items.filter((i) => !i.description).length} descrizioni mancanti ·{' '}
            {archive.filter((i) => !i.available).length} download disabilitati ·{' '}
            {archive.filter((i) => !i.file || !/^[a-f0-9]{64}$/.test(i.version)).length} originali da
            verificare
          </p>
          {!result.configured && <p>Connessione di lettura Google da configurare.</p>}
          {!result.folder && <p>Cartella indipendente dei documenti principali da collegare.</p>}
          {result.sections?.map((s) => (
            <div key={s.section}>
              {s.section === 'main' ? 'Documenti principali' : 'Archivio'} ·{' '}
              {new Date(s.refreshed).toLocaleString('it-IT')}
              {!!s.unmatched.length && (
                <details>
                  <summary>{s.unmatched.length} schede prive di acquisizione confermata</summary>
                  {s.unmatched.join(', ')}
                </details>
              )}
            </div>
          ))}
          <button disabled={busy} className={action} onClick={() => post('sync')}>
            Aggiorna ora
          </button>
          <details open={queue === 'missing'}>
            <summary>Originali da verificare</summary>
            <ul>
              {archive.filter((item) => !item.hidden && originalIssue(item)).map((item) => (
                <li key={item.id}>{item.title} · {originalIssue(item)}</li>
              ))}
            </ul>
          </details>
          <p>Descrizioni ricavate dalle sintesi canoniche. Nessun consumo AI aggiuntivo.</p>
          {result.events?.map((e) => (
            <details key={e.id}>
              <summary>
                {new Date(e.happened).toLocaleString('it-IT')} ·{' '}
                {e.action === 'sync'
                  ? 'Sincronizzazione'
                  : e.action === 'library_permissions'
                    ? 'Autorizzazione'
                    : 'Modifica editoriale'}
              </summary>
              <pre className="whitespace-pre-wrap break-words">{JSON.stringify(e.detail, null, 2)}</pre>
            </details>
          ))}
        </section>
      )}
      {!diagnostics && (
        <>
          {mode === 1 && !focus && (
            <details
              open={areaExpanded && !filters.area && !term}
              onToggle={(e) => {
                if (!filters.area && !term) expand(e.currentTarget.open);
              }}
              className={panel}
            >
              <summary className="font-bold cursor-pointer">Esplora le 17 macroaree</summary>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {areas.map((a, i) => {
                  const group = archive.filter((e) => e.area === code(i)).sort(recent);
                  return (
                    <button
                      key={a}
                      className={button + ' text-left'}
                      onClick={() => {
                        reset();
                        filter({ area: code(i) });
                      }}
                    >
                      {a}
                      <span className="block text-xs font-normal text-slate-600">
                        {group.length} schede {group[0] && ' · ' + date(group[0].acquired)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </details>
          )}
          {!focus && (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="search"
                className={field + ' sm:col-span-2'}
                aria-label="Cerca in biblioteca"
                placeholder="Titolo, autore, testata, argomento o articolo del CCNL"
                value={term}
                onChange={(e) => {
                  pick([]);
                  search(e.target.value);
                  more(16);
                }}
              />
              {library ? (
                dropdown(
                  'category',
                  'Tutte le categorie',
                  source.map((i) => i.category || ''),
                )
              ) : (
                <>
                  {dropdown(
                    'area',
                    'Tutte le macroaree',
                    areas.map((_, i) => code(i)),
                  )}
                  {dropdown(
                    'kind',
                    'Tipologia',
                    source.map((i) => i.kind),
                  )}
                  {dropdown(
                    'author',
                    'Autore o ente',
                    source.map((i) => i.author),
                  )}
                </>
              )}
              {dropdown(
                'year',
                'Anno',
                source.map((i) => i.date.slice(0, 4)),
              )}
              {dropdown('access', 'Download disponibile', ['Sì', 'No'])}
              {manage && !approval &&
                dropdown('state', 'Stato della scheda', ['Nascondi', 'Descrizione', 'File', 'Permesso'])}
              <select
                className={field}
                aria-label="Ordina"
                value={sort}
                onChange={(e) => order(e.target.value)}
              >
                <option value="">Ordine predefinito</option>
                <option value="recent">Ultime acquisizioni</option>
                <option value="date">Data del documento</option>
                <option value="title">Titolo</option>
                <option value="score">Rilevanza</option>
              </select>
            </div>
          )}
          <div className="flex items-center justify-between">
            <strong>{displayed.length} schede</strong>
            <button className={button} onClick={reset}>
              {focus ? 'Torna all’elenco' : 'Azzera filtri'}
            </button>
          </div>
          {(rights || (approval && queue !== 'documents')) && (
            <fieldset className={panel} disabled={busy}>
              <legend className="font-bold">Gestione dei PDF completi</legend>
              <button type="button" className={action} disabled={loading || !targets.length}
                onClick={() => {
                  setBulkReason('');
                  bulkDialog.current?.showModal();
                }}>
                {approval ? 'Autorizza tutti i filtrati' : 'Autorizzazione massiva'} ({targets.length} PDF)
              </button>
              <p>Include i PDF ancora da autorizzare in tutte le pagine dei risultati filtrati.
                {!approval && pending.length > 500 && ' Si procede in gruppi di 500 PDF. Ripeti dopo il salvataggio.'}
              </p>
              <dialog ref={bulkDialog} aria-labelledby="bulk-heading"
                className="w-[92vw] max-w-lg rounded-xl p-5 text-slate-900 backdrop:bg-slate-900/50">
                <form className="space-y-4" onSubmit={event => {
                  event.preventDefault();
                  if (!bulkReason.trim() || !targets.length || busy) return;
                  bulkDialog.current?.close();
                  void authorizeFiltered();
                }}>
                  <h2 id="bulk-heading" className="text-lg font-bold">Autorizzazione massiva</h2>
                  <p>Stai autorizzando il download di <strong>{targets.length} PDF completi</strong> per tutti gli utenti autenticati.
                    Sono coinvolte {linked.length} schede, anche fuori dai filtri. La selezione manuale viene ignorata.</p>
                  <p>Verifica i diritti di diffusione dell’intero contenuto dei fascicoli prima di confermare.</p>
                  {targets.some(i => i.decision?.allowed === false || i.rule?.allowed === false) &&
                    <p className="font-semibold text-red-800">Sono inclusi PDF con revoche o regole di esclusione. La nuova autorizzazione prevale.</p>}
                  <Reason value={bulkReason} onChange={setBulkReason} label="Motivazione della diffusione (obbligatoria)" />
                  <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" className={button} onClick={() => bulkDialog.current?.close()}>Annulla</button>
                    <button className={action} type="submit" disabled={!bulkReason.trim() || !targets.length}>
                      Conferma autorizzazione ({targets.length} PDF)
                    </button>
                  </div>
                </form>
              </dialog>
              {rights && <>
              <h3 className="border-t pt-3 font-semibold">Selezione manuale</h3>
              <p>
                Seleziona uno o più articoli. L’autorizzazione riguarda il fascicolo completo, anche le pagine
                di altre materie. Verifica prima i diritti di diffusione. La decisione sul file prevale sulle
                regole per autore o ente.
              </p>
              <div className="flex flex-wrap gap-2">
                <button className={button} disabled={!eligible.length} onClick={() => pick(eligible.slice(0,500).map(i => i.file))}>
                  {eligible.length > 500 ? 'Seleziona i primi 500 PDF' : 'Seleziona tutti i PDF filtrati (' + eligible.length + ')'}
                </button>
                <button className={button} disabled={!batch.length} onClick={() => pick([])}>Deseleziona tutti</button>
              </div>
              <p aria-live="polite">PDF selezionati <strong>{selected.length}</strong> · Schede coinvolte nell’intero archivio <strong>{affected.length}</strong></p>
              {excluded > 0 && <p>Schede escluse dalla selezione per dati da verificare nel registro delle acquisizioni · {excluded}</p>}
              <p>La selezione comprende anche le pagine successive e si azzera cambiando i filtri.</p>
              <label className="block font-semibold" htmlFor="library-reason">Motivazione obbligatoria per tutti i PDF selezionati</label>
              <input id="library-reason" required maxLength={500}
                className={field}
                placeholder="Motivo della decisione o titolo che consente la diffusione"
                aria-label="Motivazione"
                value={reason}
                onChange={(e) => explain(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                {!reason.trim() && <p className="w-full text-amber-900">Inserisci la motivazione per abilitare i pulsanti.</p>}
                {!selected.length && <p className="w-full">Seleziona almeno un PDF.</p>}
                {[true, false].map((flag) => (
                  <button
                    key={String(flag)}
                    disabled={!selected.length || !reason.trim()}
                    className={flag ? action : button}
                    onClick={() => {
                      if (window.confirm((flag ? 'Autorizzare il download di ' : 'Revocare il download di ') + selected.length + ' PDF completi? La decisione riguarda ' + affected.length + ' schede, anche fuori dai filtri, e prevale sulle precedenti autorizzazioni e revoche.')) decision(flag);
                    }}
                  >
                    {flag ? 'Autorizza' : 'Revoca'} PDF ({selected.length})
                  </button>
                ))}
                {[true, false].map((flag) => (
                  <button
                    key={'rule' + flag}
                    className={button}
                    disabled={selected.length !== 1 || !selected[0]?.publisher || !reason.trim()}
                    onClick={() => {
                      const s = selected[0]?.publisher;
                      if (
                        s &&
                        window.confirm(
                          (flag ? 'Autorizzare' : 'Disabilitare') + ' anche i futuri file di ' + s + '?',
                        )
                      )
                        decision(flag, true);
                    }}
                  >
                    {flag ? 'Abilita' : 'Disabilita'} regola per autore o ente
                  </button>
                ))}
              </div>
              </>}
            </fieldset>
          )}
          {!loading && !error && !displayed.length && (
            <p className={panel}>Nessun documento disponibile con questa selezione.</p>
          )}
          <div className="space-y-3">
            {displayed.slice(0, limit).map((i) => {
              const pos = principals.findIndex((p) => p.id === i.id);
              return (
                <article
                  key={i.id}
                  className={panel + ' break-words'}
                  draggable={manage && !approval && i.main}
                  onDragStart={() => {
                    drag.current = i.id;
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (manage && i.main) move(drag.current, pos);
                  }}
                >
                  <div className="flex gap-4">
                    {i.main &&
                      (i.cover ? (
                        <img className="object-contain w-20 self-start" alt="" src={i.cover} />
                      ) : (
                        <div className="w-16 shrink-0 rounded border-t-4 border-[#c8102e] bg-slate-50 text-center py-6 font-bold self-start">
                          {i.format}
                          <span className="block text-xs text-[#9e0b22]">FP CGIL</span>
                        </div>
                      ))}
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-semibold text-[#9e0b22]">
                        {[
                          i.featured ? 'In evidenza' : '',
                          i.main ? i.category : areaName(i.area),
                          i.kind.replace(/_/g, ' '),
                          i.edition,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <h2 className="text-lg font-bold">{i.title}</h2>
                      <p className="text-slate-600">
                        {[
                          i.author,
                          date(i.date),
                          i.location,
                          i.size ? Math.ceil(Number(i.size) / 1024) + ' KB' : '',
                          i.status?.replace(/_/g, ' '),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <p>{i.description || 'Descrizione da completare'}</p>
                      {!i.main && (
                        <details>
                          <summary className="cursor-pointer">Argomenti e riferimenti</summary>
                          <p>{i.tags}</p>
                          <p>{i.reference}</p>
                          <p>Acquisizione del {date(i.acquired)}</p>
                        </details>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {i.available ? (
                      <>
                        <button className={button} disabled={busy} onClick={() => open(i, true)}>
                          Anteprima
                        </button>
                        <button className={action} disabled={busy} onClick={() => open(i, false)}>
                          {i.main ? 'Scarica documento' : 'Scarica PDF completo'}
                        </button>
                      </>
                    ) : (
                      <span>{manage && originalIssue(i) ? 'Download sospeso' : manage && i.decision && i.decision.version === i.version && !i.decision.allowed ? 'Download revocato' : manage ? 'Download da autorizzare' : 'Download non abilitato per questo documento'}</span>
                    )}
                    {i.url && (
                      <a className="underline" target="_blank" rel="noopener noreferrer" href={i.url}>
                        Fonte esterna
                      </a>
                    )}
                    {manage && <strong>{i.visible ? 'Pubblicato' : i.hidden ? 'Sospeso' : 'Bozza'}</strong>}
                  {manage && i.main && !approval && (
                      <>
                        <button
                          className={button}
                          disabled={!pos || busy}
                          onClick={() => move(i.id, pos - 1)}
                        >
                          ↑ Sposta su
                        </button>
                        <button
                          className={button}
                          disabled={pos === principals.length - 1 || busy}
                          onClick={() => move(i.id, pos + 1)}
                        >
                          ↓ Sposta giù
                        </button>
                      </>
                    )}
                  </div>
                  {rights ? (
                    <div>
                      {i.file && /^[a-f0-9]{64}$/.test(i.version) ? (
                        <label>
                          <input
                            type="checkbox"
                            checked={batch.includes(i.file)} disabled={batch.length >= 500 && !batch.includes(i.file)}
                            onChange={(e) =>
                              pick(e.target.checked ? [...batch, i.file] : batch.filter((v) => v !== i.file))
                            }
                          />{' '}
                          Seleziona {i.id} · {archive.filter((a) => a.file === i.file).length} schede
                          associate
                        </label>
                      ) : (
                        <p>{originalIssue(i)}</p>
                      )}
                      {i.individualOnly && (
                        <p>Fascicolo con esiti diversi. Occorre una decisione sul PDF completo.</p>
                      )}
                      {i.decision && (
                        <p>
                          File ·{' '}
                          {i.decision.version !== i.version
                            ? 'Da riesaminare'
                            : i.decision.allowed
                              ? 'Autorizzato'
                              : 'Revocato'}{' '}
                          · {i.decision.reason}
                        </p>
                      )}
                      {i.rule && (
                        <p>
                          Regola per autore o ente · {i.rule.allowed ? 'Attiva' : 'Disabilitata'} ·{' '}
                          {i.rule.reason}
                        </p>
                      )}
                    </div>
                  ) : (
                    manage && !approval && (
                      <details>
                        <summary className="cursor-pointer font-semibold">Modifica scheda</summary>
                        <fieldset disabled={busy}>
                          <Editor item={i} save={(edit, publish) => post('edit', { edit, publish, id: i.id })} />
                        </fieldset>
                      </details>
                    )
                  )}
                  {approval && draft(i) && queue !== 'pdf' && (
                    <fieldset disabled={busy}>
                      <legend className="font-semibold">Scheda da pubblicare</legend>
                      <Editor item={i} save={(edit, publish) => post('edit', { edit, publish, id: i.id })} />
                    </fieldset>
                  )}
                  {approval && pdfCards.has(i.id) && (
                    <fieldset className="space-y-2" disabled={busy}>
                      <legend className="font-semibold">PDF da autorizzare</legend>
                      <button type="button" className={button} onClick={() => open(i, true)}>Anteprima PDF</button>
                      <p>L’autorizzazione riguarda il PDF completo e tutte le schede associate.</p>
                      <PdfApproval item={i} approve={(motivation) => decision(true, false, [i], motivation)} />
                    </fieldset>
                  )}
                </article>
              );
            })}
          </div>
          {limit < displayed.length && (
            <button className={button} onClick={() => more(limit + 16)}>
              Mostra altri risultati
            </button>
          )}
        </>
      )}
      {preview && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={() => show(null)}
          className="w-[95vw] max-w-5xl rounded-lg p-5 backdrop:bg-black/50"
        >
          <button className={button} onClick={() => show(null)}>
            Chiudi anteprima
          </button>
          <h2 className="font-bold my-2">{preview.name}</h2>
          {preview.url ? (
            <iframe title={preview.name} src={preview.url} className="w-full h-[70vh]" />
          ) : (
            <pre className="whitespace-pre-wrap max-h-[65vh] overflow-auto">
              Anteprima testuale parziale{'\n'}
              {preview.text}
            </pre>
          )}
        </dialog>
      )}
    </main>
  );
}
