import { useEffect, useMemo, useState } from 'react';
import type { FundLedgerEntry } from '../domain';
import {
  findReductionType,
  reductionCatalog,
  type FundReduction2027,
  type ReductionCode,
  type ReductionNature,
} from '../domain/constitution2027';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters';
import { DocumentReference2027 } from './DocumentReference2027';
import { MonetaryInput } from './shared/MonetaryInput';

const control = 'mt-1 block w-full rounded border border-slate-300 bg-white p-2 text-sm text-slate-900';
const primary = 'rounded bg-red-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const secondary = 'rounded border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900';

const natureBadges: Record<ReductionNature, string> = {
  annual: 'bg-sky-100 text-sky-900 border-sky-200',
  permanent: 'bg-rose-100 text-rose-900 border-rose-200',
  temporary: 'bg-amber-100 text-amber-900 border-amber-200',
  transfer: 'bg-indigo-100 text-indigo-900 border-indigo-200',
  historical: 'bg-slate-100 text-slate-800 border-slate-300',
};

const money = (value?: number) => (value == null ? 'Da acquisire' : formatCurrency(value));

export interface ReductionTargetOption {
  id: string;
  description: string;
  component: 'STABLE' | 'VARIABLE';
  art23Treatment?: FundLedgerEntry['art23Treatment'];
  amount?: number | null;
}

export interface FundReductionPanelProps {
  editing?: FundReduction2027;
  targets: ReductionTargetOption[];
  subjectCapAvailable?: number;
  relevantMargin?: number;
  autoEqReduction?: number;
  onCancelEdit?: () => void;
  onConfirm: (reduction: Omit<FundReduction2027, 'id'>) => void;
}

export function FundReductionPanel({
  editing,
  targets,
  subjectCapAvailable,
  relevantMargin,
  autoEqReduction,
  onCancelEdit,
  onConfirm,
}: FundReductionPanelProps) {
  const [tab, setTab] = useState<'operative' | 'historical'>('operative');
  const [selectedCode, setSelectedCode] = useState<ReductionCode | ''>('');
  const [targetId, setTargetId] = useState<string>('');
  const [amount, setAmount] = useState<number>();
  const [absorbed, setAbsorbed] = useState<number>();
  const [showAbsorbedInput, setShowAbsorbedInput] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [endYear, setEndYear] = useState<number>();
  const [act, setAct] = useState<string | undefined>();
  const [showDocAct, setShowDocAct] = useState(false);

  const resetLocalState = () => {
    setTab('operative');
    setSelectedCode('');
    setTargetId('');
    setAmount(undefined);
    setAbsorbed(undefined);
    setShowAbsorbedInput(false);
    setCustomTitle('');
    setEndYear(undefined);
    setAct(undefined);
    setShowDocAct(false);
  };

  useEffect(() => {
    if (!editing) {
      resetLocalState();
      return;
    }
    const initialSpec = findReductionType(editing.code);
    setTab(initialSpec?.isHistoricalOrManagedElsewhere ? 'historical' : 'operative');
    setSelectedCode(initialSpec?.code ?? '');
    setTargetId(initialSpec?.isCapAdjustment ? '' : (editing.target ?? ''));
    setAmount(editing.amount);
    setAbsorbed(editing.absorbed);
    setShowAbsorbedInput(
      Boolean(initialSpec?.showAbsorbedByDefault || (editing.absorbed != null && editing.absorbed > 0)),
    );
    setCustomTitle(initialSpec?.code === 'D.15' ? (editing.title ?? '') : (!initialSpec ? (editing.title ?? '') : ''));
    setEndYear(editing.endYear);
    setAct(editing.act);
    setShowDocAct(Boolean(editing.act?.trim()));
  }, [editing]);

  const operativeItems = useMemo(
    () => reductionCatalog.filter(item => !item.isHistoricalOrManagedElsewhere),
    [],
  );
  const historicalItems = useMemo(
    () => reductionCatalog.filter(item => item.isHistoricalOrManagedElsewhere),
    [],
  );
  const listItems = tab === 'operative' ? operativeItems : historicalItems;

  const selectedSpec = findReductionType(selectedCode);

  const compatibleTargets = useMemo(() => {
    if (!selectedSpec || selectedSpec.isCapAdjustment) return [];
    return targets.filter(item => selectedSpec.allowedComponents.includes(item.component));
  }, [selectedSpec, targets]);

  useEffect(() => {
    if (!selectedSpec) return;
    if (selectedSpec.isCapAdjustment) {
      if (targetId) setTargetId('');
      return;
    }
    if (compatibleTargets.length === 1) {
      setTargetId(compatibleTargets[0].id);
    } else if (targetId && !compatibleTargets.some(t => t.id === targetId)) {
      setTargetId('');
    }
  }, [selectedSpec, compatibleTargets, targetId]);

  const selectedTarget = selectedSpec?.isCapAdjustment ? undefined : targets.find(t => t.id === targetId);
  const effectiveAbsorbed = absorbed ?? 0;
  const delta = amount != null ? FinancialMath.sumAll(amount, -effectiveAbsorbed) : undefined;
  const effectiveTreatment = selectedSpec?.forceArt23Treatment ?? selectedTarget?.art23Treatment;
  const limitDelta =
    delta == null
      ? undefined
      : effectiveTreatment === 'SUBJECT'
        ? delta
        : effectiveTreatment === 'EXCLUDED'
          ? 0
          : undefined;
  const needsCustomTitle = selectedSpec?.code === 'D.15';
  const validTitle = !needsCustomTitle || Boolean(customTitle.trim());
  const validDelta = delta != null && delta >= 0;
  const hasRequiredTarget = Boolean(selectedSpec?.isCapAdjustment || targetId);
  const canSubmit = Boolean(selectedSpec) && hasRequiredTarget && validTitle && validDelta;
  const isEditing = Boolean(editing);

  function handleSelectCode(code: ReductionCode) {
    const spec = findReductionType(code);
    setSelectedCode(code);
    setShowAbsorbedInput(Boolean(spec?.showAbsorbedByDefault || (absorbed != null && absorbed > 0)));
    if (spec?.isCapAdjustment) setTargetId('');
    if (code !== 'D.15') setCustomTitle('');
  }

  function handleConfirm() {
    if (!canSubmit || !selectedSpec) return;
    const title = selectedSpec.code === 'D.15' ? customTitle.trim() : selectedSpec.label;
    const reason =
      selectedSpec.code === 'D.15' ? customTitle.trim() : selectedSpec.normativeSource;
    const withinCapacity = selectedSpec.isCapAdjustment
      ? (subjectCapAvailable != null && delta != null ? delta <= subjectCapAvailable : true)
      : (selectedTarget?.amount != null && delta != null ? delta <= selectedTarget.amount : true);
    const confirmed = selectedSpec.isCapAdjustment
      ? withinCapacity
      : (selectedTarget != null &&
          selectedTarget.art23Treatment !== 'UNDETERMINED' &&
          withinCapacity);
    onConfirm({
      code: selectedSpec.code,
      target: selectedSpec.isCapAdjustment ? undefined : targetId,
      amount,
      absorbed: effectiveAbsorbed,
      endYear: selectedSpec.showEndYear ? endYear : undefined,
      title,
      reason,
      act: act?.trim() ? act : undefined,
      confirmed,
    });
    if (!isEditing) {
      resetLocalState();
    }
  }

  return (
    <div
      id="decurtazioni-editor-2027"
      tabIndex={-1}
      data-testid="fund-reduction-panel"
      className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            {isEditing ? 'Modifica decurtazione 2027' : 'Nuova decurtazione, riduzione o trasferimento 2027'}
          </h3>
          <p className="text-xs text-slate-600">
            Sezione III Relazione tecnico-finanziaria RGS n. 25/2012 e Tabella 15 Conto annuale
          </p>
        </div>
        {isEditing && onCancelEdit && (
          <button type="button" className={secondary} onClick={onCancelEdit}>
            Annulla modifica
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Categoria decurtazioni">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'operative'}
          onClick={() => setTab('operative')}
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            tab === 'operative'
              ? 'border-red-800 bg-red-800 text-white'
              : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          Decurtazioni e trasferimenti 2027 ({operativeItems.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'historical'}
          onClick={() => setTab('historical')}
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            tab === 'historical'
              ? 'border-red-800 bg-red-800 text-white'
              : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          Storiche o gestite in altra scheda ({historicalItems.length})
        </button>
      </div>

      {tab === 'historical' && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <strong>Attenzione (art. 37, c. 2, CCNL 28.10.2026):</strong> le voci D.01, D.02 e D.07 sono già
          incorporate nella parte stabile 2026 consolidata; la voce D.13 è gestita nella scheda
          «Conglobamento indennità di comparto». Evita doppie sottrazioni.
        </p>
      )}

      <div
        role="listbox"
        aria-label="Tipologia di decurtazione"
        className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-200 bg-white"
      >
        {listItems.map((item) => {
          const active = selectedCode === item.code;
          return (
            <button
              key={item.code}
              type="button"
              role="option"
              aria-selected={active}
              onClick={() => handleSelectCode(item.code)}
              className={`block w-full whitespace-normal px-3 py-2.5 text-left transition-colors ${
                active ? 'bg-red-50 ring-1 ring-inset ring-red-700' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  {item.code} · {item.label}
                </span>
                <div className="flex shrink-0 flex-wrap gap-1.5">
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${natureBadges[item.nature]}`}
                  >
                    {item.natureLabel}
                  </span>
                  <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    RGS {item.rgsCode}
                  </span>
                </div>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">{item.normativeSource}</p>
            </button>
          );
        })}
      </div>

      {!selectedSpec && (
        <p className="text-xs text-slate-600">
          Seleziona una fattispecie dall’elenco sopra per inserire importo e parametri essenziali.
        </p>
      )}

      {selectedSpec && (
        <div className="space-y-4">
          <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <p className="font-semibold text-slate-900">
              {selectedSpec.code} · {selectedSpec.label}
            </p>
            <p>
              <strong>Riferimento normativo:</strong> {selectedSpec.normativeSource} ·{' '}
              <strong>Codice RGS Tabella 15:</strong> {selectedSpec.rgsCode}
            </p>
            <p>
              <strong>Effetto sul limite art. 23, c. 2:</strong> {selectedSpec.limitEffect}
            </p>
            {selectedSpec.operationalNote && (
              <p className="font-medium text-amber-900">{selectedSpec.operationalNote}</p>
            )}
          </div>

          {selectedSpec.code === 'D.08' && (autoEqReduction ?? 0) > 0 && (
            <p role="alert" data-testid="panel-d08-duplication-alert" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950">
              La scheda Fondo Elevate Qualificazioni genera già una decurtazione automatica di{' '}
              <strong>{money(autoEqReduction)}</strong> sul Fondo dipendenti. Inserire qui un’ulteriore D.08 senza quota assorbita produrrebbe una doppia riduzione.
            </p>
          )}

          {selectedSpec.isCapAdjustment && (
            <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-950 space-y-0.5">
              <p>
                <strong>RGS F00P · Risorse soggette al tetto art. 23, c. 2:</strong> questa decurtazione agisce
                sull’aggregato complessivo delle risorse rilevanti ai fini del limite 2016; non occorre individuare
                una singola voce stabile o variabile.
              </p>
              {subjectCapAvailable != null && (
                <p>
                  Risorse soggette attualmente documentate: <strong>{money(subjectCapAvailable)}</strong>.
                </p>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {!selectedSpec.isCapAdjustment && (
              <label className="block text-sm font-medium">
                Risorsa interessata
                <select
                  aria-label="Risorsa interessata"
                  className={control}
                  value={targetId}
                  onChange={(event) => setTargetId(event.target.value)}
                >
                  <option value="">Da individuare</option>
                  {compatibleTargets.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.description} · {item.component === 'STABLE' ? 'Stabile' : 'Variabile'}
                      {item.art23Treatment === 'EXCLUDED' ? ' (Esclusa art. 23)' : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block text-sm font-medium">
              {selectedSpec.code === 'D.09' || selectedSpec.code === 'D.10'
                ? 'Quota di recupero 2027 (€)'
                : 'Importo della decurtazione (€)'}
              <MonetaryInput
                aria-label={
                  selectedSpec.code === 'D.09' || selectedSpec.code === 'D.10'
                    ? 'Quota di recupero 2027 (€)'
                    : 'Importo della decurtazione (€)'
                }
                className={control}
                monetaryPath="annualData.costituzione2027.reductions.0.amount"
                acceptLocaleDecimal
                placeholder="0,00"
                value={amount ?? ''}
                onChange={(event) =>
                  setAmount(event.target.value === '' ? undefined : Number(event.target.value))
                }
              />
            </label>

            {needsCustomTitle && (
              <label className="block text-sm font-medium sm:col-span-2">
                Titolo giuridico / descrizione
                <input
                  type="text"
                  aria-label="Titolo giuridico / descrizione"
                  className={control}
                  placeholder="Indica titolo giuridico e motivazione della decurtazione"
                  value={customTitle}
                  onChange={(event) => setCustomTitle(event.target.value)}
                />
              </label>
            )}

            {selectedSpec.showEndYear && (
              <label className="block text-sm font-medium">
                Anno di conclusione (facoltativo)
                <input
                  type="number"
                  min={2026}
                  max={2099}
                  step={1}
                  aria-label="Anno di conclusione"
                  className={control}
                  placeholder="Es. 2028"
                  value={endYear ?? ''}
                  onChange={(event) => {
                    const val = event.target.valueAsNumber;
                    setEndYear(
                      event.target.value === '' || !Number.isInteger(val) ? undefined : val,
                    );
                  }}
                />
              </label>
            )}
          </div>

          {!selectedSpec.isCapAdjustment && !selectedSpec.showAbsorbedByDefault && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                checked={showAbsorbedInput}
                onChange={(event) => {
                  setShowAbsorbedInput(event.target.checked);
                  if (!event.target.checked) setAbsorbed(undefined);
                }}
              />
              <span>Una quota è già assorbita nella base 2026 o nella voce? (facoltativo)</span>
            </label>
          )}

          {showAbsorbedInput && (!selectedSpec.isCapAdjustment || (absorbed != null && absorbed > 0)) && (
            <label className="block text-sm font-medium">
              Quota già assorbita nel consolidato 2026 (€)
              <MonetaryInput
                aria-label="Quota già assorbita nel consolidato 2026 (€)"
                className={control}
                monetaryPath="annualData.costituzione2027.reductions.0.absorbed"
                acceptLocaleDecimal
                placeholder="0,00"
                value={absorbed ?? ''}
                onChange={(event) =>
                  setAbsorbed(event.target.value === '' ? undefined : Number(event.target.value))
                }
              />
            </label>
          )}

          <div className="pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                checked={showDocAct}
                onChange={(event) => {
                  setShowDocAct(event.target.checked);
                  if (!event.target.checked) setAct(undefined);
                }}
              />
              <span>Vuoi introdurre il riferimento documentale di questa decurtazione?</span>
              <span className="text-slate-400">(facoltativo)</span>
            </label>
            {showDocAct && (
              <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                <DocumentReference2027
                  label="Atto della riduzione"
                  value={act}
                  onChange={setAct}
                />
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 space-y-0.5">
            <p>
              Effetto netto sul Fondo <strong>{money(delta)}</strong> · effetto sulle risorse soggette al
              limite <strong>{money(limitDelta)}</strong>.
            </p>
            {limitDelta != null && relevantMargin != null && (
              <p>
                Margine sul limite dopo la decurtazione{' '}
                <strong>{money(FinancialMath.sumAll(relevantMargin, limitDelta))}</strong>.
              </p>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              className={secondary}
              onClick={() => {
                if (isEditing && onCancelEdit) {
                  onCancelEdit();
                } else {
                  resetLocalState();
                }
              }}
            >
              Annulla
            </button>
            <button
              type="button"
              className={primary}
              disabled={!canSubmit}
              onClick={handleConfirm}
            >
              {isEditing ? 'Salva modifica' : 'Aggiungi decurtazione'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
