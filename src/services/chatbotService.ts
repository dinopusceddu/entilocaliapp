import { supabase } from './supabase';
import type { ChatApiStatus, ChatHistoryEntry, ChatModelPreference, ChatResponse, ChatSource } from '../types/chat';

async function extractEdgeFunctionErrorMessage(
    error: { message?: string; context?: unknown },
    fallback = 'Assistente non disponibile. Riprova più tardi.'
): Promise<string> {
    const ctx = error?.context;
    if (ctx && typeof ctx === 'object' && 'status' in ctx) {
        const res = ctx as Response;
        const status = typeof res.status === 'number' ? res.status : undefined;
        try {
            const cloned = typeof res.clone === 'function' ? res.clone() : res;
            const bodyText = await cloned.text();
            if (bodyText) {
                try {
                    const parsed = JSON.parse(bodyText) as { error?: unknown; message?: unknown };
                    const msg =
                        typeof parsed.error === 'string' && parsed.error.trim()
                            ? parsed.error.trim()
                            : typeof parsed.message === 'string' && parsed.message.trim()
                                ? parsed.message.trim()
                                : undefined;
                    if (msg) return status ? `${msg} (HTTP ${status})` : msg;
                } catch {
                    const snippet = bodyText.trim().slice(0, 200);
                    if (snippet) return status ? `${snippet} (HTTP ${status})` : snippet;
                }
            }
        } catch {
            // ignore body read error
        }
        if (status) {
            return `${error.message || fallback} (HTTP ${status})`;
        }
    }
    return error?.message || fallback;
}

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

export async function checkChatbotApiStatus(): Promise<ChatApiStatus> {
    try {
        const { data, error } = await supabase.functions.invoke('chat-rag', {
            body: {
                action: 'status',
            },
        });
        if (error) {
            return {
                ok: false,
                keySource: 'none',
                error: await extractEdgeFunctionErrorMessage(error, 'Impossibile verificare lo stato della chiave API.'),
            };
        }
        return {
            ok: Boolean(data?.ok),
            keySource: data?.keySource ?? 'none',
            serverKeyName: data?.serverKeyName ?? null,
            hasServerKey: Boolean(data?.hasServerKey),
            hasOpenAiRag: Boolean(data?.hasOpenAiRag),
            model: typeof data?.model === 'string' ? data.model : undefined,
        };
    } catch (error: any) {
        return {
            ok: false,
            keySource: 'none',
            error: error?.message || 'Errore di rete nella verifica della chiave API.',
        };
    }
}

export const sendMessageToChatbot = async (
    message: string,
    contextData?: string,
    options?: {
        history?: ChatHistoryEntry[];
        model?: ChatModelPreference;
    }
): Promise<ChatResponse> => {
    try {
        const effectiveModel = options?.model;
        const history = options?.history?.length ? options.history : undefined;

        const { data, error } = await supabase.functions.invoke('chat-rag', {
            body: {
                query: message,
                contextData,
                ...(history ? { history } : {}),
                ...(effectiveModel ? { model: effectiveModel } : {}),
            },
        });

        if (error) {
            console.error('Supabase Edge Function Error:', error);
            return {
                answer: '',
                error: await extractEdgeFunctionErrorMessage(error, 'Assistente non disponibile. Riprova più tardi.'),
            };
        }

        if (data && typeof data === 'object' && 'error' in data && data.error) {
            return {
                answer: '',
                error: String((data as { error: unknown }).error),
            };
        }

        return {
            answer: data?.answer || 'Nessuna risposta dal server.',
            sources: normalizeSources(data?.sources),
            keySource: data?.keySource,
            model: typeof data?.model === 'string' ? data.model : undefined,
        };
    } catch (error: any) {
        console.error('Error invoking chat function:', error);
        return {
            answer: 'Mi scuso, si è verificato un errore durante la comunicazione con il server.',
            error: error.message,
        };
    }
};
