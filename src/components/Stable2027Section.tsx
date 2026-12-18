import { confirmationAfterEdit } from '../domain/documentReferences2027';
import {
  fund2027Input,
  fund2027LinkBtn,
  fund2027Panel,
  fund2027PrimaryBtn,
  fund2027SecondaryBtn,
  fund2027Surface,
} from './fund2027Appearance';
import { SlideOverDrawer } from './shared/SlideOverDrawer';
import { StatusAlert } from './shared/StatusAlert';
import { DocumentReference2027 } from './DocumentReference2027';
import { useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import type { FundLedgerEntry } from '../domain';
import { presentArt23Verification } from '../domain/art23Verification';
import { reconcileCompartmentOpening } from '../domain/compartmentOpening2027';
import { openingRequirements } from '../domain/fundOpening2027';
import { overtimeFadKeys } from '../domain/overtime2027';
import {
  stable2027Catalog,
  stable2027ExcludedItems,
  stable2027FadKeys,
  type Stable2027Cessation,
  type Stable2027Evidence,
  type Stable2027ExcludedBreakdown,
  type Stable2027ExcludedItemKey,
  type Stable2027RowEvidence,
} from '../domain/stable2027';
import { resolveDl25Instruction2027 } from '../logic/calculation/dl25Instruction2027';
import { resolveOvertime2027 } from '../logic/calculation/overtime2027';
import { resolveStable2027 } from '../logic/calculation/stable2027';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters';
import { focusArt23Source } from './art23Navigation';
import { MonetaryInput } from './shared/MonetaryInput';
import { Dl25Instruction2027Panel } from './Dl25Instruction2027Panel';
import type { FundData } from '../domain';

const field = fund2027Input;
const action = fund2027PrimaryBtn;
const linkStyle = fund2027LinkBtn;
const money = (amount?: number | null) => amount == null ? 'Da acquisire' : formatCurrency(amount);
const root = 'annualData.risorseStabili2027.';
const fadPath = (key: string) => 'fondoAccessorioDipendenteData.' + key;
const art60Key = 'st_art60c2_CCNL2026_decurtazioneIndennitaComparto';
const ripartoLabels = { pending: 'Da verificare', recipient: 'Destinatario', nonRecipient: 'Non destinatario' } as const;

export function Stable2027Section({
  read2026,
  embeddedMode = false,
  dl25DrawerOpen = false,
  onOpenDl25Drawer,
  onCloseDl25Drawer,
}: {
  read2026: () => Promise<FundData | undefined>;
  embeddedMode?: boolean;
  dl25DrawerOpen?: boolean;
  onOpenDl25Drawer?: () => void;
  onCloseDl25Drawer?: () => void;
}) {
  const { state, dispatch, saveState } = useAppContext();
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const { annualData: annual, fondoAccessorioDipendenteData: fad } = state.fundData;
  const opening = annual.aperturaFondo2027 ?? {};
  const active = annual.risorseStabili2027 != null;
  const info = annual.risorseStabili2027 ?? {};
  const result = state.calculationResult;
  const ledger = result?.compliance.art23c2.status === 'STALE' ? undefined : result?.canonicalFund;
  const dl25 = ledger?.entries.find(entry => entry.id === 'DL25_CURRENT');
  const legacyDl25Status = active
    ? (dl25?.provenance as { priorQualification?: FundLedgerEntry['status'] } | undefined)?.priorQualification : dl25?.status;
  const model = resolveStable2027(annual, fad, legacyDl25Status);
  const overtime = resolveOvertime2027(annual, fad);
  const view = presentArt23Verification(result);
  const cessations = info.cessations ?? [];
  const closure = state.fundData.metadata?.snapshotStatus !== 'OPEN';
  const hasAnyTopSource = Boolean(
    info.baseSource?.trim() ||
    info.censusSource?.trim() ||
    info.assimilationSource?.trim() ||
    info.ripartoSource?.trim()
  );
  const [userToggledTopSources, setUserToggledTopSources] = useState<boolean | null>(null);
  const topSourcesVisible = userToggledTopSources ?? hasAnyTopSource;
  const [rowSourcesOpen, setRowSourcesOpen] = useState<Record<string, boolean>>({});
  const [excludedOverflow, setExcludedOverflow] = useState<number | undefined>();
  const breakdown = info.baseExcludedBreakdown ?? {};
  const hasBreakdown = stable2027ExcludedItems.some(item => breakdown[item.key] != null);
  const breakdownTotal = hasBreakdown
    ? FinancialMath.sumAll(...stable2027ExcludedItems.map(item => breakdown[item.key] ?? 0))
    : undefined;
  const displayedExcluded =
    excludedOverflow != null
      ? excludedOverflow
      : breakdownTotal != null
      ? breakdownTotal
      : model.base != null && info.baseSubject != null && info.baseSubject <= model.base
      ? FinancialMath.subtractExact(model.base, info.baseSubject)
      : undefined;
  const additions = model.rows.filter(row => row.qualified && !model.overlapIssue);
  const newTotal = FinancialMath.sumAll(...additions.map(row => row.newAmount), overtime.stableAddition);
  const newSubject = FinancialMath.sumAll(...additions.filter(row => !row.excluded).map(row => row.newAmount), overtime.stableAddition);
  const provisional = active && model.base != null && ledger
    ? FinancialMath.sumAll(ledger.verifiedStableTotal, model.certified ? 0 : model.base) : undefined;
  const definitive = active && ledger?.stableTotal != null && model.baseQualified && !model.overlapIssue && !overtime.stablePending && !overtime.deductionPending;
  const start = () => dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { risorseStabili2027: info } });
  const edit = (patch: Partial<Stable2027Evidence>) =>
    dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { risorseStabili2027: { ...info, ...patch } } });
  function updateExcludedBreakdown(key: Stable2027ExcludedItemKey, value?: number) {
    const nextBreakdown: Stable2027ExcludedBreakdown = { ...breakdown, [key]: value };
    const nextHasAny = stable2027ExcludedItems.some(item => nextBreakdown[item.key] != null);
    const nextTotal = FinancialMath.sumAll(...stable2027ExcludedItems.map(item => nextBreakdown[item.key] ?? 0));
    let nextBaseSubject: number | undefined;
    if (model.base != null && nextHasAny) {
      if (nextTotal > model.base) {
        setExcludedOverflow(nextTotal);
        nextBaseSubject = undefined;
      } else {
        setExcludedOverflow(undefined);
        nextBaseSubject = FinancialMath.subtractExact(model.base, nextTotal);
      }
    } else {
      setExcludedOverflow(undefined);
      nextBaseSubject = undefined;
    }
    const dl25Patch =
      key === 'dl25UpTo2026'
        ? value !== undefined
          ? { dl25: { ...annual.dl25, priorCumulativeApplied: value } }
          : annual.dl25?.priorCumulativeApplied === breakdown.dl25UpTo2026
          ? { dl25: { ...annual.dl25, priorCumulativeApplied: undefined } }
          : {}
        : {};
    dispatch({
      type: 'UPDATE_ANNUAL_DATA',
      payload: {
        risorseStabili2027: { ...info, baseExcludedBreakdown: nextBreakdown, baseSubject: nextBaseSubject },
        ...dl25Patch,
      },
    });
  }
  function setAllExcludedZero() {
    if (model.base == null) return;
    const zeroBreakdown: Stable2027ExcludedBreakdown = {
      ...breakdown,
      incr8320: 0,
      diff2018: 0,
      incr8450: 0,
      diff2022: 0,
      diffB3D3: 0,
      incr014Ms2021: 0,
      dl25UpTo2026: 0,
      otherExcluded: 0,
    };
    setExcludedOverflow(undefined);
    dispatch({
      type: 'UPDATE_ANNUAL_DATA',
      payload: {
        risorseStabili2027: { ...info, baseExcludedBreakdown: zeroBreakdown, baseSubject: model.base },
        dl25: { ...annual.dl25, priorCumulativeApplied: annual.dl25?.priorCumulativeApplied ?? 0 },
      },
    });
  }
  function editRow(letter: keyof NonNullable<Stable2027Evidence['rows']>, patch: Stable2027RowEvidence) {
    edit({ rows: { ...info.rows, [letter]: { ...info.rows?.[letter], confirmed: confirmationAfterEdit(patch, info.rows?.[letter]?.confirmed), ...patch } } });
  }
  function writeFad(key: keyof typeof fad, value?: number) {
    dispatch({ type: 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA', payload: { [key]: value } });
  }
  function editCessations(rows: Stable2027Cessation[], confirmed = false) {
    edit({ cessations: rows, rows: { ...info.rows, e: { ...info.rows?.e, confirmed } } });
  }
  const changeCessation = (id: string, patch: Partial<Stable2027Cessation>) =>
    editCessations(cessations.map(row => row.id === id ? { ...row, ...patch } : row), confirmationAfterEdit(patch, info.rows?.e?.confirmed));
  const amount = (label: string, value: number | undefined, path: string, change: (value?: number) => void) =>
    <label>{label}<MonetaryInput acceptLocaleDecimal className={field} monetaryPath={path} value={value ?? ''}
      placeholder="Da acquisire" onChange={event => change(event.target.value === '' ? undefined : Number(event.target.value))} /></label>;
  const act = (label: string, value: string | undefined, change: (value: string) => void) =>
    <DocumentReference2027 label={label} value={value} onChange={change} />;

  return <details id="risorse-stabili-2027" open={embeddedMode || undefined} className={fund2027Surface}>
    <summary className="cursor-pointer text-[15px] font-semibold flex flex-wrap items-center justify-between gap-2">
      <span>Risorse stabili 2027 e incrementi consolidati</span>
      <span className="text-[12.5px] font-normal text-slate-600 fp-tabular">
        {active ? `Totale stabile: ${money(definitive ? ledger?.stableTotal : provisional)}` : 'Da avviare'}
      </span>
    </summary>
    <div className="mt-4 space-y-4">
      {!embeddedMode && (
        <section className="space-y-2 rounded-[8px] border border-slate-200 p-3">
          <h3 className="font-semibold">Importo Unico Consolidato · art. 37, comma 2, CCNL 28.10.2026</h3>
          <p className="text-xs text-slate-600">
            Riferimento contrattuale: art. 37, comma 2 e Dichiarazione Congiunta n. 1, CCNL 28.10.2026
            (confluiscono nell’unico importo consolidato tutti gli importi e incrementi stabili dei
            precedenti CCNL certificati nel 2026).
          </p>
          <p className="fp-tabular">Importo Unico Consolidato (da Parte stabile certificata 2026) <strong data-testid="stable-2027-base">{money(model.base)}</strong>
            {' · '}{model.certified ? 'Stabile certificata' : model.base != null ? 'Base provvisoria' : 'Da acquisire'}</p>
          {[opening.determination, opening.schedule, opening.review, opening.conditions].filter(Boolean).map((text, index) => <p key={index}>{text}</p>)}
          {!model.certified && <p>Verifica la base nella scheda di apertura. {opening.area === 'management'
            ? 'Acquisisci il parere sul Fondo del personale non dirigente. '
            : ''}{openingRequirements(opening).join(' · ') || 'Conferma gli atti della base 2026.'}</p>}
          <button type="button" className={linkStyle} onClick={() => focusArt23Source('apertura-stabile-2026')}>Apri Parte stabile certificata 2026</button>
        </section>
      )}
      {!active ? <div className="space-y-3">
        <p className="text-[13px] text-slate-700">Avvia la ricostruzione dalla base 2026. Le voci storiche della stabile confluiscono nell’importo consolidato; le nuove quote si registrano qui.</p>
        <button type="button" className={action} disabled={closure} onClick={start}>Avvia la ricostruzione della stabile</button>
      </div> : <fieldset disabled={closure || saving} className="space-y-4">
        <legend className="sr-only">Istruttoria risorse stabili 2027</legend>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="md:col-span-2 rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-semibold text-slate-900">
                  Riparto dell’Importo Unico Consolidato (quota non rilevante ai fini Art. 23, c. 2)
                </p>
                <p className="text-xs text-slate-600 fp-tabular">
                  Importo Unico Consolidato 2027:{' '}
                  {embeddedMode ? <strong data-testid="stable-2027-base">{money(model.base)}</strong> : <strong>{money(model.base)}</strong>}{' '}
                  <span className="text-slate-500">(già al netto del conglobamento indennità di comparto 2026)</span>
                </p>
              </div>
              <button
                type="button"
                disabled={model.base == null}
                onClick={setAllExcludedZero}
                className={fund2027SecondaryBtn}
              >
                Nessuna voce esclusa (imposta € 0,00)
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {stable2027ExcludedItems.map(item => (
                <div key={item.key} className="rounded-[6px] border border-slate-200 bg-white p-2.5">
                  <label className="block text-xs font-medium text-slate-800">
                    <span>{item.label} (€)</span>
                    <MonetaryInput
                      acceptLocaleDecimal
                      className={`${field} fp-tabular`}
                      monetaryPath={`${root}baseExcludedBreakdown.${item.key}`}
                      disabled={model.base == null}
                      value={breakdown[item.key] ?? ''}
                      placeholder="0,00"
                      onChange={event =>
                        updateExcludedBreakdown(
                          item.key,
                          event.target.value === '' ? undefined : Number(event.target.value)
                        )
                      }
                    />
                  </label>
                  <p className="mt-1 text-[11px] text-slate-500">{item.reference}</p>

                  {item.key === 'dl25UpTo2026' &&
                    annual.dl25?.priorCumulativeApplied != null &&
                    breakdown.dl25UpTo2026 == null && (
                      <p className="mt-1 text-[11px] text-slate-700 fp-tabular">
                        Dato presente in istruttoria Decreto PA:{' '}
                        <strong>{formatCurrency(annual.dl25.priorCumulativeApplied)}</strong>{' '}
                        <button
                          type="button"
                          className="font-semibold text-[#C8102E] underline"
                          onClick={() =>
                            updateExcludedBreakdown('dl25UpTo2026', annual.dl25!.priorCumulativeApplied)
                          }
                        >
                          Riporta qui
                        </button>
                      </p>
                    )}

                  {item.key === 'otherExcluded' && (breakdown.otherExcluded ?? 0) > 0 && (
                    <label className="mt-2 block text-[11px] text-slate-700">
                      <span>Descrizione altre voci escluse (facoltativo)</span>
                      <input
                        className={field}
                        placeholder="Es. Norma o titolo di esclusione"
                        value={breakdown.otherNote ?? ''}
                        onChange={event =>
                          edit({
                            baseExcludedBreakdown: { ...breakdown, otherNote: event.target.value },
                          })
                        }
                      />
                    </label>
                  )}
                </div>
              ))}
            </div>

            <div className="rounded-[6px] border border-slate-200 bg-white p-3 text-xs space-y-1.5 fp-tabular">
              <p className="text-slate-800">
                Totale «di cui» che NON rileva ai fini del limite Art. 23, c. 2:{' '}
                <strong data-testid="stable-2027-base-excluded">{money(displayedExcluded)}</strong>
                {!hasBreakdown && displayedExcluded != null && (
                  <span className="ml-1 text-slate-500">
                    (valore totale ereditato: compila le voci sopra per dettagliarlo)
                  </span>
                )}
              </p>
              {excludedOverflow != null && model.base != null ? (
                <StatusAlert variant="error">
                  La somma delle voci escluse ({formatCurrency(excludedOverflow)}) non può superare
                  l’Importo Unico Consolidato ({formatCurrency(model.base)}).
                </StatusAlert>
              ) : model.base != null && info.baseSubject != null && info.baseSubject <= model.base ? (
                <p className="text-emerald-700 font-medium">
                  ↳ di cui quota rilevante per il limite Art. 23, c. 2 (calcolata per differenza):{' '}
                  <strong data-testid="stable-2027-base-subject">{formatCurrency(info.baseSubject)}</strong>{' '}
                  (a cui si aggiunge il computo figurativo del conglobamento art. 60).
                </p>
              ) : model.base != null && info.baseSubject != null && info.baseSubject > model.base ? (
                <StatusAlert variant="error">
                  La quota rilevante registrata supera l’Importo Unico Consolidato (
                  {formatCurrency(model.base)}): compila le voci escluse sopra.
                </StatusAlert>
              ) : null}
            </div>
          </div>
          <p>Computo figurativo per conglobamento art. 60 <strong>{money(opening.compartment60
            ? reconcileCompartmentOpening(opening).figurative : fad[art60Key])}</strong>.
            {' '}<button type="button" className={linkStyle} onClick={() => focusArt23Source('conglobamento-apertura-2027')}>Apri il raccordo 2026–2027</button></p>
          <p>Lo scorporo già recepito concorre figurativamente alle verifiche. La base economica è quella netta riportata dal 2026.</p>
          <div className="md:col-span-2">
            <label>Dipendenti destinatari al 31 dicembre 2023 (per incrementi CCNL 28.10.2026)
              <input className={field} type="number" step="1" min="0" placeholder="Da acquisire" value={info.census ?? ''}
                onChange={event => {
                  const raw = event.target.value;
                  edit({ census: raw === '' ? undefined : Number(raw), rows: {
                    ...info.rows, a: { ...info.rows?.a, confirmed: false }, c: { ...info.rows?.c, confirmed: false },
                  } });
                }} />
              <span className="mt-1 block text-xs text-slate-600">
                Serve al calcolo automatico degli incrementi stabili del CCNL 28.10.2026 (esclusi dal limite Art. 23): art. 37, c. 3, lett. a) € 52/anno dal 1° gennaio 2027 (€ 104 per ASP/assimilati) e, se non destinatario del riparto ex art. 43, lett. c) € 164,75/anno dal 1° luglio 2027 (50% sul 2027).
              </span>
              {info.census != null && Number.isSafeInteger(info.census) && info.census >= 0 && (() => {
                const rowA = model.rows.find(r => r.letter === 'a')?.gross;
                const rowC = model.rows.find(r => r.letter === 'c')?.gross;
                return (
                  <span className="mt-1 block text-xs text-emerald-700">
                    Calcolo automatico → lett. a): {formatCurrency(rowA ?? 0)}
                    {rowC != null ? ` · lett. c) lug–dic 2027: ${formatCurrency(rowC)}` : ''}
                  </span>
                );
              })()}
            </label>
          </div>
          {annual.entityClassification?.entityType !== 'ASP' && (
            <div className="md:col-span-2 rounded border border-slate-200 bg-slate-50/60 px-3 py-2">
              <label className="flex items-start gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="mt-0.5 rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
                  checked={info.assimilated === true}
                  onChange={event =>
                    edit({
                      assimilated: event.target.checked,
                      rows: { ...info.rows, a: { ...info.rows?.a, confirmed: false } },
                    })
                  }
                />
                <span className="font-medium text-slate-800">
                  Ente assimilato alle ASP (ex IPAB) ai sensi del CCNQ
                </span>
              </label>
              <p className="mt-1 pl-6 text-xs text-slate-600">
                Spunta solo per enti diversi da Comuni e Province formalmente assimilati alle Aziende
                pubbliche di servizi alla persona (ASP) ai sensi del CCNQ sui comparti: raddoppia
                l’incremento stabile lett. a) da € 52,00 a € 104,00 annui per dipendente al 31.12.2023.
              </p>
            </div>
          )}
        </div>
        <section className="space-y-2 rounded border p-3" aria-label="Applicabilità delle lettere b) e c)">
          <h3 className="font-semibold">
            Finanziamento aumento indennità di comparto dal 1° luglio 2027 · Riparto ex art. 43 (lett. b e c)
          </h3>
          <p className="text-xs text-slate-600">
            L’aumento dell’indennità di comparto dal 1° luglio 2027 (art. 37, c. 3, CCNL 28.10.2026,
            escluso dal limite Art. 23) si finanzia con uno solo di questi due canali alternativi:
            trasferimento statale ai Comuni (lett. b) oppure quota automatica di € 164,75/anno (50%
            sul 2027) per gli enti non destinatari (lett. c).
          </p>
          <p className="text-xs text-slate-800">
            Esito del riscontro: <strong>{ripartoLabels[model.ripartoStatus]}</strong>
            {model.ripartoSource && ` · ${model.ripartoSource}`}{' '}
            <span className="text-slate-600">
              {model.ripartoStatus === 'recipient'
                ? '→ attiva la voce b) (importo del decreto statale) e rende inapplicabile la voce c).'
                : model.ripartoStatus === 'nonRecipient'
                ? '→ attiva il calcolo automatico della voce c) (€ 164,75/anno × 50% sul 2027) e rende inapplicabile la voce b).'
                : '→ le voci b) e c) restano sospese finché non si registra l’esito.'}
            </span>
          </p>
          {model.entity === 'COMUNE' && (
            <>
              <label className="block">
                <span>Il Comune è destinatario del riparto statale (art. 1, c. 674, L. 199/2025)?</span>
                <select
                  className={field}
                  value={info.ripartoStatus ?? ''}
                  onChange={event =>
                    edit({
                      ripartoStatus: event.target.value as Stable2027Evidence['ripartoStatus'],
                      rows: {
                        ...info.rows,
                        b: { ...info.rows?.b, confirmed: false },
                        c: { ...info.rows?.c, confirmed: false },
                      },
                    })
                  }
                >
                  <option value="" disabled>
                    Seleziona un esito
                  </option>
                  <option value="pending">
                    Da verificare (decreto di riparto non ancora verificato)
                  </option>
                  <option value="recipient">
                    Destinatario (attiva lett. b — trasferimento statale)
                  </option>
                  <option value="nonRecipient">
                    Non destinatario (attiva lett. c — calcolo automatico € 164,75/anno)
                  </option>
                </select>
              </label>
              <p className="text-xs text-slate-600">
                Se il provvedimento o l’elenco statale non è ancora disponibile, lascia «Da verificare».
                Registra «Non destinatario» se il Comune risulta escluso dal riparto.
              </p>
            </>
          )}
        </section>
        <div className="pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-slate-300 text-[#C8102E] focus:ring-[#C8102E]"
              checked={topSourcesVisible}
              onChange={event => setUserToggledTopSources(event.target.checked)}
            />
            <span>Vuoi introdurre le fonti del quadro documentale?</span>
            <span className="text-slate-400">(facoltativo)</span>
          </label>
          {topSourcesVisible && (
            <div className="mt-3 space-y-2 rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-3">
              <DocumentReference2027 label="Fonte del perimetro della base 2026" value={info.baseSource} onChange={baseSource => edit({ baseSource })} />
              {act('Fonte della consistenza al 31 dicembre 2023', info.censusSource, censusSource => edit({ censusSource }))}
              {info.assimilated && act('Riscontro dell’assimilazione ad ASP', info.assimilationSource, assimilationSource => edit({ assimilationSource }))}
              {model.entity === 'COMUNE' && act('Fonte del riscontro sul riparto', info.ripartoSource, ripartoSource => edit({ ripartoSource }))}
            </div>
          )}
        </div>
        <div id="totale-stabile-2027" tabIndex={-1} className={"scroll-mt-32 fp-tabular " + fund2027Panel} aria-live="polite">
          <p>Nuove quote stabili documentate <strong data-testid="stable-2027-additions">{money(newTotal)}</strong>
            {' · '}quota rilevante <strong data-testid="stable-2027-new-subject">{money(newSubject)}</strong></p>
          <p>{definitive ? 'Totale stabile risultante' : 'Totale stabile provvisorio con le quote disponibili'}{' '}
            <strong data-testid="stable-2027-total">{money(definitive ? ledger?.stableTotal : provisional)}</strong></p>
          <p data-testid="stable-2027-limit">Verifica complessiva · {view.outcome}{view.forecast && ' · Previsionale'} · {view.isOverLimit ? 'Eccedenza' : 'Margine'} {view.formattedGap}</p>
          {model.certified && !model.baseQualified && <p>Indica la quota dell’Importo Unico Consolidato che non rileva ai fini del limite Art. 23 (inserisci 0 se nessuna voce è esclusa) prima di verificare il limite.</p>}
          {model.overlapIssue && <StatusAlert variant="error">{model.overlapIssue}</StatusAlert>}
          <button type="button" className={linkStyle} onClick={() => focusArt23Source('verifica-art23-2027')}>Apri la verifica complessiva del limite</button>
        </div>
        {model.rows.map(row => {
          const letter = row.letter;
          const e = info.rows?.[letter] ?? {};
          if (letter === 'd') {
            if (embeddedMode && onOpenDl25Drawer) {
              const dl25View = resolveDl25Instruction2027(annual, fad, state.fundData.fondoElevateQualificazioniData);
              return (
                <section
                  key={letter}
                  id="istruttoria-dl25-2027"
                  tabIndex={-1}
                  className="scroll-mt-32 rounded-[8px] border border-slate-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3"
                  data-testid="stable-letter-d"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-semibold text-[13.5px] text-slate-900">
                        d) {stable2027Catalog.d.name}
                      </h4>
                      <span className="rounded-[6px] border border-slate-200 bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {stable2027Catalog.d.shortRef}
                      </span>
                      <span className="rounded-[6px] bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        Esclusa dal limite Art. 23
                      </span>
                    </div>
                    <p className="text-[12.5px] text-slate-600 fp-tabular">
                      Stato: <strong>{dl25View.status}</strong> · Soglia 48%: <strong>{money(dl25View.threshold)}</strong> · Capacità residua: <strong>{money(dl25View.remaining)}</strong> · Importo 2027: <strong>{money(dl25View.gross)}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenDl25Drawer}
                    className={fund2027SecondaryBtn}
                  >
                    Apri istruttoria Decreto PA
                  </button>
                </section>
              );
            }
            return <Dl25Instruction2027Panel key={letter} read2026={read2026} legacyQualified={row.qualified} />;
          }
          const config = stable2027Catalog[letter];
          const basePath = root + 'rows.' + letter + '.';
          const operative = row.qualified && !model.overlapIssue;
          const label = row.inapplicable || operative && row.absent ? 'Inapplicabile'
            : operative ? (row.gross === 0 ? 'Zero documentato' : 'Documentato') : row.gross == null ? 'Da acquisire' : 'In bozza';
          return <details id={'stabile-lettera-' + letter} className="scroll-mt-32 rounded-[8px] border border-slate-200 bg-white p-3.5" key={letter} data-testid={'stable-letter-' + letter}>
            <summary className="cursor-pointer font-semibold text-[13.5px] fp-tabular">
              {letter}) {config.name}
              <span className="ml-1.5 text-xs font-normal text-slate-500">({config.shortRef})</span>
              {' · '}{label}{operative && !row.absent ? ' · ' + money(row.newAmount) : ''}
            </summary>
            <div className="mt-2 space-y-3">
              <p className="text-xs font-medium text-slate-600">
                Riferimento contrattuale: {config.reference}
              </p>
              <p>{config.basis}</p>
              <p>Ai fini del limite · {letter === 'f' && !e.treatment ? 'Da qualificare' : row.excluded ? 'Esclusa' : 'Rilevante'}.</p>
              <p className="text-xs text-slate-600">{config.limitReference}</p>
              {!row.inapplicable && <>
                {letter === 'c' && <p>Valore annuo {money(model.cAnnual)} · competenza luglio–dicembre 2027 {money(row.gross)}.</p>}
                {['e', 'f', 'g'].includes(letter) && <label className="flex items-center gap-2"><input type="checkbox" checked={e.absent === true}
                  onChange={event => editRow(letter, { absent: event.target.checked })} /> Presupposto assente o facoltà non esercitata, come da riscontro</label>}
                {!e.absent && letter === 'e' && <div className="space-y-2">
                  {model.cessationRows.map((person, index) => <fieldset className="grid gap-2 rounded border p-2 md:grid-cols-2" key={person.id}>
                    <legend>Cessazione {index + 1}</legend>
                    {act('Riferimento univoco della riga del prospetto', person.reference, reference => changeCessation(person.id, { reference }))}
                    <label>Anno di cessazione<input className={field} type="number" value={person.year ?? ''} placeholder="Da acquisire"
                      onChange={event => changeCessation(person.id, { year: event.target.value === '' ? undefined : Number(event.target.value) })} /></label>
                    {(['ria', 'personal', 'thirteenth'] as const).map((key, idx) =>
                      <div key={key}>{amount(['RIA mensile (€)', 'Assegno ad personam mensile (€)', 'Quota annua di tredicesima (€)'][idx],
                        person[key], root + 'cessations.' + index + '.' + key, value => changeCessation(person.id, { [key]: value }))}</div>)}
                    <p>Valore annuo {money(person.amount)} · confluenza {person.year === 2026 ? '2027' : 'da verificare'}</p>
                    <button className={linkStyle} type="button" onClick={() => editCessations(cessations.filter(row => row.id !== person.id))}>Rimuovi cessazione {index + 1}</button>
                  </fieldset>)}
                  <button type="button" className={linkStyle} onClick={() => editCessations([...cessations, { id: crypto.randomUUID(), year: 2026 }])}>Aggiungi cessazione</button>
                  {!cessations.length && fad[stable2027FadKeys.e] != null && <p>Voce RIA del catalogo precedente {money(fad[stable2027FadKeys.e])}. Riconciliala con il prospetto delle cessazioni e il consolidato.</p>}
                </div>}
                {!e.absent && ['b', 'f', 'g'].includes(letter) && amount(
                  letter === 'b' ? 'Risorse trasferite al netto di oneri riflessi e IRAP (€)' : 'Importo stanziato per il 2027 (€)',
                  row.gross, letter === 'g' ? fadPath(stable2027FadKeys[letter]) : basePath + 'amount',
                  value => {
                    if (letter === 'g') {
                      writeFad(stable2027FadKeys[letter], value);
                      editRow(letter, {});
                    } else editRow(letter, { amount: value });
                  })}
                {letter === 'g' && <button type="button" className={linkStyle}
                  onClick={() => focusArt23Source('istruttoria-art33-2027')}>Consulta l’adeguamento del limite art. 33</button>}
                {!e.absent && letter === 'f' && <div className="space-y-2">
                  <label>Trattamento ai fini del limite<select className={field} value={e.treatment ?? ''}
                    onChange={event => editRow(letter, { treatment: (event.target.value || undefined) as Stable2027RowEvidence['treatment'] })}>
                    <option value="">Da verificare</option><option value="subject">Rilevante</option><option value="excluded">Esclusa per legge</option>
                  </select></label>
                  {e.treatment === 'excluded' && <label className="flex items-center gap-2"><input type="checkbox" checked={e.exclusionVerified ?? !!e.exclusionSource?.trim()}
                    onChange={event => editRow(letter, { exclusionVerified: event.target.checked })} /> Titolo di esclusione dal limite verificato</label>}
                </div>}
                {letter !== 'a' && letter !== 'c' && (() => {
                  const hasRowSource = Boolean(
                    e.source?.trim() || (letter === 'f' && e.treatment === 'excluded' && e.exclusionSource?.trim())
                  );
                  const rowSourceVisible = rowSourcesOpen[letter] ?? hasRowSource;
                  return (
                    <div className="pt-1">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          className="rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
                          checked={rowSourceVisible}
                          onChange={event => setRowSourcesOpen(prev => ({ ...prev, [letter]: event.target.checked }))}
                        />
                        <span>Vuoi introdurre i riferimenti documentali della voce?</span>
                        <span className="text-slate-400">(facoltativo)</span>
                      </label>
                      {rowSourceVisible && (
                        <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                          <DocumentReference2027 label="Atto, fonte e presupposto" value={e.source} onChange={source => editRow(letter, { source })} />
                          {!e.absent && letter === 'f' && e.treatment === 'excluded' &&
                            act('Titolo di esclusione dal limite', e.exclusionSource, exclusionSource => editRow(letter, { exclusionSource }))}
                        </div>
                      )}
                    </div>
                  );
                })()}
                {(() => {
                  const isNewFrom2027 = letter === 'a' || letter === 'b' || letter === 'c';
                  return (
                    <>
                      {!e.absent && !isNewFrom2027 && amount('Quota già compresa nella base 2026 (€)', row.included, basePath + 'included', included => editRow(letter, { included }))}
                      <p>Competenza 2027 {money(row.gross)}{!isNewFrom2027 && <> · già compresa {money(row.included)}</>} · nuova iscrizione {money(operative ? row.newAmount : null)}
                        {' · '}quota rilevante {money(operative ? row.excluded ? 0 : row.newAmount : null)}.</p>
                    </>
                  );
                })()}
                {row.issue && <p className="text-sm text-amber-900">{row.issue}</p>}
                <button type="button" className={action} disabled={!!row.issue || operative}
                  onClick={() => editRow(letter, { confirmed: true })}>Conferma voce {letter}</button>
              </>}
            </div>
          </details>;
        })}
        <section data-testid="stable-letter-h" className="space-y-2 rounded border p-3">
          <h3 className="font-semibold">
            h) {stable2027Catalog.h.name}
            <span className="ml-1.5 text-xs font-normal text-slate-500">
              ({stable2027Catalog.h.shortRef})
            </span>
          </h3>
          <p className="text-xs font-medium text-slate-600">
            Riferimento contrattuale: {stable2027Catalog.h.reference}
          </p>
          <p>{stable2027Catalog.h.basis} Rilevante ai fini del limite.</p>
          <p>Già compresa {annual.straordinario2027?.stable?.confirmed && annual.straordinario2027.stable.consolidated
            ? money(fad[overtimeFadKeys.stable]) : annual.straordinario2027?.stable?.confirmed ? money(0) : 'Da verificare nella scheda straordinario'}
            {' · '}Nuova quota confermata {overtime.stableAddition > 0 ? money(overtime.stableAddition) : 'Nessuna nuova quota confermata'}.</p>
          {annual.straordinario2027?.stable?.act && <p>{annual.straordinario2027.stable.act}</p>}
          <button type="button" className={linkStyle} onClick={() => focusArt23Source('risorse2027-straordinario')}>Apri la scheda straordinario</button>
        </section>
        <button type="button" className={linkStyle} onClick={() => focusArt23Source('variabili-decurtazioni-2027')}>Prosegui a Risorse variabili 2027</button>
        <button type="button" className={linkStyle} onClick={() => focusArt23Source('prospetto-costituzione-2027')}>Apri il prospetto di costituzione 2027</button>
        <button type="button" className={action} onClick={async () => {
          setNotice('');
          setSaving(true);
          try {
            const saved = await saveState();
            setNotice(saved.success ? 'Risorse stabili salvate nella pratica 2027.' : saved.error ?? 'Salvataggio da verificare.');
          } finally { setSaving(false); }
        }}>Salva risorse stabili</button>
        {notice && <p role="status">{notice}</p>}
      </fieldset>}
    </div>
    {embeddedMode && onCloseDl25Drawer && (
      <SlideOverDrawer
        isOpen={dl25DrawerOpen}
        onClose={onCloseDl25Drawer}
        title="Istruttoria Decreto PA (D.L. 25/2025)"
        subtitle="Incremento parte stabile fino alla soglia del 48% degli stipendi tabellari 2023"
        width="xl"
        data-testid="dl25-drawer"
      >
        <Dl25Instruction2027Panel
          read2026={read2026}
          legacyQualified={model.rows.find(r => r.letter === 'd')?.qualified ?? false}
          defaultOpen
        />
      </SlideOverDrawer>
    )}
  </details>;
}
