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
}
