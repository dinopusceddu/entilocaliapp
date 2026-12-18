import React, { useState, useRef, useEffect } from 'react';
import { Send, X, Loader2 } from 'lucide-react';
import { Message } from '../../types/chat';
import { ChatMessage } from './ChatMessage';
import { sendMessageToChatbot } from '../../services/chatbotService';
import { buildFundChatContext } from '../../services/fundChatContext';
import { useAppContext } from '../../contexts/AppContext';

interface ChatWindowProps {
    onClose: () => void;
}

export const ChatWindow: React.FC<ChatWindowProps> = ({ onClose }) => {
    const { state } = useAppContext();
    const [messages, setMessages] = useState<Message[]>([
        {
            id: '1',
            role: 'assistant',
            content: 'Ciao! Sono l\'assistente virtuale. Come posso aiutarti con il fondo accessorio e la normazione?',
            createdAt: new Date(),
        }
    ]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || isLoading) return;

        const userMessage: Message = {
            id: Date.now().toString(),
            role: 'user',
            content: input,
            createdAt: new Date(),
        };

        setMessages(prev => [...prev, userMessage]);
        setInput('');
        setIsLoading(true);

        try {
            // Prepara il contesto completo dell'ente utente
            const { currentEntity, currentYear, fundData, calculationResult } = state;

            const contextData = currentEntity && fundData
                ? buildFundChatContext({
                    fundData,
                    calculationResult,
                    entityName: currentEntity.name,
                    currentYear,
                })
                : "Dati Ente non disponibili.";

            // Invia il messaggio al servizio backend, includendo il contesto utente
            const response = await sendMessageToChatbot(userMessage.content, contextData);

            const assistantMessage: Message = {
                id: (Date.now() + 1).toString(),
                role: response.error ? 'system' : 'assistant',
                content: response.error || response.answer,
                createdAt: new Date(),
            };

            setMessages(prev => [...prev, assistantMessage]);

        } catch (error) {
            console.error("Errore durante l'invio al chatbot", error);
            const errorMessage: Message = {
                id: (Date.now() + 1).toString(),
                role: 'system',
                content: 'Si è verificato un errore di connessione con l\'assistente. Riprova più tardi.',
                createdAt: new Date(),
            };
            setMessages(prev => [...prev, errorMessage]);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="flex flex-col h-full bg-white rounded-[8px] overflow-hidden border border-slate-200">
            {/* Header */}
            <div className="flex items-center justify-between p-4 bg-[#C8102E] text-white">
                <div>
                    <h3 className="font-semibold text-base">Aiuto &amp; Supporto</h3>
                    <p className="text-red-100 text-xs">Assistente Virtuale RAG</p>
                </div>
                <button
                    onClick={onClose}
                    className="p-1 hover:bg-[#9E0B22] rounded-[6px] transition-colors"
                    aria-label="Chiudi chat"
                >
                    <X size={18} />
                </button>
            </div>

            {/* Messages */}
            <div className="flex-1 p-4 overflow-y-auto bg-[#F8F9FA] flex flex-col gap-2">
                {messages.map((msg) => (
                    <ChatMessage key={msg.id} message={msg} />
                ))}
                {isLoading && (
                    <div className="flex w-full mt-4 space-x-3 max-w-sm">
                        <div className="flex-shrink-0 h-8 w-8 rounded-[6px] bg-[#FDF2F4] border border-[#C8102E]/20 flex items-center justify-center">
                            <Loader2 className="h-4 w-4 text-[#C8102E] animate-spin" />
                        </div>
                        <div>
                            <div className="px-3 py-2 rounded-[8px] bg-white border border-slate-200 text-slate-600 text-xs">
                                Elaborazione in corso...
                            </div>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="p-3 bg-white border-t border-slate-200">
                <form onSubmit={handleSend} className="flex gap-2">
                    <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Scrivi qui la tua domanda..."
                        className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-[6px] focus:outline-none focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15"
                        disabled={isLoading}
                    />
                    <button
                        type="submit"
                        disabled={!input.trim() || isLoading}
                        className="p-2 bg-[#C8102E] text-white rounded-[6px] hover:bg-[#9E0B22] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                        <Send size={18} />
                    </button>
                </form>
            </div>
        </div>
    );
};
