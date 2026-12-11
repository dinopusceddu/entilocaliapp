import { fund2027Surface, fund2027Panel } from './fund2027Appearance';
import { useMemo } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope, type NormativeData } from '../domain';
import { current2027Labels, type Current2027Component, type Current2027Evidence, type Current2027Review } from '../domain/current2027';
import { projectCurrent2027 } from '../logic/calculation/current2027Projection';
import { calculateFundCompletely } from '../logic/calculation/fundEngine';
import { normalizeInput } from '../application/input/inputNormalizer';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters';
import { MonetaryInput } from './shared/MonetaryInput';
import { focusArt23Source, returnToArt23 } from './art23Navigation';
import { Overtime2027Operations } from './Overtime2027Operations';
import { DocumentReference2027 } from './DocumentReference2027';

const input = 'mt-1 block w-full rounded border p-2 text-sm text-slate-900 bg-white';
const button = 'text-red-800 underline font-semibold text-sm';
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
  if (state.currentYear !== 2027 || state.hydratedSnapshotKey !== state.currentEntity?.id + ':2027') return null;
  const annual = state.fundData.annualData;
  const review = annual.quadroRisorse2027 ?? {};
  const evidence = review.evidence?.[id] ?? {};
  const secretaryPercent = state.fundData.fondoSegretarioComunaleData.fin_percentualeCoperturaPostoSegretario;
  const update = (patch: Partial<Current2027Review>) =>
    dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { quadroRisorse2027: { ...review, ...patch } } });
  const edit = (patch: Partial<Current2027Evidence>) =>
    update({ evidence: { ...review.evidence, [id]: { ...evidence, ...patch } } });
  const currencyInput = (label: string, value: number | undefined, path: string, change: (value?: number) => void) =>
    <label>{label}<MonetaryInput acceptLocaleDecimal className={input} value={value ?? ''} monetaryPath={path}
      placeholder="Da acquisire" onChange={event => change(event.target.value === '' ? undefined : Number(event.target.value))} /></label>;
  return <section id={'risorse2027-' + id} className={fund2027Surface} tabIndex={-1}>
    <details open={id === 'straordinario'}>
      <summary className="cursor-pointer font-semibold">{id === 'straordinario' ? 'Stanziamento per straordinario 2027' : 'Atto e trattamento 2027 · ' + current2027Labels[id]}</summary>
      <fieldset disabled={state.fundData.metadata?.snapshotStatus !== 'OPEN'} className="mt-3 space-y-3">
        <legend className="sr-only">{current2027Labels[id]} 2027</legend>
        {id === 'segretario' && <label>Attribuzione del segretario nel 2027
          <select className={input} value={review.secretaryMode ?? ''} onChange={event =>
            update({ secretaryMode: (event.target.value || undefined) as Current2027Review['secretaryMode'] })}>
            <option value="">Da acquisire</option><option value="entity">Interamente a carico dell’ente</option>
            <option value="shared">In convenzione</option><option value="none">Inapplicabile all’ente</option>
          </select>
        </label>}
        {id === 'segretario' && (review.secretaryMode === 'shared' || (review.secretaryMode === 'entity' && secretaryPercent != null && secretaryPercent !== 100)) &&
          <label>Percentuale a carico dell’ente
            <input className={input} name="fin_percentualeCoperturaPostoSegretario" type="number" min="0" max="100" step="0.01"
              placeholder="Da acquisire" value={secretaryPercent ?? ''} onChange={event => {
                const raw = event.target.value;
                const value = Number(raw);
                if (raw !== '' && (value < 0 || value > 100)) return;
                dispatch({ type: 'UPDATE_FONDO_SEGRETARIO_COMUNALE_DATA',
                  payload: { fin_percentualeCoperturaPostoSegretario: raw === '' ? undefined : value } });
              }} />
            <span>Inserisci gli importi delle voci prima del riparto.</span>
          </label>}
        {id === 'straordinario' && <div className="grid gap-3 md:grid-cols-2">
          {currencyInput('Stanziamento ordinario di partenza (€)', annual.fondoLavoroStraordinario, 'annualData.fondoLavoroStraordinario',
            fondoLavoroStraordinario => dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { fondoLavoroStraordinario } }))}
        </div>}
        <div className="grid gap-3 md:grid-cols-2">
          <DocumentReference2027 label={'Atto e riferimento · ' + current2027Labels[id]} value={evidence.source} onChange={source => edit({ source })} />
          <label>Motivi, quote già comprese e dati da acquisire · {current2027Labels[id]}<textarea className={input} value={evidence.reason ?? ''} placeholder="Da acquisire" onChange={event => edit({ reason: event.target.value })} /></label>
        </div>
        <label className="flex items-start gap-2"><input type="checkbox" checked={evidence.confirmed === true}
          onChange={event => edit({ confirmed: event.target.checked })} />
          Ho verificato sugli atti le quote indicate, compresi gli eventuali zeri</label>
        <label className="flex items-start gap-2"><input type="checkbox" checked={evidence.forecast === true}
          onChange={event => edit({ forecast: event.target.checked })} />
          Importi previsionali, da verificare a consuntivo</label>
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
  const { state, dispatch, setScopeAndTab } = useAppContext();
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
    const section = document.getElementById('risorse2027-' + id);
    const details = section?.querySelector('details');
    if (details) details.open = true;
    section?.focus();
    section?.scrollIntoView({ block: 'start' });
  }
  return <details id="quadro-risorse-2027" open className={fund2027Surface}>
    <summary className="cursor-pointer text-lg font-semibold">Quadro delle risorse 2027 ai fini del limite</summary>
    <div className="mt-3 space-y-3">
      <label className="block max-w-sm">Dirigenza in servizio nel 2027
        <select className={input} disabled={fund.metadata?.snapshotStatus !== 'OPEN'}
          value={fund.annualData.hasDirigenza == null ? '' : String(fund.annualData.hasDirigenza)}
          onChange={event => dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { hasDirigenza: event.target.value === '' ? undefined : event.target.value === 'true' } })}>
          <option value="">Da acquisire</option><option value="true">Presente</option><option value="false">Assente</option>
        </select>
      </label>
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
                {row.issues.length > 0 && <ul className="list-disc pl-4">{row.issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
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
