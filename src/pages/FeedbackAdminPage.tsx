import React, { useEffect, useState } from 'react';
import { AppFeedback, FeedbackStatus, FeedbackType } from '../types';
import { canAccessAdminArea } from '../application/policies/authorizationPolicy';
import { getAllFeedback, updateFeedbackStatus, deleteFeedbackAsAdmin } from '../services/feedbackService';
import { Card } from '../components/shared/Card';
import { useAppContext } from '../contexts/AppContext';
import {
    Clock,
    CheckCircle2,
    AlertCircle,
    XCircle,
    MessageSquare,
    Bug,
    Lightbulb,
    ChevronDown,
    ChevronUp,
    Trash2,
    Save
} from 'lucide-react';

export const FeedbackAdminPage: React.FC = () => {
    const { state } = useAppContext();
    const [feedbacks, setFeedbacks] = useState<AppFeedback[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [editingStatus, setEditingStatus] = useState<Record<string, FeedbackStatus>>({});
    const [editingNotes, setEditingNotes] = useState<Record<string, string>>({});
    const [isSaving, setIsSaving] = useState<string | null>(null);
    const [isDeleting, setIsDeleting] = useState<string | null>(null);
    const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);

    const isAdmin = canAccessAdminArea(state.currentUser);

    useEffect(() => {
        loadFeedbacks();
    }, []);

    const loadFeedbacks = async () => {
        setIsLoading(true);
        try {
            const data = await getAllFeedback();
            setFeedbacks(data);

            // Initialize editing states
            const statusMap: Record<string, FeedbackStatus> = {};
            const notesMap: Record<string, string> = {};
            data.forEach(f => {
                statusMap[f.id] = f.status;
                notesMap[f.id] = f.admin_notes || '';
            });
            setEditingStatus(statusMap);
            setEditingNotes(notesMap);
        } catch (err) {
            console.error('Error loading feedbacks:', err);
        } finally {
            setIsLoading(false);
        }
    };

    const handleUpdate = async (id: string) => {
        setIsSaving(id);
        try {
            await updateFeedbackStatus(id, editingStatus[id], editingNotes[id]);
            await loadFeedbacks();
        } catch (err) {
            console.error('Error updating feedback:', err);
        } finally {
            setIsSaving(null);
        }
    };

    const handleDelete = async (id: string) => {
        setIsDeleting(id);
        try {
            await deleteFeedbackAsAdmin(id);
            setFeedbacks(feedbacks.filter(f => f.id !== id));
            setConfirmingDelete(null);
        } catch (err) {
            console.error('Error deleting feedback:', err);
            alert('Errore durante la cancellazione della segnalazione. Verifica i permessi del database.');
        } finally {
            setIsDeleting(null);
        }
    };

    const getStatusIcon = (status: FeedbackStatus) => {
        switch (status) {
            case FeedbackStatus.OPEN: return <Clock size={18} className="text-amber-500" />;
            case FeedbackStatus.IN_PROGRESS: return <AlertCircle size={18} className="text-blue-500" />;
            case FeedbackStatus.RESOLVED: return <CheckCircle2 size={18} className="text-green-500" />;
            case FeedbackStatus.CLOSED: return <XCircle size={18} className="text-slate-400" />;
        }
    };

    const getStatusLabel = (status: FeedbackStatus) => {
        switch (status) {
            case FeedbackStatus.OPEN: return 'Aperto';
            case FeedbackStatus.IN_PROGRESS: return 'In Lavoro';
            case FeedbackStatus.RESOLVED: return 'Risolto';
            case FeedbackStatus.CLOSED: return 'Chiuso';
        }
    };

    const getTypeIcon = (type: FeedbackType) => {
        switch (type) {
            case FeedbackType.BUG: return <Bug size={18} className="text-red-500" />;
            case FeedbackType.FEATURE_REQUEST: return <Lightbulb size={18} className="text-blue-500" />;
            case FeedbackType.CHANGE_REQUEST: return <MessageSquare size={18} className="text-amber-500" />;
        }
    };

    if (!isAdmin) {
        return (
            <Card className="text-center py-12">
                <AlertCircle size={48} className="mx-auto text-red-500 mb-4" />
                <h2 className="text-xl font-bold">Accesso Negato</h2>
                <p className="text-slate-600 mt-2">Questa pagina è riservata agli amministratori.</p>
            </Card>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="flex justify-between items-center border-b border-slate-200 pb-4">
                <div>
                    <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                        Gestione Feedback e Bug
                    </h1>
                    <p className="text-sm text-slate-600 mt-1">Monitora e gestisci le segnalazioni degli utenti.</p>
                </div>
                <button
                    onClick={loadFeedbacks}
                    className="p-2 border border-slate-200 bg-white hover:bg-slate-50 rounded-[6px] transition-colors"
                    title="Aggiorna lista"
                >
                    <Clock size={18} className="text-slate-600" />
                </button>
            </div>

            {isLoading ? (
                <div className="flex justify-center py-20">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#C8102E]"></div>
                </div>
            ) : feedbacks.length === 0 ? (
                <Card className="text-center py-12">
                    <MessageSquare size={40} className="mx-auto text-slate-300 mb-3" />
                    <p className="text-sm text-slate-500">Nessuna segnalazione trovata.</p>
                </Card>
            ) : (
                <div className="space-y-3">
                    {feedbacks.map((item) => (
                        <Card key={item.id} className="overflow-hidden border-l-4" style={{ borderLeftColor: item.status === FeedbackStatus.OPEN ? '#d97706' : item.status === FeedbackStatus.IN_PROGRESS ? '#475569' : item.status === FeedbackStatus.RESOLVED ? '#047857' : '#94a3b8' }}>
                            <div
                                className="flex items-center justify-between -m-5 p-4 cursor-pointer hover:bg-[#F8F9FA] transition-colors"
                                onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
                            >
                                <div className="flex items-center gap-3 flex-1 min-w-0">
                                    <div className="p-2 bg-[#F8F9FA] border border-slate-200 rounded-[6px] shrink-0">
                                        {getTypeIcon(item.type)}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <h3 className="font-semibold text-sm text-slate-900 truncate">{item.title}</h3>
                                        <div className="flex items-center gap-4 mt-1 text-xs text-slate-500 fp-tabular">
                                            <span className="flex items-center gap-1">
                                                Utente: {item.user_name}
                                            </span>
                                            <span>
                                                Data: {new Date(item.created_at).toLocaleDateString('it-IT')}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4 shrink-0">
                                    <div className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] border text-xs font-semibold uppercase tracking-wider
                                        ${item.status === FeedbackStatus.OPEN ? 'bg-amber-50 text-amber-900 border-amber-200' :
                                            item.status === FeedbackStatus.IN_PROGRESS ? 'bg-slate-100 text-slate-800 border-slate-200' :
                                                item.status === FeedbackStatus.RESOLVED ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                                        {getStatusIcon(item.status)}
                                        {getStatusLabel(item.status)}
                                    </div>
                                    {expandedId === item.id ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
                                </div>
                            </div>

                            {expandedId === item.id && (
                                <div className="-mx-5 -mb-5 mt-5 p-5 bg-[#F8F9FA] border-t border-slate-200">
                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                        <div>
                                            <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                                                <MessageSquare size={14} />
                                                Dettaglio Segnalazione
                                            </h4>
                                            <div className="bg-white p-4 rounded-[8px] border border-slate-200 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                                                {item.description}
                                            </div>
                                        </div>

                                        <div className="space-y-4">
                                            <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                                                <Save size={14} />
                                                Gestione Amministrativa
                                            </h4>

                                            <div className="space-y-4">
                                                <div>
                                                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Stato Lavorazione</label>
                                                    <select
                                                        className="w-full px-3 py-2 text-sm rounded-[6px] border border-slate-300 bg-white focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 outline-none"
                                                        value={editingStatus[item.id]}
                                                        onChange={(e) => setEditingStatus({ ...editingStatus, [item.id]: e.target.value as FeedbackStatus })}
                                                    >
                                                        <option value={FeedbackStatus.OPEN}>Aperto</option>
                                                        <option value={FeedbackStatus.IN_PROGRESS}>In Lavorazione</option>
                                                        <option value={FeedbackStatus.RESOLVED}>Risolto</option>
                                                        <option value={FeedbackStatus.CLOSED}>Chiuso / Respinto</option>
                                                    </select>
                                                </div>

                                                <div>
                                                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Note Amministrative (Private)</label>
                                                    <textarea
                                                        className="w-full p-3 text-sm rounded-[6px] border border-slate-300 bg-white focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 outline-none min-h-[80px]"
                                                        placeholder="Inserisci note tecniche o commenti sulla risoluzione..."
                                                        value={editingNotes[item.id]}
                                                        onChange={(e) => setEditingNotes({ ...editingNotes, [item.id]: e.target.value })}
                                                    />
                                                </div>

                                                <div className="flex gap-2 justify-end pt-2">
                                                    {confirmingDelete === item.id ? (
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-xs font-semibold text-[#991B1B] mr-1">Confermi l&apos;eliminazione?</span>
                                                            <button
                                                                onClick={() => setConfirmingDelete(null)}
                                                                className="px-3 py-1.5 text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-[6px] text-xs font-semibold transition"
                                                            >
                                                                Annulla
                                                            </button>
                                                            <button
                                                                onClick={() => handleDelete(item.id)}
                                                                disabled={isDeleting === item.id}
                                                                className="px-3.5 py-1.5 bg-[#991B1B] text-white hover:bg-[#7F1D1D] rounded-[6px] text-xs font-semibold transition flex items-center gap-1.5"
                                                            >
                                                                {isDeleting === item.id ? 'Eliminazione...' : 'Conferma'}
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <button
                                                            onClick={() => setConfirmingDelete(item.id)}
                                                            className="flex items-center gap-1.5 px-3.5 py-2 text-[#991B1B] hover:bg-[#FEF2F2] border border-transparent hover:border-[#FECACA] rounded-[6px] text-xs font-semibold transition"
                                                        >
                                                            <Trash2 size={14} />
                                                            Elimina
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => handleUpdate(item.id)}
                                                        disabled={isSaving === item.id || confirmingDelete === item.id}
                                                        className="flex items-center gap-1.5 px-4 py-2 bg-[#C8102E] text-white hover:bg-[#9E0B22] rounded-[6px] text-xs font-semibold transition disabled:opacity-50"
                                                    >
                                                        {isSaving === item.id ? (
                                                            'Salvataggio...'
                                                        ) : (
                                                            <>
                                                                <Save size={14} />
                                                                Salva Modifiche
                                                            </>
                                                        )}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </Card>
                    ))}
                </div>
            )}
        </div>
    );
};
