import React, { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { ChatWindow } from './ChatWindow';

export const ChatWidget: React.FC = () => {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <div className="fixed bottom-6 right-6 z-50">
            {isOpen ? (
                <div className="w-80 md:w-96 h-[500px] mb-4 transition-all duration-300 ease-in-out transform origin-bottom-right">
                    <ChatWindow onClose={() => setIsOpen(false)} />
                </div>
            ) : (
                <button
                    onClick={() => setIsOpen(true)}
                    className="bg-[#C8102E] hover:bg-[#9E0B22] text-white rounded-[8px] border border-[#9E0B22] p-3.5 transition-colors flex items-center justify-center"
                    aria-label="Apri chat"
                >
                    <MessageCircle size={24} />
                </button>
            )}
        </div>
    );
};
