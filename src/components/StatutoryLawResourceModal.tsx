import { useEffect, useMemo, useState } from 'react';
import {
  findStatutoryLaw,
  heterofinancingRequirements,
  resolveFixedLimitTreatment,
  statutoryLawCatalog,
  statutoryLawGroups,
  type Art23LimitRegime,
  type StatutoryLawGroup,
  type StatutoryLawSelection,
  type VariableResource2027,
} from '../domain/constitution2027';
import { MonetaryInput } from './shared/MonetaryInput';

const control = 'mt-1 block w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#C8102E] focus:outline-none focus:ring-2 focus:ring-[#C8102E]/15';
const primary = 'rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 transition-colors';
const secondary = 'rounded-[6px] border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 transition-colors';

const regimeMeta: Record<Art23LimitRegime, { badge: string; label: string }> = {
  EXCLUDED: { badge: 'bg-emerald-100 text-emerald-900 border-emerald-200', label: 'ESCLUSA' },
  SUBJECT: { badge: 'bg-rose-100 text-rose-900 border-rose-200', label: 'INCLUSA' },
  CONDITIONAL: { badge: 'bg-sky-100 text-sky-900 border-sky-200', label: 'INCLUSA / ESCLUSA' },
  VERIFY: { badge: 'bg-amber-100 text-amber-900 border-amber-200', label: 'DA VERIFICARE' },
};

export interface StatutoryLawResourceModalProps {
  open: boolean;
  initial?: VariableResource2027;
  onClose: () => void;
  onConfirm: (resource: Omit<VariableResource2027, 'id'>) => void;
}

export function StatutoryLawResourceModal({
  open,
  initial,
  onClose,
  onConfirm,
}: StatutoryLawResourceModalProps) {
  const [selectedCode, setSelectedCode] = useState<StatutoryLawSelection | ''>('');
  const [groupFilter, setGroupFilter] = useState<StatutoryLawGroup | 'all' | 'other'>('all');
  const [search, setSearch] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customSource, setCustomSource] = useState('');
  const [amount, setAmount] = useState<number>();
  const [treatment, setTreatment] = useState<'SUBJECT' | 'EXCLUDED' | ''>('');
  const [amountStatus, setAmountStatus] = useState<'allocated' | 'estimated'>('allocated');

  useEffect(() => {
    if (!open) return;
    setSearch('');
    if (initial) {
      const code = initial.statutoryCode ?? (initial.title ? 'other' : '');
      const entry = findStatutoryLaw(code);
      setSelectedCode(code);
      setGroupFilter(code === 'other' ? 'other' : entry?.group ?? 'all');
      setCustomTitle(code === 'other' ? initial.title ?? '' : '');
      setCustomSource(code === 'other' ? initial.reason ?? '' : '');
      setAmount(initial.amount);
      const fixed = resolveFixedLimitTreatment({ kind: 'e', statutoryCode: code || undefined });
      setTreatment(fixed ?? initial.treatment ?? (entry?.limitRegime === 'VERIFY' ? 'SUBJECT' : ''));
      setAmountStatus(initial.amountStatus ?? (initial.confirmed ? 'allocated' : 'allocated'));
    } else {
      setSelectedCode('');
      setGroupFilter('all');
      setCustomTitle('');
      setCustomSource('');
      setAmount(undefined);
      setTreatment('');
      setAmountStatus('allocated');
    }
  }, [open, initial]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredByGroup = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('it-IT');
    if (groupFilter === 'other') return [];
    return statutoryLawGroups
      .filter(group => groupFilter === 'all' || groupFilter === group.id)
      .map(group => {
        const items = statutoryLawCatalog.filter(item => {
          if (item.group !== group.id) return false;
          if (!q) return true;
          const haystack = `${item.number} ${item.label} ${item.normativeSource} ${item.limitReference}`.toLocaleLowerCase('it-IT');
          return haystack.includes(q);
        });
        return { group, items };
      })
      .filter(section => section.items.length > 0);
  }, [groupFilter, search]);

  if (!open) return null;

  const selectedEntry = selectedCode && selectedCode !== 'other' ? findStatutoryLaw(selectedCode) : undefined;
  const isOther = selectedCode === 'other';
  const fixedTreatment = selectedCode
    ? resolveFixedLimitTreatment({ kind: 'e', statutoryCode: selectedCode })
    : undefined;
  const effectiveTreatment = fixedTreatment ?? (treatment || undefined);
  const validSelection = Boolean(selectedEntry) || (isOther && Boolean(customTitle.trim()));
  const validAmount = amount != null && Number.isFinite(amount) && amount >= 0;
  const canSubmit = validSelection && validAmount;
  const isEditing = Boolean(initial);

  function handleSelectCode(next: StatutoryLawSelection) {
    setSelectedCode(next);
    if (next === 'other') {
      setTreatment('');
      return;
    }
    const entry = findStatutoryLaw(next);
    if (!entry) return;
    if (entry.limitRegime === 'EXCLUDED') setTreatment('EXCLUDED');
    else if (entry.limitRegime === 'SUBJECT') setTreatment('SUBJECT');
    else if (entry.limitRegime === 'VERIFY') setTreatment('SUBJECT');
    else setTreatment('');
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit || !selectedCode) return;
    const title = selectedEntry ? selectedEntry.label : customTitle.trim();
    const reason = selectedEntry
      ? selectedEntry.normativeSource
      : customSource.trim() || customTitle.trim();
    const confirmed = amountStatus === 'allocated' && Boolean(effectiveTreatment) && Boolean(reason.trim());
    onConfirm({
      kind: 'e',
      statutoryCode: selectedCode,
      title,
      destination: title,
      reason,
      duration: initial?.duration || '2027',
      act: initial?.act,
      amount,
      amountStatus,
      treatment: effectiveTreatment,
      confirmed,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="statutory-law-modal-title"
        className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-[8px] border border-slate-200 bg-white text-slate-900"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 id="statutory-law-modal-title" className="text-lg font-bold">
              {isEditing ? 'Modifica voce ex disposizioni di legge' : 'Nuova voce ex disposizioni di legge'}
            </h3>
            <p className="text-sm text-slate-600">
              Art. 37, comma 4, lett. e) e comma 5 · CCNL 28.10.2026
            </p>
          </div>
          <button type="button" className={secondary} onClick={onClose}>
            Chiudi
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-4">
          <div className="space-y-2">
            <label className="block text-sm font-medium">
              Cerca disposizione di legge
              <input
                type="search"
                aria-label="Cerca disposizione di legge"
                className={control}
                placeholder="Cerca per articolo, legge, materia (es. IMU, art. 45, art. 43, PNRR, avvocatura)…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtro per categoria normativa">
              <button
                type="button"
                onClick={() => setGroupFilter('all')}
                className={`rounded-[6px] border px-2.5 py-1 text-xs font-medium ${
                  groupFilter === 'all'
                    ? 'border-[#C8102E] bg-[#FDF2F4] text-[#C8102E]'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Tutte ({statutoryLawCatalog.length})
              </button>
              {statutoryLawGroups.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => setGroupFilter(group.id)}
                  className={`rounded-[6px] border px-2.5 py-1 text-xs font-medium ${
                    groupFilter === group.id
                      ? 'border-[#C8102E] bg-[#FDF2F4] text-[#C8102E]'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {group.shortTitle}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setGroupFilter('other');
                  handleSelectCode('other');
                }}
                className={`rounded-[6px] border px-2.5 py-1 text-xs font-medium ${
                  groupFilter === 'other'
                    ? 'border-[#C8102E] bg-[#FDF2F4] text-[#C8102E]'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Altra voce
              </button>
            </div>

            <div
              role="listbox"
              aria-label="Elenco disposizioni di legge"
              className="max-h-64 overflow-y-auto rounded-[8px] border border-slate-200 divide-y divide-slate-200 bg-white"
            >
              {filteredByGroup.map(({ group, items }) => (
                <div key={group.id}>
                  <div className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
                    {group.title}
                  </div>
                  <div className="divide-y divide-slate-100">
                    {items.map((item) => {
                      const active = selectedCode === item.code;
                      const meta = regimeMeta[item.limitRegime];
                      return (
                        <button
                          key={item.code}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => handleSelectCode(item.code)}
                          className={`block w-full whitespace-normal px-3 py-2.5 text-left transition-colors ${
                            active
                              ? 'bg-red-50 ring-1 ring-inset ring-red-700'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {item.number}. {item.label}
                            </span>
                            <span
                              className={`shrink-0 rounded border px-2 py-0.5 text-[11px] font-bold ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">{item.normativeSource}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <button
                type="button"
                role="option"
                aria-selected={isOther}
                onClick={() => handleSelectCode('other')}
                className={`block w-full whitespace-normal px-3 py-2.5 text-left transition-colors ${
                  isOther ? 'bg-red-50 ring-1 ring-inset ring-red-700' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    Altra voce (specifica disposizione di legge)
                  </span>
                  <span className="shrink-0 rounded border border-sky-200 bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-900">
                    INCLUSA / ESCLUSA
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Inserisci manualmente la voce e la relativa fonte normativa se non presente in elenco.
                </p>
              </button>
            </div>
          </div>

          {selectedEntry && (
            <div className="space-y-1.5 rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded border px-2 py-0.5 text-xs font-bold ${
                    regimeMeta[selectedEntry.limitRegime].badge
                  }`}
                >
                  {regimeMeta[selectedEntry.limitRegime].label}
                </span>
                <strong>{selectedEntry.number}. {selectedEntry.label}</strong>
              </div>
              <p className="text-xs text-slate-700">
                <strong>Fonte normativa:</strong> {selectedEntry.normativeSource}
              </p>
              <p className="text-xs text-slate-700">
                <strong>Riferimento al limite art. 23, c. 2:</strong> {selectedEntry.limitReference}
              </p>
              {selectedEntry.requiresHeterofinancingChecklist && (
                <details className="pt-1 text-xs text-slate-700">
                  <summary className="cursor-pointer font-semibold text-slate-800">
                    Condizioni generali della Corte dei conti per l’esclusione (eterofinanziamento)
                  </summary>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {heterofinancingRequirements.map((req) => (
                      <li key={req}>{req}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}

          {isOther && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Specifica della voce / risorsa
                <input
                  type="text"
                  aria-label="Specifica della voce / risorsa"
                  className={control}
                  placeholder="Es. Compensi previsti da legge regionale o statale"
                  value={customTitle}
                  onChange={(event) => setCustomTitle(event.target.value)}
                />
              </label>
              <label className="block text-sm font-medium">
                Fonte normativa (es. articolo e legge)
                <input
                  type="text"
                  aria-label="Fonte normativa"
                  className={control}
                  placeholder="Es. Art. ..., L. ..."
                  value={customSource}
                  onChange={(event) => setCustomSource(event.target.value)}
                />
              </label>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-sm font-medium">
              Importo 2027 (€)
              <MonetaryInput
                aria-label="Importo 2027 (€)"
                className={control}
                monetaryPath="annualData.costituzione2027.resources.0.amount"
                acceptLocaleDecimal
                placeholder="0,00"
                value={amount ?? ''}
                onChange={(event) =>
                  setAmount(event.target.value === '' ? undefined : Number(event.target.value))
                }
              />
            </label>

            {fixedTreatment ? (
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5 text-sm">
                <span className="block text-xs font-medium text-slate-600">
                  Trattamento automatico nel limite art. 23, c. 2
                </span>
                <span className="mt-1 inline-block font-semibold text-slate-900">
                  {fixedTreatment === 'EXCLUDED'
                    ? 'Esclusa automaticamente dal limite'
                    : 'Inclusa automaticamente nel limite'}
                </span>
              </div>
            ) : (
              <label className="block text-sm font-medium">
                Trattamento ai fini del limite (art. 23, c. 2)
                <select
                  aria-label="Trattamento ai fini del limite"
                  className={control}
                  value={treatment}
                  onChange={(event) =>
                    setTreatment((event.target.value || '') as 'SUBJECT' | 'EXCLUDED' | '')
                  }
                >
                  <option value="">Da verificare</option>
                  <option value="EXCLUDED">Esclusa dal limite</option>
                  <option value="SUBJECT">Rilevante (inclusa nel limite)</option>
                </select>
              </label>
            )}

            <label className="block text-sm font-medium">
              Stato dello stanziamento
              <select
                aria-label="Stato dello stanziamento"
                className={control}
                value={amountStatus}
                onChange={(event) =>
                  setAmountStatus(event.target.value as 'allocated' | 'estimated')
                }
              >
                <option value="allocated">Effettivamente stanziato</option>
                <option value="estimated">Stimato / in bozza</option>
              </select>
            </label>
          </div>

          <p className="text-xs text-slate-600">
            La voce sarà riportata automaticamente con la stessa denominazione, fonte normativa e
            importo in Distribuzione del Fondo (art. 38, lett. g).
          </p>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button type="button" className={secondary} onClick={onClose}>
              Annulla
            </button>
            <button type="submit" className={primary} disabled={!canSubmit}>
              {isEditing ? 'Salva modifica' : 'Aggiungi voce'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
