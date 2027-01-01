import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../services/supabase';
import { useAppContext } from '../contexts/AppContext';
import { canAccessAdminArea } from '../application/policies/authorizationPolicy';
import {
  aliasConflicts,
  parsePareriTxt,
  preview,
  suggestCorrelations,
  type Candidate,
  type Version,
} from '../utils/pareriIngestion';
import { articles, guides, safeSource, useOpinions, norm } from './normativa/aranArchive';
import { descriviVoce } from './normativa/vociRaccolta';
import { AranRevisionDiff } from './normativa/AranRevisionDiff';
import { changed, route } from '../hub/core';
import type { NormativaParereAran } from '../types';

const button =
  'border border-slate-300 bg-white text-slate-700 rounded-[6px] px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-40 transition-colors cursor-pointer';
const primary = 'rounded-[6px] px-4 py-2 text-sm font-semibold bg-[#C8102E] hover:bg-[#9E0B22] text-white disabled:opacity-40 transition-colors';
const card =
  'rounded-[8px] p-5 bg-white border border-slate-200 space-y-3';
const field = 'w-full px-3 py-2 text-sm rounded-[6px] border border-slate-300 bg-white text-slate-900 focus:border-[#C8102E] focus:outline-none focus:ring-2 focus:ring-[#C8102E]/15';
const message = (e: unknown) =>
  e && typeof e === 'object' && 'message' in e ? String(e.message) : String(e);
type Job = {
  updated_at: string;
  mode: string;
  page: number;
  state: string;
  stats: Record<string, number>;
  message: string;
};
type Run = (fn: () => Promise<string>) => Promise<void>;
const modeLabels: Record<string, string> = {
  manual: 'Manuale',
  daily: 'Giornaliero',
  history: 'Archivio storico',
  backfill: 'Recupero iniziale',
};
const statusLabels: Record<string, string> = {
  running: 'In corso',
  pending: 'In coda',
  done: 'Completato',
  error: 'Interrotto',
  draft: 'Bozza',
  review: 'In revisione',
  discarded: 'Scartato',
  published: 'Pubblicato',
};
const split = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

const normalizeCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, '');

function publishable(candidates: Version[], rows: Version[], archive: NormativaParereAran[]): Version[] {
  const preFiltered = candidates.filter((r) => {
    if (r.is_current) return false;
    const quesito = r.quesito?.trim();
    const risposta = r.risposta?.trim();
    if (!quesito || !risposta || quesito === risposta) return false;
    if (rows.some((o) => o.aran_id === r.aran_id && o.version_no > r.version_no && o.stato !== 'discarded'))
      return false;
    const currentId = rows.find((o) => o.aran_id === r.aran_id && o.is_current)?.record_id ?? null;
    if ((r.supersedes_record_id ?? null) !== currentId) return false;
    return aliasConflicts(r.aran_id, [r.aran_id, ...(r.codici_secondari || [])], archive).length === 0;
  });

  const codeCounts = new Map<string, number>();
  for (const r of preFiltered) {
    const rowCodes = new Set([r.aran_id, ...(r.codici_secondari || [])].map(normalizeCode).filter(Boolean));
    for (const c of rowCodes) codeCounts.set(c, (codeCounts.get(c) || 0) + 1);
  }

  return preFiltered.filter((r) => {
    const rowCodes = new Set([r.aran_id, ...(r.codici_secondari || [])].map(normalizeCode).filter(Boolean));
    return [...rowCodes].every((c) => (codeCounts.get(c) || 0) === 1);
  });
}

function buildBulkPublishItem(row: Version) {
  const proposal = suggestCorrelations(row.quesito + ' ' + row.risposta, row.argomenti || []);
  const rawIds = row.reviewed_links
    ? [...(row.articoli_collegati || []), ...(row.schede_collegate || [])]
    : [...proposal.cited.keys(), ...proposal.guide];
  const ids = [...new Set(rawIds)];
  const articoliCollegati = ids.filter((id) => articles.has(id));
  const schedeCollegate = ids.filter((id) => guides.has(id));
  const links = Object.fromEntries(
    [...articoliCollegati, ...schedeCollegate].map((id) => [
      id,
      proposal.cited.has(id) ? 'Citazione' : row.reviewed_links?.[id] || 'Tema',
    ]),
  );
  return {
    quesito: row.quesito,
    risposta: row.risposta,
    codiciSecondari: row.codici_secondari || [],
    note: row.note_admin || '',
    articoliCollegati,
    schedeCollegate,
    links,
  };
}

export function AdminPareriPage() {
  const { state } = useAppContext();
  return canAccessAdminArea(state.currentUser) ? (
    <Dashboard />
  ) : (
    <p>Accesso riservato agli amministratori.</p>
  );
}

function Dashboard() {
  const archive = useOpinions();
  const [rows, setRows] = useState<Version[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const initialFilter = () => {
    const { key, id } = route();
    return key === 'adminPareri' && ['draft', 'review'].includes(id) ? id as string : 'pending';
  };
  const [filter, setFilter] = useState(initialFilter);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [checked, setChecked] = useState<string[]>([]);
  const [batch, setBatch] = useState<Candidate[]>([]);
  const [manual, setManual] = useState(false);
  const [confirmBulk, setConfirmBulk] = useState(false);
  const refresh = useCallback(async () => {
    const history = await supabase.from('aran_jobs').select('*').order('id', { ascending: false }).limit(8);
    if (history.error) throw history.error;
    setJobs(history.data);
    const all: Version[] = [];
    for (let i = 0; ; i += 200) {
      const { data, error } = await supabase
        .from('pareri_aran_staging')
        .select('*')
        .order('created_at', { ascending: false })
        .order('record_id')
        .range(i, i + 199);
      if (error) throw error;
      all.push(...data);
      if (data.length < 200) break;
    }
    setRows(all);
    window.dispatchEvent(new Event('aran-inbox'));
  }, []);
  useEffect(() => {
    const poll = () => void refresh().catch((e) => setError(message(e)));
    poll();
    const timer = setInterval(poll, 60000);
    return () => clearInterval(timer);
  }, [refresh]);
  useEffect(() => {
    const navigate = () => {
      setFilter(initialFilter());
      setQuery('');
      setSelected('');
      setChecked([]);
    };
    window.addEventListener('fl24-route', navigate);
    return () => window.removeEventListener('fl24-route', navigate);
  }, []);
  const run: Run = async (fn) => {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      setInfo(await fn());
      await refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  const pending = rows.filter((r) => ['review', 'draft'].includes(r.stato));
  const cleanDrafts = useMemo(() => publishable(
    rows.filter((r) => r.stato === 'draft' && !r.qa_flags?.length), rows, archive,
  ), [rows, archive]);
  const excludedPendingCount = Math.max(0, pending.length - cleanDrafts.length);
  const visible = (
    filter === 'pending' ? pending : filter === 'qa' ? pending.filter((r) => r.qa_flags?.length)
      : rows.filter((r) => filter === 'all' || r.stato === filter)
  ).filter((r) =>
    norm(r.aran_id + ' ' + r.quesito + ' ' + r.codici_secondari?.join(' ')).includes(norm(query)),
  );
  const chosen = visible.find((r) => r.record_id === selected);
  const visiblePending = visible.filter((r) => pending.includes(r));
  const selectedRows = visiblePending.filter((r) => checked.includes(r.record_id));
  const ready = publishable(selectedRows, rows, archive);
  const advance = (closed: Set<string>) => {
    setChecked((ids) => ids.filter((id) => !closed.has(id)));
    if (!closed.has(selected)) return;
    const index = visiblePending.findIndex((r) => r.record_id === selected);
    const next = [...visiblePending.slice(index + 1), ...visiblePending.slice(0, index)]
      .find((r) => !closed.has(r.record_id));
    setSelected(next?.record_id ?? '');
  };
  const planned = useMemo(
    () =>
      batch.map((p) => ({
        p,
        status: preview(
          p,
          rows,
          archive.find((a) => a.id === p.id),
        ),
      })),
    [batch, rows, archive],
  );
  async function importBatch() {
    const totals: Record<string, number> = { new: 0, changed: 0, unchanged: 0 };
    for (const { p } of planned) {
      const { data, error } = await supabase.rpc('aran_stage', { item: p });
      if (error)
        throw Error(
          'Importazione interrotta al parere ' + p.id + '. I precedenti sono salvati. ' + error.message,
        );
      totals[data]++;
    }
    setBatch([]);
    setFilter('pending');
    return totals.new + ' nuovi · ' + totals.changed + ' modificati · ' + totals.unchanged + ' invariati';
  }
  async function decideMany(targets: Version[], decision: 'publish' | 'discard', clean = false) {
    const completed = new Set<string>();
    const failed: string[] = [];
    for (const row of targets) {
      const { error: rpcError } = await supabase.rpc('aran_decide', {
        rid: row.record_id,
        expected: row.updated_at,
        decision,
        item: decision === 'publish' ? buildBulkPublishItem(row) : {
          quesito: row.quesito, risposta: row.risposta, note: row.note_admin,
          codiciSecondari: row.codici_secondari || [], links: row.reviewed_links,
          articoliCollegati: row.articoli_collegati || [], schedeCollegate: row.schede_collegate || [],
        },
      });
      if (rpcError) {
        failed.push(`#${row.aran_id}: ${rpcError.message}`);
      } else {
        completed.add(row.record_id);
      }
    }
    if (completed.size) {
      advance(completed);
      window.dispatchEvent(new Event('aran-published'));
      changed();
    }
    const count = completed.size;
    const summary = clean
      ? count === 1 ? 'Pubblicata 1 bozza pulita.' : `Pubblicate ${count} bozze pulite.`
      : `${decision === 'publish' ? 'Pubblicati' : 'Scartati'} ${count} pareri.`;
    if (failed.length) setError(summary + ` Operazioni non riuscite (${failed.length}) · ` + failed.slice(0, 3).join(' · '));
    return summary;
  }
  return (
    <div className="max-w-7xl mx-auto p-3 space-y-4 text-slate-900">
      <header className={card}>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Aggiornamento ARAN</h1>
        <p className="text-sm text-slate-600 fp-tabular">
          Comparto Funzioni Locali · {archive.length} pubblicati · {pending.length} da esaminare
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={busy}
            className={primary}
            onClick={() =>
              run(async () => {
                const { data, error } = await supabase.functions.invoke('aran-sync', { body: {} });
                if (error) throw error;
                return (
                  data.message ||
                  (data.continua ? 'Prima pagina elaborata. Controllo in corso.' : 'Controllo completato.')
                );
              })
            }
          >
            Controlla ora
          </button>
          <label className={button}>
            Importa TXT
            <input
              hidden
              type="file"
              accept=".txt"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setBatch([]);
                setError('');
                try {
                  const imported = parsePareriTxt(await file.text());
                  if (!imported.length) throw Error('File vuoto');
                  setBatch(imported);
                } catch (err) {
                  setError(message(err));
                }
              }}
            />
          </label>
          <button className={button} onClick={() => setManual(!manual)}>
            Inserimento manuale
          </button>
          <button
            className={button}
            disabled={busy || cleanDrafts.length === 0}
            onClick={() => setConfirmBulk(true)}
          >
            Pubblica bozze pulite ({cleanDrafts.length})
          </button>
          <button className={button} disabled={busy} onClick={() => run(async () => 'Elenco aggiornato')}>
            Ricarica
          </button>
        </div>
        <p className="text-xs">Controllo giornaliero previsto alle 06:00 italiane · Ultime esecuzioni</p>
        {jobs.length === 0 && <p>Nessun controllo registrato.</p>}
        {jobs.map((j) => (
          <p className="text-xs break-all" key={j.updated_at}>
            {new Date(j.updated_at).toLocaleString('it-IT')} · {modeLabels[j.mode]} · {statusLabels[j.state]}{' '}
            · pagina {j.page} · {j.stats.new || 0} nuovi · {j.stats.changed || 0} modificati ·{' '}
            {j.stats.unchanged || 0} invariati · {j.stats.failed || 0} errori · {j.stats.skipped || 0} schede saltate {j.message}
          </p>
        ))}
      </header>
      {(busy || error || info) && (
        <p
          role="status"
          className={
            'sticky top-0 z-10 rounded-[6px] border p-3 text-sm font-medium ' +
            (error ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]' : 'bg-[#FDF2F4] border-[#C8102E]/25 text-slate-900')
          }
        >
          {error || (busy ? 'Elaborazione in corso…' : info)}
        </p>
      )}
      {confirmBulk && cleanDrafts.length > 0 && (
        <section className={card} aria-label="Conferma pubblicazione massiva">
          <p className="font-semibold">
            Pubblicare {cleanDrafts.length}{' '}
            {cleanDrafts.length === 1 ? 'bozza pulita' : 'bozze pulite'} con i collegamenti suggeriti
            automaticamente?
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Vengono incluse solo le nuove bozze (v1) senza avvisi QA e senza conflitti sui codici storici.
            {excludedPendingCount > 0 &&
              ` ${excludedPendingCount} ${excludedPendingCount === 1 ? 'parere rimane' : 'pareri rimangono'} in coda per verifica manuale (revisioni, avvisi QA o codici in conflitto).`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className={primary}
              disabled={busy}
              onClick={() => {
                setConfirmBulk(false);
                void run(() => decideMany(cleanDrafts, 'publish', true));
              }}
            >
              Conferma pubblicazione ({cleanDrafts.length})
            </button>
            <button className={button} disabled={busy} onClick={() => setConfirmBulk(false)}>
              Annulla
            </button>
          </div>
        </section>
      )}
      {manual && (
        <form
          className={card}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const get = (k: string) => String(f.get(k) || '').trim();
            setBatch([
              {
                id: get('id'),
                dataPubblicazione: get('data'),
                quesito: get('quesito'),
                risposta: get('risposta'),
                argomenti: split(get('argomenti')),
                codiciSecondari: [],
                urlFonte: safeSource(get('fonte')),
                flags: [],
              },
            ]);
            setManual(false);
          }}
        >
          <input
            className={field}
            name="id"
            placeholder="ID ARAN"
            required
            pattern="[0-9]+|(?:CFL|RAL) *[0-9]+"
          />
          <input className={field} name="data" placeholder="15 Dicembre 2026" required />
          <input
            className={field}
            name="fonte"
            placeholder="URL della pagina ARAN"
            type="url"
            pattern="https://www\.aranagenzia\.it/.*"
            required
          />
          <input className={field} name="argomenti" placeholder="Argomenti separati da virgola" />
          <textarea className={field} name="quesito" placeholder="Quesito" required />
          <textarea className={field} name="risposta" placeholder="Risposta" required />
          <button className={button}>Anteprima</button>
        </form>
      )}
      {batch.length > 0 && (
        <section className={card}>
          <h2 className="font-bold">Anteprima · {batch.length} pareri</h2>
          <div className="max-h-60 overflow-auto">
            {planned.map(({ p, status }) => (
              <details key={p.id}>
                <summary>
                  {p.id} · {status} {p.flags.join(', ')} · {p.quesito.slice(0, 100)}
                </summary>
                <p>{p.quesito}</p>
                <p>{p.risposta}</p>
              </details>
            ))}
          </div>
          <button disabled={busy} className={primary} onClick={() => run(importBatch)}>
            Importa in revisione
          </button>
          <button disabled={busy} className={button} onClick={() => setBatch([])}>
            Annulla
          </button>
        </section>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(18rem,1fr)_2fr]">
        <section className={card}>
          <input
            type="search"
            className={field}
            placeholder="Cerca per codice o quesito"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select aria-label="Filtro coda ARAN" className={field} value={filter} onChange={(e) => {
            setFilter(e.target.value);
            setChecked([]);
          }}>
            <option value="pending">Da esaminare ({pending.length})</option>
            <option value="draft">Nuovi (bozze)</option>
            <option value="review">Modifiche da verificare</option>
            <option value="qa">Con avvisi QA</option>
            <option value="published">Pubblicati</option>
            <option value="discarded">Scartati</option>
            <option value="all">Tutto lo storico</option>
          </select>
          {!!visiblePending.length && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" disabled={busy} checked={selectedRows.length === visiblePending.length}
                onChange={(e) => setChecked(e.target.checked ? visiblePending.map((r) => r.record_id) : [])} />
              Seleziona tutti i pareri filtrati in coda
            </label>
          )}
          {!!selectedRows.length && (
            <div className="flex flex-wrap gap-2" aria-label="Azioni sui pareri selezionati">
              <button type="button" className={primary} disabled={busy || !ready.length}
                onClick={() => run(() => decideMany(ready, 'publish'))}>
                Pubblica selezionati ({ready.length})
              </button>
              <button type="button" className={button} disabled={busy}
                onClick={() => run(() => decideMany(selectedRows, 'discard'))}>
                Scarta selezionati ({selectedRows.length})
              </button>
              {ready.length !== selectedRows.length && <p className="text-sm">
                {selectedRows.length - ready.length} pareri richiedono la verifica del testo, della versione o dei codici.
              </p>}
            </div>
          )}
          <div className="max-h-[65vh] overflow-auto">
            {visible.map((r) => (
              <div key={r.record_id} className="flex items-start">
              {pending.includes(r) && (
                <input type="checkbox" className="mt-4 shrink-0" disabled={busy}
                  aria-label={`Seleziona parere ${r.aran_id} versione ${r.version_no}`}
                  checked={checked.includes(r.record_id)}
                  onChange={(e) => setChecked(e.target.checked
                    ? [...checked, r.record_id] : checked.filter((id) => id !== r.record_id))} />
              )}
              <button
                className={
                  'block w-full text-left text-sm border-b border-slate-200 p-3 transition-colors ' +
                  (r.record_id === selected ? 'bg-[#FDF2F4] text-[#C8102E]' : 'hover:bg-[#F8F9FA]')
                }
                onClick={() => setSelected(r.record_id)}
              >
                <strong>
                  #{r.aran_id} · v{r.version_no}
                </strong>{' '}
                · {r.is_current ? 'Corrente' : statusLabels[r.stato]}{' '}
                {r.qa_flags?.length ? '· Verificare' : ''}
                <span className="line-clamp-3">{r.quesito}</span>
              </button>
              </div>
            ))}
            {!visible.length && <p>Nessun parere per questo filtro.</p>}
          </div>
        </section>
        {chosen ? (
          <Review
            key={chosen.record_id + chosen.updated_at}
            row={chosen}
            archive={archive}
            run={run}
            busy={busy}
            onClose={() => advance(new Set([chosen.record_id]))}
          />
        ) : (
          <p className={card}>Seleziona un parere per verificare testo, fonte e collegamenti.</p>
        )}
      </div>
    </div>
  );
}

function Review({
  row,
  archive,
  run,
  busy,
  onClose,
}: {
  row: Version;
  archive: NormativaParereAran[];
  run: Run;
  busy: boolean;
  onClose: () => void;
}) {
  const [quesito, setQ] = useState(row.quesito);
  const [risposta, setR] = useState(row.risposta);
  const [codes, setCodes] = useState((row.codici_secondari || []).join(', '));
  const [note, setNote] = useState(row.note_admin || '');
  const editable = ['draft', 'review'].includes(row.stato);
  const body = quesito + ' ' + risposta;
  const proposal = suggestCorrelations(body, row.argomenti || []);
  const [customIds, setIds] = useState<string[] | null>(() =>
    row.reviewed_links || !editable
      ? [...(row.articoli_collegati || []), ...(row.schede_collegate || [])]
      : null,
  );
  const ids = customIds ?? [...proposal.cited.keys(), ...proposal.guide];
  const [kind, setKind] = useState(row.reviewed_links || {});
  const [linksEdited, setLinksEdited] = useState(false);
  const old = archive.find((p) => p.id === row.aran_id);
  const conflicts = aliasConflicts(row.aran_id, [row.aran_id, ...split(codes)], archive);
  const decision = (decision: string) =>
    run(async () => {
      const item = {
        quesito,
        risposta,
        codiciSecondari: split(codes),
        note,
        articoliCollegati: ids.filter((id) => articles.has(id)),
        schedeCollegate: ids.filter((id) => guides.has(id)),
        links: Object.fromEntries(
          ids.map((id) => [id, proposal.cited.has(id) ? 'Citazione' : kind[id] || 'Tema']),
        ),
      };
      const { error } = await supabase.rpc('aran_decide', {
        rid: row.record_id,
        expected: row.updated_at,
        decision,
        item,
      });
      if (error) throw error;
      window.dispatchEvent(new Event('aran-published'));
      changed();
      if (decision === 'publish' || decision === 'discard') onClose();
      return decision === 'save'
        ? 'Revisione salvata'
        : decision === 'discard'
          ? 'Proposta scartata'
          : 'Versione pubblicata';
    });
  const targets = [...new Set(editable ? [...ids, ...proposal.cited.keys(), ...proposal.guide] : ids)];
  return (
    <section className={card}>
      <h2 className="font-bold text-lg">
        #{row.aran_id} · {row.data_pubblicazione} · v{row.version_no}
      </h2>
      <p>{row.argomenti?.join(' · ')}</p>
      {safeSource(row.url_fonte) && (
        <a
          className="text-blue-600 underline"
          href={safeSource(row.url_fonte)}
          target="_blank"
          rel="noreferrer"
        >
          Apri fonte ARAN ↗
        </a>
      )}
      {row.qa_flags?.map((f) => (
        <p className="text-amber-700" key={f}>
          {f}
        </p>
      ))}
      {old && !row.is_current && <AranRevisionDiff old={old} row={row} />}
      {row.source_data && (
        <details>
          <summary>Originale acquisito</summary>
          <p>{row.source_data.quesito}</p>
          <p className="whitespace-pre-wrap">{row.source_data.risposta}</p>
        </details>
      )}
      <fieldset disabled={!editable || busy} className="space-y-3">
        <label className="block">
          Quesito
          <textarea className={field} rows={3} value={quesito} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label className="block">
          Risposta
          <textarea className={field} rows={10} value={risposta} onChange={(e) => setR(e.target.value)} />
        </label>
        <label className="block">
          Codici precedenti, separati da virgola
          <input className={field} value={codes} onChange={(e) => setCodes(e.target.value)} />
        </label>
        {!!conflicts.length && (
          <p role="alert">
            Codice già associato a {conflicts.join(', ')}. Verifica e rimuovi il codice ambiguo prima di
            pubblicare.
          </p>
        )}
        <details className="space-y-2" onChange={() => setLinksEdited(true)}>
        <summary className="font-bold">Collegamenti · {ids.length} selezionati</summary>
        {targets.map((id) => {
          const pos = proposal.cited.get(id);
          return (
            <div key={id} className="text-sm space-y-1">
              <label>
                <input
                  type="checkbox"
                  checked={ids.includes(id)}
                  onChange={(e) => setIds(e.target.checked ? [...ids, id] : ids.filter((x) => x !== id))}
                />{' '}
                {guides.has(id) ? 'Guida · ' + guides.get(id) : descriviVoce(id)}
              </label>
              {pos !== undefined ? (
                <p className="border-l-2 pl-2 text-xs">Citazione · {body.slice(pos, pos + 115)}…</p>
              ) : articles.has(id) ? (
                <select
                  className={field}
                  value={kind[id] || 'Tema'}
                  onChange={(e) => setKind({ ...kind, [id]: e.target.value })}
                >
                  <option>Tema</option>
                  <option>Disciplina successiva</option>
                  <option>Applicabilità verificata</option>
                </select>
              ) : (
                <p className="text-xs">Associazione tematica</p>
              )}
            </div>
          );
        })}
        <select
          className={field}
          aria-label="Aggiungi collegamento"
          value=""
          onChange={(e) => {
            if (e.target.value) setIds([...ids, e.target.value]);
          }}
        >
          <option value="">Aggiungi un articolo o una scheda…</option>
          {[...guides.keys(), ...articles.keys()]
            .filter((id) => !ids.includes(id))
            .map((id) => (
              <option key={id} value={id}>
                {guides.get(id) || descriviVoce(id)}
              </option>
            ))}
        </select>
        </details>
        <label className="block">
          Note riservate
          <textarea className={field} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </fieldset>
      {editable && (
        <div className="flex flex-wrap gap-2">
          <button
            className={primary}
            disabled={
              busy ||
              !!conflicts.length ||
              !quesito.trim() ||
              !risposta.trim() ||
              quesito.trim() === risposta.trim()
            }
            onClick={() => decision('publish')}
          >
            {linksEdited || row.reviewed_links ? 'Pubblica' : 'Pubblica con collegamenti suggeriti'}
          </button>
          <button className={button} disabled={busy} onClick={() => decision('save')}>
            Salva in revisione
          </button>
          <button className={button} disabled={busy} onClick={() => decision('discard')}>
            Scarta
          </button>
        </div>
      )}
      {!row.is_current && row.stato === 'published' && (
        <button className={button} disabled={busy} onClick={() => decision('restore')}>
          Ripristina questa versione
        </button>
      )}
    </section>
  );
}
