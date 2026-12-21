import { LibraryLinks } from '../../library/LibraryPage';
import React, { useEffect, useMemo, useState } from 'react';
import { NormativaSearchBar, NormativaSearchType } from '../../components/normativa/NormativaSearchBar';
import searchIndexRaw from '../../data/normativa/normativa.searchIndex.json';
import guideData from '../../data/normativa/guida.schede.json';
import { NormativaIndexEntry } from '../../types';
import { BookOpen, FileText, MessageSquare, ChevronRight, Search } from 'lucide-react';
import { useAppContext } from '../../contexts/AppContext';
import { useOpinions, relevance, dateKey, opinionText, articles, guides, norm } from './aranArchive';

export const NORMATIVA_PENDING_SEARCH_KEY = 'normativa_pending_search_query';

const base = (searchIndexRaw as NormativaIndexEntry[]).filter((e) => e.type !== 'aran');
const contracts = [
  ...new Set(
    [...articles.values()]
      .flatMap((a) => a.fonte.match(/\d+\.\d+\.\d{4}/g) || [])
      .map((d) =>
        d
          .split('.')
          .map((n) => n.padStart(2, '0'))
          .join('.'),
      ),
  ),
].sort((a, b) => b.split('.').reverse().join('').localeCompare(a.split('.').reverse().join('')));
const contractKey = (s: string) => s.split('.').map(Number).join('.');

export function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokenizeQuery(q: string): string[] {
  return q
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

export const RicercaNormativaPage: React.FC = () => {
  const opinions = useOpinions();
  const [year, setYear] = useState('');
  const [contract, setContract] = useState('');
  const [number, setNumber] = useState('');
  const [topic, setTopic] = useState('');
  const [guide, setGuide] = useState('');
  const [recent, setRecent] = useState(false);
  const topics = useMemo(() => [...new Set(opinions.flatMap((p) => p.argomenti))].sort(), [opinions]);
  const [query, setQuery] = useState('');
  const [type, setType] = useState<NormativaSearchType>('all');
  const [hasSearched, setHasSearched] = useState(false);
  const { dispatch } = useAppContext();

  useEffect(() => {
    try {
      const pending = sessionStorage.getItem(NORMATIVA_PENDING_SEARCH_KEY);
      if (pending && pending.trim()) {
        sessionStorage.removeItem(NORMATIVA_PENDING_SEARCH_KEY);
        setQuery(pending.trim());
        setType('all');
        setHasSearched(true);
      }
    } catch {
      // sessionStorage potrebbe non essere disponibile in alcuni ambienti test
    }
  }, []);

  const handleSearch = (newQuery: string, newType: NormativaSearchType) => {
    setQuery(newQuery);
    setType(newType);
    setHasSearched(true);
  };

  const matchedAllTypes = useMemo(() => {
    const activeFilters = Boolean(contract || year || topic || number || guide);
    if (!query.trim() && !activeFilters && type === 'all') return [];
    const lookup = new Map(opinions.map((p) => [p.id, p]));
    const all: NormativaIndexEntry[] = [
      ...base,
      ...opinions.map((p) => ({
        type: 'aran' as const,
        id: p.id,
        title: ['Parere ARAN #' + p.id, ...(p.codiciSecondari || [])].join(' · '),
        subtitle: [p.dataPubblicazione, ...p.argomenti].join(' · '),
        content: p.quesito + ' ' + p.risposta,
      })),
    ];

    return all
      .flatMap((entry) => {
        const p = entry.type === 'aran' ? lookup.get(entry.id) : undefined;
        if (year && !p?.dataPubblicazione.endsWith(year)) return [];
        if (topic && !p?.argomenti.includes(topic)) return [];
        if (
          guide &&
          !p?.schedeCollegate.includes(guide) &&
          entry.id !== guide &&
          !(guideData.find((g) => g.id === guide)?.articoliCollegati as string[] | undefined)?.includes(
            entry.id,
          )
        ) {
          return [];
        }
        if (contract || number) {
          const ids: string[] = p?.articoliCollegati ||
            guideData.find((g) => g.id === entry.id)?.articoliCollegati || [entry.id];
          if (
            !ids.some((id) => {
              const a = articles.get(id);
              return (
                a &&
                (!number || norm(a.label) === norm('Art. ' + number)) &&
                (!contract ||
                  contractKey(a.fonte.match(/\d+\.\d+\.\d{4}/)?.[0] || '') === contractKey(contract))
              );
            })
          ) {
            return [];
          }
        }
        const score = query.trim()
          ? relevance(query, entry.title, p ? opinionText(p) : entry.content + ' ' + (entry.subtitle || ''))
          : 1;
        return score ? [{ entry, score, date: dateKey(p?.dataPubblicazione) }] : [];
      })
      .sort((a, b) =>
        recent ? b.date - a.date || b.score - a.score : b.score - a.score || b.date - a.date
      )
      .map((x) => x.entry);
  }, [query, type, opinions, year, contract, number, topic, guide, recent]);

  const countsByType = useMemo(() => {
    const counts = { all: matchedAllTypes.length, articolo: 0, guida: 0, aran: 0 };
    for (const item of matchedAllTypes) {
      counts[item.type] = (counts[item.type] || 0) + 1;
    }
    return counts;
  }, [matchedAllTypes]);

  const results = useMemo(() => {
    if (type === 'all') return matchedAllTypes;
    return matchedAllTypes.filter((entry) => entry.type === type);
  }, [matchedAllTypes, type]);

  const highlightSnippet = (text: string, q: string) => {
    const tokens = tokenizeQuery(q.replace(/"/g, ''));
    if (tokens.length === 0) return text.length > 200 ? `${text.slice(0, 200)}...` : text;

    const lowerText = text.toLowerCase();
    const firstMatchIdx = tokens
      .map((t) => lowerText.indexOf(t))
      .filter((idx) => idx !== -1)
      .sort((a, b) => a - b)[0];

    if (firstMatchIdx === undefined) {
      return text.length > 180 ? `${text.substring(0, 180)}...` : text;
    }

    const start = Math.max(0, firstMatchIdx - 80);
    const end = Math.min(text.length, firstMatchIdx + 140);

    let snippet = text.substring(start, end);
    if (start > 0) snippet = '...' + snippet;
    if (end < text.length) snippet = snippet + '...';

    const escapedTokens = [...new Set(tokens)]
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp);

    if (escapedTokens.length === 0) return snippet;

    const regex = new RegExp(`(${escapedTokens.join('|')})`, 'gi');
    const tokenSet = new Set(tokens);
    const parts = snippet.split(regex);

    return (
      <>
        {parts.map((p, i) =>
          tokenSet.has(p.toLowerCase()) ? (
            <strong
              key={i}
              className="bg-amber-200 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 rounded px-0.5"
            >
              {p}
            </strong>
          ) : (
            <React.Fragment key={i}>{p}</React.Fragment>
          )
        )}
      </>
    );
  };

  const navigateToResult = (entry: NormativaIndexEntry) => {
    if (entry.type === 'articolo') {
      dispatch({ type: 'SET_SELECTED_ARTICLE', payload: entry.id });
      dispatch({ type: 'SET_ACTIVE_TAB', payload: 'raccoltaSistematica' });
    } else if (entry.type === 'aran') {
      dispatch({ type: 'SET_SELECTED_PARERE_ARAN', payload: entry.id });
      dispatch({ type: 'SET_ACTIVE_TAB', payload: 'pareriAran' });
    } else {
      dispatch({ type: 'SET_SELECTED_SCHEDA', payload: entry.id });
      dispatch({ type: 'SET_ACTIVE_TAB', payload: 'guidaContratto' });
    }
  };

  const filterChips: Array<{ id: NormativaSearchType; label: string; count: number }> = [
    { id: 'all', label: 'Tutti', count: countsByType.all },
    { id: 'articolo', label: 'CCNL', count: countsByType.articolo },
    { id: 'guida', label: 'Guida', count: countsByType.guida },
    { id: 'aran', label: 'Pareri ARAN', count: countsByType.aran },
  ];

  const showResults = hasSearched || Boolean(contract || year || topic || number || guide);

  return (
    <div className="max-w-5xl mx-auto py-6 text-slate-900 px-4 space-y-5">
      <div className="border-b border-slate-200 pb-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#C8102E] mb-1">
          Normativa e Contratti
        </div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Ricerca Normativa</h1>
        <p className="text-slate-600 text-[13px] mt-0.5">
          Cerca all'interno di tutto l'archivio testuale: Raccolta CCNL, Guida al Contratto e Pareri ARAN.
        </p>
      </div>

      <div className="bg-white p-5 rounded-[8px] border border-slate-200">
        <NormativaSearchBar onSearch={handleSearch} initialQuery={query} initialType={type} />

        <div className="mt-4 grid sm:grid-cols-3 gap-3 text-[13px] [&_select]:min-w-0 [&_select]:h-9 [&_select]:px-2.5 [&_select]:rounded-[6px] [&_select]:border [&_select]:border-slate-300 [&_select]:bg-white [&_select]:text-slate-800">
          <select aria-label="Contratto" value={contract} onChange={(e) => setContract(e.target.value)}>
            <option value="">Tutti i CCNL</option>
            {contracts.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <input
            className="h-9 border border-slate-300 rounded-[6px] px-2.5 bg-white text-slate-900 focus:border-[#C8102E] focus:outline-none focus:ring-2 focus:ring-[#C8102E]/15"
            aria-label="Numero articolo"
            placeholder="Articolo (es. 84)"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
          <select aria-label="Anno ARAN" value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="">Anno del parere</option>
            {[...new Set(opinions.map((p) => p.dataPubblicazione.slice(-4)).filter((y) => /^\d{4}$/.test(y)))]
              .sort()
              .reverse()
              .map((y) => (
                <option key={y}>{y}</option>
              ))}
          </select>
          <select aria-label="Argomento ARAN" value={topic} onChange={(e) => setTopic(e.target.value)}>
            <option value="">Argomento ARAN</option>
            {topics.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select aria-label="Scheda guida" value={guide} onChange={(e) => setGuide(e.target.value)}>
            <option value="">Scheda guida</option>
            {[...guides].map(([id, t]) => (
              <option key={id} value={id}>
                {t}
              </option>
            ))}
          </select>
          <select
            aria-label="Ordine"
            value={Number(recent)}
            onChange={(e) => setRecent(e.target.value === '1')}
          >
            <option value="0">Pertinenza</option>
            <option value="1">Pareri più recenti</option>
          </select>
        </div>

        {showResults && type === 'all' && query.trim() && <LibraryLinks query={query} />}
        {showResults && (
          <div className="mt-4 pt-3.5 border-t border-slate-200 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
              Filtra risultati:
            </span>
            {filterChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setType(chip.id)}
                className={`text-xs px-3 py-1 rounded-[6px] border font-semibold transition-colors fp-tabular ${
                  type === chip.id
                    ? 'bg-[#C8102E] text-white border-[#C8102E]'
                    : 'bg-[#F8F9FA] text-slate-700 border-slate-200 hover:border-[#C8102E]/40 hover:text-[#C8102E]'
                }`}
              >
                {chip.label} ({chip.count})
              </button>
            ))}
          </div>
        )}
      </div>

      {showResults && (
        <div className="space-y-4">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider fp-tabular">
            {results.length} {results.length === 1 ? 'risultato trovato' : 'risultati trovati'} per "{query}"
          </div>

          <div className="grid gap-3">
            {results.map((result) => (
              <div
                key={`${result.type}-${result.id}`}
                onClick={() => navigateToResult(result)}
                className="bg-white border border-slate-200 p-4 rounded-[8px] hover:border-slate-300 transition-colors cursor-pointer group"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-[6px] border border-slate-200 bg-[#F8F9FA] text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                    {result.type === 'articolo' ? (
                      <BookOpen size={16} strokeWidth={1.75} />
                    ) : result.type === 'aran' ? (
                      <MessageSquare size={16} strokeWidth={1.75} />
                    ) : (
                      <FileText size={16} strokeWidth={1.75} />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C8102E]">
                        {result.type === 'articolo'
                          ? 'CCNL'
                          : result.type === 'aran'
                          ? 'Parere ARAN'
                          : 'Guida'}
                      </span>
                    </div>
                    <h3 className="text-[15px] font-semibold text-slate-900 group-hover:text-[#C8102E] transition-colors">
                      {result.title}
                    </h3>
                    {result.subtitle && (
                      <p className="text-xs text-slate-500 mt-0.5">{result.subtitle}</p>
                    )}
                    <p className="text-[13px] text-slate-600 leading-relaxed mt-2 line-clamp-3">
                      {highlightSnippet(result.content, query)}
                    </p>
                  </div>
                  <div className="shrink-0 pt-2 text-[#C8102E] opacity-70 group-hover:opacity-100 transition-opacity">
                    <ChevronRight size={16} />
                  </div>
                </div>
              </div>
            ))}

            {results.length === 0 && (
              <div className="text-center py-14 bg-white rounded-[8px] border border-dashed border-slate-300">
                <Search size={32} className="mx-auto text-slate-300 mb-3" />
                <h3 className="text-base font-semibold text-slate-800 mb-1">Nessun risultato</h3>
                <p className="text-[13px] text-slate-500">
                  Non abbiamo trovato documenti corrispondenti ai criteri di ricerca.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
