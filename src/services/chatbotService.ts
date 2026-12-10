import { supabase } from './supabase';
import { ChatResponse, ChatSource } from '../types/chat';

function normalizeSources(value: unknown): ChatSource[] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((source: unknown) => {
        if (!source || typeof source !== 'object') return [];
        const { title, source: filename, part, url, excerpt } = source as Record<string, unknown>;
        const label = typeof title === 'string' && title.trim() ? title.trim() : typeof filename === 'string' ? filename.trim() : '';
        return label ? [{ title: label, part: typeof part === 'number' ? part : undefined,
            url: typeof url === 'string' ? url : undefined, excerpt: typeof excerpt === 'string' ? excerpt : undefined }] : [];
    });
}

export const sendMessageToChatbot = async (
    message: string,
    contextData?: string
): Promise<ChatResponse> => {
    try {
        // Chiamata alla Supabase Edge Function 'chat-rag' (quella appena creata)
        const { data, error } = await supabase.functions.invoke('chat-rag', {
            body: {
                query: message,
                contextData
            }
        });

        if (error) {
            console.error('Supabase Edge Function Error:', error);
            return { answer: '', error: 'Assistente non disponibile. Riprova più tardi.' };
        }

        return {
            answer: data?.answer || "Nessuna risposta dal server.",
            sources: normalizeSources(data?.sources)
        };
    } catch (error: any) {
        console.error('Error invoking chat function:', error);
        return {
            answer: "Mi scuso, si è verificato un errore durante la comunicazione con il server.",
            error: error.message
        };
    }
};
