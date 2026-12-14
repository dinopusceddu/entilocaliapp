import { DocumentReference2027 } from './DocumentReference2027';
import { useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope } from '../domain';
import { allocationInstitutes, allocationKeys, performanceInstitutes, type Allocation2027, type AllocationInstitute, type AllocationRow2027 } from '../domain/allocation2027';
import { projectVacationAllowance2027, resolveAllocation2027, type AllocationSource } from '../logic/distribution/allocation2027';
import { focusArt23Source, returnToArt23 } from './art23Navigation';
import { MonetaryInput } from './shared/MonetaryInput';
import { formatCurrency } from '../utils/formatters';
import { projectPerformancePlan2027 } from '../logic/distribution/performancePlan2027';

const block = 'space-y-3 rounded-xl border border-slate-200 p-4';
const control = 'mt-1 block w-full rounded border border-slate-300 bg-white p-2 text-sm text-slate-900';
const link = 'font-semibold text-red-800 underline';
const primary = 'rounded bg-red-800 px-3 py-2 font-semibold text-white disabled:opacity-50';
const money = (cents?: number) => formatCurrency(cents == null ? undefined : cents / 100, 'Da acquisire');
const target = (id: string) => 'riparto-' + id;
const titleOf = (kind?: AllocationInstitute) => kind ? allocationInstitutes[kind].title : 'Istituto da indicare';
const jump = (id: string, label: string) =>
  <button type="button" className={link} onClick={() => focusArt23Source(id)}>{label}</button>;
const generatedPerformance = ['individual', 'organisational', 'individualPremium'] as const;
const performanceId = (kind: typeof generatedPerformance[number]) => 'proposta-performance-2027:' + kind;

export function Allocation2027Section({ legacyLabels }: { legacyLabels: Record<string, string> }) {
  const { state, dispatch, saveState, setScopeAndTab } = useAppContext();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [performancePool, setPerformancePool] = useState<number>();
  const fund = state.fundData;
  const draft = fund.annualData.riparto2027 ?? {};
  const view = resolveAllocation2027(fund, state.calculationResult);
  const { uses, proposal, agreed, closeout } = view;
  const canEdit = fund.metadata?.snapshotStatus === 'OPEN' && !saving;
  const rowCount = view.rows.filter(row => row.proposed != null || row.agreed != null).length;
  const issues = new Map<string, string[]>();
  for (const issue of view.issues) issues.set(issue.target, [...(issues.get(issue.target) ?? []), issue.message]);
  const persistedRows = () => draft.rows ?? view.rows.filter(row => !row.id.startsWith('vincolo:'));
  const update = (patch: Partial<Allocation2027>) => dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { riparto2027: { ...draft, ...patch } } });
  const edit = (row: AllocationRow2027, patch: Partial<AllocationRow2027>) =>
    update({ rows: [...persistedRows().filter(item => item.id !== row.id), { ...row, ...patch }]
      .sort((left, right) => (view.rows.findIndex(item => item.id === left.id) - view.rows.findIndex(item => item.id === right.id))) });
  const doc = (label: string, value: string | undefined, apply: (next: string) => void) =>
    <DocumentReference2027 label={label} value={value} onChange={apply} />;
  const numeric = (label: string, value: number | undefined, path: string, apply: (next?: number) => void) =>
    <label>{label}<MonetaryInput aria-label={label} className={control} monetaryPath={'annualData.riparto2027.' + path} acceptLocaleDecimal
      value={value ?? ''} placeholder="Da acquisire" onChange={event => apply(event.target.value === '' ? undefined : Number(event.target.value))} /></label>;
  const sourceLink = (source?: AllocationSource) => {
    if (!source) return null;
    if (source.id.startsWith('residue:')) return jump('uses-residue-' + source.id.slice(8), 'Apri il residuo');
    return <button type="button" className={link} onClick={() => openOrigin(source.id)}>Apri la fonte</button>;
  };
  function openOrigin(id: string) {
    const source = id === 'stable' || id === 'priority' ? 'risorse-stabili-2027'
      : id.startsWith('ART37_VAR:') ? 'risorsa-' + id.slice(10)
        : 'variabili-decurtazioni-2027';
    returnToArt23(state.hydratedSnapshotKey!, source);
    void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
  }
  async function save() {
    setSaving(true);
    setNotice('');
    try {
      const result = await saveState();
      setNotice(result.success ? 'Riparto salvato nella pratica 2027.' : result.error ?? 'Salvataggio da verificare.');
    } finally { setSaving(false); }
  }
  const complete = proposal.freeBalance === 0 && proposal.restrictions.every(item => !item.unassigned);
  const irregular = !!(proposal.performanceGap || proposal.majorityGap || view.issues.length);
  const proposedStatus = view.simulation ? 'Simulazione · fonti da completare'
    : irregular ? (complete ? 'Riparto quadrato con rilievi' : 'Proposta con rilievi')
      : complete ? 'Proposta quadrata e verificata' : 'Proposta parziale';
  const variablePerformance = view.rows.find(row => row.institute && performanceInstitutes.has(row.institute) && row.source === 'variable');
  const criteria = fund.distribuzioneRisorseData;
  const availablePerformance = uses.variableFree == null ? undefined : uses.variableFree - view.rows
    .filter(row => row.source === 'variable' && !generatedPerformance.some(kind => row.id === performanceId(kind)))
    .reduce((sum, row) => sum + Math.round((row.proposed ?? 0) * 100), 0) / 100;
  const performance = projectPerformancePlan2027({
    available: availablePerformance == null ? undefined : Math.round(availablePerformance * 100) / 100,
    total: performancePool,
    individual: criteria.criteri_percPerfIndividuale ?? 0, premium: criteria.criteri_percMaggiorazionePremio ?? 0,
    beneficiaries: criteria.criteri_percDipendentiBonus ?? 0,
    personnel: fund.personaleServizio?.dettagli.length || undefined,
    entityObjectives: !!criteria.art48_applicaObiettiviEnte, simulation: view.simulation,
  });
  const canReplacePerformance = !view.rows.some(row => generatedPerformance.some(kind => row.id === performanceId(kind))
    && (row.agreed != null || row.paid != null || row.savings != null));
  function applyPerformance() {
    if (!performance.proposal || !canReplacePerformance) return;
    const { individuale, organizzativa, maggiorazione } = performance.proposal;
    const amounts = [individuale, organizzativa, maggiorazione ?? 0];
    const adjusted = persistedRows().filter(row => !generatedPerformance.some(kind => row.id === performanceId(kind)));
    const generated = generatedPerformance.flatMap((kind, index) => {
      if (!amounts[index]) return [];
      const previous = persistedRows().find(row => row.id === performanceId(kind));
      return [{ ...previous, id: performanceId(kind), institute: kind, source: 'variable', proposed: amounts[index] }];
    });
    update({ rows: [...adjusted, ...generated] });
  }
  const review = (phase: typeof proposal, id: string) => (
    <div className="grid gap-3 md:grid-cols-2" data-testid={id}>
      {([
        { key: 'majority', title: 'Parte prevalente alle lettere a)–f)', value: phase.group, minimum: phase.majorityMinimum, gap: phase.majorityGap, jump: 'lettere' },
        { key: 'performance', title: 'Almeno il 30% alla performance', value: phase.performance, minimum: phase.performanceMinimum, gap: phase.performanceGap, jump: 'performance' },
      ]).map(check => <div key={check.key} className={'rounded-lg p-3 ' + (check.gap ? 'bg-amber-50 text-amber-950' : 'bg-slate-50')} data-testid={id + '-' + check.key}>
        <h4 className="font-semibold">{check.title}</h4>
        <p>Base {money(view.basis)} · destinati {money(check.value)} · minimo {money(check.minimum)}.</p>
        <p className="font-medium">{view.basis == null ? 'Verifica da completare'
          : view.basis === 0 ? 'Base zero documentata'
            : check.gap ? 'Mancano ' + money(check.gap) : 'Rispettato'}</p>
        {!!check.gap && jump(phase === proposal && check.jump === 'performance' && variablePerformance
        ? target(variablePerformance.id) : 'destinazioni-riparto-2027',
        check.jump === 'performance' ? 'Correggi le destinazioni alla performance' : 'Rivedi le destinazioni da a) a f)')}
      </div>)}
    </div>
  );

  return <section id="prospetto-utilizzo-2027" tabIndex={-1} className="space-y-4 rounded-2xl border bg-white p-5 text-slate-900">
    <h3 className="text-xl font-bold">Prospetto di utilizzo 2027</h3>
    <div className="flex flex-wrap gap-3">
      {jump('riepilogo-disponibilita-2027', 'Torna alle risorse disponibili per la contrattazione')}
      <button type="button" className={link} onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'reports')}>Apri Documenti del Fondo 2027</button>
    </div>
    <div id="riepilogo-riparto-2027" tabIndex={-1} className={block}>
      <strong data-testid="allocation-status">{proposedStatus}</strong>
      <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <div><dt>Disponibile per gli utilizzi</dt><dd className="font-semibold" data-testid="allocation-available">{money(uses.available == null ? undefined : Math.round(uses.available * 100))}</dd></div>
        <div><dt>Vincoli riservati</dt><dd className="font-semibold">{money(Math.round(uses.restricted * 100))}</dd></div>
        <div><dt>Libero da ripartire</dt><dd className="font-semibold">{money(uses.free == null ? undefined : Math.round(uses.free * 100))}</dd></div>
        <div><dt>Proposto sulle risorse libere</dt><dd className="font-semibold" data-testid="allocation-proposed">{money(proposal.unrestricted)}</dd></div>
        <div><dt>Proposta e vincoli riservati</dt><dd className="font-semibold" data-testid="allocation-reconciled">{money(proposal.reconciled)}</dd></div>
        <div><dt>{(proposal.freeBalance ?? 0) < 0 ? 'Eccedenza della proposta' : 'Saldo libero ancora da destinare'}</dt>
          <dd className="font-semibold" data-testid="allocation-balance">{money(proposal.freeBalance == null ? undefined : Math.abs(proposal.freeBalance))}</dd></div>
        <div><dt>Concordato</dt><dd className="font-semibold" data-testid="allocation-agreed">{money(view.hasAgreement ? agreed.allocated : undefined)}</dd></div>
        <div><dt>Liquidato registrato</dt><dd className="font-semibold" data-testid="allocation-paid">{money(view.rows.some(row => row.paid != null) ? view.paid : undefined)}</dd></div>
        <div><dt>Ancora da liquidare</dt><dd className="font-semibold" data-testid="allocation-outstanding">{money(view.hasAgreement ? view.outstanding : undefined)}</dd></div>
      </dl>
      <p className="text-sm">Disponibile libero per fonte · stabile {money(uses.stableFree == null ? undefined : Math.round(uses.stableFree * 100))} · variabile {money(uses.variableFree == null ? undefined : Math.round(uses.variableFree * 100))} · residui {money(Math.round(uses.residueFree * 100))}.</p>
      {view.simulation && <p>Completa la costituzione e i riscontri sulle disponibilità prima di qualificare il riparto. {jump('riepilogo-disponibilita-2027', 'Verifica le disponibilità')}</p>}
      {proposal.restrictions.some(item => item.unassigned) && <p className="text-amber-900">Quote vincolate ancora da attribuire {money(proposal.restrictions.reduce((sum, item) => sum + item.unassigned, 0))}.</p>}
      {view.hasAgreement && <p>{draft.agreement && 'Estremi dell’accordo · ' + draft.agreement + '.'} Le modifiche alla proposta lasciano visibili gli importi concordati e liquidati.</p>}
    </div>
    <div className={block}>
      <h4 className="font-semibold">Art. 38, comma 3 · Base variabile e controlli della proposta</h4>
      <p>Variabile corrente libera dal passo 13 {money(uses.variableFree == null ? undefined : Math.round(uses.variableFree * 100))}.
        {' '}Variabile corrente vincolata {money(Math.round(uses.restrictedVariable * 100))}. Esclusioni specifiche {money(view.excluded)}.</p>
      <p>Base pertinente {money(view.basis)}{view.basis == null && ' · Subtotale noto ' + money(view.knownBase)}. Le risorse pregresse riutilizzabili sono esposte tra i residui.</p>
      {view.basis == null && <p>Completa il perimetro delle variabili e collega le decurtazioni alle voci interessate. <button type="button" className={link} onClick={() => openOrigin('variable')}>Apri risorse variabili e decurtazioni</button></p>}
      {review(proposal, 'allocation-check')}
      <details>
        <summary className="cursor-pointer">Voci comprese ed escluse dalla base variabile</summary>
        <ul className="mt-2 space-y-2 text-sm">
          {view.basisRows.map(row => <li key={row.id}><strong>{row.title}</strong> · {money(row.net)} al netto delle riduzioni · {row.exclusion ?? 'Compresa nella base'}.
            {' '}{row.act} <button type="button" className={link} onClick={() => openOrigin(row.id)}>Apri la fonte</button></li>)}
          {!!view.unidentifiedCuts.length && <li>Decurtazioni generali senza collegamento alla singola risorsa. Verifica l’imputazione se sono presenti quote contrattualmente escluse.</li>}
        </ul>
      </details>
      {view.hasAgreement && <details><summary className="cursor-pointer">Controlli sul riparto concordato</summary>{review(agreed, 'allocation-agreed-check')}</details>}
    </div>
    <fieldset disabled={!canEdit} className="space-y-4">
      <legend className="sr-only">Istituti, contratto e liquidazioni</legend>
      <details className={block}>
        <summary className="cursor-pointer font-semibold">Simula la proposta di riparto della performance</summary>
        <p>Capienza variabile dopo le altre proposte {money(availablePerformance == null ? undefined : Math.round(availablePerformance * 100))}. Dipendenti nell’elenco {fund.personaleServizio?.dettagli.length || 'da acquisire'}.</p>
        <label>Importo variabile da destinare alla performance<input type="number" min="0" step="0.01" value={performancePool ?? ''} className={control}
          onChange={event => setPerformancePool(event.target.value === '' ? undefined : event.target.valueAsNumber)} /></label>
        {([
          ['criteri_percPerfIndividuale', 'Percentuale di performance individuale'],
          ['criteri_percMaggiorazionePremio', 'Percentuale di maggiorazione'],
          ['criteri_percDipendentiBonus', 'Percentuale di beneficiari della maggiorazione'],
        ] as const).map(([field, label]) => <label key={field}>{label}<input type="number" min="0" max="100" step="0.01" className={control} value={criteria[field] ?? ''}
          onChange={event => {
            const value = event.target.valueAsNumber;
            if (event.target.value === '' || (Number.isFinite(value) && value >= 0 && value <= 100))
              dispatch({ type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA', payload: { [field]: event.target.value === '' ? undefined : value } });
          }} /></label>)}
        <label className="flex items-center gap-2"><input type="checkbox" checked={!!criteria.art48_applicaObiettiviEnte}
          onChange={event => dispatch({ type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA', payload: { art48_applicaObiettiviEnte: event.target.checked } })} /> Applica il criterio degli obiettivi dell’ente per la maggiorazione</label>
        {performance.proposal ? <p aria-live="polite">Individuale {money(Math.round(performance.proposal.individuale * 100))} · organizzativa {money(Math.round(performance.proposal.organizzativa * 100))}
          {' · '}maggiorazione {money(Math.round((performance.proposal.maggiorazione ?? 0) * 100))} ({performance.count} beneficiari).</p>
          : <p>{performance.issue}</p>}
        {!canReplacePerformance && <p>Le righe già concordate, liquidate o con economie registrate richiedono un aggiornamento puntuale.</p>}
        <button type="button" className={link} disabled={!performance.proposal || !canReplacePerformance} onClick={applyPerformance}>Applica la proposta di performance</button>
      </details>
      <div id="destinazioni-riparto-2027" tabIndex={-1} className={block}>
        <h4 className="font-semibold">Destinazioni per istituto · competenza 2027</h4>
        {view.hasRecovered && <p>La pratica contiene stanziamenti già salvati. Verifica fonte, titolo e atti prima di qualificarli nel riparto 2027.</p>}
        {doc('Estremi del contratto integrativo sottoscritto', draft.agreement, agreement => update({ agreement }))}
        {view.rows.map((row, index) => {
          const source = view.sources.find(item => item.id === row.source);
          const locked = row.agreed != null || row.paid != null;
          const reserved = row.id.startsWith('vincolo:');
          const vacation = projectVacationAllowance2027(row.vacation);
          return <details key={row.id} id={target(row.id)} className={block} data-testid="allocation-row">
            <summary className="cursor-pointer">
              <strong>{row.institute === 'legacy' && row.recovered ? legacyLabels[row.recovered] ?? titleOf(row.institute) : titleOf(row.institute)}</strong>{source?.destination ? ' · ' + source.destination : ''}
              {' · Proposto '}{money(row.proposed == null ? undefined : Math.round(row.proposed * 100))}
              {row.agreed != null && ' · Concordato ' + money(Math.round(row.agreed * 100))}
              {row.paid != null && ' · Liquidato ' + money(Math.round(row.paid * 100))}
            </summary>
            {source && <p>Fonte {source.name} · {source.component === 'STABLE' ? 'Stabile' : 'Variabile'} {source.year ?? 2027}.
              {source.act && ' ' + source.act + '.'} {source.destination && ' Quota vincolata ' + money(source.capacity) + '.'} {' '}{sourceLink(source)}</p>}
            {row.recovered && <p>Ripreso dalla Distribuzione già salvata{legacyLabels[row.recovered] ? ' · ' + legacyLabels[row.recovered] : ''}.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <label>Istituto<select aria-label="Istituto" className={control} value={row.institute ?? ''} disabled={locked} onChange={e => edit(row, { institute: (e.target.value || undefined) as AllocationInstitute | undefined, restrictionVerified: undefined })}>
                <option value="">Da indicare</option>{allocationKeys.map(key => <option key={key} value={key}>{allocationInstitutes[key].ref} · {titleOf(key)}</option>)}
              </select></label>
              <label>Fonte di finanziamento<select aria-label="Fonte di finanziamento" className={control} value={row.source ?? ''} disabled={locked || reserved} onChange={e => edit(row, { source: e.target.value || undefined, restrictionVerified: undefined })}>
                <option value="">Da indicare</option>{view.sources.map(item => <option key={item.id} value={item.id}>{item.name}{item.reserved ? ' · Vincolata a ' + item.destination : ''}</option>)}
                {row.source && !source && <option value={row.source}>Fonte da riesaminare</option>}
              </select></label>
              {doc('Riferimento della destinazione', row.act, act => edit(row, { act }))}
              {source?.reserved && !source.allowed && <label className="flex items-center gap-2">
                <input type="checkbox" checked={!!row.restrictionVerified} onChange={event => edit(row, { restrictionVerified: event.target.checked })} />
                Questo istituto rispetta la destinazione indicata nell’atto
              </label>}
              {numeric('Importo proposto', row.proposed, 'rows.' + index + '.proposed', proposed => edit(row, { proposed }))}
              {numeric('Importo concordato', row.agreed, 'rows.' + index + '.agreed', agreed => edit(row, { agreed }))}
              {numeric('Importo liquidato', row.paid, 'rows.' + index + '.paid', paid => edit(row, { paid }))}
              {doc('Atto di liquidazione', row.paymentAct, paymentAct => edit(row, { paymentAct }))}
              {numeric('Economia sul concordato a consuntivo', row.savings, 'rows.' + index + '.savings', savings => edit(row, { savings }))}
              {numeric('Quota finanziata fuori dal Fondo', row.budget, 'rows.' + index + '.budget', budget => edit(row, { budget }))}
              {row.agreed != null && <p>Da liquidare su questa destinazione <strong data-testid="allocation-row-outstanding">{money(view.outstandingFor(row))}</strong></p>}
              {(row.institute === 'conditions' || row.institute === 'external') && <>
                {numeric('Di cui proposti per adeguare il minimo giornaliero', row.topUp, 'rows.' + index + '.topUp', topUp => edit(row, { topUp }))}
                {numeric('Di cui concordati per adeguare il minimo giornaliero', row.agreedTopUp, 'rows.' + index + '.agreedTopUp', agreedTopUp => edit(row, { agreedTopUp }))}
              </>}
            </div>
            {row.institute === 'leave' && <fieldset className={block}>
              <legend>Calcolo su dati paghe di un dipendente · art. 30, comma 1-bis</legend>
              <p>Inserisci gli importi percepiti nel 2026 e le giornate di ferie del 2027. Per una proposta aggregata puoi riportare direttamente il totale del prospetto paghe.</p>
              {([
                ['previousYearShift', 'Indennità di turno percepita nel 2026'],
                ['previousYearExternalService', 'Indennità di servizio esterno percepita nel 2026'],
                ['previousYearWorkingConditions', 'Indennità per condizioni di lavoro percepita nel 2026'],
              ] as const).map(([field, label]) => <div key={field}>{numeric(label, row.vacation?.[field], 'rows.' + index + '.vacation.' + field,
                value => edit(row, { vacation: { ...row.vacation, [field]: value } }))}</div>)}
              <label>Giornate di ferie 2027<input type="number" min="0" step="1" className={control} value={row.vacation?.vacationDays ?? ''}
                onChange={event => {
                  const days = event.target.valueAsNumber;
                  if (event.target.value === '' || (Number.isSafeInteger(days) && days >= 0))
                    edit(row, { vacation: { ...row.vacation, vacationDays: event.target.value === '' ? undefined : days } });
                }} /></label>
              <p aria-live="polite">{vacation ? 'Valore giornaliero ' + money(Math.round(vacation.dailyAmount * 100))
                + ' · ' + (vacation.eligible ? 'Soglia raggiunta' : 'Soglia da € 3,00 non raggiunta') + ' · Totale ' + money(Math.round(vacation.amount * 100))
                : 'Completa gli importi e le giornate. Inserisci zero per gli importi non percepiti.'}</p>
              <button type="button" className={link} disabled={!vacation}
                onClick={() => { if (vacation) edit(row, { proposed: vacation.amount }); }}>Usa il calcolo nella proposta</button>
            </fieldset>}
            {issues.get(row.id)?.map((message, i) => <p key={i} className="text-amber-900">{message}</p>)}
            {!locked && !reserved && <button type="button" className={link} onClick={() => update({ rows: persistedRows().filter(item => item.id !== row.id) })}>Rimuovi destinazione</button>}
            {jump('riepilogo-riparto-2027', 'Torna al riepilogo del riparto')}
          </details>;
        })}
        <button type="button" className={link} onClick={() => {
          const id = crypto.randomUUID();
          update({ rows: [...persistedRows(), { id }] });
          requestAnimationFrame(() => focusArt23Source(target(id)));
        }}>Aggiungi destinazione</button>
      </div>
      <div id="consuntivo-riparto-2027" className={block}>
        <h4 className="font-semibold">Quadratura a consuntivo 2027</h4>
        <p>Confronta le economie del prospetto contabile con le risorse senza destinazione nell’accordo e con le economie già accertate sulle singole voci. Le somme ancora da liquidare restano impegnate.</p>
        {doc('Prospetto contabile di consuntivo', draft.closeout?.act, act => update({ closeout: { ...draft.closeout, act } }))}
        {numeric('Economie complessive da prospetto contabile', draft.closeout?.savings, 'closeout.savings',
          savings => update({ closeout: { ...draft.closeout, savings } }))}
        <dl className="grid gap-2 sm:grid-cols-2" aria-live="polite">
          <div><dt>Disponibilità senza destinazione nell’accordo</dt><dd>{money(closeout.unallocated)}</dd></div>
          <div><dt>Economie documentate sul concordato</dt><dd>{money(closeout.savingsOnAgreed)}</dd></div>
          <div><dt>Economie attese</dt><dd>{money(closeout.expectedSavings)}</dd></div>
          <div><dt>Differenza rispetto al prospetto contabile</dt><dd>{money(closeout.difference)}</dd></div>
          <div><dt>Quote finanziate fuori dal Fondo</dt><dd>{money(closeout.budget)}</dd></div>
        </dl>
        <p data-testid="allocation-closeout-status">{closeout.status === 'QUADRATO' ? 'Consuntivo quadrato'
          : closeout.status === 'SCOSTAMENTO' ? 'Consuntivo da riconciliare · economie dichiarate diverse da quelle attese'
          : 'Consuntivo da verificare · completa disponibilità, accordo, vincoli e prospetto contabile'}</p>
      </div>
      <div id="priorita-indennita-2027" tabIndex={-1} className={block}>
        <h4 className="font-semibold">Art. 38, comma 4 · Adeguamento al minimo di € 2,00 al giorno</h4>
        <p>Fonte stabile prioritaria dell’art. 37, comma 3, lett. a) {money(view.priorityCapacity)}. <button type="button" className={link} onClick={() => openOrigin('priority')}>Apri risorse stabili</button></p>
        {view.allowanceChecks.map(check => {
          const input = draft.allowances?.[check.kind] ?? {};
          const editAllowance = (patch: Partial<typeof input>) =>
            update({ allowances: { ...draft.allowances, [check.kind]: { ...input, ...patch } } });
          return <details id={target(check.id)} key={check.kind} className={block} data-testid={'allocation-allowance-' + check.kind}>
            <summary className="cursor-pointer font-semibold">{titleOf(check.kind)} · Fabbisogno aggiuntivo {money(check.required)}</summary>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>Applicabilità<select className={control} value={input.applicable == null ? '' : String(input.applicable)} onChange={e => editAllowance({ applicable: e.target.value ? e.target.value === 'true' : undefined })}>
                <option value="">Da verificare</option><option value="true">Applicabile</option><option value="false">Non applicabile</option>
              </select></label>
              {doc('Prospetto delle indennità e delle giornate', input.act, act => editAllowance({ act }))}
              {input.applicable !== false && <>
                {numeric('Valore giornaliero vigente', input.daily, 'allowances.' + check.kind + '.daily', daily => editAllowance({ daily }))}
                <label>Giornate pertinenti<input className={control} min="0" step="1" type="number" placeholder="Da acquisire" value={input.days ?? ''}
                  onChange={e => {
                    const days = e.target.valueAsNumber;
                    if (e.target.value === '' || (Number.isSafeInteger(days) && days >= 0))
                      editAllowance({ days: e.target.value === '' ? undefined : days });
                  }} /></label>
              </>}
            </div>
            {check.required == null && !check.active && <p>Se l’ente riconosce l’indennità, acquisisci il prospetto con la misura giornaliera e le giornate pertinenti.</p>}
            <p>Quota proposta per l’adeguamento {money(check.pledged)}, di cui {money(check.fromPriority)} dalla fonte prioritaria.</p>
            {issues.get(check.id)?.map((message, i) => <p key={i} className="text-amber-900">{message}</p>)}
            {jump('destinazioni-riparto-2027', 'Apri le destinazioni')}
          </details>;
        })}
      </div>
      {view.issues.length > 0 && <div className={block}><h4 className="font-semibold">Destinazioni e documenti da riesaminare</h4>
        <ul className="list-disc space-y-1 pl-5 text-sm">{view.issues.map((item, index) => {
          const row = view.rows.find(candidate => candidate.id === item.target);
          const id = row || item.target.startsWith('adeg-') ? target(item.target) : item.target;
          return <li key={index}>{jump(id, row ? titleOf(row.institute) : 'Apri il riscontro')}. {item.message}</li>;
        })}</ul>
      </div>}
      <button type="button" className={primary} onClick={save}>Salva il riparto 2027</button>
      {rowCount > 0 && !view.hasAgreement && <p className="text-sm">Proposta salvabile anche in parte. Per registrare il concordato indica gli importi per istituto. Gli estremi del contratto sono facoltativi.</p>}
      {notice && <p role="status">{notice}</p>}
    </fieldset>
  </section>;
}
