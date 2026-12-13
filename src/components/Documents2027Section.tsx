import { useEffect, useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope } from '../domain';
import { displayDocumentCell, type Document2027Kind, type DocumentTarget2027, type FundDossier2027 } from '../presenters/fundDocuments2027';
import { focusArt23Source } from './art23Navigation';
import { ScrollableTable } from './shared/ScrollableTable';

type Correction = { practice: string; kind: Document2027Kind; target: DocumentTarget2027 };
let documentCorrection: Correction | undefined;
const linkClass = 'text-sm font-semibold text-red-800 underline';
const buttonClass = 'rounded border border-slate-400 px-3 py-2 font-semibold';
const titles = { DETERMINA: 'Determina di costituzione', RELAZIONE: 'Relazione tecnico-finanziaria', PROSPETTO: 'Prospetto di contrattazione' } as const;

export function ReturnToDocument2027() {
  const { state, setScopeAndTab } = useAppContext();
  const correction = documentCorrection?.practice === state.hydratedSnapshotKey && documentCorrection?.target.tab === state.activeTab
    ? documentCorrection : undefined;
  useEffect(() => {
    if (correction) focusArt23Source(correction.target.id);
  }, [correction]);
  if (!correction) return null;
  return <div className="mb-3 rounded border border-slate-200 bg-white p-3 text-slate-900">
    <button className={linkClass} type="button" onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'reports')}>
      Torna al documento aggiornato
    </button>
  </div>;
}

export function Documents2027Section({ dossier, download }: {
  dossier: FundDossier2027;
  download: (kind: Document2027Kind | 'SUMMARY_PDF' | 'FAD_XLS', format: 'pdf' | 'txt' | 'xlsx') => Promise<void>;
}) {
  const { state, setScopeAndTab } = useAppContext();
  const practice = state.hydratedSnapshotKey;
  const [kind, setKind] = useState<Document2027Kind>(() =>
    documentCorrection?.practice === practice ? documentCorrection?.kind ?? 'DETERMINA' : 'DETERMINA');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const model = dossier[kind];
  useEffect(() => {
    if (documentCorrection?.practice === practice) {
      focusArt23Source('anteprima-documento-2027');
      documentCorrection = undefined;
    }
  }, [practice]);
  async function save(file: Parameters<typeof download>[0], format: Parameters<typeof download>[1]) {
    setBusy(true);
    setError('');
    try { await download(file, format); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Impossibile scaricare il file.'); }
    finally { setBusy(false); }
  }
  function correct(target: DocumentTarget2027) {
    if (!practice) return;
    documentCorrection = { practice, kind, target };
    void setScopeAndTab(NavigationScope.FONDO, target.tab);
  }
  return <section className="space-y-4 rounded-xl border bg-white p-5 text-slate-900" id="documenti-fondo-2027">
    <h3 className="text-xl font-bold">Atti e prospetti del Fondo 2027</h3>
    <p>{model.entity} · Esercizio 2027</p>
    <div className="grid gap-3 md:grid-cols-3">
      {(Object.keys(titles) as Document2027Kind[]).map(id => <button key={id} type="button" aria-pressed={kind === id}
        className={'rounded-lg border p-3 text-left ' + (kind === id ? 'border-red-800 bg-red-50' : 'border-slate-300')}
        onClick={() => setKind(id)}>
        <strong className="block">{titles[id]}</strong><span className="text-sm">{dossier[id].status}</span>
      </button>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} className={buttonClass} onClick={() => void save(kind, 'pdf')}>Scarica PDF</button>
      <button type="button" disabled={busy} className={buttonClass} onClick={() => void save(kind, 'txt')}>Scarica TXT</button>
      <button type="button" disabled={busy} className={buttonClass} onClick={() => void save('SUMMARY_PDF', 'pdf')}>Scarica riepilogo generale PDF</button>
      <button type="button" disabled={busy} className={buttonClass} onClick={() => void save('FAD_XLS', 'xlsx')}>Scarica XLS Fondo</button>
    </div>
    {error && <p role="alert" className="text-red-800">{error}</p>}
    <article id="anteprima-documento-2027" tabIndex={-1} data-testid="fund-document-preview" className="space-y-4 rounded border p-4">
      <header>
        <h4 className="text-lg font-bold">{model.title}</h4>
        <p data-testid="fund-document-status" className={model.draft ? 'font-bold text-amber-900' : 'font-semibold'}>{model.status}</p>
        <p>{model.introduction}</p>
      </header>
      {!!model.notices.length && <section>
        <h5 className="font-bold">Rilievi e azioni</h5>
        <ul className="space-y-2" data-testid="fund-document-notices">{model.notices.map((notice, i) => <li key={i} className="rounded border bg-amber-50 p-3">
          <strong>{notice.fact}</strong><p>{notice.effect}</p><p>{notice.action}</p>
          <button type="button" className={linkClass} onClick={() => correct(notice.target)}>Apri {notice.target.path}</button>
        </li>)}</ul>
      </section>}
      {model.sections.filter(section => section.rows.length).map(section => <section key={section.title} className="min-w-0">
        <h5 className="font-bold">{section.title}</h5>
        <ScrollableTable label={section.title}>
        <table className="w-full border-collapse text-sm">
          <thead><tr>{section.headers.map(header => <th key={header} scope="col" className="border-b bg-slate-100 p-2 text-left">{header}</th>)}</tr></thead>
          <tbody>{section.rows.map((row, i) => <tr key={i} className="border-b">
            <th scope="row" className="p-2 text-left">{displayDocumentCell(row[0])}</th>
            {row.slice(1).map((value, j) => <td key={j} className={'p-2 ' + (typeof value === 'number' ? 'whitespace-nowrap tabular-nums' : '')}>{displayDocumentCell(value)}</td>)}
          </tr>)}</tbody>
        </table>
        </ScrollableTable>
      </section>)}
    </article>
  </section>;
}
