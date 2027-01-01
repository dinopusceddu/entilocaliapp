import React, { useState } from 'react';
import { Header } from './Header.tsx';
import { Sidebar } from './Sidebar.tsx';
import { NavigationScope } from '../../types.ts';
import { AppModule } from '../../application/registry/moduleRegistry';
import { useAppContext } from '../../contexts/AppContext.tsx';
import { AreaFondoContextBar } from '../areaFondo/AreaFondoContextBar';
import { AreaFondoSidebar } from '../areaFondo/AreaFondoSidebar';
import { CheckCircle, Save } from 'lucide-react';
import { isFondo2027Suspended } from '../../application/fondo2027Availability';

interface MainLayoutProps {
  modules: AppModule[];
  children: React.ReactNode;
  showSidebar?: boolean;
}

export const MainLayout: React.FC<MainLayoutProps> = ({ modules, children, showSidebar = true }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const mobileMenuId = React.useId();
  const { state, saveState, persistence } = useAppContext();
  const { activeTab } = state;
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ text: string, type: 'success' | 'error' } | null>(null);

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen);
  };

  const isClosed = state.fundData?.metadata?.snapshotStatus === 'CLOSED';

  const handleSave = async () => {
    if (isClosed || persistence?.blocked || persistence?.busy) {
      setSaveMessage({ text: persistence?.message || (isClosed ? 'Annualità chiusa: modifiche non consentite.' : 'Attendi il completamento della richiesta.'), type: 'error' });
      setTimeout(() => setSaveMessage(null), 3000);
      return;
    }
    setIsSaving(true);
    setSaveMessage(null);
    try {
      const res = await saveState();
      if (!res?.success) {
        setSaveMessage({
          text: res?.error || 'Errore nel salvataggio della bozza.',
          type: 'error'
        });
        setTimeout(() => setSaveMessage(null), 4000);
      } else {
        setSaveMessage({ text: res.noWrite ? 'Nessuna modifica da salvare.' : 'Bozza salvata con conferma del server.', type: 'success' });
        setTimeout(() => setSaveMessage(null), 3000);
      }
    } catch (error: any) {
      console.error('Error saving draft:', error);
      setSaveMessage({ text: error?.message || 'Errore nel salvataggio della bozza.', type: 'error' });
      setTimeout(() => setSaveMessage(null), 4000);
    } finally {
      setIsSaving(false);
    }
  };

  const activeModule = modules.find(m => m.id === activeTab);
  const pageTitle = activeModule?.title || activeModule?.name || 'Home';
  
  let pageDescription = activeModule?.description || 'Gestione dei dati e delle risorse';
  if (!activeModule?.description) {
    if (state.navigationScope === 'NORMATIVA') {
      pageDescription = 'Consultazione coordinata del CCNL e supporto applicativo';
    } else if (state.navigationScope === 'COMUNICAZIONI') {
      pageDescription = 'Centro messaggi, notifiche e feedback di sistema';
    }
  }

  const isFondoScope = state.navigationScope === NavigationScope.FONDO;
  const isFondiEnti = isFondoScope && activeTab === 'fondiEnti';
  const showFondoSaveAction = isFondoScope && activeTab !== 'wizard2026Preview' && !isFondo2027Suspended(state.currentYear);
  const saved = Boolean(persistence?.saved);
  const saving = isSaving || Boolean(persistence?.busy);
  const saveDisabled = saving || isClosed || Boolean(persistence?.blocked) || saved;

  return (
    <div className={`relative flex size-full min-h-screen flex-col font-display text-text-light overflow-x-clip ${isFondoScope && !isFondiEnti ? 'bg-[#F8F9FA]' : 'bg-background-light dark:bg-background-dark dark:text-text-dark'}`}>
      <Header toggleSidebar={toggleSidebar} />

      {/* Topbar compatta Area Fondo (56px): unifica contesto ente, breadcrumb, cambia fondo e CTA Salva bozza */}
      {isFondoScope && !isFondiEnti && (
        <AreaFondoContextBar
          onToggleMobileMenu={() => setSidebarOpen(true)}
          mobileMenuOpen={sidebarOpen}
          mobileMenuId={mobileMenuId}
          pageTitle={activeTab === 'home' ? undefined : pageTitle}
          showSaveAction={showFondoSaveAction}
          onSave={handleSave}
          isSaving={saving}
          saved={saved}
          saveDisabled={saveDisabled}
          saveMessage={saveMessage?.type === 'success' && !saved ? null : saveMessage}
        />
      )}

      {/* Page Title - per gli scope esterni all'Area Fondo attiva (evita doppia testata nell'Area Fondo) */}
      {!isFondoScope && activeTab !== 'dashboard' && (
        <div className="bg-surface-light dark:bg-surface-dark border-b border-border-light dark:border-border-dark py-2 sm:py-4">
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap gap-2 justify-between items-end">
              <div>
                <h2 className="text-lg sm:text-2xl font-bold text-text-light dark:text-white tracking-tight">{pageTitle}</h2>
                <p className="hidden sm:block text-sm text-subtext-light dark:text-subtext-dark mt-1">{pageDescription}</p>
              </div>
              <div className="flex items-center gap-4">
                {showFondoSaveAction && (
                  <>
                    {saveMessage && (
                      <span role={saveMessage.type === 'success' ? 'status' : 'alert'} className={`flex items-center gap-1.5 rounded-[6px] px-2 py-1 text-sm font-medium ${saveMessage.type === 'success' ? 'bg-emerald-50 text-emerald-900' : 'bg-[#FEF2F2] text-[#991B1B]'}`}>
                        {saveMessage.type === 'success' && <CheckCircle size={16} aria-hidden="true" />}
                        {saveMessage.text}
                      </span>
                    )}
                    <button
                      onClick={handleSave}
                      disabled={saveDisabled}
                      data-testid="save-draft-btn"
                      title={isClosed ? 'Annualità chiusa (sola lettura)' : undefined}
                      className={`px-4 py-2 rounded-[6px] text-sm font-medium transition flex items-center gap-2 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#C8102E] ${
                        isClosed
                          ? 'bg-slate-400 text-white opacity-70 cursor-not-allowed'
                          : isSaving
                            ? 'bg-[#C8102E] text-white opacity-70 cursor-not-allowed'
                            : 'bg-[#C8102E] hover:bg-[#9E0B22] text-white'
                      }`}
                    >
                      <Save size={16} />
                      {isClosed ? 'Annualità Chiusa' : (isSaving ? 'Salvataggio...' : 'Salva Bozza')}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-1 min-w-0 overflow-x-clip w-full max-w-[1600px] mx-auto">
        {isFondoScope ? (
          !isFondiEnti && <AreaFondoSidebar isOpenMobile={sidebarOpen} onCloseMobile={() => setSidebarOpen(false)} mobileMenuId={mobileMenuId} />
        ) : (
          showSidebar && <Sidebar modules={modules} isOpen={sidebarOpen} toggleSidebar={toggleSidebar} />
        )}
        <main className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-6">
          <div className="flex flex-col flex-1 min-w-0 w-full">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
