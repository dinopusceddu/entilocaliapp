import React, { useEffect, useMemo, useState } from 'react';
import { useOpinions, dateKey, opinionText, relevance, safeSource } from './aranArchive';
import { descriviVoce } from './vociRaccolta';
import guidaMetaRaw from '../../data/normativa/guida.meta.json';
import guidaSchedeRaw from '../../data/normativa/guida.schede.json';
import raccoltaArticlesRaw from '../../data/normativa/raccolta.articles.json';
import {
  NormativaArticle,
  NormativaGuidaMeta,
  NormativaParereAran,
  NormativaSchedaGuida,
} from '../../types';
import {
  AlertTriangle,
  ArrowUpDown,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileText,
  MessageSquare,
  Search,
  Tag as TagIcon,
  X,
} from 'lucide-react';
import { useAppContext } from '../../contexts/AppContext';

const guidaMeta = guidaMetaRaw as NormativaGuidaMeta;
const guidaSchede = guidaSchedeRaw as NormativaSchedaGuida[];
const raccoltaArticles = raccoltaArticlesRaw as NormativaArticle[];

const PAGE_SIZE = 25;

const schedaTitleById = new Map<string, string>(
  guidaSchede.map((s) => [s.id, s.titolo])
);

const articleInfoById = new Map<string, { label: string; fonte: string }>(
  raccoltaArticles.map((a) => [a.id, { label: a.label, fonte: a.fonte }])
);

const MONTHS_IT: Record<string, number> = {
  gennaio: 0,
  febbraio: 1,
  marzo: 2,
  aprile: 3,
  maggio: 4,
  giugno: 5,
  luglio: 6,
  agosto: 7,
  settembre: 8,
  ottobre: 9,
  novembre: 10,
  dicembre: 11,
};

function parseDateScore(rawDate: string): number {
  const s = (rawDate || '').trim().toLowerCase();
  if (!s || s === 'storico' || s === 'guida ccnl') return 0;

  // dd mese yyyy (es. "03 Novembre 2020", "08 Giugno 2026")
  const itMatch = s.match(/(\d{1,2})\s+([a-zà]+)\s+(\d{4})/);
  if (itMatch) {
    const day = Number(itMatch[1]);
    const month = MONTHS_IT[itMatch[2]];
    const year = Number(itMatch[3]);
    if (month !== undefined) {
      return Date.UTC(year, month, day);
    }
  }

  // dd/mm/yyyy
  const slashMatch = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (slashMatch) {
    return Date.UTC(Number(slashMatch[3]), Number(slashMatch[2]) - 1, Number(slashMatch[1]));
  }

  // yyyy-mm-dd
  const isoMatch = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }

  // Solo anno es. "2026 (Guida CCNL)"
  const yearMatch = s.match(/\b(20\d{2}|19\d{2})\b/);
  if (yearMatch) {
    return Date.UTC(Number(yearMatch[1]), 0, 1);
  }

  return 0;
}

function getNumericCodeScore(parere: NormativaParereAran): number {
  const code = String(parere.aranId || parere.id || '');
  const m = code.match(/\d+/);
  return m ? Number(m[0]) : 0;
}

interface ParereCardProps {
  parere: NormativaParereAran;
  defaultExpanded?: boolean;
  onNavigateToArticle: (articleId: string) => void;
  onNavigateToScheda: (schedaId: string) => void;
}

const ParereCard: React.FC<ParereCardProps> = ({
  parere,
  defaultExpanded = false,
  onNavigateToArticle,
  onNavigateToScheda,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  useEffect(() => {
    setExpanded(defaultExpanded);
  }, [defaultExpanded, parere.id]);

  let rawQuesito = parere.quesito || parere.domanda || '';
  let rawRisposta = parere.risposta || '';
  const dataPub = parere.dataPubblicazione || parere.data || '';
  const argomenti = parere.argomenti?.length ? parere.argomenti : parere.tags || [];

  if (!rawRisposta.trim() && rawQuesito.includes('\n')) {
    const parts = rawQuesito.split(/\n+/);
    rawQuesito = parts[0];
    rawRisposta = parts.slice(1).join('\n\n');
  }

  const hasRisposta = rawRisposta.trim().length > 0;
  const isQuestionTooLong = rawQuesito.length > 300;
  const canExpand = hasRisposta || isQuestionTooLong;

  const validArticoli = (parere.articoliCollegati || []).filter((id) =>
    articleInfoById.has(id)
  );
  const validSchede = (parere.schedeCollegate || []).filter((id) =>
    schedaTitleById.has(id)
  );

  return (
    <article className="bg-white border border-slate-200 rounded-[8px] overflow-hidden">
      {/* Header */}
      <div className="bg-[#F8F9FA] px-5 py-3 border-b border-slate-200 flex justify-between items-center flex-wrap gap-2">
        <div className="flex flex-wrap items-center gap-2 fp-tabular">
          <span className="font-semibold text-slate-800 text-[13.5px]">
            Parere{' '}
            <span className="text-[#C8102E]">
              #{parere.aranId || parere.id}
            </span>
          </span>
          {(parere.codiciSecondari || []).map((c) => (
            <span
              key={c}
              className="text-xs px-2 py-0.5 rounded-[6px] bg-white border border-slate-200 text-slate-700"
            >
              {c}
            </span>
          ))}
          {dataPub && (
            <span className="text-xs text-slate-600 bg-white px-2 py-0.5 rounded-[6px] border border-slate-200">
              {dataPub}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {argomenti.slice(0, 4).map((arg, idx) => (
            <span
              key={idx}
              className="flex items-center gap-1 text-[10px] uppercase font-semibold text-[#C8102E] bg-[#FDF2F4] border border-[#C8102E]/20 px-2 py-0.5 rounded-[6px]"
            >
              <TagIcon size={10} /> {arg}
            </span>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="p-5">
        <div className="mb-3.5">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Quesito</h4>
          <p
            className={`font-medium text-slate-800 leading-relaxed text-[13.5px] ${
              !expanded ? 'line-clamp-4' : ''
            }`}
          >
            {rawQuesito}
          </p>
        </div>

        {safeSource(parere.urlFonte) && (
          <a
            className="text-xs underline mr-3 text-slate-600 hover:text-[#C8102E] inline-block mb-2"
            href={safeSource(parere.urlFonte)}
            target="_blank"
            rel="noreferrer"
          >
            Fonte ARAN ↗
          </a>
        )}
        {parere.dataPubblicazione === 'Storico' && (
          <p className="text-xs text-slate-500 mb-2">
            Scheda storica · Risposta non disponibile nella fonte locale
          </p>
        )}

        {canExpand && (
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="flex items-center gap-1 text-xs text-[#C8102E] hover:text-[#9E0B22] font-semibold hover:underline mb-3"
          >
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            {expanded
              ? hasRisposta
                ? 'Nascondi risposta'
                : 'Mostra meno'
              : hasRisposta
              ? 'Leggi risposta / orientamento ARAN'
              : 'Leggi tutto'}
          </button>
        )}

        {expanded && hasRisposta && (
          <div className="pt-3 border-t border-slate-200">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-2">
              Risposta / Orientamento Applicativo
            </h4>
            <div className="text-slate-700 leading-relaxed text-[13.5px] whitespace-pre-wrap">
              {rawRisposta}
            </div>
          </div>
        )}

        {(validArticoli.length > 0 || validSchede.length > 0) && (
          <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap gap-2">
            {validSchede.map((schedaId) => {
              const title = schedaTitleById.get(schedaId)!;
              return (
                <button
                  key={schedaId}
                  type="button"
                  onClick={() => onNavigateToScheda(schedaId)}
                  className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-[6px] bg-[#F8F9FA] text-slate-800 border border-slate-200 hover:border-[#C8102E]/40 hover:text-[#C8102E] transition-colors font-medium"
                >
                  <FileText size={12} />
                  <span>Guida: {title}</span>
                </button>
              );
            })}
            {validArticoli.slice(0, 4).map((artId) => {
              const described = descriviVoce(artId);
              return (
                <button
                  key={artId}
                  type="button"
                  onClick={() => onNavigateToArticle(artId)}
                  className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-[6px] bg-[#F8F9FA] text-slate-800 border border-slate-200 hover:border-[#C8102E]/40 hover:text-[#C8102E] transition-colors font-medium text-left"
                >
                  <BookOpen size={12} className="shrink-0" />
                  <span>
                    {parere.links?.[artId] ? `${parere.links[artId]} · ` : ''}
                    {described}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
};

export const PareriAranPage: React.FC = () => {
  const pareriData = useOpinions();
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [sortMode, setSortMode] = useState<'recenti' | 'archivio'>('recenti');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showAllTags, setShowAllTags] = useState(false);
  const [showAvvertenza, setShowAvvertenza] = useState(false);
  const { state, dispatch } = useAppContext();

  // Deep linking da ricerca normativa
  useEffect(() => {
    if (state.selectedParereId) {
      setQuery(state.selectedParereId);
      setSelectedTag('');
      dispatch({ type: 'SET_SELECTED_PARERE_ARAN', payload: undefined });
    }
  }, [state.selectedParereId, dispatch]);

  // Reset paginazione al cambio filtri
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, selectedTag, sortMode]);

  // Tag ordinati per frequenza decrescente
  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    pareriData.forEach((p) => {
      const uniqueForParere = new Set<string>([
        ...(p.argomenti || []),
        ...(p.tags || []),
      ]);
      uniqueForParere.forEach((t) => {
        if (t) counts.set(t, (counts.get(t) || 0) + 1);
      });
    });
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'it'))
      .map(([tag, count]) => ({ tag, count }));
  }, [pareriData]);

  const filteredPareri = useMemo(() => {
    let result = pareriData;
    if (selectedTag) {
      result = result.filter(
        (p) =>
          (p.argomenti || []).includes(selectedTag) ||
          (p.tags || []).includes(selectedTag)
      );
    }
    const q = query.trim();
    const withScores = result
      .map((p) => ({
        p,
        score: q
          ? relevance(
              q,
              ['Parere ARAN', p.aranId || p.id, p.id, ...(p.codiciSecondari || [])].join(' '),
              opinionText(p)
            )
          : 1,
      }))
      .filter((x) => x.score > 0);

    if (sortMode === 'recenti') {
      return [...withScores]
        .sort((a, b) => {
          if (q && b.score !== a.score) return b.score - a.score;
          const da = dateKey(a.p.dataPubblicazione || a.p.data || '') || parseDateScore(a.p.dataPubblicazione || a.p.data || '');
          const db = dateKey(b.p.dataPubblicazione || b.p.data || '') || parseDateScore(b.p.dataPubblicazione || b.p.data || '');
          if (da !== db) return db - da;
          return getNumericCodeScore(b.p) - getNumericCodeScore(a.p);
        })
        .map((x) => x.p);
    }

    return [...withScores]
      .sort((a, b) => (q ? b.score - a.score : 0))
      .map((x) => x.p);
  }, [query, selectedTag, sortMode, pareriData]);

  const displayedTags = showAllTags ? tagCounts : tagCounts.slice(0, 20);
  const visiblePareri = filteredPareri.slice(0, visibleCount);
  const remainingCount = Math.max(0, filteredPareri.length - visiblePareri.length);

  const navigateToArticle = (articleId: string) => {
    dispatch({ type: 'SET_SELECTED_ARTICLE', payload: articleId });
    dispatch({ type: 'SET_ACTIVE_TAB', payload: 'raccoltaSistematica' });
  };

  const navigateToScheda = (schedaId: string) => {
    dispatch({ type: 'SET_SELECTED_SCHEDA', payload: schedaId });
    dispatch({ type: 'SET_ACTIVE_TAB', payload: 'guidaContratto' });
  };

  return (
    <div className="max-w-5xl mx-auto py-6 text-slate-900 px-4 space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 bg-white p-5 rounded-[8px] border border-slate-200">
        <div className="flex items-center gap-3.5">
          <div className="w-9 h-9 rounded-[6px] bg-[#FDF2F4] border border-[#C8102E]/20 text-[#C8102E] flex items-center justify-center shrink-0">
            <MessageSquare size={18} strokeWidth={1.75} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Archivio Pareri ARAN
            </h1>
            <p className="text-slate-600 text-[13px] fp-tabular">
              {pareriData.length} pareri — Comparto Funzioni Locali (inclusi orientamenti 2026)
            </p>
          </div>
        </div>
        <div className="relative w-full md:w-80">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search size={16} />
          </div>
          <input
            type="search"
            aria-label="Cerca nei pareri ARAN"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca codice (es. 39101), testo o tema..."
            className="block w-full h-9 pl-9 pr-8 border border-slate-300 rounded-[6px] text-[13.5px] bg-white text-slate-900 focus:border-[#C8102E] focus:outline-none focus:ring-2 focus:ring-[#C8102E]/15 transition-colors"
          />
          {query && (
            <button
              type="button"
              aria-label="Pulisci ricerca pareri"
              onClick={() => setQuery('')}
              className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Avvertenza ARAN compatta e collassabile */}
      <div className="bg-amber-50 border border-amber-200 rounded-[8px] px-4 py-3 text-xs text-amber-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle size={15} className="text-amber-700 shrink-0" />
            <span>
              {guidaMeta.avvertenzaAranTitolo}: gli orientamenti ARAN sono interpretazioni di parte datoriale, non interpretazione autentica.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowAvvertenza((v) => !v)}
            className="font-semibold underline hover:no-underline shrink-0"
          >
            {showAvvertenza ? 'Chiudi avvertenza' : 'Leggi avvertenza completa'}
          </button>
        </div>
        {showAvvertenza && (
          <div className="mt-2.5 pt-2.5 border-t border-amber-200 space-y-1.5 leading-relaxed">
            {guidaMeta.avvertenzaAranParagrafi.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        )}
      </div>

      {/* Tag filter ordinati per frequenza */}
      <div className="flex flex-wrap gap-1.5 items-center">
        <button
          type="button"
          onClick={() => setSelectedTag('')}
          className={`text-xs px-2.5 py-1 rounded-[6px] border font-medium transition-colors fp-tabular ${
            !selectedTag
              ? 'bg-[#C8102E] text-white border-[#C8102E]'
              : 'bg-white text-slate-700 border-slate-300 hover:border-[#C8102E] hover:text-[#C8102E]'
          }`}
        >
          Tutti ({pareriData.length})
        </button>
        {displayedTags.map(({ tag, count }) => (
          <button
            type="button"
            key={tag}
            onClick={() => setSelectedTag(tag === selectedTag ? '' : tag)}
            className={`text-xs px-2.5 py-1 rounded-[6px] border font-medium transition-colors fp-tabular ${
              selectedTag === tag
                ? 'bg-[#C8102E] text-white border-[#C8102E]'
                : 'bg-white text-slate-700 border-slate-300 hover:border-[#C8102E] hover:text-[#C8102E]'
            }`}
          >
            {tag} ({count})
          </button>
        ))}
        {tagCounts.length > 20 && (
          <button
            type="button"
            onClick={() => setShowAllTags((v) => !v)}
            className="text-xs px-2.5 py-1 rounded-[6px] font-semibold text-[#C8102E] hover:underline fp-tabular"
          >
            {showAllTags
              ? 'Mostra meno argomenti'
              : `Mostra tutti gli argomenti (${tagCounts.length})`}
          </button>
        )}
      </div>

      {/* Conteggio risultati + ordinamento */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 fp-tabular">
        <div>
          {filteredPareri.length} pareri trovati {selectedTag && `per "${selectedTag}"`}{' '}
          {query && `contengono "${query}"`}
          {filteredPareri.length > 0 &&
            ` · visualizzati ${visiblePareri.length} di ${filteredPareri.length}`}
        </div>
        <button
          type="button"
          onClick={() => setSortMode((m) => (m === 'recenti' ? 'archivio' : 'recenti'))}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border border-slate-300 bg-white text-slate-700 hover:border-[#C8102E] hover:text-[#C8102E] font-medium transition-colors"
        >
          <ArrowUpDown size={13} />
          Ordine: {sortMode === 'recenti' ? 'Più recenti' : 'Ordine archivio'}
        </button>
      </div>

      {/* Lista paginata */}
      <div className="space-y-4">
        {visiblePareri.map((parere) => (
          <ParereCard
            key={parere.id}
            parere={parere}
            defaultExpanded={filteredPareri.length === 1}
            onNavigateToArticle={navigateToArticle}
            onNavigateToScheda={navigateToScheda}
          />
        ))}
        {filteredPareri.length === 0 && (
          <div className="text-center py-12 text-slate-500 bg-white rounded-[8px] border border-dashed border-slate-300">
            Nessun parere trovato per "{query || selectedTag}"
          </div>
        )}
      </div>

      {/* Pulsante Mostra altri */}
      {remainingCount > 0 && (
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            className="px-5 py-2 rounded-[6px] bg-white border border-slate-300 text-sm font-semibold text-slate-700 hover:border-[#C8102E] hover:text-[#C8102E] transition-colors fp-tabular"
          >
            Mostra altri {Math.min(PAGE_SIZE, remainingCount)} pareri (rimanenti: {remainingCount})
          </button>
        </div>
      )}
    </div>
  );
};
