import { fundMessage } from '../domain/fundMessages';
import { fund2027Input, fund2027LinkBtn, fund2027Surface, fund2027Panel } from './fund2027Appearance';
import { useMemo, useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope, type NormativeData } from '../domain';
import { current2027Labels, type Current2027Component, type Current2027Evidence, type Current2027Review } from '../domain/current2027';
import { projectCurrent2027 } from '../logic/calculation/current2027Projection';
import { calculateFundCompletely } from '../logic/calculation/fundEngine';
import { normalizeInput } from '../application/input/inputNormalizer';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters';
import { focusArt23Source, returnToArt23 } from './art23Navigation';
import { Overtime2027Operations } from './Overtime2027Operations';
import { DocumentReference2027 } from './DocumentReference2027';

const input = fund2027Input;
const button = fund2027LinkBtn;
const money = (value?: number) => value == null ? 'Da acquisire' : formatCurrency(value);
export const current2027Routes = { eq: 'fondoEQ', dirigenza: 'fondoDirigenza', segretario: 'fondoSegretario' } as const;
const sources: Record<Current2027Component, string> = {
  dipendente: 'Voci della Costituzione del Fondo dipendenti',
  eq: 'Voci di posizione e risultato della pagina EQ',
  dirigenza: 'Voci della pagina Dirigenza',
  segretario: 'Voci del Segretario e percentuale a carico dell’ente',
  straordinario: 'Stanziamento ordinario e stanziamenti specifici',
};

export function Current2027EvidenceFields({ id }: { id: Current2027Component }) {
  const { state, dispatch, setScopeAndTab } = useAppContext();
  const [docSourcesOpen, setDocSourcesOpen] = useState<Record<string, boolean>>({});
  if (state.currentYear !== 2027 || state.hydratedSnapshotKey !== state.currentEntity?.id + ':2027') return null;
  const annual = state.fundData.annualData;
  const review = annual.quadroRisorse2027 ?? {};
  const evidence = review.evidence?.[id] ?? {};
  const secretaryPercent = state.fundData.fondoSegretarioComunaleData.fin_percentualeCoperturaPostoSegretario;
  const hasDocValues = Boolean(evidence.source?.trim() || evidence.reason?.trim());
  const showDocSources = docSourcesOpen[id] ?? hasDocValues;
  const update = (patch: Partial<Current2027Review>) =>
    dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { quadroRisorse2027: { ...review, ...patch } } });
  const edit = (patch: Partial<Current2027Evidence>) =>
    update({ evidence: { ...review.evidence, [id]: { ...evidence, ...patch } } });
  return <section id={'risorse2027-' + id} className={fund2027Surface} tabIndex={-1}>
    <details open={id === 'straordinario'}>
      <summary className="cursor-pointer text-lg font-semibold">{id === 'straordinario' ? 'Stanziamento per straordinario 2027' : 'Atto e trattamento 2027 · ' + current2027Labels[id]}</summary>
      <fieldset disabled={state.fundData.metadata?.snapshotStatus !== 'OPEN'} className="mt-3 space-y-4">
        <legend className="sr-only">{current2027Labels[id]} 2027</legend>
        {id === 'straordinario' && (
          <div className="space-y-1 text-xs text-slate-700">
            <p>
              <strong>Art. 14 CCNL 01.04.1999 · Artt. 24, 37 e 39 CCNL 28.10.2026 · D.L. 23/2026.</strong>{' '}
              Il Fondo straordinario è un aggregato autonomo esposto sulla propria riga del Quadro risorse 2027, distinto dal Fondo risorse decentrate.
            </p>
          </div>
        )}
        {id === 'segretario' && <label className="block text-sm font-medium">Attribuzione del segretario nel 2027
          <select className={input} value={review.secretaryMode ?? ''} onChange={event =>
            update({ secretaryMode: (event.target.value || undefined) as Current2027Review['secretaryMode'] })}>
            <option value="">Da acquisire</option><option value="entity">Interamente a carico dell’ente</option>
            <option value="shared">In convenzione</option><option value="scavalco">Solo a scavalco / reggenza</option><option value="none">Inapplicabile all’ente</option>
          </select>
        </label>}
        {id === 'segretario' && (review.secretaryMode === 'shared' || (review.secretaryMode === 'entity' && secretaryPercent != null && secretaryPercent !== 100)) &&
          <label className="block text-sm font-medium">Percentuale a carico dell’ente
            <input className={input} name="fin_percentualeCoperturaPostoSegretario" type="number" min="0" max="100" step="0.01"
              placeholder="Da acquisire" value={secretaryPercent ?? ''} onChange={event => {
                const raw = event.target.value;
                const value = Number(raw);
                if (raw !== '' && (value < 0 || value > 100)) return;
                dispatch({ type: 'UPDATE_FONDO_SEGRETARIO_COMUNALE_DATA',
                  payload: { fin_percentualeCoperturaPostoSegretario: raw === '' ? undefined : value } });
              }} />
            <span className="mt-1 block text-xs text-slate-600">Inserisci gli importi delle voci prima del riparto.</span>
          </label>}
        <div className="pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-slate-300 text-red-800 focus:ring-red-800"
              checked={showDocSources}
              onChange={event => setDocSourcesOpen(prev => ({ ...prev, [id]: event.target.checked }))}
            />
            <span>Vuoi introdurre i riferimenti documentali e note?</span>
            <span className="text-slate-400">(facoltativo)</span>
          </label>
          {showDocSources && (
            <div className="mt-2 grid gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 md:grid-cols-2">
              <DocumentReference2027 label={'Atto e riferimento · ' + current2027Labels[id]} value={evidence.source} onChange={source => edit({ source })} />
              <label className="block text-sm font-medium">
                Note, quote già comprese o precisazioni · {current2027Labels[id]}
                <textarea className={input} value={evidence.reason ?? ''} placeholder="Facoltativo" onChange={event => edit({ reason: event.target.value })} />
              </label>
            </div>
          )}
        </div>
        <div className="space-y-2 text-sm text-slate-800">
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" className="mt-1 rounded border-slate-300 text-red-800 focus:ring-red-800" checked={evidence.confirmed === true}
              onChange={event => edit({ confirmed: event.target.checked })} />
            <span>Ho verificato sugli atti le quote indicate, compresi gli eventuali zeri</span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" className="mt-1 rounded border-slate-300 text-red-800 focus:ring-red-800" checked={evidence.forecast === true}
              onChange={event => edit({ forecast: event.target.checked })} />
            <span>Importi previsionali, da verificare a consuntivo</span>
          </label>
        </div>
        {id === 'straordinario' && <Overtime2027Operations key={state.hydratedSnapshotKey} />}
      </fieldset>
    </details>
    <div className="flex flex-wrap gap-3">
      {id in current2027Routes && <button className={button} type="button" onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti')}>Torna al quadro delle risorse 2027</button>}
      {id === 'straordinario' && annual.costituzione2027 && <button className={button} type="button"
        onClick={() => focusArt23Source('prospetto-costituzione-2027')}>Torna al prospetto di costituzione</button>}
      <button className={button} type="button" onClick={() => {
        if (id in current2027Routes) {
          returnToArt23(state.hydratedSnapshotKey!);
          void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
        } else focusArt23Source('verifica-art23-2027');
      }}>Torna alla verifica complessiva</button>
    </div>
  </section>;
}

export function Current2027Section({ normative }: { normative: NormativeData }) {
  const { state, setScopeAndTab } = useAppContext();
  const fund = state.fundData;
  const rows = useMemo(() => {
    const input = normalizeInput(fund);
    try {
      return calculateFundCompletely(input, normative).compliance.art23c2.review2027?.rows ?? projectCurrent2027(input);
    } catch { /* The individual acts stay available when a calculation prerequisite fails. */ }
    return projectCurrent2027(input);
  }, [fund, normative]);
  const documented = rows.filter(row => row.documented);
  const known = rows.filter(row => !row.notApplicable && row.hasInput && row.subject != null);
  const subtotal = (entries: typeof rows) => entries.length
    ? formatCurrency(FinancialMath.sumAll(...entries.map(row => row.subject ?? 0))) : 'Da acquisire';
  function open(id: Current2027Component) {
    if (id === 'eq' || id === 'segretario' || id === 'dirigenza') {
      void setScopeAndTab(NavigationScope.FONDO, current2027Routes[id]);
      return;
    }
    focusArt23Source('risorse2027-' + id);
  }
  return <details id="quadro-risorse-2027" open className={fund2027Surface}>
    <summary className="cursor-pointer text-lg font-semibold">Quadro delle risorse 2027 ai fini del limite</summary>
    <div className="mt-3 space-y-3">
      {fund.annualData.hasDirigenza == null && (
        <p className="text-sm text-amber-900">
          Presenza dirigenza non ancora impostata: indicala nella scheda iniziale{' '}
          <button type="button" className={button} onClick={() => focusArt23Source('dati-ente-2027')}>
            Apri Dati dell’ente
          </button>
          .
        </p>
      )}
      <ScrollableTable label="Quadro delle risorse 2027">
        <table className="w-full text-left text-sm">
          <thead><tr>{['Componente e fonte', 'Importo corrente', 'Quota rilevante', 'Quota esclusa', 'Riscontro e dati da acquisire'].map(label =>
            <th key={label} scope="col" className="border-b p-2">{label}</th>)}</tr></thead>
          <tbody>{rows.map(row => {
            const values = row.notApplicable || !row.hasInput ? [undefined, undefined, undefined] : [row.total, row.subject, row.excluded];
            return <tr key={row.id} className="border-b align-top">
              <th scope="row" className="p-2">
                <div>{current2027Labels[row.id]}</div>
                <p className="font-normal text-slate-600">{row.sharedSecretary
                  ? `${money(row.sharedSecretary.gross)} complessivi · ${row.sharedSecretary.percent.toLocaleString('it-IT')}% · ${money(row.sharedSecretary.share)} a carico ${fund.annualData.entityClassification?.entityType === 'COMUNE' ? 'del Comune' : 'dell’ente'}`
                  : sources[row.id]}</p>
                {(!row.notApplicable || row.id === 'segretario') && !(row.id === 'dirigenza' && fund.annualData.hasDirigenza !== true) &&
                  <button className={button} type="button" onClick={() => open(row.id)}>Apri {current2027Labels[row.id]}</button>}
              </th>
              {values.map((value, index) => <td key={index} className="whitespace-nowrap p-2">{row.notApplicable ? '—' : money(value)}</td>)}
              <td className="space-y-1 p-2">
                <strong>{row.status}</strong>
                {row.evidence?.source && <p>{row.evidence.source}</p>}
                {row.evidence?.reason && <p>{row.evidence.reason}</p>}
                {!!row.reconciliation && <p>Importo da riconciliare · {formatCurrency(row.reconciliation)}</p>}
                {row.issues.length > 0 && <ul className="list-disc pl-4">{row.issues.map(issue => <li key={issue}>{fundMessage(issue)}</li>)}</ul>}
              </td>
            </tr>;
          })}</tbody>
        </table>
      </ScrollableTable>
      <p>La quota ordinaria dello straordinario è esposta sulla propria riga. Il motore la scorpora dal Fondo dipendenti prima di sommare le componenti.</p>
      <div className={fund2027Panel}>
        <p>Quote rilevanti documentate <strong data-testid="current-2027-documented">{subtotal(documented)}</strong></p>
        {known.some(row => !row.documented) &&
          <p>Quote rilevanti incluse le proposte <strong data-testid="current-2027-known">{subtotal(known)}</strong></p>}
      </div>
    </div>
  </details>;
}
import { ScrollableTable } from './shared/ScrollableTable';
