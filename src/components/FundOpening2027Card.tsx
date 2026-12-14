import React, { useContext, useEffect, useRef, useState } from 'react';
import { CompartmentOpening2027Section } from './CompartmentOpening2027Section';
import { Card } from './shared/Card';
import { MonetaryDraftIssuesContext, MonetaryInput } from './shared/MonetaryInput';
import { openingRequirements, type FundOpening2027 } from '../domain/fundOpening2027';
import { formatCurrency } from '../utils/formatters';
import { focusArt23Source } from './art23Navigation';
import { DocumentReference2027 } from './DocumentReference2027';

interface Props {
  children?: React.ReactNode;
  draft: FundOpening2027;
  disabled: boolean;
  onChange: (draft: FundOpening2027) => void;
  readPrevious: () => Promise<FundOpening2027 | undefined>;
}

const inputStyle = 'block w-full mt-1 border rounded-lg p-2 text-sm bg-white text-slate-900';
export function FundOpening2027Card({ draft, disabled, onChange, readPrevious, children }: Props) {
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const active = useRef(false);
  const initialBase = useRef(draft.stableAmount);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const moneyErrors = useContext(MonetaryDraftIssuesContext);
  const missing = openingRequirements(draft);
  function edit(patch: Partial<FundOpening2027>) {
    const next = { ...draft, ...patch };
    const separateEvidence = Object.keys(patch).every(key => ['fundTotal', 'fundNotes', 'limitAmount', 'limitNotes', 'compartment60',
      'determination', 'schedule', 'previousAct', 'review', 'missingEvidence'].includes(key));
    onChange({ ...next, confirmed: separateEvidence && !openingRequirements(next).length ? draft.confirmed : false });
  }
  async function recover() {
    setLoading(true);
    try {
      const previous = await readPrevious();
      if (!active.current) return;
      if (!previous) { setNotice('Pratica 2026 assente. Puoi trascrivere gli atti disponibili.'); return; }
      // Recover only missing values. Never overwrite documentary corrections in the current draft.
      const fields = Object.fromEntries(Object.entries(previous).filter(([key, value]) =>
        value != null && !['source','confirmed','compartment60'].includes(key) && (draft[key as keyof FundOpening2027] == null || draft[key as keyof FundOpening2027] === '')));
      const archived = previous.compartment60;
      const current = draft.compartment60;
      const compartment60 = archived ? {
        ...archived, ...current,
        archivedAmount: current?.archivedAmount ?? archived.archivedAmount,
        population: current?.population ?? archived.population,
        rosterSource: current?.rosterSource || (current?.population ? undefined : archived.rosterSource),
        originalBase: current?.originalBase ?? draft.stableAmount ?? previous.stableAmount,
      } : current;
      edit({ ...fields, source: 'internal', compartment60 });
      setNotice(previous.stableAmount == null
        ? 'Pratica 2026 consultata. La parte stabile non è determinabile dai dati disponibili. Trascrivila dal prospetto e completa i riferimenti.'
        : 'Pratica 2026 consultata. Confronta la parte stabile calcolata con il prospetto e il verbale del revisore.');
    } catch { if (active.current) setNotice('Lettura della pratica 2026 non riuscita. Puoi riprovare o trascrivere gli atti.'); }
    finally { if (active.current) setLoading(false); }
  }
  function textField(key: 'determination' | 'schedule' | 'review' | 'previousAct' | 'conditions' | 'missingEvidence' | 'fundNotes' | 'limitNotes', label: string) {
    return <label>{label}<input className={inputStyle} value={draft[key] ?? ''} placeholder="Da acquisire"
      onChange={event => edit({ [key]: event.target.value })} /></label>;
  }
  function money(key: 'stableAmount' | 'fundTotal' | 'limitAmount', label: string) {
    return <label>{label}<MonetaryInput acceptLocaleDecimal className={inputStyle} monetaryPath={'annualData.aperturaFondo2027.' + key}
      value={draft[key] ?? ''} readOnly={key === 'stableAmount' && (initialBase.current != null || draft.confirmed || draft.compartment60?.originalBase != null)}
      onBlur={() => {
        if (key === 'stableAmount' && initialBase.current == null && draft.stableAmount != null && draft.compartment60?.originalBase == null)
          edit({ compartment60: { ...draft.compartment60, originalBase: draft.stableAmount } });
      }} placeholder="Da acquisire" onChange={event => edit({
        [key]: event.target.value === '' ? undefined : Number(event.target.value),
      })} /></label>;
  }
  const reference = (key: 'determination' | 'schedule' | 'previousAct' | 'review', label: string) =>
    <DocumentReference2027 label={label} value={draft[key]} onChange={value => edit({ [key]: value })} />;
  const confirmed = draft.confirmed && !missing.length;
  return <Card title={<span className="flex flex-wrap gap-x-4 gap-y-1">
    <span>Parte stabile certificata 2026</span>
    <span className="text-sm text-[#5f5252]" data-testid="opening-2027-summary" aria-live="polite">
      {draft.stableAmount == null ? 'Importo da inserire' : formatCurrency(draft.stableAmount) + (confirmed ? ' · Confermata' : ' · In bozza')}
    </span>
  </span>}>
    <div className="mb-4 space-y-1">
      <button type="button" className="font-semibold text-red-800 underline"
        onClick={() => focusArt23Source('quadro-storico-2016')}>Continua al quadro storico 2016</button>
      {(draft.conditions || draft.outcome === 'conditional') && <p className="text-sm text-amber-900">
        Condizioni del revisore · {draft.conditions?.trim() || 'Riscontro da acquisire'}</p>}
    </div>
    <fieldset disabled={disabled || loading} className="space-y-4 text-sm">
      <legend className="sr-only">Apertura del Fondo 2027</legend>
      {children}
      <p>Riporta la parte stabile dell’ultimo prospetto 2026 disponibile per il personale non dirigente. Puoi usare Salva Bozza anche con documenti da acquisire.</p>
      <label>Provenienza<select className={inputStyle} value={draft.source ?? ''} onChange={e => {
        edit({ source: e.target.value as FundOpening2027['source'] }); setNotice('');
      }}>
        <option value="" disabled>Scegli la provenienza</option>
        <option value="internal">Pratica 2026 presente nell’app</option>
        <option value="external">Atti di un Fondo gestito fuori dall’app</option>
      </select></label>
      {draft.source === 'internal' && <button type="button" className="underline" onClick={recover}>Recupera dati 2026 mancanti</button>}
      {notice && <p role="status">{notice}</p>}
      {draft.source && <>
        <div className="grid gap-3 md:grid-cols-2">
          {money('stableAmount', 'Parte stabile proposta (€)')}
          <label>Area contrattuale del verbale<select className={inputStyle} value={draft.area ?? ''} onChange={e => edit({ area: e.target.value as FundOpening2027['area'] || undefined })}>
            <option value="">Da acquisire</option><option value="employees">Personale non dirigente</option><option value="management">Personale dirigente</option>
          </select></label>
          <label>Esito del verbale<select className={inputStyle} value={draft.outcome ?? ''} onChange={e => edit({ outcome: e.target.value as FundOpening2027['outcome'] || undefined })}>
            <option value="">Da acquisire</option><option value="favorable">Favorevole</option><option value="conditional">Favorevole con condizioni</option>
            <option value="unfavorable">Sfavorevole</option><option value="other">Altro esito da verificare</option>
          </select></label>
          {textField('conditions', 'Condizioni del revisore e riscontri ottenuti')}
        </div>
        <label className="flex items-start gap-2"><input type="checkbox" checked={draft.actsVerified === true}
          onChange={event => edit({ actsVerified: event.target.checked })} />
          Ho verificato la stabile sugli atti 2026 e sul verbale del revisore</label>
        {draft.area === 'management' && <p role="alert">Questo verbale riguarda il personale dirigente. Per completare il riscontro, acquisisci il parere sul Fondo del personale non dirigente. Puoi proseguire in bozza.</p>}
        {draft.stableAmount != null && <p>Per correggere la base già riportata, usa «Rettifica documentata della stabile riportata» nel raccordo 2026–2027.</p>}
        <CompartmentOpening2027Section draft={draft} onChange={edit} />
        {draft.missingEvidence?.trim() && <p className="text-sm text-amber-900">Promemoria per la firma · {draft.missingEvidence}</p>}
        <details className="space-y-2 rounded border p-3">
          <summary className="cursor-pointer font-semibold">Estremi atti 2026 (facoltativi in bozza)</summary>
          {reference('determination', 'Determina o atto di costituzione vigente')}
          {reference('schedule', 'Prospetto della stabile · pagina e riga')}
          {reference('review', 'Verbale del revisore')}
          {reference('previousAct', 'Eventuale atto precedente sostituito')}
          <DocumentReference2027 label="Atto 2026 · allegato, pagina e riga" value={draft.compartment60?.actSource}
            onChange={value => edit({ compartment60: { originalBase: draft.stableAmount, ...draft.compartment60, actSource: value } })} />
          <DocumentReference2027 label="Fonte della quadratura della stabile 2026" value={draft.compartment60?.stockSource}
            onChange={value => edit({ compartment60: { originalBase: draft.stableAmount, ...draft.compartment60, stockSource: value } })} />
          <DocumentReference2027 label="Fonte del prospetto del personale" value={draft.compartment60?.rosterSource}
            onChange={value => edit({ compartment60: { originalBase: draft.stableAmount, ...draft.compartment60, rosterSource: value } })} />
          {textField('missingEvidence', 'Atti ancora necessari per la parte stabile')}
          {textField('fundNotes', 'Rilievi su costituzione e parte variabile')}
          {textField('limitNotes', 'Rilievi sul prospetto del limite')}
        </details>
        <details><summary>Altri dati dei prospetti 2026</summary><div className="grid gap-3 mt-2 md:grid-cols-2">
          {money('fundTotal', 'Totale del Fondo costituito (€)')}
          {money('limitAmount', 'Trattamento accessorio soggetto a verifica (€)')}
        </div></details>
        {missing.length > 0 && <div className="space-y-2">
          <p className="font-semibold">Riscontri da completare per confermare la parte stabile</p>
          <ul className="list-disc pl-5">{missing.map((item, index) => <li key={index}>{item}</li>)}</ul>
          {!draft.actsVerified && <p>Se hai già verificato la stabile sugli atti 2026 e sul verbale del revisore, spunta la casella qui sopra. Puoi registrare gli estremi documentali quando ti servono.</p>}
        </div>}
        <button type="button" className="rounded bg-red-700 text-white px-3 py-2 disabled:opacity-50" disabled={!!missing.length || !!moneyErrors.length || draft.confirmed}
          onClick={() => onChange({ ...draft, confirmed: true })}>Conferma la parte stabile</button>
        {missing.length > 0 && <p>Per proseguire con i dati disponibili, usa Salva Bozza e Continua al quadro storico 2016.</p>}
      </>}
    </fieldset>
  </Card>;
}
