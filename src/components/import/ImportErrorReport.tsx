import React from 'react';
import { ImportError, ImportWarning } from '../../logic/import/importDatiGeneraliService.ts';
import { AlertCircle, AlertTriangle } from 'lucide-react';

interface ImportErrorReportProps {
    errors: ImportError[];
    warnings: ImportWarning[];
}

export const ImportErrorReport: React.FC<ImportErrorReportProps> = ({ errors, warnings }) => {
    if (errors.length === 0 && warnings.length === 0) return null;

    return (
        <div className="space-y-4">
            {errors.length > 0 && (
                <div className="bg-[#FEF2F2] border border-[#FECACA] p-4 rounded-[8px]">
                    <div className="flex items-center mb-2">
                        <AlertCircle className="text-[#991B1B] mr-2" size={18} />
                        <h3 className="text-sm font-semibold text-[#991B1B] uppercase tracking-tight">Errori Bloccanti ({errors.length})</h3>
                    </div>
                    <ul className="list-disc list-inside space-y-1">
                        {errors.map((err, idx) => (
                            <li key={idx} className="text-sm text-[#991B1B]">
                                {err.column && <span className="font-semibold">{err.column}: </span>}
                                {err.message}
                            </li>
                        ))}
                    </ul>
                    <p className="mt-3 text-xs text-[#991B1B]">Correggi gli errori nel file CSV per procedere con l&apos;importazione.</p>
                </div>
            )}

            {warnings.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 p-4 rounded-[8px]">
                    <div className="flex items-center mb-2">
                        <AlertTriangle className="text-amber-700 mr-2" size={18} />
                        <h3 className="text-sm font-semibold text-amber-900 uppercase tracking-tight">Avvisi non bloccanti ({warnings.length})</h3>
                    </div>
                    <ul className="list-disc list-inside space-y-1">
                        {warnings.map((warn, idx) => (
                            <li key={idx} className="text-sm text-amber-800">
                                {warn.column && <span className="font-semibold">{warn.column}: </span>}
                                {warn.message}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
};
