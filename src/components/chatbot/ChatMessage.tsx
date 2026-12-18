import React from 'react';
import { User, Bot } from 'lucide-react';
import { Message } from '../../types/chat';

interface ChatMessageProps {
    message: Message;
}

export const ChatMessage: React.FC<ChatMessageProps> = ({ message }) => {
    const isUser = message.role === 'user';

    return (
        <div className={`flex w-full mt-4 space-x-2.5 max-w-sm ${isUser ? 'ml-auto justify-end' : ''}`}>
            {!isUser && (
                <div className="flex-shrink-0 h-8 w-8 rounded-[6px] bg-[#FDF2F4] border border-[#C8102E]/20 flex items-center justify-center">
                    <Bot className="h-4 w-4 text-[#C8102E]" />
                </div>
            )}

            <div>
                <div className={`p-3 rounded-[8px] ${isUser ? 'bg-[#C8102E] text-white' : 'bg-white border border-slate-200 text-slate-800'}`}>
                    <p className="text-sm prose prose-sm max-w-none whitespace-pre-wrap">{message.content}</p>
                </div>
                <span className={`text-xs text-slate-400 leading-none mt-1 block fp-tabular ${isUser ? 'text-right' : ''}`}>
                    {message.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
            </div>

            {isUser && (
                <div className="flex-shrink-0 h-8 w-8 rounded-[6px] bg-slate-200 flex items-center justify-center">
                    <User className="h-4 w-4 text-slate-600" />
                </div>
            )}
        </div>
    );
};
