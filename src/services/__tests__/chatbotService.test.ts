import { describe, expect, it, vi } from 'vitest';
import { sendMessageToChatbot } from '../chatbotService';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('../supabase', () => ({ supabase: { functions: { invoke } } }));

describe('Richiedi info: risposte Edge Function', () => {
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
});
