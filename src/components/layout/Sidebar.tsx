import React from 'react';
import { NavigationScope } from '../../types.ts';
import { AppModule } from '../../application/registry/moduleRegistry';
import { useAppContext } from '../../contexts/AppContext.tsx';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { LayoutGrid } from 'lucide-react';

function AranCount({ className = '' }: { className?: string }) {
  const [count, setCount] = React.useState(0);
  React.useEffect(() => {
    let active = true;
    async function refresh() {
      if (document.hidden || !import.meta.env.VITE_SUPABASE_URL || import.meta.env.MODE === 'test') return;
      const { supabase } = await import('../../services/supabase');
      const result = await supabase
        .from('pareri_aran_staging')
        .select('record_id', { count: 'exact', head: true })
        .in('stato', ['draft', 'review']);
      if (active && !result.error) setCount(result.count || 0);
    }
    void refresh();
    const timer = setInterval(refresh, 120000);
    window.addEventListener('aran-inbox', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('aran-inbox', refresh);
    };
  }, []);
  return count ? (
    <span
      className={`ml-auto shrink-0 bg-[#C8102E] rounded-[6px] px-1.5 py-0.5 text-[11px] font-semibold text-white fp-tabular ${className}`}
      title="Pareri da esaminare"
    >
      {count}
    </span>
  ) : null;
}

interface SidebarProps {
  modules: AppModule[];
  isOpen: boolean;
  toggleSidebar: () => void;
}

// Mappatura delle icone Material Icons Round per ogni modulo (Adapter temporaneo AG-113A)
const MODULE_ICONS: Record<string, string> = {
  home: 'dashboard',
  fondoDipendenti: 'payments',
  fondoEQ: 'military_tech',
  fondoSegretario: 'history_edu',
  fondoDirigenza: 'work',
  personale: 'badge',
  distribuzioneRisorse: 'account_tree',
  fundDetails: 'query_stats',
  compliance: 'verified_user',
  checklist: 'forum',
  reports: 'inventory',
  userManagement: 'admin_panel_settings',
  entityYearManagement: 'domain',
  compensatoreDelegato: 'calculate',
  messages: 'mail',
  notifications: 'notifications',
  feedback: 'feedback',
  feedbackAdmin: 'analytics',
  biblioteca: 'collections_bookmark',
  normativaHome: 'library_books',
  raccoltaSistematica: 'menu_book',
  guidaContratto: 'description',
  ricercaNormativa: 'search',
  indiceAnalitico: 'tag',
  pareriAran: 'question_answer',
  adminPareri: 'message',
  wizard2026Preview: 'science',
};

export const Sidebar: React.FC<SidebarProps> = ({ modules, isOpen, toggleSidebar }) => {
  const { state, setScopeAndTab } = useAppContext();
  const { signOut } = useAuth();
  const { annoRiferimento } = state.fundData.annualData;

  const handleNav = (id: string) => {
    // Keep current scope when navigating within sidebar tabs
    setScopeAndTab(state.navigationScope, id);
    if (isOpen && window.innerWidth < 768) {
      toggleSidebar();
    }
  };

  const handleBackToDashboard = () => {
    setScopeAndTab(NavigationScope.DASHBOARD, 'dashboard');
    if (isOpen && window.innerWidth < 768) {
      toggleSidebar();
    }
  };

  return (
    <>
      {/* Overlay mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 md:hidden"
          onClick={toggleSidebar}
          aria-hidden="true"
        />
      )}

      {/* Sidebar mobile */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col py-6
          transform ${isOpen ? 'translate-x-0' : '-translate-x-full'}
          md:hidden
          transition-transform duration-300 ease-in-out`}
      >
        <div className="px-4 mb-6">
          <button
            onClick={handleBackToDashboard}
            className="w-full flex items-center p-2.5 rounded-[6px] text-sm font-semibold bg-[#F8F9FA] text-[#C8102E] border border-slate-200 transition-colors hover:bg-[#C8102E] hover:text-white"
          >
            <LayoutGrid className="h-4 w-4 mr-2.5" />
            Torna alla Dashboard
          </button>
        </div>

        {/* Navigazione mobile */}
        <nav className="flex-1 w-full space-y-1 px-2 overflow-y-auto">
          {modules.map((mod) => {
            const isActive = state.activeTab === mod.id;
            const icon = MODULE_ICONS[mod.id] || 'circle';
            return (
              <button
                key={mod.id}
                onClick={() => !mod.isDisabled && handleNav(mod.id)}
                disabled={mod.isDisabled}
                title={mod.isDisabled ? mod.disabledReason : mod.name}
                data-testid={`nav-${mod.id}`}
                className={`w-full flex items-center px-3 py-2.5 rounded-[6px] text-sm font-medium transition-colors text-left
                  ${mod.isDisabled ? 'opacity-50 cursor-not-allowed' : ''}
                  ${isActive
                    ? 'bg-[#FDF2F4] text-[#C8102E] border-l-2 border-[#C8102E]'
                    : mod.isDisabled ? 'text-slate-300' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
              >
                <span className="material-icons text-[20px] shrink-0">{icon}</span>
                <span className="ml-3 truncate">
                  {mod.id === 'personale'
                    ? `Personale in servizio nell'anno ${annoRiferimento}`
                    : mod.name}
                </span>
                {mod.id === 'adminPareri' && !mod.isDisabled && (
                  <AranCount className="opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer mobile */}
        <div className="px-2 pt-4 border-t border-slate-200">
          <button
            onClick={() => signOut()}
            className="w-full flex items-center px-3 py-2.5 rounded-[6px] text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <span className="material-icons text-[20px] text-[#991B1B] shrink-0">logout</span>
            <span className="ml-3">Esci</span>
          </button>
        </div>
      </aside>

      {/* Sidebar desktop */}
      <aside
        className="hidden md:flex flex-col w-16 hover:w-64 transition-all duration-300 ease-in-out
          bg-white border-r border-slate-200
          py-6 z-40 shrink-0 overflow-hidden group h-[calc(100vh-4rem)] sticky top-16"
      >
        <div className="px-2 mb-6 w-full flex justify-center group-hover:justify-start">
          <button
            onClick={handleBackToDashboard}
            title="Torna alla Dashboard"
            className="w-12 h-11 group-hover:w-full flex items-center justify-center group-hover:justify-start group-hover:px-3 rounded-[6px] text-sm font-semibold bg-[#F8F9FA] text-[#C8102E] border border-slate-200 transition-all hover:bg-[#C8102E] hover:text-white"
          >
            <LayoutGrid className="h-5 w-5 shrink-0" />
            <span className="ml-3 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-200 truncate">
              Dashboard
            </span>
          </button>
        </div>

        {/* Navigazione desktop */}
        <nav className="flex-1 w-full space-y-1 px-2 overflow-y-auto overflow-x-hidden">
          {modules.map((mod) => {
            const isActive = state.activeTab === mod.id;
            const icon = MODULE_ICONS[mod.id] || 'circle';
            return (
              <button
                key={mod.id}
                onClick={() => !mod.isDisabled && handleNav(mod.id)}
                disabled={mod.isDisabled}
                title={mod.isDisabled ? mod.disabledReason : mod.name}
                data-testid={`nav-${mod.id}`}
                className={`w-full flex items-center px-3 py-2.5 rounded-[6px] text-sm font-medium transition-colors text-left
                  ${mod.isDisabled ? 'opacity-50 cursor-not-allowed' : ''}
                  ${isActive
                    ? 'bg-[#FDF2F4] text-[#C8102E] border-l-2 border-[#C8102E]'
                    : mod.isDisabled ? 'text-slate-300' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
              >
                <span className="material-icons text-[20px] shrink-0">{icon}</span>
                <span className="ml-3 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-200 truncate">
                  {mod.id === 'personale'
                    ? `Personale in servizio nell'anno ${annoRiferimento}`
                    : mod.name}
                </span>
                {mod.id === 'adminPareri' && !mod.isDisabled && (
                  <AranCount className="opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer desktop */}
        <div className="px-2 pt-4 border-t border-slate-200">
          <button
            onClick={() => signOut()}
            title="Esci"
            className="w-full flex items-center px-3 py-2.5 rounded-[6px] text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <span className="material-icons text-[20px] text-[#991B1B] shrink-0">logout</span>
            <span className="ml-3 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-200">
              Esci
            </span>
          </button>
        </div>
      </aside>
    </>
  );
};
