import { useEffect, useState } from 'react';
import {
  dirigenzaConditionalByCode,
  dirigenzaConditionalCatalog,
  type DirigenzaConditionalCode,
  type DirigenzaConditionalItem2027,
  type DirigenzaConditionalStatus,
} from '../domain/dirigenza2027';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters';
import { MonetaryInput } from './shared/MonetaryInput';
import { fund2027Input, fund2027PrimaryBtn, fund2027SecondaryBtn } from './fund2027Appearance';

const control = fund2027Input;
const primary = fund2027PrimaryBtn;
const secondary = fund2027SecondaryBtn;

export const dirigenzaConditionalStatusLabels: Record<DirigenzaConditionalStatus, string> = {
  INCLUSA: 'Inclusa nel limite art. 23, c. 2',
  ESCLUSA: 'Esclusa dal limite art. 23, c. 2',
  MISTA: 'Mista · quota inclusa e quota esclusa',
  DA_VERIFICARE: 'Da verificare · computo prudenziale nel limite',
};

export interface DirigenzaConditionalPanelProps {
  editing?: DirigenzaConditionalItem2027;
  disabled?: boolean;
  onCancelEdit?: () => void;
  onConfirm: (item: Omit<DirigenzaConditionalItem2027, 'id'>) => void;
}

export function DirigenzaConditionalPanel({
  editing,
  disabled = false,
  onCancelEdit,
  onConfirm,
}: DirigenzaConditionalPanelProps) {
  const [selectedCode, setSelectedCode] = useState<DirigenzaConditionalCode | ''>('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState<number>();
  const [status, setStatus] = useState<DirigenzaConditionalStatus>('DA_VERIFICARE');
  const [subjectAmount, setSubjectAmount] = useState<number>();
  const [excludedAmount, setExcludedAmount] = useState<number>();
  const [exclusionReference, setExclusionReference] = useState('');
  const [notes, setNotes] = useState('');

  const reset = () => {
    setSelectedCode('');
    setTitle('');
    setAmount(undefined);
    setStatus('DA_VERIFICARE');
    setSubjectAmount(undefined);
    setExcludedAmount(undefined);
    setExclusionReference('');
    setNotes('');
  };

  useEffect(() => {
    if (!editing) {
      reset();
      return;
    }
    setSelectedCode(editing.code);
    setTitle(editing.title ?? '');
    setAmount(editing.amount);
    setStatus(editing.status ?? 'DA_VERIFICARE');
    setSubjectAmount(editing.subjectAmount);
    setExcludedAmount(editing.excludedAmount);
    setExclusionReference(editing.exclusionReference ?? '');
    setNotes(editing.notes ?? '');
  }, [editing]);

  const spec = selectedCode ? dirigenzaConditionalByCode[selectedCode] : undefined;
  const requiresRef =
    status === 'ESCLUSA' ||
    (status === 'MISTA' && (excludedAmount ?? 0) > 0) ||
    selectedCode === 'C.12';
  const isMixed = status === 'MISTA';
  const mixedBalanced =
    !isMixed ||
    (amount != null &&
      subjectAmount != null &&
      excludedAmount != null &&
      Math.abs(FinancialMath.subtractExact(amount, FinancialMath.sumAll(subjectAmount, excludedAmount))) <= 0.01);

  const canSubmit =
    !disabled &&
    Boolean(spec) &&
    amount != null &&
    mixedBalanced &&
    (!spec?.requiresTitle || Boolean(title.trim())) &&
    (status !== 'ESCLUSA' || Boolean(exclusionReference.trim())) &&
    (!isMixed || (excludedAmount ?? 0) <= 0 || Boolean(exclusionReference.trim())) &&
    (selectedCode !== 'C.12' || Boolean(exclusionReference.trim()));

  const handleConfirm = () => {
    if (!spec || amount == null) return;
    onConfirm({
      code: spec.code,
      title: title.trim() || undefined,
      amount,
      status,
      subjectAmount: isMixed ? subjectAmount ?? 0 : undefined,
      excludedAmount: isMixed ? excludedAmount ?? 0 : undefined,
      exclusionReference: exclusionReference.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    if (!editing) reset();
  };

  return (
    <div
      id="dirigenza-conditional-editor"
      data-testid="dirigenza-conditional-panel"
      className="space-y-4 rounded-xl border border-slate-300 bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            {editing ? `Modifica fonte condizionale (${editing.code})` : 'Aggiungi una fonte condizionale (C.01–C.12)'}
          </h4>
          <p className="text-xs text-slate-600">
            Classificazione a 4 stati (INCLUSA, ESCLUSA, MISTA, DA_VERIFICARE). L’esclusione richiede riferimento legislativo o giurisprudenziale.
          </p>
        </div>
        {editing && onCancelEdit && (
          <button type="button" className={secondary} onClick={onCancelEdit}>
            Annulla modifica
          </button>
        )}
      </div>

      <label className="block text-sm font-medium">
        Fattispecie della fonte condizionale
        <select
          aria-label="Fattispecie della fonte condizionale"
          className={control}
          disabled={disabled}
          value={selectedCode}
          onChange={event => {
            const nextCode = event.target.value as DirigenzaConditionalCode | '';
            setSelectedCode(nextCode);
          }}
        >
          <option value="">Seleziona una fattispecie (C.01–C.12)</option>
          {dirigenzaConditionalCatalog.map(entry => (
            <option key={entry.code} value={entry.code}>
              {entry.code} · {entry.label}
            </option>
          ))}
        </select>
      </label>

      {spec && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700">
          <p>
            <strong>Fonte normativa:</strong> {spec.normativeSource}
          </p>
          <p>{spec.guidance}</p>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-900">
              {spec.requiresTitle ? 'Titolo / oggetto della disposizione (obbligatorio)' : 'Descrizione specifica (facoltativa)'}
              <input
                type="text"
                aria-label="Descrizione della fonte condizionale"
                className={control}
                disabled={disabled}
                placeholder={spec.label}
                value={title}
                onChange={event => setTitle(event.target.value)}
              />
            </label>

            <label className="block text-sm font-medium text-slate-900">
              Importo complessivo (€)
              <MonetaryInput
                aria-label="Importo della fonte condizionale (€)"
                className={control}
                monetaryPath="annualData.dirigenza2027.conditionalItems.0.amount"
                acceptLocaleDecimal
                placeholder="0,00"
                disabled={disabled}
                value={amount ?? ''}
                onChange={event =>
                  setAmount(event.target.value === '' ? undefined : Number(event.target.value))
                }
              />
            </label>
          </div>

          <label className="block text-sm font-medium text-slate-900">
            Stato rispetto al limite art. 23, c. 2
            <select
              aria-label="Stato rispetto al limite art. 23, c. 2"
              className={control}
              disabled={disabled}
              value={status}
              onChange={event => setStatus(event.target.value as DirigenzaConditionalStatus)}
            >
              {(Object.keys(dirigenzaConditionalStatusLabels) as DirigenzaConditionalStatus[]).map(key => (
                <option key={key} value={key}>
                  {key} · {dirigenzaConditionalStatusLabels[key]}
                </option>
              ))}
            </select>
          </label>

          {status === 'DA_VERIFICARE' && (
            <p className="rounded border border-sky-200 bg-sky-50 p-2 text-xs text-sky-950">
              Computo prudenziale: finché resta in <strong>DA_VERIFICARE</strong>, l’importo concorre al 100% al limite art. 23, c. 2 e la componente Dirigenza resta «Proposto in bozza».
            </p>
          )}

          {isMixed && (
            <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-900">
                Quota inclusa nel limite (€)
                <MonetaryInput
                  aria-label="Quota inclusa nel limite (€)"
                  className={control}
                  monetaryPath="annualData.dirigenza2027.conditionalItems.0.subjectAmount"
                  acceptLocaleDecimal
                  placeholder="0,00"
                  disabled={disabled}
                  value={subjectAmount ?? ''}
                  onChange={event =>
                    setSubjectAmount(event.target.value === '' ? undefined : Number(event.target.value))
                  }
                />
              </label>
              <label className="block text-sm font-medium text-slate-900">
                Quota esclusa dal limite (€)
                <MonetaryInput
                  aria-label="Quota esclusa dal limite (€)"
                  className={control}
                  monetaryPath="annualData.dirigenza2027.conditionalItems.0.excludedAmount"
                  acceptLocaleDecimal
                  placeholder="0,00"
                  disabled={disabled}
                  value={excludedAmount ?? ''}
                  onChange={event =>
                    setExcludedAmount(event.target.value === '' ? undefined : Number(event.target.value))
                  }
                />
              </label>
              {!mixedBalanced && amount != null && (
                <p role="alert" className="sm:col-span-2 text-xs font-semibold text-amber-900">
                  La somma tra quota inclusa e quota esclusa deve coincidere con l’importo complessivo ({formatCurrency(amount)}).
                </p>
              )}
            </div>
          )}

          <label className="block text-sm font-medium text-slate-900">
            {requiresRef
              ? 'Riferimento legislativo o giurisprudenziale (obbligatorio)'
              : 'Riferimento legislativo o giurisprudenziale (facoltativo)'}
            <input
              type="text"
              aria-label="Riferimento legislativo o giurisprudenziale"
              className={control}
              disabled={disabled}
              placeholder="Es. Art. 43 L. 449/1997 · Corte dei conti Liguria n. 105/2018"
              value={exclusionReference}
              onChange={event => setExclusionReference(event.target.value)}
            />
          </label>

          <label className="block text-sm font-medium text-slate-900">
            Note istruttorie (facoltativo)
            <input
              type="text"
              aria-label="Note istruttorie della fonte condizionale"
              className={control}
              disabled={disabled}
              placeholder="Facoltativo"
              value={notes}
              onChange={event => setNotes(event.target.value)}
            />
          </label>

          <div>
            <button type="button" className={primary} disabled={!canSubmit} onClick={handleConfirm}>
              {editing ? 'Salva modifica' : 'Aggiungi fonte condizionale'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
