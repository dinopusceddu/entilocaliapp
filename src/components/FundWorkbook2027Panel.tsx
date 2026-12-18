import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Download, FileEdit, FileSpreadsheet, Sparkles, Upload } from 'lucide-react';
import { useAppContext } from '../contexts/AppContext';
import type { FundData } from '../domain';
import type { FundWorkbookImport } from '../services/fundWorkbook2027';
import { isFondo2027Suspended } from '../application/fondo2027Availability';
import { FundPdfToExcel2027Modal, type AiExtractionInputMode } from './FundPdfToExcel2027Modal';
import { Button } from './shared/Button';
import { Modal } from './shared/Modal';
import { ScrollableTable } from './shared/ScrollableTable';

type Preview = FundWorkbookImport & { base: FundData; context: string; name: string };
const maxFileSize = 12 * 1024 * 1024;
const pageSize = 25;

export function FundWorkbook2027Panel() {
  const { state, saveState, performLocalCalculation } = useAppContext();
  const { currentYear, currentEntity, fundData, normativeData, hydratedSnapshotKey } = state;
  const fileInput = useRef<HTMLInputElement>(null);
  const processing = useRef(false);
  const [busy, setBusy] = useState(false);
  const [aiModalMode, setAiModalMode] = useState<AiExtractionInputMode | null>(null);
  const [preview, setPreview] = useState<Preview>();
  const [page, setPage] = useState(0);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [recalculate, setRecalculate] = useState<string>();
  const closed = fundData.metadata?.snapshotStatus === 'CLOSED';
  const ready = !!currentEntity && !state.isYearSwitching && hydratedSnapshotKey === `${currentEntity.id}:2027`;
  const selection = JSON.stringify([state.currentUser?.id, currentEntity?.id, currentYear, hydratedSnapshotKey]);
  const context = JSON.stringify([selection, state.snapshotBaseline?.version]);
  const active = useRef({ context, selection, fundData, closed, ready });
  active.current = { context, selection, fundData, closed, ready };
  useEffect(() => {
    if (recalculate !== selection) return;
    setRecalculate(undefined);
    void performLocalCalculation();
  }, [selection, performLocalCalculation, recalculate]);
  if (currentYear !== 2027 || !ready || isFondo2027Suspended(currentYear)) return null;

  const showError = (error: unknown) =>
    setMessage({ error: true, text: error instanceof Error ? error.message : 'Operazione Excel non riuscita.' });

  async function exportFile(withData: boolean) {
    if (processing.current || !normativeData || !currentEntity) return;
    processing.current = true;
    setBusy(true);
    setMessage(undefined);
    try {
      const { downloadFundWorkbook2027 } = await import('../services/fundWorkbook2027');
      await downloadFundWorkbook2027(withData ? fundData : undefined, normativeData, currentEntity.name);
    } catch (error) {
      showError(error);
    } finally {
      processing.current = false;
      setBusy(false);
    }
  }

  async function openFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !normativeData || !currentEntity || closed || processing.current) return;
    processing.current = true;
    setBusy(true);
    setMessage(undefined);
    setPreview(undefined);
    try {
      if (!file.name.toLowerCase().endsWith('.xlsx') || file.size > maxFileSize) {
        throw new Error('Selezionare un file .xlsx di dimensione massima 12 MB.');
      }
      const { readFundWorkbook2027 } = await import('../services/fundWorkbook2027');
      const result = await readFundWorkbook2027(await file.arrayBuffer(), fundData, normativeData, currentEntity.name);
      if (active.current.context !== context || active.current.fundData !== fundData || active.current.closed) {
        throw new Error('La pratica è cambiata durante la lettura. Caricare di nuovo il file per confrontarlo con i dati correnti.');
      }
      if (result.changes.length) {
        setPage(0);
        setPreview({ ...result, context, base: fundData, name: file.name });
      } else setMessage({ text: 'Il file coincide con i dati della pratica. Nessuna modifica da applicare.' });
    } catch (error) {
      showError(error);
    } finally {
      processing.current = false;
      setBusy(false);
    }
  }

  async function confirmImport() {
    if (!preview || !currentEntity || processing.current) return;
    if (active.current.context !== preview.context || active.current.fundData !== preview.base || active.current.closed || !active.current.ready) {
      setPreview(undefined);
      setMessage({ error: true, text: 'La pratica è cambiata. Riaprire il file per aggiornare il confronto.' });
      return;
    }
    processing.current = true;
    setBusy(true);
    try {
      const result = await saveState(preview.data, undefined, 2027, currentEntity);
      setPreview(undefined);
      if (!result.success) {
        setMessage({ error: true, text: result.error ?? 'Salvataggio dell’importazione non confermato.' });
        return;
      }
      const sourceLabel = preview.name.startsWith('Da descrizione')
        ? 'da descrizione'
        : preview.name.startsWith('Da PDF:') || /^Da \d+ determine PDF$/i.test(preview.name)
          ? 'da PDF'
          : 'da Excel';
      setMessage({ text: `${preview.changes.length} modifiche ${sourceLabel} salvate nella pratica.` });
      if (active.current.ready && active.current.selection === selection) {
        setRecalculate(selection);
      }
    } catch (error) {
      setPreview(undefined);
      showError(error);
    } finally {
      processing.current = false;
      setBusy(false);
    }
  }

  return <section className="space-y-3 rounded-[8px] border border-slate-200 bg-white p-4 text-[13.5px] text-slate-900" aria-label="Dati Excel del Fondo 2027">
    <h3 className="flex items-center gap-2 font-semibold text-slate-900"><FileSpreadsheet className="size-4 text-slate-600" strokeWidth={1.75} />Dati Excel e compilazione guidata (AI) 2027</h3>
    <p className="text-sm text-slate-600">Compila importi e classificazioni da modello Excel, estrai i dati automaticamente da determine e relazioni PDF (Circolare RGS n. 25/2012) oppure usa <strong>«Compila da descrizione (AI)»</strong> per scrivere o incollare le voci a parole tue: l’AI riconosce i campi corrispondenti anche da diciture sintetiche o parziali e mostra sempre le differenze prima di salvare.</p>
    <div className="flex flex-wrap gap-2">
      {!closed && <Button variant="secondary" disabled={busy || !normativeData} leftIcon={<Download className="size-4" />} onClick={() => void exportFile(false)}>Scarica modello Excel</Button>}
      <Button variant="secondary" disabled={busy || !normativeData} leftIcon={<Download className="size-4" />} onClick={() => void exportFile(true)}>Scarica dati Excel</Button>
      {!closed && <Button variant="secondary" disabled={busy || !normativeData} leftIcon={<Sparkles className="size-4 text-emerald-700" />} onClick={() => setAiModalMode('pdf')}>Compila da PDF (AI)</Button>}
      {!closed && <Button variant="secondary" disabled={busy || !normativeData} leftIcon={<FileEdit className="size-4 text-emerald-700" />} onClick={() => setAiModalMode('description')}>Compila da descrizione (AI)</Button>}
      {!closed && <Button disabled={busy || !normativeData} leftIcon={<Upload className="size-4" />} onClick={() => fileInput.current?.click()}>Carica dati Excel</Button>}
      <input ref={fileInput} type="file" accept=".xlsx" hidden onChange={openFile} />
    </div>
    {normativeData && currentEntity && <FundPdfToExcel2027Modal
      isOpen={aiModalMode !== null}
      initialMode={aiModalMode ?? 'pdf'}
      onClose={() => setAiModalMode(null)}
      fundData={fundData}
      normativeData={normativeData}
      entityName={currentEntity.name}
      onApplyDirectImport={(result, sourceName) => {
        const wasDescription = sourceName.startsWith('Da descrizione');
        setAiModalMode(null);
        setMessage(undefined);
        if (result.changes.length) {
          setPage(0);
          setPreview({ ...result, context, base: fundData, name: sourceName });
        } else {
          setMessage({
            text: wasDescription
              ? 'Le voci riconosciute dalla descrizione coincidono già con la pratica corrente.'
              : 'I dati estratti dai PDF coincidono già con la pratica corrente.',
          });
        }
      }}
    />}
    {message && <div role={message.error ? 'alert' : 'status'} className={`rounded-[6px] border px-3 py-2 text-[13px] ${message.error ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
      {message.text.split('\n').slice(0, 25).map((line, index) => <p key={index}>{line}</p>)}
      {message.text.split('\n').length > 25 && <p>Sono presenti ulteriori righe da verificare.</p>}
    </div>}
    <Modal isOpen={!!preview} title={preview?.name.startsWith('Da descrizione') ? 'Verifica inserimento da descrizione (AI)' : 'Verifica importazione Excel'} size="xl" onClose={() => { if (!processing.current) setPreview(undefined); }}
      footer={<div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={busy} onClick={() => setPreview(undefined)}>Annulla</Button>
        <Button isLoading={busy} onClick={() => void confirmImport()}>Importa e salva nella pratica</Button>
      </div>}>
      {preview && <div className="space-y-3">
        <p className="text-sm text-slate-700">{currentEntity?.name} · Fondo 2027</p>
        <p className="text-sm text-slate-700">{preview.name} · {preview.changes.length} modifiche</p>
        <ScrollableTable label="Confronto tra la pratica e i dati proposti">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="bg-slate-100"><tr><th className="p-2">Voce</th><th className="p-2">Dato corrente</th><th className="p-2">{preview.name.startsWith('Da descrizione') ? 'Dato proposto' : 'Dato dal file'}</th></tr></thead>
            <tbody>{preview.changes.slice(page * pageSize, (page + 1) * pageSize).map((item, index) => <tr key={index} className="border-b border-slate-200 fp-tabular">
              <th scope="row" className="p-2 font-medium"><small className="block text-slate-600">{item.sheet}</small>{item.label}</th>
              <td className="p-2 break-words">{item.before || 'Vuoto'}</td><td className="p-2 break-words">{item.after || 'Vuoto'}</td>
            </tr>)}</tbody>
          </table>
        </ScrollableTable>
        {preview.changes.length > pageSize && <nav aria-label="Pagine del confronto" className="flex items-center justify-between gap-2">
          <Button size="sm" variant="secondary" disabled={!page} onClick={() => setPage(page - 1)}>Precedente</Button>
          <span className="text-sm">{page + 1} di {Math.ceil(preview.changes.length / pageSize)}</span>
          <Button size="sm" variant="secondary" disabled={(page + 1) * pageSize >= preview.changes.length} onClick={() => setPage(page + 1)}>Successiva</Button>
        </nav>}
      </div>}
    </Modal>
  </section>;
}
