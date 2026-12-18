import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    checkChatbotApiStatus,
    clearStoredChatApiKey,
    getStoredChatApiConfig,
    saveStoredChatApiConfig,
    sendMessageToChatbot,
    testChatbotApiConnection,
} from '../chatbotService';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('../supabase', () => ({ supabase: { functions: { invoke } } }));

describe('Richiedi info: risposte Edge Function e chiave API', () => {
    beforeEach(() => {
        clearStoredChatApiKey();
        saveStoredChatApiConfig({ model: 'flash' });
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

    it('salva, invia e rimuove la chiave API personale e verifica stato/connessione', async () => {
        saveStoredChatApiConfig({ apiKey: 'AIzaTestCustomKey', model: 'pro' });
        expect(getStoredChatApiConfig()).toEqual({ apiKey: 'AIzaTestCustomKey', model: 'pro' });

        invoke.mockResolvedValueOnce({
            data: { ok: true, keySource: 'custom', serverKeyName: 'GEMINI_PDF_API_KEY', model: 'gemini-2.5-pro' },
        });
        const status = await checkChatbotApiStatus();
        expect(status).toMatchObject({ ok: true, keySource: 'custom', model: 'gemini-2.5-pro' });
        expect(invoke).toHaveBeenLastCalledWith('chat-rag', {
            body: { action: 'status', customApiKey: 'AIzaTestCustomKey' },
        });

        invoke.mockResolvedValueOnce({
            data: { ok: true, keySource: 'custom', serverKeyName: 'GEMINI_PDF_API_KEY', model: 'gemini-2.5-pro' },
        });
        const tested = await testChatbotApiConnection();
        expect(tested.ok).toBe(true);
        expect(invoke).toHaveBeenLastCalledWith('chat-rag', {
            body: { action: 'test', model: 'pro', customApiKey: 'AIzaTestCustomKey' },
        });

        clearStoredChatApiKey();
        expect(getStoredChatApiConfig().apiKey).toBe('');
    });
});
