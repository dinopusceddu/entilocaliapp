import { useState } from 'react';
import { ALL_AREE_QUALIFICA } from '../constants';
import type { PersonaleServizioDettaglio } from '../domain';
import {
  inspectPersonnelBatch, parsePersonnelTsv, readPersonnelImport,
  type PersonnelImportEmployee, type PersonnelImportPreview,
} from '../logic/distribution/personnelImport2027';
import { Button } from './shared/Button';
import { Modal } from './shared/Modal';

type Props = {
  employees: readonly PersonaleServizioDettaglio[];
  initialPaste?: string;
  onClose: () => void;
  onApply: (rows: readonly PersonnelImportEmployee[]) => boolean;
};

const fieldClass = 'block w-full rounded-md border border-slate-300 bg-white p-2 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8102E]';
const maxFileSize = 15 * 1024 * 1024;
const displayPercent = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 8 });

export function PersonnelImport2027({ employees, initialPaste = '', onClose, onApply }: Props) {
  const [paste, setPaste] = useState(initialPaste);
  const [source, setSource] = useState('');
  const [preview, setPreview] = useState<PersonnelImportPreview>();
  const [excluded, setExcluded] = useState<Set<number>>(() => new Set());
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selected = preview?.rows.filter(row => !excluded.has(row.number)) ?? [];
  const invalid = selected.filter(row => row.errors.length > 0);
  const batch = inspectPersonnelBatch(selected, employees);
  const duplicates = batch.repeatedBatch || batch.duplicates.size > 0;
  const canApply = !busy && selected.length > 0 && !invalid.length && (!duplicates || acknowledged);

  function resetPreview() {
    setPreview(undefined);
    setSource('');
    setExcluded(new Set());
    setAcknowledged(false);
    setError('');
  }

  function changeSelection(next: Set<number>) {
    setExcluded(next);
    setAcknowledged(false);
  }

  function previewPaste() {
    resetPreview();
    try {
      setPreview(readPersonnelImport(parsePersonnelTsv(paste)));
      setSource('Testo incollato');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Testo non leggibile.');
    }
  }

  async function previewFile(file: File) {
    resetPreview();
    setBusy(true);
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error('Scegli un file Excel .xlsx.');
      if (file.size > maxFileSize) throw new Error('Il file supera 15 MB. Estrai il foglio del personale in un nuovo XLSX.');
      const { readPersonnelWorkbook2027 } = await import('../services/personnelWorkbook2027');
      const result = await readPersonnelWorkbook2027(await file.arrayBuffer());
      setPreview(result);
      setSource(file.name + ' · foglio ' + result.sheetName);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'File non leggibile.');
    } finally {
      setBusy(false);
    }
  }

  async function downloadTemplate() {
    setBusy(true);
    setError('');
    try {
      const { downloadPersonnelTemplate2027 } = await import('../services/personnelWorkbook2027');
      await downloadPersonnelTemplate2027();
    } catch {
      setError('Impossibile scaricare il modello. Riprova.');
    } finally {
      setBusy(false);
    }
  }

  return <Modal isOpen size="xl" title="Carica personale 2027" onClose={onClose} footer={<>
    <Button type="button" disabled={!canApply} onClick={() => {
      if (canApply && !onApply(selected.map(row => row.employee))) setError('La pratica non è più modificabile.');
    }}>Aggiungi {selected.length} {selected.length === 1 ? 'posizione' : 'posizioni'}</Button>
    <Button type="button" variant="secondary" onClick={onClose}>Annulla</Button>
  </>}>
    <div className="space-y-4">
      <p className="text-sm text-slate-700">Scegli un file Excel oppure incolla un intervallo con intestazioni. Le posizioni selezionate saranno aggiunte all’elenco. Usa sigle di testo, come 005, per conservare gli zeri iniziali.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-52 flex-1 text-xs font-semibold text-slate-700">File Excel del personale
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className={fieldClass + ' mt-1'} disabled={busy} onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void previewFile(file);
            }} />
        </label>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => void downloadTemplate()}>Scarica modello Excel</Button>
      </div>
      <label className="block text-xs font-semibold text-slate-700">Incolla righe da Excel
        <textarea className={fieldClass + ' mt-1 min-h-20 font-mono'} rows={3} value={paste} disabled={busy}
          placeholder={'Sigla\tArea\tOrario %'} onChange={event => { setPaste(event.target.value); resetPreview(); }} />
      </label>
      <Button type="button" size="sm" variant="secondary" disabled={busy || !paste.trim()} onClick={previewPaste}>Anteprima testo incollato</Button>
      {busy && <p role="status" className="text-sm text-slate-700">Elaborazione del file…</p>}
      {error && <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-900">{error}</p>}
      {preview && <section aria-label="Anteprima importazione personale" className="space-y-2 border-t border-slate-200 pt-3">
        <p className="text-sm font-semibold text-slate-900">{source}</p>
        <p className="text-xs text-slate-700">Colonne riconosciute · {preview.headers.join(', ')}</p>
        {preview.ignored.length > 0 && <p className="text-xs text-slate-700">Colonne ignorate · {preview.ignored.join(', ')}</p>}
        {preview.inferredAreas > 0 && <p className="text-xs text-slate-700">Area ricavata dal codice ex PEO su {preview.inferredAreas} righe.</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-sm text-slate-700">{selected.length} di {preview.rows.length} righe selezionate · {invalid.length} con errori</p>
          {!!invalid.length && <Button type="button" size="sm" variant="secondary" onClick={() =>
            changeSelection(new Set([...excluded, ...invalid.map(row => row.number)]))}>Escludi le righe con errori</Button>}
        </div>
        <div className="max-h-64 overflow-auto rounded-md border border-slate-200" tabIndex={0} role="region" aria-label="Righe da importare">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-100 text-slate-800">
              <tr>{['Includi', 'Riga', 'Sigla', 'Area', '%', 'Periodo', 'Ex PEO / diff.', 'Verifica'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {preview.rows.map(row => {
                const employee = row.employee;
                const duplicate = batch.duplicates.get(row.number);
                return <tr key={row.number} className={row.errors.length ? 'bg-red-50' : duplicate ? 'bg-amber-50' : 'bg-white'}>
                  <td className="p-2"><input type="checkbox" aria-label={'Includi riga ' + row.number} checked={!excluded.has(row.number)}
                    onChange={event => {
                      const next = new Set(excluded);
                      if (event.target.checked) next.delete(row.number); else next.add(row.number);
                      changeSelection(next);
                    }} /></td>
                  <td className="p-2">{row.number}</td><td className="p-2">{employee.sigla ?? '—'}</td>
                  <td className="p-2">{ALL_AREE_QUALIFICA.find(area => area.value === employee.areaQualifica)?.label ?? '—'}</td>
                  <td className="p-2">{displayPercent.format(employee.partTimePercentage ?? 100)}</td>
                  <td className="p-2">{employee.fullYearService ? 'Anno intero' : [employee.assunzioneDate ?? '—', employee.cessazioneDate ?? '—'].join(' / ')}</td>
                  <td className="p-2">{employee.livelloPeoStoriche ?? '—'} / {employee.numeroDifferenziali ?? 0}</td>
                  <td className="min-w-44 p-2">
                    {row.errors.map(message => <p key={message} className="text-red-900">{message}</p>)}
                    {row.warnings.map(message => <p key={message} className="text-amber-900">{message}</p>)}
                    {duplicate && <p className="text-amber-900">{duplicate}</p>}
                    {!row.errors.length && !row.warnings.length && !duplicate && 'Pronta'}
                  </td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        {duplicates && <label className="flex items-start gap-2 rounded-md bg-amber-50 p-2 text-sm text-amber-900">
          <input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} className="mt-1" />
          {batch.repeatedBatch ? 'Un lotto con gli stessi dati è già presente. Confermo di aggiungere comunque nuove posizioni.'
            : 'Confermo di aggiungere nuove posizioni con sigle ripetute.'}
        </label>}
      </section>}
    </div>
  </Modal>;
}
