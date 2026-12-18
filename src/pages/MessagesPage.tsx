import React, { useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { useAppContext } from '../contexts/AppContext';
import { AppMessage } from '../types/communications';
import { canAccessAdminArea } from '../application/policies/authorizationPolicy';
import { Mail, AlertCircle, CheckCircle, Send, Plus, Clock, Trash2 } from 'lucide-react';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import { Button } from '../components/shared/Button';
import { Input } from '../components/shared/Input';
import { Card } from '../components/shared/Card';
import { UserSearchSelect } from '../components/shared/UserSearchSelect';

export const MessagesPage: React.FC = () => {
    const { state } = useAppContext();
    const { currentUser } = state;
    const [messages, setMessages] = useState<AppMessage[]>([]);
    const [users, setUsers] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    // Admin Form States
    const [msgTitle, setMsgTitle] = useState('');
    const [msgContent, setMsgContent] = useState('');
    const [msgUserId, setMsgUserId] = useState<string>('all');
    const [isSending, setIsSending] = useState(false);

    const isAdmin = canAccessAdminArea(currentUser);

    useEffect(() => {
        fetchMessages();
        if (isAdmin) {
            fetchUsers();
        }
    }, [state.currentUser.id, isAdmin]);

    const fetchUsers = async () => {
        try {
            const { data, error: usersErr } = await supabase
                .from('profiles')
                .select('id, email')
                .order('email');
            
            if (usersErr) throw usersErr;
            setUsers(data || []);
        } catch (err) {
            console.error('Error fetching users:', err);
        }
    };

    const fetchMessages = async () => {
        setLoading(true);
        setError(null);
        try {
            const { data, error: fetchErr } = await supabase
                .from('messages')
                .select('*')
                .order('created_at', { ascending: false });

            if (fetchErr) throw fetchErr;

            const { data: readsData } = await supabase
                .from('message_reads')
                .select('message_id')
                .eq('user_id', state.currentUser.id);

            const readIds = new Set(readsData?.map((r: { message_id: string }) => r.message_id) || []);

            const enrichedMessages = (data || []).map((msg: any) => ({
                ...msg,
                is_read: readIds.has(msg.id)
            }));

            setMessages(enrichedMessages);
        } catch (err: any) {
            console.error('Error fetching messages:', err);
            setError(err.message || 'Impossibile caricare i messaggi.');
        } finally {
            setLoading(false);
        }
    };

    const handleSendMessage = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSending(true);
        setError(null);
        setSuccess(null);

        try {
            const { error } = await supabase.from('messages').insert({
                title: msgTitle,
                content: msgContent,
                user_id: msgUserId === 'all' ? null : msgUserId,
                author_id: currentUser.id
            });

            if (error) throw error;
            
            setSuccess('Messaggio inviato con successo!');
            setMsgTitle('');
            setMsgContent('');
            setMsgUserId('all');
            fetchMessages();
        } catch (err: any) {
            console.error('Error sending message:', err);
            setError(err.message || "Errore durante l'invio del messaggio.");
        } finally {
            setIsSending(false);
        }
    };

    const handleMarkAsRead = async (messageId: string) => {
        try {
            const { error } = await supabase.from('message_reads').insert({
                message_id: messageId,
                user_id: state.currentUser.id
            });
            if (error && error.code !== '23505') throw error;
            setMessages((prev: AppMessage[]) => prev.map((m: AppMessage) => m.id === messageId ? { ...m, is_read: true } : m));
        } catch (e) {
            console.error(e);
        }
    };

    const handleDeleteMessage = async (id: string) => {
        if (!confirm('Vuoi davvero eliminare questo messaggio per tutti?')) return;
        try {
            const { error } = await supabase.from('messages').delete().eq('id', id);
            if (error) throw error;
            setMessages((prev: AppMessage[]) => prev.filter((m: AppMessage) => m.id !== id));
            setSuccess('Messaggio eliminato.');
        } catch (err: any) {
            setError(err.message);
        }
    };

    return (
        <div className="max-w-6xl mx-auto space-y-6 animate-fade-in">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-200 pb-5 gap-4">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-[#FDF2F4] border border-[#C8102E]/20 rounded-[6px] text-[#C8102E]">
                        <Mail className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-slate-900 text-xl font-bold tracking-tight">Bacheca Messaggi</h2>
                        <p className="text-slate-600 text-sm mt-0.5">Leggi le circolari e le comunicazioni inviate dall&apos;amministratore.</p>
                    </div>
                </div>
                {isAdmin && (
                    <Button onClick={() => setMsgUserId('admin-form')} variant="primary">
                        <Plus className="w-4 h-4 mr-1.5" /> Nuovo Messaggio
                    </Button>
                )}
            </div>

            {error && (
                <div role="alert" className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] p-4 rounded-[8px] flex items-center text-sm">
                    <AlertCircle className="w-5 h-5 mr-2.5 shrink-0" aria-hidden="true" />
                    {error}
                </div>
            )}

            {success && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-4 rounded-[8px] flex items-center text-sm">
                    <CheckCircle className="w-5 h-5 mr-2.5 shrink-0 text-emerald-700" aria-hidden="true" />
                    {success}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-4">
                    {loading ? (
                        <div className="flex justify-center py-20">
                            <LoadingSpinner text="Caricamento messaggi..." />
                        </div>
                    ) : messages.length === 0 ? (
                        <Card className="p-10 text-center border-dashed border-slate-300">
                            <Mail className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                            <p className="text-slate-600 text-sm font-medium">Nessun messaggio nella tua bacheca.</p>
                        </Card>
                    ) : (
                        <div className="space-y-3">
                            {messages.map((msg: AppMessage) => (
                                <Card 
                                    key={msg.id}
                                    className={`transition-colors border-l-4 ${
                                        msg.is_read ? 'border-l-slate-300' : 'border-l-[#C8102E] bg-[#FDF2F4]/40'
                                    }`}
                                >
                                    <div className="flex justify-between items-start gap-3 mb-3">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            {!msg.is_read && (
                                                <span className="w-2 h-2 bg-[#C8102E] rounded-full shrink-0" aria-hidden="true"></span>
                                            )}
                                            <h3 className={`text-base truncate ${msg.is_read ? 'text-slate-800 font-semibold' : 'text-slate-900 font-bold'}`}>
                                                {msg.title}
                                            </h3>
                                        </div>
                                        <div className="flex items-center gap-1.5 text-slate-500 shrink-0">
                                            <Clock className="w-3.5 h-3.5" />
                                            <span className="text-xs fp-tabular">
                                                {new Date(msg.created_at).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed mb-4">
                                        {msg.content}
                                    </div>

                                    <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                                        <div className="flex items-center gap-2">
                                            {!msg.is_read && (
                                                <button
                                                    onClick={() => handleMarkAsRead(msg.id)}
                                                    className="flex items-center gap-1.5 text-xs text-[#C8102E] hover:bg-[#FDF2F4] font-semibold px-3 py-1 rounded-[6px] border border-[#C8102E]/25 transition-colors"
                                                >
                                                    <CheckCircle className="w-3.5 h-3.5" /> Segna come letto
                                                </button>
                                            )}
                                            {msg.user_id && isAdmin && (
                                                <span className="px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold rounded-[6px] uppercase">Mirato</span>
                                            )}
                                            {!msg.user_id && isAdmin && (
                                                <span className="px-2 py-0.5 bg-[#FDF2F4] text-[#C8102E] border border-[#C8102E]/20 text-[10px] font-semibold rounded-[6px] uppercase">Circolare</span>
                                            )}
                                        </div>

                                        {isAdmin && (
                                            <button
                                                onClick={() => handleDeleteMessage(msg.id)}
                                                className="p-1.5 text-slate-400 hover:text-[#991B1B] hover:bg-[#FEF2F2] rounded-[6px] transition-colors"
                                                title="Elimina per tutti"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                </Card>
                            ))}
                        </div>
                    )}
                </div>

                {isAdmin && (
                    <div className="lg:col-span-1 space-y-6">
                        <Card className="sticky top-24 overflow-hidden">
                            <div className="border-b border-slate-200 pb-3 mb-4">
                                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                    <Send className="w-4 h-4 text-[#C8102E]" />
                                    Nuova Circolare
                                </h3>
                                <p className="text-slate-500 text-xs mt-0.5">Invia messaggi importanti agli utenti.</p>
                            </div>

                            <form onSubmit={handleSendMessage} className="space-y-4">
                                <UserSearchSelect
                                    label="Destinatario"
                                    users={users}
                                    selectedUserId={msgUserId}
                                    onSelect={(id: string) => setMsgUserId(id)}
                                />

                                <Input
                                    label="Oggetto / Titolo"
                                    type="text"
                                    value={msgTitle}
                                    onChange={(e) => setMsgTitle(e.target.value)}
                                    placeholder="Es: Aggiornamento CCNL"
                                    required
                                />

                                <div className="space-y-1.5">
                                    <label className="block text-xs font-medium text-slate-700">Contenuto Messaggio</label>
                                    <textarea
                                        value={msgContent}
                                        onChange={(e) => setMsgContent(e.target.value)}
                                        className="w-full rounded-[6px] border border-slate-300 focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 focus:outline-none text-sm p-3 bg-white min-h-[140px] resize-none transition-colors placeholder:text-slate-400"
                                        placeholder="Scrivi qui il corpo del messaggio..."
                                        required
                                    />
                                </div>

                                <Button
                                    type="submit"
                                    variant="primary"
                                    className="w-full"
                                    isLoading={isSending}
                                >
                                    Invia Ora
                                </Button>
                            </form>
                        </Card>
                    </div>
                )}
            </div>
        </div>
    );
};
