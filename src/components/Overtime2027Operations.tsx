import { useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import type { AnnualData } from '../domain';
import {
  findOvertimeReduction,
  findOvertimeSource,
  overtimeExcludedFromFundGuide,
  overtimeFadKeys,
  type Overtime2027Evidence,
} from '../domain/overtime2027';
import { resolveOvertime2027 } from '../logic/calculation/overtime2027';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters';
import {
  Overtime2027Panel,
  type OvertimeEditingTarget,
  type OvertimePanelSaveAction,
} from './Overtime2027Panel';

const action = 'rounded bg-red-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const smallAction = 'rounded bg-red-800 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50';
const linkBtn = 'font-semibold text-sm text-red-800 underline';
const money = (amount?: number) => (amount == null ? 'Da acquisire' : formatCurrency(amount));
const sum = FinancialMath.sumAll;

export function Overtime2027Operations() {
  const { state, dispatch, saveState } = useAppContext();
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<OvertimeEditingTarget | undefined>(undefined);

  const { annualData: annual, fondoAccessorioDipendenteData: fad } = state.fundData;
  const info = annual.straordinario2027 ?? {};
  const result = resolveOvertime2027(annual, fad);
  const preview = resolveOvertime2027(annual, fad, true);
  const current = state.calculationResult?.compliance.art23c2;
  const currentKnown =
    current?.status !== 'STALE' &&
    current?.review2027?.rows.every(row =>
      row.id === 'straordinario'
        ? result.start != null
        : row.documented || (row.notApplicable && !row.issues.length),
    );
  const stable = info.stable ?? {};
  const increment = info.increment ?? {};
  const savings = info.savings ?? {};
  const specific = info.specific ?? [];
  const reductions = info.reductions ?? [];

  const hasBaseline = preview.subject != null || result.subject != null;
  const delta = hasBaseline
    ? sum(
        preview.subject,
        -(result.subject ?? 0),
        preview.stableAddition,
        -result.stableAddition,
        -preview.fundDeduction,
        result.fundDeduction,
      )
    : undefined;
  const projectedTotal =
    current && currentKnown && delta != null ? sum(current.valoreSoggetto, delta) : undefined;

  const positiveIncrement = sum(annual.incrementoFondoStraordinario, -preview.fundDeduction) > 0;
  const withIncrement = resolveOvertime2027(
    { ...annual, straordinario2027: { ...info, increment: { ...increment, confirmed: true } } },
    fad,
  );
  const totalWithIncrement =
    current && currentKnown
      ? sum(
          current.valoreSoggetto,
          withIncrement.subject,
          -(result.subject ?? 0),
          -withIncrement.fundDeduction,
          result.fundDeduction,
        )
      : undefined;
  const ordinaryEvidence = annual.quadroRisorse2027?.evidence?.straordinario;
  const incrementCapIssue =
    positiveIncrement && !increment.confirmed
      ? !ordinaryEvidence?.confirmed
        ? 'Confermare la quota ordinaria di partenza prima di confermare l’incremento.'
        : !current?.review2027?.limitReady || totalWithIncrement == null
          ? 'Completare il limite e le altre componenti per verificare la copertura prima di confermare l’incremento.'
          : totalWithIncrement > current.limite
            ? 'L’incremento proposto supera il limite. Verificare la copertura e correggere l’importo o la quota finanziata.'
            : ''
      : '';

  const editAnnual = (patch: Partial<AnnualData>) =>
    dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: patch });
  const edit = (patch: Partial<Overtime2027Evidence>) =>
    editAnnual({ straordinario2027: { ...info, ...patch } });
  const writeFad = (key: typeof overtimeFadKeys[keyof typeof overtimeFadKeys], value?: number) =>
    dispatch({ type: 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA', payload: { [key]: value } });

  const focusEditor = () => {
    document.getElementById('straordinario-editor-2027')?.scrollIntoView?.({ block: 'nearest' });
  };

  function handlePanelSave(payload: OvertimePanelSaveAction) {
    if (payload.kind === 'ordinary') {
      editAnnual({ fondoLavoroStraordinario: payload.amount });
      setEditing(undefined);
      return;
    }
    if (payload.kind === 'increment') {
      writeFad(overtimeFadKeys.deduction, payload.deduction);
      const netPositive = sum(payload.amount, -(payload.deduction ?? 0)) > 0;
      const capBlocked =
        netPositive &&
        (!ordinaryEvidence?.confirmed ||
          !current?.review2027?.limitReady ||
          totalWithIncrement == null ||
          totalWithIncrement > current.limite);
      editAnnual({
        incrementoFondoStraordinario: payload.amount,
        riduzioneFondoParteStabile: undefined,
        straordinario2027: {
          ...info,
          increment: {
            ...payload.increment,
            confirmed: payload.increment.confirmed && !capBlocked,
          },
        },
      });
      setEditing(undefined);
      return;
    }
    if (payload.kind === 'specific') {
      const nextList = payload.editingId
        ? specific.map(row =>
            row.id === payload.editingId ? { id: row.id, ...payload.row } : row,
          )
        : [...specific, { id: crypto.randomUUID(), ...payload.row }];
      editAnnual({
        straordinario2027: { ...info, specificNone: false, specific: nextList },
        quadroRisorse2027: { ...annual.quadroRisorse2027, overtimeExcluded: undefined },
      });
      setEditing(undefined);
      return;
    }
    if (payload.kind === 'stableReduction') {
      writeFad(overtimeFadKeys.stable, payload.amount);
      edit({ stable: payload.stable });
      setEditing(undefined);
      return;
    }
    if (payload.kind === 'reduction') {
      const nextReductions = payload.editingId
        ? reductions.map(row =>
            row.id === payload.editingId ? { id: row.id, ...payload.row } : row,
          )
        : [...reductions, { id: crypto.randomUUID(), ...payload.row }];
      edit({ reductions: nextReductions });
      setEditing(undefined);
      return;
    }
    if (payload.kind === 'savings') {
      writeFad(overtimeFadKeys.savings, payload.amount);
      edit({ savings: payload.savings });
      setEditing(undefined);
    }
  }

  const ordinaryAmount = annual.fondoLavoroStraordinario;
  const hasIncrementEntry =
    annual.incrementoFondoStraordinario != null || fad[overtimeFadKeys.deduction] != null || result.deduction != null;
  const incrementCode: 'S.02' | 'S.03' | 'S.04' =
    annual.hasDirigenza === true
      ? 'S.02'
      : (result.deduction ?? 0) > 0
        ? 'S.04'
        : 'S.03';
  const incrementSpec = findOvertimeSource(incrementCode)!;
  const stableReductionAmount = fad[overtimeFadKeys.stable];
  const savingsAmount = fad[overtimeFadKeys.savings];

  const hasAnyRegistered =
    ordinaryAmount != null ||
    hasIncrementEntry ||
    result.specificRows.length > 0 ||
    stableReductionAmount != null ||
    result.reductionRows.length > 0 ||
    savingsAmount != null;

  const needsSpecificAbsence =
    result.start != null && result.excluded == null && !specific.length && !result.legacyExcluded;

  return (
    <div className="space-y-4">
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4" aria-live="polite">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs text-slate-600">Stanziamento ordinario risultante</p>
          <p className="mt-0.5 text-base font-bold text-slate-900" data-testid="overtime-ordinary">
            {money(result.ordinary)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Soggetto al limite art. 23</p>
        </div>
        <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-3">
          <p className="text-xs text-slate-600">Quota rilevante per il limite</p>
          <p className="mt-0.5 text-base font-bold text-slate-900" data-testid="overtime-subject">
            {money(result.subject)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Ordinario + specifiche rilevanti − riduzioni</p>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
          <p className="text-xs text-slate-600">Quote specifiche escluse</p>
          <p className="mt-0.5 text-base font-bold text-slate-900" data-testid="overtime-excluded">
            {money(result.excluded)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Escluse dal limite art. 23</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-xs text-slate-600">Totale complessivo</p>
          <p className="mt-0.5 text-base font-bold text-slate-900" data-testid="overtime-total">
            {money(result.total)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Rilevante + escluse (netto)</p>
        </div>
      </div>

      <div className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3">
        <div>
          <span className="text-slate-600">Trasferimento R.02 → Stabile Fondo:</span>{' '}
          <strong className="text-slate-900">+{money(preview.stableAddition)}</strong>
        </div>
        <div>
          <span className="text-slate-600">Finanziamento S.04 ← Stabile Fondo:</span>{' '}
          <strong className="text-slate-900">−{money(preview.fundDeduction)}</strong>
        </div>
        <div>
          <span className="text-slate-600">Economie a consuntivo → Variabile Fondo:</span>{' '}
          <strong className="text-slate-900">+{money(preview.variableAddition)}</strong>
        </div>
      </div>

      {needsSpecificAbsence && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 space-y-1.5">
          <p>
            Per determinare «Quote specifiche escluse» e «Totale complessivo», aggiungi le fonti speciali (S.05–S.24)
            nel selettore sottostante oppure attestane l’assenza:
          </p>
          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              className="rounded border-amber-400 text-red-800 focus:ring-red-800"
              checked={info.specificNone === true}
              onChange={event =>
                editAnnual({
                  straordinario2027: { ...info, specificNone: event.target.checked },
                  quadroRisorse2027: { ...annual.quadroRisorse2027, overtimeExcluded: undefined },
                })
              }
            />
            <span>Attesta assenza di finanziamenti specifici (straordinario elettorale, calamità, ecc.)</span>
          </label>
        </div>
      )}

      {!specific.length && !result.legacyExcluded && info.specificNone && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
          <span>Assenza di finanziamenti specifici attestata per l’esercizio {annual.annoRiferimento}.</span>
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => edit({ specificNone: false })}
          >
            Rimuovi attestazione
          </button>
        </div>
      )}

      {result.legacyExcluded ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          Totale delle esclusioni preesistente {money(result.legacyExcluded)}: registra le singole fonti speciali nel
          pannello qui sotto per qualificarle per titolo.
        </p>
      ) : null}

      <details className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        <summary className="cursor-pointer font-semibold text-slate-800">
          Cosa non rientra automaticamente nel Fondo straordinario (guida rapida)
        </summary>
        <ul className="mt-2 space-y-1">
          {overtimeExcludedFromFundGuide.map(entry => (
            <li key={entry.item}>
              <strong>{entry.item}:</strong> {entry.treatment}.
            </li>
          ))}
        </ul>
      </details>

      {hasAnyRegistered && (
        <div className="space-y-2" aria-label="Voci registrate del Fondo straordinario">
          {ordinaryAmount != null && (() => {
            const s01 = findOvertimeSource('S.01')!;
            return (
              <article
                data-testid="overtime-registered-item"
                className={`space-y-1.5 rounded-xl border p-3 ${
                  editing?.kind === 'ordinary' ? 'border-red-700 bg-red-50/40' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      {s01.code} · {s01.label}
                    </h4>
                    <p className="text-xs text-slate-600">{s01.normativeSource}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded border border-rose-200 bg-rose-100 px-2 py-0.5 font-semibold text-rose-900">
                      Incluso nel limite
                    </span>
                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                      RGS {s01.rgsCode}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-4 text-xs text-slate-700">
                  <span>
                    <strong>Dotazione di riferimento:</strong> {money(ordinaryAmount)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    className={linkBtn}
                    onClick={() => {
                      setEditing({ kind: 'ordinary' });
                      focusEditor();
                    }}
                  >
                    Modifica
                  </button>
                  <button
                    type="button"
                    className={linkBtn}
                    onClick={() => {
                      if (editing?.kind === 'ordinary') setEditing(undefined);
                      editAnnual({ fondoLavoroStraordinario: undefined });
                    }}
                  >
                    Rimuovi
                  </button>
                </div>
              </article>
            );
          })()}

          {hasIncrementEntry && (() => {
            const issueText = result.incrementIssue || incrementCapIssue;
            const confirmed = increment.confirmed && !issueText;
            const displayAmount =
              incrementCode === 'S.04'
                ? (result.deduction ?? annual.incrementoFondoStraordinario)
                : annual.incrementoFondoStraordinario;
            return (
              <article
                data-testid="overtime-registered-item"
                className={`space-y-1.5 rounded-xl border p-3 ${
                  editing?.kind === 'increment' ? 'border-red-700 bg-red-50/40' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      {incrementSpec.code} · {incrementSpec.label}
                    </h4>
                    <p className="text-xs text-slate-600">{incrementSpec.normativeSource}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded border border-rose-200 bg-rose-100 px-2 py-0.5 font-semibold text-rose-900">
                      Incluso nel limite
                    </span>
                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                      RGS {incrementSpec.rgsCode}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        confirmed ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {confirmed ? 'Confermata' : 'Da confermare'}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
                  <span>
                    <strong>Importo:</strong> {money(displayAmount)}
                  </span>
                  {result.deduction != null && result.deduction > 0 && (
                    <span>
                      <strong>Riduzione Fondo dipendenti:</strong> {money(result.deduction)}
                    </span>
                  )}
                  {increment.act?.trim() && (
                    <span>
                      <strong>Atto:</strong> {increment.act}
                    </span>
                  )}
                  {increment.agreement?.trim() && (
                    <span>
                      <strong>Contrattazione:</strong> {increment.agreement}
                    </span>
                  )}
                </div>
                {issueText && <p className="text-xs text-amber-900">{issueText}</p>}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    className={linkBtn}
                    onClick={() => {
                      setEditing({ kind: 'increment', code: incrementCode });
                      focusEditor();
                    }}
                  >
                    Modifica
                  </button>
                  {!confirmed && (
                    <button
                      type="button"
                      className={smallAction}
                      disabled={Boolean(issueText)}
                      onClick={() => edit({ increment: { ...increment, confirmed: true } })}
                    >
                      Conferma
                    </button>
                  )}
                  <button
                    type="button"
                    className={linkBtn}
                    onClick={() => {
                      if (editing?.kind === 'increment') setEditing(undefined);
                      writeFad(overtimeFadKeys.deduction, undefined);
                      editAnnual({
                        incrementoFondoStraordinario: undefined,
                        riduzioneFondoParteStabile: undefined,
                        straordinario2027: { ...info, increment: undefined },
                      });
                    }}
                  >
                    Rimuovi
                  </button>
                </div>
              </article>
            );
          })()}

          {result.specificRows.map((row, index) => {
            const spec = row.sourceSpec;
            const titleText =
              spec?.code === 'S.24' && row.title?.trim()
                ? `${spec.code} · ${row.title.trim()}`
                : spec
                  ? `${spec.code} · ${spec.label}`
                  : `Risorsa speciale ${index + 1}${row.title ? ' · ' + row.title : ''}`;
            const isExcluded = row.effectiveTreatment === 'excluded';
            const confirmed = row.confirmed === true && !row.issue;
            return (
              <article
                key={row.id}
                data-testid="overtime-registered-item"
                className={`space-y-1.5 rounded-xl border p-3 ${
                  editing?.kind === 'specific' && editing.row.id === row.id
                    ? 'border-red-700 bg-red-50/40'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">{titleText}</h4>
                    {spec && <p className="text-xs text-slate-600">{spec.normativeSource}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span
                      className={`rounded border px-2 py-0.5 font-semibold ${
                        isExcluded
                          ? 'border-emerald-200 bg-emerald-100 text-emerald-900'
                          : row.effectiveTreatment === 'included'
                            ? 'border-rose-200 bg-rose-100 text-rose-900'
                            : 'border-slate-200 bg-slate-100 text-slate-700'
                      }`}
                    >
                      {isExcluded
                        ? 'Esclusa dal limite'
                        : row.effectiveTreatment === 'included'
                          ? 'Rilevante nel limite'
                          : 'Da qualificare'}
                    </span>
                    {spec && (
                      <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                        RGS {spec.rgsCode}
                      </span>
                    )}
                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        confirmed ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {confirmed ? 'Confermata' : 'Da confermare'}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
                  <span>
                    <strong>Importo:</strong> {money(row.amount)}
                  </span>
                  {row.fundingTitle?.trim() && (
                    <span>
                      <strong>Atto:</strong> {row.fundingTitle}
                    </span>
                  )}
                  {row.exclusionTitle?.trim() && (
                    <span>
                      <strong>Titolo esclusione:</strong> {row.exclusionTitle}
                    </span>
                  )}
                </div>
                {row.issue && <p id={'specific-issue-' + row.id} className="text-xs text-amber-900">{row.issue}</p>}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    className={linkBtn}
                    onClick={() => {
                      setEditing({ kind: 'specific', row });
                      focusEditor();
                    }}
                  >
                    Modifica
                  </button>
                  {!confirmed && (
                    <button
                      type="button"
                      className={smallAction}
                      disabled={Boolean(row.issue)}
                      aria-describedby={row.issue ? 'specific-issue-' + row.id : undefined}
                      onClick={() =>
                        edit({
                          specific: specific.map(item =>
                            item.id === row.id ? { ...item, confirmed: true } : item,
                          ),
                        })
                      }
                    >
                      Conferma
                    </button>
                  )}
                  <button
                    type="button"
                    className={linkBtn}
                    onClick={() => {
                      if (editing?.kind === 'specific' && editing.row.id === row.id) {
                        setEditing(undefined);
                      }
                      edit({ specific: specific.filter(item => item.id !== row.id) });
                    }}
                  >
                    Rimuovi
                  </button>
                </div>
              </article>
            );
          })}

          {stableReductionAmount != null && (() => {
            const r02 = findOvertimeReduction('R.02')!;
            const confirmed = stable.confirmed === true && !result.stableIssue;
            return (
              <article
                data-testid="overtime-registered-item"
                className={`space-y-1.5 rounded-xl border p-3 ${
                  editing?.kind === 'stableReduction'
                    ? 'border-red-700 bg-red-50/40'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      {r02.code} · {r02.label}
                    </h4>
                    <p className="text-xs text-slate-600">{r02.normativeSource}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded border border-indigo-200 bg-indigo-100 px-2 py-0.5 font-semibold text-indigo-900">
                      {r02.natureLabel}
                    </span>
                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                      RGS {r02.rgsCode}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        confirmed ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {confirmed ? 'Confermata' : 'Da confermare'}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
                  <span>
                    <strong>Importo:</strong> {money(stableReductionAmount)}
                  </span>
                  {stable.act?.trim() && (
                    <span>
                      <strong>Atto:</strong> {stable.act}
                    </span>
                  )}
                </div>
                {result.stableIssue && <p className="text-xs text-amber-900">{result.stableIssue}</p>}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    className={linkBtn}
                    onClick={() => {
                      setEditing({ kind: 'stableReduction' });
                      focusEditor();
                    }}
                  >
                    Modifica
                  </button>
                  {!confirmed && (
                    <button
                      type="button"
                      className={smallAction}
                      disabled={Boolean(result.stableIssue)}
                      onClick={() => edit({ stable: { ...stable, confirmed: true } })}
                    >
                      Conferma
                    </button>
                  )}
                  <button
                    type="button"
                    className={linkBtn}
                    onClick={() => {
                      if (editing?.kind === 'stableReduction') setEditing(undefined);
                      writeFad(overtimeFadKeys.stable, undefined);
                      edit({ stable: undefined });
                    }}
                  >
                    Rimuovi
                  </button>
                </div>
              </article>
            );
          })()}

          {result.reductionRows.map((row, index) => {
            const spec = row.spec;
            const titleText =
              spec?.code === 'R.10' && row.title?.trim()
                ? `${spec.code} · ${row.title.trim()}`
                : spec
                  ? `${spec.code} · ${spec.label}`
                  : `Riduzione straordinario ${index + 1}`;
            const confirmed = row.confirmed === true && !row.issue;
            return (
              <article
                key={row.id}
                data-testid="overtime-registered-item"
                className={`space-y-1.5 rounded-xl border p-3 ${
                  editing?.kind === 'reduction' && editing.row.id === row.id
                    ? 'border-red-700 bg-red-50/40'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">{titleText}</h4>
                    {spec && <p className="text-xs text-slate-600">{spec.normativeSource}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded border border-sky-200 bg-sky-100 px-2 py-0.5 font-semibold text-sky-900">
                      {row.effectiveTreatment === 'included'
                        ? 'Riduce risorse soggette al limite'
                        : row.effectiveTreatment === 'excluded'
                          ? 'Riduce risorse escluse dal limite'
                          : 'Da qualificare'}
                    </span>
                    {spec && (
                      <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                        RGS {spec.rgsCode}
                      </span>
                    )}
                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        confirmed ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {confirmed ? 'Confermata' : 'Da confermare'}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
                  <span>
                    <strong>Effetto netto:</strong> {money(row.delta)}
                  </span>
                  {row.absorbed != null && row.absorbed > 0 && (
                    <span>
                      <strong>Già incorporata:</strong> {money(row.absorbed)}
                    </span>
                  )}
                  {row.endYear != null && (
                    <span>
                      <strong>Conclusione:</strong> {row.endYear}
                    </span>
                  )}
                  {row.act?.trim() && (
                    <span>
                      <strong>Atto:</strong> {row.act}
                    </span>
                  )}
                </div>
                {row.issue && <p className="text-xs text-amber-900">{row.issue}</p>}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    className={linkBtn}
                    onClick={() => {
                      setEditing({ kind: 'reduction', row });
                      focusEditor();
                    }}
                  >
                    Modifica
                  </button>
                  {!confirmed && (
                    <button
                      type="button"
                      className={smallAction}
                      disabled={Boolean(row.issue)}
                      onClick={() =>
                        edit({
                          reductions: reductions.map(item =>
                            item.id === row.id ? { ...item, confirmed: true } : item,
                          ),
                        })
                      }
                    >
                      Conferma
                    </button>
                  )}
                  <button
                    type="button"
                    className={linkBtn}
                    onClick={() => {
                      if (editing?.kind === 'reduction' && editing.row.id === row.id) {
                        setEditing(undefined);
                      }
                      edit({ reductions: reductions.filter(item => item.id !== row.id) });
                    }}
                  >
                    Rimuovi
                  </button>
                </div>
              </article>
            );
          })}

          {savingsAmount != null && (() => {
            const confirmed = savings.confirmed === true && !result.savingsIssue;
            const netSavings = Math.max(0, sum(savingsAmount, -(savings.used ?? 0)));
            return (
              <article
                data-testid="overtime-registered-item"
                className={`space-y-1.5 rounded-xl border p-3 ${
                  editing?.kind === 'savings' ? 'border-red-700 bg-red-50/40' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      Economie accertate a consuntivo → Parte variabile Fondo
                    </h4>
                    <p className="text-xs text-slate-600">Art. 37, c. 4, lett. d) e c. 5, CCNL 28.10.2026</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded border border-emerald-200 bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900">
                      Esclusa dal limite art. 23, c. 2
                    </span>
                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                      RGS F25Y
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        confirmed ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {confirmed ? 'Confermata' : 'Da confermare'}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
                  <span>
                    <strong>Economie lorde:</strong> {money(savingsAmount)}
                  </span>
                  <span>
                    <strong>Netto al Fondo {annual.annoRiferimento}:</strong> {money(netSavings)}
                  </span>
                  {savings.origin != null && (
                    <span>
                      <strong>Provenienza:</strong> {savings.origin}
                    </span>
                  )}
                  {savings.act?.trim() && (
                    <span>
                      <strong>Atto:</strong> {savings.act}
                    </span>
                  )}
                </div>
                {result.savingsIssue && <p className="text-xs text-amber-900">{result.savingsIssue}</p>}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    className={linkBtn}
                    onClick={() => {
                      setEditing({ kind: 'savings' });
                      focusEditor();
                    }}
                  >
                    Modifica
                  </button>
                  {!confirmed && (
                    <button
                      type="button"
                      className={smallAction}
                      disabled={Boolean(result.savingsIssue)}
                      onClick={() => edit({ savings: { ...savings, confirmed: true } })}
                    >
                      Conferma
                    </button>
                  )}
                  <button
                    type="button"
                    className={linkBtn}
                    onClick={() => {
                      if (editing?.kind === 'savings') setEditing(undefined);
                      writeFad(overtimeFadKeys.savings, undefined);
                      edit({ savings: undefined });
                    }}
                  >
                    Rimuovi
                  </button>
                </div>
              </article>
            );
          })()}
        </div>
      )}

      <Overtime2027Panel
        annual={annual}
        fad={fad}
        editing={editing}
        onCancelEdit={() => setEditing(undefined)}
        onSave={handlePanelSave}
      />

      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm" data-testid="overtime-preview">
        <h3 className="font-semibold text-slate-900">
          Effetto delle operazioni documentate e delle proposte prima della conferma
        </h3>
        <div className="grid gap-2 sm:grid-cols-2">
          <p>
            Ordinario risultante: <strong>{money(preview.ordinary)}</strong>
          </p>
          <p>
            Quota rilevante limite art. 23: <strong>{money(preview.subject)}</strong>
          </p>
          <p>
            Totale riduzioni straordinario: <strong>{money(preview.totalReductions)}</strong>
          </p>
          <p>
            Fondo dipendenti, parte stabile:{' '}
            <strong>{money(sum(preview.stableAddition, -preview.fundDeduction))}</strong>
          </p>
          <p>
            Fondo dipendenti, parte variabile: <strong>{money(preview.variableAddition)}</strong>
          </p>
          <p>
            Variazione rispetto all’assetto registrato: <strong>{money(delta)}</strong>
          </p>
          <p className="sm:col-span-2">
            Totale soggetto dopo la proposta: <strong>{money(projectedTotal)}</strong>
          </p>
        </div>
      </div>

      <p className="text-xs text-slate-600">
        Quando correggi una variazione confermata, verifica gli atti e confermala nuovamente.
      </p>
      <button
        type="button"
        className={action}
        disabled={saving}
        onClick={async () => {
          setNotice('');
          setSaving(true);
          try {
            const saved = await saveState();
            setNotice(
              saved.success
                ? 'Scheda straordinario salvata nella pratica 2027.'
                : saved.error ?? 'Salvataggio da verificare.',
            );
          } finally {
            setSaving(false);
          }
        }}
      >
        Salva scheda straordinario
      </button>
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
