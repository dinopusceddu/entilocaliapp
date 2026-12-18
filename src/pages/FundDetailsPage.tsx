import { fundMessage, fundLabel } from '../domain/fundMessages';
import { presentArt23Verification } from '../domain/art23Verification';
// pages/FundDetailsPage.tsx
import React from 'react';
import { useAppContext } from '../contexts/AppContext.tsx';
import { Card } from '../components/shared/Card.tsx';
import { LoadingSpinner } from '../components/shared/LoadingSpinner.tsx';
import { projectCanonicalFadSections } from '../domain/canonicalFadProjection';
import { projectFadReport } from '../domain/documentProjection';
import { useNormativeData } from '../hooks/useNormativeData.ts';
import { EmptyState } from '../components/shared/EmptyState.tsx';
import { AlertCircle } from 'lucide-react';
import { formatCurrency } from '../utils/formatters.ts';
import FinancialMath from '../utils/financialMath';

const SummaryRow: React.FC<{ label: string; value?: number | null; isGrandTotal?: boolean; className?: string }> = ({ label, value, isGrandTotal = false, className = "" }) => (
  <div className={`flex justify-between items-center py-2.5 px-3 rounded-[6px] ${isGrandTotal ? 'bg-[#FDF2F4] border border-[#C8102E]/25' : 'bg-white border border-slate-200'} ${className}`}>
    <span className={`text-sm ${isGrandTotal ? 'text-slate-900 font-bold' : 'text-slate-800 font-medium'}`}>{label}</span>
    <span className="text-base font-bold text-[#C8102E] fp-tabular">{value == null ? 'Non determinabile' : formatCurrency(value)}</span>
  </div>
);

export const FundDetailsPage: React.FC = () => {
  const { state, dispatch } = useAppContext();
  const { data: normativeData } = useNormativeData();
  const { calculationResult, fundData, isLoading } = state;
  const fad = React.useMemo(() => projectCanonicalFadSections(calculationResult?.canonicalFund), [calculationResult?.canonicalFund]);
  const detail = React.useMemo(() => projectFadReport(calculationResult?.canonicalFund), [calculationResult?.canonicalFund]);

  if (isLoading && !calculationResult) {
    return <LoadingSpinner text="Caricamento dettagli fondo..." />;
  }

  if (!calculationResult || !normativeData) {
    return (
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight mb-6">Dettaglio Calcolo Fondo Risorse Decentrate</h2>
        <EmptyState
          title="Dettaglio non disponibile"
          message="Per visualizzare i dettagli, esegui prima il calcolo del fondo dalla Configurazione Fondo 2026."
          actionText="Apri Configurazione Fondo 2026"
          onAction={() => dispatch({ type: 'SET_ACTIVE_TAB', payload: 'wizard2026Preview' })}
        />
      </div>
    );
  }

  const { fondi, compliance, metadata } = calculationResult;
  const art23 = compliance.art23c2;
  const art23View = presentArt23Verification(calculationResult);
  const allFundsVerifiedTotal = fad.verifiedTotal === null ? null : FinancialMath.sumAll(
    fad.verifiedTotal, fondi.eq.summary.totaleFondo, fondi.segretario.summary.totaleFondo,
    fondi.dirigenza.summary.totaleFondo,
  );

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-slate-900 tracking-tight">Dettaglio Calcolo Fondo Risorse Decentrate <span className="fp-tabular">{metadata.annoRiferimento}</span></h2>

      <Card title={`Riepilogo Risorse Disponibili per Fondo (Anno ${metadata.annoRiferimento})`} className="bg-white">
        <div className="space-y-2.5 p-1">
          <SummaryRow label="Totale Risorse - Fondo Personale Dipendente" value={fad.total} />
          <SummaryRow label="Risorse Stabili - Fondo Personale Dipendente" value={fad.stableTotal} />
          <SummaryRow label="Risorse Variabili - Fondo Personale Dipendente" value={fad.variableTotal} />
          <SummaryRow label="Fondo Dipendenti - Risorse Soggette Art. 23" value={fad.subject} />
          <SummaryRow label="Fondo Dipendenti - Risorse Escluse Art. 23" value={fad.excluded} />
          {fad.status !== 'VALID' && <div role="status" data-testid="fad-unresolved" className="p-3 rounded-[6px] bg-amber-50 border border-amber-200 space-y-2 text-sm text-amber-900">
            <strong>Totale del Fondo {fad.status === 'INVALID' ? 'non valido' : 'non determinabile'}.</strong>
            {fad.verifiedTotal !== null && <>
              <SummaryRow label="Subtotale verificato Fondo Dipendenti" value={fad.verifiedTotal} />
              <SummaryRow label="Subtotale verificato Stabili" value={detail.verifiedStableTotal} />
              <SummaryRow label="Subtotale verificato Variabili" value={detail.verifiedVariableTotal} />
              <SummaryRow label="Subtotale verificato Soggette Art. 23" value={fad.verifiedSubject} />
              <SummaryRow label="Subtotale verificato Escluse Art. 23" value={fad.verifiedExcluded} />
            </>}
            {detail.missingPrerequisites.map(item => <p key={item}>{fundMessage(item)}</p>)}
          </div>}
          <SummaryRow label="Totale Risorse - Fondo Elevate Qualificazioni" value={fondi.eq.summary.totaleFondo} />
          <SummaryRow label="Totale Risorse - Risorse Segretario Comunale" value={fondi.segretario.summary.totaleFondo} />
          {fundData.annualData.hasDirigenza && (
            <SummaryRow label="Totale Risorse - Fondo Dirigenza" value={fondi.dirigenza?.summary.totaleFondo} />
          )}
          <div className="pt-3 mt-3 border-t border-slate-200">
            <SummaryRow label={fad.status === 'VALID' ? "TOTALE COMPLESSIVO RISORSE DISPONIBILI (DA TUTTI I FONDI)" : "SUBTOTALE VERIFICATO RISORSE (DA TUTTI I FONDI)"} value={allFundsVerifiedTotal} isGrandTotal />
          </div>
        </div>
      </Card>

      <Card title="Verifica Limite Art. 23 D.Lgs. 75/2017 (Fondo 2016)">
        <div className="space-y-2 text-sm text-slate-800">
          <p><strong>Limite Effettivo Fondo 2016 (modificato):</strong>
            <strong className="ml-1.5 text-base fp-tabular">{art23View.formattedLimit}</strong>
          </p>
          <hr className="my-3 border-slate-200" />
          <p><strong>{art23.review2027 && !art23View.ready ? 'Subtotale delle risorse documentate' : 'Somma delle risorse soggette al limite'}</strong> <span className="fp-tabular font-semibold">{art23.review2027 ? art23View.formattedCurrent : formatCurrency(art23.valoreSoggetto)}</span></p>

          {art23.review2027 ? <p role="status" data-testid="fund-details-art23-2027" className="p-3 rounded-[6px] bg-[#F8F9FA] border border-slate-200 fp-tabular">
            {art23View.label}. {art23View.isOverLimit ? 'Eccedenza' : 'Margine'} {art23View.formattedGap}.
          </p> : !art23View.ready ? <p role="status" className="p-3 rounded-[6px] bg-amber-50 border border-amber-200 text-amber-900">Verifica Art. 23: {art23View.label}. Completare i prerequisiti.</p> : !art23View.isCompliant ? (
            <div className="p-4 mt-3 bg-[#FEF2F2] border border-[#FECACA] rounded-[8px]">
              <div className="flex justify-between items-center text-[#991B1B]">
                <strong className="text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Superamento Limite 2016:
                </strong>
                <strong className="text-base fp-tabular">
                  {formatCurrency(Math.abs(art23.delta))}
                </strong>
              </div>
              <p className="text-sm text-[#991B1B] mt-2">
                È necessario applicare una riduzione di pari importo su uno o più fondi per rispettare il vincolo (es. tramite i campi "Eventuale decurtazione annuale...").
              </p>
            </div>
          ) : (
            <div className="p-3 mt-3 bg-emerald-50 border border-emerald-200 rounded-[8px] text-emerald-900 font-semibold text-center fp-tabular">
              Nessun superamento del limite 2016 rilevato (Capienza residua: {formatCurrency(art23.delta)}).
            </div>
          )}

          <p className="text-xs text-slate-500 mt-2">
            Nota: L'adeguamento per variazione personale modifica il tetto di spesa. La somma delle risorse soggette al limite viene calcolata prima di applicare le decurtazioni manuali nei singoli fondi.
          </p>
        </div>
      </Card>

      <Card
        title={`Dettaglio Costituzione Fondo Accessorio Personale Dipendente (Anno ${metadata.annoRiferimento})`}
        isCollapsible={true}
        defaultCollapsed={true}
      >
        <p className="text-sm text-slate-600 mb-4">Riepilogo analitico delle voci che concorrono alla formazione del fondo dipendenti.</p>

        {Object.entries(fad.sections).map(([key, section]) => (
          <div key={key} className="mb-6 last:mb-0">
            <div className="flex justify-between items-center border-b border-slate-200 pb-2 mb-2">
                <h4 className="text-sm font-semibold text-slate-800">{section.title}</h4>
                <span className="font-bold text-[#C8102E] fp-tabular">{!fad.canonicalAvailable ? 'Non disponibile' : `${fad.status !== 'VALID' ? 'Subtotale verificato: ' : ''}${formatCurrency(section.total)}`}</span>
            </div>
            {detail.rows.filter(row => key === 'stabili' ? row.component === 'STABLE' :
              row.component === 'VARIABLE' && row.art23Treatment === (key === 'vs_soggette' ? 'SUBJECT' : key === 'vn_non_soggette' ? 'EXCLUDED' : 'UNDETERMINED'))
              .map(row => <div key={row.id} data-semantic-id={row.id} className="py-2 border-b border-slate-100 text-sm">
                <div className="flex justify-between gap-3"><span className="text-slate-900">{row.description}</span>
                  <strong className="fp-tabular">{row.signedAmount === null ? 'Non determinabile' : formatCurrency(row.signedAmount)}</strong></div>
                <p className="text-xs text-slate-500 fp-tabular">{fundLabel(row.source)} · {fundLabel(row.art23Treatment)} · {row.normativeRef}
                  {row.originYear != null && ` · Origine ${row.originYear}`} · {fundLabel(row.status)}</p>
                {row.reason && <p className="text-xs text-slate-600 mt-0.5">{fundMessage(row.reason)}</p>}
              </div>)}
          </div>
        ))}
      </Card>
    </div>
  );
};
