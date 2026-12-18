import React, { useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { FeedbackType, AppFeedback, FeedbackStatus } from '../types';
import { submitFeedback, getUserFeedback, deleteFeedback as deleteFeedbackService } from '../services/feedbackService';
import { Card } from '../components/shared/Card';
import { Input } from '../components/shared/Input';
import { MessageSquare, Bug, Lightbulb, Send, CheckCircle2, History, Trash2, Clock, AlertCircle } from 'lucide-react';

export const FeedbackPage: React.FC = () => {
    const { state } = useAppContext();
    const [type, setType] = useState<FeedbackType>(FeedbackType.BUG);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [myFeedbacks, setMyFeedbacks] = useState<AppFeedback[]>([]);
    const [isLoadingHistory, setIsLoadingHistory] = useState(true);
    const [isDeleting, setIsDeleting] = useState<string | null>(null);
    const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);

    React.useEffect(() => {
        loadMyFeedbacks();
    }, [state.currentUser.id]);

    const loadMyFeedbacks = async () => {
        setIsLoadingHistory(true);
        try {
            const data = await getUserFeedback(state.currentUser.id);
            setMyFeedbacks(data);
        } catch (err) {
            console.error('Error loading history:', err);
        } finally {
            setIsLoadingHistory(false);
        }
    };

    const handleDelete = async (id: string, status: FeedbackStatus) => {
        if (status !== FeedbackStatus.OPEN) {
            alert('Non è possibile cancellare una segnalazione già presa in carico.');
            setConfirmingDelete(null);
            return;
        }

        setIsDeleting(id);
        try {
            await deleteFeedbackService(id);
            setMyFeedbacks(myFeedbacks.filter(f => f.id !== id));
            setConfirmingDelete(null);
        } catch (err) {
            alert('Errore durante la cancellazione. Verifica la connessione o i permessi.');
        } finally {
            setIsDeleting(null);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim() || !description.trim()) return;

        setIsSubmitting(true);
        setError(null);

        try {
            await submitFeedback({
                type,
                title,
                description,
                user_id: state.currentUser.id,
                user_name: state.currentUser.name
            });
            setIsSuccess(true);
            setTitle('');
            setDescription('');
            loadMyFeedbacks(); // Refresh history
        } catch (err) {
            setError('Si è verificato un errore durante l\'invio della segnalazione. Riprova più tardi.');
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isSuccess) {
        return (
            <div className="max-w-2xl mx-auto mt-10 animate-fade-in">
                <Card className="text-center py-10">
                    <div className="flex justify-center mb-5">
                        <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-[8px]">
                            <CheckCircle2 size={36} className="text-emerald-700" />
                        </div>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 mb-2">Segnalazione Inviata!</h2>
                    <p className="text-sm text-slate-600 mb-6 max-w-md mx-auto">
                        Grazie per il tuo contributo. La tua segnalazione è stata registrata e verrà presa in carico dal team di sviluppo.
                    </p>
                    <button
                        onClick={() => setIsSuccess(false)}
                        className="bg-[#C8102E] hover:bg-[#9E0B22] text-white px-5 py-2 rounded-[6px] text-sm font-semibold transition-colors"
                    >
                        Invia un&apos;altra segnalazione
                    </button>
                </Card>
            </div>
        );
    }

    return (
        <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
            <div className="border-b border-slate-200 pb-5">
                <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2.5 tracking-tight">
                    <MessageSquare size={20} className="text-[#C8102E]" />
                    Segnala un Bug o Suggerisci una Modifica
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                    Aiutaci a migliorare l&apos;applicazione segnalando problemi tecnici o suggerendo nuove funzionalità.
                    Le tue segnalazioni verranno visualizzate e gestite dagli amministratori di sistema.
                </p>
            </div>

            <Card>
                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <button
                            type="button"
                            onClick={() => setType(FeedbackType.BUG)}
                            className={`flex flex-col items-center justify-center p-4 rounded-[8px] border transition-colors gap-1.5
                                ${type === FeedbackType.BUG
                                    ? 'border-[#C8102E] bg-[#FDF2F4] text-[#C8102E]'
                                    : 'border-slate-200 hover:border-slate-300 text-slate-600'}`}
                        >
                            <Bug size={20} />
                            <span className="text-sm font-semibold">Bug / Errore</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setType(FeedbackType.FEATURE_REQUEST)}
                            className={`flex flex-col items-center justify-center p-4 rounded-[8px] border transition-colors gap-1.5
                                ${type === FeedbackType.FEATURE_REQUEST
                                    ? 'border-[#C8102E] bg-[#FDF2F4] text-[#C8102E]'
                                    : 'border-slate-200 hover:border-slate-300 text-slate-600'}`}
                        >
                            <Lightbulb size={20} />
                            <span className="text-sm font-semibold">Nuova Funzione</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setType(FeedbackType.CHANGE_REQUEST)}
                            className={`flex flex-col items-center justify-center p-4 rounded-[8px] border transition-colors gap-1.5
                                ${type === FeedbackType.CHANGE_REQUEST
                                    ? 'border-[#C8102E] bg-[#FDF2F4] text-[#C8102E]'
                                    : 'border-slate-200 hover:border-slate-300 text-slate-600'}`}
                        >
                            <MessageSquare size={20} />
                            <span className="text-sm font-semibold">Modifica Dati</span>
                        </button>
                    </div>

                    <div className="space-y-4">
                        <Input
                            label="Titolo della segnalazione"
                            placeholder="Es: Errore nel calcolo del limite Art. 23"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            required
                        />

                        <div className="space-y-1.5">
                            <label className="block text-xs font-medium text-slate-700">
                                Descrizione dettagliata
                            </label>
                            <textarea
                                className="w-full min-h-[140px] p-3 rounded-[6px] border border-slate-300 bg-white text-sm text-slate-900 focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 outline-none transition-colors placeholder:text-slate-400"
                                placeholder="Descrivi il problema o la richiesta nel dettaglio..."
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                required
                            />
                        </div>
                    </div>

                    {error && (
                        <div role="alert" className="p-3 bg-[#FEF2F2] text-[#991B1B] rounded-[6px] text-sm font-medium border border-[#FECACA] flex items-center gap-2">
                            <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
                            <span>{error}</span>
                        </div>
                    )}

                    <div className="flex justify-end pt-2">
                        <button
                            type="submit"
                            disabled={isSubmitting || !title.trim() || !description.trim()}
                            className="bg-[#C8102E] hover:bg-[#9E0B22] text-white px-6 py-2.5 rounded-[6px] text-sm font-semibold transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isSubmitting ? (
                                <>Invio in corso...</>
                            ) : (
                                <>
                                    <Send size={16} />
                                    Invia Segnalazione
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </Card>

            <div className="pt-4">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-3">
                    <History size={18} className="text-slate-500" />
                    Le mie Segnalazioni
                </h2>

                {isLoadingHistory ? (
                    <div className="flex justify-center py-8">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#C8102E]"></div>
                    </div>
                ) : myFeedbacks.length === 0 ? (
                    <Card className="bg-[#F8F9FA]">
                        <p className="text-slate-500 text-sm text-center py-3">Non hai ancora inviato segnalazioni.</p>
                    </Card>
                ) : (
                    <div className="space-y-2.5">
                        {myFeedbacks.map((f: AppFeedback) => (
                            <div key={f.id} className="bg-white p-4 rounded-[8px] border border-slate-200 flex items-center justify-between group hover:border-slate-300 transition-colors">
                                <div className="flex items-center gap-3 flex-1 min-w-0">
                                    <div className={`p-2 rounded-[6px] shrink-0 ${f.type === FeedbackType.BUG ? 'bg-[#FEF2F2] text-[#991B1B]' :
                                        f.type === FeedbackType.FEATURE_REQUEST ? 'bg-slate-100 text-slate-700' : 'bg-amber-50 text-amber-800'
                                        }`}>
                                        {f.type === FeedbackType.BUG ? <Bug size={16} /> : f.type === FeedbackType.FEATURE_REQUEST ? <Lightbulb size={16} /> : <MessageSquare size={16} />}
                                    </div>
                                    <div className="min-w-0">
                                        <h4 className="font-semibold text-sm text-slate-900 truncate">{f.title}</h4>
                                        <div className="flex items-center gap-3 mt-1">
                                            <span className="text-xs text-slate-500 fp-tabular">{new Date(f.created_at).toLocaleDateString('it-IT')}</span>
                                            <span className={`text-[10px] uppercase font-semibold tracking-wider flex items-center gap-1 ${f.status === FeedbackStatus.OPEN ? 'text-amber-700' :
                                                f.status === FeedbackStatus.IN_PROGRESS ? 'text-slate-700' :
                                                    f.status === FeedbackStatus.RESOLVED ? 'text-emerald-700' : 'text-slate-500'
                                                }`}>
                                                {f.status === FeedbackStatus.OPEN && <Clock size={10} />}
                                                {f.status === FeedbackStatus.IN_PROGRESS && <AlertCircle size={10} />}
                                                {f.status === FeedbackStatus.RESOLVED && <CheckCircle2 size={10} />}
                                                {f.status}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {f.status === FeedbackStatus.OPEN && (
                                    <div className="flex items-center gap-2 shrink-0">
                                        {confirmingDelete === f.id ? (
                                            <div className="flex items-center gap-1.5 bg-[#F8F9FA] p-1 rounded-[6px] border border-slate-200">
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); setConfirmingDelete(null); }}
                                                    className="px-2 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 transition"
                                                >
                                                    Annulla
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); handleDelete(f.id, f.status); }}
                                                    disabled={isDeleting === f.id}
                                                    className="px-2.5 py-1 text-xs font-semibold bg-[#991B1B] text-white rounded-[6px] hover:bg-[#7F1D1D] transition disabled:opacity-50"
                                                >
                                                    {isDeleting === f.id ? '...' : 'Elimina'}
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); setConfirmingDelete(f.id); }}
                                                className="p-1.5 text-slate-400 hover:text-[#991B1B] rounded-[6px] hover:bg-[#FEF2F2] transition-colors opacity-0 group-hover:opacity-100"
                                                title="Elimina segnalazione"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};
