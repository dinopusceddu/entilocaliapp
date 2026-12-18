import { ModalSurface } from '../components/shared/Modal';
import { fondo2027SuspensionMessage, isFondo2027Suspended } from '../application/fondo2027Availability';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope } from '../types';
import type { Entity } from '../domain/entity';
import { isGlobalAdmin } from '../application/policies/authorizationPolicy';
import { fetchUserProfilesMap, UserProfileSummary } from '../services/userProfilesHelper';
import { supabase } from '../services/supabase';
import { hasSavedFundWork } from '../features/wizard2026/entry/detectFundDataPresence';
import {
  ArrowLeft,
  Search,
  Plus,
  Building2,
  Clock,
  ArrowRight,
  MoreVertical,
  Edit2,
  Trash2,
  Sliders,
  Table as TableIcon,
  List as ListIcon,
  Lock
} from 'lucide-react';

interface EntityYearItem {
  year: number;
  status: string;
  hasAmounts: boolean;
}

export const FondiEntiPage: React.FC = () => {
  const a11yId = React.useId();
  const {
    state,
    setScopeAndTab,
    switchYearAtomic,
    createEntity,
    renameEntity,
    deleteEntity
  } = useAppContext();

  const { entities, currentEntity, currentYear, currentUser } = state;
  const isAdmin = isGlobalAdmin(currentUser);

  // Filtri e ricerca
  const [searchTerm, setSearchTerm] = useState('');
  const [adminFilter, setAdminFilter] = useState<'all' | 'mine' | 'others'>('mine');
  const [viewMode, setViewMode] = useState<'list' | 'compact'>('list');

  // Mappa profili utente per admin
  const [userProfiles, setUserProfiles] = useState<Record<string, UserProfileSummary>>({});

  // Annualità caricate per ente (entity_id -> EntityYearItem[])
  const [yearsByEntity, setYearsByEntity] = useState<Record<string, EntityYearItem[]>>({});
  const [yearListStatus, setYearListStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const yearListEmpty = yearListStatus === 'loading' ? 'Caricamento annualità…'
    : yearListStatus === 'error' ? 'Annualità non disponibili' : 'Nessuna annualità';

  // Modali
  const [isNewEntityModalOpen, setIsNewEntityModalOpen] = useState(false);
  const [newEntityName, setNewEntityName] = useState('');
  const [newEntityInitialYear, setNewEntityInitialYear] = useState<number>(2027);

  const [entityForNewYear, setEntityForNewYear] = useState<Entity | null>(null);
  const [newYearValue, setNewYearValue] = useState<number>(2027);

  const openNewYear = (entity: Entity) => {
    const years = yearsByEntity[entity.id] ?? [];
    setNewYearValue(years.some(item => item.year === 2027) ? Math.min(2100, years[0].year + 1) : 2027);
    setEntityForNewYear(entity);
  };

  const [entityToRename, setEntityToRename] = useState<any | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [entityToDelete, setEntityToDelete] = useState<any | null>(null);

  // Menu secondario aperto (entity_id)
  const [activeMenuEntityId, setActiveMenuEntityId] = useState<string | null>(null);
  const [expandedEntities, setExpandedEntities] = useState<Record<string, boolean>>({});
  const menuRef = useRef<HTMLDivElement>(null);

  // Caricamento profili (se admin)
  useEffect(() => {
    if (isAdmin) {
      fetchUserProfilesMap().then(setUserProfiles);
    }
  }, [isAdmin]);

  // Caricamento annualità per gli enti visibili
  useEffect(() => {
    let isCancelled = false;
    const loadAllYears = async () => {
      setYearListStatus('loading');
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
            const hasAmounts = hasSavedFundWork(fd, row.current_year);

            map[entId].push({
              year: row.current_year,
              status: snapshotStatus,
              hasAmounts
            });
          });

          // Ordina anni decrescenti
          Object.keys(map).forEach(id => {
            map[id].sort((a, b) => b.year - a.year);
          });

          setYearsByEntity(map);
          setYearListStatus('ready');
        }
      } catch (err) {
        if (!isCancelled) setYearListStatus('error');
        console.warn('[FondiEntiPage] Errore caricamento annualità:', err);
      }
    };

    loadAllYears();
    return () => { isCancelled = true; };
  }, [entities, isAdmin, currentUser?.id]);

  // Chiusura menu al click esterno
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setActiveMenuEntityId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Progresso bozza locale per l'ultimo lavoro attivo
  const activeContextDraftProgress = useMemo(() => {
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

  // Filtraggio enti in base a ruolo, adminFilter e ricerca
  const scopedEntities = useMemo(() => {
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

    return list;
  }, [entities, isAdmin, currentUser.id, adminFilter]);

  const filteredEntities = useMemo(() => {
    let list = scopedEntities;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(e => {
        const nameMatch = e.name.toLowerCase().includes(q);
        const creator = userProfiles[e.user_id]?.name?.toLowerCase() || '';
        const email = userProfiles[e.user_id]?.email?.toLowerCase() || '';
        return nameMatch || creator.includes(q) || email.includes(q);
      });
    }

    return list;
  }, [scopedEntities, searchTerm, userProfiles]);

  // Conteggi per tab Admin
  const adminCounts = useMemo(() => {
    if (!isAdmin) return { all: 0, mine: 0, others: 0 };
    return {
      all: entities.length,
      mine: entities.filter(e => e.user_id === currentUser.id).length,
      others: entities.filter(e => e.user_id !== currentUser.id).length,
    };
  }, [entities, isAdmin, currentUser.id]);

  // Azione: Apri Fondo specifico (Ente + Anno)
  const handleOpenFondo = async (entity: any, year: number) => {
    if (!await switchYearAtomic(year, entity)) return;
    await setScopeAndTab(NavigationScope.FONDO, 'home');
  };

  // Submit Nuovo Ente
  const handleCreateEntitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEntityName.trim()) return;

    try {
      const createdName = newEntityName.trim();
      const created = await createEntity(createdName);
      if (!created) return;
      setIsNewEntityModalOpen(false);
      setNewEntityName('');

      const targetEntity = created || state.entities.find(ent => ent.name === createdName);
      if (targetEntity) {
        if (!await switchYearAtomic(newEntityInitialYear, targetEntity)) return;
        await setScopeAndTab(NavigationScope.FONDO, 'home');
      }
    } catch (err) {
      console.error('Errore creazione ente:', err);
    }
  };

  // Submit Nuova Annualità per Ente esistente
  const handleCreateYearSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entityForNewYear || isNaN(newYearValue) || newYearValue < 2000 || newYearValue > 2100) return;

    try {
      if (!await switchYearAtomic(newYearValue, entityForNewYear)) return;
      setEntityForNewYear(null);
      setScopeAndTab(NavigationScope.FONDO, 'home');
    } catch (err) {
      console.error('Errore creazione annualità:', err);
    }
  };

  // Submit Rinomina Ente
  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entityToRename || !renameValue.trim()) return;
    try {
      await renameEntity(entityToRename.id, renameValue.trim());
      setEntityToRename(null);
    } catch (err) {
      console.error('Errore rinomina ente:', err);
    }
  };

  // Submit Elimina Ente
  const handleDeleteConfirm = async () => {
    if (!entityToDelete) return;
    try {
      if (!await deleteEntity(entityToDelete.id, { skipConfirm: true })) return;
      setEntityToDelete(null);
    } catch (err) {
      console.error('Errore eliminazione ente:', err);
    }
  };

  const currentEntityYearInfo = useMemo(() => {
    if (!currentEntity?.id || !currentYear) return null;
    const yearList = yearsByEntity[currentEntity.id];
    const found = yearList?.find(y => y.year === currentYear);
    if (found) return found;
    return {
      year: currentYear,
      status: state.fundData?.metadata?.snapshotStatus || 'OPEN',
      hasAmounts: hasSavedFundWork(state.fundData, currentYear),
    };
  }, [currentEntity?.id, currentYear, yearsByEntity, state.fundData]);

  return (
    <div className="w-full max-w-[1200px] mx-auto py-6 px-4 sm:px-6 space-y-8 animate-fade-in pb-16 min-w-0" data-testid="fondi-enti-page">
      
      {/* Intestazione e Ritorno a Toolbox */}
      <div className="space-y-3 border-b border-slate-200 pb-5">
        <button
          onClick={() => setScopeAndTab(NavigationScope.DASHBOARD, 'dashboard')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#C8102E] transition-colors"
          data-testid="btn-back-to-toolbox"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Torna a Toolbox</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#C8102E] mb-1">
              <span>Strumento</span>
              <span>·</span>
              <span>Costituzione e distribuzione del Fondo</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Fondi degli enti
            </h1>
            <p className="text-slate-600 text-sm mt-0.5">
              Seleziona un ente e un&apos;annualità per entrare nella Cabina di regia del Fondo.
            </p>
            {isFondo2027Suspended(2027) && <p role="status" className="mt-2 text-sm text-amber-900">{fondo2027SuspensionMessage}</p>}
          </div>

          <button
            onClick={() => setIsNewEntityModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] text-white text-sm font-semibold transition-colors self-start sm:self-auto"
            data-testid="btn-nuovo-ente"
          >
            <Plus className="w-4 h-4" />
            <span>Nuovo ente</span>
          </button>
        </div>
      </div>

      {/* Box: RIPRENDI IL FONDO (se presente contesto recente) */}
      {currentEntity && currentYear && scopedEntities.some(e => e.id === currentEntity.id) && (
        <div className="rounded-[8px] p-5 bg-white border border-slate-200 border-l-4 border-l-[#C8102E] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Riprendi il Fondo
              </span>
              {currentEntityYearInfo?.status === 'CLOSED' ? (
                <span className="px-2 py-0.5 rounded-[6px] text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                  CHIUSO
                </span>
              ) : currentEntityYearInfo?.hasAmounts ? (
                <span className="px-2 py-0.5 rounded-[6px] text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200 shrink-0">
                  In lavorazione
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-[6px] text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                  Senza importi
                </span>
              )}
            </div>
            <h3 className="text-lg font-bold text-slate-900 break-words fp-tabular">
              {currentEntity.name} · Fondo {currentYear}
            </h3>
            {activeContextDraftProgress && (
              <p className="text-xs text-slate-500 flex items-center gap-1.5 fp-tabular">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Bozza locale su questo dispositivo: {activeContextDraftProgress} passaggi</span>
              </p>
            )}
          </div>

          <button
            onClick={() => handleOpenFondo(currentEntity, currentYear)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] text-white text-sm font-semibold transition-colors w-full sm:w-auto shrink-0"
            data-testid="btn-continua-ultimo-lavoro"
          >
            <span className="fp-tabular">Riprendi il Fondo {currentYear}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Barra di Controllo: Ricerca + Filtri Admin + Switch Vista */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
        {/* Ricerca */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input aria-label={"Cerca ente nel catalogo"}
            type="text"
            placeholder={isAdmin ? "Cerca ente o creatore..." : "Cerca ente..."}
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-[6px] focus:outline-none focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 text-slate-900"
            data-testid="search-enti-input"
          />
        </div>

        {/* Controlli Admin e Vista */}
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <div className="flex items-center p-1 rounded-[6px] bg-[#F8F9FA] border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setAdminFilter('all')}
                className={`px-3 py-1 rounded-[6px] font-semibold transition-colors fp-tabular ${
                  adminFilter === 'all'
                    ? 'bg-[#FDF2F4] text-[#C8102E]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                data-testid="filter-all"
              >
                Tutti ({adminCounts.all})
              </button>
              <button
                type="button"
                onClick={() => setAdminFilter('mine')}
                className={`px-3 py-1 rounded-[6px] font-semibold transition-colors fp-tabular ${
                  adminFilter === 'mine'
                    ? 'bg-[#FDF2F4] text-[#C8102E]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                data-testid="filter-mine"
              >
                Miei ({adminCounts.mine})
              </button>
              <button
                type="button"
                onClick={() => setAdminFilter('others')}
                className={`px-3 py-1 rounded-[6px] font-semibold transition-colors fp-tabular ${
                  adminFilter === 'others'
                    ? 'bg-[#FDF2F4] text-[#C8102E]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                data-testid="filter-others"
              >
                Altri ({adminCounts.others})
              </button>
            </div>
          )}

          {isAdmin && (
            <div className="hidden sm:flex items-center p-1 rounded-[6px] bg-[#F8F9FA] border border-slate-200 text-xs">
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-[6px] transition-colors ${
                  viewMode === 'list'
                    ? 'bg-[#FDF2F4] text-[#C8102E]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Vista a schede"
                data-testid="view-toggle-list"
              >
                <ListIcon className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('compact')}
                className={`p-1.5 rounded-[6px] transition-colors ${
                  viewMode === 'compact'
                    ? 'bg-[#FDF2F4] text-[#C8102E]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Vista tabella compatta"
                data-testid="view-toggle-compact"
              >
                <TableIcon className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* LISTA DEGLI ENTI */}
      {filteredEntities.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-[8px] border border-slate-200 p-8">
          <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h4 className="text-base font-semibold text-slate-900">
            Nessun ente trovato
          </h4>
          <p className="text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-4">
            {searchTerm ? "Nessun ente corrisponde ai criteri di ricerca." : "Inizia creando il tuo primo ente per gestire il Fondo."}
          </p>
          <button
            onClick={() => setIsNewEntityModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] text-white text-sm font-semibold transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Crea nuovo ente</span>
          </button>
        </div>
      ) : viewMode === 'compact' && isAdmin ? (
        /* VISTA COMPATTA TABELLARE (Solo Admin con molti enti) */
        <div className="bg-white rounded-[8px] border border-slate-200 overflow-hidden" data-testid="table-compact-view">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-slate-200 font-semibold text-slate-600 uppercase tracking-wider text-xs">
                  <th className="py-3 px-4">Ente</th>
                  <th className="py-3 px-4">Creatore</th>
                  <th className="py-3 px-4">Annualità del Fondo</th>
                  <th className="py-3 px-4 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredEntities.map(entity => {
                  const isMine = entity.user_id === currentUser.id;
                  const creatorName = isMine ? 'me' : (userProfiles[entity.user_id]?.name || 'altro utente');
                  const years = yearsByEntity[entity.id] ?? [];

                  return (
                    <tr key={entity.id} className="hover:bg-[#F8F9FA] transition-colors">
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {entity.name}
                      </td>
                      <td className="py-3 px-4 text-slate-600 text-xs">
                        {isMine ? (
                          <span className="text-[#C8102E] font-semibold">Creato da: me</span>
                        ) : (
                          <span>Creato da: {creatorName}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          {!years.length && <span className="text-xs text-slate-500">{yearListEmpty}</span>}
                          {years.map(y => (
                            <button
                              key={y.year}
                              onClick={() => handleOpenFondo(entity, y.year)}
                              className={`px-2 py-0.5 rounded-[6px] text-xs font-semibold transition-colors fp-tabular ${
                                y.status === 'CLOSED'
                                  ? 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                                  : y.hasAmounts
                                    ? 'bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                              }`}
                              title={`Apri Fondo ${y.year} per ${entity.name}`}
                            >
                              {y.year} {y.status === 'CLOSED' ? '✓' : ''}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => openNewYear(entity)}
                          className="text-xs font-semibold text-[#C8102E] hover:text-[#9E0B22] hover:underline whitespace-nowrap"
                        >
                          + Annualità
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* VISTA LISTA STRUTTURATA (Default per Utente e Admin) */
        <div className="space-y-3" data-testid="fondi-enti-list">
          {filteredEntities.map(entity => {
            const isMine = entity.user_id === currentUser.id;
            const creatorName = isMine ? 'me' : (userProfiles[entity.user_id]?.name || 'altro utente');
            const allYears = yearsByEntity[entity.id] ?? [];
            const isExpanded = expandedEntities[entity.id] || false;
            const displayedYears = isExpanded || allYears.length <= 2 ? allYears : allYears.slice(0, 2);

            return (
              <div
                key={entity.id}
                className="bg-white rounded-[8px] border border-slate-200 p-4 sm:p-5 hover:border-slate-300 transition-colors space-y-3"
                data-testid={`entity-card-${entity.id}`}
              >
                {/* Riga Intestazione Ente */}
                <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="size-8 rounded-[6px] bg-[#FDF2F4] border border-[#C8102E]/20 text-[#C8102E] flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                        {entity.name}
                      </h3>
                      {isAdmin && (
                        <p className="text-xs text-slate-500">
                          {isMine ? (
                            <span className="text-[#C8102E] font-medium">Creato da: me</span>
                          ) : (
                            <span>Creato da: {creatorName}</span>
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Menu Secondario (⋯) */}
                  <div className="relative">
                    <button
                      onClick={() => setActiveMenuEntityId(activeMenuEntityId === entity.id ? null : entity.id)}
                      className="p-1.5 rounded-[6px] text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                      title="Opzioni ente"
                      aria-label="Opzioni ente"
                      data-testid="menu-actions-btn"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {activeMenuEntityId === entity.id && (
                      <div
                        ref={menuRef}
                        className="absolute right-0 mt-1 w-48 bg-white rounded-[8px] border border-slate-200 py-1 z-30 text-xs"
                        data-testid="entity-dropdown-menu"
                      >
                        <button
                          onClick={() => {
                            setActiveMenuEntityId(null);
                            setEntityToRename(entity);
                            setRenameValue(entity.name);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 hover:bg-[#F8F9FA]"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Rinomina ente</span>
                        </button>
                        <button
                          onClick={() => {
                            setActiveMenuEntityId(null);
                            setScopeAndTab(NavigationScope.DASHBOARD, 'entityYearManagement');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 hover:bg-[#F8F9FA]"
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          <span>Gestione avanzata</span>
                        </button>
                        <button
                          onClick={() => {
                            setActiveMenuEntityId(null);
                            setEntityToDelete(entity);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-[#991B1B] hover:bg-[#FEF2F2]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Elimina ente</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Sotto-righe Annualità */}
                <div className="space-y-2 pt-0.5">
                  {!displayedYears.length && <p className="text-xs text-slate-500">{yearListEmpty}</p>}
                  {displayedYears.map(y => {
                    const isClosed = y.status === 'CLOSED';
                    const hasData = y.hasAmounts;

                    return (
                      <div
                        key={y.year}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-[6px] bg-[#F8F9FA] border border-slate-200 hover:border-slate-300 transition-colors"
                      >
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                          <span className="font-bold text-sm sm:text-base text-slate-900 fp-tabular">
                            {y.year}
                          </span>

                          {isClosed ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] font-semibold bg-slate-200 text-slate-800">
                              <Lock className="w-3 h-3" aria-hidden="true" />
                              CHIUSA
                            </span>
                          ) : hasData ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200">
                              IN LAVORAZIONE
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] font-semibold bg-white text-slate-600 border border-slate-200">
                              SENZA IMPORTI
                            </span>
                          )}
                        </div>

                        {/* CTA Compatta */}
                        <button
                          onClick={() => handleOpenFondo(entity, y.year)}
                          className={`inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-[6px] text-xs font-semibold transition-colors w-full sm:w-auto ${
                            isClosed
                              ? 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-300'
                              : hasData
                                ? 'bg-[#C8102E] hover:bg-[#9E0B22] text-white'
                                : 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-300'
                          }`}
                          data-testid={`btn-open-fondo-${entity.id}-${y.year}`}
                        >
                          <span>{isClosed ? 'Consulta' : hasData ? 'Continua' : 'Apri'}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}

                  {/* Toggle Mostra altre annualità (se > 2) */}
                  {allYears.length > 2 && (
                    <button
                      onClick={() => setExpandedEntities(prev => ({ ...prev, [entity.id]: !isExpanded }))}
                      className="text-xs font-semibold text-[#C8102E] hover:text-[#9E0B22] hover:underline block pt-0.5"
                    >
                      {isExpanded
                        ? 'Mostra meno annualità ▴'
                        : `Mostra altre ${allYears.length - 2} annualità ▾`}
                    </button>
                  )}

                  {/* Bottone + Nuova Annualità per questo ente */}
                  <div className="pt-1">
                    <button
                      onClick={() => openNewYear(entity)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8102E] hover:text-[#9E0B22] hover:underline"
                      data-testid="btn-nuova-annualita"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Nuova annualità</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL: NUOVO ENTE */}
      {isNewEntityModalOpen && (
        <ModalSurface name="Nuovo Ente" onClose={() => setIsNewEntityModalOpen(false)}><div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" data-testid="modal-nuovo-ente">
          <div className="bg-white rounded-[8px] max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                Nuovo Ente
              </h3>
              <button aria-label="Chiudi finestra"
                onClick={() => setIsNewEntityModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-sm"
                data-testid="close-modal-nuovo-ente"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateEntitySubmit} className="space-y-4 text-sm">
              <div>
                <label htmlFor={`${a11yId}-field-1`} className="block text-xs font-medium text-slate-700 mb-1.5">
                  Denominazione dell&apos;Ente
                </label>
                <input id={`${a11yId}-field-1`}
                  type="text"
                  placeholder="Es. Comune di..."
                  value={newEntityName}
                  onChange={e => setNewEntityName(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] bg-white border border-slate-300 focus:outline-none focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 text-slate-900"
                  data-autofocus
                  required
                  data-testid="input-new-entity-name"
                />
              </div>

              <div>
                <label htmlFor={`${a11yId}-field-2`} className="block text-xs font-medium text-slate-700 mb-1.5">
                  Annualità iniziale del Fondo
                </label>
                <input id={`${a11yId}-field-2`}
                  type="number"
                  min={2000}
                  max={2100}
                  value={newEntityInitialYear}
                  onChange={e => setNewEntityInitialYear(parseInt(e.target.value) || 2027)}
                  className="w-full px-3 py-2 rounded-[6px] bg-white border border-slate-300 focus:outline-none focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 text-slate-900 fp-tabular"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsNewEntityModalOpen(false)}
                  className="px-4 py-2 rounded-[6px] bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] text-white text-xs font-semibold transition-colors"
                  data-testid="submit-create-entity"
                >
                  Crea e apri Fondo →
                </button>
              </div>
            </form>
          </div>
        </div></ModalSurface>
      )}

      {/* MODAL: NUOVA ANNUALITÀ */}
      {entityForNewYear && (
        <ModalSurface name="Nuova annualità" onClose={() => setEntityForNewYear(null)}><div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" data-testid="modal-nuova-annualita">
          <div className="bg-white rounded-[8px] max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Nuova annualità
                </h3>
                <p className="text-xs text-slate-500">
                  {entityForNewYear.name}
                </p>
              </div>
              <button aria-label="Chiudi finestra"
                onClick={() => setEntityForNewYear(null)}
                className="text-slate-400 hover:text-slate-700 text-sm"
                data-testid="close-modal-nuova-annualita"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateYearSubmit} className="space-y-4 text-sm">
              <div>
                <label htmlFor={`${a11yId}-field-3`} className="block text-xs font-medium text-slate-700 mb-1.5">
                  Esercizio (Anno)
                </label>
                <input id={`${a11yId}-field-3`}
                  type="number"
                  min={2000}
                  max={2100}
                  value={newYearValue}
                  onChange={e => setNewYearValue(parseInt(e.target.value) || 2027)}
                  className="w-full px-3 py-2 rounded-[6px] bg-white border border-slate-300 focus:outline-none focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 text-slate-900 fp-tabular"
                  data-autofocus
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEntityForNewYear(null)}
                  className="px-4 py-2 rounded-[6px] bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] text-white text-xs font-semibold transition-colors"
                  data-testid="submit-create-year"
                >
                  Continua →
                </button>
              </div>
            </form>
          </div>
        </div></ModalSurface>
      )}

      {/* MODAL: RINOMINA ENTE */}
      {entityToRename && (
        <ModalSurface name="Rinomina Ente" onClose={() => setEntityToRename(null)}><div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-[8px] max-w-md w-full p-6 border border-slate-200 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Rinomina Ente
            </h3>
            <form onSubmit={handleRenameSubmit} className="space-y-4 text-sm">
              <input aria-label={"Nuova denominazione dell’ente"}
                type="text"
                value={renameValue}
                onChange={e => setRenameValue(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] bg-white border border-slate-300 focus:outline-none focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 text-slate-900"
                data-autofocus
                required
              />
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEntityToRename(null)}
                  className="px-4 py-2 rounded-[6px] bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] text-white text-xs font-semibold"
                >
                  Salva
                </button>
              </div>
            </form>
          </div>
        </div></ModalSurface>
      )}

      {/* MODAL: CONFERMA ELIMINAZIONE ENTE */}
      {entityToDelete && (
        <ModalSurface name="Elimina ente" onClose={() => setEntityToDelete(null)}><div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-[8px] max-w-md w-full p-6 border border-[#FECACA] space-y-4">
            <div className="size-9 rounded-[6px] bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] flex items-center justify-center">
              <Trash2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Elimina {entityToDelete.name}?
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Questa operazione eliminerà l&apos;ente e tutte le configurazioni di Fondo ad esso associate.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEntityToDelete(null)}
                className="px-4 py-2 rounded-[6px] bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
              >
                Annulla
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="px-4 py-2 rounded-[6px] bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-semibold"
              >
                Elimina definitivamente
              </button>
            </div>
          </div>
        </div></ModalSurface>
      )}

    </div>
  );
};
