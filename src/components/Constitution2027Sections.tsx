import { confirmationAfterEdit } from '../domain/documentReferences2027';
import { useState } from 'react';
import { reconcileCompartmentOpening } from '../domain/compartmentOpening2027';
import { constitutionAdoptionLabel, isAdoptedConstitution, isDocumentedConstitution } from '../logic/distribution/uses2027';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope } from '../domain';
import { compareConstitution2027, constitutionReport2027, constitutionSource2027 as route } from '../logic/calculation/constitutionReport2027';
import { presentArt23Verification } from '../domain/art23Verification';
import { variableTitles, type Constitution2027, type VariableEvidence2027, type VariableKind, type SplitEvidence2027 } from '../domain/constitution2027';
import { affectsArt23, legacyVariableKinds, resolveReduction2027, resolveSplit2027, savingsId, split2018Fad } from '../logic/calculation/constitution2027';
import { resolveOvertime2027 } from '../logic/calculation/overtime2027';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters';
import { focusArt23Source, trackArt23Correction } from './art23Navigation';
import { MonetaryInput } from './shared/MonetaryInput';
import { DocumentReference2027 } from './DocumentReference2027';
import { fund2027Panel, fund2027Surface } from './fund2027Appearance';
import { ScrollableTable } from './shared/ScrollableTable';

const input = 'mt-1 block w-full rounded border p-2 text-sm text-slate-900 bg-white';
const link = 'font-semibold text-sm text-red-800 underline';
const btn = 'rounded bg-red-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const block = 'space-y-3 rounded border p-3';
const path = 'annualData.costituzione2027.';
const money = (value?: number | null) => value == null ? 'Da acquisire' : formatCurrency(value);
const sum = FinancialMath.sumAll;
const sourceButton = (title: string, id: string) => <button type="button" className={link} onClick={() => focusArt23Source(id)}>{title}</button>;
const statutoryKinds = ['a', 'e', 'f', 'messi', 'gioco', 'regione'] as const;

export function Constitution2027Sections() {
  const { state, dispatch, saveState, setScopeAndTab } = useAppContext();
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const fund = state.fundData;
  const annual = fund.annualData;
  const active = annual.costituzione2027 != null;
  const data = annual.costituzione2027 ?? {};
  const overtime = resolveOvertime2027(annual, fund.fondoAccessorioDipendenteData);
  const constitution = constitutionReport2027(state.calculationResult);
  const { report, ledger, reductionAmount, stable, variable, expenses, verifiedEconomicTotal, knownSubject, subjectPending } = constitution;
  const verdict = presentArt23Verification(state.calculationResult);
  const opening = annual.aperturaFondo2027;
  const history = fund.historicalData.quadroStorico2016;
  const scorporo = opening && reconcileCompartmentOpening(opening);
  const { pending: pendingEconomicItems, provisional, fund: comparisonFund, difference, direction } =
    compareConstitution2027(constitution, data.enactedTotal);
  const constituted = isDocumentedConstitution(annual, ledger);
  const adopted = isAdoptedConstitution(annual);
  const comparison = data.enactedTotal == null ? 'Inserisci il totale della determina per calcolare lo scarto.'
    : direction ?? 'Inserisci gli importi del Fondo per calcolare lo scarto in bozza.';
  const calculation = state.calculationResult?.compliance.art23c2;
  const verifyingReduction = ledger?.entries.every(row => row.status === 'VALID' || !affectsArt23(row) || row.id.startsWith('ART37_CUT:'));
  const relevantMargin = calculation && !constitution.stale
    && (verdict.ready || calculation.review2027?.limitReady && verifyingReduction)
    ? calculation.delta : undefined;
  const targets = report.rows.filter(row => row.operation === 'ADDITION' && ((row.amount ?? 0) > 0 || data.reductions?.some(cut => cut.target === row.id)));
  const editable = fund.metadata?.snapshotStatus === 'OPEN' && !saving;
  const update = (patch: Partial<Constitution2027>) => dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { costituzione2027: { ...data, ...patch } } });
  const text = (label: string, value: string | undefined, edit: (value: string) => void) =>
    <label>{label}<input className={input} placeholder="Da acquisire" value={value ?? ''} onChange={event => edit(event.target.value)} /></label>;
  const amount = (label: string, value: number | undefined, policy: string, edit: (value?: number) => void) =>
    <label>{label}<MonetaryInput className={input} monetaryPath={policy} acceptLocaleDecimal placeholder="Da acquisire"
      value={value ?? ''} onChange={event => edit(event.target.value === '' ? undefined : Number(event.target.value))} /></label>;
  async function save() {
    setSaving(true);
    setNotice('');
    try {
      const result = await saveState();
      setNotice(result.success ? 'Prospetto salvato nella pratica 2027.' : result.error ?? 'Salvataggio da verificare.');
    } finally { setSaving(false); }
  }
  function split(year: 2018 | 2021) {
    const prior = year === 2018;
    const letter = prior ? 'b' : 'c';
    const name = prior ? 'split2018' : 'split2021';
    const current = resolveSplit2027(annual, year);
    const edit = (value: Partial<SplitEvidence2027>, patch?: Partial<typeof annual>) => dispatch({
      type: 'UPDATE_ANNUAL_DATA', payload: { ...patch, costituzione2027: { ...data, [name]: { ...current.evidence, confirmed: confirmationAfterEdit(value, current.evidence?.confirmed), ...value } } },
    });
    const fad = fund.fondoAccessorioDipendenteData;
    const previousEq = prior ? fund.fondoElevateQualificazioniData.ris_incremento022MonteSalari2018
      : fund.fondoElevateQualificazioniData.va_incremento022_ms2021_eq;
    const previous = prior ? fad[split2018Fad]
      : fad.vn_art58c2_CCNL2026_incremento022_MS2021 ?? fad.vn_art58c2_incremento_max022_ms2021 ?? fad.vn_art58c2_incremento_max022_ms2021_anno2025;
    return <details id={'riparto-' + year} className={block} data-testid={'split-' + year}>
      <summary className="cursor-pointer font-semibold">{letter}) {variableTitles[letter]}</summary>
      <p>Riparto proporzionale tra Fondo dipendenti ed EQ sui prospetti {prior ? '2021' : '2024'}. La quota EQ resta nel bilancio EQ. Entrambe le quote sono escluse dal limite.</p>
      {((previous ?? 0) > 0 || (previousEq ?? 0) > 0) && !current.qualified && <div>
        <p>Quote del catalogo 2027 da riconciliare · Fondo {money(previous)} · EQ {money(previousEq)}.</p>
        {current.amount == null && previous != null && previousEq != null && <button type="button" className={link}
          onClick={() => edit({ amount: sum(previous, previousEq) })}>Riprendi lo stanziamento dalle quote esistenti</button>}
      </div>}
      <div className="grid gap-2 sm:grid-cols-2">
        {amount('Monte salari ' + year, current.salary, prior ? path + name + '.salary' : 'annualData.ccnl2024.monteSalari2021',
          value => prior ? edit({ salary: value }) : edit({}, { ccnl2024: { ...annual.ccnl2024, monteSalari2021: value } }))}
        {amount('Base di riparto Fondo ' + (prior ? 2021 : 2024), current.staffBase, prior ? path + name + '.staffBase' : 'annualData.ccnlRecovery.fondoRisorseDecentrate2024',
          value => prior ? edit({ staffBase: value }) : edit({}, { ccnlRecovery: { ...annual.ccnlRecovery, fondoRisorseDecentrate2024: value } }))}
        {amount('Base di riparto EQ ' + (prior ? 2021 : 2024), current.eqBase, prior ? path + name + '.eqBase' : 'annualData.ccnlRecovery.risorseEQ2024',
          value => prior ? edit({ eqBase: value }) : edit({}, { ccnlRecovery: { ...annual.ccnlRecovery, risorseEQ2024: value } }))}
        <DocumentReference2027 label="Fonti dei prospetti di riparto e monte salari" value={current.evidence.source} onChange={source => edit({ source })} />
        {amount('Stanziamento effettivo 2027', current.amount, path + name + '.amount', value => edit({ amount: value }))}
        <DocumentReference2027 label="Atto di stanziamento o riscontro di zero" value={current.evidence.act} onChange={act => edit({ act })} />
      </div>
      <p data-testid={'split-values-' + year}>Massimo {money(current.maximum)} · Fondo {money(current.fund)} · EQ {money(current.eq)}{current.qualified ? ' · Confermato' : ' · Bozza'}.</p>
      {current.issue && <p className="text-sm text-amber-900">{current.issue} Puoi salvare e proseguire in bozza.</p>}
      <button type="button" className={btn} disabled={!!current.issue || current.qualified} onClick={() => edit({ confirmed: true })}>Conferma riparto {year}</button>
    </details>;
  }
  function evidence(row: VariableEvidence2027, edit: (patch: VariableEvidence2027) => void, legacy = false) {
    return <div className="grid gap-2 sm:grid-cols-2">
      {legacy && <label>Inquadramento contrattuale<select className={input} value={row.kind ?? ''} onChange={event => edit({ kind: (event.target.value || undefined) as VariableKind })}>
        <option value="">Da verificare</option>{statutoryKinds.map(kind => <option key={kind} value={kind}>{variableTitles[kind]}</option>)}
      </select></label>}
      {text('Titolo giuridico o descrizione del presupposto', row.title, title => edit({ title }))}
      <label>Stato dell’importo<select className={input} value={row.amountStatus ?? (row.confirmed ? 'allocated' : '')}
        onChange={event => edit({ amountStatus: (event.target.value || undefined) as VariableEvidence2027['amountStatus'] })}>
        <option value="">Da verificare</option><option value="estimated">Stimato</option><option value="allocated">Effettivamente stanziato</option>
      </select></label>
      {text('Destinatari e vincolo di destinazione', row.destination, destination => edit({ destination }))}
      {text('Periodo finanziato', row.duration, duration => edit({ duration }))}
      {row.kind !== 'a' && <><label>Trattamento ai fini del limite<select className={input} value={row.treatment ?? ''} onChange={event =>
        edit({ treatment: (event.target.value || undefined) as VariableEvidence2027['treatment'] })}>
        <option value="">Da verificare</option><option value="SUBJECT">Rilevante</option><option value="EXCLUDED">Esclusa</option>
      </select></label>{text('Motivo o titolo normativo di esclusione', row.reason, reason => edit({ reason }))}</>}
      <DocumentReference2027 label="Atto 2027 e riferimento contabile" value={row.act} onChange={act => edit({ act })} />
    </div>;
  }
  const legacyRows = report.rows.filter(row => row.id.startsWith('LEGACY_FAD_RESOURCE:') && row.component === 'VARIABLE' && !!row.amount && row.id !== savingsId);
  return <>
    <details id="variabili-decurtazioni-2027" className={fund2027Surface}>
      <summary className="cursor-pointer text-lg font-semibold">Risorse variabili e decurtazioni</summary>
      <div className="mt-4 space-y-3">
        {!active ? <div className="space-y-2">
          <p>Riconcilia le risorse dell’esercizio 2027 con i relativi atti. Gli importi 2026 restano riferimenti storici.</p>
          {!annual.risorseStabili2027 && <p>{sourceButton('Avvia la parte stabile', 'risorse-stabili-2027')}</p>}
          <button type="button" className={btn} disabled={!editable || !annual.risorseStabili2027} onClick={() => update({})}>Avvia risorse variabili e decurtazioni</button>
        </div> : <fieldset disabled={!editable} className="space-y-3">
          <legend className="sr-only">Istruttoria variabili e riduzioni</legend>
          <DocumentReference2027 label="Ricognizione del perimetro 2027 e delle voci assenti" value={data.perimeterAct} onChange={perimeterAct => update({ perimeterAct })} />
          {split(2018)}
          {split(2021)}
          <section className={block}>
            <h3 className="font-semibold">d) {variableTitles.d}</h3>
            <p>Esercizio di provenienza {annual.straordinario2027?.savings?.origin ?? 'Da acquisire'} · destinazione 2027{annual.straordinario2027?.savings?.act && ' · ' + annual.straordinario2027.savings.act}.</p>
            <p>Quota iscritta ed esclusa dal limite {money(annual.straordinario2027?.savings?.confirmed && !overtime.savingsIssue ? overtime.variableAddition : undefined)}.</p>
            {sourceButton('Correggi nella scheda straordinario', 'risorse2027-straordinario')}
            <p>I residui dei Fondi precedenti e le somme che tornano disponibili si trattano all’utilizzo ai sensi dell’art. 38.</p>
          </section>
          {legacyRows.map(row => {
            const key = row.id.split(':')[1];
            const current = { kind: legacyVariableKinds[key], ...data.existing?.[row.id] };
            const edit = (patch: VariableEvidence2027) => update({ existing: { ...data.existing, [row.id]: { ...current, confirmed: confirmationAfterEdit(patch, current?.confirmed), ...patch } } });
            return <details key={row.id} id={'variabile-' + key} className={block}>
              <summary className="cursor-pointer font-semibold">{row.description} · {money(row.amount)}</summary>
              <p>Importo dalla voce esistente 2027.</p>
              {amount('Importo del catalogo 2027', row.amount ?? undefined, 'fondoAccessorioDipendenteData.' + key, value => {
                dispatch({ type: 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA', payload: { [key]: value } });
                edit({});
              })}
              {evidence(current, edit, true)}
              <button type="button" className={btn} disabled={row.operation !== 'DEDUCTION' && !current.confirmed && current.amountStatus !== 'allocated'} onClick={() => edit({ confirmed: true })}>Conferma riscontro</button>
              {' '}{sourceButton('Torna al prospetto', 'prospetto-costituzione-2027')}
            </details>;
          })}
          {statutoryKinds.filter(kind => kind !== 'regione' || annual.entityClassification?.entityType === 'REGIONE').map(kind => <section key={kind} id={'variabile-tipo-' + kind} className={block}>
            <h3 className="font-semibold">{kind.length === 1 ? kind + ') ' : ''}{variableTitles[kind]}</h3>
            {kind === 'f' && <p>Usa questa voce per il tempo determinato. Per il tempo indeterminato apri la lettera f) della parte stabile.</p>}
            {kind === 'messi' && <p>Quota del rimborso delle notificazioni di atti dell’amministrazione finanziaria, destinata ai messi notificatori.</p>}
            {kind === 'regione' && <p>Indica la quota ancora ammissibile e mai confluita nel consolidato regionale.</p>}
            {data.resources?.map((row, index) => {
              if (row.kind !== kind) return null;
              const edit = (patch: Partial<typeof row>) => update({ resources: data.resources?.map(item => item.id === row.id ? { ...item, confirmed: confirmationAfterEdit(patch, item?.confirmed), ...patch } : item) });
              return <details key={row.id} id={'risorsa-' + row.id} className={block} data-testid={'variable-resource-' + kind}>
                <summary className="cursor-pointer font-semibold">{row.title || 'Nuova voce'} · 2027 · {money(row.amount)}</summary>
                {amount('Importo 2027', row.amount, path + 'resources.' + index + '.amount', value => edit({ amount: value }))}
                {evidence(row, edit)}
                {kind === 'regione' && <div className="grid gap-2 sm:grid-cols-3">
                  {amount('Monte salari della dirigenza', row.managementPayroll, path + 'resources.' + index + '.managementPayroll', managementPayroll => edit({ managementPayroll }))}
                  {amount('Minori oneri documentati', row.managementSaving, path + 'resources.' + index + '.managementSaving', managementSaving => edit({ managementSaving }))}
                  {amount('Quota già consolidata', row.consolidated, path + 'resources.' + index + '.consolidated', consolidated => edit({ consolidated }))}
                </div>}
                {report.rows.find(item => item.id === 'ART37_VAR:' + row.id || item.id.startsWith('ART37_VAR:' + row.id + ':check:'))?.status !== 'VALID'
                  && <p className="text-sm text-amber-900">{report.rows.find(item => item.id === 'ART37_VAR:' + row.id || item.id.startsWith('ART37_VAR:' + row.id + ':check:'))?.reason}</p>}
                <div className="flex flex-wrap gap-3">
                  {!row.confirmed && row.amountStatus !== 'allocated' && <p>Per confermare seleziona «Effettivamente stanziato». Puoi salvare la stima in bozza.</p>}
                  {row.confirmed ? <span className="self-center text-sm font-semibold">Riscontro registrato</span>
                    : <button type="button" className={btn} disabled={row.amountStatus !== 'allocated'} onClick={() => edit({ confirmed: true })}>Conferma risorsa</button>}
                  <button type="button" className={link} onClick={() => update({ resources: data.resources?.filter(item => item.id !== row.id) })}>Rimuovi dalla bozza</button>
                  {sourceButton('Torna al prospetto', 'prospetto-costituzione-2027')}
                </div>
              </details>;
            })}
            <button type="button" className={link} onClick={() => update({ resources: [...data.resources ?? [], { id: crypto.randomUUID(), kind }] })}>Aggiungi · {variableTitles[kind]}</button>
          </section>)}
          <section id="decurtazioni-2027" tabIndex={-1} className={block}>
            <h3 className="font-semibold">Decurtazioni documentate</h3>
            <p>Registra la riduzione sulla voce interessata. L’eccedenza del limite rimane una segnalazione fino alla rettifica o all’atto che dispone la riduzione.</p>
            {data.reductions?.map((row, index) => {
              const target = targets.find(item => item.id === row.target);
              const preview = resolveReduction2027(row, target);
              const edit = (patch: Partial<typeof row>) => update({ reductions: data.reductions?.map(item => item.id === row.id ? { ...item, confirmed: confirmationAfterEdit(patch, item?.confirmed), ...patch } : item) });
              return <fieldset key={row.id} id={'costituzione-riduzione-' + index} tabIndex={-1} className={block} data-testid="fund-reduction">
                <legend>Riduzione {index + 1}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label>Risorsa interessata<select className={input} value={row.target ?? ''} onChange={event => edit({ target: event.target.value })}>
                    <option value="">Da individuare</option>{targets.map(item => <option key={item.id} value={item.id}>{item.description} · {item.component === 'STABLE' ? 'Stabile' : 'Variabile'}</option>)}
                  </select></label>
                  {text('Titolo della riduzione', row.title, title => edit({ title }))}
                  <DocumentReference2027 label="Atto della riduzione" value={row.act} onChange={act => edit({ act })} />
                  {text('Motivazione della riduzione', row.reason, reason => edit({ reason }))}
                  {amount('Importo della riduzione', row.amount, path + 'reductions.' + index + '.amount', value => edit({ amount: value }))}
                  {amount('Quota già assorbita nella base o nella voce', row.absorbed, path + 'reductions.' + index + '.absorbed', absorbed => edit({ absorbed }))}
                </div>
                <p>Effetto aggiuntivo sul Fondo {money(preview.delta)} · effetto sul soggetto al limite {money(target?.art23Treatment === 'SUBJECT' ? preview.delta : target?.art23Treatment === 'EXCLUDED' ? 0 : undefined)}.</p>
                {!preview.issue && !row.confirmed && relevantMargin != null && <p>Margine dopo la proposta {money(sum(relevantMargin, target?.art23Treatment === 'SUBJECT' ? preview.delta : 0))}.</p>}
                {preview.issue && <p className="text-sm text-amber-900">{preview.issue}</p>}
                {row.confirmed && !preview.issue ? <span className="text-sm font-semibold">Riscontro registrato</span>
                  : <button type="button" className={btn} disabled={!!preview.issue} onClick={() => edit({ confirmed: true })}>Conferma riduzione</button>}
                {' ' }<button type="button" className={link} onClick={() => update({ reductions: data.reductions?.filter(item => item.id !== row.id) })}>Rimuovi riduzione</button>
              </fieldset>;
            })}
            <button type="button" className={link} onClick={() => update({ reductions: [...data.reductions ?? [], { id: crypto.randomUUID() }] })}>Aggiungi riduzione</button>
          </section>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={btn} onClick={save}>Salva risorse variabili e decurtazioni</button>
            {sourceButton('Apri il prospetto di costituzione 2027', 'prospetto-costituzione-2027')}
          </div>
          {notice && <p role="status">{notice}</p>}
        </fieldset>}
      </div>
    </details>
    <details id="prospetto-costituzione-2027" className={fund2027Surface}>
      <summary className="cursor-pointer text-lg font-semibold">Prospetto di costituzione 2027</summary>
      <div className="mt-4 space-y-3">
        {!active && <>{sourceButton('Apri risorse variabili e decurtazioni', 'variabili-decurtazioni-2027')}
          <p>Avvia l’istruttoria delle risorse variabili per ricostruire il prospetto.</p></>}
        {!active && opening?.stableAmount != null && <p>Base 2026 riportata per la simulazione · <strong>{money(opening.stableAmount)}</strong>. Completa le risorse e le decurtazioni per il totale 2027.</p>}
        {active && <>
        <section className={fund2027Panel} aria-label="Confronto con la determina" data-testid="constitution-comparison">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-lg font-semibold">Confronto con la determina</h3>
            <p className="text-sm text-[#5f5252]" data-testid="constitution-status">
              {constituted ? 'Fondo costituito' : provisional ? `Costituzione in bozza · Adozione dell’atto: ${constitutionAdoptionLabel(annual)}`
                : adopted ? 'Atto adottato · da riconciliare' : `Adozione dell’atto · ${constitutionAdoptionLabel(annual)}`}
            </p>
          </div>
          <dl className="grid gap-3 md:grid-cols-3" aria-live="polite">
            <div className="rounded border border-[#f3e7e8] bg-white p-3">
              <dt className="text-sm">{provisional ? 'Fondo in simulazione' : 'Fondo calcolato dopo le decurtazioni'}</dt>
              <dd className="text-xl font-semibold tabular-nums" data-testid="constitution-total">{money(comparisonFund)}</dd>
              {provisional && comparisonFund != null && <dd className="text-sm text-[#5f5252]">Con gli importi disponibili</dd>}
            </div>
            <div className="rounded border border-[#f3e7e8] bg-white p-3">
              <dt className="text-sm">Totale netto della determina</dt>
              <dd className="text-xl font-semibold tabular-nums">{money(data.enactedTotal)}</dd>
            </div>
            <div className="rounded border border-[#f3e7e8] bg-white p-3">
              <dt className="text-sm">{provisional ? 'Scostamento provvisorio' : 'Scostamento'}</dt>
              <dd className="text-xl font-semibold tabular-nums">{difference == null ? 'Da calcolare' : money(Math.abs(difference))}</dd>
              <dd className="text-sm text-[#5f5252]">{comparison}</dd>
            </div>
          </dl>
          {provisional && verifiedEconomicTotal != null && verifiedEconomicTotal !== comparisonFund &&
            <p className="text-sm text-[#5f5252]">Subtotale delle sole voci verificate <strong>{money(verifiedEconomicTotal)}</strong></p>}
          {pendingEconomicItems.length > 0 && <div className="rounded border border-[#f3e7e8] bg-white p-3" data-testid="constitution-next-actions">
            <h4 className="font-semibold">Per completare il confronto ({pendingEconomicItems.length})</h4>
            <p className="mt-1 text-sm">Apri le voci qui sotto, completa i riscontri indicati e salva nella scheda della voce. Poi torna al prospetto.</p>
            <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
              {pendingEconomicItems.map(row => {
                const reductionIndex = data.reductions?.findIndex((cut, index) =>
                  row.id === 'ART37_CUT:' + cut.id || row.id === 'ART37_CUT:' + cut.id + ':' + index) ?? -1;
                const target = reductionIndex >= 0 ? 'costituzione-riduzione-' + reductionIndex : route(row.id, row.component, row.operation);
                return <li key={row.id}>
                  {sourceButton('Apri: ' + row.description, target)}
                  {row.reason && <p>{row.reason}</p>}
                </li>;
              })}
            </ul>
          </div>}
          <div className="flex flex-wrap gap-4">
            {sourceButton('Rivedi le risorse variabili', 'variabili-decurtazioni-2027')}
            {sourceButton('Controlla i dati dell’atto', 'atto-costituzione-2027')}
          </div>
        </section>
        <details className={block}>
          <summary className="cursor-pointer font-semibold">Come si forma il totale del Fondo</summary>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div><dt>Parte stabile prima delle riduzioni</dt><dd className="font-semibold">{money(stable)}</dd></div>
            <div><dt>Risorse variabili prima delle riduzioni</dt><dd className="font-semibold" data-testid="constitution-variable">{money(variable)}</dd></div>
            <div><dt>Totale prima delle decurtazioni</dt><dd className="font-semibold" data-testid="constitution-gross">{money(expenses)}</dd></div>
            <div><dt>Decurtazioni applicate</dt><dd className="font-semibold" data-testid="constitution-cut">{money(reductionAmount)}</dd></div>
          </dl>
        </details>
        <section className={fund2027Panel} aria-label="Limite e contrattazione">
          <h3 className="font-semibold">Limite e contrattazione</h3>
          <p>Fondo dipendenti soggetto al limite <strong data-testid="constitution-subject">{money(knownSubject)}</strong>{subjectPending ? ' · subtotale verificato' : ''}</p>
          <p data-testid="constitution-limit">{verdict.outcome}{verdict.ready ? ' · ' + (verdict.isOverLimit ? 'Eccedenza ' : 'Margine sul limite ') + verdict.formattedGap : ''}.</p>
          {provisional && verdict.ready && <p>Il limite è verificabile con le quote rilevanti. Completare le voci escluse per il totale del Fondo.</p>}
          {verdict.isOverLimit && <p>Riesamina le quote rilevanti nella verifica complessiva e registra le eventuali riduzioni nella scheda di origine.</p>}
          <div className="flex flex-wrap items-center gap-4">
            {sourceButton('Apri la verifica complessiva', 'verifica-art23-2027')}
            <button type="button" className={link} onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'distribuzioneRisorse')}>Calcola le risorse disponibili per la contrattazione</button>
          </div>
        </section>
        {scorporo && <p data-testid="constitution-art60-opening">Scorporo 2026 · {scorporo.status} · riduzione da atto {money(scorporo.act)} · ulteriore decurtazione 2027 {money(scorporo.additional)}. {scorporo.evidence?.actSource} {sourceButton('Consulta il raccordo e i riscontri', 'conglobamento-apertura-2027')}</p>}
        {(opening?.conditions || opening?.missingEvidence) && <p>Base 2026 · {opening.conditions} {opening.missingEvidence} {sourceButton('Consulta gli atti 2026', 'apertura-stabile-2026')}</p>}
        {(opening?.fundNotes || history?.adjustedNotes) && <details className={block}>
          <summary className="cursor-pointer font-semibold">Riscontri storici degli atti</summary>
          {opening?.fundNotes && <p>Prospetto del Fondo 2026 · {opening.fundNotes} {sourceButton('Consulta il prospetto 2026', 'apertura-stabile-2026')}</p>}
          {history?.adjustedNotes && <p>Prospetto del limite · {history.adjustedNotes}</p>}
        </details>}
        <ScrollableTable label="Registro di costituzione">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Registro di costituzione</caption>
            <thead><tr>{['Voce e fonte', 'Competenza', 'Importo', 'Limite', 'Origine'].map(head => <th key={head} className="p-2">{head}</th>)}</tr></thead>
            <tbody>{report.rows.filter(row => row.amount !== 0 || row.status !== 'VALID' || row.id.startsWith('ART37_CUT:')).map(row => {
              const ref = row.provenance as { act?: string; source?: string } | undefined;
              return <tr key={row.id} className="border-t even:bg-slate-50">
                <td className="p-2"><strong>{row.description}</strong><div>{row.normativeRef}</div>
                  <div>{ref?.act || ref?.source} {row.reason}</div></td>
                <td className="p-2">{row.competenceYear}{row.id === savingsId && row.originYear != null ? ' da ' + row.originYear : ''}</td>
                <td className="p-2">{money(row.signedAmount ?? row.amount)}{row.status !== 'VALID' && row.amount != null ? ' · in bozza' : ''}</td>
                <td className="p-2">{row.art23Treatment === 'SUBJECT' ? 'Rilevante' : row.art23Treatment === 'EXCLUDED' ? 'Esclusa' : 'Da qualificare'}</td>
                <td className="p-2">{route(row.id, row.component, row.operation) === 'eq-riduzione'
                  ? <button type="button" className={link} onClick={() => {
                    trackArt23Correction({ key: state.hydratedSnapshotKey!, sourceId: 'prospetto-costituzione-2027' });
                    void setScopeAndTab(NavigationScope.FONDO, 'fondoEQ');
                  }}>Apri la fonte</button> : sourceButton('Apri la fonte', route(row.id, row.component, row.operation))}</td>
              </tr>;
            })}</tbody>
          </table>
        </ScrollableTable>
        <details id="atto-costituzione-2027" className={'scroll-mt-36 ' + block}>
        <summary className="cursor-pointer font-semibold">Modifica i dati della determina</summary>
        <fieldset className="grid gap-2 sm:grid-cols-2" disabled={!editable}>
          <legend className="sr-only">Atto di costituzione 2027</legend>
          <label>Stato dell’atto<select className={input} value={data.adoption ?? ''}
            onChange={event => update({ adoption: event.target.value === 'adopted' ? 'adopted' : event.target.value === 'draft' ? 'draft' : undefined })}>
            <option value="">Da verificare</option><option value="draft">In preparazione</option><option value="adopted">Adottato</option>
          </select></label>
          <DocumentReference2027 label="Estremi dell’atto di costituzione" value={data.constitutiveAct}
            onChange={constitutiveAct => update({ constitutiveAct })} />
          {amount('Totale netto indicato nell’atto', data.enactedTotal, path + 'enactedTotal', enactedTotal => update({ enactedTotal }))}
          <button type="button" className={btn} onClick={save}>Salva prospetto di costituzione</button>
        </fieldset>
        </details>
        {notice && <p role="status">{notice}</p>}</>}
      </div>
    </details>
  </>;
}
