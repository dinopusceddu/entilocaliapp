import React, { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileEdit,
  FileText,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { FundData, NormativeData } from '../domain';
import type { PdfExtractionModel } from '../schemas/fondo2027PdfExtractionSchemas';
import {
  extractFondo2027FromDescription,
  extractFondo2027FromPdfs,
} from '../services/fondo2027PdfAiClient';
import { buildFieldIndex } from '../services/fondo2027PdfCatalog';
import {
  buildAndValidateFilledWorkbook2027,
  downloadFilledWorkbook2027,
  type EditableScalarProposal,
  type EditableTableRowProposal,
} from '../services/fondo2027WorkbookFiller';
import type { FundWorkbookImport } from '../services/fundWorkbook2027';
import {
  extractPdfDocuments,
  type ExtractedPdfBatch,
} from '../services/pdfTextTableExtractor';
import { Button } from './shared/Button';
import { ModalSurface } from './shared/Modal';
import { ScrollableTable } from './shared/ScrollableTable';

export type AiExtractionInputMode = 'pdf' | 'description';

interface FundPdfToExcel2027ModalProps {
  isOpen: boolean;
  onClose: () => void;
  fundData: FundData;
  normativeData: NormativeData;
  entityName: string;
  onApplyDirectImport: (result: FundWorkbookImport, sourceName: string) => void;
  initialMode?: AiExtractionInputMode;
  extractFn?: typeof extractFondo2027FromPdfs;
  extractDescriptionFn?: typeof extractFondo2027FromDescription;
  parsePdfFn?: typeof extractPdfDocuments;
}

const MAX_DESCRIPTION_CHARS = 25_000;

const DESCRIPTION_EXAMPLES: Array<{ label: string; text: string }> = [
  {
    label: 'Base 2026 e limite 2016',
    text: `Comune senza dirigenza.
Parte stabile certificata 2026 al netto dello scorporo comparto: 145.000 euro.
Scorporo indennità di comparto art. 60 CCNL 2026 già recepito: 8.200 euro.
Limite complessivo anno 2016 (art. 23 c. 2 D.Lgs. 75/2017): 192.500 euro.
Monte salari 2021: 680.000 euro.`,
  },
  {
    label: 'Variabili, incentivi e decurtazioni',
    text: `Risorse variabili 2027:
- Incentivi funzioni tecniche art. 45 D.Lgs. 36/2023: 12.000 euro (esclusi dal limite)
- Recupero evasione IMU/TARI art. 1 c. 1091 L. 145/2018: 6.500 euro (esclusi dal limite)
- Economie del Fondo anno precedente non spese: 4.200 euro
- Riduzione / decurtazione per rispetto tetto 2016: 1.800 euro`,
  },
  {
    label: 'EQ, Straordinario e Segretario',
    text: `Fondo Elevate Qualificazioni / ex Posizioni Organizzative: 28.000 euro totali.
Fondo lavoro straordinario: 7.400 euro.
Segretario comunale in convenzione con quota a nostro carico del 40%, retribuzione di posizione ante riparto 47.015,77 euro.`,
  },
];

const CONFIDENCE_BADGE: Record<string, string> = {
  alta: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  media: 'bg-amber-100 text-amber-800 border-amber-200',
  bassa: 'bg-red-100 text-red-800 border-red-200',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const FundPdfToExcel2027Modal: React.FC<FundPdfToExcel2027ModalProps> = ({
  isOpen,
  onClose,
  fundData,
  normativeData,
  entityName,
  onApplyDirectImport,
  initialMode = 'pdf',
  extractFn = extractFondo2027FromPdfs,
  extractDescriptionFn = extractFondo2027FromDescription,
  parsePdfFn = extractPdfDocuments,
}) => {
  const titleId = useId();
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<AiExtractionInputMode>(initialMode);
  const [step, setStep] = useState<'upload' | 'review'>('upload');
  const [descriptionText, setDescriptionText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [batch, setBatch] = useState<ExtractedPdfBatch | null>(null);
  const [visualConfirmed, setVisualConfirmed] = useState(false);
  const [forceVisual, setForceVisual] = useState(false);
  const [model, setModel] = useState<PdfExtractionModel>('flash');
  const [includeAdvancedSheets, setIncludeAdvancedSheets] = useState(false);
  const [includeBaseDataInFile, setIncludeBaseDataInFile] = useState(false);
  const [userNotes, setUserNotes] = useState('');

  const [busy, setBusy] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [proposalErrors, setProposalErrors] = useState<Record<string, string>>({});

  const [summary, setSummary] = useState('');
  const [ambiguities, setAmbiguities] = useState<string[]>([]);
  const [modelUsedLabel, setModelUsedLabel] = useState('');
  const [visualUsed, setVisualUsed] = useState(false);

  const [scalars, setScalars] = useState<EditableScalarProposal[]>([]);
  const [tableRows, setTableRows] = useState<EditableTableRowProposal[]>([]);
  const [confidenceFilter, setConfidenceFilter] = useState<'all' | 'attention'>('all');
  const [sheetFilter, setSheetFilter] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setStep('upload');
      setStatusError(null);
      setValidationErrors([]);
      setProposalErrors({});
    }
  }, [isOpen, initialMode]);

  const fieldIndex = useMemo(() => buildFieldIndex(normativeData), [normativeData]);

  const availableSheets = useMemo(() => {
    const set = new Set<string>();
    scalars.forEach((s) => set.add(s.sheet));
    tableRows.forEach((t) => set.add(t.sheet));
    return [...set];
  }, [scalars, tableRows]);

  const filteredScalars = useMemo(
    () =>
      scalars.filter((item) => {
        if (confidenceFilter === 'attention' && item.confidence === 'alta') return false;
        if (sheetFilter && item.sheet !== sheetFilter) return false;
        return true;
      }),
    [scalars, confidenceFilter, sheetFilter]
  );

  const filteredTableRows = useMemo(
    () =>
      tableRows.filter((row) => {
        if (confidenceFilter === 'attention' && row.confidence === 'alta') return false;
        if (sheetFilter && row.sheet !== sheetFilter) return false;
        return true;
      }),
    [tableRows, confidenceFilter, sheetFilter]
  );

  const selectedCount =
    scalars.filter((s) => s.included).length +
    tableRows.filter((r) => r.included).length;

  if (!isOpen) return null;

  const resetAll = () => {
    setStep('upload');
    setDescriptionText('');
    setFiles([]);
    setBatch(null);
    setVisualConfirmed(false);
    setForceVisual(false);
    setStatusError(null);
    setValidationErrors([]);
    setProposalErrors({});
    setSummary('');
    setAmbiguities([]);
    setScalars([]);
    setTableRows([]);
    setConfidenceFilter('all');
    setSheetFilter('');
  };

  const handleSwitchMode = (nextMode: AiExtractionInputMode) => {
    if (busy || nextMode === mode) return;
    setMode(nextMode);
    setStatusError(null);
    setValidationErrors([]);
    setProposalErrors({});
  };

  const handleFilesSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (picked.length === 0) return;

    const merged = [...files, ...picked].slice(0, 5);
    setBusy(true);
    setStatusError(null);
    setVisualConfirmed(forceVisual);
    try {
      const parsed = await parsePdfFn(merged, forceVisual ? { forceVisual: true } : undefined);
      setFiles(merged);
      setBatch(parsed);
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Impossibile leggere i file PDF selezionati.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleForceVisual = async (next: boolean) => {
    setForceVisual(next);
    setVisualConfirmed(next);
    if (files.length === 0) return;
    setBusy(true);
    setStatusError(null);
    try {
      const parsed = await parsePdfFn(files, next ? { forceVisual: true } : undefined);
      setBatch(parsed);
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Impossibile aggiornare la modalità di lettura dei PDF.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveFile = async (fileName: string) => {
    const remaining = files.filter((f) => f.name !== fileName);
    setFiles(remaining);
    setVisualConfirmed(forceVisual);
    setStatusError(null);
    if (remaining.length === 0) {
      setBatch(null);
      return;
    }
    setBusy(true);
    try {
      const parsed = await parsePdfFn(remaining, forceVisual ? { forceVisual: true } : undefined);
      setBatch(parsed);
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Errore durante l’aggiornamento dei PDF.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRunExtraction = async () => {
    if (mode === 'description') {
      const trimmed = descriptionText.trim();
      if (trimmed.length < 5) {
        setStatusError(
          'Scrivi o incolla almeno una voce con il relativo importo prima di avviare il riconoscimento AI.'
        );
        return;
      }

      setBusy(true);
      setStatusError(null);
      setValidationErrors([]);
      setProposalErrors({});

      try {
        const res = await extractDescriptionFn({
          entityName,
          entityContext: {
            tipologiaEnte: fundData.annualData.tipologiaEnte,
            isEnteConDirigenza: fundData.annualData.hasDirigenza,
            numeroAbitanti: fundData.annualData.numeroAbitanti,
          },
          normativeData,
          descriptionText: trimmed,
          model,
          includeAdvancedSheets,
          userNotes: userNotes.trim() || undefined,
        });

        const editableScalars: EditableScalarProposal[] = res.scalars.map((s, idx) => {
          const meta = fieldIndex.scalarByPath.get(s.path);
          return {
            ...s,
            id: s.id || `scalar-${idx}`,
            included: true,
            fieldLabel: meta?.field.label ?? s.path,
            fieldKind: meta?.field.kind ?? 'text',
            options: meta?.field.options,
          };
        });

        const editableRows: EditableTableRowProposal[] = res.tableRows.map((r, idx) => ({
          ...r,
          id: r.id || `row-${idx}`,
          included: true,
        }));

        setSummary(res.summary);
        setAmbiguities(res.ambiguities);
        setModelUsedLabel(res.modelUsed);
        setVisualUsed(false);
        setScalars(editableScalars);
        setTableRows(editableRows);
        setStep('review');
      } catch (err) {
        setStatusError(
          err instanceof Error
            ? err.message
            : 'Errore durante l’interpretazione AI della descrizione.'
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!batch || batch.documents.length === 0) return;
    if (batch.requiresVisualConfirmation && !visualConfirmed && !forceVisual) {
      setStatusError(
        'Conferma prima l’invio visivo dei PDF scansionati per poter procedere.'
      );
      return;
    }

    setBusy(true);
    setStatusError(null);
    setValidationErrors([]);
    setProposalErrors({});

    try {
      const res = await extractFn({
        entityName,
        normativeData,
        documents: batch.documents,
        model,
        includeAdvancedSheets,
        allowVisualFallback: Boolean(forceVisual || (batch.requiresVisualConfirmation && visualConfirmed)),
        userNotes: userNotes.trim() || undefined,
      });

      const editableScalars: EditableScalarProposal[] = res.scalars.map((s, idx) => {
        const meta = fieldIndex.scalarByPath.get(s.path);
        return {
          ...s,
          id: s.id || `scalar-${idx}`,
          included: true,
          fieldLabel: meta?.field.label ?? s.path,
          fieldKind: meta?.field.kind ?? 'text',
          options: meta?.field.options,
        };
      });

      const editableRows: EditableTableRowProposal[] = res.tableRows.map((r, idx) => ({
        ...r,
        id: r.id || `row-${idx}`,
        included: true,
      }));

      setSummary(res.summary);
      setAmbiguities(res.ambiguities);
      setModelUsedLabel(res.modelUsed);
      setVisualUsed(res.visualModeUsed);
      setScalars(editableScalars);
      setTableRows(editableRows);
      setStep('review');
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Errore durante l’analisi AI dei PDF.'
      );
    } finally {
      setBusy(false);
    }
  };

  const updateScalarValue = (id: string, value: string | number | boolean) => {
    setScalars((prev) => prev.map((s) => (s.id === id ? { ...s, value } : s)));
    setValidationErrors([]);
    setProposalErrors((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const toggleScalar = (id: string, included: boolean) => {
    setScalars((prev) => prev.map((s) => (s.id === id ? { ...s, included } : s)));
    setValidationErrors([]);
  };

  const updateTableCellValue = (
    rowId: string,
    colPath: string,
    value: string | number | boolean
  ) => {
    setTableRows((prev) =>
      prev.map((r) =>
        r.id === rowId ? { ...r, valuesByPath: { ...r.valuesByPath, [colPath]: value } } : r
      )
    );
    setValidationErrors([]);
  };

  const toggleTableRow = (rowId: string, included: boolean) => {
    setTableRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, included } : r)));
    setValidationErrors([]);
  };

  const handleFinalize = async (action: 'download' | 'import') => {
    setBusy(true);
    setStatusError(null);
    setValidationErrors([]);
    setProposalErrors({});

    try {
      const result = await buildAndValidateFilledWorkbook2027({
        baseFundData: fundData,
        includeBaseDataInFile,
        normativeData,
        entityName,
        scalars,
        tableRows,
      });

      if (!result.ok || !result.buffer || !result.previewImport) {
        setValidationErrors(result.errors);
        setProposalErrors(result.proposalErrors);
        return;
      }

      if (action === 'download') {
        await downloadFilledWorkbook2027(
          result.buffer,
          entityName,
          mode === 'description' ? 'da-descrizione' : 'da-pdf'
        );
      } else {
        const label =
          mode === 'description'
            ? 'Da descrizione testuale (AI)'
            : files.length === 1
              ? `Da PDF: ${files[0].name}`
              : `Da ${files.length} determine PDF`;
        onApplyDirectImport(result.previewImport, label);
      }
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Errore nella generazione del file Excel.'
      );
    } finally {
      setBusy(false);
    }
  };

  const canAnalyze =
    mode === 'description'
      ? descriptionText.trim().length >= 5 && !busy
      : Boolean(batch && batch.documents.length > 0) &&
        (!batch?.requiresVisualConfirmation || visualConfirmed) &&
        !busy;

  const isDescriptionMode = mode === 'description';

  return (
    <ModalSurface
      onClose={() => {
        if (!busy) onClose();
      }}
      closeDisabled={busy}
      aria-labelledby={titleId}
      className="z-50 overflow-y-auto"
    >
      <div className="flex min-h-screen items-center justify-center p-3 sm:p-6">
        <div
          className="fixed inset-0 bg-slate-900/60 transition-opacity"
          aria-hidden="true"
          onClick={() => {
            if (!busy) onClose();
          }}
        />

        <div className="relative w-full max-w-5xl rounded-[8px] bg-white text-slate-900 border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
          {/* Header modale */}
          <div className="px-6 py-4 bg-[#F8F9FA] border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-[6px] bg-[#FDF2F4] border border-[#C8102E]/20 text-[#C8102E] shrink-0">
                <Sparkles className="size-4" />
              </div>
              <div className="min-w-0">
                <h2 id={titleId} className="text-base font-bold text-slate-900 truncate">
                  {isDescriptionMode
                    ? 'Inserisci dati da descrizione (AI)'
                    : 'Compila Excel Fondo 2027 da Determine PDF'}
                </h2>
                <p className="text-xs text-slate-600 truncate">
                  {entityName} ·{' '}
                  {step === 'upload'
                    ? isDescriptionMode
                      ? 'Passo 1 di 2 — Descrizione voci del Fondo'
                      : 'Passo 1 di 2 — Caricamento PDF'
                    : isDescriptionMode
                      ? 'Passo 2 di 2 — Verifica voci riconosciute'
                      : 'Passo 2 di 2 — Revisione e conferma'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-[6px] border border-slate-300 bg-white hover:bg-slate-50"
            >
              Chiudi
            </button>
          </div>

          {/* Corpo scorrevole */}
          <div className="p-6 overflow-y-auto space-y-5 flex-1">
            {statusError && (
              <div
                role="alert"
                className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B] flex items-start gap-2.5"
              >
                <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                <div>{statusError}</div>
              </div>
            )}

            {step === 'upload' && (
              <div className="space-y-5">
                {/* Selettore modalità ingresso AI */}
                <div
                  role="tablist"
                  aria-label="Modalità di inserimento AI"
                  className="inline-flex rounded-[6px] border border-slate-200 bg-[#F8F9FA] p-1 gap-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!isDescriptionMode}
                    disabled={busy}
                    onClick={() => handleSwitchMode('pdf')}
                    className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                      !isDescriptionMode
                        ? 'bg-[#FDF2F4] text-[#C8102E]'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileText className="size-3.5" />
                    Da PDF (AI)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isDescriptionMode}
                    disabled={busy}
                    onClick={() => handleSwitchMode('description')}
                    className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                      isDescriptionMode
                        ? 'bg-[#FDF2F4] text-[#C8102E]'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileEdit className="size-3.5" />
                    Da descrizione testuale (AI)
                  </button>
                </div>

                {!isDescriptionMode ? (
                  <>
                <div
                  data-testid="pdf-recommended-acts"
                  className="rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-4 text-xs text-slate-700 space-y-1.5"
                >
                  <p className="font-semibold text-sm text-slate-900">
                    Quali atti comunali caricare per importare più dati possibili
                  </p>
                  <p>
                    <strong>1ª scelta (atto singolo più completo):</strong>{' '}
                    <strong>Relazione tecnico-finanziaria (schema Circolare RGS n. 25/2012)</strong> — reperibile in{' '}
                    <em>Amministrazione Trasparente → Personale → Contrattazione integrativa</em>. Riunisce in un unico PDF
                    costituzione (Modulo I: stabili, variabili, decurtazioni, soggette/escluse), destinazioni e utilizzi
                    (Modulo II), verifica del limite art. 23, c. 2 con EQ, Dirigenza, Segretario e Straordinario (Modulo III) e
                    attestazioni contabili (Modulo IV).
                  </p>
                  <p>
                    <strong>Abbinamento ottimale (multi-PDF):</strong> aggiungi la{' '}
                    <strong>Determinazione di costituzione del Fondo 2026/2027 con il prospetto analitico</strong> (per i
                    dettagli di conglobamento art. 60, D.L. 25/2025, riparti 0,22% e decurtazioni) e, se disponibile, il{' '}
                    <strong>Parere dell’Organo di Revisione</strong> o la <strong>Tabella 15 del Conto annuale</strong>.
                  </p>
                </div>
                <div className="rounded-[8px] border-2 border-dashed border-slate-300 bg-[#F8F9FA] p-6 text-center space-y-3">
                  <FileText className="size-10 mx-auto text-slate-400" />
                  <div>
                    <p className="font-semibold text-slate-800">
                      Carica uno o più PDF (Relazione tecnico-finanziaria / Determine / Prospetti)
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Fino a 5 file PDF (max 12 MB complessivi, 80 pagine). Consigliati: Relazione tecnico-finanziaria RGS n. 25/2012, determinazione di costituzione con prospetto allegato e parere dell’Organo di Revisione.
                    </p>
                  </div>
                  <div>
                    <Button
                      variant="secondary"
                      disabled={busy || files.length >= 5}
                      leftIcon={<Upload className="size-4" />}
                      onClick={() => pdfInputRef.current?.click()}
                    >
                      Seleziona PDF
                    </Button>
                    <input
                      ref={pdfInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      multiple
                      hidden
                      aria-label="Seleziona uno o più file PDF"
                      onChange={handleFilesSelected}
                    />
                  </div>
                </div>

                {/* Elenco PDF caricati */}
                {batch && batch.documents.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                      <span>
                        {batch.documents.length} PDF pronti · {batch.totalPages} pagine ·{' '}
                        {batch.totalChars.toLocaleString('it-IT')} caratteri estratti
                      </span>
                    </div>
                    <ul className="divide-y divide-slate-200 rounded-[8px] border border-slate-200 bg-white">
                      {batch.documents.map((doc) => (
                        <li
                          key={doc.fileName}
                          className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">{doc.fileName}</p>
                            <p className="text-xs text-slate-500 fp-tabular">
                              {formatBytes(doc.sizeBytes)} · {doc.pageCount} pag. · ~{doc.avgCharsPerPage} car./pag.
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {doc.isLikelyScanned ? (
                              <span className="px-2 py-0.5 rounded-[6px] text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200">
                                Scansione / basso testo
                              </span>
                            ) : doc.visualPages && doc.visualPages.length > 0 ? (
                              <span className="px-2 py-0.5 rounded-[6px] text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200">
                                Tabelle/immagini (pag. {doc.visualPages.join(', ')})
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-[6px] text-[11px] font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200">
                                Testo digitale
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Rimuovi ${doc.fileName}`}
                              onClick={() => void handleRemoveFile(doc.fileName)}
                              className="p-1.5 rounded-[6px] text-slate-400 hover:text-[#991B1B] hover:bg-[#FEF2F2]"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Avviso preventivo obbligatorio per PDF scansionati / fallback multimodale */}
                {batch?.requiresVisualConfirmation && !forceVisual && (
                  <div
                    role="alert"
                    className="rounded-[8px] border border-amber-300 bg-amber-50 p-4 space-y-2.5 text-sm text-amber-950"
                  >
                    <div className="flex items-start gap-2.5 font-bold">
                      <AlertTriangle className="size-5 text-amber-700 shrink-0 mt-0.5" />
                      <span>Rilevati PDF scansionati o privi di testo selezionabile</span>
                    </div>
                    <p className="text-xs leading-relaxed">
                      I seguenti file hanno pochissimo testo estraibile o contengono{' '}
                      <strong>pagine con tabelle o prospetti incollati come immagini</strong> ({batch.scannedFiles.join(', ')}). Per interpretarli verrà attivata la{' '}
                      <strong>modalità visiva multimodale AI</strong> inviando le pagine del PDF al modello (consumo di elaborazione e tempi leggermente maggiori).
                    </p>
                    <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={visualConfirmed}
                        onChange={(e) => setVisualConfirmed(e.target.checked)}
                        className="rounded-[4px] border-amber-400 text-[#C8102E]"
                      />
                      <span>
                        Confermo l’invio dei PDF scansionati in modalità visiva AI ({formatBytes(batch.visualBytesTotal)})
                      </span>
                    </label>
                  </div>
                )}

                {batch && batch.warnings.length > 0 && (
                  <div className="rounded-[8px] border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                    {batch.warnings.map((w, i) => (
                      <p key={i}>• {w}</p>
                    ))}
                  </div>
                )}
                  </>
                ) : (
                  <div className="space-y-4">
                    <div
                      data-testid="description-usage-guide"
                      className="rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-4 text-xs text-slate-700 space-y-2"
                    >
                      <p className="font-semibold text-sm text-slate-900">
                        Come compilare i dati descrivendo le voci a parole tue
                      </p>
                      <p className="leading-relaxed">
                        Scrivi o incolla qui sotto le voci e gli importi che vuoi inserire per{' '}
                        <strong>{entityName}</strong>, anche in forma sintetica, parziale o usando
                        diciture di contratti precedenti (ad esempio <em>«stabile 2026»</em>,{' '}
                        <em>«incentivi tecnici art. 45»</em>, <em>«fondo PO»</em>,{' '}
                        <em>«tetto 2016»</em>). L’AI individua automaticamente la voce corrispondente
                        dell’app e ti mostra sempre l’anteprima prima di salvare nella pratica.
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700">
                        <li>
                          Puoi scrivere un elenco puntato, appunti sciolti oppure incollare tabelle o
                          parti di email/delibere senza preoccuparti del nome tecnico esatto del campo.
                        </li>
                        <li>
                          Indica l’<strong>importo</strong> accanto a ciascuna voce e, se utile, anno o
                          riferimento normativo (es. <em>escluso dal limite</em>, <em>art. 60 CCNL 2026</em>,{' '}
                          <em>convenzione segreteria 40%</em>).
                        </li>
                        <li>
                          Nel passaggio successivo potrai controllare ogni abbinamento trovato,
                          correggere i valori o deselezionare ciò che non vuoi importare.
                        </li>
                      </ul>
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="description-ai-input"
                          className="text-xs font-semibold text-slate-700"
                        >
                          Voci e importi da riconoscere per {entityName}
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-slate-500">Esempi rapidi:</span>
                          {DESCRIPTION_EXAMPLES.map((ex) => (
                            <button
                              key={ex.label}
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                setDescriptionText((prev) =>
                                  prev.trim() ? `${prev.trim()}\n\n${ex.text}` : ex.text
                                )
                              }
                              className="px-2.5 py-0.5 rounded-[6px] border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 transition-colors"
                            >
                              + {ex.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <textarea
                        id="description-ai-input"
                        aria-label="Descrizione delle voci del Fondo da inserire"
                        rows={8}
                        maxLength={MAX_DESCRIPTION_CHARS}
                        disabled={busy}
                        value={descriptionText}
                        onChange={(e) => {
                          setDescriptionText(e.target.value);
                          if (statusError) setStatusError(null);
                        }}
                        placeholder={`Scrivi qui le voci da inserire (una per riga o in testo libero), ad esempio:\n- Parte stabile 2026 netta: € 145.000,00\n- Scorporo indennità di comparto art. 60: € 8.200\n- Limite 2016 art. 23 c. 2: € 192.500\n- Incentivi tecnici art. 45: € 12.000 (esclusi dal limite)\n- Recupero evasione IMU/TARI: € 6.500\n- Fondo EQ (PO): € 28.000`}
                        className="w-full rounded-[6px] border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-2 focus:ring-[#C8102E]/15"
                      />

                      <div className="flex items-center justify-between text-[11px] text-slate-500 fp-tabular">
                        <span>
                          {descriptionText.length.toLocaleString('it-IT')} /{' '}
                          {MAX_DESCRIPTION_CHARS.toLocaleString('it-IT')} caratteri
                        </span>
                        {descriptionText.length > 0 && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setDescriptionText('')}
                            className="font-semibold text-slate-600 hover:text-[#991B1B] underline hover:no-underline"
                          >
                            Svuota testo
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Opzioni di analisi */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-4">
                  <div>
                    <label
                      htmlFor="pdf-ai-model"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Modello di analisi AI
                    </label>
                    <select
                      id="pdf-ai-model"
                      value={model}
                      onChange={(e) => setModel(e.target.value as PdfExtractionModel)}
                      className="w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="flash">Veloce · Gemini 2.5 Flash (consigliato)</option>
                      <option value="pro">Alta precisione · Gemini 2.5 Pro (atti complessi)</option>
                    </select>
                  </div>

                  <div className="flex flex-col justify-end space-y-2 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={includeAdvancedSheets}
                        onChange={(e) => setIncludeAdvancedSheets(e.target.checked)}
                        className="rounded-[4px] border-slate-300 text-[#C8102E]"
                      />
                      <span>Includi anche fogli tecnici avanzati nel mapping</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={includeBaseDataInFile}
                        onChange={(e) => setIncludeBaseDataInFile(e.target.checked)}
                        className="rounded-[4px] border-slate-300 text-[#C8102E]"
                      />
                      <span>Preserva nell’Excel anche i dati già salvati nella pratica</span>
                    </label>
                    {!isDescriptionMode && (
                      <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                        <input
                          type="checkbox"
                          checked={forceVisual}
                          disabled={busy}
                          onChange={(e) => void handleToggleForceVisual(e.target.checked)}
                          className="rounded-[4px] border-slate-300 text-[#C8102E]"
                        />
                        <span>Forza lettura visiva AI su tutti i PDF (utile per tabelle incollate come immagini)</span>
                      </label>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="pdf-user-notes"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Istruzioni facoltative per questa analisi
                    </label>
                    <input
                      id="pdf-user-notes"
                      type="text"
                      value={userNotes}
                      onChange={(e) => setUserNotes(e.target.value)}
                      placeholder="Es. Usa il prospetto allegato B per il 2027 e ignora le tabelle 2025..."
                      className="w-full rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 'review' && (
              <div className="space-y-5">
                {/* Sintesi AI */}
                <div className="rounded-[8px] border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="size-4 text-emerald-700" />
                      Sintesi analisi ({modelUsedLabel || model}{visualUsed ? ' · visiva' : ''})
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep('upload')}
                      className="text-xs font-semibold text-emerald-800 underline hover:no-underline"
                    >
                      {isDescriptionMode ? '← Torna alla descrizione' : '← Torna ai PDF'}
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed">{summary}</p>
                </div>

                {/* Ambiguità segnalate */}
                {ambiguities.length > 0 && (
                  <div className="rounded-[8px] border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1.5">
                    <p className="font-semibold flex items-center gap-1.5">
                      <AlertTriangle className="size-4 text-amber-700" />
                      Punti da verificare ({ambiguities.length})
                    </p>
                    <ul className="list-disc pl-4 space-y-1">
                      {ambiguities.map((amb, i) => (
                        <li key={i}>{amb}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Errori di validazione Excel */}
                {validationErrors.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B] space-y-1"
                  >
                    <p className="font-semibold">Errori sul tracciato Excel rilevati prima dell’esportazione:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {validationErrors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Filtri revisione */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfidenceFilter('all')}
                      className={`px-3 py-1 rounded-[6px] text-xs font-semibold border fp-tabular ${
                        confidenceFilter === 'all'
                          ? 'bg-[#FDF2F4] text-[#C8102E] border-[#C8102E]/40'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      Tutte ({scalars.length + tableRows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfidenceFilter('attention')}
                      className={`px-3 py-1 rounded-[6px] text-xs font-semibold border ${
                        confidenceFilter === 'attention'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      Solo media/bassa confidenza
                    </button>
                    <select
                      aria-label="Filtra proposte per foglio"
                      value={sheetFilter}
                      onChange={(e) => setSheetFilter(e.target.value)}
                      className="rounded-[6px] border border-slate-300 bg-white px-2.5 py-1 text-xs"
                    >
                      <option value="">Tutti i fogli</option>
                      {availableSheets.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <span className="text-xs font-semibold text-slate-600 fp-tabular">
                    {selectedCount} elementi selezionati per l’Excel
                  </span>
                </div>

                {/* Tabella Voci scalari */}
                {filteredScalars.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Voci principali ({filteredScalars.length})
                    </h3>
                    <ScrollableTable label="Proposte AI per le voci principali">
                      <table className="w-full min-w-[46rem] text-left text-xs">
                        <thead className="bg-slate-100 text-slate-700">
                          <tr>
                            <th className="p-2.5 w-10">Usa</th>
                            <th className="p-2.5">Foglio / Voce Excel</th>
                            <th className="p-2.5 w-48">Valore proposto</th>
                            <th className="p-2.5 w-24">Confid.</th>
                            <th className="p-2.5">
                              {isDescriptionMode ? 'Riscontro dalla descrizione' : 'Riscontro dal PDF'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {filteredScalars.map((item) => {
                            const rowErr = proposalErrors[item.id];
                            return (
                              <tr
                                key={item.id}
                                className={
                                  rowErr
                                    ? 'bg-red-50/70'
                                    : item.confidence === 'bassa'
                                    ? 'bg-amber-50/60'
                                    : ''
                                }
                              >
                                <td className="p-2.5 align-top">
                                  <input
                                    type="checkbox"
                                    aria-label={`Includi ${item.fieldLabel}`}
                                    checked={item.included}
                                    onChange={(e) => toggleScalar(item.id, e.target.checked)}
                                  />
                                </td>
                                <td className="p-2.5 align-top">
                                  <span className="block text-[10px] font-bold uppercase text-slate-500">
                                    {item.sheet}
                                  </span>
                                  <span className="font-semibold text-slate-800">
                                    {item.fieldLabel}
                                  </span>
                                  {rowErr && (
                                    <p className="text-[11px] font-semibold text-red-700 mt-1">
                                      {rowErr}
                                    </p>
                                  )}
                                </td>
                                <td className="p-2.5 align-top">
                                  {item.fieldKind === 'boolean' ? (
                                    <select
                                      aria-label={`Valore ${item.fieldLabel}`}
                                      value={String(item.value)}
                                      onChange={(e) => updateScalarValue(item.id, e.target.value)}
                                      className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                                    >
                                      <option value="Sì">Sì</option>
                                      <option value="No">No</option>
                                    </select>
                                  ) : item.fieldKind === 'choice' && item.options ? (
                                    <select
                                      aria-label={`Valore ${item.fieldLabel}`}
                                      value={String(item.value)}
                                      onChange={(e) => updateScalarValue(item.id, e.target.value)}
                                      className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                                    >
                                      {Object.entries(item.options).map(([code, label]) => (
                                        <option key={code} value={code}>
                                          {label}
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <input
                                      aria-label={`Valore ${item.fieldLabel}`}
                                      type="text"
                                      value={String(item.value)}
                                      onChange={(e) => updateScalarValue(item.id, e.target.value)}
                                      className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                                    />
                                  )}
                                </td>
                                <td className="p-2.5 align-top">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-[6px] border text-[10px] font-bold uppercase ${
                                      CONFIDENCE_BADGE[item.confidence] || ''
                                    }`}
                                  >
                                    {item.confidence}
                                  </span>
                                </td>
                                <td className="p-2.5 align-top text-slate-600 space-y-1">
                                  <p className="text-[11px] font-semibold text-slate-700">
                                    {item.sourceFile}
                                    {item.page ? ` · pag. ${item.page}` : ''}
                                  </p>
                                  <p className="italic">«{item.quote}»</p>
                                  <p className="text-[11px] text-slate-500">{item.rationale}</p>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </ScrollableTable>
                  </div>
                )}

                {/* Righe tabellari di dettaglio */}
                {filteredTableRows.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Righe di dettaglio proposte ({filteredTableRows.length})
                    </h3>
                    <div className="space-y-3">
                      {filteredTableRows.map((row) => {
                        const tableMeta = fieldIndex.tableByPath.get(row.tablePath);
                        const rowErr = proposalErrors[row.id];
                        return (
                          <div
                            key={row.id}
                            className={`rounded-[8px] border p-3.5 text-xs space-y-2.5 ${
                              rowErr
                                ? 'border-[#FECACA] bg-[#FEF2F2]'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={row.included}
                                  onChange={(e) => toggleTableRow(row.id, e.target.checked)}
                                />
                                <span>{row.sheet}</span>
                              </label>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded-[6px] border text-[10px] font-bold uppercase ${
                                    CONFIDENCE_BADGE[row.confidence] || ''
                                  }`}
                                >
                                  {row.confidence}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  {row.sourceFile}
                                  {row.page ? ` · pag. ${row.page}` : ''}
                                </span>
                              </div>
                            </div>

                            {rowErr && (
                              <p className="text-red-700 font-semibold">{rowErr}</p>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {Object.entries(row.valuesByPath).map(([colPath, val]) => {
                                const colSpec = tableMeta?.columnByPath.get(colPath);
                                const label = colSpec?.label ?? colPath.split('.*.').pop() ?? colPath;
                                return (
                                  <div key={colPath}>
                                    <label className="block text-[10px] font-semibold text-slate-500 mb-0.5 truncate">
                                      {label}
                                    </label>
                                    {colSpec?.kind === 'choice' && colSpec.options ? (
                                      <select
                                        value={String(val)}
                                        onChange={(e) =>
                                          updateTableCellValue(row.id, colPath, e.target.value)
                                        }
                                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                                      >
                                        {Object.entries(colSpec.options).map(([code, optLabel]) => (
                                          <option key={code} value={code}>
                                            {optLabel}
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      <input
                                        type="text"
                                        value={String(val)}
                                        onChange={(e) =>
                                          updateTableCellValue(row.id, colPath, e.target.value)
                                        }
                                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                                      />
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <div className="text-[11px] text-slate-500 border-t border-slate-100 pt-2">
                              <span className="italic">«{row.quote}»</span> — {row.rationale}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {filteredScalars.length === 0 && filteredTableRows.length === 0 && (
                  <div className="rounded-[8px] border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                    Nessuna proposta trovata con i filtri selezionati.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer modale */}
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={step === 'review' ? resetAll : onClose}
            >
              {step === 'review' ? 'Nuova analisi' : 'Annulla'}
            </Button>

            {step === 'upload' ? (
              <Button
                isLoading={busy}
                disabled={!canAnalyze}
                leftIcon={<Sparkles className="size-4" />}
                onClick={() => void handleRunExtraction()}
              >
                {isDescriptionMode ? 'Riconosci voci con AI' : 'Analizza PDF con AI'}
              </Button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  disabled={busy || selectedCount === 0}
                  leftIcon={<Download className="size-4" />}
                  onClick={() => void handleFinalize('download')}
                >
                  Scarica Excel compilato
                </Button>
                <Button
                  isLoading={busy}
                  disabled={selectedCount === 0}
                  leftIcon={<CheckCircle2 className="size-4" />}
                  onClick={() => void handleFinalize('import')}
                >
                  Importa nella pratica
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalSurface>
  );
};
