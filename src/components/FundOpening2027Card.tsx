import React, { useContext, useEffect, useRef, useState } from 'react';
import { CompartmentOpening2027Section } from './CompartmentOpening2027Section';
import { fund2027Input, fund2027LinkBtn, fund2027PrimaryBtn } from './fund2027Appearance';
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

const inputStyle = fund2027Input;
export function FundOpening2027Card({ draft, disabled, onChange, readPrevious, children }: Props) {
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [userToggledActs, setUserToggledActs] = useState<boolean | null>(null);
  const active = useRef(false);
  const initialBase = useRef(draft.stableAmount);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const moneyErrors = useContext(MonetaryDraftIssuesContext);
  const missing = openingRequirements(draft);
  const hasAnyActRef = Boolean(
    draft.determination?.trim() ||
    draft.schedule?.trim() ||
    draft.review?.trim() ||
    draft.previousAct?.trim() ||
    draft.compartment60?.actSource?.trim() ||
    draft.compartment60?.stockSource?.trim() ||
    draft.compartment60?.rosterSource?.trim() ||
    draft.missingEvidence?.trim() ||
    draft.fundNotes?.trim() ||
    draft.limitNotes?.trim()
  );
  const actsVisible = userToggledActs ?? hasAnyActRef;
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
  return <section className="rounded-[8px] border border-slate-200 bg-white p-5 text-[13.5px] text-slate-900">
    <header className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-[15px] font-semibold text-slate-900">Parte stabile certificata 2026</h3>
        <span className="text-[13px] font-medium text-slate-600 fp-tabular" data-testid="opening-2027-summary" aria-live="polite">
          {draft.stableAmount == null ? 'Importo da inserire' : formatCurrency(draft.stableAmount) + (confirmed ? ' · Confermata' : ' · In bozza')}
        </span>
      </div>
      <button type="button" className={fund2027LinkBtn}
        onClick={() => focusArt23Source('quadro-storico-2016')}>Continua al quadro storico 2016</button>
    </header>
    {draft.conditions?.trim() && <p className="mb-3 text-xs text-amber-900">
      Condizioni del revisore · {draft.conditions.trim()}</p>}
    <fieldset disabled={disabled || loading} className="space-y-4 text-[13.5px]">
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
          {money('stableAmount', 'Parte stabile certificata 2026 (€)')}
        </div>
        <label className="flex items-start gap-2 cursor-pointer"><input type="checkbox"
          className="mt-0.5 rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
          checked={draft.actsVerified === true}
          onChange={event => edit({
            actsVerified: event.target.checked,
            area: 'employees',
            outcome: event.target.checked ? 'favorable' : undefined,
          })} />
          <span>Ho verificato che la parte stabile 2026 inserita è certificata dall’Organo di revisione</span></label>
        {draft.area === 'management' && <p role="alert">Questo verbale riguarda il personale dirigente. Per completare il riscontro, acquisisci il parere sul Fondo del personale non dirigente. Puoi proseguire in bozza.</p>}
        {draft.stableAmount != null && (initialBase.current != null || draft.confirmed || draft.compartment60?.originalBase != null) && (
          <p className="text-xs text-slate-600">
            La base 2026 è bloccata: per correggerla con tracciatura, usa l’opzione di rettifica nel raccordo 2026–2027 qui sotto.
          </p>
        )}
        <CompartmentOpening2027Section draft={draft} onChange={edit} />
        {draft.missingEvidence?.trim() && <p className="text-sm text-amber-900">Promemoria per la firma · {draft.missingEvidence}</p>}
        <div className="pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
              checked={actsVisible}
              onChange={event => setUserToggledActs(event.target.checked)}
            />
            <span>Vuoi introdurre gli estremi degli atti 2026?</span>
            <span className="text-slate-400">(facoltativo)</span>
          </label>
          {actsVisible && (
            <div className="mt-3 space-y-2 rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-3">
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
            </div>
          )}
        </div>
        {missing.length > 0 && <div className="space-y-2">
          <p className="font-semibold">Riscontri da completare per confermare la parte stabile</p>
          <ul className="list-disc pl-5">{missing.map((item, index) => <li key={index}>{item}</li>)}</ul>
          {!draft.actsVerified && <p>Se hai già verificato che la parte stabile 2026 è certificata dall’Organo di revisione, spunta la casella qui sopra. Puoi registrare gli estremi documentali quando ti servono.</p>}
        </div>}
        <button type="button" className={fund2027PrimaryBtn} disabled={!!missing.length || !!moneyErrors.length || draft.confirmed}
          onClick={() => onChange({ ...draft, confirmed: true })}>Conferma la parte stabile</button>
        {missing.length > 0 && <p>Per proseguire con i dati disponibili, usa Salva Bozza e Continua al quadro storico 2016.</p>}
      </>}
    </fieldset>
  </section>;
}
