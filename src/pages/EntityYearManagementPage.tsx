import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { Card } from '../components/shared/Card';
import { Button } from '../components/shared/Button';
import { Input } from '../components/shared/Input';
import { Alert } from '../components/shared/Alert';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import {
    Plus,
    Building2,
    Calendar,
    Trash2,
    Edit3,
    CheckCircle2,
    History,
    Lock,
    Unlock,
    Globe,
    User
} from 'lucide-react';
import { supabase } from '../services/supabase';
import { filterEntitiesByScope, isGlobalAdmin } from '../application/policies/authorizationPolicy';
import { NavigationScope } from '../domain';

export const EntityYearManagementPage: React.FC = () => {
    const {
        state,
        createEntity,
        renameEntity,
        deleteEntity,
        deleteYear,
        setScopeAndTab,
        closeCurrentYear,
        closureReadiness,
        switchYearAtomic,
        switchYearAfterClosure
    } = useAppContext();

    const { entities, currentEntity, currentYear, currentUser } = state;

    // MOD-037C11: toggle ADMIN per la visibilità degli enti.
    // Default false = solo i propri enti. true = tutti gli enti del sistema.
    const [showAllEntities, setShowAllEntities] = useState<boolean>(false);
    const isAdmin = isGlobalAdmin(currentUser);

    // Lista enti filtrata in base al ruolo e alla scelta dell'ADMIN
    const visibleEntities = filterEntitiesByScope(entities, currentUser, showAllEntities);

    const [selectedEntityId, setSelectedEntityId] = useState<string>(currentEntity?.id || '');
    const [isCreatingEntity, setIsCreatingEntity] = useState(false);
    const [newEntityName, setNewEntityName] = useState('');
    const [editingEntityId, setEditingEntityId] = useState<string | null>(null);
    const [editName, setEditName] = useState('');

    const [newYear, setNewYear] = useState<number>(new Date().getFullYear() + 1);
    const [entityYears, setEntityYears] = useState<{ year: number; status: string }[]>([]);
    const [isLoadingYears, setIsLoadingYears] = useState(false);
    const [closedNavigation, setClosedNavigation] = useState<{ entityId: string; closedYear: number; nextYear: number } | null>(null);

    useEffect(() => {
        if (closedNavigation && (currentEntity?.id !== closedNavigation.entityId || currentYear === closedNavigation.nextYear)) {
            setClosedNavigation(null);
        }
    }, [closedNavigation, currentEntity?.id, currentYear]);

    // Sync selected entity with current entity on load or if selected entity is deleted
    useEffect(() => {
        // MOD-037C11-FIX0: usiamo entities (tutti) per evitare reset silenziosi durante il toggle
        if (currentEntity && (selectedEntityId === '' || !entities.find(e => e.id === selectedEntityId))) {
            setSelectedEntityId(currentEntity.id);
        }
    }, [currentEntity, entities, selectedEntityId]);

    const activeRequestIdRef = useRef(0);

    const loadYearsForEntity = useCallback(async (entityId: string) => {
        if (!entityId) return;
        const reqId = ++activeRequestIdRef.current;
        setIsLoadingYears(true);
        try {
            const query = supabase
                .from('user_app_state')
                .select('current_year, fund_data')
                .eq('entity_id', entityId);

            const { data, error } = await query.order('current_year', { ascending: false });

            if (error) throw error;
            if (reqId === activeRequestIdRef.current) {
                setEntityYears(data ? data.map(d => ({
                    year: d.current_year,
                    status: (d.fund_data as any)?.metadata?.snapshotStatus ?? 'STORICO'
                })) : []);
            }
        } catch (err) {
            console.error("Error loading years for entity:", err);
        } finally {
            if (reqId === activeRequestIdRef.current) {
                setIsLoadingYears(false);
            }
        }
    }, [state.currentUser.id, state.currentUser.role]);

    // Load available years for the selected entity
    useEffect(() => {
        loadYearsForEntity(selectedEntityId);
    }, [selectedEntityId, loadYearsForEntity]);

    const handleCreateEntity = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newEntityName.trim()) {
            const created = await createEntity(newEntityName);
            if (!created) return;
            setNewEntityName('');
            setIsCreatingEntity(false);
        }
    };

    const handleRename = async (id: string) => {
        if (editName.trim()) {
            await renameEntity(id, editName);
            setEditingEntityId(null);
        }
    };

    const handleCreateYear = async () => {
        const year = newYear;
        if (isNaN(year) || year < 2000 || year > 2100) return;

        if (selectedEntityId) {
            const ent = entities.find(e => e.id === selectedEntityId);
            if (ent) {
                const switched = await switchYearAtomic(year, ent);
                if (switched) {
                    setEntityYears(prev => {
                        const withCreatedYear = prev.some(y => y.year === year)
                            ? prev
                            : [{ year, status: 'OPEN' }, ...prev];
                        return withCreatedYear.sort((a, b) => b.year - a.year);
                    });
                    await loadYearsForEntity(ent.id);
                    setNewYear(year + 1);
                }
            }
        }
    };

    const handleActivate = async (entityId: string, year: number) => {
        const entity = entities.find(e => e.id === entityId);
        if (entity) {
            try {
                const activated = await switchYearAtomic(year, entity);
                if (!activated) return;
                // Redirect to Fondo scope as that's the primary use for years
                setScopeAndTab('FONDO' as any, 'fundDetails');
            } catch (err) {
                console.error(`Errore durante switchYearAtomic:`, err);
            }
        }
    };

    const handleCloseYear = async () => {
        if (closureReadiness.status !== 'READY') return;
        try {
            if (!selectedEntityId || !currentYear || selectedEntityId !== currentEntity?.id) {
                alert("Errore: Impossibile identificare l'ente o l'anno attivo. Ricarica la pagina.");
                return;
            }

            const activeEntity = entities.find(e => e.id === selectedEntityId);
            const entName = activeEntity?.name || 'Ente selezionato';

            const message = `Stai per CHIUDERE definitivamente l'esercizio ${currentYear} per ${entName}.\n\n` +
                `Questa operazione:\n` +
                `1. Congela i dati correnti (non saranno più modificabili).\n` +
                `2. Trasferisce il risparmio FAD all'anno ${currentYear + 1}.\n\n` +
                `Procedere?`;

            if (!window.confirm(message)) {
                return;
            }

            const result = await closeCurrentYear();
            if (result.cancelled) return;
            if (result.success) {
                alert(`Esercizio ${currentYear} chiuso con successo!\nRiporto FAD: € ${result.carryForward.toLocaleString('it-IT', { minimumFractionDigits: 2 })}\n\nL'anno successivo ${result.nextYear} è stato preparato.`);
                // Retry navigation independently: the transaction has already completed.
                setClosedNavigation({ entityId: currentEntity!.id, closedYear: result.closedYear, nextYear: result.nextYear });
                await switchYearAfterClosure();
                await loadYearsForEntity(currentEntity!.id);
            } else {
                alert(`Errore durante la chiusura: ${result.error}`);
            }
        } catch (err: any) {
            console.error("UI Error during handleCloseYear:", err);
            alert(`Si è verificato un errore imprevisto: ${err.message || 'Controlla la console del browser'}`);
        }
    };

    return (
        <div className="max-w-[1200px] mx-auto py-6 px-4 space-y-6 animate-fade-in">
            <div className="border-b border-slate-200 pb-5">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">Creazione Enti e Gestione Anni</h1>
                <p className="text-slate-600 mt-1 text-sm">
                    Amministra i tuoi enti e le relative annualità in un unico posto.
                </p>
            </div>

            {closedNavigation && !state.isLoading && !state.isYearSwitching && (
                <div data-testid="post-close-navigation" className="rounded-[8px] border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 space-y-2">
                    <p>L'esercizio {closedNavigation.closedYear} è chiuso e l'anno {closedNavigation.nextYear} è stato preparato.
                        Il passaggio all'anno successivo non è stato completato. Puoi riprovare senza ripetere la chiusura.</p>
                    <Button variant="secondary" size="sm" onClick={async () => {
                        await switchYearAfterClosure();
                    }}>Apri l'anno {closedNavigation.nextYear}</Button>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                {/* 1. Lista Enti */}
                <div className="lg:col-span-1 space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-[#C8102E]" />
                            {isAdmin && showAllEntities ? 'Tutti gli Enti' : 'I Tuoi Enti'}
                        </h2>
                        <Button variant="secondary" size="sm" onClick={() => setIsCreatingEntity(!isCreatingEntity)}>
                            <Plus className="w-4 h-4" />
                        </Button>
                    </div>

                    {/* MOD-037C11: Banner + toggle visibilità enti — solo per ADMIN */}
                    {isAdmin && (
                        <div className={`rounded-[8px] border px-4 py-3 text-sm flex items-start gap-3 ${
                            showAllEntities
                                ? 'bg-amber-50 border-amber-200 text-amber-900'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}>
                            <div className="mt-0.5 shrink-0">
                                {showAllEntities
                                    ? <Globe className="w-4 h-4 text-amber-500" />
                                    : <User className="w-4 h-4 text-blue-500" />}
                            </div>
                            <div className="flex-1 min-w-0">
                                {showAllEntities ? (
                                    <>
                                        <p className="font-semibold text-amber-900 mb-0.5">Vista globale attiva</p>
                                        <p className="text-xs text-amber-700 leading-snug">
                                            Stai visualizzando tutti gli enti del sistema,
                                            inclusi quelli creati da altri utenti.
                                        </p>
                                        <button
                                            data-testid="toggle-entity-scope-owned"
                                            onClick={() => setShowAllEntities(false)}
                                            className="mt-2 text-xs font-semibold underline text-amber-700 hover:text-amber-900"
                                        >
                                            ← Torna ai miei enti
                                        </button>
                                    </>
                                ) : (
                                    <>
                                        <p className="font-semibold text-blue-900 mb-0.5">Vista personale</p>
                                        <p className="text-xs text-blue-700 leading-snug">
                                            Stai visualizzando solo i tuoi enti.
                                        </p>
                                        <button
                                            data-testid="toggle-entity-scope-all"
                                            onClick={() => setShowAllEntities(true)}
                                            className="mt-2 text-xs font-semibold underline text-blue-700 hover:text-blue-900"
                                        >
                                            Mostra tutti gli enti del sistema →
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    )}

                    {isCreatingEntity && (
                        <Card className="border-primary/20 bg-primary/5">
                            <form onSubmit={handleCreateEntity} className="space-y-4">
                                <Input
                                    label="Nuovo Ente"
                                    placeholder="Es. Comune di..."
                                    value={newEntityName}
                                    onChange={e => setNewEntityName(e.target.value)}
                                    autoFocus
                                />
                                <div className="flex gap-2">
                                    <Button type="submit" size="sm" className="flex-1">Crea</Button>
                                    <Button type="button" variant="secondary" size="sm" onClick={() => setIsCreatingEntity(false)}>Annulla</Button>
                                </div>
                            </form>
                        </Card>
                    )}

                    {/* MOD-037C11-FIX0: Banner per ente selezionato ma non visibile */}
                    {currentEntity && !visibleEntities.find(e => e.id === currentEntity.id) && (
                        <div className="rounded-[8px] border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                            <p className="font-semibold mb-1">Ente selezionato non in elenco</p>
                            <p>L'ente attualmente attivo (<strong>{currentEntity.name}</strong>) appartiene a un altro utente. Attiva <strong>Tutti gli enti del sistema</strong> per visualizzarlo nell'elenco sottostante.</p>
                        </div>
                    )}

                    <div className="space-y-2.5">
                        {visibleEntities.map(entity => (
                            <div
                                key={entity.id}
                                data-testid={`entity-select-${entity.name}`}
                                onClick={() => setSelectedEntityId(entity.id)}
                                className={`p-3.5 rounded-[8px] border transition-colors cursor-pointer group relative ${selectedEntityId === entity.id
                                    ? 'border-[#C8102E] bg-[#FDF2F4]'
                                    : 'border-slate-200 bg-white hover:border-slate-300'
                                    }`}
                            >
                                {editingEntityId === entity.id ? (
                                    <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                                        <Input
                                            value={editName}
                                            onChange={e => setEditName(e.target.value)}
                                            autoFocus
                                        />
                                        <Button size="sm" onClick={() => handleRename(entity.id)}><CheckCircle2 className="w-4 h-4" /></Button>
                                    </div>
                                ) : (
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className={`p-2 rounded-[6px] ${selectedEntityId === entity.id ? 'bg-[#C8102E] text-white' : 'bg-slate-100 text-slate-500'}`}>
                                                <Building2 className="w-4 h-4" />
                                            </div>
                                            <div className="min-w-0">
                                                <span className="font-semibold text-sm text-slate-900 truncate max-w-[150px] block">{entity.name}</span>
                                                {/* MOD-037C11: badge per enti di altri utenti in vista globale */}
                                                {isAdmin && showAllEntities && entity.user_id !== currentUser?.id && (
                                                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-[6px] px-2 py-0.5 mt-0.5">
                                                        <Globe className="w-2.5 h-2.5" /> Ente di altro utente
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
                                            <button
                                                onClick={() => { setEditingEntityId(entity.id); setEditName(entity.name); }}
                                                className="p-1 text-slate-500 hover:text-[#C8102E]"
                                            >
                                                <Edit3 className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => deleteEntity(entity.id)}
                                                className="p-1 text-slate-500 hover:text-[#991B1B]"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                )}
                                {currentEntity?.id === entity.id && (
                                    <span className="absolute -top-2 right-2 bg-emerald-700 text-white text-[10px] px-2 py-0.5 rounded-[6px] font-semibold uppercase">
                                        Attivo
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                {/* 2. Lista Anni */}
                <div className="lg:col-span-2 space-y-5">
                    {selectedEntityId ? (
                        <>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                                    <History className="w-4 h-4 text-[#C8102E]" />
                                    Annualità per {entities.find(e => e.id === selectedEntityId)?.name}
                                </h2>
                                <div className="flex items-center gap-2">
                                    <Input
                                        type="number"
                                        containerClassName="mb-0"
                                        inputClassName="w-24 h-9 fp-tabular"
                                        value={isNaN(newYear) ? '' : newYear}
                                        onChange={e => {
                                            const v = parseInt(e.target.value);
                                            setNewYear(isNaN(v) ? 0 : v);
                                        }}
                                    />
                                    <Button size="sm" onClick={handleCreateYear}>
                                        <Plus className="w-4 h-4 mr-1" /> Crea Anno
                                    </Button>
                                </div>
                            </div>

                            {isLoadingYears ? (
                                <LoadingSpinner text="Caricamento anni..." />
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {entityYears.length === 0 && (
                                        <div className="col-span-full py-12 text-center bg-[#F8F9FA] rounded-[8px] border border-dashed border-slate-300">
                                            <Calendar className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                                            <p className="text-sm text-slate-500">Nessun anno creato per questo ente.</p>
                                        </div>
                                    )}
                                    {entityYears.map(yearObj => (
                                        <div
                                            key={`${selectedEntityId}-${yearObj.year}`}
                                            className={`p-4 rounded-[8px] border flex flex-col sm:flex-row sm:items-center justify-between group transition-colors gap-4 ${currentEntity?.id === selectedEntityId && currentYear === yearObj.year
                                                ? 'border-emerald-300 bg-emerald-50/40'
                                                : 'border-slate-200 bg-white hover:border-slate-300'
                                                }`}
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className={`size-9 rounded-[6px] flex items-center justify-center ${currentEntity?.id === selectedEntityId && currentYear === yearObj.year
                                                    ? 'bg-emerald-700 text-white'
                                                    : 'bg-slate-100 text-slate-500'
                                                    }`}>
                                                    <Calendar className="w-4 h-4" />
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <p className="text-lg font-bold text-slate-900 fp-tabular" data-testid={`year-title-${yearObj.year}`}>{yearObj.year}</p>
                                                        {yearObj.status === 'CLOSED' ? (
                                                            <span data-testid={`status-badge-${yearObj.year}-closed`} className="flex items-center gap-1 bg-slate-100 text-slate-600 text-[10px] px-2 py-0.5 rounded-[6px] font-semibold uppercase border border-slate-200">
                                                                <Lock className="w-3 h-3" /> Chiuso
                                                            </span>
                                                        ) : (
                                                            <span data-testid={`status-badge-${yearObj.year}-open`} className="flex items-center gap-1 bg-emerald-50 text-emerald-800 text-[10px] px-2 py-0.5 rounded-[6px] font-semibold uppercase border border-emerald-200">
                                                                <Unlock className="w-3 h-3" /> Aperto
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-slate-500">Fondo Salario Accessorio</p>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-end gap-2">
                                                {currentEntity?.id === selectedEntityId && currentYear === yearObj.year ? (
                                                    <div className="flex items-center gap-3">
                                                        {yearObj.status !== 'CLOSED' && closureReadiness.status !== 'ALREADY_CLOSED' && (
                                                            <Button
                                                                data-testid="close-year-button"
                                                                variant="danger"
                                                                size="sm"
                                                                disabled={closureReadiness.status !== 'READY' || state.isLoading}
                                                                onClick={(e) => {
                                                                    e.preventDefault();
                                                                    e.stopPropagation();
                                                                    handleCloseYear();
                                                                }}
                                                            >
                                                                Chiudi Esercizio
                                                            </Button>
                                                        )}
                                                        {yearObj.status !== 'CLOSED' && closureReadiness.primaryReason && (
                                                            <div className="text-sm text-amber-900" data-testid="closure-not-ready">
                                                                <p>{closureReadiness.primaryReason.message}</p>
                                                                <Button variant="secondary" size="sm"
                                                                    onClick={() => setScopeAndTab(NavigationScope.FONDO, closureReadiness.primaryReason!.action.target)}>
                                                                    {closureReadiness.primaryReason.action.label}
                                                                </Button>
                                                            </div>
                                                        )}
                                                        <span data-testid={`badge-active-year-${yearObj.year}`} className="flex items-center gap-1 text-green-600 text-[10px] font-bold uppercase whitespace-nowrap bg-green-50 px-2 py-1 rounded-md border border-green-100">
                                                            <CheckCircle2 className="w-3.5 h-3.5" /> In Uso
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        data-testid={`activate-year-${yearObj.year}`}
                                                        style={{ backgroundColor: '#f3f4f6', color: '#374151', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}
                                                        onClick={() => {
                                                            console.log("Attivazione anno:", yearObj.year);
                                                            handleActivate(selectedEntityId, yearObj.year);
                                                        }}
                                                    >
                                                        Attiva
                                                    </button>
                                                )}
                                                {yearObj.status === 'OPEN' && (
                                                    <button
                                                        className="p-2 text-gray-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                                                        onClick={() => deleteYear(selectedEntityId, yearObj.year)}
                                                        title="Elimina anno"
                                                    >
                                                        <Trash2 className="w-5 h-5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <Alert
                                type="info"
                                title="Informazione"
                                message="L'attivazione di un Ente e di un Anno imposta il contesto globale dell'app. Tutti i dati visualizzati nei moduli saranno relativi alla selezione attiva."
                            />
                        </>
                    ) : (
                        <div className="h-full flex flex-col items-center justify-center py-20 text-center text-gray-400">
                            <Building2 className="w-16 h-16 mb-4 opacity-20" />
                            <p className="text-lg">Seleziona un ente a sinistra per gestirne le annualità</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
