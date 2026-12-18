import { descriviVoce } from './vociRaccolta';
import React, { useState, useMemo } from 'react';
import indiceAnaliticoRaw from '../../data/normativa/normativa.indiceAnalitico.json';
import guidaSchedeRaw from '../../data/normativa/guida.schede.json';
import {
  IndiceAnaliticoEntry,
  NavigationScope,
  NormativaSchedaGuida,
} from '../../types';
import { useAppContext } from '../../contexts/AppContext';
import { BookOpen, Hash, Search, FileText, X } from 'lucide-react';

const indiceData = indiceAnaliticoRaw as IndiceAnaliticoEntry[];
const guidaSchede = guidaSchedeRaw as NormativaSchedaGuida[];

const schedaTitleById = new Map<string, string>(
  guidaSchede.map((s) => [s.id, s.titolo])
);

const ALL_AVAILABLE_LETTERS = Array.from(
  new Set(indiceData.map((e) => e.label.charAt(0).toUpperCase()))
).sort((a, b) => a.localeCompare(b, 'it'));

interface GroupedIndice {
  [letter: string]: IndiceAnaliticoEntry[];
}

export const IndiceAnaliticoPage: React.FC = () => {
  const { dispatch } = useAppContext();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    if (!query.trim()) return indiceData;
    const q = query.toLowerCase();
    return indiceData.filter(
      (e) =>
        e.label.toLowerCase().includes(q) ||
        (e.subLabel || '').toLowerCase().includes(q)
    );
  }, [query]);

  const grouped = useMemo<GroupedIndice>(() => {
    const res: GroupedIndice = {};
    filtered.forEach((entry) => {
      const letter = entry.label.charAt(0).toUpperCase();
      if (!res[letter]) res[letter] = [];
      res[letter].push(entry);
    });
    const sortedRes: GroupedIndice = {};
    Object.keys(res)
      .sort((a, b) => a.localeCompare(b, 'it'))
      .forEach((l) => {
        sortedRes[l] = res[l].sort((a, b) => a.label.localeCompare(b.label, 'it'));
      });
    return sortedRes;
  }, [filtered]);

  const navigateToArticle = (articleId: string) => {
    dispatch({ type: 'SET_SELECTED_ARTICLE', payload: articleId });
    dispatch({ type: 'SET_NAVIGATION_SCOPE', payload: NavigationScope.NORMATIVA });
    dispatch({ type: 'SET_ACTIVE_TAB', payload: 'raccoltaSistematica' });
  };

  const navigateToScheda = (schedaId: string) => {
    dispatch({ type: 'SET_SELECTED_SCHEDA', payload: schedaId });
    dispatch({ type: 'SET_NAVIGATION_SCOPE', payload: NavigationScope.NORMATIVA });
    dispatch({ type: 'SET_ACTIVE_TAB', payload: 'guidaContratto' });
  };

  const [expandedEntries, setExpandedEntries] = useState<Record<string, boolean>>({});

  const toggleExpand = (entryId: string) => {
    setExpandedEntries((prev) => ({ ...prev, [entryId]: !prev[entryId] }));
  };

  const jumpToLetter = (letter: string) => {
    const el = document.getElementById(`indice-letter-${letter}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="max-w-6xl mx-auto py-6 text-slate-900 px-4 space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-[8px] border border-slate-200">
        <div className="flex items-center gap-3.5">
          <div className="w-9 h-9 rounded-[6px] bg-[#FDF2F4] border border-[#C8102E]/20 text-[#C8102E] flex items-center justify-center shrink-0">
            <Hash className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Indice Analitico
            </h1>
            <p className="text-slate-600 text-[13px] fp-tabular">
              {filtered.length === indiceData.length
                ? `${indiceData.length} voci tematiche · Collegamenti alla raccolta aggiornata al 28.10.2026`
                : `${filtered.length} di ${indiceData.length} voci corrispondenti`}
            </p>
          </div>
        </div>

        <div className="relative group w-full md:w-80">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#C8102E] transition-colors"
            size={16}
          />
          <input
            type="search"
            aria-label="Cerca voce indice analitico"
            placeholder="Cerca voce indice..."
            className="w-full h-9 pl-9 pr-9 bg-white border border-slate-300 rounded-[6px] text-[13.5px] text-slate-900 focus:ring-2 focus:ring-[#C8102E]/15 focus:border-[#C8102E] outline-none transition-colors"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Pulisci filtro indice"
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Barra alfabetica A-Z */}
      <nav
        aria-label="Salta alla lettera"
        className="bg-white border border-slate-200 rounded-[8px] p-3 flex flex-wrap items-center gap-1.5"
      >
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 px-2">
          Lettera:
        </span>
        {ALL_AVAILABLE_LETTERS.map((letter) => {
          const isAvailable = Boolean(grouped[letter]?.length);
          return (
            <button
              key={letter}
              type="button"
              disabled={!isAvailable}
              onClick={() => jumpToLetter(letter)}
              className={`min-w-[2rem] h-8 px-2 rounded-[6px] text-xs font-semibold transition-colors ${
                isAvailable
                  ? 'bg-[#F8F9FA] border border-slate-200 text-slate-700 hover:bg-[#FDF2F4] hover:border-[#C8102E]/40 hover:text-[#C8102E]'
                  : 'text-slate-300 cursor-not-allowed'
              }`}
            >
              {letter}
            </button>
          );
        })}
      </nav>

      {/* Index Alphabetical View */}
      {Object.keys(grouped).length === 0 ? (
        <div className="text-center py-14 bg-white rounded-[8px] border border-dashed border-slate-300">
          <Search size={32} className="mx-auto text-slate-300 mb-3" />
          <p className="text-base font-semibold text-slate-700">
            Nessuna voce trovata per "{query}"
          </p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="mt-3 text-sm font-semibold text-[#C8102E] hover:underline"
          >
            Mostra tutte le {indiceData.length} voci
          </button>
        </div>
      ) : (
        <div className="columns-1 md:columns-2 lg:columns-3 gap-5 space-y-5">
          {Object.entries(grouped).map(([letter, entries]) => (
            <div
              key={letter}
              id={`indice-letter-${letter}`}
              className="scroll-mt-6 break-inside-avoid bg-white rounded-[8px] border border-slate-200 overflow-hidden"
            >
              <div className="bg-[#F8F9FA] px-4 py-2 border-b border-slate-200 font-bold text-lg text-slate-700 text-center">
                {letter}
              </div>
              <div className="p-4 space-y-4">
                {entries.map((entry, idx) => {
                  const entryKey = `${entry.id}-${idx}`;
                  const isExpanded = !!expandedEntries[entryKey];
                  const hasArticles = entry.relatedArticleIds.length > 0;
                  const hasSchede = entry.relatedSchedaIds.length > 0;

                  return (
                    <div key={entryKey} className="group">
                      <div className="font-semibold text-slate-800 text-[13.5px] mb-1.5 leading-tight">
                        {entry.label}
                        {entry.subLabel && (
                          <span className="ml-1 text-slate-500 font-normal text-xs">
                            — {entry.subLabel}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1.5 ml-1 border-l-2 border-slate-200 pl-3">
                        {/* Articoli collegati */}
                        {hasArticles && (
                          <div className="space-y-1">
                            {(isExpanded
                              ? entry.relatedArticleIds
                              : entry.relatedArticleIds.slice(0, 3)
                            ).map((artId) => {
                              const described = descriviVoce(artId);

                              return (
                                <button
                                  key={artId}
                                  type="button"
                                  onClick={() => navigateToArticle(artId)}
                                  title={described}
                                  className="flex items-center gap-1.5 text-xs text-slate-700 hover:text-[#C8102E] hover:underline text-left max-w-full"
                                >
                                  <BookOpen size={12} className="shrink-0 text-slate-500" />
                                  <span className="truncate">{described}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Schede guida collegate */}
                        {hasSchede && (
                          <div className="space-y-1">
                            {(isExpanded
                              ? entry.relatedSchedaIds
                              : entry.relatedSchedaIds.slice(0, 2)
                            ).map((schedaId) => {
                              const realTitle =
                                schedaTitleById.get(schedaId) ||
                                schedaId.replace(/^scheda-/, 'Scheda ').replace(/-/g, ' ');
                              return (
                                <button
                                  key={schedaId}
                                  type="button"
                                  onClick={() => navigateToScheda(schedaId)}
                                  title={realTitle}
                                  className="flex items-center gap-1.5 text-xs text-[#C8102E] hover:text-[#9E0B22] hover:underline text-left leading-tight"
                                >
                                  <FileText size={12} className="shrink-0 mt-0.5 self-start" />
                                  <span className="line-clamp-2">{realTitle}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Pulsante di espansione */}
                        {(entry.relatedArticleIds.length > 3 ||
                          entry.relatedSchedaIds.length > 2) && (
                          <button
                            type="button"
                            onClick={() => toggleExpand(entryKey)}
                            className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 hover:text-[#C8102E] transition-colors flex items-center gap-1 mt-1 fp-tabular"
                          >
                            {isExpanded ? (
                              <>Mostra meno</>
                            ) : (
                              <>
                                +
                                {entry.relatedArticleIds.length +
                                  entry.relatedSchedaIds.length -
                                  (Math.min(3, entry.relatedArticleIds.length) +
                                    Math.min(2, entry.relatedSchedaIds.length))}{' '}
                                collegamenti
                              </>
                            )}
                          </button>
                        )}

                        {!hasArticles && !hasSchede && (
                          <p className="text-xs text-slate-400 italic">Nessun collegamento trovato</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
