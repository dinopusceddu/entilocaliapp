import React, { useMemo } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope } from '../types';
import { canAccessAdminArea } from '../application/policies/authorizationPolicy';
import { hasSavedFundWork } from '../features/wizard2026/entry/detectFundDataPresence';
import {
  Landmark,
  Calculator,
  Library,
  MessageCircle,
  Users,
  ArrowRight,
  Clock,
  BookMarked,
  ExternalLink
} from 'lucide-react';

export const ToolboxHomePage: React.FC = () => {
  const { state, setScopeAndTab } = useAppContext();
  const { currentUser, currentEntity, currentYear, fundData } = state;

  const isAdmin = canAccessAdminArea(currentUser);

  // Verifica contesto recente
  const hasRecentContext = !!currentEntity && !!currentYear;

  const currentSnapshotStatus = fundData?.metadata?.snapshotStatus || 'OPEN';
  const hasCurrentAmounts = useMemo(() => {
    return currentYear != null && hasSavedFundWork(fundData, currentYear);
  }, [fundData, currentYear]);

  // Calcolo dati ultimo lavoro (es. Raccolta dati: 6/8)
  const wizardProgress = useMemo(() => {
    if (!currentUser?.id || !currentEntity?.id || !currentYear) return null;
    try {
      const key = `fl_wizard2026_draft_${currentUser.id}_${currentEntity.id}_${currentYear}`;
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        const completed = parsed?.meta?.completedSteps?.length ?? 0;
        return `${completed}/8`;
      }
    } catch {
      // ignore
    }
    return null;
  }, [currentUser?.id, currentEntity?.id, currentYear]);

  // Gestione navigazione
  const handleOpenFondo = () => {
    setScopeAndTab(NavigationScope.FONDO, 'home');
  };

  const handleOpenFondiEnti = () => {
    setScopeAndTab(NavigationScope.FONDO, 'fondiEnti');
  };

  const handleOpenModule = (scope: NavigationScope, tabId: string) => {
    setScopeAndTab(scope, tabId);
  };

  return (
    <div className="max-w-[1200px] mx-auto py-6 px-4 sm:px-6 space-y-8">
      
      {/* Header Toolbox */}
      <div className="border-b border-slate-200 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#C8102E] mb-1">
              <span>FP CGIL</span>
              <span>·</span>
              <span>Toolbox Funzioni Locali</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Strumenti per delegate, delegati, RSU e strutture territoriali
            </h1>
            <p className="text-slate-600 text-[13px] mt-1">
              Seleziona lo strumento di lavoro per iniziare.
            </p>
          </div>
        </div>
      </div>

      {/* SEZIONE 1: I TUOI STRUMENTI */}
      <div className="space-y-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          I Tuoi Strumenti
        </h2>

        {/* Strumento principale — pannello operativo sobrio con accento sinistro FP CGIL */}
        <div
          className="rounded-[8px] p-5 bg-white border border-slate-200 border-l-[3px] border-l-[#C8102E]"
          data-testid="hero-card-fondo"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-[#FDF2F4] border border-[#C8102E]/20 text-[#C8102E] text-[11px] font-semibold uppercase tracking-wider">
                <Landmark className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Strumento Principale</span>
              </div>

              <div>
                <h3 className="text-xl font-bold text-slate-900 tracking-tight">
                  Costituzione e distribuzione del Fondo
                </h3>
                <p className="text-slate-600 text-[13px] mt-1 leading-relaxed">
                  Costituisci, verifica e distribuisci il Fondo delle risorse decentrate. Percorso guidato, controlli e documentazione.
                </p>
              </div>

              {/* Box Riprendi il Fondo (se presente contesto recente) */}
              {hasRecentContext && (
                <div className="px-3.5 py-2.5 rounded-[6px] bg-[#F8F9FA] border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Riprendi il Fondo
                    </span>
                    {currentSnapshotStatus === 'CLOSED' ? (
                      <span className="px-2 py-0.5 rounded-[6px] bg-slate-200 text-slate-700 text-[10px] font-semibold">
                        CHIUSO
                      </span>
                    ) : hasCurrentAmounts ? (
                      <span className="px-2 py-0.5 rounded-[6px] bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                        ● IN LAVORAZIONE
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-[6px] bg-white border border-slate-200 text-slate-600 text-[10px] font-semibold">
                        ○ SENZA IMPORTI
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900 text-sm min-w-0 break-words fp-tabular">
                      {currentEntity.name} · {currentYear}
                    </p>
                    <p className="text-xs font-medium text-slate-600 fp-tabular">
                      {Number(currentYear) === 2027
                        ? 'Percorso guidato 2027 · 5 fasi'
                        : wizardProgress
                          ? `Bozza locale: ${wizardProgress} passaggi`
                          : 'In corso'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* CTA Buttons: un solo CTA primario #C8102E */}
            <div className="flex flex-col gap-2 shrink-0 lg:w-64">
              {hasRecentContext ? (
                <>
                  <button
                    onClick={handleOpenFondo}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] text-white font-semibold text-sm transition-colors group"
                    data-testid="cta-continue-fondo"
                  >
                    <span>Riprendi il Fondo {currentYear}</span>
                    <ArrowRight className="w-4 h-4 shrink-0 group-hover:translate-x-0.5 transition-transform" strokeWidth={1.75} />
                  </button>

                  <button
                    onClick={handleOpenFondiEnti}
                    className="w-full py-2 px-4 rounded-[6px] bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-colors"
                    data-testid="cta-open-fondo-tool"
                  >
                    Tutti i Fondi
                  </button>
                </>
              ) : (
                <button
                  onClick={handleOpenFondiEnti}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] text-white font-semibold text-sm transition-colors"
                  data-testid="cta-open-fondo-tool"
                >
                  <span>Apri tutti i Fondi</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SEZIONE 2: CONTRATTAZIONE E SALARIO */}
      <div className="space-y-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Contrattazione e Salario
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => handleOpenModule(NavigationScope.DASHBOARD, 'compensatoreDelegato')}
            className="p-4 rounded-[8px] bg-white border border-slate-200 hover:border-slate-300 transition-colors cursor-pointer flex flex-col justify-between text-left group"
            data-testid="card-straordinari"
          >
            <div>
              <div className="flex items-center justify-between mb-3 gap-2">
                <div className="w-8 h-8 rounded-[6px] border border-slate-200 bg-[#F8F9FA] text-slate-700 flex items-center justify-center">
                  <Calculator className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <span className="px-2 py-0.5 rounded-[6px] border border-slate-200 bg-[#F8F9FA] text-slate-600 text-[11px] font-medium">
                  CCNL 28.10.2026 · Dal 2027
                </span>
              </div>
              <h3 className="text-[15px] font-semibold text-slate-900 mb-1">
                Straordinari
              </h3>
              <p className="text-slate-600 text-[13px] leading-relaxed mb-4">
                Calcolo rapido di straordinari, riposo settimanale, supplementari e turni dal 1° gennaio 2027 (CCNL 23.02.2026 e 28.10.2026).
              </p>
            </div>

            <div className="flex items-center text-xs font-semibold text-[#C8102E] gap-1">
              <span>Apri</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleOpenModule(NavigationScope.DASHBOARD, 'simulatoreCcnl20252027')}
            className="p-4 rounded-[8px] bg-white border border-slate-200 hover:border-slate-300 transition-colors cursor-pointer flex flex-col justify-between text-left group"
            data-testid="card-simulatore-ccnl-25-27"
          >
            <div>
              <div className="flex items-center justify-between mb-3 gap-2">
                <div className="w-8 h-8 rounded-[6px] border border-slate-200 bg-[#F8F9FA] text-slate-700 flex items-center justify-center">
                  <Calculator className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <span className="px-2 py-0.5 rounded-[6px] border border-slate-200 bg-[#F8F9FA] text-slate-600 text-[11px] font-medium">
                  CCNL 28.10.2026
                </span>
              </div>
              <h3 className="text-[15px] font-semibold text-slate-900 mb-1">
                Arretrati, Costo Orario e Cedolino 2025-2027
              </h3>
              <p className="text-slate-600 text-[13px] leading-relaxed mb-4">
                Calcolo individuale degli arretrati 2025-2026, quattro basi orarie e simulazione busta paga a regime. Export Excel e PDF.
              </p>
            </div>
            <span className="flex items-center text-xs font-semibold text-[#C8102E] gap-1">
              <span>Apri il calcolatore</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </span>
          </button>
        </div>
      </div>

      {/* SEZIONE 3: SUPPORTO E CONSULTAZIONE */}
      <div className="space-y-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Supporto e Consultazione
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => handleOpenModule(NavigationScope.NORMATIVA, 'normativaHome')}
            className="p-4 rounded-[8px] bg-white border border-slate-200 hover:border-slate-300 transition-colors cursor-pointer flex flex-col justify-between text-left group"
            data-testid="card-normativa"
          >
            <div>
              <div className="w-8 h-8 rounded-[6px] border border-slate-200 bg-[#F8F9FA] text-slate-700 flex items-center justify-center mb-3">
                <Library className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <h3 className="text-[15px] font-semibold text-slate-900 mb-1">
                Normativa e Contratti
              </h3>
              <p className="text-slate-600 text-[13px] leading-relaxed mb-4">
                Raccolta sistematica CCNL, Guida al Contratto ed archivio pareri ARAN coordinati.
              </p>
            </div>

            <div className="flex items-center text-xs font-semibold text-[#C8102E] gap-1">
              <span>Consulta</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleOpenModule(NavigationScope.COMUNICAZIONI, 'messages')}
            className="p-4 rounded-[8px] bg-white border border-slate-200 hover:border-slate-300 transition-colors cursor-pointer flex flex-col justify-between text-left group"
            data-testid="card-comunicazioni"
          >
            <div>
              <div className="w-8 h-8 rounded-[6px] border border-slate-200 bg-[#F8F9FA] text-slate-700 flex items-center justify-center mb-3">
                <MessageCircle className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <h3 className="text-[15px] font-semibold text-slate-900 mb-1">
                Comunicazioni
              </h3>
              <p className="text-slate-600 text-[13px] leading-relaxed mb-4">
                Messaggi interni, notifiche operative e invio segnalazioni di feedback.
              </p>
            </div>

            <div className="flex items-center text-xs font-semibold text-[#C8102E] gap-1">
              <span>Consulta</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </div>
          </button>

          <a
            href="https://notebook.google.com/notebook/3b163acb-0b86-4c60-a52f-334adf6f92fd/preview"
            target="_blank"
            rel="noopener noreferrer"
            className="p-4 rounded-[8px] bg-white border border-slate-200 hover:border-slate-300 transition-colors cursor-pointer flex flex-col justify-between text-left group"
            data-testid="card-google-notebook"
          >
            <div>
              <div className="flex items-center justify-between mb-3 gap-2">
                <div className="w-8 h-8 rounded-[6px] border border-slate-200 bg-[#F8F9FA] text-slate-700 flex items-center justify-center">
                  <BookMarked className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <span className="px-2 py-0.5 rounded-[6px] border border-slate-200 bg-[#F8F9FA] text-slate-600 text-[11px] font-medium">
                  Google NotebookLM
                </span>
              </div>
              <h3 className="text-[15px] font-semibold text-slate-900 mb-1">
                Assistente Fonti Normative (Notebook)
              </h3>
              <p className="text-slate-600 text-[13px] leading-relaxed mb-4">
                Chatbot Google NotebookLM con fonti normative, CCNL e orientamenti aggiornati sul Salario Accessorio. Richiede account Google e si apre in una nuova scheda.
              </p>
            </div>

            <div className="flex items-center text-xs font-semibold text-[#C8102E] gap-1">
              <span>Apri Notebook</span>
              <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.75} />
            </div>
          </a>
        </div>
      </div>

      {/* SEZIONE 4: AMMINISTRAZIONE (Solo Amministratori) */}
      {isAdmin && (
        <div className="space-y-3 pt-4 border-t border-slate-200">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Amministrazione
            </h2>
            <span className="text-[11px] font-medium text-slate-600 bg-[#F8F9FA] border border-slate-200 px-2 py-0.5 rounded-[6px]">
              Solo Amministratori
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => handleOpenModule(NavigationScope.ADMIN, 'userManagement')}
              className="p-4 rounded-[8px] bg-white border border-slate-200 hover:border-slate-300 transition-colors cursor-pointer flex flex-col justify-between text-left group"
              data-testid="card-gestione-utenti"
            >
              <div>
                <div className="w-8 h-8 rounded-[6px] border border-slate-200 bg-[#F8F9FA] text-slate-700 flex items-center justify-center mb-3">
                  <Users className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <h3 className="text-[15px] font-semibold text-slate-900 mb-1">
                  Gestione Utenti
                </h3>
                <p className="text-slate-600 text-[13px] leading-relaxed mb-4">
                  Amministrazione profili, permessi e accessi di sistema per tutti gli utenti.
                </p>
              </div>

              <div className="flex items-center text-xs font-semibold text-[#C8102E] gap-1">
                <span>Gestisci</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              </div>
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
