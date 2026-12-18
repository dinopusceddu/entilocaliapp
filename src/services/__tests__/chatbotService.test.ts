import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    checkChatbotApiStatus,
    sendMessageToChatbot,
} from '../chatbotService';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('../supabase', () => ({ supabase: { functions: { invoke } } }));

describe('Richiedi info: risposte Edge Function e chiave API', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('mantiene riconoscibili le fonti della funzione pubblicata e di quella di staging', async () => {
        invoke.mockResolvedValueOnce({
            data: { answer: 'Riscontro', sources: [
                { source: 'Manuale pubblicato.pdf', part: 2 },
                { title: 'Manuale di staging', url: 'https://example.com/manuale', excerpt: 'Passaggio di prova' },
                null,
            ] },
        });
        expect(await sendMessageToChatbot('Domanda', 'Contesto')).toMatchObject({
            answer: 'Riscontro',
            sources: [
                { title: 'Manuale pubblicato.pdf', part: 2 },
                { title: 'Manuale di staging', url: 'https://example.com/manuale', excerpt: 'Passaggio di prova' },
            ],
        });
        expect(invoke).toHaveBeenLastCalledWith('chat-rag', { body: { query: 'Domanda', contextData: 'Contesto' } });
    });

    it('ignora le vecchie credenziali locali per stato e chat', async () => {
        localStorage.setItem('fl_gemini_chat_api_key', 'obsolete');
        try {
            invoke.mockResolvedValueOnce({ data: { ok: true, keySource: 'server' } });
            expect(await checkChatbotApiStatus()).toMatchObject({ ok: true, keySource: 'server' });
            expect(invoke).toHaveBeenLastCalledWith('chat-rag', { body: { action: 'status' } });
            invoke.mockResolvedValueOnce({ data: { answer: 'OK' } });
            await sendMessageToChatbot('Test', '', { model: 'pro' });
            expect(invoke).toHaveBeenLastCalledWith('chat-rag', { body: { query: 'Test', contextData: '', model: 'pro' } });
        } finally { localStorage.removeItem('fl_gemini_chat_api_key'); }
    });
});
