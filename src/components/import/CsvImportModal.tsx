import React, { useState, useRef } from 'react';
import { Modal } from '../shared/Modal.tsx';
import { importDatiGeneraliFromCsv, ImportResult } from '../../logic/import/importDatiGeneraliService.ts';
import { ImportPreviewTable } from './ImportPreviewTable.tsx';
import { ImportErrorReport } from './ImportErrorReport.tsx';
import { FundData } from '../../domain/types';
import { FileUp, X, Check, Loader2, Download } from 'lucide-react';

interface CsvImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    currentFundData: FundData;
    selectedYear: number;
    onImportConfirmed: (mappedData: Partial<FundData>) => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
    isOpen,
    onClose,
    currentFundData,
    selectedYear,
    onImportConfirmed
}) => {
    const [file, setFile] = useState<File | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [result, setResult] = useState<ImportResult | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (selectedFile) {
            setFile(selectedFile);
            setIsProcessing(true);
            const res = await importDatiGeneraliFromCsv(selectedFile, currentFundData, selectedYear);
            setResult(res);
            setIsProcessing(false);
        }
    };

    const handleConfirm = () => {
        if (result?.mappedData) {
            if (window.confirm('Sei sicuro di voler sovrascrivere i dati attuali con quelli del CSV? L\'operazione non è annullabile.')) {
                onImportConfirmed(result.mappedData);
                onClose();
            }
        }
    };

    const reset = () => {
        setFile(null);
        setResult(null);
        setIsProcessing(false);
    };

    const downloadTemplate = () => {
        const header = "anno;denominazione_ente;tipologia_ente;numero_abitanti;has_dirigenza;monte_salari_2021;fondo_personale_2016;fondo_eq_2016;fondo_dirigenza_2016;risorse_segretario_2016;fondo_straordinario_2016;fondo_personale_2018;fondo_eq_2018;personale_fte_2018;stipendi_tabellari_2023;spesa_personale_2023;media_entrate_correnti;tetto_spesa_l296;costo_assunzioni_piao";
        const example = "2026;Comune di Esempio;COMUNE;15000;false;5000000.00;120000.00;15000.00;0.00;12000.00;10000.00;115000.00;14000.00;12.5;1500000.00;2000000.00;8000000.00;1800000.00;70000.00";
        const csvContent = `${header}\n${example}`;
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", "template_import_dati_generali.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Importazione Dati Generali da CSV"
            size="xl"
        >
            <div className="space-y-6 py-2">
                {!file ? (
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        className="border-2 border-dashed border-slate-300 rounded-[8px] p-10 text-center cursor-pointer hover:border-[#C8102E] hover:bg-[#FDF2F4]/50 transition-colors group"
                    >
                        <FileUp className="mx-auto h-12 w-12 text-slate-400 group-hover:text-[#C8102E] mb-3" />
                        <h3 className="text-base font-semibold text-slate-800">Seleziona il file CSV</h3>
                        <p className="text-sm text-slate-500 mt-1">
                            Usa il template standard separato da punto e virgola (;)
                        </p>
                        <input
                            type="file"
                            className="hidden"
                            accept=".csv"
                            ref={fileInputRef}
                            onChange={handleFileChange}
                        />
                    </div>
                ) : (
                    <div className="space-y-6">
                        <div className="flex items-center justify-between bg-[#F8F9FA] p-4 rounded-[8px] border border-slate-200">
                            <div className="flex items-center gap-3">
                                <div className="bg-[#FDF2F4] border border-[#C8102E]/20 p-2 rounded-[6px]">
                                    <FileUp className="text-[#C8102E]" size={18} />
                                </div>
                                <div>
                                    <div className="text-sm font-semibold text-slate-900">{file.name}</div>
                                    <div className="text-xs text-slate-500 fp-tabular">{(file.size / 1024).toFixed(1)} KB</div>
                                </div>
                            </div>
                            <button
                                onClick={reset}
                                className="text-slate-400 hover:text-[#991B1B] p-1 rounded-[6px] hover:bg-[#FEF2F2] transition-colors"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {isProcessing ? (
                            <div className="flex flex-col items-center justify-center py-12">
                                <Loader2 className="animate-spin text-[#C8102E] mb-3" size={28} />
                                <p className="text-slate-600 text-sm font-medium">Analisi in corso...</p>
                            </div>
                        ) : result ? (
                            <div className="space-y-6">
                                <ImportErrorReport
                                    errors={result.errors}
                                    warnings={result.warnings}
                                />

                                {result.previewRows.length > 0 && (
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Anteprima Modifiche</h3>
                                            <div className="text-xs text-slate-500 fp-tabular">
                                                {result.previewRows.filter(r => r.status !== 'invariato').length} modifiche rilevate
                                            </div>
                                        </div>
                                        <ImportPreviewTable rows={result.previewRows} />
                                    </div>
                                )}
                            </div>
                        ) : null}
                    </div>
                )}

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                    <button
                        onClick={downloadTemplate}
                        className="mr-auto flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-[6px] hover:bg-slate-50 transition-colors"
                    >
                        <Download size={16} />
                        Scarica Template CSV
                    </button>
                    <button
                        onClick={onClose}
                        className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-[6px] hover:bg-slate-50"
                    >
                        Annulla
                    </button>
                    <button
                        onClick={handleConfirm}
                        disabled={!result || !result.success || result.errors.length > 0 || isProcessing}
                        className={`inline-flex items-center gap-2 px-5 py-2 rounded-[6px] text-xs font-semibold transition-colors
                            ${!result || !result.success || result.errors.length > 0 || isProcessing
                                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                : 'bg-blue-600 text-white hover:bg-blue-700 active:transform active:scale-95'}`}
                    >
                        <Check size={18} />
                        Applica Modifiche
                    </button>
                </div>
            </div>
        </Modal>
    );
};
