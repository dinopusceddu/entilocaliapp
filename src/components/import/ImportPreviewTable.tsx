import React from 'react';
import { ImportPreviewRow } from '../../logic/import/csvMapper.ts';
import { formatCurrency } from '../../utils/formatters.ts';
import { CheckCircle, AlertTriangle, AlertCircle, PlusCircle } from 'lucide-react';

interface ImportPreviewTableProps {
    rows: ImportPreviewRow[];
}

export const ImportPreviewTable: React.FC<ImportPreviewTableProps> = ({ rows }) => {
    const formatValue = (val: any) => {
        if (val === undefined || val === null) return '-';
        if (typeof val === 'boolean') return val ? 'Sì' : 'No';
        if (typeof val === 'number') {
            // Se sembra un anno o un intero piccolo (es. abitanti), usiamo formatNumber
            if (val > 1900 && val < 2100) return val.toString();
            return formatCurrency(val);
        }
        return val.toString();
    };

    const getStatusStyles = (status: string) => {
        switch (status) {
            case 'invariato': return 'text-gray-500 bg-gray-50';
            case 'modificato': return 'text-amber-700 bg-amber-50 border-amber-100';
            case 'nuovo': return 'text-emerald-700 bg-emerald-50 border-emerald-100';
            case 'warning': return 'text-orange-700 bg-orange-50 border-orange-100';
            case 'errore': return 'text-red-700 bg-red-50 border-red-100';
            default: return '';
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'invariato': return <CheckCircle size={16} className="text-gray-400" />;
            case 'modificato': return <AlertTriangle size={16} className="text-amber-500" />;
            case 'nuovo': return <PlusCircle size={16} className="text-emerald-500" />;
            case 'warning': return <AlertTriangle size={16} className="text-orange-500" />;
            case 'errore': return <AlertCircle size={16} className="text-red-500" />;
            default: return null;
        }
    };

    return (
        <div className="overflow-x-auto border border-slate-200 rounded-[8px]">
            <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-[#F8F9FA]">
                    <tr>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Dato</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Valore Attuale</th>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Valore CSV</th>
                        <th className="px-4 py-2.5 text-center text-xs font-semibold text-slate-600 uppercase tracking-wider">Stato</th>
                    </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-200">
                    {rows.map((row, idx) => (
                        <tr key={idx} className={row.status !== 'invariato' ? 'bg-amber-50/30' : ''}>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                                <div className="text-sm font-medium text-slate-900">{row.field}</div>
                                <div className="text-[11px] text-slate-400 font-mono">{row.path}</div>
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap text-sm text-slate-500 fp-tabular">
                                {formatValue(row.currentValue)}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                                <div className={`text-sm font-semibold fp-tabular ${row.status === 'modificato' ? 'text-[#C8102E]' : 'text-slate-900'}`}>
                                    {formatValue(row.importedValue)}
                                </div>
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap text-center">
                                <div className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] text-xs font-medium border ${getStatusStyles(row.status)}`}>
                                    {getStatusIcon(row.status)}
                                    <span className="capitalize">{row.status}</span>
                                </div>
                                {row.message && (
                                    <div className="mt-1 text-[11px] text-amber-800">{row.message}</div>
                                )}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};
