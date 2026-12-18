import React, { useMemo } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { mapToTabella15 } from '../logic/calculation/tabella15Mapper';
import { useNormativeData } from '../hooks/useNormativeData';
import { Card } from '../components/shared/Card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/shared/Table';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import { Alert } from '../components/shared/Alert';
import { HelpCircle } from 'lucide-react';
import { projectFadReport } from '../domain/documentProjection';
import type { Tabella15Result } from '../domain';
import { formatCurrency } from '../utils/formatters';

export const Tabella15Page: React.FC = () => {
  const { state } = useAppContext();
  const { data: normativeData, isLoading: isNormativeLoading } = useNormativeData();
  const { calculationResult, isLoading: isAppLoading } = state;

  const tabella15Res = useMemo(() => {
    if (calculationResult && normativeData) {
      return mapToTabella15(calculationResult, normativeData);
    }
    return null;
  }, [calculationResult, normativeData]);
  const fundLabels = useMemo(() => new Map(
    projectFadReport(calculationResult?.canonicalFund).rows.map(row => {
      const provenance = row.provenance as { title?: string } | undefined;
      return [row.id, provenance?.title || row.description];
    }),
  ), [calculationResult?.canonicalFund]);

  if (isAppLoading || isNormativeLoading) {
    return <LoadingSpinner text="Generazione anteprima Tabella 15..." />;
  }

  if (!tabella15Res) {
    return (
      <Alert 
        type="warning" 
        title="Dati mancanti" 
        message="Esegui prima il calcolo del fondo per visualizzare l'anteprima della Tabella 15." 
      />
    );
  }

  const renderSection = (section: Tabella15Result['sections']['stabile']) => (
    <div className="space-y-3 mb-6">
      <h3 className="text-base font-semibold text-slate-900 flex flex-wrap items-center gap-2">
        <span>{section.title}</span>
        <span className="text-sm font-medium text-[#C8102E] fp-tabular">({formatCurrency(section.total)})</span>
      </h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-24">Colonna</TableHead>
            <TableHead>Descrizione Voce</TableHead>
            <TableHead className="text-right">Importo</TableHead>
            <TableHead className="hidden md:table-cell">Provenienza</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {section.entries.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="text-center py-8 text-slate-400">
                Nessuna voce mappata per questa sezione.
              </TableCell>
            </TableRow>
          ) : (
            section.entries.map(entry => (
              <TableRow key={entry.key} className="hover:bg-[#F8F9FA] transition-colors">
                <TableCell className="font-semibold text-[#C8102E] fp-tabular">{entry.columnCode}</TableCell>
                <TableCell>{entry.description === entry.key ? fundLabels.get(entry.key) ?? entry.description : entry.description}</TableCell>
                <TableCell className="text-right font-semibold text-slate-900 fp-tabular whitespace-nowrap">
                  {formatCurrency(entry.amount)}
                </TableCell>
                <TableCell className="hidden md:table-cell text-xs text-slate-500">
                  {entry.source.startsWith('CanonicalLedger/')
                    ? <span title={entry.source}>Registro di costituzione</span>
                    : entry.source}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Anteprima Tabella 15</h1>
        <p className="text-sm text-slate-600 mt-1">
          Mapping istituzionale delle voci del fondo verso il Conto Annuale per l&apos;anno <span className="fp-tabular font-medium">{tabella15Res.year}</span>.
        </p>
      </div>

      <Alert 
        type="info"
        title="Tracciabilità Canonica"
        message="I valori esposti derivano direttamente dal motore unico di calcolo. La Tabella 15 è un riflesso della costituzione del fondo e non introduce ricalcoli manuali."
      />

      <Alert
        type="warning"
        title={`Validazione Schema RGS: ${tabella15Res.schemaVerificationStatus}`}
        message={`Questa Tabella 15 non è stata validata con lo schema ministeriale annuale RGS/SICO. ${tabella15Res.isArithmeticExportReady ? 'La quadratura aritmetica è completa.' : 'La quadratura aritmetica non è completa.'} Il CSV/XLSX non deve essere caricato su SICO finché lo schema non è verificato su fonte ufficiale annuale.`}
      />

      <div className="grid grid-cols-1 gap-6">
        <Card className="p-0 overflow-hidden">
          {renderSection(tabella15Res.sections.stabile)}
          {renderSection(tabella15Res.sections.variabile)}
          
          <div className="mt-6 pt-5 border-t border-slate-200 flex flex-col sm:flex-row justify-between sm:items-center gap-4 bg-[#F8F9FA] -mx-5 -mb-5 px-5 py-4 rounded-b-[8px]">
            <div className="flex items-center gap-2 text-slate-600">
              <HelpCircle className="w-4 h-4 shrink-0" />
              <span className="text-sm">
                {tabella15Res.grandTotal !== null
                  ? "Il totale Tabella 15 deve coincidere con il totale della costituzione del fondo."
                  : "Annualità in istruttoria: totale complessivo non ancora determinabile. Esposto il subtotale verificato."}
              </span>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">
                {tabella15Res.grandTotal !== null ? "Totale Generale Tabella 15" : "Subtotale Risorse Verificate"}
              </p>
              <p className="text-2xl font-bold text-[#C8102E] fp-tabular">
                {formatCurrency(tabella15Res.grandTotal ?? tabella15Res.verifiedSubtotal)}
              </p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
