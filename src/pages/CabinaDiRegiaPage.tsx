import { fundMessage } from '../domain/fundMessages';
import { appPath } from '../utils/appPaths';
import React, { useEffect, useMemo } from 'react';
import { presentArt23Verification } from '../domain/art23Verification';
import { returnToArt23 } from '../components/art23Navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  Landmark,
  Layers,
  Lock,
  PieChart,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useAppContext } from '../contexts/AppContext';
import {
  AnnualSnapshotStatus,
  NavigationScope,
  projectFundDocument,
  type FundData,
} from '../domain';
import {
  resolveCabinaViewModel,
  type CabinaOperationalViewModel,
} from '../logic/cabina/resolveCabinaViewModel';
import type { CabinaIssue } from '../logic/cabina/resolveChecklist';
import type { OperationalStatus } from '../logic/cabina/resolveOperationalStatus';
import {
  getModuleAccessInfo,
  getModuleById,
  type AppModule,
} from '../application/registry/moduleRegistry';
import { resolveAllocation2027 } from '../logic/distribution/allocation2027';
import { formatCurrency } from '../utils/formatters';
import { FundWorkbook2027Panel } from '../components/FundWorkbook2027Panel';

type StatusPresentation = {
  label: string;
  phaseNumber: number;
  phaseName: string;
  description: string;
};

const STATUS_PRESENTATION: Record<OperationalStatus, StatusPresentation> = {
  NOT_STARTED: {
    label: 'Da iniziare',
    phaseNumber: 1,
    phaseName: 'Raccolta dati',
    description: 'Avvia la raccolta dei dati necessari alla costituzione del Fondo.',
  },
  TO_COMPLETE: {
    label: 'Da completare',
    phaseNumber: 2,
    phaseName: 'Costituzione',
    description: 'Completa i prerequisiti necessari a determinare il Fondo.',
  },
  BLOCKED: {
    label: 'Bloccato',
    phaseNumber: 3,
    phaseName: 'Verifica',
    description: 'Esamina le criticità bloccanti prima di procedere.',
  },
  CONSTITUTION_VERIFIED: {
    label: 'Costituzione verificata',
    phaseNumber: 4,
    phaseName: 'Distribuzione',
    description: 'Il Fondo è determinato: puoi iniziare la distribuzione.',
  },
  DISTRIBUTION_IN_PROGRESS: {
    label: 'Distribuzione in corso',
    phaseNumber: 4,
    phaseName: 'Distribuzione',
    description: 'Riprendi il lavoro di distribuzione già presente.',
  },
  CLOSED: {
    label: 'Chiuso',
    phaseNumber: 5,
    phaseName: 'Annualità chiusa',
    description: 'Consulta i dati consolidati in modalità di sola lettura.',
  },
};

const CONSTITUTION_LABELS: Record<
  CabinaOperationalViewModel['constitution']['canonicalStatus'],
  string
> = {
  NOT_STARTED: 'Da iniziare',
  UNDETERMINED: 'Da completare',
  INVALID: 'Da verificare',
  VALID: 'Verificata',
};

const ISSUE_SEVERITY_ORDER: CabinaIssue['severity'][] = [
  'BLOCKING',
  'MISSING_PREREQUISITE',
  'WARNING',
];

const ISSUE_PRESENTATION: Record<
  CabinaIssue['severity'],
  { label: string; tone: 'red' | 'orange' | 'amber' }
> = {
  BLOCKING: { label: 'Bloccante', tone: 'red' },
  MISSING_PREREQUISITE: { label: 'Prerequisito mancante', tone: 'orange' },
  WARNING: { label: 'Avvertenza', tone: 'amber' },
};

const CLOSED_CONSULTATIVE_TARGETS = new Set(['fundDetails', 'distribuzioneRisorse', 'ccdi2027']);

function buildIssueRows(issues: readonly CabinaIssue[]) {
  const occurrences = new Map<string, number>();
  return ISSUE_SEVERITY_ORDER.flatMap(severity =>
    issues
      .filter(issue => issue.severity === severity)
      .map(issue => {
        const identity = issue.code
          ? `code:${issue.code}`
          : `content:${issue.severity}\u0000${fundMessage(issue.message)}\u0000${fundMessage(issue.userMessage)}\u0000${issue.target ?? ''}`;
        const occurrence = occurrences.get(identity) ?? 0;
        occurrences.set(identity, occurrence + 1);
        return { issue, key: `${identity}\u0000${occurrence}` };
      })
  );
}

type TargetAvailability = {
  targetModule?: AppModule;
  canNavigate: boolean;
  reason?: string;
};

export const CabinaDiRegiaPage: React.FC = () => {
  const { state, setScopeAndTab, performLocalCalculation, isYearSwitching } = useAppContext();
  const {
    currentEntity,
    currentYear,
    entities,
    currentUser,
    fundData,
    calculationResult,
    complianceChecks,
    isLoading,
  } = state;
  const [showMobilePipeline, setShowMobilePipeline] = React.useState(false);
  const lastAutoCalculationAttempt = React.useRef<{
    entityId: string;
    year: number;
    fundData: FundData;
  } | null>(null);
  const snapshotStatus = fundData.metadata?.snapshotStatus as AnnualSnapshotStatus | undefined;

  useEffect(() => {
    if (
      (calculationResult && (currentYear !== 2027 || calculationResult.compliance.art23c2.status !== 'STALE'))
      || !currentEntity
      || !currentYear
      || isLoading
      || isYearSwitching
      || snapshotStatus === AnnualSnapshotStatus.CLOSED
    ) {
      return;
    }

    const previousAttempt = lastAutoCalculationAttempt.current;
    if (
      previousAttempt?.entityId === currentEntity.id
      && previousAttempt.year === currentYear
      && previousAttempt.fundData === fundData
    ) {
      return;
    }

    // Il reducer conserva il riferimento fundData per gli aggiornamenti non economici
    // (es. validationErrors) e lo sostituisce per modifiche dati e idratazioni.
    // Registriamo prima dell'invocazione per evitare reingressi, incluso StrictMode.
    lastAutoCalculationAttempt.current = {
      entityId: currentEntity.id,
      year: currentYear,
      fundData,
    };
    void performLocalCalculation();
  }, [
    calculationResult,
    currentEntity?.id,
    currentYear,
    fundData,
    isLoading,
    isYearSwitching,
    performLocalCalculation,
    snapshotStatus,
  ]);

  const wizardProgress = useMemo(() => {
    if (!currentUser?.id || !currentEntity?.id || !currentYear) {
      return { completed: 0, total: 8, hasData: false };
    }
    try {
      const key = `fl_wizard2026_draft_${currentUser.id}_${currentEntity.id}_${currentYear}`;
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          completed: parsed?.meta?.completedSteps?.length ?? 0,
          total: 8,
          hasData: true,
        };
      }
    } catch {
      // Il progresso del wizard è accessorio: un draft non leggibile non altera il read model.
    }
    return { completed: 0, total: 8, hasData: false };
  }, [currentUser?.id, currentEntity?.id, currentYear]);

  const documentProjection = useMemo(
    () =>
      calculationResult && currentEntity
        ? projectFundDocument(
            calculationResult,
            currentEntity.name,
            fundData.annualData.documentMetadata
          )
        : null,
    [calculationResult, currentEntity, fundData.annualData.documentMetadata]
  );

  const viewModel = useMemo(
    () =>
      resolveCabinaViewModel({
        snapshotStatus,
        calculationResult,
        distribuzioneRisorseData: fundData.distribuzioneRisorseData,
        hasAllocation2027: currentYear === 2027 && fundData.annualData.riparto2027?.rows?.some(row => row.proposed != null || row.agreed != null),
        complianceChecks,
        documentProjection,
        wizardProgressAccessory: wizardProgress,
      }),
    [
      snapshotStatus,
      calculationResult,
      fundData.distribuzioneRisorseData,
      fundData.annualData.riparto2027,
      currentYear,
      complianceChecks,
      documentProjection,
      wizardProgress,
    ]
  );

  const goToTab = (target: string) => {
    if (target === 'wizard2026Preview') {
      if (Number(currentYear) === 2027) {
        setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
        return;
      }
      window.history.pushState(null, '', appPath('/configurazione-fondo-preview/raccolta-dati'));
    }
    setScopeAndTab(NavigationScope.FONDO, target);
  };

  const startOpening2027 = currentYear === 2027 && fundData.annualData.aperturaFondo2027?.stableAmount == null
    && !fundData.annualData.risorseStabili2027 && !fundData.annualData.costituzione2027;
  const primaryAction = startOpening2027 && viewModel.primaryAction
    ? { label: 'Apri Parte stabile certificata 2026', target: 'fondoDipendenti' }
    : Number(currentYear) === 2027 && viewModel.primaryAction?.target === 'wizard2026Preview'
      ? { label: 'Apri costituzione del Fondo 2027', target: 'fondoDipendenti' }
      : viewModel.primaryAction;
  const goToPrimaryAction = () => {
    if (!primaryAction) return;
    if (startOpening2027 && currentEntity) returnToArt23(currentEntity.id + ':2027', 'apertura-stabile-2026');
    goToTab(primaryAction.target);
  };

  const goToRegisteredModule = (targetModule: AppModule) => {
    if (targetModule.id === 'wizard2026Preview') {
      if (Number(currentYear) === 2027) {
        void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
        return;
      }
      window.history.pushState(null, '', appPath('/configurazione-fondo-preview/raccolta-dati'));
    }
    void setScopeAndTab(targetModule.scope, targetModule.id);
  };

  if (isYearSwitching) {
    return (
      <div
        className="max-w-3xl mx-auto py-12 px-4 text-center text-slate-600 dark:text-slate-300"
        data-testid="cabina-year-switching"
      >
        Caricamento dell&apos;annualità in corso…
      </div>
    );
  }

  if (!currentEntity || entities.length === 0) {
    return (
      <div className="max-w-3xl mx-auto py-10 px-4 animate-fade-in text-center">
        <div className="bg-white rounded-[8px] p-8 border border-slate-200">
          <div className="size-12 rounded-[8px] bg-[#FDF2F4] border border-[#C8102E]/20 text-[#C8102E] flex items-center justify-center mx-auto mb-5">
            <Building2 className="size-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight mb-2">
            FONDO RISORSE DECENTRATE
          </h2>
          <p className="text-slate-600 text-sm max-w-md mx-auto mb-6">
            Inizia selezionando l&apos;ente e l&apos;annualità su cui vuoi lavorare per aprire la Cabina di regia.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={() => setScopeAndTab(NavigationScope.FONDO, 'fondiEnti')}
              className="w-full sm:w-auto px-5 py-2.5 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] text-white font-semibold text-sm transition-colors"
              data-testid="first-access-select-entity-btn"
            >
              Apri i Fondi degli enti →
            </button>
            <button
              onClick={() => setScopeAndTab(NavigationScope.DASHBOARD, 'dashboard')}
              className="w-full sm:w-auto px-5 py-2.5 rounded-[6px] bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors"
            >
              Torna alla Toolbox
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isClosed = viewModel.status === 'CLOSED';
  const statusPresentation = STATUS_PRESENTATION[viewModel.status];
  const blockingIssues = viewModel.issues.filter(issue => issue.severity === 'BLOCKING');
  const missingPrerequisites = viewModel.issues.filter(
    issue => issue.severity === 'MISSING_PREREQUISITE'
  );
  const warningIssues = viewModel.issues.filter(issue => issue.severity === 'WARNING');
  const issueRows = buildIssueRows(viewModel.issues);
  const nextIssue = blockingIssues[0] ?? missingPrerequisites[0] ?? warningIssues[0];
  const nextIssueIndex = issueRows.findIndex(({ issue }) => issue === nextIssue);
  const resolveTargetAvailability = (target?: string): TargetAvailability => {
    if (!target) {
      return {
        canNavigate: false,
        reason: 'Nessuna sezione specifica indicata.',
      };
    }

    const targetModule = getModuleById(target);
    if (!targetModule) {
      return {
        canNavigate: false,
        reason: 'La sezione indicata non è disponibile.',
      };
    }

    if (targetModule.isDisabled) {
      return {
        targetModule,
        canNavigate: false,
        reason: targetModule.disabledReason ?? 'La sezione è temporaneamente disabilitata.',
      };
    }

    const accessInfo = getModuleAccessInfo(targetModule, currentUser, {
      hasEntity: true,
      hasDirigenza: fundData.annualData.hasDirigenza === true,
    });
    if (!accessInfo.isAccessible || accessInfo.isDisabled) {
      return {
        targetModule,
        canNavigate: false,
        reason:
          accessInfo.disabledReason
          ?? 'La sezione non è accessibile nel contesto corrente.',
      };
    }

    if (isClosed && !CLOSED_CONSULTATIVE_TARGETS.has(targetModule.id)) {
      return {
        targetModule,
        canNavigate: false,
        reason: 'Consultazione non disponibile per questa destinazione nell’annualità chiusa.',
      };
    }

    return { targetModule, canNavigate: true };
  };
  const secondaryActionItems = viewModel.secondaryActions
    .filter(action => (
      action.label !== viewModel.primaryAction?.label
      || action.target !== viewModel.primaryAction?.target
    ))
    .map(action => ({
      action,
      availability: resolveTargetAvailability(action.target),
    }));
  const constitutionLabel = CONSTITUTION_LABELS[viewModel.constitution.canonicalStatus];
  const distributionLabel =
    viewModel.distribution.status === 'IN_PROGRESS' ? 'In lavorazione' : 'Da iniziare';
  const documentLabel =
    viewModel.documents.exportReadiness === 'DOCUMENT_FINAL_READY'
      ? 'Pronti per export finale'
      : 'Bozza';
  const totaleEQ = calculationResult?.fondi?.eq?.summary?.totaleFondo ?? 0;
  const totaleSegretario = calculationResult?.fondi?.segretario?.summary?.totaleFondo ?? 0;
  const totaleDirigenza = calculationResult?.fondi?.dirigenza?.summary?.totaleFondo ?? 0;
  const art23 = presentArt23Verification(calculationResult);
  const allocation = currentYear === 2027 && fundData.annualData.costituzione2027
    ? resolveAllocation2027(fundData, calculationResult) : undefined;
  const available2027 = allocation?.uses;

  if (viewModel.status === 'NOT_STARTED') {
    return (
      <div className="max-w-4xl mx-auto py-8 px-4 animate-fade-in" data-testid="cabina-not-started">
        <div className="mb-8">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
            <span>{currentEntity.name}</span>
            <span>·</span>
            <span>Esercizio {currentYear}</span>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Fondo {currentYear}
          </h1>
          <p
            className="text-slate-600 dark:text-slate-400 text-sm mt-1"
            data-testid="cabina-operational-status"
          >
            {statusPresentation.label}. Avvia la raccolta guidata per predisporre il Fondo.
          </p>
        </div>
        <div className="bg-white rounded-[8px] p-6 border border-slate-200 border-l-4 border-l-[#C8102E]">
          <div className="size-10 rounded-[6px] bg-[#FDF2F4] border border-[#C8102E]/20 text-[#C8102E] flex items-center justify-center mb-4">
            <ClipboardCheck className="size-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-1.5">
            Raccolta guidata dei dati
          </h3>
          <p className="text-slate-600 text-sm leading-relaxed mb-5">
            Inserisci passo dopo passo le informazioni necessarie alla costituzione del Fondo.
          </p>
          {primaryAction && (
            <button
              onClick={goToPrimaryAction}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-5 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] text-white font-semibold text-sm transition-colors"
              data-testid="cabina-primary-cta"
            >
              <span>{primaryAction.label}</span>
              <ArrowRight className="size-4" />
            </button>
          )}
        </div>
      </div>
    );
  }

  const pipelineSteps = [
    {
      number: 1,
      title: 'Raccolta dati',
      subtitle: `${wizardProgress.completed}/${wizardProgress.total} sezioni`,
      label: wizardProgress.hasData ? 'In lavorazione' : 'Non avviata',
      target: 'wizard2026Preview',
      icon: ClipboardCheck,
      mutative: true,
    },
    {
      number: 2,
      title: 'Costituzione',
      subtitle: constitutionLabel,
      label: constitutionLabel,
      target: 'fondoDipendenti',
      icon: Landmark,
      mutative: true,
    },
    {
      number: 3,
      title: 'Verifica',
      subtitle: `${viewModel.issues.length} segnalazioni`,
      label:
        blockingIssues.length > 0
          ? 'Bloccante'
          : warningIssues.length > 0
            ? 'Attenzione'
            : 'Nessuna segnalazione',
      target: 'compliance',
      icon: ShieldAlert,
      mutative: false,
    },
    {
      number: 4,
      title: 'Distribuzione',
      subtitle: viewModel.distribution.hasExistingWork
        ? 'Lavoro esistente rilevato'
        : 'Nessun lavoro rilevato',
      label: distributionLabel,
      target: 'distribuzioneRisorse',
      icon: PieChart,
      mutative: true,
    },
    {
      number: 5,
      title: 'Documenti',
      subtitle: viewModel.documents.exportReadiness,
      label: documentLabel,
      target: 'reports',
      icon: FileSpreadsheet,
      mutative: false,
    },
  ];

  return (
    <div className="max-w-6xl mx-auto py-4 px-4 space-y-6" data-testid="cabina-di-regia-page">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1 fp-tabular">
            <span>{currentEntity.name}</span>
            <span>·</span>
            <span>Esercizio {currentYear}</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Cabina di regia
          </h1>
          <p className="text-slate-600 text-[13px] mt-0.5 fp-tabular">
            Stato complessivo e prossime attività · Fondo risorse decentrate {currentYear}
          </p>
        </div>
        <span
          data-testid="cabina-operational-status"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border text-xs font-semibold tracking-wider uppercase shrink-0 ${
            isClosed
              ? 'bg-slate-100 border-slate-300 text-slate-700'
              : viewModel.status === 'BLOCKED'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {isClosed && <Lock className="size-3.5" strokeWidth={1.75} />}
          {statusPresentation.label}
        </span>
      </div>

      {isClosed && (
        <div className="p-3.5 rounded-[8px] bg-[#F8F9FA] border border-slate-200 flex items-center gap-3 text-slate-700 text-[13px] font-medium">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          <div>
            <span className="font-semibold text-slate-900">Annualità chiusa.</span> I dati consolidati sono disponibili in sola lettura.
          </div>
        </div>
      )}

      {currentYear === 2027 && <FundWorkbook2027Panel />}

      {available2027 && <section data-testid="cabina-uses-2027" className="rounded-[8px] border border-slate-200 bg-white p-4 space-y-2 text-[13.5px] text-slate-900">
        <h2 className="font-semibold text-slate-900">Disponibilità del Fondo del comparto</h2>
        <p className="text-slate-700 fp-tabular">{available2027.issues.length ? 'Simulazione' : 'Disponibilità documentata'} · oneri fissi {formatCurrency(available2027.fixed)} ·
          {' '}disponibile per gli utilizzi {available2027.available == null ? 'Da acquisire' : formatCurrency(available2027.available)} ·
          {' '}da ripartire {available2027.free == null ? 'Da acquisire' : formatCurrency(available2027.free)}.</p>
        {allocation && fundData.annualData.riparto2027 && <p data-testid="cabina-allocation-2027" className="text-slate-700 fp-tabular">
          Riparto {allocation.simulation ? 'in simulazione' : '2027'} · proposto {formatCurrency(allocation.proposal.allocated / 100)} ·
          {' '}concordato {allocation.hasAgreement ? formatCurrency(allocation.agreed.allocated / 100) : 'Da acquisire'} ·
          {' '}liquidato {allocation.rows.some(row => row.paid != null) ? formatCurrency(allocation.paid / 100) : 'Da acquisire'}.
        </p>}
        <div className="flex flex-wrap gap-4 pt-1">
          <button type="button" className="text-[13px] font-semibold text-[#C8102E] hover:text-[#9E0B22] underline" onClick={() => goToTab('distribuzioneRisorse')}>Apri le risorse disponibili</button>
          <button type="button" className="text-[13px] font-semibold text-[#C8102E] hover:text-[#9E0B22] underline" onClick={() => goToTab('reports')}>Apri Documenti del Fondo 2027</button>
        </div>
      </section>}

      {currentYear === 2027 && <section className="rounded-lg border bg-white p-4 text-sm">
        <h3 className="font-bold">Contrattazione integrativa</h3>
        <p>{fundData.annualData.ccdi2027 ? 'Accordo ' + fundData.annualData.ccdi2027.active + ' · revisioni archiviate ' + (fundData.annualData.ccdi2027[fundData.annualData.ccdi2027.active]?.history.length ?? 0) : 'Predisponi il CCDI dopo aver salvato la proposta di riparto.'}</p>
        <button className="underline text-[#9E0B22]" onClick={() => goToTab('ccdi2027')}>{fundData.annualData.ccdi2027 ? 'Riprendi' : 'Apri'} il questionario</button>
      </section>}
      {currentYear === 2027 && <section data-testid="cabina-art23-2027" className="rounded-[8px] border border-slate-200 bg-white p-4 space-y-2 text-[13.5px] text-slate-900">
        <h2 className="font-semibold text-slate-900">Limite al trattamento accessorio</h2>
        <p className="text-slate-700 fp-tabular">{art23.outcome}{art23.forecast && ' · Previsionale'}</p>
        <p className="text-slate-700 fp-tabular">Limite applicabile {art23.formattedLimit} · {art23.isOverLimit ? 'Eccedenza' : 'Margine'} {art23.formattedGap}</p>
        <button type="button" className="text-[13px] font-semibold text-[#C8102E] hover:text-[#9E0B22] underline pt-1" onClick={() => {
          returnToArt23(currentEntity.id + ':2027');
          goToTab('fondoDipendenti');
        }}>Apri la verifica complessiva</button>
      </section>}

      <div className="hidden min-[1400px]:flex items-stretch justify-between bg-white rounded-[8px] border border-slate-200 p-2.5 gap-2">
        {pipelineSteps.map((step, index) => (
          <React.Fragment key={step.target}>
            <button
              onClick={() => goToTab(step.target)}
              disabled={isClosed && step.mutative}
              className="flex-1 flex flex-col justify-between p-2.5 rounded-[6px] hover:bg-[#F8F9FA] transition-colors text-left min-w-0 disabled:cursor-not-allowed disabled:opacity-60"
              data-testid={`pipeline-${step.target}`}
            >
              <div className="flex items-center gap-2 min-w-0 mb-1.5">
                <span className="size-6 rounded-[6px] bg-[#FDF2F4] border border-[#C8102E]/20 text-[#C8102E] font-bold text-xs flex items-center justify-center shrink-0 fp-tabular">
                  {step.number}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 whitespace-nowrap">{step.title}</p>
                  <p className="text-[11px] text-slate-500 whitespace-nowrap fp-tabular">{step.subtitle}</p>
                </div>
              </div>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-[6px] uppercase mt-1 self-start bg-[#F8F9FA] border border-slate-200 text-slate-700">
                {step.label}
              </span>
            </button>
            {index < pipelineSteps.length - 1 && (
              <div className="flex items-center text-slate-300 px-0.5">
                <ChevronRight className="size-4" strokeWidth={1.75} />
              </div>
            )}
          </React.Fragment>
        ))}
      </div>

      <div className="min-[1400px]:hidden bg-white rounded-[8px] border border-slate-200 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C8102E] fp-tabular">
              FASE ATTUALE: {startOpening2027 ? '1 — Apertura del Fondo 2027' : `${statusPresentation.phaseNumber} — ${statusPresentation.phaseName}`}
            </p>
            <p className="text-xs font-semibold text-slate-800 truncate mt-0.5">
              {statusPresentation.description}
            </p>
          </div>
          <button
            onClick={() => setShowMobilePipeline(previous => !previous)}
            className="text-xs font-semibold text-[#C8102E] hover:text-[#9E0B22] hover:underline shrink-0 flex items-center gap-1"
            data-testid="toggle-mobile-pipeline-btn"
          >
            <span>{showMobilePipeline ? 'Meno' : 'Tutte'}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showMobilePipeline ? 'rotate-180' : ''}`} strokeWidth={1.75} />
          </button>
        </div>
        {showMobilePipeline && (
          <div className="mt-3 pt-3 border-t border-slate-200 space-y-1.5">
            {pipelineSteps.map(step => {
              const StepIcon = step.icon;
              return (
                <button
                  key={step.target}
                  onClick={() => goToTab(step.target)}
                  disabled={isClosed && step.mutative}
                  className="w-full flex items-center justify-between p-2 rounded-[6px] bg-[#F8F9FA] border border-slate-200 hover:border-slate-300 text-xs font-semibold text-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="flex items-center gap-2 fp-tabular">
                    <StepIcon className="size-3.5 text-[#C8102E]" strokeWidth={1.75} /> {step.number}. {step.title}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-[6px] bg-white border border-slate-200 text-slate-700">{step.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {primaryAction && (
        <div className="rounded-[8px] bg-white border border-slate-200 border-l-[3px] border-l-[#C8102E] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-[#FDF2F4] border border-[#C8102E]/20 text-[#C8102E] font-semibold text-[11px] uppercase tracking-wider">
              <Sparkles className="w-3 h-3" strokeWidth={1.75} />
              Prossima attività
            </div>
            <h3 className="text-lg font-bold text-slate-900">{startOpening2027 ? 'Apertura del Fondo 2027' : statusPresentation.phaseName}</h3>
            <p className="text-slate-600 text-[13.5px] leading-relaxed">{startOpening2027
              ? 'Riporta la parte stabile certificata 2026 per iniziare la costituzione.' : statusPresentation.description}</p>
            {Number(currentYear) === 2027 && !startOpening2027 && nextIssueIndex >= 0 && <p className="text-sm text-slate-800"><strong>Da verificare:</strong> <a className="underline text-[#9E0B22]" href={`#cabina-issue-${nextIssueIndex}`}>vai alla prima segnalazione da risolvere</a></p>}
          </div>
          <div className="w-full sm:w-auto flex flex-col sm:flex-row gap-2.5 shrink-0">
            <button
              onClick={goToPrimaryAction}
              className="w-full sm:w-auto px-5 py-2.5 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 shrink-0"
              data-testid="cabina-primary-cta"
            >
              <span>{primaryAction.label}</span>
              <ArrowRight className="size-4" strokeWidth={1.75} />
            </button>
            {secondaryActionItems.map(({ action, availability }) => (
              <div key={`${action.target}:${action.label}`} className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (availability.targetModule && availability.canNavigate) {
                      goToRegisteredModule(availability.targetModule);
                    }
                  }}
                  disabled={!availability.canNavigate}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-[6px] border border-slate-300 bg-white text-slate-700 font-semibold text-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                  data-testid="cabina-secondary-cta"
                  title={availability.reason}
                >
                  {action.label}
                </button>
                {!availability.canNavigate && availability.reason && (
                  <span className="max-w-56 text-[11px] text-slate-600">
                    {availability.reason}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-[8px] p-5 border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-slate-900 text-base flex items-center gap-2">
                <ShieldAlert className="size-4 text-[#C8102E]" strokeWidth={1.75} />
                <span>Criticità e prerequisiti</span>
              </h3>
            </div>
            {viewModel.issues.length === 0 ? (
              <div className="p-3.5 rounded-[8px] bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-emerald-900">
                <CheckCircle2 className="size-4 text-emerald-700 shrink-0" strokeWidth={1.75} />
                <div className="text-[13px] font-medium">Nessuna criticità o prerequisito segnalato.</div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2.5">
                  {blockingIssues.length > 0 && (
                    <IssueSummary testId="blocking-issues-count" icon={<AlertCircle className="size-4 text-[#991B1B] shrink-0" strokeWidth={1.75} />} count={blockingIssues.length} label="criticità bloccanti" badge="Bloccante" tone="red" />
                  )}
                  {missingPrerequisites.length > 0 && (
                    <IssueSummary testId="missing-prerequisites-count" icon={<AlertCircle className="size-4 text-amber-800 shrink-0" strokeWidth={1.75} />} count={missingPrerequisites.length} label="prerequisiti mancanti" badge="Prerequisito" tone="orange" />
                  )}
                  {warningIssues.length > 0 && (
                    <IssueSummary testId="warning-issues-count" icon={<AlertTriangle className="size-4 text-amber-700 shrink-0" strokeWidth={1.75} />} count={warningIssues.length} label="attenzioni da controllare" badge="Attenzione" tone="amber" />
                  )}
                </div>
                <ul className="space-y-2.5" aria-label="Checklist operativa" data-testid="cabina-issues-list">
                  {issueRows.map(({ issue, key }, index) => {
                    const presentation = ISSUE_PRESENTATION[issue.severity];
                    const availability = resolveTargetAvailability(issue.target);
                    const toneClasses = {
                      red: 'border-[#FECACA] bg-[#FEF2F2]',
                      orange: 'border-amber-200 bg-amber-50',
                      amber: 'border-amber-200 bg-amber-50/60',
                    }[presentation.tone];
                    const badgeClasses = {
                      red: 'bg-white border border-[#FECACA] text-[#991B1B]',
                      orange: 'bg-white border border-amber-200 text-amber-900',
                      amber: 'bg-white border border-amber-200 text-amber-800',
                    }[presentation.tone];

                    return (
                      <li
                        key={key}
                        id={`cabina-issue-${index}`}
                        className={`min-w-0 rounded-[8px] border p-3.5 ${toneClasses}`}
                        data-testid="cabina-issue"
                        data-severity={issue.severity}
                      >
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                          <span className={`inline-flex rounded-[6px] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${badgeClasses}`}>
                            {presentation.label}
                          </span>
                        </div>
                        <h4 className="break-words text-[13.5px] font-semibold leading-snug text-slate-900">
                          {issue.message}
                        </h4>
                        {issue.userMessage !== issue.message && (
                          <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-slate-700">
                            {issue.userMessage}
                          </p>
                        )}
                        <div className="mt-3 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <span className="break-words text-[11px] font-medium text-slate-600">
                            {availability.targetModule
                              ? `Sezione: ${availability.targetModule.name}`
                              : issue.target
                                ? `Sezione indicata: ${issue.target}`
                                : 'Nessuna sezione specifica'}
                          </span>
                          {availability.targetModule && availability.canNavigate ? (
                            <button
                              type="button"
                              onClick={() => goToRegisteredModule(availability.targetModule!)}
                              className="w-full sm:w-auto rounded-[6px] border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8102E]"
                            >
                              {isClosed ? 'Consulta' : 'Apri'} {availability.targetModule.name}
                            </button>
                          ) : (
                            <span className="break-words text-[11px] text-slate-600">
                              {availability.reason}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-[8px] p-5 border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-slate-900 text-base flex items-center gap-2">
                <Landmark className="size-4 text-[#C8102E]" strokeWidth={1.75} />
                <span>Situazione fondi</span>
              </h3>
              {!isClosed && (
                <button onClick={() => goToTab('fondoDipendenti')} className="text-xs font-semibold text-[#C8102E] hover:text-[#9E0B22] hover:underline">
                  Apri costituzione →
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 mb-5">
              <div className="p-3 bg-[#F8F9FA] border border-slate-200 rounded-[6px]">
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Fondo dipendenti</p>
                {viewModel.constitution.showDefinitiveTotal && viewModel.constitution.total !== null ? (
                  <p className="text-base font-bold text-slate-900 mt-0.5 fp-tabular" data-testid="constitution-definitive-total">
                    {formatCurrency(viewModel.constitution.total)}
                  </p>
                ) : (
                  <div className="mt-0.5">
                    <p className="text-xs font-semibold text-slate-700">Totale definitivo non disponibile</p>
                    <p className="text-xs text-slate-600 fp-tabular" data-testid="constitution-verified-subtotal">
                      Subtotale verificato: {formatCurrency(viewModel.constitution.verifiedSubtotal)}
                    </p>
                  </div>
                )}
              </div>
              <FundSummary label="EQ" total={totaleEQ} />
              <FundSummary label="Segretario" total={totaleSegretario} />
              <FundSummary label="Dirigenza" total={fundData.annualData.hasDirigenza ? totaleDirigenza : null} />
            </div>
          </div>
          {!isClosed && (
            <button onClick={() => goToTab('fondoDipendenti')} className="w-full py-2 rounded-[6px] border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors">
              Gestisci schede di costituzione
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-[8px] p-5 border border-slate-200" data-testid="document-status-card">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h3 className="font-semibold text-slate-900 text-base flex items-center gap-2">
            <FileSpreadsheet className="size-4 text-[#C8102E]" strokeWidth={1.75} />
            <span>Stato documenti</span>
          </h3>
          <button onClick={() => goToTab('reports')} className="text-xs font-semibold text-[#C8102E] hover:text-[#9E0B22] hover:underline">
            Apri documenti →
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <DocumentSummary testId="documents-readiness" label="Proiezione" value={documentLabel} />
          <DocumentSummary testId="documents-revisori" label="Parere revisori" value={viewModel.documents.hasRevisoriParere ? 'Documentato' : 'Non documentato'} />
          <DocumentSummary testId="documents-delibera" label="Delibera di Giunta" value={viewModel.documents.hasDeliberaGC ? 'Documentata' : 'Non documentata'} />
        </div>
      </div>

      <div className="bg-white rounded-[8px] p-5 border border-slate-200">
        <h3 className="font-semibold text-slate-900 text-base mb-4 flex items-center gap-2 fp-tabular">
          <Layers className="size-4 text-[#C8102E]" strokeWidth={1.75} />
          <span>Riepilogo del Fondo del personale dipendente {currentYear}</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <DocumentSummary testId="constitution-status" label="Stato costituzione" value={constitutionLabel} />
          <DocumentSummary testId="constitution-subtotal" label="Subtotale verificato" value={formatCurrency(viewModel.constitution.verifiedSubtotal)} />
          <DocumentSummary
            testId="constitution-total-summary"
            label="Totale definitivo"
            value={viewModel.constitution.showDefinitiveTotal && viewModel.constitution.total !== null ? formatCurrency(viewModel.constitution.total) : 'Non disponibile'}
            emphasized={viewModel.constitution.showDefinitiveTotal}
          />
        </div>
      </div>
    </div>
  );
};

const FundSummary: React.FC<{ label: string; total: number | null }> = ({ label, total }) => (
  <div className="p-3 bg-[#F8F9FA] border border-slate-200 rounded-[6px]">
    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{label}</p>
    <p className="text-base font-bold text-slate-900 mt-0.5 fp-tabular">
      {total === null ? 'N/A' : formatCurrency(total)}
    </p>
  </div>
);

const DocumentSummary: React.FC<{
  testId: string;
  label: string;
  value: string;
  emphasized?: boolean;
}> = ({ testId, label, value, emphasized = false }) => (
  <div className={`p-3.5 rounded-[6px] border ${emphasized ? 'bg-[#FDF2F4] border-[#C8102E]/25' : 'bg-[#F8F9FA] border-slate-200'}`}>
    <p className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider">{label}</p>
    <p className={`text-base font-bold mt-1 fp-tabular ${emphasized ? 'text-[#C8102E]' : 'text-slate-900'}`} data-testid={testId}>
      {value}
    </p>
  </div>
);

const IssueSummary: React.FC<{
  testId: string;
  icon: React.ReactNode;
  count: number;
  label: string;
  badge: string;
  tone: 'red' | 'orange' | 'amber';
}> = ({ testId, icon, count, label, badge, tone }) => {
  const toneClasses = {
    red: 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]',
    orange: 'bg-amber-50 border-amber-200 text-amber-900',
    amber: 'bg-amber-50 border-amber-200 text-amber-900',
  }[tone];
  return (
    <div className={`p-3 rounded-[6px] border flex items-center justify-between ${toneClasses}`}>
      <div className="flex items-center gap-2 text-xs font-semibold fp-tabular">
        {icon}
        <span data-testid={testId}>{count} {label}</span>
      </div>
      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-[6px] bg-white border border-slate-200/80">{badge}</span>
    </div>
  );
};
