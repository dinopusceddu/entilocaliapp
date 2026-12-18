import React, { useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { useAppContext } from '../contexts/AppContext';
import { canAccessAdminArea } from '../application/policies/authorizationPolicy';
import { AppNotification } from '../types/communications';
import { Bell, AlertCircle, Send, CheckCircle, Trash2, Filter, Clock } from 'lucide-react';
import { Button } from '../components/shared/Button';
import { Input } from '../components/shared/Input';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import { Card } from '../components/shared/Card';

import { UserSearchSelect } from '../components/shared/UserSearchSelect';

export const NotificationsPage: React.FC = () => {
    const { state } = useAppContext();
    const { currentUser } = state;
    const [notifications, setNotifications] = useState<AppNotification[]>([]);
    const [users, setUsers] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    // Filter states
    const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all');

    // Admin Form States
    const [notifTitle, setNotifTitle] = useState('');
    const [notifMessage, setNotifMessage] = useState('');
    const [notifUserId, setNotifUserId] = useState<string>('all'); // 'all' or UUID
    const [notifLink, setNotifLink] = useState('');
    const [isSendingNotif, setIsSendingNotif] = useState(false);

    const isAdmin = canAccessAdminArea(currentUser);

    useEffect(() => {
        fetchNotifications();
        if (isAdmin) {
            fetchUsers();
        }
    }, [currentUser.id, isAdmin]);

    const fetchUsers = async () => {
        try {
            // Fetch from profiles table (new source of truth for global user list)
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

    const fetchNotifications = async () => {
        setLoading(true);
        setError(null);
        try {
            // Fetch notifications (RLS handles filtering by user_id/broadcast)
            const { data: notifs, error: notifsErr } = await supabase
                .from('notifications')
                .select('*')
                .order('created_at', { ascending: false });

            if (notifsErr) throw notifsErr;

            // Fetch read status
            const { data: readsData, error: readsErr } = await supabase
                .from('notification_reads')
                .select('notification_id')
                .eq('user_id', currentUser.id);

            if (readsErr) throw readsErr;

            const readIds = new Set(readsData?.map(r => r.notification_id) || []);

            const enrichedNotifs = (notifs || []).map(n => ({
                ...n,
                is_read: readIds.has(n.id)
            }));

            setNotifications(enrichedNotifs);
        } catch (err: any) {
            console.error('Error fetching notifications:', err);
            setError(err.message || 'Errore nel caricamento delle notifiche.');
        } finally {
            setLoading(false);
        }
    };

    const handleMarkAsRead = async (id: string) => {
        try {
            const { error } = await supabase.from('notification_reads').insert({
                notification_id: id,
                user_id: currentUser.id
            });
            if (error && error.code !== '23505') throw error;
            setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
        } catch (err) {
            console.error('Error marking as read:', err);
        }
    };

    const handleSendNotification = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSendingNotif(true);
        setError(null);
        setSuccess(null);

        try {
            const { error } = await supabase.from('notifications').insert({
                title: notifTitle,
                message: notifMessage,
                user_id: notifUserId === 'all' ? null : notifUserId,
                link: notifLink || null,
                author_id: currentUser.id
            });

            if (error) throw error;
            setSuccess('Notifica inviata con successo!');
            setNotifTitle('');
            setNotifMessage('');
            setNotifUserId('all');
            setNotifLink('');
            fetchNotifications();
        } catch (err: any) {
            console.error('Error sending notification:', err);
            setError(err.message || 'Errore durante l\'invio della notifica.');
        } finally {
            setIsSendingNotif(false);
        }
    };

    const handleDeleteNotification = async (id: string) => {
        if (!confirm('Vuoi davvero eliminare questa notifica?')) return;
        try {
            const { error } = await supabase.from('notifications').delete().eq('id', id);
            if (error) throw error;
            setNotifications(prev => prev.filter(n => n.id !== id));
            setSuccess('Notifica eliminata.');
        } catch (err: any) {
            setError(err.message);
        }
    };

    const filteredNotifs = notifications.filter(n => {
        if (filter === 'unread') return !n.is_read;
        if (filter === 'read') return n.is_read;
        return true;
    });

    return (
        <div className="max-w-6xl mx-auto space-y-6 animate-fade-in">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-200 pb-5 gap-4">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-[#FDF2F4] border border-[#C8102E]/20 rounded-[6px] text-[#C8102E]">
                        <Bell className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-slate-900 text-xl font-bold tracking-tight">Centro Notifiche</h2>
                        <p className="text-slate-600 text-sm mt-0.5">Gestisci e visualizza gli avvisi e le comunicazioni rapide.</p>
                    </div>
                </div>
                {isAdmin && (
                    <Button onClick={() => setNotifUserId('admin-form')} variant="primary">
                        <Send className="w-4 h-4 mr-1.5" /> Invia Nuova Notifica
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
                {/* Main List Section */}
                <div className="lg:col-span-2 space-y-4">
                    <Card className="p-0 overflow-hidden">
                        <div className="-mx-5 -mt-5 mb-0 bg-[#F8F9FA] border-b border-slate-200 px-5 py-3 flex flex-wrap justify-between items-center gap-3">
                            <div className="flex items-center gap-2 text-slate-700 text-xs font-semibold">
                                <Filter className="w-4 h-4" />
                                <span>Filtra per stato</span>
                            </div>
                            <div className="flex bg-white rounded-[6px] border border-slate-200 p-0.5 gap-0.5">
                                {(['all', 'unread', 'read'] as const).map((f) => (
                                    <button
                                        key={f}
                                        onClick={() => setFilter(f)}
                                        className={`px-3 py-1 text-xs font-semibold rounded-[6px] transition-colors ${filter === f
                                            ? 'bg-[#FDF2F4] text-[#C8102E]'
                                            : 'text-slate-600 hover:text-slate-900'
                                            }`}
                                    >
                                        {f === 'all' ? 'Tutte' : f === 'unread' ? 'Non lette' : 'Lette'}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="-mx-5 -mb-5 divide-y divide-slate-200 min-h-[360px]">
                            {loading ? (
                                <div className="flex justify-center items-center py-20">
                                    <LoadingSpinner text="Caricamento notifiche..." />
                                </div>
                            ) : filteredNotifs.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-20 text-slate-400">
                                    <Bell className="w-12 h-12 mb-3 opacity-30" />
                                    <p className="text-sm font-medium text-slate-600">Nessuna notifica trovata.</p>
                                </div>
                            ) : (
                                filteredNotifs.map((notif) => (
                                    <div
                                        key={notif.id}
                                        className={`p-5 transition-colors hover:bg-[#F8F9FA] relative group ${!notif.is_read ? 'bg-[#FDF2F4]/40' : ''
                                            }`}
                                    >
                                        <div className="flex justify-between items-start gap-3 mb-2">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                {!notif.is_read && (
                                                    <span className="w-2 h-2 bg-[#C8102E] rounded-full shrink-0" aria-hidden="true"></span>
                                                )}
                                                <h4 className={`text-base truncate ${!notif.is_read ? 'text-slate-900 font-bold' : 'text-slate-700 font-medium'}`}>
                                                    {notif.title}
                                                </h4>
                                            </div>
                                            <div className="flex items-center gap-1.5 text-slate-500 shrink-0">
                                                <Clock className="w-3.5 h-3.5" />
                                                <span className="text-xs fp-tabular">
                                                    {new Date(notif.created_at).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                                                </span>
                                            </div>
                                        </div>
                                        <p className="text-sm text-slate-700 leading-relaxed mb-3">{notif.message}</p>

                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-4">
                                                {notif.link && (
                                                    <a
                                                        href={notif.link}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center text-xs font-semibold text-[#C8102E] hover:underline gap-1"
                                                    >
                                                        Vedi dettagli →
                                                    </a>
                                                )}
                                                {!notif.is_read && (
                                                    <button
                                                        onClick={() => handleMarkAsRead(notif.id)}
                                                        className="text-xs font-semibold text-slate-600 hover:text-[#C8102E] transition-colors flex items-center gap-1.5"
                                                    >
                                                        <CheckCircle className="w-3.5 h-3.5" />
                                                        Segna come letta
                                                    </button>
                                                )}
                                            </div>

                                            {isAdmin && (
                                                <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <button
                                                        onClick={() => handleDeleteNotification(notif.id)}
                                                        className="p-1.5 text-slate-400 hover:text-[#991B1B] hover:bg-[#FEF2F2] rounded-[6px] transition-colors"
                                                        title="Elimina notifica"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        {isAdmin && notif.user_id && (
                                            <div className="mt-2.5 inline-block px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold rounded-[6px] uppercase tracking-wider">
                                                Mirata a utente specifico
                                            </div>
                                        )}
                                        {isAdmin && !notif.user_id && (
                                            <div className="mt-2.5 inline-block px-2 py-0.5 bg-[#FDF2F4] text-[#C8102E] border border-[#C8102E]/20 text-[10px] font-semibold rounded-[6px] uppercase tracking-wider">
                                                Broadcasting Globale
                                            </div>
                                        )}
                                    </div>
                                ))
                            )}
                        </div>
                    </Card>
                </div>

                {/* Admin Side Section */}
                {isAdmin && (
                    <div className="lg:col-span-1 space-y-6">
                        <Card className="sticky top-24 overflow-hidden">
                            <div className="border-b border-slate-200 pb-3 mb-4">
                                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                    <Send className="w-4 h-4 text-[#C8102E]" />
                                    Invia Notifica
                                </h3>
                                <p className="text-slate-500 text-xs mt-0.5">Comunica istantaneamente con gli utenti.</p>
                            </div>

                            <form onSubmit={handleSendNotification} className="space-y-4">
                                <UserSearchSelect
                                    label="Destinatario"
                                    users={users}
                                    selectedUserId={notifUserId}
                                    onSelect={(id: string) => setNotifUserId(id)}
                                />

                                <Input
                                    label="Titolo"
                                    type="text"
                                    value={notifTitle}
                                    onChange={(e) => setNotifTitle(e.target.value)}
                                    placeholder="Es: Riorganizzazione Fondi"
                                    maxLength={50}
                                    required
                                />

                                <div className="space-y-1.5">
                                    <label className="block text-xs font-medium text-slate-700">Testo Notifica</label>
                                    <textarea
                                        value={notifMessage}
                                        onChange={(e) => setNotifMessage(e.target.value)}
                                        className="w-full rounded-[6px] border border-slate-300 focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 focus:outline-none text-sm p-3 bg-white min-h-[100px] resize-none transition-colors placeholder:text-slate-400"
                                        placeholder="Scrivi qui il messaggio..."
                                        maxLength={255}
                                        required
                                    />
                                </div>

                                <Input
                                    label="Link Opzionale"
                                    type="url"
                                    value={notifLink}
                                    onChange={(e) => setNotifLink(e.target.value)}
                                    placeholder="https://..."
                                />

                                <Button
                                    type="submit"
                                    variant="primary"
                                    className="w-full"
                                    isLoading={isSendingNotif}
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
