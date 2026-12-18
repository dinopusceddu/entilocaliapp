import React, { useState, useEffect, useRef } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import { useAppContext } from '../contexts/AppContext';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import {
  checkChatbotApiStatus,
  clearStoredChatApiKey,
  getStoredChatApiConfig,
  saveStoredChatApiConfig,
  sendMessageToChatbot,
  testChatbotApiConnection,
} from '../services/chatbotService';
import { buildFundChatContext } from '../services/fundChatContext';
import type { ChatApiStatus, ChatHistoryEntry, ChatModelPreference, ChatSource } from '../types/chat';

interface Message {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: Date;
  sources?: ChatSource[];
  keySource?: 'custom' | 'server' | 'none';
  model?: string;
}

const WELCOME_MESSAGE: Message = {
  id: 'welcome',
  sender: 'bot',
  text:
    'Ciao! Sono l\'assistente esperto sul Salario Accessorio e sulle risorse del Fondo degli Enti Locali.\n' +
    'Puoi farmi qualsiasi domanda su Costituzione (parte stabile, variabile, decurtazioni, conglobamento art. 60, D.L. 25/2025, 0,22% e deroga EQ), Limite Art. 23 c. 2, Fondo EQ, Straordinario, Dirigenza, Segretario o Distribuzione 2027 (art. 38, Vnet, prevalenza, performance, Art. 48, ferie O16, economie): risponderò incrociando normativa, pareri ARAN e tutti i dati della tua pratica.',
  timestamp: new Date(),
};

const QUICK_PROMPTS = [
  'Riepiloga le risorse del mio Fondo e verifica il limite art. 23, c. 2.',
  'Quali risorse variabili sono escluse dal limite 2016 e dal denominatore Vnet?',
  'Come funziona il riparto dello 0,22% MS 2018/2021 e la deroga EQ senza dirigenza?',
  'Verifica la mia distribuzione 2027 (prevalenza, 30% performance, Art. 48 e risparmi).',
];

const GOOGLE_NOTEBOOK_URL =
  'https://notebook.google.com/notebook/3b163acb-0b86-4c60-a52f-334adf6f92fd/preview';

export const ChecklistPage: React.FC = () => {
  const { state } = useAppContext();
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE]);
  const [userInput, setUserInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quickOpen, setQuickOpen] = useState(true);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const initialConfig = getStoredChatApiConfig();
  const [apiSettingsOpen, setApiSettingsOpen] = useState(false);
  const [customApiKey, setCustomApiKey] = useState(initialConfig.apiKey);
  const [showApiKey, setShowApiKey] = useState(false);
  const [modelPref, setModelPref] = useState<ChatModelPreference>(initialConfig.model);
  const [apiStatus, setApiStatus] = useState<ChatApiStatus | null>(null);
  const [isCheckingApi, setIsCheckingApi] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [notebookCopied, setNotebookCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const refreshStatus = async (keyOverride?: string) => {
    setIsCheckingApi(true);
    try {
      const status = await checkChatbotApiStatus(keyOverride !== undefined ? keyOverride : customApiKey);
      setApiStatus(status);
    } finally {
      setIsCheckingApi(false);
    }
  };

  useEffect(() => {
    void refreshStatus(initialConfig.apiKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveApiConfig = async () => {
    saveStoredChatApiConfig({ apiKey: customApiKey, model: modelPref });
    setTestFeedback({
      ok: true,
      text: customApiKey.trim()
        ? 'Chiave API personale e modello salvati nel browser.'
        : 'Impostazioni salvate (verrà usata la chiave del server Supabase).',
    });
    await refreshStatus(customApiKey);
  };

  const handleUseServerKey = async () => {
    clearStoredChatApiKey();
    setCustomApiKey('');
    setTestFeedback({
      ok: true,
      text: 'Chiave personale rimossa: ripristinata la chiave configurata sul server Supabase.',
    });
    await refreshStatus('');
  };

  const handleTestConnection = async () => {
    setIsCheckingApi(true);
    setTestFeedback(null);
    try {
      const res = await testChatbotApiConnection(customApiKey, modelPref);
      setApiStatus(res);
      if (res.ok) {
        saveStoredChatApiConfig({ apiKey: customApiKey, model: modelPref });
        setTestFeedback({
          ok: true,
          text: `Connessione riuscita (${res.keySource === 'custom' ? 'chiave personale' : `chiave server ${res.serverKeyName ?? ''}`.trim()} · ${res.model ?? modelPref}).`,
        });
      } else {
        setTestFeedback({ ok: false, text: res.error || 'Connessione non riuscita.' });
      }
    } finally {
      setIsCheckingApi(false);
    }
  };

  const handleSendMessage = async (overrideText?: string) => {
    const trimmed = (overrideText ?? userInput).trim();
    if (!trimmed || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      sender: 'user',
      text: trimmed,
      timestamp: new Date(),
    };

    const history: ChatHistoryEntry[] = messages
      .filter(m => m.id !== 'welcome')
      .slice(-8)
      .map(m => ({
        role: m.sender === 'user' ? ('user' as const) : ('assistant' as const),
        content: m.text,
      }));

    setMessages(prev => [...prev, userMessage]);
    if (overrideText === undefined) setUserInput('');
    setIsLoading(true);
    setError(null);

    try {
      const context = buildFundChatContext({
        fundData: state.fundData,
        calculationResult: state.calculationResult,
        entityName: state.currentEntity?.name,
        currentYear: state.currentYear,
      });

      const response = await sendMessageToChatbot(trimmed, context, {
        history,
        customApiKey: customApiKey.trim() || undefined,
        model: modelPref,
      });

      if (response.error) {
        throw new Error(response.error);
      }

      const botMessage: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'bot',
        text: response.answer,
        sources: response.sources,
        keySource: response.keySource,
        model: response.model,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, botMessage]);
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : 'Errore sconosciuto';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyNotebookSummary = async () => {
    const summary = buildFundChatContext({
      fundData: state.fundData,
      calculationResult: state.calculationResult,
      entityName: state.currentEntity?.name,
      currentYear: state.currentYear,
    });
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = summary;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setNotebookCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setNotebookCopied(false);
      }, 3000);
    }
  };

  const statusBadge = (() => {
    if (isCheckingApi && !apiStatus) {
      return (
        <span className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-slate-200 bg-[#F8F9FA] px-2.5 text-xs font-semibold text-slate-700">
          Verifica connessione API...
        </span>
      );
    }
    if (apiStatus?.ok) {
      return (
        <span className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-700" strokeWidth={1.75} />
          {apiStatus.keySource === 'custom'
            ? `Chiave API personale attiva (${modelPref === 'pro' ? 'Gemini 2.5 Pro' : 'Gemini 2.5 Flash'})`
            : `Chiave API server Supabase attiva (${apiStatus.serverKeyName || 'Gemini'})`}
        </span>
      );
    }
    return (
      <span className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-amber-200 bg-amber-50 px-2.5 text-xs font-semibold text-amber-900">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-700" strokeWidth={1.75} />
        {apiStatus?.error || 'Chiave API Gemini da configurare o verificare'}
      </span>
    );
  })();

  const entityLabel = state.currentEntity?.name || state.fundData.annualData.denominazioneEnte || 'Ente';

  return (
    <div className="space-y-4">
      {/* Barra compatta collegamento e gestione chiave API Gemini */}
      <div
        className="rounded-[8px] border border-slate-200 bg-white px-4 py-3.5 space-y-3"
        data-testid="chat-api-config-panel"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-slate-200 bg-[#FDF2F4] text-[#C8102E]">
              <KeyRound className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-[13.5px] font-semibold text-slate-900">Collegamento AI:</span>
              {statusBadge}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void refreshStatus()}
              disabled={isCheckingApi}
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingApi ? 'animate-spin' : ''}`} strokeWidth={1.75} />
              Aggiorna stato
            </button>
            <button
              type="button"
              onClick={() => setApiSettingsOpen(prev => !prev)}
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] px-3 text-xs font-semibold text-white transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5" strokeWidth={1.75} />
              {apiSettingsOpen ? 'Chiudi' : 'Modifica chiave API'}
            </button>
          </div>
        </div>

        {apiSettingsOpen && (
          <div className="border-t border-slate-200 pt-3.5 space-y-3 text-sm">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="gemini-chat-api-key">
                  Chiave API Gemini personale (opzionale — sovrascrive la chiave del server)
                </label>
                <div className="flex gap-2">
                  <input
                    id="gemini-chat-api-key"
                    type={showApiKey ? 'text' : 'password'}
                    className="flex-1 h-9 rounded-[6px] border border-slate-300 px-3 text-[13.5px] text-slate-900 bg-white focus:border-[#C8102E] focus:outline-none focus:ring-2 focus:ring-[#C8102E]/15"
                    placeholder="AIza... (lascia vuoto per usare la chiave del server Supabase)"
                    value={customApiKey}
                    onChange={e => setCustomApiKey(e.target.value)}
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    aria-label={showApiKey ? 'Nascondi chiave API' : 'Mostra chiave API'}
                    onClick={() => setShowApiKey(prev => !prev)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                  >
                    {showApiKey ? <EyeOff className="w-4 h-4" strokeWidth={1.75} /> : <Eye className="w-4 h-4" strokeWidth={1.75} />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Salvata localmente nel browser e inviata esclusivamente al momento della chiamata all&apos;assistente.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="gemini-chat-model">
                  Modello Gemini
                </label>
                <select
                  id="gemini-chat-model"
                  className="w-full h-9 rounded-[6px] border border-slate-300 px-3 text-[13.5px] text-slate-900 bg-white focus:border-[#C8102E] focus:outline-none focus:ring-2 focus:ring-[#C8102E]/15"
                  value={modelPref}
                  onChange={e => setModelPref(e.target.value === 'pro' ? 'pro' : 'flash')}
                >
                  <option value="flash">Gemini 2.5 Flash (Veloce)</option>
                  <option value="pro">Gemini 2.5 Pro (Approfondito)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSaveApiConfig()}
                disabled={isCheckingApi}
                className="inline-flex h-8 items-center rounded-[6px] bg-[#C8102E] px-3.5 text-xs font-semibold text-white hover:bg-[#9E0B22] transition-colors disabled:opacity-50"
              >
                Salva impostazioni
              </button>
              <button
                type="button"
                onClick={() => void handleTestConnection()}
                disabled={isCheckingApi}
                className="inline-flex h-8 items-center rounded-[6px] border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                {isCheckingApi ? 'Verifica in corso...' : 'Testa connessione'}
              </button>
              {customApiKey.trim() && (
                <button
                  type="button"
                  onClick={() => void handleUseServerKey()}
                  disabled={isCheckingApi}
                  className="inline-flex h-8 items-center px-2 text-xs font-semibold text-[#C8102E] underline hover:text-[#9E0B22]"
                >
                  Usa chiave del server
                </button>
              )}
            </div>

            {testFeedback && (
              <p
                role="status"
                className={`rounded-[6px] px-3 py-2 text-xs font-medium ${
                  testFeedback.ok
                    ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                    : 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]'
                }`}
              >
                {testFeedback.text}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Fascia ponte Google NotebookLM (Opzione 1) */}
      <div
        className="rounded-[8px] border border-slate-200 bg-[#F8F9FA] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
        data-testid="notebook-bridge-bar"
      >
        <div className="flex items-center gap-2 min-w-0 text-[13px] text-slate-700">
          <BookOpen className="w-4 h-4 text-slate-600 shrink-0" strokeWidth={1.75} />
          <span>Vuoi consultare anche il Notebook esterno con tutte le fonti aggiornate?</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyNotebookSummary()}
            data-testid="copy-notebook-summary-btn"
            className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {notebookCopied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" strokeWidth={1.75} />
                <span className="text-emerald-800">Riepilogo copiato</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-600" strokeWidth={1.75} />
                <span>Copia riepilogo dell&apos;ente per il Notebook</span>
              </>
            )}
          </button>
          <a
            href={GOOGLE_NOTEBOOK_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="open-google-notebook-link"
            className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-slate-200 bg-white px-3 text-xs font-semibold text-[#C8102E] hover:border-[#C8102E]/40 hover:bg-[#FDF2F4] transition-colors"
          >
            <span>Apri Notebook</span>
            <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.75} />
          </a>
        </div>
      </div>

      {/* Finestra Chat nativa flex senza doppio wrapper */}
      <section className="rounded-[8px] border border-slate-200 bg-white overflow-hidden flex flex-col h-[460px] sm:h-[520px]">
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-slate-200 bg-[#FDF2F4] text-[#C8102E]">
              <Bot className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 leading-tight">
                Assistente AI — Risorse del Fondo &amp; Normativa
              </h3>
              <p className="text-xs text-slate-500 truncate fp-tabular">
                Pratica attiva: <strong className="text-slate-700">{entityLabel}</strong> · Annualità{' '}
                <strong className="text-slate-700">{state.currentYear}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setMessages([WELCOME_MESSAGE]);
              setError(null);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
            Nuova conversazione
          </button>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4 bg-[#F8F9FA]">
          {messages.map(msg => (
            <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] sm:max-w-[78%] px-4 py-3 text-[13.5px] leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-[#C8102E] text-white rounded-[8px]'
                    : 'bg-white text-slate-800 border border-slate-200 rounded-[8px]'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.text}</p>
                {!!msg.sources?.length && (
                  <section aria-label="Fonti della risposta" className="mt-3 space-y-1.5 text-xs border-t border-slate-100 pt-2">
                    <p className="font-semibold text-slate-700">Fonti e pareri ARAN consultati</p>
                    {msg.sources.map((source, index) => (
                      <details key={index} className="rounded-[6px] bg-[#F8F9FA] border border-slate-200 p-2">
                        <summary className="cursor-pointer font-medium text-slate-800">
                          {source.title}
                          {source.part ? ` · parte ${source.part}` : ''}
                        </summary>
                        {source.excerpt && <p className="mt-1 whitespace-pre-wrap text-slate-600">{source.excerpt}</p>}
                        {source.url && /^https?:\/\//i.test(source.url) && (
                          <a className="underline text-[#C8102E] inline-block mt-1 font-medium" href={source.url} target="_blank" rel="noopener noreferrer">
                            Apri il documento
                          </a>
                        )}
                      </details>
                    ))}
                  </section>
                )}
                <p className={`text-[11px] mt-1.5 fp-tabular ${msg.sender === 'user' ? 'text-red-100' : 'text-slate-400'}`}>
                  {msg.timestamp.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}
                  {msg.sender === 'bot' && msg.model ? ` · ${msg.model}` : ''}
                </p>
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex justify-start">
              <div className="rounded-[8px] border border-slate-200 bg-white px-4 py-3">
                <LoadingSpinner size="sm" text="L'assistente sta analizzando pratica e normativa..." textColor="text-slate-600" />
              </div>
            </div>
          )}
          {error && (
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[#991B1B] flex items-start gap-2.5" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#991B1B]" strokeWidth={1.75} />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide">Errore assistente</p>
                  <p className="mt-0.5 text-[13.5px] whitespace-pre-wrap">{error}</p>
                </div>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        <footer className="shrink-0 px-4 py-3 border-t border-slate-200 bg-white">
          <div className="flex items-end gap-2.5">
            <textarea
              rows={2}
              className="flex-1 resize-none rounded-[6px] border border-slate-300 bg-[#F8F9FA] px-3.5 py-2.5 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#C8102E] focus:outline-none focus:ring-2 focus:ring-[#C8102E]/15 disabled:opacity-60"
              placeholder="Scrivi qui la tua domanda sulle risorse del Fondo, normativa o verifiche della pratica..."
              value={userInput}
              onChange={e => setUserInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendMessage();
                }
              }}
              disabled={isLoading}
            />
            <button
              type="button"
              onClick={() => void handleSendMessage()}
              disabled={isLoading || !userInput.trim()}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[6px] bg-[#C8102E] px-4 text-sm font-semibold text-white hover:bg-[#9E0B22] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Send className="w-4 h-4" strokeWidth={1.75} />
              <span>{isLoading ? 'Inviando...' : 'Invia'}</span>
            </button>
          </div>
        </footer>
      </section>

      {/* Domande rapide collassabili senza doppio padding */}
      <section className="rounded-[8px] border border-slate-200 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setQuickOpen(prev => !prev)}
          className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#F8F9FA] transition-colors"
          aria-expanded={quickOpen}
        >
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Sparkles className="w-4 h-4 text-[#C8102E]" strokeWidth={1.75} />
            Domande rapide sulle risorse del Fondo
          </span>
          {quickOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          )}
        </button>

        {quickOpen && (
          <div className="border-t border-slate-200 px-4 py-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {QUICK_PROMPTS.map(prompt => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isLoading}
                  onClick={() => void handleSendMessage(prompt)}
                  className="text-left rounded-[6px] border border-slate-200 bg-[#F8F9FA] px-3.5 py-2.5 text-xs font-medium text-slate-800 hover:border-[#C8102E] hover:bg-white hover:text-[#C8102E] transition-colors disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              L&apos;assistente risponde combinando normativa contrattuale/legale, documenti e pareri ARAN con{' '}
              <strong className="text-slate-700">tutti i dati della tua pratica</strong> (Costituzione, Limite art. 23, EQ, Straordinario, Dirigenza, Segretario e Distribuzione 2027).
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
