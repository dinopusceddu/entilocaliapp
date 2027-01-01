import { fundMessage } from '../domain/fundMessages';
import { useState } from 'react';
import { DocumentReference2027 } from './DocumentReference2027';
import { fund2027Input, fund2027LinkBtn, fund2027Panel, fund2027PrimaryBtn, fund2027Surface } from './fund2027Appearance';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope, type FundData } from '../domain';
import {
  allowanceTable,
  fixedUseMeta,
  type AllowanceArea,
  type FixedCohort,
  type FixedUse,
  type FixedUseEvidence2027,
  type Uses2027,
} from '../domain/uses2027';
import { loadAnnualSnapshot } from '../application/snapshots/snapshotWorkflow';
import { SupabaseStateRepository } from '../infrastructure/persistence/SupabaseStateRepository';
import { constitutionAdoptionLabel, fixedAmountPatch, readFixedAmounts, resolveUses2027 } from '../logic/distribution/uses2027';
import { focusArt23Source, returnToArt23 } from './art23Navigation';
import { MonetaryInput } from './shared/MonetaryInput';
import { formatCurrency } from '../utils/formatters';

const input = fund2027Input;
const link = fund2027LinkBtn;
const btn = fund2027PrimaryBtn;
const block = 'space-y-3 rounded-[8px] border border-slate-200 bg-white p-4';
const badgeFixed = 'inline-block rounded-[6px] bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-white';
const path = 'annualData.utilizzi2027.';
const money = (value?: number | null) => (value == null ? 'Da acquisire' : formatCurrency(value));
const fixedSourceLabels = {
  document: 'Prospetto documentato',
  personnel: 'Personale in servizio',
  aggregate: 'Calcolo aggregato per gruppi',
  notApplicable: 'Inapplicabilità attestata',
};
const local = (id: string, label: string) => (
  <button type="button" className={link} onClick={() => focusArt23Source(id)}>
    {label}
  </button>
);

const legacyPaths = {
  progression: 'u_diffProgressioniStoriche',
  allowance: 'u_indennitaComparto',
  nursery: 'u_incrIndennitaEducatori.stanziate',
  formerVIII: 'u_indennitaEx8QF.stanziate',
  school: 'u_incrIndennitaScolastico.stanziate',
} as const;

export function Uses2027Section() {
  const { state, dispatch, persistence, saveState, setScopeAndTab, performLocalCalculation } = useAppContext();
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const [history, setHistory] = useState<ReturnType<typeof readFixedAmounts>>();
  const [docOpenMap, setDocOpenMap] = useState<Record<string, boolean>>({});

  const { fundData: fund, calculationResult } = state;
  const { annualData: annual, distribuzioneRisorseData: distribution } = fund;
  const data = annual.utilizzi2027 ?? {};
  const view = resolveUses2027(annual, distribution, calculationResult, fund.personaleServizio?.dettagli);
  const needsCalculation = !calculationResult || calculationResult.compliance.art23c2?.status === 'STALE';
  const editable = fund.metadata?.snapshotStatus === 'OPEN' && !saving;
  const report = annual.aperturaFondo2027;

  const update = (patch: Partial<Uses2027>) =>
    dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { utilizzi2027: { ...data, ...patch } } });
  const editFixed = (kind: FixedUse, patch: Partial<FixedUseEvidence2027>) =>
    update({ fixed: { ...data.fixed, [kind]: { ...data.fixed?.[kind], ...patch } } });

  const openFund = (id: string) => {
    returnToArt23(state.hydratedSnapshotKey!, id);
    void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
  };

  const text = (label: string, value: string | undefined, edit: (value: string) => void) => (
    <label className="block text-sm font-medium text-slate-900">
      {label}
      <input className={input} value={value ?? ''} placeholder="Facoltativo" onChange={event => edit(event.target.value)} />
    </label>
  );
  const doc = (label: string, value: string | undefined, edit: (value: string) => void) => (
    <DocumentReference2027 label={label} value={value} onChange={edit} />
  );
  const amount = (label: string, value: number | undefined, policy: string, edit: (value?: number) => void, placeholder = '0,00') => (
    <label className="block text-sm font-medium text-slate-900">
      {label}
      <MonetaryInput
        className={input}
        monetaryPath={policy}
        acceptLocaleDecimal
        value={value ?? ''}
        placeholder={placeholder}
        onChange={event => edit(event.target.value === '' ? undefined : Number(event.target.value))}
      />
    </label>
  );
  const number = (label: string, value: number | undefined, max: number, step: string, edit: (value?: number) => void) => (
    <label className="block text-sm font-medium text-slate-900">
      {label}
      <input
        className={input}
        type="number"
        step={step}
        min="0"
        max={max}
        value={value ?? ''}
        placeholder="0"
        onChange={event => edit(event.target.value === '' ? undefined : Number(event.target.value))}
      />
    </label>
  );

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
    } catch {
      setNotice('Lettura della pratica 2026 non riuscita. Puoi usare gli atti disponibili.');
    } finally {
      setReading(false);
    }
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
      if (!result.success) setNotice(result.error ?? 'Salvataggio da verificare.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Operazione da verificare.');
    } finally {
      setSaving(false);
    }
  }

  function renderCohort(kind: FixedUse, row: FixedCohort, index: number, cohorts: FixedCohort[]) {
    const replace = (patch: Partial<FixedCohort>) =>
      editFixed(kind, { cohorts: cohorts.map(item => (item.id === row.id ? { ...item, ...patch } : item)) });
    return (
      <fieldset key={row.id} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3" data-testid={'uses-cohort-' + kind}>
        <legend className="px-1 text-xs font-semibold text-slate-700">Gruppo {index + 1}</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {kind === 'allowance' && (
            <label className="block text-sm font-medium text-slate-900">
              Area di inquadramento
              <select
                className={input}
                value={row.area ?? ''}
                onChange={event => replace({ area: (event.target.value || undefined) as AllowanceArea | undefined })}
              >
                <option value="">Seleziona area</option>
                {Object.entries(allowanceTable).map(([id, rate]) => (
                  <option value={id} key={id}>
                    {rate.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {number('Unità interessate', row.units, 1000000, '1', units => replace({ units }))}
          {number('Percentuale di lavoro (%)', row.percent, 100, '0.01', percent => replace({ percent }))}
          {kind === 'allowance' ? (
            <>
              {number('Mesi gennaio–giugno (max 6)', row.firstMonths, 6, '0.01', firstMonths => replace({ firstMonths }))}
              {number('Mesi luglio–dicembre (max 6)', row.secondMonths, 6, '0.01', secondMonths => replace({ secondMonths }))}
              {row.area && (
                <p className="sm:col-span-3 text-xs text-slate-600">
                  Tabella C · <strong>{money(allowanceTable[row.area].ordinary)}</strong>/mese (gen–giu) e{' '}
                  <strong>+{money(allowanceTable[row.area].increment)}</strong> da luglio 2027 (totale{' '}
                  {money(allowanceTable[row.area].ordinary + allowanceTable[row.area].increment)}/mese).
                </p>
              )}
            </>
          ) : (
            <>
              {number('Mesi di spettanza (max 12)', row.months, 12, '0.01', months => replace({ months }))}
              {amount('Importo mensile unitario a carico del Fondo (€)', row.fundMonthly, path + 'fixed.' + kind + '.cohorts.' + index + '.fundMonthly', fundMonthly =>
                replace({ fundMonthly })
              )}
            </>
          )}
        </div>
        <button type="button" className={link} onClick={() => editFixed(kind, { cohorts: cohorts.filter(item => item.id !== row.id) })}>
          Rimuovi gruppo
        </button>
      </fieldset>
    );
  }

  return (
    <section id="disponibilita-contrattazione-2027" className={'space-y-4 ' + fund2027Surface}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xl font-bold text-[#1b0e0e]">1 · Destinazioni fisse consolidate (Art. 38, c. 1)</h3>
          <p className="text-xs text-slate-600">
            Prelievi obbligatori a carico della parte stabile prima del riparto contrattato. Per differenziali (F01–F02) e comparto (F03) puoi usare il calcolo automatico da Personale in servizio o inserire manualmente l’importo documentato.
          </p>
        </div>
        <span className={badgeFixed}>Natura F · Fisso</span>
      </div>

      <div className="flex flex-wrap gap-3">
        {needsCalculation && (
          <button type="button" className={link} disabled={state.isLoading} onClick={() => void performLocalCalculation()}>
            Ricalcola il Fondo
          </button>
        )}
        {local('prospetto-utilizzo-2027', 'Apri il prospetto di utilizzo 2027')}
        <button type="button" className={link} onClick={() => openFund('prospetto-costituzione-2027')}>
          Torna al prospetto di costituzione
        </button>
        <button type="button" className={link} onClick={() => openFund('verifica-art23-2027')}>
          Apri la verifica complessiva del limite
        </button>
      </div>

      <div id="riepilogo-disponibilita-2027" tabIndex={-1} className={'grid gap-2 sm:grid-cols-2 text-sm ' + fund2027Panel} aria-live="polite">
        <strong className="sm:col-span-2 text-slate-900" data-testid="uses-status">
          {view.issues.length ? 'Disponibilità in simulazione · riscontri da completare' : 'Disponibilità documentata'}
        </strong>
        <p>
          Fondo dopo le decurtazioni <strong data-testid="uses-fund-total">{money(view.total)}</strong> ·{' '}
          {view.constituted ? 'Fondo costituito' : 'Costituzione in bozza'}
        </p>
        <p>Stato di adozione dell’atto · {constitutionAdoptionLabel(fund.annualData)}</p>
        <p>
          Composizione netta · stabile {money(view.stable)} · variabile {money(view.variable)}
        </p>
        <p>
          {view.fixedReportLabel} <strong data-testid="uses-fixed">{money(view.fixedReportAmount)}</strong>
        </p>
        <p>
          Totale disponibile per gli utilizzi <strong data-testid="uses-available">{money(view.available)}</strong>
        </p>
        <p>
          Disponibilità con destinazione vincolata <strong data-testid="uses-restricted">{money(view.restricted)}</strong>
        </p>
        <p>
          Residuo libero da ripartire <strong data-testid="uses-free">{money(view.free)}</strong>
        </p>
        <p className="sm:col-span-2 text-xs text-slate-700">
          Composizione del residuo libero da ripartire · stabile {money(view.stableFree)} · variabile {money(view.variableFree)}.
        </p>
        {!!view.stableGap && (
          <p className="font-semibold text-red-800 sm:col-span-2" data-testid="uses-stable-gap">
            Oneri fissi scoperti sulla stabile {money(view.stableGap)}. Verifica gli oneri e la composizione del Fondo.
          </p>
        )}
      </div>

      {view.issues.length > 0 && (
        <ul className="list-disc space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 pl-7 text-xs text-amber-950">
          {view.issues.map((issue, index) => (
            <li key={issue.source + index}>
              <strong>{issue.title}.</strong> {issue.message}{' '}
              {issue.source === 'prospetto-costituzione-2027' ? (
                <button type="button" className={link} onClick={() => openFund(issue.source)}>
                  Apri costituzione
                </button>
              ) : (
                local(issue.source, 'Apri la scheda')
              )}
            </li>
          ))}
        </ul>
      )}

      {(report?.conditions || report?.missingEvidence) && (
        <p className="text-xs text-slate-700">
          Riscontri 2026 · {report.conditions} {report.missingEvidence}
        </p>
      )}

      <fieldset disabled={!editable} className="space-y-3">
        <legend className="sr-only">Oneri fissi consolidati</legend>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className={link} onClick={read2026} disabled={reading}>
            Consulta gli oneri della pratica 2026 (riferimento)
          </button>
          <span className="text-xs text-slate-600">I dati 2026 hanno solo valore di confronto; prima della conferma acquisire le spettanze 2027.</span>
        </div>

        {view.rows.map(row => {
          const { kind } = row;
          const meta = fixedUseMeta[kind];
          const e = data.fixed?.[kind] ?? {};
          const cohorts = e.cohorts ?? [];
          const hasDocs = Boolean(e.source?.trim() || e.period?.trim() || (kind === 'allowance' && data.decree?.trim()));
          const showDocs = docOpenMap[kind] ?? hasDocs;

          return (
            <details key={kind} id={'fixed-' + kind} className={block} data-testid={'uses-fixed-' + kind}>
              <summary className="cursor-pointer font-semibold text-slate-900 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="mr-2 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-slate-700">{meta.code}</span>
                  {row.title}
                </span>
                <span className="text-sm font-bold text-red-800">{money(row.effective)}</span>
              </summary>

              <p className="text-xs text-slate-600">
                <strong>Norma:</strong> {meta.normativeRef} · {meta.guidance}
              </p>

              {history && (
                <p className="text-xs text-slate-700">
                  Pratica 2026 · {money(history[kind])}
                  {history[kind] != null && row.document == null && (
                    <>
                      {' '}
                      <button type="button" className={link} onClick={() => importPrevious(kind)}>
                        Riprendi come riferimento in bozza
                      </button>
                    </>
                  )}
                </p>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium text-slate-900">
                  Modalità di quantificazione
                  <select
                    className={input}
                    value={e.mode ?? ''}
                    onChange={event => editFixed(kind, { mode: (event.target.value || undefined) as FixedUseEvidence2027['mode'] })}
                  >
                    <option value="">Da acquisire</option>
                    <option value="document">Inserimento manuale (totale documentato)</option>
                    {(kind === 'allowance' || kind === 'progression') && (
                      <option value="personnel">Calcolo automatico da Personale in servizio</option>
                    )}
                    <option value="aggregate">Calcolo aggregato per gruppi</option>
                    <option value="notApplicable">Inapplicabilità attestata</option>
                  </select>
                </label>

                {amount('Importo manuale a carico del Fondo (€)', row.document, 'distribuzioneRisorseData.' + legacyPaths[kind], value => {
                  dispatch({ type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA', payload: fixedAmountPatch(distribution, kind, value) });
                  editFixed(kind, { imported: false });
                }, 'Da acquisire')}

                {kind === 'allowance' && (
                  <label className="block text-sm font-medium text-slate-900">
                    L’importo manuale include già l’incremento di luglio 2027?
                    <select
                      className={input}
                      value={e.includesIncrement == null ? '' : String(e.includesIncrement)}
                      onChange={event =>
                        editFixed(kind, { includesIncrement: event.target.value === '' ? undefined : event.target.value === 'true' })
                      }
                    >
                      <option value="">Da verificare</option>
                      <option value="true">Sì, incremento luglio–dicembre già compreso</option>
                      <option value="false">No, solo quota preesistente (aggiungi incremento da luglio)</option>
                    </select>
                  </label>
                )}
              </div>

              {e.imported && row.mode !== 'personnel' && (
                <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={false}
                    onChange={event => {
                      if (event.target.checked) editFixed(kind, { imported: false });
                    }}
                  />
                  Prospetto aggiornato al 2027 verificato
                </label>
              )}

              {(kind === 'allowance' || kind === 'progression') && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p>Fonte selezionata · {row.mode ? fixedSourceLabels[row.mode] : 'Da acquisire'}
                      {e.imported && row.mode === 'document' && ' · riporto 2026 da verificare'}</p>
                    <p>Importo nel calcolo · <strong>{money(row.effective)}</strong>
                      {row.effective != null && ' · ' + row.amountStatus.toLowerCase()}</p>
                    <p>Calcolo da Personale in servizio ·{' '}
                      <strong>{row.personnelIssues.length ? 'Da completare' : money(row.personnelAmount)}</strong></p>
                    {row.mode !== 'personnel' && row.personnelDifference != null && (
                      <p className={row.personnelDifference !== 0 ? 'font-semibold text-amber-900' : undefined}>
                        Scostamento da personale (calcolato meno applicato) · {row.personnelDifference > 0 ? '+' : ''}{money(row.personnelDifference)}
                      </p>
                    )}
                    {(row.mode === 'document' || row.mode === 'aggregate')
                      && row.personnelDifference == null && row.comparisonIssues.length > 0 && (
                        <div>
                          <p>Confronto sospeso</p>
                          <ul className="list-disc pl-4">{row.comparisonIssues.map(issue => <li key={issue}>{fundMessage(issue)}</li>)}</ul>
                        </div>
                      )}
                  </div>
                  {row.mode !== 'personnel' && row.personnelAmount != null && !row.personnelIssues.length && (
                    <button type="button" className={btn} onClick={() => editFixed(kind, { mode: 'personnel' })}>
                      Usa calcolo da personale
                    </button>
                  )}
                  <button type="button" className={link} onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'personale')}>
                    Apri Personale in servizio
                  </button>
                </div>
              )}

              {e.mode === 'personnel' &&
                row.personnelIssues.map(issue => (
                  <p key={issue} className="text-xs font-medium text-amber-900">
                    {fundMessage(issue)}
                  </p>
                ))}

              {kind === 'allowance' && (
                <>
                  <div className={'grid gap-2 sm:grid-cols-2 text-xs ' + fund2027Panel} data-testid="uses-allowance-summary">
                    <div className="sm:col-span-2 space-y-1">
                      <p>
                        <strong>Indennità di comparto 2027 (12 mensilità, mai per 13):</strong> dal 1° luglio 2027 scatta l’incremento obbligatorio a carico del Fondo (finanziato prioritariamente ex art. 37, c. 3, lett. b/c).{' '}
                        <button type="button" className={link} onClick={() => openFund('conglobamento-apertura-2027')}>
                          Consulta lo scorporo già recepito nel 2026
                        </button>
                      </p>
                    </div>
                    <p>
                      Gennaio–giugno <strong data-testid="allowance-first">{money(view.allowance.complete ? view.allowance.first : undefined)}</strong>
                    </p>
                    <p>
                      Luglio–dicembre <strong data-testid="allowance-second">{money(view.allowance.complete ? view.allowance.second : undefined)}</strong>
                    </p>
                    <p>
                      Incremento luglio–dicembre <strong data-testid="allowance-increment">{money(view.allowance.complete ? view.allowance.increment : undefined)}</strong>
                    </p>
                    <p>
                      Previsione annua <strong data-testid="allowance-year">{money(view.allowance.complete ? view.allowance.annual : undefined)}</strong>
                    </p>
                    <p>
                      Risorse prioritarie lett. b) o c) <strong>{money(view.allowance.priorityAvailable)}</strong>
                    </p>
                    <p>
                      Quota prioritaria assorbita {view.allowance.incrementEstimated && '(stima) '}
                      <strong>{money(view.allowance.priorityUsed)}</strong>.
                    </p>
                    {view.allowance.priorityUsed != null && (
                      <p>
                        Incremento da coprire con altre risorse stabili{' '}
                        <strong>{money(Math.max(0, view.allowance.increment - view.allowance.priorityUsed))}</strong>.
                      </p>
                    )}
                    {view.allowance.incrementEstimated && (
                      <p className="sm:col-span-2 text-amber-900">
                        Incremento stimato.{' '}
                        {view.allowance.needed
                          ? 'Per applicarlo al Comune acquisisci il decreto di riparto ex art. 43 (L. 199/2025, c. 674) e verifica la quota lett. b).'
                          : 'Verifica l’ente e il finanziamento prioritario nelle risorse stabili.'}
                      </p>
                    )}
                  </div>
                  <button type="button" className={link} onClick={() => openFund(view.allowance.needed ? 'stabile-lettera-b' : 'stabile-lettera-c')}>
                    Apri la risorsa stabile prioritaria
                  </button>
                </>
              )}

              {e.mode === 'aggregate' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Calcolo aggregato per gruppi di personale (unità × % lavoro × mensilità).
                  </p>
                  {cohorts.map((group, index) => renderCohort(kind, group, index, cohorts))}
                  <button
                    type="button"
                    className={link}
                    onClick={() => editFixed(kind, { cohorts: [...cohorts, { id: crypto.randomUUID(), percent: 100 }] })}
                  >
                    Aggiungi gruppo
                  </button>
                </div>
              )}

              <p className="text-xs text-slate-700">
                Riscontro · manuale {money(row.document)} · calcolo aggregato {money(row.aggregate)}
                {row.difference != null && ' · differenza a perimetro omogeneo ' + money(row.difference)} · base attiva:{' '}
                <strong>
                  {row.mode === 'personnel'
                    ? 'elenco del personale 2027'
                    : row.mode === 'aggregate'
                      ? 'calcolo aggregato'
                      : row.mode === 'document'
                        ? 'inserimento manuale documentato'
                        : row.mode === 'notApplicable'
                          ? 'inapplicabilità attestata'
                          : 'da acquisire'}
                </strong>
                .
              </p>

              {/* Riferimenti documentali facoltativi opt-in */}
              <div className="pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                    checked={showDocs}
                    onChange={event => setDocOpenMap(prev => ({ ...prev, [kind]: event.target.checked }))}
                  />
                  <span>Vuoi introdurre i riferimenti documentali o gli estremi degli atti?</span>
                  <span className="text-slate-400">(facoltativo)</span>
                </label>
                {showDocs && (
                  <div className="mt-2 grid gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2">
                    {doc('Fonte del servizio personale', e.source, source => editFixed(kind, { source }))}
                    {text('Periodo di competenza', e.period, period => editFixed(kind, { period }))}
                    {kind === 'allowance' &&
                      view.allowance.needed &&
                      doc('Estremi del decreto di riparto ex art. 43', data.decree, decree => update({ decree }))}
                  </div>
                )}
              </div>

              {local('riepilogo-disponibilita-2027', 'Torna al riepilogo delle disponibilità')}
            </details>
          );
        })}

        {(data.residues?.length ?? 0) > 0 && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <span>
              Nella pratica sono presenti residui pregressi registrati in una versione precedente ({money(view.residueTotal)}). Le economie degli anni precedenti confluiscono già nella Costituzione del Fondo 2027.
            </span>
            <button type="button" className={link} onClick={() => update({ residues: [], residuesReview: undefined })}>
              Rimuovi residui pregressi dalla distribuzione
            </button>
          </div>
        )}

        {!!view.restrictions.length && (
          <section className={block}>
            <h4 className="text-base font-semibold text-slate-900">Vincoli di destinazione dalla costituzione</h4>
            <div className="space-y-1 text-xs text-slate-700">
              {view.restrictions.map(row => (
                <p key={row.id}>
                  <strong>{money(row.amount)}</strong> · {row.destination} · {row.component === 'STABLE' ? 'stabile' : 'variabile'} ·{' '}
                  {row.classification === 'EXCLUDED' ? 'esclusa dal limite' : 'rilevante per il limite'}. {row.act}{' '}
                  <button
                    type="button"
                    className={link}
                    onClick={() => openFund(row.id.startsWith('ART37_VAR:') ? 'risorsa-' + row.id.split(':')[1] : 'prospetto-costituzione-2027')}
                  >
                    Apri la fonte
                  </button>
                </p>
              ))}
            </div>
          </section>
        )}

        <div>
          <button type="button" className={btn} onClick={save} disabled={saving || persistence?.busy || persistence?.blocked || persistence?.saved}>
            {saving || persistence?.busy ? 'Salvataggio…' : persistence?.saved ? 'Salvato' : 'Salva risorse disponibili'}
          </button>
          {notice && (
            <p className="mt-2 text-xs font-medium text-slate-700" role="status">
              {notice}
            </p>
          )}
        </div>
      </fieldset>
    </section>
  );
}
