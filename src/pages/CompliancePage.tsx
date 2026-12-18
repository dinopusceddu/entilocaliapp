import { documentReminder } from '../domain/documentReferences2027';
// pages/CompliancePage.tsx
import React from 'react';
import { AlertCircle, AlertTriangle, Info } from 'lucide-react';
import { useAppContext } from '../contexts/AppContext';
import { Card } from '../components/shared/Card';
import { TEXTS_UI } from '../constants';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import { Button } from '../components/shared/Button';
import { ComplianceCheck } from '../domain';
import { getModuleById } from '../application/registry/moduleRegistry';
import { ProvenancePanel } from '../components/shared/ProvenancePanel';

const getIconForGravita = (gravita: 'info' | 'warning' | 'error'): React.ReactNode => {
  if (gravita === 'error') return <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />;
  if (gravita === 'warning') return <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} />;
  return <Info className="w-4 h-4 shrink-0" strokeWidth={1.75} />;
};

const getStylesForGravita = (gravita: 'info' | 'warning' | 'error'): { card: string; title: string; iconText: string } => {
  if (gravita === 'error') return {
    card: 'bg-[#FEF2F2] border-[#FECACA]',
    title: 'text-[#991B1B]',
    iconText: 'text-[#991B1B]'
  };
  if (gravita === 'warning') return {
    card: 'bg-amber-50 border-amber-200',
    title: 'text-amber-900',
    iconText: 'text-amber-700'
  };
  return {
    card: 'bg-[#F8F9FA] border-slate-200',
    title: 'text-slate-900',
    iconText: 'text-slate-600'
  };
};

export const CompliancePage: React.FC = () => {
  const { state, setScopeAndTab } = useAppContext();
  const { complianceChecks, isLoading } = state;
  const reminder = state.fundData && documentReminder(state.fundData);
  const warning = reminder && (
    <div role="status" className="rounded-[8px] border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900 flex items-center gap-2">
      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" strokeWidth={1.75} />
      <span>{reminder}</span>
    </div>
  );
  const isClosed = state.fundData?.metadata?.snapshotStatus === 'CLOSED';

  const handleRelatedPageNavigation = (relatedPage: string) => {
    const targetModule = getModuleById(relatedPage);

    if (!targetModule) {
      console.warn(
        `Modulo relatedPage non trovato nel registry: ${relatedPage}`
      );
      return;
    }

    setScopeAndTab(targetModule.scope, targetModule.id);
  };

  if (isLoading && (!complianceChecks || complianceChecks.length === 0)) {
    return <LoadingSpinner text="Caricamento controlli di conformità..." />;
  }

  if (!complianceChecks || complianceChecks.length === 0) {
    return (
      <div className="space-y-4">
        {warning}
        <ProvenancePanel result={state.calculationResult} data={state.fundData} context={{ entity: state.currentEntity, currentUser: state.currentUser }} />
        <Card title="Controllo dei limiti">
          <p className="text-[13.5px] text-slate-700">{TEXTS_UI.noDataAvailable} Nessun controllo di conformità eseguito o dati non disponibili. Effettuare il calcolo del fondo.</p>
        </Card>
      </div>
    );
  }

  const groupedChecks = complianceChecks.filter(c => c.gruppo);
  const generalChecks = complianceChecks.filter(c => !c.gruppo);

  const criticalIssues = generalChecks.filter(c => c.gravita === 'error');
  const warnings = generalChecks.filter(c => c.gravita === 'warning');
  const infos = generalChecks.filter(c => c.gravita === 'info');

  const totalErrors = complianceChecks.filter(c => c.gravita === 'error').length;
  const totalWarnings = complianceChecks.filter(c => c.gravita === 'warning').length;
  const totalInfos = complianceChecks.filter(c => c.gravita === 'info').length;

  const groupNames = Array.from(new Set(groupedChecks.map(c => c.gruppo)));

  const renderCheck = (check: ComplianceCheck) => (
    <div key={check.id} className={`p-3.5 mb-3 last:mb-0 border rounded-[8px] ${getStylesForGravita(check.gravita).card}`}>
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 ${getStylesForGravita(check.gravita).iconText}`}>
          {getIconForGravita(check.gravita)}
        </span>
        <div className="flex-1 min-w-0">
          <h5 className={`text-[13.5px] font-semibold ${getStylesForGravita(check.gravita).title}`}>
            {check.descrizione}
          </h5>
          <p className="text-[13px] text-slate-800 mt-0.5">{check.messaggio}</p>
          <p className="text-xs text-slate-600 mt-1.5 fp-tabular">
            Valore: {check.valoreAttuale ?? TEXTS_UI.notApplicable} {check.limite ? `(Limite: ${check.limite})` : ''} - Rif: {check.riferimentoNormativo}
          </p>
          {check.relatedPage && check.gravita !== 'info' && !isClosed && (
            <div className="mt-2">
                <Button
                    variant="link"
                    size="sm"
                    className="p-0 h-auto text-xs text-[#C8102E] hover:text-[#9E0B22]"
                    onClick={() => handleRelatedPageNavigation(check.relatedPage!)}
                >
                    Vai alla correzione →
                </Button>
            </div>
          )}
          {check.relatedPage && check.gravita !== 'info' && isClosed && (
            <p className="mt-2 text-xs font-medium text-slate-600">
              Correzione non disponibile per l’annualità chiusa; il controllo resta consultabile.
            </p>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">Controllo dei limiti</h2>
        <p className="text-[13px] text-slate-600 mt-0.5">
          Esiti di conformità normativa, verifiche sui tetti e controlli operativi della pratica.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-[8px] border border-slate-200 bg-white p-3.5">
        <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#991B1B]">Criticità bloccanti</p>
          <p className="text-lg font-bold text-[#991B1B] mt-0.5 fp-tabular">{totalErrors}</p>
        </div>
        <div className="rounded-[6px] border border-amber-200 bg-amber-50 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-900">Avvisi da verificare</p>
          <p className="text-lg font-bold text-amber-900 mt-0.5 fp-tabular">{totalWarnings}</p>
        </div>
        <div className="rounded-[6px] border border-slate-200 bg-[#F8F9FA] px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">Informazioni</p>
          <p className="text-lg font-bold text-slate-900 mt-0.5 fp-tabular">{totalInfos}</p>
        </div>
      </div>

      {warning}
      <ProvenancePanel result={state.calculationResult} data={state.fundData} context={{ entity: state.currentEntity, currentUser: state.currentUser }} />

      {groupNames.map(groupName => {
        const checksForGroup = groupedChecks.filter(c => c.gruppo === groupName);
        return (
          <Card key={groupName} title={groupName} className="border-l-[3px] border-l-slate-400">
            {checksForGroup.map(renderCheck)}
          </Card>
        );
      })}

      {(criticalIssues.length > 0) && (
        <Card title="Criticità Rilevate (Generali)" className="border-l-[3px] border-l-[#991B1B]">
            {criticalIssues.map(renderCheck)}
        </Card>
      )}

      {(warnings.length > 0) && (
        <Card title="Avvisi da Verificare (Generali)" className="border-l-[3px] border-l-amber-500">
            {warnings.map(renderCheck)}
        </Card>
      )}

      {(infos.length > 0) && (
        <Card title="Informazioni (Generali)" className="border-l-[3px] border-l-slate-400">
            {infos.map(renderCheck)}
        </Card>
      )}
    </div>
  );
};
