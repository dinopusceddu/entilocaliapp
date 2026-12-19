import React, { useEffect, useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope } from '../domain';
import { displayDocumentCell, type Document2027Kind, type DocumentTarget2027, type FundDossier2027 } from '../presenters/fundDocuments2027';
import { focusArt23Source } from './art23Navigation';
import { fund2027LinkBtn, fund2027PrimaryBtn, fund2027SecondaryBtn, fund2027Surface, fund2027TableHead } from './fund2027Appearance';
import { ScrollableTable } from './shared/ScrollableTable';

type Correction = { practice: string; kind: Document2027Kind; target: DocumentTarget2027 };
let documentCorrection: Correction | undefined;
const linkClass = fund2027LinkBtn;
const buttonClass = fund2027SecondaryBtn;
const primaryButtonClass = fund2027PrimaryBtn;
const titles = { DETERMINA: 'Determina di costituzione', RELAZIONE: 'Relazione tecnico-finanziaria', PROSPETTO: 'Prospetto di contrattazione' } as const;

function renderHighlightedPlaceholders(text: string): React.ReactNode {
  const parts = text.split(/(\[[A-Za-zÀ-ÖØ-öø-ÿ0-9 '’/._-]+\])/g);
  return parts.map((part, idx) =>
    part.startsWith('[') && part.endsWith(']') ? (
      <mark
        key={`${part}-${idx}`}
        className="rounded-[4px] border border-amber-300 bg-amber-50 px-1 py-0.5 text-[12px] font-semibold text-amber-950"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export function ReturnToDocument2027() {
  const { state, setScopeAndTab } = useAppContext();
  const correction = documentCorrection?.practice === state.hydratedSnapshotKey && documentCorrection?.target.tab === state.activeTab
    ? documentCorrection : undefined;
  useEffect(() => {
    if (correction) focusArt23Source(correction.target.id);
  }, [correction]);
  if (!correction) return null;
  return <div className="mb-3 rounded-[8px] border border-slate-200 bg-white p-3 text-slate-900">
    <button className={linkClass} type="button" onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'reports')}>
      Torna al documento aggiornato
    </button>
  </div>;
}

export function Documents2027Section({ dossier, download }: {
  dossier: FundDossier2027;
  download: (kind: Document2027Kind | 'SUMMARY_PDF' | 'FAD_XLS' | 'RELAZIONE_BOZZA', format: 'pdf' | 'txt' | 'doc' | 'xlsx' | 'docx') => Promise<void>;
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
  const det2027 = kind === 'DETERMINA' ? model.determina2027 : undefined;
  return <section className={`${fund2027Surface} space-y-4 text-slate-900`} id="documenti-fondo-2027">
    <div>
      <h3 className="text-[16px] font-bold text-slate-900">Atti e prospetti del Fondo 2027</h3>
      <p className="text-[13px] text-slate-600">{model.entity} · Esercizio 2027</p>
    </div>
    <div className="grid gap-3 md:grid-cols-3">
      {(Object.keys(titles) as Document2027Kind[]).map(id => <button key={id} type="button" aria-pressed={kind === id}
        className={`rounded-[8px] border p-3 text-left transition-colors ${
          kind === id
            ? 'border-[#C8102E] bg-[#FDF2F4] text-[#C8102E]'
            : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
        }`}
        onClick={() => setKind(id)}>
        <strong className="block text-[14px]">{titles[id]}</strong>
        <span className="text-xs text-slate-600">{dossier[id].status}</span>
      </button>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} className={primaryButtonClass} onClick={() => void save('RELAZIONE_BOZZA', 'docx')}>Scarica bozza di relazione illustrativa e tecnico-finanziaria (Word)</button>
      <p className="basis-full text-xs text-slate-600">La bozza riprende i dati disponibili della pratica. Completa i campi e le attestazioni in Word e scarica una nuova copia dopo eventuali modifiche del Fondo.</p>
      {det2027 && (
        <button type="button" disabled={busy} className={primaryButtonClass} onClick={() => void save(kind, 'doc')}>
          Scarica Word (.doc)
        </button>
      )}
      <button type="button" disabled={busy} className={buttonClass} onClick={() => void save(kind, 'pdf')}>Scarica PDF</button>
      <button type="button" disabled={busy} className={buttonClass} onClick={() => void save(kind, 'txt')}>Scarica TXT</button>
      <button type="button" disabled={busy} className={buttonClass} onClick={() => void save('SUMMARY_PDF', 'pdf')}>Scarica riepilogo generale PDF</button>
      <button type="button" disabled={busy} className={buttonClass} onClick={() => void save('FAD_XLS', 'xlsx')}>Scarica XLS Fondo</button>
    </div>
    {error && <p role="alert" className="text-sm font-medium text-[#991B1B]">{error}</p>}
    <article id="anteprima-documento-2027" tabIndex={-1} data-testid="fund-document-preview" className="space-y-4 rounded-[8px] border border-slate-200 bg-white p-5">
      <header className="border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-[16px] font-bold text-slate-900">{model.title}</h4>
          <span data-testid="fund-document-status" className={`inline-flex items-center rounded-[6px] border px-2 py-0.5 text-xs font-semibold ${
            model.draft
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}>{model.status}</span>
        </div>
        <p className="mt-1 text-[13px] text-slate-600">{model.introduction}</p>
        {det2027 && (
          <p className="mt-2 text-xs font-medium text-slate-600 fp-tabular" data-testid="determina-placeholder-count">
            Segnaposto da completare prima della firma:{' '}
            <strong className="text-slate-900">{det2027.remainingPlaceholders.length}</strong>{' '}
            {det2027.remainingPlaceholders.length > 0 && `(${det2027.remainingPlaceholders.slice(0, 6).join(', ')}${det2027.remainingPlaceholders.length > 6 ? '…' : ''})`}
          </p>
        )}
      </header>
      {!!model.notices.length && <section>
        <h5 className="text-[13px] font-bold uppercase tracking-wider text-slate-700 mb-2">Rilievi e azioni</h5>
        <ul className="space-y-2" data-testid="fund-document-notices">{model.notices.map((notice, i) => <li key={i} className="rounded-[6px] border border-amber-200 bg-amber-50/70 p-3 text-[13px]">
          <strong className="text-slate-900">{notice.fact}</strong>
          <p className="text-slate-700">{notice.effect}</p>
          <p className="text-slate-700">{notice.action}</p>
          <button type="button" className={linkClass} onClick={() => correct(notice.target)}>Apri {notice.target.path}</button>
        </li>)}</ul>
      </section>}

      {det2027 && (
        <section data-testid="determina-2027-body" className="space-y-3 rounded-[8px] border border-slate-200 bg-[#F8F9FA]/50 p-5 text-[13.5px] leading-relaxed text-slate-900">
          {det2027.draftBanner && (
            <div className="rounded-[6px] border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950">
              {det2027.draftBanner}
            </div>
          )}
          <div className="text-center space-y-1 border-b border-slate-200 pb-3">
            <p className="text-[15px] font-bold uppercase">{renderHighlightedPlaceholders(det2027.entityHeader)}</p>
            <p className="text-[13px] font-semibold">{renderHighlightedPlaceholders(det2027.sectorHeader)}</p>
            <p className="text-[14px] font-bold pt-1">{renderHighlightedPlaceholders(det2027.titleLine)}</p>
          </div>
          <p className="font-semibold">{det2027.objectLine}</p>
          <p className="text-center font-bold pt-1">{det2027.authorityLine}</p>

          {det2027.blocks.map((block, idx) => {
            if (block.type === 'subheading') {
              return <h5 key={idx} className="text-center text-[15px] font-bold pt-3 tracking-wide">{block.text}</h5>;
            }
            if (block.type === 'paragraph') {
              return (
                <p key={idx}>
                  {block.leadBold && <strong>{renderHighlightedPlaceholders(block.leadBold)}</strong>}
                  {block.leadBold && block.text ? ' ' : ''}
                  {block.text ? renderHighlightedPlaceholders(block.text) : null}
                </p>
              );
            }
            if (block.type === 'bullets' && block.items?.length) {
              return (
                <ul key={idx} className="list-disc pl-6 space-y-1">
                  {block.items.map((item, j) => (
                    <li key={j}>{renderHighlightedPlaceholders(item)}</li>
                  ))}
                </ul>
              );
            }
            if (block.type === 'table' && block.headers?.length && block.rows?.length) {
              return (
                <ScrollableTable key={idx} label={block.headers[0]}>
                  <table className="w-full border border-slate-200 text-[13px] bg-white">
                    <thead className={fund2027TableHead}>
                      <tr>
                        {block.headers.map(h => (
                          <th key={h} scope="col" className={`px-3 py-2 ${h === 'Importo' ? 'text-right' : 'text-left'}`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {block.rows.map((row, rIdx) => (
                        <tr key={rIdx} className={row[0].startsWith('TOTALE') || row[0].includes('netta') ? 'bg-slate-50 font-semibold' : ''}>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className={`px-3 py-2 fp-tabular ${cIdx === row.length - 1 ? 'text-right whitespace-nowrap' : ''}`}>
                              {renderHighlightedPlaceholders(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollableTable>
              );
            }
            return null;
          })}

          <div className="pt-4 border-t border-slate-200 space-y-1">
            <p>{renderHighlightedPlaceholders(det2027.signaturePlaceDate)}</p>
            <p className="font-bold">{det2027.signatureRole}</p>
            <p className="font-bold">{renderHighlightedPlaceholders(det2027.signatureName)}</p>
            <p className="text-xs italic text-slate-600 pt-1">{det2027.digitalSignatureNote}</p>
          </div>
          <div className="pt-2 border-t border-slate-200 text-xs">
            <p className="font-bold">{det2027.allegatiTitle}</p>
            {det2027.allegatiItems.map((item, i) => <p key={i}>{item}</p>)}
          </div>
        </section>
      )}

      {det2027 ? (
        <details open className="rounded-[8px] border border-slate-200 p-4">
          <summary className="cursor-pointer text-[14px] font-bold text-slate-900">
            Allegato A – Prospetto di costituzione del Fondo risorse decentrate – Anno 2027
          </summary>
          <div className="mt-4 space-y-4">
            {model.sections.filter(section => section.rows.length).map(section => <section key={section.title} className="min-w-0">
              <h5 className="text-[13px] font-bold text-slate-800 mb-1.5">{section.title}</h5>
              <ScrollableTable label={section.title}>
              <table className="w-full border border-slate-200 text-[13px]">
                <thead className={fund2027TableHead}><tr>{section.headers.map(header => <th key={header} scope="col" className="px-3 py-2 text-left">{header}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-200">{section.rows.map((row, i) => <tr key={i}>
                  <th scope="row" className="px-3 py-2 text-left font-medium text-slate-900">{displayDocumentCell(row[0])}</th>
                  {row.slice(1).map((value, j) => <td key={j} className={'px-3 py-2 ' + (typeof value === 'number' ? 'whitespace-nowrap fp-tabular font-medium' : '')}>{displayDocumentCell(value)}</td>)}
                </tr>)}</tbody>
              </table>
              </ScrollableTable>
            </section>)}
          </div>
        </details>
      ) : (
        model.sections.filter(section => section.rows.length).map(section => <section key={section.title} className="min-w-0">
          <h5 className="text-[13px] font-bold text-slate-800 mb-1.5">{section.title}</h5>
          <ScrollableTable label={section.title}>
          <table className="w-full border border-slate-200 text-[13px]">
            <thead className={fund2027TableHead}><tr>{section.headers.map(header => <th key={header} scope="col" className="px-3 py-2 text-left">{header}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-200">{section.rows.map((row, i) => <tr key={i}>
              <th scope="row" className="px-3 py-2 text-left font-medium text-slate-900">{displayDocumentCell(row[0])}</th>
              {row.slice(1).map((value, j) => <td key={j} className={'px-3 py-2 ' + (typeof value === 'number' ? 'whitespace-nowrap fp-tabular font-medium' : '')}>{displayDocumentCell(value)}</td>)}
            </tr>)}</tbody>
          </table>
          </ScrollableTable>
        </section>)
      )}
    </article>
  </section>;
}
