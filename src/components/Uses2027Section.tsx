import { DocumentReference2027 } from './DocumentReference2027';
import { fund2027Surface, fund2027Panel } from './fund2027Appearance';
import { useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope, type FundData } from '../domain';
import { allowanceTable, type AllowanceArea, type FixedCohort, type FixedUse, type FixedUseEvidence2027, type UsableResidue2027, type Uses2027 } from '../domain/uses2027';
import { loadAnnualSnapshot } from '../application/snapshots/snapshotWorkflow';
import { SupabaseStateRepository } from '../infrastructure/persistence/SupabaseStateRepository';
import { constitutionAdoptionLabel, fixedAmountPatch, readFixedAmounts, resolveUses2027 } from '../logic/distribution/uses2027';
import { focusArt23Source, returnToArt23 } from './art23Navigation';
import { MonetaryInput } from './shared/MonetaryInput';
import { formatCurrency } from '../utils/formatters';

const input = 'mt-1 block w-full rounded border p-2 text-sm text-slate-900 bg-white';
const link = 'font-semibold text-sm text-red-800 underline';
const btn = 'rounded bg-red-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const block = 'space-y-3 rounded border p-3';
const path = 'annualData.utilizzi2027.';
const money = (value?: number | null) => value == null ? 'Da acquisire' : formatCurrency(value);
const local = (id: string, label: string) => <button type="button" className={link} onClick={() => focusArt23Source(id)}>{label}</button>;
const legacyPaths = {
  progression: 'u_diffProgressioniStoriche', allowance: 'u_indennitaComparto',
  nursery: 'u_incrIndennitaEducatori.stanziate', formerVIII: 'u_indennitaEx8QF.stanziate',
  school: 'u_incrIndennitaScolastico.stanziate',
} as const;

export function Uses2027Section() {
  const { state, dispatch, saveState, setScopeAndTab, performLocalCalculation } = useAppContext();
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const [history, setHistory] = useState<ReturnType<typeof readFixedAmounts>>();
  const { fundData: fund, calculationResult } = state;
  const { annualData: annual, distribuzioneRisorseData: distribution } = fund;
  const data = annual.utilizzi2027 ?? {};
  const view = resolveUses2027(annual, distribution, calculationResult, fund.personaleServizio?.dettagli);
  const needsCalculation = !calculationResult || calculationResult.compliance.art23c2?.status === 'STALE';
  const editable = fund.metadata?.snapshotStatus === 'OPEN' && !saving;
  const report = annual.aperturaFondo2027;
  const update = (patch: Partial<Uses2027>) => dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { utilizzi2027: { ...data, ...patch } } });
  const editFixed = (kind: FixedUse, patch: Partial<FixedUseEvidence2027>) => update({ fixed: { ...data.fixed, [kind]: { ...data.fixed?.[kind], ...patch } } });
  const openFund = (id: string) => {
    returnToArt23(state.hydratedSnapshotKey!, id);
    void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
  };
  const text = (label: string, value: string | undefined, edit: (value: string) => void) =>
    <label>{label}<input className={input} value={value ?? ''} placeholder="Da acquisire" onChange={event => edit(event.target.value)} /></label>;
  const doc = (label: string, value: string | undefined, edit: (value: string) => void) =>
    <DocumentReference2027 label={label} value={value} onChange={edit} />;
  const amount = (label: string, value: number | undefined, policy: string, edit: (value?: number) => void) =>
    <label>{label}<MonetaryInput className={input} monetaryPath={policy} acceptLocaleDecimal value={value ?? ''} placeholder="Da acquisire"
      onChange={event => edit(event.target.value === '' ? undefined : Number(event.target.value))} /></label>;
  const number = (label: string, value: number | undefined, max: number, step: string, edit: (value?: number) => void) =>
    <label>{label}<input className={input} type="number" step={step} min="0" max={max} value={value ?? ''} placeholder="Da acquisire"
      onChange={event => edit(event.target.value === '' ? undefined : Number(event.target.value))} /></label>;

  async function read2026() {
    const entity = state.currentEntity;
    if (!entity || !state.currentUser) return;
    setReading(true);
    try {
      const loaded = await loadAnnualSnapshot({ stateRepository: new SupabaseStateRepository() }, state.currentUser, entity.id, 2026);
      if (!loaded.success) throw new Error(loaded.error);
      if (!loaded.snapshot) {
        setNotice('Pratica 2026 assente. Acquisisci i prospetti del servizio personale.');
        return;
      }
      if (loaded.snapshot.year !== 2026 || loaded.snapshot.entityId !== entity.id) throw new Error('Contesto storico incoerente.');
      const previous = loaded.snapshot.fundData as FundData;
      setHistory(readFixedAmounts(previous.distribuzioneRisorseData ?? {}));
      setNotice('Pratica 2026 consultata in sola lettura.');
    } catch { setNotice('Lettura della pratica 2026 non riuscita. Puoi usare gli atti disponibili.'); }
    finally { setReading(false); }
  }
  function importPrevious(kind: FixedUse) {
    const value = history?.[kind];
    if (value == null || readFixedAmounts(distribution)[kind] != null) return;
    dispatch({ type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA', payload: fixedAmountPatch(distribution, kind, value) });
    editFixed(kind, { mode: 'document', source: 'Pratica 2026 dello stesso ente · Distribuzione', period: '2026', imported: true });
  }
  async function save() {
    setSaving(true);
    setNotice('');
    try {
      const result = await saveState();
      if (result.success && needsCalculation) await performLocalCalculation();
      setNotice(result.success ? 'Disponibilità salvate nella pratica 2027.' : result.error ?? 'Salvataggio da verificare.');
    } finally { setSaving(false); }
  }
  function renderCohort(kind: FixedUse, row: FixedCohort, index: number, cohorts: FixedCohort[]) {
    const replace = (patch: Partial<FixedCohort>) =>
      editFixed(kind, { cohorts: cohorts.map(item => item.id === row.id ? { ...item, ...patch } : item) });
    return <fieldset key={row.id} className={block} data-testid={'uses-cohort-' + kind}>
      <legend>Gruppo {index + 1}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {kind === 'allowance' && <label>Area di inquadramento<select className={input} value={row.area ?? ''}
          onChange={event => replace({ area: (event.target.value || undefined) as AllowanceArea | undefined })}>
          <option value="">Da acquisire</option>{Object.entries(allowanceTable).map(([id, rate]) => <option value={id} key={id}>{rate.label}</option>)}
        </select></label>}
        {number('Unità interessate', row.units, 1000000, '1', units => replace({ units }))}
        {number('Percentuale di lavoro', row.percent, 100, '0.01', percent => replace({ percent }))}
        {kind === 'allowance' ? <>
          {number('Mesi di spettanza gennaio–giugno', row.firstMonths, 6, '0.01', firstMonths => replace({ firstMonths }))}
          {number('Mesi di spettanza luglio–dicembre', row.secondMonths, 6, '0.01', secondMonths => replace({ secondMonths }))}
          {row.area && <p>Tabella C · {money(allowanceTable[row.area].ordinary)} mensili di base e {money(allowanceTable[row.area].increment)} da luglio.</p>}
        </> : <>
          {number('Mesi di spettanza', row.months, 12, '0.01', months => replace({ months }))}
          {amount('Importo mensile unitario a carico del Fondo', row.fundMonthly, path + 'fixed.' + kind + '.cohorts.' + index + '.fundMonthly',
            fundMonthly => replace({ fundMonthly }))}
        </>}
      </div>
      <button type="button" className={link} onClick={() => editFixed(kind, { cohorts: cohorts.filter(item => item.id !== row.id) })}>Rimuovi gruppo</button>
    </fieldset>;
  }
  return <section id="disponibilita-contrattazione-2027" className={"space-y-4 " + fund2027Surface}>
    <h3 className="text-xl font-bold">Risorse disponibili per la contrattazione 2027</h3>
    <div className="flex flex-wrap gap-3">
      {needsCalculation && <button type="button" className={link} disabled={state.isLoading}
        onClick={() => void performLocalCalculation()}>Ricalcola il Fondo</button>}
      {local('prospetto-utilizzo-2027', 'Apri il prospetto di utilizzo 2027')}
      <button type="button" className={link} onClick={() => openFund('prospetto-costituzione-2027')}>Torna al prospetto di costituzione</button>
      <button type="button" className={link} onClick={() => openFund('verifica-art23-2027')}>Apri la verifica complessiva del limite</button>
    </div>
    <div id="riepilogo-disponibilita-2027" tabIndex={-1} className={"grid gap-2 sm:grid-cols-2 " + fund2027Panel} aria-live="polite">
      <strong className="sm:col-span-2" data-testid="uses-status">{view.issues.length ? 'Disponibilità in simulazione · riscontri da completare' : 'Disponibilità documentata'}</strong>
      <p>Fondo dopo le decurtazioni <strong data-testid="uses-fund-total">{money(view.total)}</strong> · {view.constituted ? 'Fondo costituito' : 'Costituzione in bozza'}</p>
      <p>Stato di adozione dell’atto · {constitutionAdoptionLabel(fund.annualData)}</p>
      <p>Composizione netta · stabile {money(view.stable)} · variabile {money(view.variable)}</p>
      <p>Oneri fissi già spettanti {view.rows.some(row => row.issues.length) && '(subtotale) '}<strong data-testid="uses-fixed">{money(view.fixed)}</strong></p>
      <p>Somme liberate nell’onere 2027 <strong data-testid="uses-released">{money(view.released)}</strong></p>
      <p>Residui riutilizzabili <strong data-testid="uses-residual">{money(view.residueTotal)}</strong></p>
      <p>Totale disponibile per gli utilizzi <strong data-testid="uses-available">{money(view.available)}</strong></p>
      <p>Disponibilità con destinazione vincolata <strong data-testid="uses-restricted">{money(view.restricted)}</strong></p>
      <p>Residuo da ripartire <strong data-testid="uses-free">{money(view.free)}</strong></p>
      <p className="sm:col-span-2">Composizione del residuo da ripartire · stabile {money(view.stableFree)} · variabile {money(view.variableFree)} · residui pregressi {money(view.residueFree)}.</p>
      {!!view.stableGap && <p className="font-semibold text-red-800 sm:col-span-2" data-testid="uses-stable-gap">Oneri fissi scoperti sulla stabile {money(view.stableGap)}. Verifica gli oneri e la composizione del Fondo.</p>}
    </div>
    {view.issues.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-amber-900">
      {view.issues.map((issue, index) => <li key={issue.source + index}><strong>{issue.title}.</strong> {issue.message}{' '}
        {issue.source === 'prospetto-costituzione-2027'
          ? <button type="button" className={link} onClick={() => openFund(issue.source)}>Apri costituzione</button>
          : local(issue.source, 'Apri la scheda')}</li>)}
    </ul>}
    {(report?.conditions || report?.missingEvidence) && <p>Riscontri 2026 · {report.conditions} {report.missingEvidence}</p>}
    <fieldset disabled={!editable} className="space-y-3">
      <legend className="sr-only">Oneri, somme liberate e residui</legend>
      <button type="button" className={link} onClick={read2026} disabled={reading}>Consulta gli oneri della pratica 2026</button>
      <p className="text-sm">I dati del 2026 hanno valore di riferimento. Prima della conferma acquisisci i prospetti di competenza 2027.</p>
      {view.rows.map(row => {
        const { kind } = row;
        const e = data.fixed?.[kind] ?? {};
        const cohorts = e.cohorts ?? [];
        const p = path + 'fixed.' + kind;
        return <details key={kind} id={'fixed-' + kind} className={block} data-testid={'uses-fixed-' + kind}>
          <summary className="cursor-pointer font-semibold">{row.title} · 2027 · a carico del Fondo {money(row.effective)}</summary>
          {history && <p>Pratica 2026 · {money(history[kind])}{history[kind] != null && row.document == null && <>
            {' '}<button type="button" className={link} onClick={() => importPrevious(kind)}>Riprendi come riferimento in bozza</button></>}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            <label>Dato usato nel prospetto<select className={input} value={e.mode ?? ''}
              onChange={event => editFixed(kind, { mode: (event.target.value || undefined) as FixedUseEvidence2027['mode'] })}>
              <option value="">Da acquisire</option><option value="document">Totale documentato</option><option value="aggregate">Calcolo aggregato</option>
              {(kind === 'allowance' || kind === 'progression') && <option value="personnel">Calcolo da Personale in servizio</option>}
              <option value="notApplicable">Inapplicabilità attestata</option>
            </select></label>
            {doc('Fonte del servizio personale', e.source, source => editFixed(kind, { source }))}
            {text('Periodo di competenza', e.period, period => editFixed(kind, { period }))}
            {amount('Quota a bilancio, separata dal Fondo', e.budget, p + '.budget', budget => editFixed(kind, { budget }))}
            {amount('Importo documentato a carico del Fondo', row.document, 'distribuzioneRisorseData.' + legacyPaths[kind], value => {
              dispatch({ type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA', payload: fixedAmountPatch(distribution, kind, value) });
              editFixed(kind, { imported: false });
            })}
            {e.imported && <label className="flex gap-2"><input type="checkbox" checked={false}
              onChange={event => { if (event.target.checked) editFixed(kind, { imported: false }); }} /> Prospetto aggiornato al 2027 verificato</label>}
            {kind === 'allowance' && <label>Il totale documentato comprende l’incremento di luglio
              <select className={input} value={e.includesIncrement == null ? '' : String(e.includesIncrement)}
                onChange={event => editFixed(kind, { includesIncrement: event.target.value === '' ? undefined : event.target.value === 'true' })}>
                <option value="">Da verificare</option><option value="true">Sì, incremento già compreso</option><option value="false">No, solo quota preesistente</option>
              </select>
            </label>}
          </div>
          {(kind === 'allowance' || kind === 'progression') && <p>
            Calcolo dall’elenco 2027 <strong>{row.personnelIssues.length ? 'Da completare' : money(row.personnelAmount)}</strong>.{' '}
            <button type="button" className={link} onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'personale')}>Apri Personale in servizio</button>
          </p>}
          {e.mode === 'personnel' && row.personnelIssues.map(issue => <p key={issue} className="text-sm text-amber-900">{issue}</p>)}
          {kind === 'school' && <p>Qualifica la voce e indica la fonte 2027 prima di usarla. Se il costo è già nel totale degli educatori, evita di imputarlo una seconda volta.</p>}
          {kind === 'allowance' && <>
            <div className={"grid gap-2 sm:grid-cols-2 " + fund2027Panel} data-testid="uses-allowance-summary">
              <p className="sm:col-span-2">La quota residua a carico del Fondo usa la colonna 4 della tabella C del CCNL 23 febbraio 2026. L’incremento di luglio si calcola per le spettanze 2027. {' '}
                <button type="button" className={link} onClick={() => openFund('conglobamento-apertura-2027')}>Consulta lo scorporo già recepito nel 2026</button></p>
              <p>Gennaio–giugno <strong data-testid="allowance-first">{money(view.allowance.complete ? view.allowance.first : undefined)}</strong></p>
              <p>Luglio–dicembre <strong data-testid="allowance-second">{money(view.allowance.complete ? view.allowance.second : undefined)}</strong></p>
              <p>Incremento luglio–dicembre <strong data-testid="allowance-increment">{money(view.allowance.complete ? view.allowance.increment : undefined)}</strong></p>
              <p>Previsione annua <strong data-testid="allowance-year">{money(view.allowance.complete ? view.allowance.annual : undefined)}</strong></p>
              <p>Risorse prioritarie lett. b) o c) <strong>{money(view.allowance.priorityAvailable)}</strong></p>
              <p>Quota prioritaria assorbita {view.allowance.incrementEstimated && '(stima) '}<strong>{money(view.allowance.priorityUsed)}</strong>.</p>
              {view.allowance.priorityUsed != null && <p>Incremento da coprire con altre risorse stabili <strong>{money(Math.max(0, view.allowance.increment - view.allowance.priorityUsed))}</strong>.</p>}
              {view.allowance.incrementEstimated && <p className="sm:col-span-2 text-amber-900">Incremento stimato. {view.allowance.needed ? 'Per applicarlo al Comune acquisisci il decreto di riparto ex art. 43 e verifica la quota b).' : 'Verifica l’ente e il finanziamento prioritario nelle risorse stabili.'}</p>}
            </div>
            {view.allowance.needed && doc('Estremi del decreto di riparto ex art. 43', data.decree, decree => update({ decree }))}
            <button type="button" className={link} onClick={() => openFund(view.allowance.needed ? 'stabile-lettera-b' : 'stabile-lettera-c')}>Apri la risorsa stabile prioritaria</button>
            <p className="text-sm">Per assunzioni, cessazioni o cambi d’orario separa i periodi in gruppi con le mensilità spettanti risultanti dai paghe.</p>
          </>}
          {cohorts.map((group, index) => renderCohort(kind, group, index, cohorts))}
          <button type="button" className={link} onClick={() => editFixed(kind, { cohorts: [...cohorts, { id: crypto.randomUUID(), percent: 100 }] })}>Aggiungi gruppo</button>
          <p>Riscontro · totale documentato {money(row.document)} · calcolo aggregato {money(row.aggregate)}
            {row.difference != null && ' · differenza a perimetro omogeneo ' + money(row.difference)} · base scelta {row.mode === 'personnel' ? 'elenco del personale 2027' : row.mode === 'aggregate' ? 'calcolo aggregato' : row.mode === 'document' ? 'prospetto documentato' : row.mode === 'notApplicable' ? 'inapplicabilità attestata' : 'da acquisire'}.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {amount('Somma liberata per eventi 2026', e.releaseAmount, p + '.releaseAmount', releaseAmount => editFixed(kind, { releaseAmount }))}
            {doc('Prospetto cessazioni o passaggi 2026', e.releaseSource, releaseSource => editFixed(kind, { releaseSource }))}
            <label>Evento del 2026<select className={input} value={e.releaseCause ?? ''} onChange={event =>
              editFixed(kind, { releaseCause: (event.target.value || undefined) as FixedUseEvidence2027['releaseCause'] })}>
              <option value="">Da individuare</option><option value="cessation">Cessazione</option><option value="higherArea">Acquisizione di area superiore</option><option value="both">Entrambe, da prospetto</option>
            </select></label>
            <label>L’onere riportato<select className={input} value={e.releaseMode ?? ''} onChange={event =>
              editFixed(kind, { releaseMode: (event.target.value || undefined) as FixedUseEvidence2027['releaseMode'] })}>
              <option value="">Da verificare</option><option value="before">È precedente agli eventi, applica lo sgravio</option>
              <option value="after">È già aggiornato, mostra lo sgravio</option>
            </select></label>
          </div>
          {row.released > 0 && <p>Somma liberata {money(row.released)} · {e.releaseMode === 'after' ? 'già recepita nel prospetto' : 'sottratta una volta dall’onere pregresso'}.</p>}
          {local('riepilogo-disponibilita-2027', 'Torna al riepilogo delle disponibilità')}
        </details>;
      })}
      <section id="uses-residues-2027" tabIndex={-1} className={block}>
        <h4 className="font-semibold">Residui contabili di Fondi precedenti</h4>
        <p>Registra la quota residua riutilizzabile ai sensi dell’art. 38. Le economie dello straordinario fanno già parte della costituzione 2027.</p>
        {doc('Attestazione contabile sulle disponibilità o sulla loro assenza', data.residuesReview, residuesReview => update({ residuesReview }))}
        {view.residues.map((row, index) => {
          const edit = (patch: Partial<UsableResidue2027>) => update({ residues: data.residues?.map(item => item.id === row.id ? { ...item, ...patch } : item) });
          return <fieldset key={row.id} id={'uses-residue-' + row.id} tabIndex={-1} className={block} data-testid="uses-residue">
            <legend>Residuo {index + 1}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {number('Esercizio di provenienza', row.year, 2026, '1', year => edit({ year }))}
              {amount('Importo ancora utilizzabile', row.amount, path + 'residues.' + index + '.amount', value => edit({ amount: value }))}
              {doc('Riscontro contabile', row.act, act => edit({ act }))}
              {doc('Riferimento univoco a capitolo e riga', row.reference, reference => edit({ reference }))}
              <label>Provenienza<select className={input} value={row.origin ?? ''} onChange={event =>
                edit({ origin: (event.target.value || undefined) as UsableResidue2027['origin'] })}>
                <option value="">Da acquisire</option><option value="STABLE">Stabile di un Fondo precedente</option><option value="VARIABLE">Variabile di un Fondo precedente</option>
              </select></label>
              {text('Eventuale vincolo di destinazione', row.restriction, restriction => edit({ restriction }))}
            </div>
            {row.issue && <p className="text-amber-900">{row.issue}</p>}
            <button type="button" className={link} onClick={() => update({ residues: data.residues?.filter(item => item.id !== row.id) })}>Rimuovi residuo</button>
          </fieldset>;
        })}
        <button type="button" className={link} onClick={() => update({ residues: [...data.residues ?? [], { id: crypto.randomUUID() }] })}>Aggiungi residuo documentato</button>
      </section>
      {!!view.restrictions.length && <section className={block}>
        <h4 className="font-semibold">Vincoli di destinazione dalla costituzione</h4>
        {view.restrictions.map(row => <p key={row.id}>{money(row.amount)} · {row.destination} · {row.component === 'STABLE' ? 'stabile' : 'variabile'} ·
          {' '}{row.classification === 'EXCLUDED' ? 'esclusa dal limite' : 'rilevante per il limite'}. {row.act}{' '}
          <button type="button" className={link} onClick={() => openFund(row.id.startsWith('ART37_VAR:') ? 'risorsa-' + row.id.split(':')[1] : 'prospetto-costituzione-2027')}>Apri la fonte</button></p>)}
      </section>}
      <button type="button" className={btn} onClick={save}>Salva risorse disponibili</button>
      {notice && <p role="status">{notice}</p>}
    </fieldset>
  </section>;
}
