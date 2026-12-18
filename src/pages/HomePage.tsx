import { presentArt23Verification } from '../domain/art23Verification';
// src/pages/HomePage.tsx
import React, { useEffect } from 'react';
import { useAppContext } from '../contexts/AppContext.tsx';
import { Button } from '../components/shared/Button.tsx';
import { NavigationScope } from '../types.ts';
import { TEXTS_UI } from '../constants.ts';
import { FundAllocationChart } from '../components/dashboard/FundAllocationChart.tsx';
import { ContractedResourcesChart } from '../components/dashboard/ContractedResourcesChart.tsx';
import { ComplianceStatusWidget } from '../components/dashboard/ComplianceStatusWidget.tsx';
import { HomePageSkeleton } from '../components/dashboard/HomePageSkeleton.tsx';
import { Alert } from '../components/shared/Alert.tsx';
import { validateFundData } from '../logic/index.ts';
import { Card } from '../components/shared/Card.tsx';
import { formatCurrency } from '../utils/formatters.ts';

// Fields belonging to the "Dati Costituzione Fondo" page
const DATA_ENTRY_FIELDS = [
  'fundData.annualData.denominazioneEnte',
  'fundData.annualData.tipologiaEnte',
  'fundData.annualData.hasDirigenza',
  'fundData.historicalData.fondoSalarioAccessorioPersonaleNonDirEQ2016',
  'fundData.annualData.numeroAbitanti',
  'fundData.historicalData.fondoPersonaleNonDirEQ2018_Art23',
];

const FIELD_LABELS: Record<string, string> = {
  'fundData.annualData.denominazioneEnte': 'Denominazione Ente',
  'fundData.annualData.tipologiaEnte': 'Tipologia Ente',
  'fundData.annualData.hasDirigenza': 'Indicazione presenza Dirigenza',
  'fundData.historicalData.fondoSalarioAccessorioPersonaleNonDirEQ2016': 'Fondo Salario Accessorio Personale 2016',
  'fundData.annualData.numeroAbitanti': 'Numero Abitanti (per Comuni/Province)',
  'fundData.historicalData.fondoPersonaleNonDirEQ2018_Art23': 'Fondo Personale 2018 (per calcolo Art. 23)',
};

const RequiredFieldsNotice: React.FC = () => {
  const { state, setScopeAndTab } = useAppContext();
  const validationErrors = validateFundData(state.fundData);

  const missingFields = Object.keys(validationErrors)
    .filter(key => DATA_ENTRY_FIELDS.includes(key))
    .map(key => ({
      key,
      label: FIELD_LABELS[key] || key,
      message: validationErrors[key]
    }));

  if (missingFields.length === 0) return null;

  const totalFields = DATA_ENTRY_FIELDS.length;
  const compiledFields = totalFields - missingFields.length;
  const progressPct = Math.round((compiledFields / totalFields) * 100);

  const goToDataEntry = () => {
    setScopeAndTab(NavigationScope.DASHBOARD, 'wizard2026Preview');
  };

  return (
    <Card title="Completa i dati per iniziare" className="border-l-4 border-amber-400">
      {/* Progress bar */}
      <div className="mb-4">
        <div className="flex justify-between text-sm text-[#5f5252] mb-1">
          <span>Completamento dati obbligatori</span>
          <span className="font-semibold">{compiledFields}/{totalFields} ({progressPct}%)</span>
        </div>
        <div className="w-full bg-[#f3e7e8] rounded-full h-3 overflow-hidden">
          <div
            className="h-3 rounded-full transition-all duration-500"
            style={{
              width: `${progressPct}%`,
              background: progressPct === 100 ? '#16a34a' : progressPct >= 50 ? '#f59e0b' : '#c02128'
            }}
          />
        </div>
      </div>
      <p className="text-sm text-[#5f5252] mb-4">
        Per poter effettuare il calcolo del fondo, è necessario compilare i seguenti campi obbligatori nella pagina "Dati Costituzione Fondo":
      </p>
      <ul className="list-disc list-inside space-y-2 text-[#1b0e0e] mb-6">
        {missingFields.map(field => (
          <li key={field.key}>
            <strong>{field.label}:</strong> <span className="text-[#5f5252]">{field.message}</span>
          </li>
        ))}
      </ul>
      <Button onClick={goToDataEntry}>
        Apri Configurazione Fondo 2026
      </Button>
    </Card>
  );
};

// --- Sub-fund KPI Card ---
interface SubFundKpiProps {
  label: string;
  stabile?: number;
  variabile?: number;
  totale?: number;
  colorAccent: string;
  icon: string;
  visible?: boolean;
}

const SubFundKpiCard: React.FC<SubFundKpiProps> = ({ label, stabile, variabile, totale, colorAccent, icon, visible = true }) => {
  if (!visible) return null;
  return (
    <div className={`rounded-xl border-l-4 p-4 bg-white shadow-sm hover:shadow-md transition-shadow`} style={{ borderLeftColor: colorAccent }}>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-2xl">{icon}</span>
        <h4 className="font-semibold text-[#1b0e0e] text-sm leading-tight">{label}</h4>
      </div>
      <p className="text-xl font-bold text-[#1b0e0e] mb-2">{formatCurrency(totale)}</p>
      <div className="flex gap-4 text-xs text-[#5f5252]">
        <span>Stabile: <span className="font-medium text-[#1b0e0e]">{formatCurrency(stabile)}</span></span>
        <span>Variabile: <span className="font-medium text-[#1b0e0e]">{formatCurrency(variabile)}</span></span>
      </div>
    </div>
  );
};

// --- Limit Art.23 Widget (horizontal, full-width) ---
const LimiteArt23Widget: React.FC = () => {
  const { state } = useAppContext();
  const { calculationResult } = state;
  if (!calculationResult) return null;

  const art23 = calculationResult.compliance.art23c2;
  const art23View = presentArt23Verification(calculationResult);
  if (!art23View.ready) return <div role="status" className="rounded-xl p-5 border bg-amber-50">
    Verifica Art. 23: {art23View.label}. Completare i prerequisiti del confronto.
    {art23.review2027 && <p>Limite applicabile {art23View.formattedLimit} · Subtotale documentato {art23View.formattedCurrent}</p>}
  </div>;
  const limite = art23.limite;
  const risorse = art23.valoreSoggetto;
  const superamento = !art23.isCompliant ? Math.abs(art23.delta) : 0;
  const isOverLimit = !art23.isCompliant;
  const pct = limite > 0 ? Math.min(100, (risorse / limite) * 100) : 0;

  return (
    <div className={`rounded-xl p-5 border ${isOverLimit ? 'bg-[#fef2f2] border-[#fecaca]' : 'bg-[#f0fdf4] border-[#bbf7d0]'}`}>
      <div className="flex flex-wrap items-center gap-4 justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="text-2xl">{isOverLimit ? '🔴' : '🟢'}</span>
          <div>
            <p className="text-xs text-[#5f5252]">Rif. Art. 23 c.2 D.Lgs. 75/2017</p>
            <p className={`font-bold text-sm ${isOverLimit ? 'text-[#991b1b]' : 'text-[#166534]'}`}>
              {art23.review2027 ? art23View.label : isOverLimit ? 'Superamento del limite rilevato' : 'Fondo nei limiti di legge'}
            </p>
          </div>
        </div>
        {isOverLimit && (
          <div className="text-right">
            <p className="text-xs text-[#5f5252]">Importo superamento</p>
            <p className="font-bold text-lg text-[#991b1b]">{formatCurrency(superamento)}</p>
          </div>
        )}
      </div>

      {/* Progress bar */}
      <div className="mb-4">
        <div className="flex justify-between text-xs mb-1">
          <span className="text-[#5f5252]">Risorse soggette al limite / Limite 2016 modificato</span>
          <span className={`font-bold ${isOverLimit ? 'text-[#991b1b]' : 'text-[#166534]'}`}>{pct.toFixed(1)}%</span>
        </div>
        <div className="w-full bg-[#e5e7eb] rounded-full h-3 overflow-hidden">
          <div
            className={`h-3 rounded-full transition-all duration-700 ${isOverLimit ? 'bg-[#c02128]' : 'bg-[#16a34a]'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 text-sm">
        <div>
          <p className="text-xs text-[#5f5252] mb-1">Risorse soggette (totale fondi)</p>
          <p className="font-bold text-[#1b0e0e] text-base">{formatCurrency(risorse)}</p>
        </div>
        <div>
          <p className="text-xs text-[#5f5252] mb-1">Limite 2016 modificato (Art. 23)</p>
          <p className="font-bold text-[#1b0e0e] text-base">{formatCurrency(limite)}</p>
        </div>
        <div>
          <p className="text-xs text-[#5f5252] mb-1">Margine disponibile</p>
          <p className={`font-bold text-base ${isOverLimit ? 'text-[#991b1b]' : 'text-[#166534]'}`}>
            {isOverLimit ? `– ${formatCurrency(superamento)}` : formatCurrency(limite - risorse)}
          </p>
        </div>
      </div>
    </div>
  );
};

export const HomePage: React.FC = () => {
  const { state, performLocalCalculation, performFundCalculation } = useAppContext();
  const { calculationResult, complianceChecks, fundData, isLoading, error } = state;
  const { denominazioneEnte, annoRiferimento } = fundData.annualData;

  const validationErrors = validateFundData(fundData);
  const missingRequiredCount = Object.keys(validationErrors).filter(k => DATA_ENTRY_FIELDS.includes(k)).length;
  const dataReady = missingRequiredCount === 0;

  // Auto-calculate logic (sola lettura context React locale, no Supabase)
  useEffect(() => {
    if (!calculationResult && dataReady && !isLoading) {
      const timer = setTimeout(() => {
        performLocalCalculation();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [calculationResult, dataReady, isLoading, performLocalCalculation]);

  const isDataAvailable = !!calculationResult;
  const lastCalcTime = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

  const complianceErrors = complianceChecks.filter(c => c.gravita === 'error').length;
  const complianceWarnings = complianceChecks.filter(c => c.gravita === 'warning').length;

  let statusBadge = { text: 'Dati non calcolati', color: '#5f5252', bg: '#f3f4f6' };
  if (isLoading) statusBadge = { text: 'Calcolo in corso…', color: '#92400e', bg: '#fef3c7' };
  else if (isDataAvailable && complianceErrors > 0) statusBadge = { text: `${complianceErrors} criticità rilevate`, color: '#991b1b', bg: '#fee2e2' };
  else if (isDataAvailable && complianceWarnings > 0) statusBadge = { text: `${complianceWarnings} avvisi da verificare`, color: '#92400e', bg: '#fef3c7' };
  else if (isDataAvailable) statusBadge = { text: 'Calcolo aggiornato', color: '#166534', bg: '#dcfce7' };

  const hasDirigenza = fundData.annualData.hasDirigenza;

  const renderContent = () => {
    if (isLoading) {
      return <HomePageSkeleton />;
    }

    if (!isDataAvailable) {
      return <RequiredFieldsNotice />;
    }

    const { fondi } = calculationResult;

    return (
      <div className="grid grid-cols-1 gap-8">
        {/* Sub-fund KPI Grid */}
        <div>
          <h3 className="text-[#1b0e0e] font-semibold text-base mb-4">Dettaglio per Fondo</h3>
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${hasDirigenza ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-4`}>
            <SubFundKpiCard
              label="Fondo Personale Dipendente"
              icon="👥"
              colorAccent="#c02128"
              stabile={fondi.dipendente.summary.totaleStabile}
              variabile={fondi.dipendente.summary.totaleVariabile}
              totale={fondi.dipendente.summary.totaleFondo}
            />
            <SubFundKpiCard
              label="Fondo Elevate Qualificazioni (EQ)"
              icon="🎓"
              colorAccent="#7c3aed"
              stabile={fondi.eq.summary.totaleStabile}
              variabile={fondi.eq.summary.totaleVariabile}
              totale={fondi.eq.summary.totaleFondo}
            />
            <SubFundKpiCard
              label="Segretario Comunale"
              icon="⚖️"
              colorAccent="#0369a1"
              stabile={fondi.segretario.summary.totaleStabile}
              variabile={fondi.segretario.summary.totaleVariabile}
              totale={fondi.segretario.summary.totaleFondo}
            />
            {hasDirigenza && fondi.dirigenza && (
              <SubFundKpiCard
                label="Fondo Dirigenza"
                icon="🏛️"
                colorAccent="#b45309"
                stabile={fondi.dirigenza.summary.totaleStabile}
                variabile={fondi.dirigenza.summary.totaleVariabile}
                totale={fondi.dirigenza.summary.totaleFondo}
              />
            )}
          </div>
        </div>

        {/* Charts row: 2 equal columns */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <FundAllocationChart />
          <ContractedResourcesChart />
        </div>

        {/* Limite Art.23 widget: full-width card */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white shadow-sm p-6">
          <h3 className="font-semibold text-[#1b0e0e] text-base mb-4">Verifica Limite Normativo del Fondo</h3>
          <LimiteArt23Widget />
        </div>

        <ComplianceStatusWidget complianceChecks={complianceChecks} />
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#1b0e0e] to-[#c02128] p-6 text-white shadow-lg">
        <div className="flex flex-wrap justify-between items-start gap-4">
          <div className="flex-1">
            <p className="text-sm text-red-200 uppercase tracking-widest font-medium mb-1">
              Panoramica Fondo Salario Accessorio
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold leading-tight">
              {denominazioneEnte || 'Ente non specificato'}
            </h2>
            <p className="text-red-100 mt-1 text-sm">
              Anno di riferimento: <span className="font-semibold text-white">{annoRiferimento}</span>
              {isDataAvailable && (
                <span className="ml-3 text-red-200">· Ultimo calcolo: {lastCalcTime}</span>
              )}
            </p>
          </div>
          <div className="flex flex-col items-end gap-3">
            {/* Status Badge */}
            <span
              className="px-3 py-1 rounded-full text-xs font-semibold"
              style={{ color: statusBadge.color, backgroundColor: statusBadge.bg }}
            >
              {statusBadge.text}
            </span>
            {/* Refresh Button */}
            <Button
              onClick={performFundCalculation}
              isLoading={isLoading}
              disabled={isLoading}
              variant="secondary"
              size="sm"
            >
              {isLoading ? TEXTS_UI.calculating : '↻ Aggiorna Calcoli'}
            </Button>
          </div>
        </div>
        {/* Total Fund highlight */}
        {isDataAvailable && calculationResult && (
          <div className="mt-5 pt-4 border-t border-red-400/30 flex flex-wrap gap-6">
            <div>
              <p className="text-xs text-red-200 uppercase tracking-wide">Totale Fondo {annoRiferimento}</p>
              <p className="text-2xl font-bold">{formatCurrency(calculationResult.totals.totaleFondo)}</p>
            </div>
            <div>
              <p className="text-xs text-red-200 uppercase tracking-wide">Parte Stabile (Dip.)</p>
              <p className="text-xl font-semibold">{formatCurrency(calculationResult.fondi.dipendente.summary.totaleStabile)}</p>
            </div>
            <div>
              <p className="text-xs text-red-200 uppercase tracking-wide">Parte Variabile (Dip.)</p>
              <p className="text-xl font-semibold">{formatCurrency(calculationResult.fondi.dipendente.summary.totaleVariabile)}</p>
            </div>
          </div>
        )}
      </div>

      {error && isDataAvailable && !isLoading && (
        <Alert type="error" title="Errore durante l'aggiornamento" message={error} />
      )}

      {renderContent()}
    </div>
  );
};
