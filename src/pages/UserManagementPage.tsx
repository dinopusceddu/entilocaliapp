import {Requests} from '../hub/Center';
import {hub} from '../hub/core';
import React, { useState, useEffect } from 'react';
import { useAppContext } from '../contexts/AppContext';


import { supabase } from '../services/supabase';
import { UserRole } from '../types.ts';
import { isGlobalAdmin, canAccessAdminArea } from '../application/policies/authorizationPolicy';
import { AlertCircle, CheckCircle, Shield, User as UserIcon, Key, Trash2, ChevronRight, ChevronDown, Calendar, Database } from 'lucide-react';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import { Button } from '../components/shared/Button';
import { Input } from '../components/shared/Input';
import { RagDocumentManager } from '../components/admin/RagDocumentManager';

function ChatLimits({ users }: { users: {id: string; email?: string}[] }) {
    const [limit, setLimit] = useState('');
    const [usage, setUsage] = useState<Record<string, {today: number; month: number}>>({});
    const [status, setStatus] = useState('');
    const [busy, setBusy] = useState(false);
    async function load(value?: number) {
        setBusy(true);
        try {
            const { data, error } = await supabase.rpc('chat_admin', { p_limit: value ?? null });
            if (error || !data) throw error;
            setLimit(String(data.limit));
            setUsage(data.usage || {});
            setStatus(value == null ? '' : 'Limite salvato.');
        } catch {
            setStatus('Impossibile aggiornare le quote. Riprova.');
        } finally { setBusy(false); }
    }
    useEffect(() => { void load(); }, []);
    return <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <h2 className="font-semibold">Consumi chat Gemini</h2>
        <form className="flex flex-wrap gap-3 items-end" onSubmit={e => { e.preventDefault(); void load(Number(limit)); }}>
            <label>Risposte al giorno per utente
                <input className="block border rounded px-2 py-1" type="number" min={1} max={10000} required
                    value={limit} disabled={busy} onChange={e => setLimit(e.target.value)} />
            </label>
            <button disabled={busy} className="bg-[#C8102E] text-white rounded px-3 py-2">Salva limite</button>
            <button disabled={busy} type="button" onClick={() => void load()}>Aggiorna consumi</button>
        </form>
        <p role="status">{status}</p>
        <p className="text-sm">Solo risposte completate. Il conteggio giornaliero riparte a mezzanotte, ora italiana.</p>
        <ul className="text-sm">{Object.entries(usage).map(([id, counts]) =>
            <li key={id}>{users.find(u => u.id === id)?.email ?? id} · Oggi {counts.today} · Mese {counts.month}</li>)}</ul>
    </section>;
}

export const UserManagementPage: React.FC = () => {
    const { state, deleteEntity, deleteYear } = useAppContext();
    const [users, setUsers] = useState<any[]>([]);
    const [allEntities, setAllEntities] = useState<any[]>([]);
    const [entityYears, setEntityYears] = useState<Record<string, number[]>>({}); // Map entityId -> years[]
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [expandedUserId, setExpandedUserId] = useState<string | null>(null);

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            // Fetch Profiles (Global users)
            const { data: usersData, error: usersError } = await supabase
                .from('profiles')
                .select('*')
                .order('updated_at', { ascending: false });

            if (usersError) throw usersError;
            setUsers(usersData || []);

            // Fetch Entities
            const { data: entitiesData, error: entitiesError } = await supabase
                .from('entities')
                .select('*')
                .order('name');

            if (entitiesError) throw entitiesError;
            setAllEntities(entitiesData || []);

            // Fetch Years for all entities
            const { data: yearsData, error: yearsError } = await supabase
                .from('user_app_state')
                .select('entity_id, current_year');

            if (yearsError) throw yearsError;

            // Group years by entity
            const yearsMap: Record<string, number[]> = {};
            yearsData?.forEach((item: any) => {
                if (item.entity_id) {
                    if (!yearsMap[item.entity_id]) {
                        yearsMap[item.entity_id] = [];
                    }
                    if (!yearsMap[item.entity_id].includes(item.current_year)) {
                        yearsMap[item.entity_id].push(item.current_year);
                    }
                }
            });
            // Sort years
            Object.keys(yearsMap).forEach(key => {
                yearsMap[key].sort((a, b) => b - a);
            });

            setEntityYears(yearsMap);

        } catch (err: any) {
            console.error("Error fetching data:", err);
            setError(`Impossibile caricare i dati. Errore: ${err.message || JSON.stringify(err)}`);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const toggleExpandUser = (userId: string) => {
        if (expandedUserId === userId) {
            setExpandedUserId(null);
        } else {
            setExpandedUserId(userId);
        }
    };

    const handleUpdateRole = async (userId: string, newRole: UserRole) => {
        setSuccessMessage(null);
        setError(null);
        try {
            const body=window.prompt('Motivazione del conferimento o della revoca dell’incarico regionale')?.trim()
            if(!body)return
            const saved = await hub('role',{id:userId,enable:newRole===UserRole.ADMIN,body})
            if(saved?.id!==userId || saved.role!==newRole)throw Error('Incarico non confermato')
            if(userId===state.currentUser.id){window.location.reload();return}
            // profiles is the authorization authority. Historical snapshot descriptions
            // must not be rewritten as a side effect of changing an account role.

            setSuccessMessage(`Ruolo aggiornato a ${newRole} per l'utente.`);
            fetchData();
        } catch (err: any) {
            console.error("Error updating role:", err);
            setError("Errore durante l'aggiornamento del ruolo.");
        }
    };

    const handleDeleteUser = async (_userId: string) => {
        setSuccessMessage(null);
        setError('Cancellazione account sospesa nel candidato: il percorso Auth/CASCADE richiede un contratto versionato e una qualificazione separata. Nessun account è stato eliminato.');
    };
    const handleDeleteEntity = async (entityId: string) => {
        setSuccessMessage(null); setError(null);
        if (await deleteEntity(entityId)) {
            setSuccessMessage('Ente eliminato con conferma del server.');
            await fetchData();
        } else setError('Cancellazione non completata. I dati della vista sono stati conservati.');
    };
    const handleDeleteYear = async (entityId: string, year: number) => {
        setSuccessMessage(null); setError(null);
        if (await deleteYear(entityId, year)) {
            setSuccessMessage('Annualità eliminata con conferma del server.');
            await fetchData();
        } else setError('Cancellazione non completata. I dati della vista sono stati conservati.');
    };

    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newUserEmail, setNewUserEmail] = useState('');
    const [newUserPassword, setNewUserPassword] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    const [createError, setCreateError] = useState<string | null>(null);

    const handleCreateUser = () => {
        setShowCreateModal(true);
        setCreateError(null);
        setSuccessMessage(null);
    };

    const submitCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsCreating(true);
        setCreateError(null);

        try {
            // Call Supabase Edge Function
            const { data, error } = await supabase.functions.invoke('create-user', {
                body: {
                    email: newUserEmail,
                    password: newUserPassword,
                    email_confirm: true // Auto-confirm
                }
            });

            if (error) {
                // If the function validates constraints or throws
                throw new Error(error.message || "Errore nella chiamata alla funzione.");
            }

            if (data && data.error) {
                throw new Error(data.error);
            }

            setSuccessMessage(`Utente ${newUserEmail} creato con successo! Ora puoi assegnargli un ruolo.`);
            setShowCreateModal(false);
            setNewUserEmail('');
            setNewUserPassword('');
            fetchData(); // Refresh list to show new user

        } catch (err: any) {
            console.error("Error creating user:", err);
            setCreateError(err.message || "Impossibile creare l'utente. Assicurati che la Edge Function sia distribuita.");
        } finally {
            setIsCreating(false);
        }
    };

    const [showPasswordModal, setShowPasswordModal] = useState(false);
    const [passwordUpdateUserId, setPasswordUpdateUserId] = useState<string | null>(null);
    const [passwordUpdateEmail, setPasswordUpdateEmail] = useState('');
    const [newPasswordUpdate, setNewPasswordUpdate] = useState('');
    const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
    const [passwordUpdateError, setPasswordUpdateError] = useState<string | null>(null);

    const handleOpenPasswordModal = (user: any) => {
        setPasswordUpdateUserId(user.id);
        setPasswordUpdateEmail(user.email);
        setNewPasswordUpdate('');
        setPasswordUpdateError(null);
        setShowPasswordModal(true);
    };

    const submitUpdatePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsUpdatingPassword(true);
        setPasswordUpdateError(null);

        try {
            const { data, error } = await supabase.functions.invoke('update-password', {
                body: {
                    targetUserId: passwordUpdateUserId,
                    newPassword: newPasswordUpdate
                }
            });

            if (error) throw new Error(error.message || "Errore nella chiamata alla funzione.");
            if (data && data.error) throw new Error(data.error);

            setSuccessMessage(`Password aggiornata per ${passwordUpdateEmail}`);
            setShowPasswordModal(false);
        } catch (err: any) {
            console.error("Error updating password:", err);
            setPasswordUpdateError(err.message || "Impossibile aggiornare la password.");
        } finally {
            setIsUpdatingPassword(false);
        }
    };

    if (!canAccessAdminArea(state.currentUser)) {
        return (
            <div className="flex justify-center items-center h-full text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-[8px] p-4 text-sm font-medium">
                <AlertCircle className="mr-2 w-4 h-4 shrink-0" aria-hidden="true" />
                Accesso Negato. Solo gli amministratori possono visualizzare questa pagina.
            </div>
        );
    }

    return (
        <div className="space-y-6 relative min-w-0">
            {isGlobalAdmin(state.currentUser) && <Requests/>}
            {isGlobalAdmin(state.currentUser) && <ChatLimits users={users} />}
            {/* Create User Modal */}
            {showCreateModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50">
                    <div className="bg-white rounded-[8px] border border-slate-200 p-6 w-full max-w-md m-4">
                        <div className="flex justify-between items-center mb-4 border-b border-slate-200 pb-3">
                            <h3 className="text-base font-bold text-slate-900">Nuovo Utente</h3>
                            <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-700 text-sm">
                                ✕
                            </button>
                        </div>

                        <form onSubmit={submitCreateUser} className="space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                                <Input
                                    value={newUserEmail}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewUserEmail(e.target.value)}
                                    type="email"
                                    required
                                    placeholder="email@esempio.it"
                                    containerClassName="mb-0"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                                <Input
                                    value={newUserPassword}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewUserPassword(e.target.value)}
                                    type="password"
                                    required
                                    placeholder="password123"
                                    minLength={6}
                                    containerClassName="mb-0"
                                />
                            </div>

                            {createError && (
                                <div role="alert" className="text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] p-2.5 rounded-[6px]">
                                    {createError}
                                </div>
                            )}

                            <div className="flex justify-end gap-2 pt-2">
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={() => setShowCreateModal(false)}
                                    disabled={isCreating}
                                >
                                    Annulla
                                </Button>
                                <Button
                                    type="submit"
                                    variant="primary"
                                    isLoading={isCreating}
                                >
                                    Crea Utente
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Update Password Modal */}
            {showPasswordModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50">
                    <div className="bg-white rounded-[8px] border border-slate-200 p-6 w-full max-w-md m-4">
                        <div className="flex justify-between items-center mb-4 border-b border-slate-200 pb-3">
                            <h3 className="text-base font-bold text-slate-900">Cambia Password</h3>
                            <button onClick={() => setShowPasswordModal(false)} className="text-slate-400 hover:text-slate-700 text-sm">
                                ✕
                            </button>
                        </div>
                        <p className="text-sm text-slate-600 mb-4">
                            Aggiorna la password per l&apos;utente <strong>{passwordUpdateEmail}</strong>.
                        </p>

                        <form onSubmit={submitUpdatePassword} className="space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">Nuova Password</label>
                                <Input
                                    value={newPasswordUpdate}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewPasswordUpdate(e.target.value)}
                                    type="password"
                                    required
                                    placeholder="Nuova password sicura"
                                    minLength={6}
                                    containerClassName="mb-0"
                                />
                            </div>

                            {passwordUpdateError && (
                                <div role="alert" className="text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] p-2.5 rounded-[6px]">
                                    {passwordUpdateError}
                                </div>
                            )}

                            <div className="flex justify-end gap-2 pt-2">
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={() => setShowPasswordModal(false)}
                                    disabled={isUpdatingPassword}
                                >
                                    Annulla
                                </Button>
                                <Button
                                    type="submit"
                                    variant="primary"
                                    isLoading={isUpdatingPassword}
                                >
                                    Aggiorna Password
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <div className="flex flex-wrap justify-between items-center border-b border-slate-200 pb-4 gap-3">
                <div>
                    <h2 className="text-slate-900 text-xl font-bold tracking-tight">Gestione Utenti</h2>
                    <p className="text-slate-600 text-sm mt-0.5">Gestisci i ruoli, i permessi e gli enti degli utenti.</p>
                </div>
                <div className="flex gap-2">
                    <Button onClick={handleCreateUser} variant="primary" size="sm">
                        + Nuovo Utente
                    </Button>
                    <Button onClick={fetchData} variant="secondary" size="sm">
                        Aggiorna Lista
                    </Button>
                </div>
            </div>

            {error && (
                <div role="alert" className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] p-4 rounded-[8px] flex items-center text-sm">
                    <AlertCircle className="w-4 h-4 mr-2 shrink-0" aria-hidden="true" />
                    {error}
                </div>
            )}

            {successMessage && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-4 rounded-[8px] flex items-center text-sm">
                    <CheckCircle className="w-4 h-4 mr-2 shrink-0 text-emerald-700" aria-hidden="true" />
                    {successMessage}
                </div>
            )}

            {loading ? (
                <div className="flex justify-center">
                    <LoadingSpinner text="Caricamento dati..." />
                </div>
            ) : (
                <div className="bg-white border border-slate-200 rounded-[8px] overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-[#F8F9FA]">
                            <tr>
                                <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider w-9"></th>
                                <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Email / User ID</th>
                                <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Ultimo Accesso</th>
                                <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">Ruolo</th>
                                <th className="px-3 py-2.5 text-right text-xs font-semibold text-slate-600 uppercase tracking-wider">Azioni</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-slate-200">
                            {users.map((user) => {
                                const userEntities = allEntities.filter(e => e.user_id === user.id);
                                const isExpanded = expandedUserId === user.id;

                                return (
                                    <React.Fragment key={user.id}>
                                        <tr className={isExpanded ? "bg-[#F8F9FA]" : "hover:bg-[#F8F9FA]"}>
                                            <td className="px-3 py-2.5 whitespace-nowrap text-sm text-slate-500">
                                                <button
                                                    onClick={() => toggleExpandUser(user.id)}
                                                    className="text-slate-500 hover:text-slate-800 focus:outline-none"
                                                    title={isExpanded ? "Chiudi dettagli" : "Mostra enti"}
                                                >
                                                    {isExpanded ? (
                                                        <ChevronDown className="w-4 h-4" />
                                                    ) : (
                                                        <ChevronRight className="w-4 h-4" />
                                                    )}
                                                </button>
                                            </td>
                                            <td className="px-3 py-2.5 text-sm text-slate-900 max-w-[240px]">
                                                <div className="flex flex-col min-w-0">
                                                    <span className="font-medium text-slate-900 truncate">{user.email || 'N/A'}</span>
                                                    <span className="text-xs text-slate-500 font-mono truncate" title={user.id}>{user.id}</span>
                                                </div>
                                                {user.id === state.currentUser.id && <span className="mt-1 inline-flex text-[11px] font-semibold bg-[#FDF2F4] text-[#C8102E] border border-[#C8102E]/20 px-2 py-0.5 rounded-[6px]">Tu</span>}
                                            </td>
                                            <td className="px-3 py-2.5 whitespace-nowrap text-xs text-slate-600 fp-tabular">
                                                {new Date(user.updated_at).toLocaleDateString('it-IT')} {new Date(user.updated_at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}
                                            </td>
                                            <td className="px-3 py-2.5 whitespace-nowrap">
                                                <span className={`px-2 py-0.5 inline-flex text-xs font-semibold rounded-[6px] border ${isGlobalAdmin(user) ? 'bg-[#FDF2F4] text-[#C8102E] border-[#C8102E]/25' : 'bg-slate-100 text-slate-700 border-slate-200'
                                                    }`}>
                                                    {user.role}
                                                </span>
                                            </td>
                                            <td className="px-3 py-2.5 text-right text-sm font-medium">
                                                <div className="flex flex-wrap justify-end gap-1.5 items-center">
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    onClick={() => handleOpenPasswordModal({...user, user_id: user.id})}
                                                    title="Cambia Password"
                                                >
                                                    <div className="flex items-center">
                                                        <Key className="w-3 h-3 mr-1" /> Pwd
                                                    </div>
                                                </Button>

                                                {!isGlobalAdmin(user) ? (
                                                    <Button
                                                        size="sm"
                                                        variant="secondary"
                                                        onClick={() => handleUpdateRole(user.id, UserRole.ADMIN)}
                                                    >
                                                        <Shield className="w-3 h-3 mr-1" /> Promuovi a incaricato regionale
                                                    </Button>
                                                ) : (
                                                    <Button
                                                        size="sm"
                                                        variant="secondary"
                                                        onClick={() => handleUpdateRole(user.id, UserRole.GUEST)}
                                                        disabled={user.id === state.currentUser.id}
                                                    >
                                                        <UserIcon className="w-3 h-3 mr-1" /> Revoca incarico
                                                    </Button>
                                                )}

                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    onClick={() => handleDeleteUser(user.id)}
                                                    className="text-[#991B1B] border-[#FECACA] hover:bg-[#FEF2F2]"
                                                    disabled={user.id === state.currentUser.id}
                                                >
                                                    Elimina
                                                </Button>
                                                </div>
                                            </td>
                                        </tr>
                                        {/* Expanded Row for Entities */}
                                        {isExpanded && (
                                            <tr className="bg-[#F8F9FA] border-t border-slate-200">
                                                <td colSpan={5} className="px-6 py-4">
                                                    <div className="ml-6 border-l-2 border-slate-300 pl-4">
                                                        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-3 flex items-center fp-tabular">
                                                            <Database className="w-4 h-4 mr-2" />
                                                            Enti Gestiti ({userEntities.length})
                                                        </h4>
                                                        {userEntities.length > 0 ? (
                                                            <div className="space-y-3">
                                                                {userEntities.map(entity => {
                                                                    const years = entityYears[entity.id] || [];
                                                                    return (
                                                                        <div key={entity.id} className="bg-white border border-slate-200 rounded-[8px] p-4">
                                                                            <div className="flex justify-between items-center mb-3">
                                                                                <h5 className="font-semibold text-slate-900 text-sm">{entity.name}</h5>
                                                                                <Button
                                                                                    size="sm"
                                                                                    variant="secondary"
                                                                                    className="text-[#991B1B] border-[#FECACA] hover:bg-[#FEF2F2]"
                                                                                    onClick={() => handleDeleteEntity(entity.id)}
                                                                                >
                                                                                    <Trash2 className="w-3.5 h-3.5 mr-1" /> Elimina Ente
                                                                                </Button>
                                                                            </div>

                                                                            {/* Years List */}
                                                                            <div className="bg-[#F8F9FA] border border-slate-200 rounded-[6px] p-3">
                                                                                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center fp-tabular">
                                                                                    <Calendar className="w-3 h-3 mr-1" /> Anni ({years.length})
                                                                                </div>
                                                                                {years.length > 0 ? (
                                                                                    <div className="flex flex-wrap gap-2">
                                                                                        {years.map(year => (
                                                                                            <div key={year} className="inline-flex items-center bg-white border border-slate-300 rounded-[6px] px-2.5 py-1 text-xs group fp-tabular">
                                                                                                <span className="font-semibold text-slate-800">{year}</span>
                                                                                                <button
                                                                                                    onClick={() => handleDeleteYear(entity.id, year)}
                                                                                                    className="ml-2 text-slate-400 hover:text-[#991B1B] opacity-0 group-hover:opacity-100 transition-opacity"
                                                                                                    title={`Elimina anno ${year}`}
                                                                                                >
                                                                                                    <Trash2 className="w-3 h-3" />
                                                                                                </button>
                                                                                            </div>
                                                                                        ))}
                                                                                    </div>
                                                                                ) : (
                                                                                    <span className="text-xs text-slate-500">Nessun dato annuale salvato.</span>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        ) : (
                                                            <p className="text-xs text-slate-500">Nessun ente creato da questo utente.</p>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            <RagDocumentManager />
        </div>
    );
};
