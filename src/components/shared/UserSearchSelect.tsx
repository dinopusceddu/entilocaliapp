import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, User, Users, ChevronDown, X } from 'lucide-react';

interface UserOption {
    id: string;
    email: string;
}

interface UserSearchSelectProps {
    users: UserOption[];
    selectedUserId: string;
    onSelect: (userId: string) => void;
    label?: string;
    placeholder?: string;
}

export const UserSearchSelect: React.FC<UserSearchSelectProps> = ({
    users,
    selectedUserId,
    onSelect,
    label,
    placeholder = "Cerca utente per email..."
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const wrapperRef = useRef<HTMLDivElement>(null);

    const filteredUsers = useMemo(() => {
        const lowerSearch = searchTerm.toLowerCase();
        return users.filter(u => u.email.toLowerCase().includes(lowerSearch));
    }, [users, searchTerm]);

    const selectedUser = useMemo(() => {
        if (selectedUserId === 'all') return { id: 'all', email: 'Tutti gli utenti (Globale)' };
        return users.find(u => u.id === selectedUserId);
    }, [users, selectedUserId]);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [wrapperRef]);

    return (
        <div className="space-y-1.5 relative" ref={wrapperRef}>
            {label && <label className="block text-sm font-bold text-slate-700">{label}</label>}
            
            <div 
                className={`w-full flex items-center justify-between rounded-[6px] border border-slate-300 bg-white px-3 py-2.5 transition-colors cursor-pointer hover:border-slate-400 ${isOpen ? 'ring-2 ring-[#C8102E]/20 border-[#C8102E]' : ''}`}
                onClick={() => setIsOpen(!isOpen)}
            >
                <div className="flex items-center gap-2 overflow-hidden">
                    {selectedUserId === 'all' ? (
                        <Users className="w-4 h-4 text-[#C8102E] shrink-0" />
                    ) : (
                        <User className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <span className="text-sm text-slate-800 truncate">
                        {selectedUser ? selectedUser.email : 'Seleziona destinatario'}
                    </span>
                </div>
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </div>

            {isOpen && (
                <div className="absolute z-[60] mt-1 w-full bg-white rounded-[8px] border border-slate-200 overflow-hidden">
                    <div className="p-2 border-b border-slate-200 bg-[#F8F9FA]">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <input
                                autoFocus
                                type="text"
                                className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-[6px] focus:outline-none focus:border-[#C8102E]"
                                placeholder={placeholder}
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                            />
                            {searchTerm && (
                                <button 
                                    type="button"
                                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 hover:bg-slate-200 rounded-[6px]"
                                    onClick={(e) => { e.stopPropagation(); setSearchTerm(''); }}
                                >
                                    <X className="w-3 h-3 text-slate-500" />
                                </button>
                            )}
                        </div>
                    </div>
                    
                    <div className="max-h-60 overflow-y-auto p-1 custom-scrollbar">
                        <div
                            className={`flex items-center gap-2 p-2.5 rounded-[6px] cursor-pointer transition-colors ${selectedUserId === 'all' ? 'bg-[#FDF2F4] text-[#C8102E]' : 'hover:bg-[#F8F9FA] text-slate-700'}`}
                            onClick={() => { onSelect('all'); setIsOpen(false); setSearchTerm(''); }}
                        >
                            <Users className="w-4 h-4 shrink-0" />
                            <span className="text-sm font-medium">Tutti gli utenti (Globale)</span>
                        </div>

                        {filteredUsers.length > 0 && <div className="h-px bg-slate-100 my-1 mx-2"></div>}

                        {filteredUsers.map((user: UserOption) => (
                            <div
                                key={user.id}
                                className={`flex items-center gap-2 p-2.5 rounded-[6px] cursor-pointer transition-colors ${selectedUserId === user.id ? 'bg-[#FDF2F4] text-[#C8102E]' : 'hover:bg-[#F8F9FA] text-slate-700'}`}
                                onClick={() => { onSelect(user.id); setIsOpen(false); setSearchTerm(''); }}
                            >
                                <User className="w-4 h-4 shrink-0" />
                                <span className="text-sm">{user.email}</span>
                            </div>
                        ))}

                        {filteredUsers.length === 0 && searchTerm && (
                            <div className="p-4 text-center text-slate-400 text-sm">
                                Nessun utente trovato per &ldquo;{searchTerm}&rdquo;
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
