import { appPath } from '../../utils/appPaths';
import React, { useState, useMemo } from 'react';
import { ModalSurface } from '../shared/Modal';
import { useAppContext } from '../../contexts/AppContext';
import { NavigationScope } from '../../types';
import {
  LayoutDashboard,
  ClipboardCheck,
  Landmark,
  ShieldAlert,
  PieChart,
  FileSpreadsheet,
  Users,
  MessageCircle,
  ChevronDown,
  ChevronRight,
  ArrowLeft,
  X
} from 'lucide-react';

interface AreaFondoSidebarProps {
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
  mobileMenuId?: string;
}

export const AreaFondoSidebar: React.FC<AreaFondoSidebarProps> = ({
  isOpenMobile = false,
  onCloseMobile, mobileMenuId
}) => {
  const { state, setScopeAndTab } = useAppContext();
  const { activeTab, currentEntity, currentYear, currentUser, fundData, complianceChecks } = state;
  const { hasDirigenza } = fundData.annualData;

  // Costituzione accordion state
  const isCostituzioneActive = [
    'fondoDipendenti',
    'fondoEQ',
    'fondoSegretario',
    'fondoDirigenza',
    'personale',
    'fundDetails'
  ].includes(activeTab);

  const [costituzioneExpanded, setCostituzioneExpanded] = useState<boolean>(true);

  // Calcolo stato raccolta dati (es. 6/8)
  const wizardProgress = useMemo(() => {
    if (!currentUser?.id || !currentEntity?.id || !currentYear) return null;
    try {
      const key = `fl_wizard2026_draft_${currentUser.id}_${currentEntity.id}_${currentYear}`;
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        const count = parsed?.meta?.completedSteps?.length ?? 0;
        return `${count}/8`;
      }
    } catch {
      // ignore
    }
    return null;
  }, [currentUser?.id, currentEntity?.id, currentYear]);

  // Calcolo verifiche
  const criticalCount = complianceChecks.filter(c => c.gravita === 'error').length;
  const warningCount = complianceChecks.filter(c => c.gravita === 'warning').length;

  const handleNav = (tabId: string) => {
    if (tabId === 'wizard2026Preview') {
      window.history.pushState(null, '', appPath(currentYear === 2027
        ? '/configurazione-fondo-preview' : '/configurazione-fondo-preview/raccolta-dati'));
      setScopeAndTab(NavigationScope.FONDO, 'wizard2026Preview');
    } else {
      setScopeAndTab(NavigationScope.FONDO, tabId);
    }
    if (onCloseMobile) onCloseMobile();
  };

  const navId = React.useId();
  const itemClass = (isActive: boolean) =>
    `w-full flex items-center gap-2.5 px-3 py-2 rounded-[6px] text-[13px] transition-colors text-left ${
      isActive
        ? 'bg-[#FDF2F4] text-[#C8102E] font-semibold border-l-2 border-[#C8102E]'
        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium'
    }`;

  const navContent = (mode: string) => (
    <div className="flex flex-col h-full">
      {/* Header Drawer Mobile & Tablet */}
      <div className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-slate-200">
        <h3 className="font-semibold text-xs text-slate-900 uppercase tracking-wider">
          Sezioni Area Fondo
        </h3>
        <button
          onClick={onCloseMobile}
          className="p-1 rounded-[6px] text-slate-500 hover:bg-slate-100"
          aria-label="Chiudi menu"
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </div>

      <p className="lg:hidden px-4 py-2 text-xs break-words border-b border-slate-200 text-slate-600" data-testid="drawer-fund-context">
        {currentEntity?.name} · Fondo {currentYear} · {fundData.metadata?.snapshotStatus === 'CLOSED' ? 'Chiuso — sola lettura' : 'In lavorazione'}
      </p>
      {/* Nav List */}
      <nav aria-label="Sezioni del Fondo corrente" className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
        <p className="px-3 pt-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Percorso
        </p>

        {/* 1. Cabina di regia */}
        <button
          onClick={() => handleNav('home')}
          className={itemClass(activeTab === 'home')}
          data-testid="nav-cabina-regia"
        >
          <LayoutDashboard className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span className="flex-1">Cabina di regia</span>
        </button>

        {/* 2. Raccolta dati (solo annualità <= 2026: dal 2027 si opera direttamente in Costituzione → Personale) */}
        {Number(currentYear) !== 2027 && (
          <button
            onClick={() => handleNav('wizard2026Preview')}
            className={`justify-between ${itemClass(activeTab === 'wizard2026Preview')}`}
            data-testid="nav-raccolta-dati"
          >
            <div className="flex items-center gap-2.5">
              <ClipboardCheck className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>Raccolta dati</span>
            </div>
            {wizardProgress && (
              <span className={`text-[11px] px-1.5 py-0.5 rounded-[6px] font-semibold fp-tabular ${
                activeTab === 'wizard2026Preview'
                  ? 'bg-white text-[#C8102E] border border-[#C8102E]/20'
                  : 'bg-slate-100 text-slate-600'
              }`}>
                {wizardProgress}
              </span>
            )}
          </button>
        )}

        <p className="px-3 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Costituzione
        </p>

        {/* 3. Costituzione (Accordion) */}
        <div>
          <button
            onClick={() => setCostituzioneExpanded(!costituzioneExpanded)}
            aria-expanded={costituzioneExpanded} aria-controls={`${navId}-${mode}-constitution`}
            className={`justify-between ${itemClass(isCostituzioneActive && !costituzioneExpanded)}`}
          >
            <div className="flex items-center gap-2.5">
              <Landmark className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>Fondi dell’ente</span>
            </div>
            {costituzioneExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            )}
          </button>

          {costituzioneExpanded && (
            <div id={`${navId}-${mode}-constitution`} className="ml-5 pl-2.5 border-l border-slate-200 my-1 space-y-0.5">
              <button
                onClick={() => handleNav('fondoDipendenti')}
                className={`w-full flex items-center px-2.5 py-1.5 rounded-[6px] text-[13px] transition-colors text-left ${
                  activeTab === 'fondoDipendenti'
                    ? 'font-semibold text-[#C8102E] bg-[#FDF2F4]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
                data-testid="nav-costituzione-personale"
              >
                Personale
              </button>

              <button
                onClick={() => handleNav('fondoEQ')}
                className={`w-full flex items-center px-2.5 py-1.5 rounded-[6px] text-[13px] transition-colors text-left ${
                  activeTab === 'fondoEQ'
                    ? 'font-semibold text-[#C8102E] bg-[#FDF2F4]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
                data-testid="nav-costituzione-eq"
              >
                EQ
              </button>

              <button
                onClick={() => handleNav('fondoSegretario')}
                className={`w-full flex items-center px-2.5 py-1.5 rounded-[6px] text-[13px] transition-colors text-left ${
                  activeTab === 'fondoSegretario'
                    ? 'font-semibold text-[#C8102E] bg-[#FDF2F4]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
                data-testid="nav-costituzione-segretario"
              >
                Segretario
              </button>

              {hasDirigenza && (
                <button
                  onClick={() => handleNav('fondoDirigenza')}
                  className={`w-full flex items-center px-2.5 py-1.5 rounded-[6px] text-[13px] transition-colors text-left ${
                    activeTab === 'fondoDirigenza'
                      ? 'font-semibold text-[#C8102E] bg-[#FDF2F4]'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                  data-testid="nav-costituzione-dirigenza"
                >
                  Dirigenza
                </button>
              )}
            </div>
          )}
        </div>

        <p className="px-3 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Controllo e Utilizzo
        </p>

        {/* 4. Verifica */}
        <button
          onClick={() => handleNav('compliance')}
          className={`justify-between ${itemClass(activeTab === 'compliance')}`}
          data-testid="nav-verifica"
        >
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>Verifica</span>
          </div>
          {criticalCount > 0 ? (
            <span className="text-[11px] px-1.5 py-0.5 rounded-[6px] font-semibold bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] fp-tabular">
              {criticalCount} criticità
            </span>
          ) : warningCount > 0 ? (
            <span className="text-[11px] px-1.5 py-0.5 rounded-[6px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 fp-tabular">
              {warningCount} attenzioni
            </span>
          ) : null}
        </button>

        {/* 5. Distribuzione */}
        <button
          onClick={() => handleNav('distribuzioneRisorse')}
          className={itemClass(activeTab === 'distribuzioneRisorse')}
          data-testid="nav-distribuzione"
        >
          <PieChart className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>Distribuzione</span>
        </button>

        {Number(currentYear) === 2027 && <button onClick={() => handleNav('ccdi2027')} className={itemClass(activeTab === 'ccdi2027')}>
          <FileSpreadsheet className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>Contrattazione integrativa</span>
        </button>}
        {/* 6. Documenti */}
        <button
          onClick={() => handleNav('reports')}
          className={itemClass(activeTab === 'reports')}
          data-testid="nav-documenti"
        >
          <FileSpreadsheet className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>Documenti</span>
        </button>

        <p className="px-3 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Supporto
        </p>

        {([
          { tab: 'personale', label: 'Personale in servizio', icon: Users },
          { tab: 'checklist', label: 'Richiedi info', icon: MessageCircle },
        ] as const).map(({ tab, label, icon: Icon }) => (
          <button key={tab} type="button" onClick={() => handleNav(tab)}
            aria-current={activeTab === tab ? 'page' : undefined}
            className={itemClass(activeTab === tab)}>
            <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* Footer link: Solo Toolbox */}
      <div className="p-3 border-t border-slate-200">
        <button
          onClick={() => {
            setScopeAndTab(NavigationScope.DASHBOARD, 'dashboard');
            if (onCloseMobile) onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-[6px] text-[13px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors border border-slate-200"
          data-testid="sidebar-to-toolbox-btn"
        >
          <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Torna alla Toolbox</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar fissa 240px (visibile solo >= 1024px) */}
      <aside className="hidden lg:flex flex-col w-[240px] shrink-0 bg-white border-r border-slate-200 min-h-full">
        {navContent('desktop')}
      </aside>

      {/* Drawer per Mobile e Tablet (< 1024px) */}
      {isOpenMobile && (
        <ModalSurface id={mobileMenuId} name="Sezioni del Fondo corrente" onClose={() => onCloseMobile?.()} className="z-50 lg:hidden">
        <div className="fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 w-[260px] max-w-[85vw] bg-white border-r border-slate-200 z-50 flex flex-col">
            {navContent('mobile')}
          </aside>
        </div>
        </ModalSurface>
      )}
    </>
  );
};
