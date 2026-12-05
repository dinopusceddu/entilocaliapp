import { useState } from 'react';
import { reconcileCompartmentOpening, art60RosterRequest, type Art60OpeningCohort, type CompartmentOpening2027 } from '../domain/compartmentOpening2027';
import type { FundOpening2027 } from '../domain/fundOpening2027';
import { CONGLOBAMENTO_ART60_2026, art60AreaLabels } from '../logic/wizard2026/conglobamentoArt60';
import { MonetaryInput } from './shared/MonetaryInput';
import { formatCurrency } from '../utils/formatters';

const areas = Object.keys(art60AreaLabels) as (keyof typeof art60AreaLabels)[];
const input = 'mt-1 block w-full rounded border p-2 text-sm bg-white text-slate-900';
const link = 'font-semibold text-red-800 underline';
const money = (value?: number) => value == null ? 'Da acquisire' : formatCurrency(value);
const path = 'annualData.aperturaFondo2027.compartment60.';

export function CompartmentOpening2027Section({ draft, onChange }: { draft: FundOpening2027; onChange: (patch: Partial<FundOpening2027>) => void }) {
  const view = reconcileCompartmentOpening(draft);
  const review = draft.compartment60 ?? {};
  const [correctionAmount, setCorrectionAmount] = useState<number>();
  const [correctionAct, setCorrectionAct] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const edit = (patch: Partial<CompartmentOpening2027>) => onChange({
    compartment60: { originalBase: draft.stableAmount, ...review, ...patch },
  });
  const editPopulation = (population: Art60OpeningCohort[]) => edit({ population, rosterComplete: false });
  const editRow = (id: string, patch: Partial<Art60OpeningCohort>) =>
    editPopulation(view.rows.map(row => row.id === id ? { ...row, ...patch } : row));
  const evidenceText = (key: 'actSource' | 'stockSource' | 'rosterSource', label: string) =>
    <label>{label}<input className={input} aria-label={label} value={review[key] ?? ''} placeholder="Da acquisire"
      onChange={event => edit({ [key]: event.target.value })} /></label>;
  const amount = (key: 'actAmount' | 'included' | 'gross' | 'deductions', label: string) =>
    <label>{label}<MonetaryInput className={input} aria-label={label} value={review[key] ?? ''} acceptLocaleDecimal monetaryPath={path + key}
      placeholder="Da acquisire" onChange={event => edit({ [key]: event.target.value === '' ? undefined : Number(event.target.value) })} /></label>;
  function correction() {
    if (draft.stableAmount == null || correctionAmount == null || correctionAmount === draft.stableAmount || !correctionAct.trim() || !correctionReason.trim()) return;
    onChange({ stableAmount: correctionAmount, compartment60: { ...review, originalBase: review.originalBase ?? draft.stableAmount,
      corrections: [...review.corrections ?? [], { from: draft.stableAmount, to: correctionAmount, act: correctionAct.trim(), reason: correctionReason.trim() }] } });
    setCorrectionAmount(undefined);
    setCorrectionAct('');
    setCorrectionReason('');
  }
  return <details id="conglobamento-apertura-2027" className="space-y-3 rounded-xl border border-slate-300 p-4 text-slate-900">
    <summary className="cursor-pointer font-bold">Conglobamento Indennità di Comparto · raccordo 2026–2027</summary>
    <p>Verifica la riduzione stabile dell’art. 60, comma 2, CCNL 23 febbraio 2026. Si usano la colonna 3 della tabella C, dodici mensilità e la situazione al 1° gennaio 2026.</p>
    <dl id="riepilogo-conglobamento-2027" className="grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-2" aria-live="polite">
      <div className="sm:col-span-2"><dt className="sr-only">Esito</dt><dd className="font-bold" data-testid="art60-opening-status">{view.status}</dd></div>
      <div><dt>Riduzione dal prospetto del personale</dt><dd data-testid="art60-opening-analytic" className="font-semibold">{money(view.analytic)}</dd><small>{review.rosterSource}</small></div>
      <div><dt>Riduzione riscontrata nell’atto 2026</dt><dd data-testid="art60-opening-act" className="font-semibold">{money(view.act)}</dd><small>{review.actSource}</small></div>
      <div><dt>Già recepita nella stabile 2026</dt><dd data-testid="art60-opening-included" className="font-semibold">{money(view.included)}</dd></div>
      <div><dt>Stabile netta riportata al 2027</dt><dd data-testid="art60-opening-base" className="font-semibold">{money(draft.stableAmount)}</dd><small>{draft.schedule}</small></div>
      <div><dt>Ulteriore decurtazione nel 2027</dt><dd data-testid="art60-opening-additional" className="font-semibold">{money(view.additional)}</dd></div>
      <div><dt>Computo figurativo per art. 23 e D.L. 25/2025</dt><dd className="font-semibold" data-testid="art60-opening-figurative">{money(view.figurative)}</dd></div>
      {view.difference != null && <div><dt>Scostamento · calcolo meno atto</dt><dd data-testid="art60-opening-difference" className={view.difference ? 'font-bold text-red-800' : 'font-semibold'}>{money(view.difference)}</dd></div>}
      {view.beforeScorporo != null && <div><dt>Stabile prima del solo scorporo</dt><dd data-testid="art60-opening-before" className="font-semibold">{money(view.beforeScorporo)}</dd>
        <small>Al netto delle altre decurtazioni di {money(view.otherDeductions)}. {review.stockSource}</small></div>}
    </dl>
    {(view.blocking.length > 0 || view.open.length > 0) && <ul className="list-disc space-y-1 pl-5 text-amber-900">
      {[...view.blocking, ...view.open].map(issue => <li key={issue}>{issue}</li>)}
      {!!view.difference && <li><a className={link} href="#art60-opening-act-fields">Controlla la riga dell’atto 2026</a> e confrontala con <a className={link} href="#art60-opening-personnel">i gruppi del prospetto del personale</a>. La base riportata resta {money(draft.stableAmount)}.</li>}
    </ul>}
    <div id="art60-opening-act-fields" className="grid gap-3 sm:grid-cols-2">
      {amount('actAmount', 'Riduzione art. 60 riportata nell’atto (€)')}
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      {evidenceText('actSource', 'Atto 2026 · allegato, pagina e riga')}
      {amount('included', 'Quota già recepita nella stabile netta (€)')}
    </div>
    {review.archivedAmount != null && <p>Pratica 2026 · importo registrato {money(review.archivedAmount)}. Confrontalo con l’atto e registra il riscontro.</p>}
    <details>
      <summary className="cursor-pointer font-semibold">Lordo e decurtazioni documentate nel 2026</summary>
      <div className="grid gap-3 p-2 sm:grid-cols-2">
        {amount('gross', 'Parte stabile lorda prima di tutte le decurtazioni (€)')}
        {amount('deductions', 'Decurtazioni complessive compreso lo scorporo (€)')}
        {evidenceText('stockSource', 'Fonte della quadratura della stabile 2026')}
        <p>Stabile ricostruita {money(view.reconstructed)}{view.netDifference != null && ' · differenza rispetto alla base riportata ' + money(view.netDifference)}</p>
      </div>
    </details>
    <details id="art60-opening-personnel">
      <summary className="cursor-pointer font-semibold">Prospetto del personale al 1° gennaio 2026</summary>
      <div className="space-y-3 p-2">
        <p>{art60RosterRequest}</p>
        <p>Il part-time nativo vale in proporzione. Il part-time trasformato da tempo pieno vale un’unità. Si includono i destinatari a tempo determinato già in servizio.</p>
        {evidenceText('rosterSource', 'Fonte del prospetto del personale')}
        {view.rows.map((row, i) => <fieldset key={row.id} data-testid="art60-opening-cohort" className="grid gap-2 rounded border p-3 sm:grid-cols-3">
          <legend className="font-semibold">Gruppo {i + 1}</legend>
          <label>Area<select aria-label="Area" className={input} value={row.area ?? ''} onChange={e => editRow(row.id, { area: (e.target.value || undefined) as Art60OpeningCohort['area'] })}>
            <option value="">Da acquisire</option>{areas.map(area => <option key={area} value={area}>{art60AreaLabels[area]}</option>)}</select></label>
          <label>Unità<input aria-label="Unità" className={input} min="1" step="1" type="number" value={row.units ?? ''} onChange={e => {
            if (e.target.value === '' || (Number.isSafeInteger(e.target.valueAsNumber) && e.target.valueAsNumber >= 0))
              editRow(row.id, { units: e.target.value === '' ? undefined : e.target.valueAsNumber });
          }} /></label>
          <label>Presenza tra i destinatari<select aria-label="Presenza tra i destinatari" className={input} value={row.eligibility ?? ''} onChange={e => editRow(row.id, { eligibility: (e.target.value || undefined) as Art60OpeningCohort['eligibility'] })}>
            <option value="">Da acquisire</option><option value="inScope">Destinatario in servizio il 1° gennaio 2026</option>
            <option value="afterDate">Assunto dopo il 1° gennaio 2026</option><option value="notEligible">Privo del diritto alla data</option>
          </select></label>
          <label>Tipo di rapporto<select aria-label="Tipo di rapporto" className={input} value={row.term ?? ''} onChange={e => editRow(row.id, { term: (e.target.value || undefined) as Art60OpeningCohort['term'] })}>
            <option value="">Da acquisire</option><option value="permanent">Tempo indeterminato</option><option value="fixed">Tempo determinato</option>{row.term === 'archived' && <option value="archived">Gruppo dall’archivio</option>}
          </select></label>
          {row.eligibility === 'inScope' && <>
            <label>Origine dell’orario<select aria-label="Origine dell’orario" className={input} value={row.hours ?? ''} onChange={e => editRow(row.id, { hours: (e.target.value || undefined) as Art60OpeningCohort['hours'] })}>
              <option value="">Da acquisire</option><option value="full">Tempo pieno</option><option value="native">Part-time nativo</option>
              <option value="converted">Part-time trasformato da tempo pieno</option>{row.hours === 'archivedWhole' && <option value="archivedWhole">Unità intere dal wizard 2026</option>}
            </select></label>
            <label>Percentuale part-time<input aria-label="Percentuale part-time" className={input} min="0" max="100" step="0.01" type="number" value={row.percentage ?? ''}
              onChange={e => { if (e.target.value === '' || (e.target.valueAsNumber >= 0 && e.target.valueAsNumber <= 100))
                editRow(row.id, { percentage: e.target.value === '' ? undefined : e.target.valueAsNumber }); }} /></label>
          </>}
          {view.rowIssues.filter(issue => issue.id === row.id).map(issue => <p key={issue.message} className="text-red-800">{issue.message}</p>)}
          <button type="button" className={link} onClick={() => editPopulation(view.rows.filter(item => item.id !== row.id))}>Rimuovi gruppo</button>
        </fieldset>)}
        <button type="button" className={link} onClick={() => editPopulation([...view.rows, { id: crypto.randomUUID() }])}>Aggiungi gruppo del personale</button>
        <label className="block"><input type="checkbox" checked={!!review.rosterComplete} onChange={e => edit({ rosterComplete: e.target.checked })} />
          {' '}Il prospetto documenta l’intera platea, anche se pari a zero</label>
        <p>Conteggio e tariffe del wizard 2026, solo per la riduzione del Fondo.</p>
        <table className="w-full text-left text-sm"><thead><tr>{['Area', 'Unità computate', 'Col. 3 mensile', 'Quota annua', 'Riduzione calcolata'].map(label =>
          <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
          <tbody>{areas.map(area => <tr key={area} className="border-t">
            <th scope="row" className="p-2">{art60AreaLabels[area]}</th>
            <td className="p-2">{view.rows.length ? view.result.ftePerArea[area].toLocaleString('it-IT') : '—'}</td>
            <td className="p-2">{money(CONGLOBAMENTO_ART60_2026[area] / 12)}</td>
            <td className="p-2">{money(CONGLOBAMENTO_ART60_2026[area])}</td>
            <td className="p-2">{view.analytic == null ? 'Da acquisire' : money(view.result.dettaglioPerArea[area].riduzione)}</td>
          </tr>)}</tbody></table>
      </div>
    </details>
    {draft.stableAmount != null && <details>
      <summary className="cursor-pointer font-semibold">Rettifica documentata della stabile riportata</summary>
      <div className="grid gap-3 p-2 sm:grid-cols-2">
        <label>Nuova stabile netta (€)<MonetaryInput className={input} aria-label="Nuova stabile netta (€)" acceptLocaleDecimal monetaryPath={path + 'originalBase'}
          value={correctionAmount ?? ''} onChange={e => setCorrectionAmount(e.target.value === '' ? undefined : Number(e.target.value))} /></label>
        <label>Atto della rettifica<input className={input} value={correctionAct} onChange={e => setCorrectionAct(e.target.value)} /></label>
        <label>Motivo della rettifica<input className={input} value={correctionReason} onChange={e => setCorrectionReason(e.target.value)} /></label>
        <button type="button" className={link} disabled={correctionAmount == null || correctionAmount === draft.stableAmount || !correctionAct.trim() || !correctionReason.trim()} onClick={correction}>Registra la rettifica</button>
      </div>
      {(review.corrections ?? []).map((item, i) => <p key={i}>{money(item.from)} → {money(item.to)} · {item.act} · {item.reason}</p>)}
    </details>}
  </details>;
}
