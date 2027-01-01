import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Copy, ListFilter, Plus, Search, Trash2, Upload } from 'lucide-react';
import { ALL_AREE_QUALIFICA, ALL_TIPI_MAGGIORAZIONE } from '../constants';
import { AreaQualifica, LivelloPeo, TipoMaggiorazione, type PersonaleServizioDettaglio } from '../domain';
import { personnelOptions2027, type EmployeeVacationPreview2027 } from '../logic/distribution/personnelUses2027';
import { calculateServiceRatio } from '../logic/personaleCalculations';
import { formatCurrency } from '../utils/formatters';
import { Button } from './shared/Button';
import { Input } from './shared/Input';
import { Modal } from './shared/Modal';
import { PersonnelImport2027 } from './PersonnelImport2027';
import type { PersonnelImportEmployee } from '../logic/distribution/personnelImport2027';

type Employee = PersonaleServizioDettaglio;
type EditEmployee = <K extends keyof Employee>(id: string, field: K, value: Employee[K]) => void;

const collator = new Intl.Collator('it', { numeric: true, sensitivity: 'base' });
const fte = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const areaLabels = Object.fromEntries(ALL_AREE_QUALIFICA.map(({ value, label }) => [value, label]));
const economicOptions = new Map(ALL_AREE_QUALIFICA.map(({ value }) => [value, personnelOptions2027(value)]));
const noAreaOptions = personnelOptions2027();
const control = 'h-9 w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8102E] disabled:bg-slate-100 disabled:text-slate-600';
const cell = 'min-w-0 px-3 py-1 xl:align-top xl:px-1.5 xl:py-2.5';

interface PersonnelGridProps {
  employees: readonly Employee[];
  issuesByEmployee: ReadonlyMap<string, string[]>;
  vacationByEmployee: Readonly<Record<string, EmployeeVacationPreview2027>>;
  readOnly: boolean;
  onEdit: EditEmployee;
  onAdd: (source?: Employee) => string | undefined;
  onRemove: (id: string) => void;
  onImport?: (rows: readonly PersonnelImportEmployee[]) => string[];
  onUndoImport?: (ids: string[]) => boolean;
}

function FieldCell({ label, children }: { label: string; children: ReactNode }) {
  return <td role="cell" className={cell}>
    <span aria-hidden="true" className="mb-1 block text-xs font-medium text-slate-700 xl:hidden">{label}</span>
    {children}
  </td>;
}

export function PersonnelGrid2027({ employees, issuesByEmployee, vacationByEmployee, readOnly, onEdit, onAdd, onRemove,
  onImport, onUndoImport }: PersonnelGridProps) {
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('');
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState('');
  const [detailId, setDetailId] = useState<string>();
  const [deleteId, setDeleteId] = useState<string>();
  const [focusId, setFocusId] = useState<string>();
  const [focusedRow, setFocusedRow] = useState<{ id: string; index: number }>();
  const [notice, setNotice] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [initialPaste, setInitialPaste] = useState('');
  const [undoOpen, setUndoOpen] = useState(false);
  const [lastBatch, setLastBatch] = useState<string[]>([]);
  const siglaInputs = useRef(new Map<string, HTMLInputElement>());
  const search = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => employees.map((employee, index) => {
    const sigla = employee.sigla?.trim();
    const fallback = 'Dipendente ' + (index + 1);
    const vacation = vacationByEmployee[employee.id];
    const incompleteVacation = !vacation && (employee.previousYearAllowancesTotal != null || employee.vacationDays2027 != null);
    const issues = [...(issuesByEmployee.get(employee.id) ?? [])];
    if (incompleteVacation) issues.push('Completa importo e giorni per l’indennità ferie.');
    const serviceRatio = calculateServiceRatio(employee, 2027);
    return { employee, index, sigla, fallback, label: sigla || fallback, issues, serviceRatio, vacation };
  }), [employees, issuesByEmployee, vacationByEmployee]);

  const filtered = rows.filter(({ employee, label, issues }) => {
    if (area && employee.areaQualifica !== area) return false;
    if (!label.toLocaleLowerCase('it-IT').includes(query.trim().toLocaleLowerCase('it-IT'))) return false;
    switch (filter) {
      case 'partTime': return (employee.partTimePercentage ?? 100) < 100;
      case 'hire': return !employee.fullYearService && !!employee.assunzioneDate?.startsWith('2027-');
      case 'end': return !employee.fullYearService && !!employee.cessazioneDate?.startsWith('2027-');
      case 'issues': return issues.length > 0;
      default: return true;
    }
  });
  if (sort === 'sigla') filtered.sort((a, b) => collator.compare(a.sigla ?? '', b.sigla ?? '') || a.index - b.index);
  if (sort === 'area') filtered.sort((a, b) =>
    collator.compare(areaLabels[a.employee.areaQualifica ?? ''] ?? '', areaLabels[b.employee.areaQualifica ?? ''] ?? '') || a.index - b.index);
  const visible = filtered.slice();
  // Keep the active control in place while its value changes sorting or filter membership.
  if (focusedRow) {
    const active = rows.find(row => row.employee.id === focusedRow.id);
    if (active) {
      const currentIndex = visible.findIndex(row => row.employee.id === focusedRow.id);
      if (currentIndex >= 0) visible.splice(currentIndex, 1);
      visible.splice(focusedRow.index, 0, active);
    }
  }
  const detail = rows.find(row => row.employee.id === detailId);
  const toDelete = rows.find(row => row.employee.id === deleteId);
  const problems = rows.filter(row => row.issues.length).length;
  const lastBatchIds = new Set(lastBatch);
  const remainingBatch = employees.filter(row => lastBatchIds.has(row.id)).map(row => row.id);

  useEffect(() => {
    if (!focusId) return;
    const input = siglaInputs.current.get(focusId);
    if (input) {
      input.focus();
      setFocusId(undefined);
    }
  }, [focusId, employees]);

  function add(source?: Employee) {
    const id = onAdd(source);
    if (!id) return;
    setQuery('');
    setArea('');
    setFilter('');
    setFocusId(id);
    setNotice(source ? 'Posizione duplicata. La nuova riga ha una sigla vuota.' : 'Posizione aggiunta.');
  }

  return <div className="space-y-3" onPaste={event => {
    if (readOnly || importOpen || !onImport) return;
    const data = event.clipboardData.getData('text/plain');
    if (!data.includes('\t') || !/[\r\n]/.test(data)) return;
    event.preventDefault();
    setInitialPaste(data);
    setImportOpen(true);
  }}>
    <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <label className="min-w-48 flex-1 text-xs font-semibold text-slate-700">
        Cerca per sigla
        <span className="relative mt-1 block">
          <Search aria-hidden="true" size={16} className="pointer-events-none absolute left-2.5 top-2.5 text-slate-500" />
          <input ref={search} type="search" className={control + ' pl-8'} value={query} onChange={event => setQuery(event.target.value)} />
        </span>
      </label>
      <label className="w-full text-xs font-semibold text-slate-700 sm:w-44">Filtra per area
        <select className={control + ' mt-1'} value={area} onChange={event => setArea(event.target.value)}>
          <option value="">Tutte le aree</option>
          {ALL_AREE_QUALIFICA.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label className="w-full text-xs font-semibold text-slate-700 sm:w-44">Filtra per condizione
        <select className={control + ' mt-1'} value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="">Tutte le posizioni</option>
          <option value="partTime">Part-time</option>
          <option value="hire">Assunzioni nel 2027</option>
          <option value="end">Cessazioni nel 2027</option>
          <option value="issues">Da verificare</option>
        </select>
      </label>
      <label className="w-full text-xs font-semibold text-slate-700 sm:w-40">Ordina per
        <select className={control + ' mt-1'} value={sort} onChange={event => setSort(event.target.value)}>
          <option value="">Ordine di inserimento</option>
          <option value="sigla">Sigla</option>
          <option value="area">Area</option>
        </select>
      </label>
      {!readOnly && <Button type="button" onClick={() => add()} leftIcon={<Plus size={16} aria-hidden="true" />}>Aggiungi dipendente</Button>}
      {!readOnly && onImport && <Button type="button" variant="secondary" onClick={() => { setInitialPaste(''); setImportOpen(true); }}
        leftIcon={<Upload size={16} aria-hidden="true" />}>Importa o incolla</Button>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700">
      <p role="status">{visible.length} di {employees.length} posizioni visibili{problems > 0 && ' · ' + problems + ' da verificare nell’elenco completo'}</p>
      <p className="sr-only" role="status">{notice}</p>
      {!readOnly && onUndoImport && remainingBatch.length > 0 && <Button type="button" size="sm" variant="secondary"
        onClick={() => setUndoOpen(true)}>Annulla ultimo caricamento</Button>}
      {(query || area || filter) && <Button type="button" size="sm" variant="secondary" onClick={() => {
        setQuery(''); setArea(''); setFilter(''); search.current?.focus();
      }} leftIcon={<ListFilter size={15} aria-hidden="true" />}>Azzera filtri</Button>}
    </div>
    {visible.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">
      {employees.length ? 'Nessuna posizione corrisponde ai filtri.' : 'Non ci sono posizioni nell’elenco.'}
    </p> : <div className="max-w-full xl:overflow-x-auto" role="region" aria-label="Griglia del personale" tabIndex={0}>
      <table role="table" aria-label="Personale in servizio 2027" className="w-full text-left xl:min-w-[66rem]">
        <thead role="rowgroup" className="sr-only xl:not-sr-only xl:table-header-group">
          <tr role="row" className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
            {['Sigla', 'Area', '% orario', 'Periodo di servizio', 'Ex PEO', 'Differenziali', 'Maggiorazione', 'Stato e azioni'].map(header =>
              <th role="columnheader" scope="col" key={header} className="px-2 py-2.5">{header}</th>)}
          </tr>
        </thead>
        <tbody role="rowgroup" className="block space-y-3 xl:table-row-group xl:space-y-0">
          {visible.map(({ employee, fallback, label, issues, serviceRatio }, index) => {
            const { id } = employee;
            const options = employee.areaQualifica ? economicOptions.get(employee.areaQualifica) ?? noAreaOptions : noAreaOptions;
            const percent = employee.partTimePercentage ?? 100;
            const peo = employee.livelloPeoStoriche;
            const count = employee.numeroDifferenziali ?? 0;
            const addon = employee.tipoMaggiorazione ?? TipoMaggiorazione.NESSUNA;
            const field = (name: string) => name + ' · ' + label;
            return <tr role="row" key={id} data-testid={'personnel-row-' + id}
              onFocusCapture={() => setFocusedRow(current => current?.id === id ? current : { id, index })}
              onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusedRow(undefined); }}
              className={'grid grid-cols-2 rounded-lg border py-2 sm:grid-cols-3 xl:table-row xl:rounded-none xl:border-x-0 xl:border-t-0 ' +
                (issues.length ? 'border-amber-300 bg-amber-50/60' : 'border-slate-200 bg-white')}>
              <FieldCell label="Sigla">
                <input className={control + ' xl:w-24'} aria-label={field('Sigla facoltativa')} disabled={readOnly}
                  ref={node => { if (node) siglaInputs.current.set(id, node); else siglaInputs.current.delete(id); }}
                  placeholder={fallback} value={employee.sigla ?? ''}
                  onChange={event => onEdit(id, 'sigla', event.target.value || undefined)} />
              </FieldCell>
              <FieldCell label="Area">
                <select className={control + ' xl:w-40'} aria-label={field('Area')} disabled={readOnly}
                  aria-invalid={!employee.areaQualifica} value={employee.areaQualifica ?? ''}
                  title="Il cambio area azzera ex PEO, differenziali e maggiorazione"
                  onChange={event => onEdit(id, 'areaQualifica', (event.target.value || undefined) as AreaQualifica | undefined)}>
                  <option value="">Da scegliere</option>
                  {ALL_AREE_QUALIFICA.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </FieldCell>
              <FieldCell label="% orario">
                <input className={control + ' xl:w-20'} aria-label={field('Percentuale di orario')} disabled={readOnly}
                  type="number" min="0.01" max="100" step="any" placeholder="100" value={employee.partTimePercentage ?? ''}
                  title="Se il campo è vuoto, l’orario è al 100%"
                  aria-invalid={!Number.isFinite(percent) || percent <= 0 || percent > 100}
                  onChange={event => onEdit(id, 'partTimePercentage', event.target.value === '' ? undefined : event.target.valueAsNumber)} />
              </FieldCell>
              <FieldCell label="Periodo di servizio">
                <select className={control + ' xl:w-40'} aria-label={field('Periodo di servizio')} disabled={readOnly}
                  value={employee.fullYearService ? 'full' : 'partial'}
                  onChange={event => onEdit(id, 'fullYearService', event.target.value === 'full')}>
                  <option value="full">Anno intero</option><option value="partial">Periodo parziale</option>
                </select>
                {!employee.fullYearService && <div className="mt-1 grid gap-1">
                  <label className="text-xs text-slate-600">Assunzione
                    <input className={control + ' block xl:w-40'} type="date" aria-label={field('Data assunzione')}
                      disabled={readOnly} value={employee.assunzioneDate ?? ''}
                      onChange={event => onEdit(id, 'assunzioneDate', event.target.value || undefined)} />
                  </label>
                  <label className="text-xs text-slate-600">Cessazione
                    <input className={control + ' block xl:w-40'} type="date" aria-label={field('Data cessazione')}
                      disabled={readOnly} value={employee.cessazioneDate ?? ''}
                      onChange={event => onEdit(id, 'cessazioneDate', event.target.value || undefined)} />
                  </label>
                </div>}
              </FieldCell>
              <FieldCell label="Ex PEO">
                <select className={control + ' xl:w-24'} aria-label={field('Ex PEO')} disabled={readOnly || !employee.areaQualifica}
                  value={peo ?? ''} onChange={event => onEdit(id, 'livelloPeoStoriche', (event.target.value || undefined) as LivelloPeo | undefined)}>
                  <option value="">Nessuna</option>
                  {peo && !options.peo.includes(peo) && <option value={peo}>{peo} · da verificare</option>}
                  {options.peo.map(option => <option key={option}>{option}</option>)}
                </select>
              </FieldCell>
              <FieldCell label="Differenziali">
                <select className={control + ' xl:w-16'} aria-label={field('Differenziali già attribuiti')} disabled={readOnly || !employee.areaQualifica}
                  value={count} onChange={event => onEdit(id, 'numeroDifferenziali', Number(event.target.value))}>
                  {(count < 0 || count > options.differentialLimit || !Number.isInteger(count)) &&
                    <option value={count}>{count} · da verificare</option>}
                  {Array.from({ length: options.differentialLimit + 1 }, (_, value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </FieldCell>
              <FieldCell label="Maggiorazione">
                <select className={control + ' xl:w-36'} aria-label={field('Maggiorazione')} disabled={readOnly || !employee.areaQualifica}
                  value={addon} onChange={event => onEdit(id, 'tipoMaggiorazione', event.target.value as TipoMaggiorazione)}>
                  {!options.allowances.includes(addon) && <option value={addon}>Da verificare</option>}
                  {ALL_TIPI_MAGGIORAZIONE.filter(option => options.allowances.includes(option.value)).map(option =>
                    <option key={option.value} value={option.value}>{option.value === TipoMaggiorazione.NESSUNA ? 'Nessuna' : option.label}</option>)}
                </select>
              </FieldCell>
              <td role="cell" className={cell + ' col-span-2 sm:col-span-1'}>
                <div className="min-w-28 space-y-1">
                  <p className={'text-xs ' + (issues.length ? 'font-semibold text-amber-900' : 'text-slate-700')}>
                    {issues.length ? 'Da verificare' : serviceRatio === 0 ? 'Fuori esercizio' : fte.format(percent * serviceRatio / 100) + ' FTE'}
                  </p>
                  {issues.length > 0 && <p className="text-xs text-amber-900">{issues.join(' ')}</p>}
                  <div className="flex flex-wrap items-center gap-1">
                    <button className="rounded px-1.5 py-1 text-xs font-semibold text-[#9E0B22] underline focus-visible:outline" type="button"
                      aria-label={field('Dettaglio')} onClick={() => setDetailId(id)}>Dettaglio</button>
                    {!readOnly && <>
                      <button className="rounded p-1.5 text-slate-700 hover:bg-slate-100 focus-visible:outline" type="button"
                        aria-label={field('Duplica')} title="Duplica" onClick={() => add(employee)}><Copy size={15} aria-hidden="true" /></button>
                      <button className="rounded p-1.5 text-[#9E0B22] hover:bg-red-50 focus-visible:outline" type="button"
                        aria-label={field('Elimina')} title="Elimina" onClick={() => setDeleteId(id)}><Trash2 size={15} aria-hidden="true" /></button>
                    </>}
                  </div>
                </div>
              </td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>}
    {detail && <Modal isOpen title={'Dettaglio · ' + detail.label} onClose={() => setDetailId(undefined)}>
      <PersonnelDetails employee={detail.employee} vacation={detail.vacation} readOnly={readOnly} onEdit={onEdit} />
    </Modal>}
    {importOpen && !readOnly && onImport && <PersonnelImport2027 employees={employees} initialPaste={initialPaste} onClose={() => setImportOpen(false)}
      onApply={rows => {
        const ids = onImport(rows);
        if (!ids.length) return false;
        setLastBatch(ids);
        setImportOpen(false);
        setQuery('');
        setArea('');
        setFilter('');
        setNotice(ids.length + ' posizioni aggiunte.');
        return true;
      }} />}
    {undoOpen && !readOnly && onUndoImport && <Modal isOpen title="Annulla ultimo caricamento" onClose={() => setUndoOpen(false)}
      footer={<>
        <Button type="button" variant="danger" onClick={() => {
          if (!onUndoImport(remainingBatch)) return;
          setLastBatch([]);
          setUndoOpen(false);
          setNotice('Ultimo caricamento annullato.');
        }}>Rimuovi le posizioni importate</Button>
        <Button type="button" variant="secondary" data-autofocus onClick={() => setUndoOpen(false)}>Mantieni le posizioni</Button>
      </>}>
      <p className="text-sm text-slate-700">Saranno rimosse solo le {remainingBatch.length} posizioni dell’ultimo caricamento ancora presenti, comprese le modifiche a quelle righe.</p>
    </Modal>}
    {toDelete && !readOnly && <Modal isOpen title={'Elimina · ' + toDelete.label} onClose={() => setDeleteId(undefined)}
      footer={<>
        <Button type="button" variant="danger" onClick={() => {
          onRemove(toDelete.employee.id);
          setDeleteId(undefined);
          setNotice('Posizione eliminata.');
          queueMicrotask(() => search.current?.focus());
        }}>Elimina posizione</Button>
        <Button type="button" data-autofocus variant="secondary" onClick={() => setDeleteId(undefined)}>Annulla</Button>
      </>}>
      <p className="text-sm text-slate-700">La posizione sarà rimossa dall’elenco e dai calcoli del Fondo.</p>
    </Modal>}
  </div>;
}

function PersonnelDetails({ employee, vacation, readOnly, onEdit }: {
  employee: Employee; vacation?: EmployeeVacationPreview2027; readOnly: boolean; onEdit: EditEmployee;
}) {
  return <div className="space-y-4">
    <fieldset disabled={readOnly} className="grid gap-2 text-sm text-slate-800">
      <legend className="mb-2 font-semibold">Oneri esterni al Fondo</legend>
      <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 accent-[#C8102E]" checked={!!employee.compartmentOutsideFund}
        onChange={event => onEdit(employee.id, 'compartmentOutsideFund', event.target.checked)} />Indennità di comparto non a carico del Fondo</label>
      <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 accent-[#C8102E]" checked={!!employee.progressionOutsideFund}
        onChange={event => onEdit(employee.id, 'progressionOutsideFund', event.target.checked)} />Progressioni e differenziali non a carico del Fondo</label>
    </fieldset>
    <fieldset disabled={readOnly} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <legend className="px-1 text-sm font-semibold">Indennità durante le ferie 2027 (O16)</legend>
      <p className="mb-3 text-xs text-slate-600">Inserisci la somma 2026 di turno, servizio esterno e condizioni di lavoro. La soglia è 3,00 € al giorno, pari a 936,00 € su 312 giorni.</p>
      <Input label="Somma 2026 delle indennità ammesse (€)" type="number" monetaryPath="previousYearAllowancesTotal"
        min="0" step="0.01" disabled={readOnly} value={employee.previousYearAllowancesTotal ?? ''}
        onChange={event => onEdit(employee.id, 'previousYearAllowancesTotal', event.target.value === '' ? undefined : Number(event.target.value))} />
      <Input label="Giornate di ferie 2027" type="number" min="0" step="1" disabled={readOnly} value={employee.vacationDays2027 ?? ''}
        onChange={event => {
          const value = event.target.valueAsNumber;
          if (event.target.value === '') onEdit(employee.id, 'vacationDays2027', undefined);
          else if (Number.isSafeInteger(value) && value >= 0) onEdit(employee.id, 'vacationDays2027', value);
        }} />
      {vacation && <p className="text-xs text-slate-800" data-testid={'employee-vacation-preview-' + employee.id}>
        Valore giornaliero: <strong>{formatCurrency(vacation.dailyAmount)}</strong> · {vacation.eligible ? 'Soglia raggiunta' : 'Soglia non raggiunta'} ·
        Spettanza 2027: <strong>{formatCurrency(vacation.amount)}</strong>
      </p>}
    </fieldset>
  </div>;
}
