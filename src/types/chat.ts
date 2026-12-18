export type ChatModelPreference = 'flash' | 'pro';

export interface ChatHistoryEntry {
    role: 'user' | 'assistant';
    content: string;
}

export interface ChatApiStatus {
    ok: boolean;
    keySource: 'custom' | 'server' | 'none';
    serverKeyName?: string | null;
    hasServerKey?: boolean;
    hasOpenAiRag?: boolean;
    model?: string;
    error?: string;
}

export interface Message {
    id: string;
    role: 'user' | 'assistant' | 'system';
    content: string;
    createdAt: Date;
}

export interface ChatSource {
    title: string;
    url?: string;
    part?: number;
    excerpt?: string;
}

export interface ChatResponse {
    answer: string;
    sources?: ChatSource[];
    error?: string;
    keySource?: 'custom' | 'server' | 'none';
    model?: string;
}
