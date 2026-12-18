import { useState } from 'react';
import {
  reconcileCompartmentOpening,
  type Art60OpeningCohort,
  type CompartmentOpening2027,
} from '../domain/compartmentOpening2027';
import type { FundOpening2027 } from '../domain/fundOpening2027';
import { CONGLOBAMENTO_ART60_2026, art60AreaLabels, type AreaConglobamentoArt60 } from '../logic/wizard2026/conglobamentoArt60';
import { formatCurrency } from '../utils/formatters';
import { DocumentReference2027 } from './DocumentReference2027';
import { MonetaryInput } from './shared/MonetaryInput';

const areas = Object.keys(art60AreaLabels) as (keyof typeof art60AreaLabels)[];
const input = 'mt-1 block w-full rounded border p-2 text-sm bg-white text-slate-900';
const link = 'font-semibold text-red-800 underline';
const money = (value?: number) => (value == null ? 'Da acquisire' : formatCurrency(value));
const path = 'annualData.aperturaFondo2027.compartment60.';

export function CompartmentOpening2027Section({
  draft,
  onChange,
}: {
  draft: FundOpening2027;
  onChange: (patch: Partial<FundOpening2027>) => void;
}) {
  const view = reconcileCompartmentOpening(draft);
  const review = draft.compartment60 ?? {};

  const [splitIncluded, setSplitIncluded] = useState<boolean | null>(null);
  const [userToggledRecalc, setUserToggledRecalc] = useState<boolean | null>(null);
  const [userToggledQuadratura, setUserToggledQuadratura] = useState<boolean | null>(null);
  const [userToggledCorrection, setUserToggledCorrection] = useState<boolean | null>(null);
  const [userToggledCorrectionAct, setUserToggledCorrectionAct] = useState<boolean | null>(null);
  const [zeroedAreas, setZeroedAreas] = useState<Partial<Record<AreaConglobamentoArt60, boolean>>>({});

  const [correctionAmount, setCorrectionAmount] = useState<number>();
  const [correctionAct, setCorrectionAct] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');

  const showSplitIncluded =
    splitIncluded ??
    (review.actAmount != null && review.included != null && review.included !== review.actAmount);
  const recalcVisible =
    userToggledRecalc ?? (view.rows.length > 0 || review.rosterComplete === true);
  const quadraturaVisible =
    userToggledQuadratura ?? (review.gross != null || review.deductions != null);
  const correctionVisible =
    userToggledCorrection ?? ((review.corrections ?? []).length > 0);
  const correctionActVisible =
    userToggledCorrectionAct ?? Boolean(correctionAct.trim());

  const edit = (patch: Partial<CompartmentOpening2027>) =>
    onChange({
      compartment60: { originalBase: draft.stableAmount, ...review, ...patch },
    });

  const wholeByArea = areas.reduce(
    (acc, area) => {
      acc[area] = view.rows
        .filter((r) => r.eligibility === 'inScope' && r.hours !== 'native' && r.area === area)
        .reduce((sum, r) => sum + (r.units ?? 0), 0);
      return acc;
    },
    {} as Record<AreaConglobamentoArt60, number>
  );

  const nativeRows = view.rows.filter(
    (row) => row.eligibility === 'inScope' && row.hours === 'native'
  );

  const rebuildPopulation = (
    nextWhole: Record<AreaConglobamentoArt60, number>,
    nextNative: Art60OpeningCohort[]
  ) => {
    const population: Art60OpeningCohort[] = [
      ...areas.flatMap((area) =>
        nextWhole[area] > 0
          ? [
              {
                id: 'whole-' + area,
                area,
                units: nextWhole[area],
                eligibility: 'inScope' as const,
                term: 'permanent' as const,
                hours: 'full' as const,
              },
            ]
          : []
      ),
      ...nextNative.map((row) => ({
        ...row,
        eligibility: 'inScope' as const,
        term: 'permanent' as const,
        hours: 'native' as const,
      })),
    ];
    edit({ population, rosterComplete: true });
  };

  const amount = (
    key: 'actAmount' | 'included' | 'gross' | 'deductions',
    label: string,
    onValue?: (value?: number) => void
  ) => (
    <label className="block">
      <span>{label}</span>
      <MonetaryInput
        className={input}
        aria-label={label}
        value={review[key] ?? ''}
        acceptLocaleDecimal
        monetaryPath={path + key}
        placeholder="Da acquisire"
        onChange={(event) => {
          const val = event.target.value === '' ? undefined : Number(event.target.value);
          if (onValue) onValue(val);
          else edit({ [key]: val });
        }}
      />
    </label>
  );

  function correction() {
    if (
      draft.stableAmount == null ||
      correctionAmount == null ||
      correctionAmount === draft.stableAmount ||
      !correctionReason.trim()
    ) {
      return;
    }
    onChange({
      stableAmount: correctionAmount,
      compartment60: {
        ...review,
        originalBase: review.originalBase ?? draft.stableAmount,
        corrections: [
          ...(review.corrections ?? []),
          {
            from: draft.stableAmount,
            to: correctionAmount,
            act: correctionAct.trim(),
            reason: correctionReason.trim(),
          },
        ],
      },
    });
    setCorrectionAmount(undefined);
    setCorrectionAct('');
    setCorrectionReason('');
  }

  return (
    <details
      id="conglobamento-apertura-2027"
      className="space-y-3 rounded-xl border border-slate-300 p-4 text-slate-900"
    >
      <summary className="cursor-pointer font-bold">
        Conglobamento Indennità di Comparto · raccordo 2026–2027
      </summary>

      <div className="space-y-1 text-xs text-slate-600">
        <p>
          La <strong>Parte stabile certificata 2026</strong> è già al netto dello scorporo avvenuto
          nel 2026 (art. 60, c. 2, CCNL 23.02.2026): <strong>nel 2027 non riduce nuovamente il Fondo</strong>{' '}
          (ulteriore decurtazione = € 0,00).
        </p>
        <p>
          L’importo indicato qui serve <strong>solo come computo figurativo</strong> nelle verifiche
          del limite Art. 23, c. 2 (e del D.L. 25/2025), affinché lo scorporo già assorbito nel 2026
          non abbassi artificialmente lo spazio disponibile.
        </p>
      </div>

      <dl
        id="riepilogo-conglobamento-2027"
        className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-3"
        aria-live="polite"
      >
        <div className="sm:col-span-2 lg:col-span-3">
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Esito raccordo 2026–2027
          </dt>
          <dd className="text-sm font-bold text-slate-900" data-testid="art60-opening-status">
            {view.status}
          </dd>
        </div>

        <div>
          <dt className="text-xs text-slate-500">Stabile netta 2026 (base 2027)</dt>
          <dd data-testid="art60-opening-base" className="text-sm font-semibold">
            {money(draft.stableAmount)}
          </dd>
        </div>

        <div>
          <dt className="text-xs text-slate-500">Scorporo art. 60 (atto 2026)</dt>
          <dd data-testid="art60-opening-act" className="text-sm font-semibold">
            {money(view.act)}
          </dd>
        </div>

        <div>
          <dt className="text-xs text-slate-500">Ulteriore decurtazione nel 2027</dt>
          <dd data-testid="art60-opening-additional" className="text-sm font-semibold">
            {money(view.additional)}
          </dd>
        </div>

        <div>
          <dt className="text-xs text-slate-500">Computo figurativo (Art. 23 e D.L. 25)</dt>
          <dd className="text-sm font-semibold text-emerald-800" data-testid="art60-opening-figurative">
            {money(view.figurative)}
          </dd>
        </div>

        {(recalcVisible || view.analytic != null) && (
          <div>
            <dt className="text-xs text-slate-500">Riduzione ricalcolata dal personale</dt>
            <dd data-testid="art60-opening-analytic" className="text-sm font-semibold">
              {money(view.analytic)}
            </dd>
          </div>
        )}

        {view.difference != null && (
          <div>
            <dt className="text-xs text-slate-500">Scostamento (ricalcolo − atto)</dt>
            <dd
              data-testid="art60-opening-difference"
              className={view.difference ? 'text-sm font-bold text-red-800' : 'text-sm font-semibold'}
            >
              {money(view.difference)}
            </dd>
          </div>
        )}

        {view.beforeScorporo != null && (
          <div>
            <dt className="text-xs text-slate-500">Stabile 2026 prima del solo scorporo</dt>
            <dd data-testid="art60-opening-before" className="text-sm font-semibold">
              {money(view.beforeScorporo)}
            </dd>
            {view.otherDeductions != null && (
              <small className="text-xs text-slate-500">
                Altre decurtazioni: {money(view.otherDeductions)}
              </small>
            )}
          </div>
        )}
      </dl>

      {view.blocking.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-xs font-medium text-red-800">
          {view.blocking.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}

      {/* Percorso rapido: importo dall'atto 2026 */}
      <div id="art60-opening-act-fields" className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {amount('actAmount', 'Riduzione art. 60 riportata nell’atto 2026 (€)', (val) => {
            if (!showSplitIncluded) {
              edit({ actAmount: val, included: val });
            } else {
              edit({ actAmount: val });
            }
          })}
          {showSplitIncluded &&
            amount('included', 'Quota già recepita nella stabile netta 2026 (€)')}
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
            checked={!showSplitIncluded}
            onChange={(event) => {
              const absorbedAll = event.target.checked;
              setSplitIncluded(!absorbedAll);
              if (absorbedAll) {
                edit({ included: review.actAmount });
              }
            }}
          />
          <span>
            Già interamente detratta dalla Parte stabile certificata 2026 (nessuna ulteriore riduzione nel 2027)
          </span>
        </label>

        {showSplitIncluded && (
          <p className="text-xs text-amber-800">
            Compila «Quota già recepita nella stabile netta 2026 (€)» solo se l’atto 2026 ha
            recepito un importo diverso dallo scorporo indicato sopra.
          </p>
        )}

        {review.archivedAmount != null && (
          <p className="text-xs text-slate-600">
            Dato dalla pratica 2026 in archivio: <strong>{money(review.archivedAmount)}</strong>.
          </p>
        )}
      </div>

      {/* Opzione 1: Ricalcolo puntuale dal personale al 1° gennaio 2026 (ARAN ID 37049) */}
      <div className="pt-1">
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
            checked={recalcVisible}
            onChange={(event) => {
              const checked = event.target.checked;
              setUserToggledRecalc(checked);
              if (!checked) {
                edit({ rosterComplete: false });
              } else if (view.rows.length > 0 && !review.rosterComplete) {
                edit({ rosterComplete: true });
              }
            }}
          />
          <span>
            Vuoi ricalcolare puntualmente lo scorporo dal personale in servizio al 1° gennaio 2026
            (verifica del calcolo dell’ente)?
          </span>
          <span className="text-slate-400">(facoltativo)</span>
        </label>

        {recalcVisible && (
          <div
            id="art60-opening-personnel"
            className="mt-3 space-y-4 rounded-lg border border-slate-200 bg-slate-50/60 p-3"
          >
            <div className="rounded bg-white border border-slate-200 p-2.5 text-xs text-slate-700 space-y-1">
              <p className="font-semibold text-slate-900">
                Formula art. 60, c. 2, CCNL 23.02.2026 (parere ARAN ID 37049 del 27.03.2026):
              </p>
              <p>
                <code>Riduzione annua stabile = ∑ (Quota mensile col. 3 × 12 × Unità al 1° gennaio 2026)</code>
              </p>
              <p>
                Inserisci <strong>solo i dipendenti destinatari dell’indennità di comparto in servizio al 1° gennaio 2026</strong>{' '}
                (tempo indeterminato e determinato, compresi i titolari di EQ). Il part-time{' '}
                <strong>trasformato</strong> da tempo pieno conta <strong>1 unità intera</strong>{' '}
                (sommalo al tempo pieno); solo il part-time <strong>nativo</strong> conta in proporzione alla percentuale oraria.
              </p>
            </div>

            {/* Blocco A: Tempo pieno (e part-time trasformato) per Area */}
            <div className="rounded border border-slate-200 bg-white p-3 space-y-2">
              <p className="text-xs font-semibold text-slate-900">
                1. Personale a tempo pieno (compreso part-time trasformato da tempo pieno)
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {areas.map((area) => {
                  const val = wholeByArea[area];
                  return (
                    <label key={area} className="block text-xs">
                      <span className="font-medium text-slate-700">{art60AreaLabels[area]}</span>
                      <input
                        aria-label={'Unità tempo pieno · ' + art60AreaLabels[area]}
                        className={input}
                        min="0"
                        step="1"
                        type="number"
                        placeholder="0"
                        value={val > 0 ? val : zeroedAreas[area] ? 0 : ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            setZeroedAreas((prev) => ({ ...prev, [area]: false }));
                            rebuildPopulation({ ...wholeByArea, [area]: 0 }, nativeRows);
                            return;
                          }
                          const num = e.target.valueAsNumber;
                          if (!Number.isSafeInteger(num) || num < 0) return;
                          setZeroedAreas((prev) => ({ ...prev, [area]: num === 0 }));
                          rebuildPopulation({ ...wholeByArea, [area]: num }, nativeRows);
                        }}
                      />
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Blocco B: Part-time nativo per Area e percentuale */}
            <div className="rounded border border-slate-200 bg-white p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900">
                  2. Personale in part-time nativo (per Area e percentuale oraria)
                </p>
                <button
                  type="button"
                  className={link + ' text-xs'}
                  onClick={() =>
                    rebuildPopulation(wholeByArea, [
                      ...nativeRows,
                      {
                        id: crypto.randomUUID(),
                        area: 'FUNZIONARIO_EQ',
                        units: 1,
                        eligibility: 'inScope',
                        term: 'permanent',
                        hours: 'native',
                      },
                    ])
                  }
                >
                  + Aggiungi riga part-time nativo
                </button>
              </div>

              {nativeRows.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Nessun dipendente in part-time nativo aggiunto. Clicca su «+ Aggiungi riga part-time nativo» per inserire una fattispecie (es. Funzionari all’80%, n. 2).
                </p>
              ) : (
                <div className="space-y-2">
                  {nativeRows.map((row) => {
                    const weighted =
                      row.units != null && row.percentage != null
                        ? (row.units * row.percentage) / 100
                        : undefined;
                    const rowErrs = view.rowIssues.filter((issue) => issue.id === row.id);
                    return (
                      <div
                        key={row.id}
                        data-testid="art60-native-pt-row"
                        className="rounded border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5"
                      >
                        <div className="grid gap-2 sm:grid-cols-4 items-end text-xs">
                          <label className="block sm:col-span-2">
                            <span className="font-medium text-slate-700">Area</span>
                            <select
                              aria-label="Area part-time nativo"
                              className={input}
                              value={row.area ?? ''}
                              onChange={(e) =>
                                rebuildPopulation(
                                  wholeByArea,
                                  nativeRows.map((item) =>
                                    item.id === row.id
                                      ? {
                                          ...item,
                                          area: (e.target.value || undefined) as Art60OpeningCohort['area'],
                                        }
                                      : item
                                  )
                                )
                              }
                            >
                              {areas.map((area) => (
                                <option key={area} value={area}>
                                  {art60AreaLabels[area]}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="block">
                            <span className="font-medium text-slate-700">Percentuale PT (%)</span>
                            <input
                              aria-label="Percentuale part-time (%)"
                              className={input}
                              min="1"
                              max="99.99"
                              step="0.01"
                              type="number"
                              placeholder="Es. 80"
                              value={row.percentage ?? ''}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (
                                  raw === '' ||
                                  (e.target.valueAsNumber >= 0 && e.target.valueAsNumber <= 100)
                                ) {
                                  rebuildPopulation(
                                    wholeByArea,
                                    nativeRows.map((item) =>
                                      item.id === row.id
                                        ? {
                                            ...item,
                                            percentage:
                                              raw === '' ? undefined : e.target.valueAsNumber,
                                          }
                                        : item
                                    )
                                  );
                                }
                              }}
                            />
                          </label>

                          <label className="block">
                            <span className="font-medium text-slate-700">N. dipendenti</span>
                            <input
                              aria-label="Numero dipendenti part-time"
                              className={input}
                              min="1"
                              step="1"
                              type="number"
                              placeholder="Es. 2"
                              value={row.units ?? ''}
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (
                                  raw === '' ||
                                  (Number.isSafeInteger(e.target.valueAsNumber) &&
                                    e.target.valueAsNumber >= 0)
                                ) {
                                  rebuildPopulation(
                                    wholeByArea,
                                    nativeRows.map((item) =>
                                      item.id === row.id
                                        ? {
                                            ...item,
                                            units: raw === '' ? undefined : e.target.valueAsNumber,
                                          }
                                        : item
                                    )
                                  );
                                }
                              }}
                            />
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-slate-600">
                            {weighted != null
                              ? `= ${weighted.toLocaleString('it-IT', { maximumFractionDigits: 4 })} unità computate`
                              : 'Inserisci percentuale e numero di dipendenti'}
                          </span>
                          <button
                            type="button"
                            className={link}
                            onClick={() =>
                              rebuildPopulation(
                                wholeByArea,
                                nativeRows.filter((item) => item.id !== row.id)
                              )
                            }
                          >
                            Rimuovi riga
                          </button>
                        </div>

                        {rowErrs.map((issue) => (
                          <p key={issue.message} className="text-xs text-red-800">
                            {issue.message}
                          </p>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <table className="w-full text-left text-xs bg-white rounded border border-slate-200 overflow-hidden">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  {['Area', 'Unità computate', 'Col. 3 mensile', 'Quota annua (×12)', 'Riduzione calcolata'].map(
                    (label) => (
                      <th key={label} scope="col" className="p-2">
                        {label}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {areas.map((area) => (
                  <tr key={area} className="border-t">
                    <th scope="row" className="p-2 font-medium">
                      {art60AreaLabels[area]}
                    </th>
                    <td className="p-2">
                      {review.rosterComplete || view.rows.length > 0
                        ? view.result.ftePerArea[area].toLocaleString('it-IT')
                        : '—'}
                    </td>
                    <td className="p-2">{money(CONGLOBAMENTO_ART60_2026[area] / 12)}</td>
                    <td className="p-2">{money(CONGLOBAMENTO_ART60_2026[area])}</td>
                    <td className="p-2 font-semibold">
                      {view.analytic == null ? 'Da acquisire' : money(view.result.dettaglioPerArea[area].riduzione)}
                    </td>
                  </tr>
                ))}
              </tbody>
              {view.analytic != null && (
                <tfoot className="border-t bg-slate-50 font-bold">
                  <tr>
                    <td colSpan={4} className="p-2 text-right">
                      Totale ricalcolato
                    </td>
                    <td className="p-2">{money(view.analytic)}</td>
                  </tr>
                </tfoot>
              )}
            </table>

            {view.analytic != null && view.analytic !== review.actAmount && (
              <div>
                <button
                  type="button"
                  className="rounded-lg bg-[#cc4331] hover:bg-[#b53a2a] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                  onClick={() => {
                    setSplitIncluded(false);
                    edit({ actAmount: view.analytic, included: view.analytic });
                  }}
                >
                  Usa l’importo ricalcolato ({formatCurrency(view.analytic)}) come scorporo 2026
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Opzione 2: Quadratura allegato 2026 (facoltativa) */}
      <div className="pt-1">
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
            checked={quadraturaVisible}
            onChange={(event) => setUserToggledQuadratura(event.target.checked)}
          />
          <span>Vuoi verificare la quadratura con lordo e decurtazioni dell’allegato 2026?</span>
          <span className="text-slate-400">(facoltativo · non modifica il calcolo 2027)</span>
        </label>

        {quadraturaVisible && (
          <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <p className="text-xs text-slate-600">
              Serve solo a controllare la coerenza aritmetica del prospetto 2026 (stabile lorda
              prima delle riduzioni meno tutte le decurtazioni 2026, incluso lo scorporo art. 60).
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {amount('gross', 'Parte stabile lorda 2026 prima delle decurtazioni (€)')}
              {amount('deductions', 'Decurtazioni complessive 2026 incluso scorporo (€)')}
            </div>
            <p className="text-xs text-slate-700">
              Stabile ricostruita: <strong>{money(view.reconstructed)}</strong>
              {view.netDifference != null &&
                ' · differenza rispetto alla stabile netta riportata: ' + money(view.netDifference)}
            </p>
          </div>
        )}
      </div>

      {/* Opzione 3: Rettifica della Parte stabile certificata 2026 già registrata */}
      {draft.stableAmount != null && (
        <div className="pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
              checked={correctionVisible}
              onChange={(event) => setUserToggledCorrection(event.target.checked)}
            />
            <span>Devi rettificare la Parte stabile certificata 2026 già registrata?</span>
            <span className="text-slate-400">(solo per correzioni successive)</span>
          </label>

          {correctionVisible && (
            <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <p className="text-xs text-slate-600">
                Usa questa rettifica solo se la Parte stabile certificata 2026 sopra è già bloccata
                e devi sostituirla con un nuovo importo certificato mantenendo la cronologia.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span>Nuova stabile netta (€)</span>
                  <MonetaryInput
                    className={input}
                    aria-label="Nuova stabile netta (€)"
                    acceptLocaleDecimal
                    monetaryPath={path + 'originalBase'}
                    value={correctionAmount ?? ''}
                    onChange={(e) =>
                      setCorrectionAmount(
                        e.target.value === '' ? undefined : Number(e.target.value)
                      )
                    }
                  />
                </label>
                <label className="block">
                  <span>Motivo della rettifica</span>
                  <input
                    className={input}
                    value={correctionReason}
                    onChange={(e) => setCorrectionReason(e.target.value)}
                  />
                </label>
              </div>

              <div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
                    checked={correctionActVisible}
                    onChange={(event) => setUserToggledCorrectionAct(event.target.checked)}
                  />
                  <span>Vuoi introdurre gli estremi dell’atto di rettifica?</span>
                  <span className="text-slate-400">(facoltativo)</span>
                </label>
                {correctionActVisible && (
                  <div className="mt-2">
                    <DocumentReference2027
                      label="Atto della rettifica"
                      value={correctionAct}
                      onChange={setCorrectionAct}
                    />
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  className={link + ' text-xs disabled:opacity-50'}
                  disabled={
                    correctionAmount == null ||
                    correctionAmount === draft.stableAmount ||
                    !correctionReason.trim()
                  }
                  onClick={correction}
                >
                  Registra la rettifica
                </button>
              </div>

              {(review.corrections ?? []).map((item, i) => (
                <p key={i} className="text-xs text-slate-700">
                  {money(item.from)} → {money(item.to)}
                  {item.act ? ' · ' + item.act : ''} · {item.reason}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </details>
  );
}
