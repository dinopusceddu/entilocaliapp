import { useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope, type AnnualData, type FundData, type SimulatoreIncrementoInput } from '../domain';
import { TipologiaEnte } from '../domain/enums';
import type { Dl25AnnualState, Dl25Instruction2027 } from '../domain/dl25';
import { confirmationAfterEdit } from '../domain/documentReferences2027';
import { stable2027Catalog, stable2027ExcludedItems } from '../domain/stable2027';
import { resolve022LegacyValue } from '../logic/calculation/canonicalFundLedger';
import { resolveDl25Instruction2027 } from '../logic/calculation/dl25Instruction2027';
import { calculateSimulazione } from '../logic/calculation/fundEngine';
import { mapLegacyTipologiaEnteToArt33EntityType } from '../logic/shared/art33ApplicationPolicy';
import { resolveAnnualDl25 } from '../logic/shared/dl25CarryForward';
import FinancialMath from '../utils/financialMath';
import { formatCurrency, formatPercentage } from '../utils/formatters';
import { focusArt23Source, trackArt23Correction } from './art23Navigation';
import { DocumentReference2027 } from './DocumentReference2027';
import { MonetaryInput } from './shared/MonetaryInput';

const input = 'mt-1 block w-full rounded border p-2 text-sm text-slate-900 bg-white';
const link = 'text-sm font-semibold text-red-800 underline';
const btn = 'rounded bg-red-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const money = (value?: number | null) => (value == null ? 'Da acquisire' : formatCurrency(value));
const path = 'annualData.dl25.';
const amountKey = 'st_incrementoDL25_2025';
const historicalBasis = {
  stipendiTabellari2023NonDirigenti: 'Stipendi tabellari 2023',
  fondoStabile2025Certificato: 'Stabile certificata 2025',
  budgetEq2025: 'Posizione e risultato EQ 2025',
  altreRisorse2025DaSottrarre: 'Altre quote 2025',
} as const;

export function Dl25Instruction2027Panel({
  read2026,
  legacyQualified,
  defaultOpen = false,
}: {
  read2026: () => Promise<FundData | undefined>;
  legacyQualified: boolean;
  defaultOpen?: boolean;
}) {
  const { state, dispatch, setScopeAndTab, saveState } = useAppContext();
  const [history, setHistory] = useState<FundData>();
  const [historyNotice, setHistoryNotice] = useState('');
  const [historyStatus, setHistoryStatus] = useState<'ok' | 'warn' | ''>('');
  const [saved, setSaved] = useState('');
  const [loading, setLoading] = useState(false);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [editPriorStock, setEditPriorStock] = useState(false);
  const [userToggledSources, setUserToggledSources] = useState<boolean | null>(null);

  const fund = state.fundData;
  const annual = fund.annualData;
  const facts = annual.dl25 ?? {};
  const instruction = facts.instruction2027 ?? {};
  const stable = annual.risorseStabili2027 ?? {};
  const priorEvidence = stable.rows?.d;
  const view = resolveDl25Instruction2027(annual, fund.fondoAccessorioDipendenteData, fund.fondoElevateQualificazioniData);
  const historical = history?.annualData?.dl25;
  const historicalAmount = history ? resolveAnnualDl25(history) : undefined;
  const oldFad = history?.fondoAccessorioDipendenteData;
  const oldEq = history?.fondoElevateQualificazioniData;
  const old022 = oldFad ? resolve022LegacyValue(oldFad) : undefined;
  const old022Amount =
    oldFad?.vn_art58c2_CCNL2026_incremento022_MS2021 ??
    (old022?.legacyKey ? old022.amount : undefined);
  const old022Year = old022?.legacyKey?.endsWith('_anno2025') ? 2025 : 2026;
  const opening = annual.aperturaFondo2027;
  const eq = fund.fondoElevateQualificazioniData;
  const legacyNone = !facts.instruction2027 && legacyQualified && priorEvidence?.absent;

  const entity =
    annual.entityClassification?.entityType ??
    mapLegacyTipologiaEnteToArt33EntityType(annual.tipologiaEnte);
  const decreeLabel =
    entity === 'PROVINCIA' || entity === 'CITTA_METROPOLITANA'
      ? 'D.M. 11.01.2022'
      : entity === 'COMUNE'
      ? 'D.M. 17.03.2020'
      : 'D.M. 17.03.2020 / D.M. 11.01.2022';
  const mappedTipologia =
    annual.tipologiaEnte ??
    (entity === 'COMUNE'
      ? TipologiaEnte.COMUNE
      : entity === 'PROVINCIA'
      ? TipologiaEnte.PROVINCIA
      : entity === 'UNIONE_COMUNI'
      ? TipologiaEnte.UNIONE_COMUNI
      : entity === 'COMUNITA_MONTANA'
      ? TipologiaEnte.COMUNITA_MONTANA
      : entity
      ? TipologiaEnte.ALTRO
      : undefined);

  const simInput = annual.simulatoreInput ?? {};
  const annualForSim: AnnualData = {
    ...annual,
    annoRiferimento: annual.annoRiferimento ?? 2027,
    tipologiaEnte: mappedTipologia,
    dl25: {
      ...facts,
      instruction2027: instruction,
      ...(entity === 'COMUNE' && (instruction.outgoingPrior ?? 0) > 0
        ? {
            priorCumulativeApplied: FinancialMath.sumAll(
              facts.priorCumulativeApplied ?? 0,
              instruction.outgoingPrior
            ),
          }
        : {}),
    },
  };
  const simResult = calculatorOpen
    ? calculateSimulazione(simInput, annual.numeroAbitanti, mappedTipologia, annualForSim)
    : undefined;

  const hasAnyDocSource = Boolean(
    instruction.salarySource?.trim() ||
      instruction.stableSource?.trim() ||
      instruction.eqSource?.trim() ||
      instruction.adjustmentsSource?.trim() ||
      instruction.outgoingSource?.trim() ||
      instruction.transferActs?.trim() ||
      instruction.donorReview?.trim() ||
      instruction.receiverReview?.trim() ||
      facts.priorStockProvenance?.trim() ||
      priorEvidence?.source?.trim() ||
      instruction.personnelSource?.trim() ||
      instruction.budgetReview?.trim()
  );
  const sourcesVisible = userToggledSources ?? hasAnyDocSource;

  const change = (
    patch: Partial<Dl25AnnualState>,
    detail: Partial<Dl25Instruction2027> = {},
    source?: string
  ) =>
    dispatch({
      type: 'UPDATE_ANNUAL_DATA',
      payload: {
        dl25: {
          ...facts,
          ...patch,
          instruction2027: {
            ...instruction,
            confirmed: confirmationAfterEdit(
              { ...patch, ...detail, ...(source !== undefined ? { source } : {}) },
              instruction.confirmed
            ),
            ...detail,
          },
        },
        ...(source !== undefined
          ? { risorseStabili2027: { ...stable, rows: { ...stable.rows, d: { ...priorEvidence, source } } } }
          : {}),
      },
    });

  const syncPriorApplied = (val?: number) => {
    const prevBreakdown = stable.baseExcludedBreakdown;
    let stablePatch: Partial<AnnualData> = {};
    if (prevBreakdown) {
      const nextBreakdown = { ...prevBreakdown, dl25UpTo2026: val };
      const nextHasAny = stable2027ExcludedItems.some((item) => nextBreakdown[item.key] != null);
      const nextTotal = FinancialMath.sumAll(
        ...stable2027ExcludedItems.map((item) => nextBreakdown[item.key] ?? 0)
      );
      const base = opening?.stableAmount;
      const nextBaseSubject =
        base != null && nextHasAny && nextTotal <= base
          ? FinancialMath.subtractExact(base, nextTotal)
          : !nextHasAny
          ? undefined
          : stable.baseSubject;
      stablePatch = {
        risorseStabili2027: {
          ...stable,
          baseExcludedBreakdown: nextBreakdown,
          baseSubject: nextBaseSubject,
        },
      };
    }
    dispatch({
      type: 'UPDATE_ANNUAL_DATA',
      payload: {
        dl25: {
          ...facts,
          priorCumulativeApplied: val,
          instruction2027: {
            ...instruction,
            confirmed: confirmationAfterEdit({ priorCumulativeApplied: val }, instruction.confirmed),
          },
        },
        ...stablePatch,
      },
    });
  };

  const updateSim = (patch: Partial<SimulatoreIncrementoInput>) =>
    dispatch({ type: 'UPDATE_SIMULATORE_INPUT', payload: patch });

  const text = (label: string, value: string | undefined, editFn: (value: string) => void) => (
    <DocumentReference2027 label={label} value={value} onChange={editFn} />
  );

  const amount = (
    label: string,
    value: number | undefined,
    control: string,
    editFn: (value?: number) => void
  ) => (
    <label className="block text-xs font-medium text-slate-800">
      <span>{label}</span>
      <MonetaryInput
        className={input}
        acceptLocaleDecimal
        monetaryPath={control}
        placeholder="Da acquisire"
        value={value ?? ''}
        onChange={(event) =>
          editFn(event.target.value === '' ? undefined : Number(event.target.value))
        }
      />
    </label>
  );

  function importHistoricalBasis() {
    if (!historical) return;
    const patch: Partial<Dl25AnnualState> = {};
    for (const key of Object.keys(historicalBasis) as (keyof typeof historicalBasis)[]) {
      if (facts[key] == null && historical[key] != null) patch[key] = historical[key];
    }
    change(patch, {
      importedBasis: [...new Set([...(instruction.importedBasis ?? []), ...Object.keys(patch)])],
    });
    setHistoryNotice(
      'Importi storici 2023 e 2025 riportati nei campi del calcolatore D.L. 25/2025.'
    );
    setHistoryStatus('ok');
  }

  function changeBasis(key: keyof typeof historicalBasis, value?: number) {
    change(
      { [key]: value },
      { importedBasis: instruction.importedBasis?.filter((f) => f !== key) }
    );
  }

  async function loadHistory() {
    setLoading(true);
    try {
      const previous = await read2026();
      setHistory(previous);
      if (previous) {
        setHistoryNotice('Pratica 2026 caricata in sola lettura.');
        setHistoryStatus('ok');
      } else {
        setHistoryNotice(
          'Nessuna pratica 2026 salvata trovata per questo ente nell’app. Inserisci i dati storici direttamente nel calcolatore.'
        );
        setHistoryStatus('warn');
      }
    } catch {
      setHistoryNotice(
        'Lettura della pratica 2026 non riuscita. Puoi riprovare o inserire i dati nel calcolatore.'
      );
      setHistoryStatus('warn');
    } finally {
      setLoading(false);
    }
  }

  const transfer = view.scope === 'TRANSFER_ONLY';
  const direct = view.scope === 'DIRECTLY_APPLICABLE';

  return (
    <details
      id="istruttoria-dl25-2027"
      data-testid="stable-letter-d"
      open={defaultOpen || undefined}
      className="scroll-mt-36 rounded-[8px] border border-slate-200 bg-white p-3.5"
    >
      <summary className="cursor-pointer font-semibold">
        d) {stable2027Catalog.d.name}
        <span className="ml-1.5 text-xs font-normal text-slate-500">
          ({stable2027Catalog.d.shortRef})
        </span>
        {' · '}{legacyNone ? 'Facoltà non esercitata' : view.status}
      </summary>
      <div className="mt-3 space-y-4">
        <div>
          <h3 className="text-lg font-semibold">
            Istruttoria incremento Decreto PA (art. 14, c. 1-bis, D.L. 25/2025)
          </h3>
          <p className="text-xs text-slate-600">
            Riferimento contrattuale: {stable2027Catalog.d.reference} (quota esclusa dal limite Art. 23, c. 2).
          </p>
        </div>

        {direct && (
          <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-950 space-y-1">
            <p className="font-semibold">
              Regime 2027 · Rimozione dei limiti storici L. 296/2006 (art. 2, comma 1, D.L. n. 144/2026, conv. L. n. 174/2026)
            </p>
            <p>
              La facoltà consente di incrementare la parte stabile fino al 48% degli stipendi
              tabellari 2023 (inclusa la base 2025 di Fondo stabile + EQ). Per gli enti soggetti
              alla disciplina dell’art. 33 del D.L. 34/2019 ({decreeLabel}), l’art. 2, c. 1, del
              D.L. n. 144/2026 (conv. L. n. 174/2026) ha rimosso il precedente freno dei limiti
              storici di spesa di cui all’art. 1, commi 557, 557-quater e 562, della L. n. 296/2006:
              nel 2027 rilevano solo il plafond del 48%, la sostenibilità {decreeLabel} e
              l’equilibrio pluriennale asseverato dal revisore.
            </p>
          </div>
        )}

        {transfer && (
          <p className="text-xs text-slate-700">
            L’ente può ricevere quote dei Comuni aderenti ai sensi dell’art. 1, comma 238, della
            legge 199/2025. Acquisisci gli atti di cessione e la certificazione della riduzione
            permanente dei Fondi cedenti.
          </p>
        )}

        {view.inapplicable && (
          <p className="text-sm text-slate-700">
            La tipologia registrata non rientra tra gli enti destinatari della facoltà o del
            trasferimento.
          </p>
        )}

        {!view.inapplicable && (
          <>
            {/* Riepilogo sintetico */}
            <div className="grid gap-3 rounded bg-slate-50 border border-slate-200 p-3 text-xs sm:grid-cols-3" aria-live="polite">
              {direct && (
                <>
                  <p>
                    Soglia 48% stipendi 2023 <strong>{money(view.threshold)}</strong>
                  </p>
                  <p>
                    Base 2025 (stabile + EQ) <strong>{money(view.baseline)}</strong>
                  </p>
                </>
              )}
              <p>
                Massimo {transfer ? 'da atti di cessione' : 'teorico 48%'}{' '}
                <strong>{money(view.maximum)}</strong>
              </p>
              <p>
                Già utilizzato fino al 2026 <strong>{money(view.used)}</strong>
              </p>
              <p>
                Capacità residua 2027 <strong data-testid="dl25-residual">{money(view.remaining)}</strong>
              </p>
              <p>
                Importo disposto 2027{' '}
                <strong>
                  {money(
                    instruction.decision === 'NOT_EXERCISED' && view.amount === 0 ? 0 : view.gross
                  )}
                </strong>
              </p>
              <p>
                Nuova quota nella stabile 2027{' '}
                <strong data-testid="dl25-new">{money(legacyNone ? 0 : view.amount)}</strong>
              </p>
              <p>
                Quota rilevante limite Art. 23{' '}
                <strong>{money(view.amount != null || legacyNone ? 0 : undefined)}</strong>
              </p>
              {view.eqDl25 > 0 && (
                <p className="sm:col-span-3 text-slate-700">
                  Quota D.L. 25/2025 su EQ: <strong>{money(view.eqDl25)}</strong>
                  {view.d12Transfer > 0 && (
                    <> (al netto del trasferimento D.12: <strong>{money(view.eqDl25Direct)}</strong>)</>
                  )}{' '}
                  · Capienza residua dopo FRD + EQ:{' '}
                  <strong>{money(view.after)}</strong>
                </p>
              )}
            </div>

            {legacyNone && (
              <p className="text-xs text-slate-600">
                Riscontro già registrato · {priorEvidence?.source}.
              </p>
            )}

            {/* Barra azioni principali: Calcolatore + Importa 2026 */}
            <div className="flex flex-wrap items-center gap-2">
              {direct && (
                <button
                  type="button"
                  onClick={() => setCalculatorOpen((open) => !open)}
                  className="rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                >
                  {calculatorOpen
                    ? 'Nascondi calcolatore del limite D.L. 25/2025'
                    : 'Apri calcolatore del limite di incremento D.L. 25/2025'}
                </button>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={loadHistory}
                className="rounded-lg border border-slate-300 bg-white hover:border-[#cc4331] hover:text-[#cc4331] px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"
              >
                {loading ? 'Lettura pratica 2026 in corso…' : 'Importa dati dalla pratica 2026'}
              </button>
            </div>

            {/* Esito lettura pratica 2026 */}
            {historyNotice && (
              <div
                role="status"
                className={`rounded-lg border p-3 text-xs space-y-2 ${
                  historyStatus === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    : 'border-amber-200 bg-amber-50 text-amber-950'
                }`}
              >
                <p className="font-semibold">{historyNotice}</p>
                {history && (
                  <>
                    <p>
                      Dati 2026 trovati: Stipendi 2023{' '}
                      <strong>{money(historical?.stipendiTabellari2023NonDirigenti)}</strong> ·
                      stabile 2025 <strong>{money(historical?.fondoStabile2025Certificato)}</strong> ·
                      EQ 2025 <strong>{money(historical?.budgetEq2025)}</strong>.
                    </p>
                    <p>
                      0,14% Fondo 2026 {money(oldFad?.st_art58c1_CCNL2026_incremento014_MS2021)} ·
                      0,22% Fondo {old022Year} {money(old022Amount)} · 0,22% EQ 2026{' '}
                      {money(oldEq?.va_incremento022_ms2021_eq)} · conglobamento 2026{' '}
                      {money(
                        oldFad?.st_art60c2_CCNL2026_decurtazioneIndennitaComparto ??
                          history.annualData?.ccnl2024?.ivcConglobation?.totalReduction
                      )}
                      .
                    </p>
                    {historicalAmount?.state === 'VALID' && (
                      <p>
                        Quota D.L. 25 nella pratica 2026:{' '}
                        <strong>{money(historicalAmount.currentCumulativeApplied)}</strong>.
                      </p>
                    )}
                    {direct && (
                      <button
                        type="button"
                        className="rounded bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white"
                        onClick={() => {
                          importHistoricalBasis();
                          setCalculatorOpen(true);
                        }}
                      >
                        Riprendi gli importi di base mancanti nel calcolatore
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Modulo calcolatore integrato D.L. 25/2025 */}
            {direct && calculatorOpen && (
              <div
                id="calcolatore-dl25-2027"
                className="space-y-4 rounded-xl border border-slate-300 bg-slate-50/80 p-4"
              >
                <div className="space-y-2">
                  <h4 className="text-sm font-bold text-slate-900">
                    Calcolatore limite di incremento D.L. 25/2025 (per l’anno 2027)
                  </h4>
                  <p className="text-xs text-slate-600">
                    Verifica congiunta del margine residuo sul tetto del 48% e della sostenibilità
                    finanziaria ex {decreeLabel}. I limiti storici L. 296/2006 (commi 557,
                    557-quater, 562) non si applicano dal D.L. 144/2026.
                  </p>
                </div>

                {/* Passo 1: Base 48% */}
                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-3">
                  <p className="text-xs font-bold text-slate-800">
                    1. Plafond 48% stipendi tabellari 2023 (Art. 14, c. 1-bis, D.L. 25/2025)
                  </p>
                  {!!instruction.importedBasis?.length && (
                    <p className="text-xs text-emerald-700">
                      Recuperati dalla pratica 2026:{' '}
                      {instruction.importedBasis
                        .flatMap((key) => historicalBasis[key as keyof typeof historicalBasis] ?? [])
                        .join(' · ')}
                      .
                    </p>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      {amount(
                        'Stipendi tabellari 2023 non dirigenti (€)',
                        facts.stipendiTabellari2023NonDirigenti,
                        path + 'stipendiTabellari2023NonDirigenti',
                        (value) => changeBasis('stipendiTabellari2023NonDirigenti', value)
                      )}
                      <p className="mt-1 text-[11px] text-slate-500">
                        Lordo dipendente inclusa 13ª, esclusa IVC (Circ. RGS 175706/2025).
                      </p>
                    </div>
                    {amount(
                      'Stabile certificata 2025 prima del D.L. 25 (€)',
                      facts.fondoStabile2025Certificato,
                      path + 'fondoStabile2025Certificato',
                      (value) => changeBasis('fondoStabile2025Certificato', value)
                    )}
                    {amount(
                      'Posizione e risultato EQ 2025 (€)',
                      facts.budgetEq2025,
                      path + 'budgetEq2025',
                      (value) => changeBasis('budgetEq2025', value)
                    )}
                    {(facts.altreRisorse2025DaSottrarre ?? 0) > 0 &&
                      amount(
                        'Altre risorse già computate nella base 2025 (€)',
                        facts.altreRisorse2025DaSottrarre,
                        path + 'altreRisorse2025DaSottrarre',
                        (value) => changeBasis('altreRisorse2025DaSottrarre', value)
                      )}
                    {entity === 'COMUNE' &&
                      amount(
                        'Quote 2025–2026 già cedute ad altri enti (€)',
                        instruction.outgoingPrior,
                        path + 'instruction2027.outgoingPrior',
                        (outgoingPrior) => change({}, { outgoingPrior })
                      )}
                  </div>
                  <div className="rounded bg-slate-50 p-2.5 text-xs text-slate-800 flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      Soglia 48%: <strong>{money(view.threshold)}</strong>
                    </span>
                    <span>
                      Base 2025: <strong>{money(view.baseline)}</strong>
                    </span>
                    <span>
                      Già utilizzato (fino 2026): <strong>{money(view.used)}</strong>
                    </span>
                    <span className="text-emerald-800">
                      Margine residuo 48%: <strong>{money(view.remaining)}</strong>
                    </span>
                  </div>
                </div>

                {/* Passo 2: Sostenibilità {decreeLabel} (senza L. 296/2006) */}
                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-800">
                      2. Sostenibilità spesa di personale {decreeLabel} (Art. 33 D.L. 34/2019)
                    </p>
                    {annual.numeroAbitanti != null && annual.numeroAbitanti > 0 ? (
                      <span className="text-[11px] text-slate-600">
                        Popolazione ente: <strong>{annual.numeroAbitanti.toLocaleString('it-IT')} ab.</strong>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="text-xs font-semibold text-red-800 underline"
                        onClick={() => focusArt23Source('dati-ente-2027')}
                      >
                        Inserisci il Numero abitanti in Dati dell’ente per calcolare la soglia % {decreeLabel}
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Formula: (spesa di personale U.1.01 + lavoro flessibile, inclusi oneri riflessi e
                    al netto IRAP) ÷ (media entrate correnti Titoli I–III ultimi 3 rendiconti al
                    netto del FCDE) ≤ soglia Tabella 1 per fascia demografica.
                  </p>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {amount(
                      'Spesa di personale ultimo consuntivo (lordo ente, al netto IRAP, €)',
                      simInput.simSpesaPersonaleConsuntivo2023,
                      'simulatoreInput.simSpesaPersonaleConsuntivo2023',
                      (val) => updateSim({ simSpesaPersonaleConsuntivo2023: val })
                    )}
                    {amount(
                      'Media entrate correnti nette FCDE (€)',
                      simInput.simMediaEntrateCorrenti2021_2023,
                      'simulatoreInput.simMediaEntrateCorrenti2021_2023',
                      (val) => updateSim({ simMediaEntrateCorrenti2021_2023: val })
                    )}
                    {amount(
                      'Costo annuo nuove assunzioni PIAO (lordo ente, al netto IRAP, €)',
                      simInput.simCostoAnnuoNuoveAssunzioniPIAO,
                      'simulatoreInput.simCostoAnnuoNuoveAssunzioniPIAO',
                      (val) => updateSim({ simCostoAnnuoNuoveAssunzioniPIAO: val })
                    )}
                    <label className="block text-xs font-medium text-slate-800">
                      <span>Oneri riflessi al netto IRAP + INAIL (%)</span>
                      <MonetaryInput
                        className={input}
                        acceptLocaleDecimal
                        monetaryPath="simulatoreInput.simPercentualeOneriIncremento"
                        placeholder="Es. 27,40"
                        value={simInput.simPercentualeOneriIncremento ?? ''}
                        onChange={(event) =>
                          updateSim({
                            simPercentualeOneriIncremento:
                              event.target.value === '' ? undefined : Number(event.target.value),
                          })
                        }
                      />
                    </label>
                  </div>

                  <p className="text-[11px] text-slate-600">
                    Limiti storici L. 296/2006 (art. 1, c. 557, 557-quater e 562):{' '}
                    <strong>Non applicabili nel 2027</strong> ai sensi dell’art. 2, c. 1, D.L. n.
                    144/2026 (conv. L. n. 174/2026).
                  </p>

                  {simResult && simResult.fase2_limiteSostenibileDL34 != null && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs space-y-1.5">
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-800">
                        <span>
                          Soglia {decreeLabel}:{' '}
                          <strong>{formatPercentage(simResult.fase2_sogliaPercentualeDM17_03_2020)}</strong>
                        </span>
                        <span>
                          Valore soglia spesa:{' '}
                          <strong>{money(simResult.fase2_limiteSostenibileDL34)}</strong>
                        </span>
                        <span>
                          Spesa prevista ante incremento:{' '}
                          <strong>{money(simResult.fase2_spesaPersonaleAttualePrevista)}</strong>
                        </span>
                        <span>
                          Spazio netto {decreeLabel}:{' '}
                          <strong>{money(simResult.fase2_spazioDisponibileNetto)}</strong>
                        </span>
                      </div>
                      <p className="text-sm font-bold text-emerald-900">
                        Incremento massimo netto applicabile nel 2027:{' '}
                        {money(simResult.fase5_incrementoNettoEffettivoFondo)}
                      </p>
                      <button
                        type="button"
                        className="rounded bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white"
                        onClick={() => {
                          const percOneri = simInput.simPercentualeOneriIncremento ?? 0;
                          const plannedDelta = Math.max(0, view.delta ?? 0);
                          const spendingAfter = FinancialMath.roundTo2DP(
                            FinancialMath.addExact(
                              simResult.fase2_spesaPersonaleAttualePrevista ?? 0,
                              FinancialMath.multiplyExact(
                                plannedDelta,
                                FinancialMath.addExact(1, percOneri / 100)
                              )
                            )
                          );
                          change(
                            {},
                            {
                              spendingLimit: FinancialMath.roundTo2DP(
                                simResult.fase2_limiteSostenibileDL34!
                              ),
                              spendingAfter,
                            }
                          );
                        }}
                      >
                        Riporta soglia e spesa nella verifica sostenibilità 2027
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Trasferimenti tra Comuni (enti non diretti) */}
            {transfer && (
              <div className="grid gap-3 sm:grid-cols-2">
                {amount(
                  'Totale cumulativo trasferibile documentato (€)',
                  instruction.transferCeiling,
                  path + 'instruction2027.transferCeiling',
                  (transferCeiling) => change({}, { transferCeiling })
                )}
                <label className="flex items-center gap-2 self-end pb-2 text-xs">
                  <input
                    type="checkbox"
                    checked={
                      instruction.transferVerified ??
                      !!(
                        instruction.transferActs?.trim() &&
                        instruction.donorReview?.trim() &&
                        instruction.receiverReview?.trim()
                      )
                    }
                    onChange={(e) => change({}, { transferVerified: e.target.checked })}
                  />
                  <span>Cessione, riduzione permanente e riscontro del ricevente verificati</span>
                </label>
              </div>
            )}

            {/* Quota D.L. 25 già consolidata fino al 2026 (evita doppia imputazione) */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2">
              {facts.priorCumulativeApplied != null && !editPriorStock ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="text-slate-600">
                      Quota D.L. 25/2025 già consolidata fino al 2026:{' '}
                    </span>
                    <strong className="text-slate-900">
                      {formatCurrency(facts.priorCumulativeApplied)}
                    </strong>{' '}
                    <span className="text-slate-500">
                      (collegata a Importo Unico Consolidato · usata per calcolare lo spazio residuo 2027)
                    </span>
                  </div>
                  <button
                    type="button"
                    className={link + ' text-xs'}
                    onClick={() => setEditPriorStock(true)}
                  >
                    Modifica
                  </button>
                </div>
              ) : (
                <div className="space-y-1">
                  {amount(
                    'Quota D.L. 25/2025 già consolidata fino al 2026 (€)',
                    facts.priorCumulativeApplied,
                    path + 'priorCumulativeApplied',
                    syncPriorApplied
                  )}
                  <p className="text-[11px] text-slate-600">
                    Inserisci 0 se l’ente non ha attivato incrementi D.L. 25/2025 fino al 2026. Si
                    sincronizza con il dettaglio dell’Importo Unico Consolidato.
                  </p>
                </div>
              )}
            </div>

            {/* Decisione 2027 e sostenibilità */}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-800">
                <span>Decisione dell’ente per il 2027</span>
                <select
                  className={input}
                  value={instruction.decision ?? ''}
                  onChange={(event) =>
                    change(
                      {},
                      {
                        decision: (event.target.value || undefined) as Dl25Instruction2027['decision'],
                      }
                    )
                  }
                >
                  <option value="">Da acquisire</option>
                  <option value="NOT_EXERCISED">Facoltà non esercitata (nessun nuovo incremento 2027)</option>
                  <option value="ADDITIONAL">Nuovo incremento aggiuntivo 2027</option>
                  <option value="TOTAL">Importo complessivo (pregresso 2025–2026 + nuovo 2027)</option>
                </select>
              </label>

              {(instruction.decision !== 'NOT_EXERCISED' || (view.gross ?? 0) > 0) &&
                amount(
                  'Importo dell’atto destinato al Fondo dipendenti (€)',
                  view.gross,
                  'fondoAccessorioDipendenteData.' + amountKey,
                  (value) => {
                    dispatch({
                      type: 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA',
                      payload: { [amountKey]: value, st_incrementoDecretoPA: undefined },
                    });
                    change({});
                  }
                )}
            </div>

            {(instruction.decision !== 'NOT_EXERCISED' ||
              instruction.spendingLimit != null ||
              instruction.spendingAfter != null ||
              instruction.budgetVerified) && (
              <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-3">
                <p className="text-xs font-semibold text-slate-800">
                  Verifica sostenibilità 2027 ({decreeLabel} e asseverazione revisore)
                </p>
                {direct && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {amount(
                      'Valore soglia della spesa di personale (€)',
                      instruction.spendingLimit,
                      path + 'instruction2027.spendingLimit',
                      (spendingLimit) => change({}, { spendingLimit })
                    )}
                    {amount(
                      'Spesa di personale dopo l’incremento (€)',
                      instruction.spendingAfter,
                      path + 'instruction2027.spendingAfter',
                      (spendingAfter) => change({}, { spendingAfter })
                    )}
                  </div>
                )}
                <label className="inline-flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={instruction.budgetVerified ?? !!instruction.budgetReview?.trim()}
                    onChange={(e) => change({}, { budgetVerified: e.target.checked })}
                  />
                  <span>Equilibrio pluriennale asseverato dall’Organo di revisione</span>
                </label>
              </div>
            )}

            {/* Flag facoltativo per tutte le fonti documentali */}
            <div className="pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
                  checked={sourcesVisible}
                  onChange={(event) => setUserToggledSources(event.target.checked)}
                />
                <span>Vuoi introdurre le fonti e i riferimenti documentali del Decreto PA?</span>
                <span className="text-slate-400">(facoltativo)</span>
              </label>

              {sourcesVisible && (
                <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  {direct && (
                    <>
                      {text('Prospetto tabellari 2023', instruction.salarySource, (salarySource) =>
                        change({}, { salarySource })
                      )}
                      {text(
                        'Prospetto e certificazione della stabile 2025',
                        instruction.stableSource,
                        (stableSource) => change({}, { stableSource })
                      )}
                      {text('Atto di bilancio EQ 2025', instruction.eqSource, (eqSource) =>
                        change({}, { eqSource })
                      )}
                      {(facts.altreRisorse2025DaSottrarre ?? 0) > 0 &&
                        text(
                          'Fonte delle altre quote 2025',
                          instruction.adjustmentsSource,
                          (adjustmentsSource) => change({}, { adjustmentsSource })
                        )}
                      {entity === 'COMUNE' &&
                        text(
                          'Atti delle cessioni pregresse',
                          instruction.outgoingSource,
                          (outgoingSource) => change({}, { outgoingSource })
                        )}
                      {text(
                        'Prospetto e verifica dei vincoli di spesa di personale',
                        instruction.personnelSource,
                        (personnelSource) => change({}, { personnelSource })
                      )}
                    </>
                  )}
                  {transfer && (
                    <>
                      {text(
                        'Atti di cessione dei Comuni aderenti e importi',
                        instruction.transferActs,
                        (transferActs) => change({}, { transferActs })
                      )}
                      {text(
                        'Certificazioni dei Comuni sulla riduzione permanente',
                        instruction.donorReview,
                        (donorReview) => change({}, { donorReview })
                      )}
                      {text(
                        'Riscontro dell’ente ricevente',
                        instruction.receiverReview,
                        (receiverReview) => change({}, { receiverReview })
                      )}
                    </>
                  )}
                  {text(
                    'Fonte della quota già consolidata o dello zero',
                    facts.priorStockProvenance,
                    (priorStockProvenance) => change({ priorStockProvenance })
                  )}
                  {text('Atto o riscontro della decisione 2027', priorEvidence?.source, (value) =>
                    change({}, {}, value)
                  )}
                  {text(
                    'Asseverazione dell’equilibrio pluriennale',
                    instruction.budgetReview,
                    (budgetReview) => change({}, { budgetReview })
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1 text-xs text-slate-600">
              <p>
                Il D.L. 25/2025 finanzia la stabile del Fondo dipendenti (quota EQ registrata nella
                scheda EQ:{' '}
                <strong>{money(eq.ris_incrementoConRiduzioneFondoDipendenti)}</strong>).
              </p>
              <button
                type="button"
                className={link + ' text-xs'}
                onClick={() => {
                  trackArt23Correction({
                    key: state.hydratedSnapshotKey!,
                    sourceId: 'istruttoria-dl25-2027',
                  });
                  void setScopeAndTab(NavigationScope.FONDO, 'fondoEQ');
                }}
              >
                Apri la scheda EQ 2027
              </button>
            </div>

            {view.issues.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-xs text-amber-900">
                {view.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className={btn}
                disabled={!view.ready || instruction.confirmed}
                onClick={() => change({}, { confirmed: true })}
              >
                Conferma istruttoria
              </button>
              <button
                type="button"
                className={link}
                onClick={async () => {
                  const result = await saveState();
                  setSaved(
                    result.success
                      ? 'Istruttoria salvata nella pratica 2027.'
                      : result.error ?? 'Salvataggio da verificare.'
                  );
                }}
              >
                Salva istruttoria
              </button>
              <button
                type="button"
                className={link}
                onClick={() => focusArt23Source('totale-stabile-2027')}
              >
                Torna al totale stabile
              </button>
            </div>
            {saved && <p role="status">{saved}</p>}
          </>
        )}
      </div>
    </details>
  );
}
