import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useAppContext } from '../../contexts/AppContext';
import { NavigationScope } from '../../types';
import { isGlobalAdmin } from '../../application/policies/authorizationPolicy';
import { fetchUserProfilesMap } from '../../services/userProfilesHelper';
import {
  ChevronDown,
  Check,
  Search,
  ArrowLeft,
  Menu,
  Layers,
  Lock,
  Save,
  CheckCircle,
  AlertCircle
} from 'lucide-react';
import { supabase } from '../../services/supabase';

interface EntityYearItem {
  year: number;
  status: string;
  hasAmounts: boolean;
}

interface AreaFondoContextBarProps {
  onToggleMobileMenu?: () => void;
  mobileMenuOpen?: boolean;
  mobileMenuId?: string;
  pageTitle?: string;
  showSaveAction?: boolean;
  onSave?: () => void;
  isSaving?: boolean;
  saved?: boolean;
  saveDisabled?: boolean;
  saveMessage?: { text: string; type: 'success' | 'error' } | null;
}

export const AreaFondoContextBar: React.FC<AreaFondoContextBarProps> = ({
  onToggleMobileMenu,
  mobileMenuOpen = false,
  mobileMenuId,
  pageTitle,
  showSaveAction = false,
  onSave,
  isSaving = false,
  saved = false,
  saveDisabled = false,
  saveMessage = null,
}) => {
  const identityId = React.useId();
  const selectorId = React.useId();
  const {
    state,
    setScopeAndTab,
    switchYearAtomic,
  } = useAppContext();

  const { currentEntity, currentYear, entities, currentUser, fundData } = state;
  const isAdmin = isGlobalAdmin(currentUser);

  // Snapshot status: authoritative source of truth
  const isClosed = fundData?.metadata?.snapshotStatus === 'CLOSED';

  // Dropdown state for unified "Cambia Fondo"
  const [showFullName, setShowFullName] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [adminFilter, setAdminFilter] = useState<'all' | 'mine' | 'others'>('mine');
  const [userProfiles, setUserProfiles] = useState<Record<string, { name: string; email: string }>>({});
  const [yearsByEntity, setYearsByEntity] = useState<Record<string, EntityYearItem[]>>({});

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch profiles cache for admin
  useEffect(() => {
    if (!isAdmin) return;
    let isCancelled = false;
    fetchUserProfilesMap().then(map => {
      if (!isCancelled) setUserProfiles(map);
    });
    return () => { isCancelled = true; };
  }, [isAdmin]);

  // Load available years per entity for the popover
  useEffect(() => {
    let isCancelled = false;
    const loadAllYears = async () => {
      try {
        const query = supabase
          .from('user_app_state')
          .select('entity_id, current_year, fund_data');

        const { data, error } = await query;
        if (error) throw error;

        if (!isCancelled && data) {
          const map: Record<string, EntityYearItem[]> = {};
          data.forEach((row: any) => {
            const entId = row.entity_id;
            if (!map[entId]) map[entId] = [];

            const fd = row.fund_data || {};
            const snapshotStatus = fd.metadata?.snapshotStatus || 'OPEN';
            const totaleFondo = fd.totals?.totaleFondo ?? 0;
            const storico = fd.historicalData?.fondoSalarioAccessorioPersonaleNonDirEQ2016 ?? 0;
            const hasAmounts = totaleFondo > 0 || storico > 0;

            map[entId].push({
              year: row.current_year,
              status: snapshotStatus,
              hasAmounts
            });
          });

          Object.keys(map).forEach(id => {
            map[id].sort((a, b) => b.year - a.year);
          });

          setYearsByEntity(map);
        }
      } catch (err) {
        console.warn('[AreaFondoContextBar] Errore caricamento annualità:', err);
      }
    };

    loadAllYears();
    return () => { isCancelled = true; };
  }, [entities, isAdmin, currentUser?.id]);

  // Filtered entities
  const filteredEntities = useMemo(() => {
    let list = entities;
    if (!isAdmin) {
      list = entities.filter(e => e.user_id === currentUser.id);
    } else {
      if (adminFilter === 'mine') {
        list = entities.filter(e => e.user_id === currentUser.id);
      } else if (adminFilter === 'others') {
        list = entities.filter(e => e.user_id !== currentUser.id);
      }
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(e => e.name.toLowerCase().includes(q));
    }
    return list;
  }, [entities, isAdmin, currentUser.id, adminFilter, searchQuery]);

  const handleSelectFondo = async (entity: any, targetYear?: number) => {
    setIsDropdownOpen(false);
    if (!targetYear) {
      const entYears = yearsByEntity[entity.id];
      if (entYears && entYears.length > 0) {
        targetYear = entYears[0].year;
      } else {
        targetYear = currentYear || 2026;
      }
    }
    await switchYearAtomic(targetYear, entity);
  };

  const handleGoToAllFondi = () => {
    setIsDropdownOpen(false);
    setScopeAndTab(NavigationScope.FONDO, 'fondiEnti');
  };

  return (
    <div data-fund-sticky-chrome className="bg-white border-b border-slate-200 sticky top-16 z-30 px-4 sm:px-6 transition-colors">
      <div className="max-w-[1600px] mx-auto min-h-[56px] py-1.5 flex flex-wrap md:flex-nowrap items-center justify-between gap-2 sm:gap-3">
        
        {/* Sinistra: Ritorno a Tutti i Fondi + Breadcrumb pagina + Nome Ente e Anno */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 w-full md:w-auto md:flex-1">
          <button
            onClick={handleGoToAllFondi}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors border border-slate-200 shrink-0"
            aria-label="Tutti i Fondi degli enti"
            data-testid="back-to-fondi-enti-btn"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="hidden xl:inline">Tutti i Fondi</span>
          </button>

          <div className="h-4 w-px bg-slate-200 hidden sm:block shrink-0" />

          {/* Breadcrumb + Ente + Anno + Stato */}
          <div className="min-w-0 flex-1 flex items-center gap-x-2 gap-y-1 flex-wrap md:flex-nowrap">
            {pageTitle && (
              <>
                <span className="text-[13px] font-semibold text-slate-900 truncate max-w-[150px] lg:max-w-[240px] shrink-0" title={pageTitle}>
                  {pageTitle}
                </span>
                <span className="text-slate-300 text-xs shrink-0" aria-hidden="true">/</span>
              </>
            )}
            <h2 className="text-[13px] font-semibold text-slate-700 leading-tight flex items-baseline gap-x-1.5 min-w-0">
              {currentEntity ? (
                <>
                  <button type="button" className="min-w-0 max-w-[180px] sm:max-w-[240px] xl:max-w-[360px] truncate text-left underline decoration-dotted underline-offset-4 hover:text-[#C8102E]" aria-expanded={showFullName} aria-controls={identityId} onClick={() => setShowFullName(v => !v)} aria-label={`Consulta nome completo: ${currentEntity.name}`}>
                    {currentEntity.name}
                  </button>
                  <span className="text-slate-300 font-normal mx-0.5 shrink-0">·</span>
                  <span className="text-slate-600 whitespace-nowrap shrink-0 fp-tabular">Fondo {currentYear || 2026}</span>
                </>
              ) : (
                <span className="text-amber-700">Nessun fondo selezionato</span>
              )}
            </h2>

            {currentEntity && (
              <span
                data-testid="contextbar-status-badge"
                className={`inline-flex items-center px-2 py-0.5 rounded-[6px] text-[11px] font-semibold shrink-0 ${
                  isClosed
                    ? 'bg-slate-100 text-slate-700 border border-slate-300'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {isClosed ? 'Chiuso' : 'In lavorazione'}
              </span>
            )}
          </div>
        </div>

        {currentEntity && <div hidden={!showFullName} id={identityId} className="order-last w-full rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-3 text-[13px] break-words mb-1.5" data-testid="full-entity-name">
          <strong>{currentEntity.name}</strong> · Fondo <span className="fp-tabular">{currentYear}</span> · {isClosed ? 'Chiuso — sola lettura' : 'In lavorazione'}
          {isAdmin && currentEntity.user_id !== currentUser.id && <p>Ente di altro utente. Proprietario: {userProfiles[currentEntity.user_id]?.name || 'altro utente'}</p>}
        </div>}
        {isAdmin && currentEntity && currentEntity.user_id !== currentUser.id && <span className="text-xs text-slate-600" data-testid="foreign-owner-context">Ente di altro utente</span>}

        {/* Destra: Stato salvataggio + Cambia Fondo + Unico CTA primario Salva bozza + Menu mobile */}
        <div className="flex items-center gap-2 ml-auto shrink-0">
          {saveMessage && (
            <span
              role={saveMessage.type === 'success' ? 'status' : 'alert'}
              className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-xs font-medium ${
                saveMessage.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              {saveMessage.type === 'success'
                ? <CheckCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                : <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              <span className="max-w-[200px] truncate">{saveMessage.text}</span>
            </span>
          )}

          {!saveMessage && (
            <div className="hidden 2xl:flex items-center text-xs font-medium">
              {isClosed ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-slate-100 text-slate-600 border border-slate-200 text-xs">
                  <Lock className="w-3 h-3 text-slate-500 shrink-0" strokeWidth={1.75} />
                  Sola lettura
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] bg-[#F8F9FA] text-slate-500 border border-slate-200 text-xs">
                  Salvataggio automatico
                </span>
              )}
            </div>
          )}

          {/* Dropdown Unificato: [ Cambia Fondo ▾ ] */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => {
                if (!isDropdownOpen) {
                  setAdminFilter('mine');
                  setSearchQuery('');
                }
                setIsDropdownOpen(!isDropdownOpen);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
              data-testid="area-fondo-entity-selector"
              aria-expanded={isDropdownOpen}
              aria-controls={isDropdownOpen ? selectorId : undefined}
              onKeyDown={e => { if(e.key === 'Escape') { setIsDropdownOpen(false); e.currentTarget.focus(); } }}
              aria-haspopup="true"
            >
              <Layers className="w-3.5 h-3.5 text-slate-500 shrink-0" strokeWidth={1.75} />
              <span>Cambia Fondo</span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {isDropdownOpen && (
              <div id={selectorId} onKeyDown={e => { if(e.key === 'Escape') { e.stopPropagation(); setIsDropdownOpen(false); dropdownRef.current?.querySelector('button')?.focus(); } }} className="absolute right-0 mt-1.5 w-[min(20rem,calc(100vw-2rem))] sm:w-96 bg-white rounded-[8px] border border-slate-200 py-3 z-50">
                <div className="px-3 pb-2 border-b border-slate-100">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2" />
                    <input
                      aria-label="Cerca ente per cambiare Fondo"
                      type="text"
                      placeholder="Cerca ente..."
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8F9FA] border border-slate-200 rounded-[6px] focus:outline-none focus:border-[#C8102E] text-slate-900"
                      autoFocus
                    />
                  </div>

                  {/* Filtri Admin: Tutti | Miei | Altri */}
                  {isAdmin && (
                    <div className="flex gap-1.5 mt-2">
                      <button
                        type="button"
                        onClick={() => setAdminFilter('all')}
                        className={`flex-1 py-1 px-2 text-[11px] font-semibold rounded-[6px] transition-colors ${
                          adminFilter === 'all'
                            ? 'bg-[#FDF2F4] text-[#C8102E] border border-[#C8102E]/30'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        Tutti ({entities.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminFilter('mine')}
                        className={`flex-1 py-1 px-2 text-[11px] font-semibold rounded-[6px] transition-colors ${
                          adminFilter === 'mine'
                            ? 'bg-[#FDF2F4] text-[#C8102E] border border-[#C8102E]/30'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        Miei ({entities.filter(e => e.user_id === currentUser.id).length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminFilter('others')}
                        className={`flex-1 py-1 px-2 text-[11px] font-semibold rounded-[6px] transition-colors ${
                          adminFilter === 'others'
                            ? 'bg-[#FDF2F4] text-[#C8102E] border border-[#C8102E]/30'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        Altri ({entities.filter(e => e.user_id !== currentUser.id).length})
                      </button>
                    </div>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto px-1.5 py-1 space-y-1">
                  {filteredEntities.length === 0 ? (
                    <div className="text-center py-6 text-xs text-slate-400">
                      Nessun ente trovato
                    </div>
                  ) : (
                    filteredEntities.map((entity: any) => {
                      const isSelectedEntity = entity.id === currentEntity?.id;
                      const isMine = entity.user_id === currentUser.id;
                      const owner = isMine ? 'me' : (userProfiles[entity.user_id]?.name || 'altro utente');
                      const years = yearsByEntity[entity.id] || [
                        { year: 2026, status: 'OPEN', hasAmounts: false }
                      ];

                      return (
                        <div
                          key={entity.id}
                          className={`p-2 rounded-[6px] transition-colors ${
                            isSelectedEntity
                              ? 'bg-[#FDF2F4] border border-[#C8102E]/25'
                              : 'hover:bg-slate-50 border border-transparent'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleSelectFondo(entity)}
                              className="min-w-0 text-left flex-1"
                              title={`Apri ${entity.name}`}
                            >
                              <p className="truncate font-semibold text-slate-900 text-xs hover:text-[#C8102E]">
                                {entity.name}
                              </p>
                              {isAdmin && (
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                  {isMine ? (
                                    <span className="text-slate-700 font-medium">Proprietario: tu</span>
                                  ) : (
                                    <span>Proprietario: {owner}</span>
                                  )}
                                </p>
                              )}
                            </button>
                            {isSelectedEntity && <Check className="w-4 h-4 text-[#C8102E] shrink-0" />}
                          </div>

                          {/* Selettore rapido annualità (Tupla Ente + Anno) */}
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5 pt-1.5 border-t border-slate-100">
                            {years.map(y => {
                              const isCurrentFondo = isSelectedEntity && currentYear === y.year;
                              const yearIsClosed = y.status === 'CLOSED';

                              return (
                                <button
                                  key={y.year}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectFondo(entity, y.year);
                                  }}
                                  className={`px-2 py-0.5 rounded-[6px] text-[11px] font-semibold inline-flex items-center gap-1 fp-tabular transition-colors ${
                                    isCurrentFondo
                                      ? 'bg-[#C8102E] text-white'
                                      : yearIsClosed
                                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                                  }`}
                                  title={`Apri ${entity.name} · Fondo ${y.year}`}
                                  data-testid={`select-fondo-${entity.id}-${y.year}`}
                                >
                                  <span>{y.year}</span>
                                  <span className="text-[9px] opacity-80">
                                    {yearIsClosed ? '🔒' : '●'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Link a Tutti i Fondi degli enti */}
                <div className="px-3 pt-2 border-t border-slate-100 text-right">
                  <button
                    onClick={handleGoToAllFondi}
                    className="text-xs font-semibold text-[#C8102E] hover:text-[#9E0B22] hover:underline"
                    data-testid="popover-to-fondi-enti"
                  >
                    Vedi tutti i Fondi degli enti →
                  </button>
                </div>
              </div>
            )}
          </div>

          {showSaveAction && onSave && (
            <button
              type="button"
              onClick={onSave}
              disabled={saveDisabled || isSaving}
              data-testid="save-draft-btn"
              title={isClosed ? 'Annualità chiusa (sola lettura)' : undefined}
              className={`px-3.5 py-1.5 rounded-[6px] text-xs font-semibold transition-colors flex items-center gap-1.5 shrink-0 ${
                isClosed
                  ? 'bg-slate-300 text-slate-700 cursor-not-allowed'
                  : 'bg-[#C8102E] hover:bg-[#9E0B22] text-white disabled:opacity-60 disabled:cursor-not-allowed'
              }`}
            >
              <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{isClosed ? 'Annualità Chiusa' : isSaving ? 'Salvataggio...' : saved ? 'Salvato' : 'Salva bozza'}</span>
            </button>
          )}

          {/* Pulsante Drawer Mobile & Tablet (visibile per < 1024px): [ ☰ Sezioni ] */}
          <button
            onClick={onToggleMobileMenu}
            className="lg:hidden flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-200 hover:bg-slate-200 transition-colors"
            aria-label="Apri sezioni Area Fondo"
            aria-expanded={mobileMenuOpen}
            aria-controls={mobileMenuOpen ? mobileMenuId : undefined}
            data-testid="area-fondo-mobile-menu-btn"
          >
            <Menu className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">Sezioni</span>
          </button>

        </div>
      </div>
    </div>
  );
};
