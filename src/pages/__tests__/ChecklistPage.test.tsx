import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createEmptyFundData } from '../../domain/emptyFund';
import { deriveCanonicalFundResult } from '../../logic/calculation/canonicalFundLedger';
import { ChecklistPage } from '../ChecklistPage';

const mocks = vi.hoisted(() => ({
  checkChatbotApiStatus: vi.fn(),
  testChatbotApiConnection: vi.fn(),
  sendMessageToChatbot: vi.fn(),
  getStoredChatApiConfig: vi.fn(),
  saveStoredChatApiConfig: vi.fn(),
  clearStoredChatApiKey: vi.fn(),
  state: undefined as any,
}));

vi.mock('../../services/chatbotService', () => ({
  checkChatbotApiStatus: mocks.checkChatbotApiStatus,
  testChatbotApiConnection: mocks.testChatbotApiConnection,
  sendMessageToChatbot: mocks.sendMessageToChatbot,
  getStoredChatApiConfig: mocks.getStoredChatApiConfig,
  saveStoredChatApiConfig: mocks.saveStoredChatApiConfig,
  clearStoredChatApiKey: mocks.clearStoredChatApiKey,
}));

vi.mock('../../contexts/AppContext', () => ({
  useAppContext: () => ({ state: mocks.state }),
}));

describe('ChecklistPage — Richiedi info 2027', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    HTMLElement.prototype.scrollIntoView = vi.fn();

    const fundData = createEmptyFundData(2027, 'Comune Prova');
    fundData.annualData.hasDirigenza = false;
    fundData.annualData.riparto2027 = {
      phase: 'planning',
      rows: [{ id: 'r1', institute: 'shifts', source: 'variable', proposed: 2000 }],
    };

    const proto = { source: 'MANUAL', operation: 'ADDITION', art23Treatment: 'SUBJECT', status: 'VALID', competenceYear: 2027 } as const;
    const canonicalFund = deriveCanonicalFundResult([
      { ...proto, id: 'stable', component: 'STABLE', amount: 80000 },
      { ...proto, id: 'var', component: 'VARIABLE', amount: 10000 },
    ]);

    mocks.state = {
      currentEntity: { id: 'e1', name: 'Comune Prova' },
      currentYear: 2027,
      fundData,
      calculationResult: {
        totals: { totaleFondo: 90000 },
        fondi: {
          dipendente: { summary: { totaleStabile: 80000, totaleVariabile: 10000, totaleFondo: 90000 } },
          eq: { summary: { totaleFondo: 15000 } },
          segretario: { summary: { totaleFondo: 0 } },
          dirigenza: { summary: { totaleFondo: 0 } },
        },
        canonicalFund,
        compliance: {
          art23c2: { status: 'VALID', comparisonReady: true, limite: 120000, valoreSoggetto: 90000, delta: 30000 },
        },
      },
    };
    mocks.getStoredChatApiConfig.mockReturnValue({ apiKey: '', model: 'flash' });
    mocks.checkChatbotApiStatus.mockResolvedValue({
      ok: true,
      keySource: 'server',
      serverKeyName: 'GEMINI_PDF_API_KEY',
      hasServerKey: true,
      model: 'gemini-2.5-flash',
    });
    mocks.testChatbotApiConnection.mockResolvedValue({
      ok: true,
      keySource: 'custom',
      serverKeyName: 'GEMINI_PDF_API_KEY',
      model: 'gemini-2.5-pro',
    });
    mocks.sendMessageToChatbot.mockResolvedValue({
      answer: 'Il tuo Fondo 2027 ammonta a € 90.000,00 ed è conforme al limite art. 23.',
      sources: [{ title: 'Guida Operativa 2027', excerpt: 'Estratto guida' }],
      model: 'gemini-2.5-flash',
    });
  });

  it('mostra lo stato chiave API server, permette di modificarla/testarla e invia contesto completo del Fondo 2027', async () => {
    render(<ChecklistPage />);

    await waitFor(() => {
      expect(screen.getByTestId('chat-api-config-panel')).toHaveTextContent(/Chiave API server Supabase attiva \(GEMINI_PDF_API_KEY\)/i);
    });

    // Apre pannello modifica chiave API, inserisce nuova chiave e testa connessione
    fireEvent.click(screen.getByRole('button', { name: /Modifica chiave API/i }));
    fireEvent.change(screen.getByLabelText(/Chiave API Gemini personale/i), { target: { value: 'AIzaNuovaChiave' } });
    fireEvent.change(screen.getByLabelText(/Modello Gemini/i), { target: { value: 'pro' } });
    fireEvent.click(screen.getByRole('button', { name: /Testa connessione/i }));

    await waitFor(() => {
      expect(mocks.testChatbotApiConnection).toHaveBeenCalledWith('AIzaNuovaChiave', 'pro');
      expect(screen.getByText(/Connessione riuscita \(chiave personale/i)).toBeInTheDocument();
    });

    // Invia una domanda usando il prompt rapido sulle risorse del Fondo
    fireEvent.click(screen.getByRole('button', { name: /Riepiloga le risorse del mio Fondo/i }));
    await waitFor(() => expect(mocks.sendMessageToChatbot).toHaveBeenCalledOnce());

    const [, sentContext, sentOptions] = mocks.sendMessageToChatbot.mock.calls[0];
    expect(sentContext).toContain('COSTITUZIONE FONDO PERSONALE DIPENDENTE');
    expect(sentContext).toContain('DISTRIBUZIONE RISORSE FONDO 2027');
    expect(sentContext).toContain('O05 Indennità di turno');
    expect(sentOptions).toMatchObject({ customApiKey: 'AIzaNuovaChiave', model: 'pro' });

    expect(await screen.findByText(/Il tuo Fondo 2027 ammonta a € 90\.000,00/i)).toBeInTheDocument();
  });

  it('mostra il collegamento esterno al Google Notebook e copia il riepilogo dell’ente', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(<ChecklistPage />);

    const link = screen.getByTestId('open-google-notebook-link');
    expect(link).toHaveAttribute(
      'href',
      'https://notebook.google.com/notebook/3b163acb-0b86-4c60-a52f-334adf6f92fd/preview'
    );
    expect(link).toHaveAttribute('target', '_blank');

    fireEvent.click(screen.getByTestId('copy-notebook-summary-btn'));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledOnce();
      expect(writeText.mock.calls[0][0]).toContain('Comune Prova');
      expect(writeText.mock.calls[0][0]).toContain('2027');
      expect(screen.getByText(/Riepilogo copiato/i)).toBeInTheDocument();
    });
  });
});
