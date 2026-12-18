import { supabase } from './supabase';
import type { ChatApiStatus, ChatHistoryEntry, ChatModelPreference, ChatResponse, ChatSource } from '../types/chat';

const STORAGE_API_KEY = 'fl_gemini_chat_api_key';
const STORAGE_MODEL_KEY = 'fl_gemini_chat_model';

function getStorage(): Storage | undefined {
    try {
        return typeof window !== 'undefined' ? window.localStorage : undefined;
    } catch {
        return undefined;
    }
}

export function getStoredChatApiConfig(): { apiKey: string; model: ChatModelPreference } {
    const storage = getStorage();
    const apiKey = storage?.getItem(STORAGE_API_KEY)?.trim() ?? '';
    const storedModel = storage?.getItem(STORAGE_MODEL_KEY);
    const model: ChatModelPreference = storedModel === 'pro' ? 'pro' : 'flash';
    return { apiKey, model };
}

export function saveStoredChatApiConfig(config: { apiKey?: string; model?: ChatModelPreference }): void {
    const storage = getStorage();
    if (!storage) return;
    if (config.apiKey !== undefined) {
        const clean = config.apiKey.trim();
        if (clean) storage.setItem(STORAGE_API_KEY, clean);
        else storage.removeItem(STORAGE_API_KEY);
    }
    if (config.model !== undefined) {
        storage.setItem(STORAGE_MODEL_KEY, config.model);
    }
}

export function clearStoredChatApiKey(): void {
    const storage = getStorage();
    storage?.removeItem(STORAGE_API_KEY);
}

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

export async function checkChatbotApiStatus(customApiKey?: string): Promise<ChatApiStatus> {
    try {
        const effectiveCustomKey = customApiKey !== undefined ? customApiKey.trim() : getStoredChatApiConfig().apiKey;
        const { data, error } = await supabase.functions.invoke('chat-rag', {
            body: {
                action: 'status',
                ...(effectiveCustomKey ? { customApiKey: effectiveCustomKey } : {}),
            },
        });
        if (error) {
            return {
                ok: false,
                keySource: effectiveCustomKey ? 'custom' : 'none',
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

export async function testChatbotApiConnection(
    customApiKey?: string,
    model?: ChatModelPreference
): Promise<ChatApiStatus> {
    try {
        const stored = getStoredChatApiConfig();
        const effectiveCustomKey = customApiKey !== undefined ? customApiKey.trim() : stored.apiKey;
        const effectiveModel = model ?? stored.model;
        const { data, error } = await supabase.functions.invoke('chat-rag', {
            body: {
                action: 'test',
                model: effectiveModel,
                ...(effectiveCustomKey ? { customApiKey: effectiveCustomKey } : {}),
            },
        });
        if (error) {
            return {
                ok: false,
                keySource: effectiveCustomKey ? 'custom' : 'none',
                error: await extractEdgeFunctionErrorMessage(error, 'Test connessione fallito.'),
            };
        }
        if (data && data.ok === false) {
            return {
                ok: false,
                keySource: data.keySource ?? 'none',
                serverKeyName: data.serverKeyName ?? null,
                error: typeof data.error === 'string' ? data.error : 'Test connessione non riuscito.',
            };
        }
        return {
            ok: Boolean(data?.ok),
            keySource: data?.keySource ?? 'server',
            serverKeyName: data?.serverKeyName ?? null,
            model: typeof data?.model === 'string' ? data.model : undefined,
        };
    } catch (error: any) {
        return {
            ok: false,
            keySource: 'none',
            error: error?.message || 'Errore durante il test della chiave API.',
        };
    }
}

export const sendMessageToChatbot = async (
    message: string,
    contextData?: string,
    options?: {
        history?: ChatHistoryEntry[];
        customApiKey?: string;
        model?: ChatModelPreference;
    }
): Promise<ChatResponse> => {
    try {
        const stored = getStoredChatApiConfig();
        const effectiveCustomKey =
            options?.customApiKey !== undefined ? options.customApiKey.trim() : stored.apiKey;
        const effectiveModel = options?.model ?? (stored.model === 'pro' ? 'pro' : undefined);
        const history = options?.history?.length ? options.history : undefined;

        const { data, error } = await supabase.functions.invoke('chat-rag', {
            body: {
                query: message,
                contextData,
                ...(history ? { history } : {}),
                ...(effectiveCustomKey ? { customApiKey: effectiveCustomKey } : {}),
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
