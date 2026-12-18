import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ArticoloViewer from '../../components/normativa/ArticoloViewer';
import {
  NormativaArticle,
  NormativaExternalRef,
  NormativaSchedaGuida,
} from '../../types';
import { useAppContext } from '../../contexts/AppContext';
import raccoltaDataRaw from '../../data/normativa/raccolta.articles.json';
import toc from '../../data/normativa/raccolta.toc.json';
import { useOpinions } from './aranArchive';
import extRefsDataRaw from '../../data/normativa/riferimenti.esterni.json';
import guidaSchedeRaw from '../../data/normativa/guida.schede.json';
import {
  AlignLeft,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from 'lucide-react';

const raccoltaData = raccoltaDataRaw as NormativaArticle[];
const extRefsData = extRefsDataRaw as NormativaExternalRef[];
const guidaSchede = guidaSchedeRaw as NormativaSchedaGuida[];

const schedeByArticleId = new Map<
  string,
  Array<{ id: string; titolo: string; sezione?: string }>
>();
for (const scheda of guidaSchede) {
  for (const artId of scheda.articoliCollegati || []) {
    if (!schedeByArticleId.has(artId)) {
      schedeByArticleId.set(artId, []);
    }
    const list = schedeByArticleId.get(artId)!;
    if (!list.some((item) => item.id === scheda.id)) {
      list.push({ id: scheda.id, titolo: scheda.titolo, sezione: scheda.sezione });
    }
  }
}

const fontiDisponibili = (() => {
  const counts = new Map<string, number>();
  for (const art of raccoltaData) {
    const f = art.fonte || 'Altra fonte';
    counts.set(f, (counts.get(f) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'it'))
    .map(([fonte, count]) => ({ fonte, count }));
})();

interface GroupedNodes {
  [titolo: string]: {
    [capo: string]: NormativaArticle[];
  };
}

export const RaccoltaPage: React.FC = () => {
  const pareriData = useOpinions();
  const { state, dispatch } = useAppContext();
  const mainScrollRef = useRef<HTMLDivElement | null>(null);

  const initialArticleId =
    state.selectedArticleId || (raccoltaData.length > 0 ? raccoltaData[0].id : null);

  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(initialArticleId);
  const [sidebarQuery, setSidebarQuery] = useState('');
  const [selectedFonte, setSelectedFonte] = useState<string>('');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [expandedTitles, setExpandedTitles] = useState<Record<string, boolean>>(() => {
    const initialArt = raccoltaData.find((a) => a.id === initialArticleId);
    return initialArt?.titoloSezione ? { [initialArt.titoloSezione]: true } : {};
  });

  const selectArticle = useCallback((artId: string) => {
    setSelectedArticleId(artId);
    const article = raccoltaData.find((a) => a.id === artId);
    if (article?.titoloSezione) {
      setExpandedTitles((prev) => ({ ...prev, [article.titoloSezione]: true }));
    }
    setMobileSidebarOpen(false);
    if (mainScrollRef.current && typeof mainScrollRef.current.scrollTo === 'function') {
      mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  // Listen for external selection (from Indice Analitico, Guida, Ricerca, Pareri)
  useEffect(() => {
    if (state.selectedArticleId) {
      selectArticle(state.selectedArticleId);
      dispatch({ type: 'SET_SELECTED_ARTICLE', payload: undefined });
    }
  }, [state.selectedArticleId, dispatch, selectArticle]);

  const filteredArticles = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    return raccoltaData.filter((art) => {
      if (selectedFonte && art.fonte !== selectedFonte) return false;
      if (!q) return true;
      const haystack = [
        art.label,
        art.titolo,
        art.fonte,
        art.titoloSezione,
        art.capo || '',
        art.testoIntegrale || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [sidebarQuery, selectedFonte]);

  // Grouping the filtered array into a dynamic tree for the sidebar
  const hierarchy = useMemo<GroupedNodes>(() => {
    const tree: GroupedNodes = {};
    filteredArticles.forEach((art) => {
      const titolo = art.titoloSezione || 'Nessun Titolo';
      const capo = art.capo || 'Senza Capo';

      if (!tree[titolo]) tree[titolo] = {};
      if (!tree[titolo][capo]) tree[titolo][capo] = [];

      tree[titolo][capo].push(art);
    });
    return tree;
  }, [filteredArticles]);

  const selectedIndex = useMemo(
    () => raccoltaData.findIndex((a) => a.id === selectedArticleId),
    [selectedArticleId]
  );

  const selectedArticle = selectedIndex >= 0 ? raccoltaData[selectedIndex] : undefined;
  const prevArticle =
    selectedIndex > 0
      ? { id: raccoltaData[selectedIndex - 1].id, label: raccoltaData[selectedIndex - 1].label }
      : null;
  const nextArticle =
    selectedIndex >= 0 && selectedIndex < raccoltaData.length - 1
      ? { id: raccoltaData[selectedIndex + 1].id, label: raccoltaData[selectedIndex + 1].label }
      : null;

  const isFilteringSidebar = Boolean(sidebarQuery.trim() || selectedFonte);

  const toggleTitolo = (titolo: string) => {
    setExpandedTitles((prev) => ({ ...prev, [titolo]: !prev[titolo] }));
  };

  return (
    <div className="flex flex-col md:flex-row md:h-[calc(100vh-8rem)] gap-4 md:gap-5 text-slate-900">
      {/* Mobile toggle */}
      <div className="md:hidden flex items-center justify-between gap-2 print:hidden">
        <button
          type="button"
          onClick={() => setMobileSidebarOpen((v) => !v)}
          className="flex items-center gap-2 px-3 py-2 rounded-[6px] bg-white border border-slate-200 text-sm font-semibold text-slate-700 fp-tabular"
        >
          {mobileSidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
          {mobileSidebarOpen ? 'Nascondi indice articoli' : 'Mostra indice articoli'} (
          {filteredArticles.length})
        </button>
      </div>

      {/* Sidebar Navigation */}
      <div
        className={`${
          mobileSidebarOpen ? 'flex max-h-[60vh]' : 'hidden md:flex'
        } w-full md:w-80 lg:w-96 bg-white border border-slate-200 rounded-[8px] overflow-hidden flex-col shrink-0 print:hidden`}
      >
        <div className="p-3.5 bg-[#F8F9FA] border-b border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2 font-semibold text-slate-800 uppercase tracking-wider text-[11px]">
            <span className="flex items-center gap-2">
              <AlignLeft size={15} className="text-[#C8102E]" /> Indice · CCNL 28.10.2026
            </span>
            <span className="text-[11px] font-semibold text-slate-500 fp-tabular">
              {filteredArticles.length}/{raccoltaData.length} art.
            </span>
          </div>

          <div className="relative">
            <Search
              size={14}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="search"
              aria-label="Filtra articoli nella raccolta"
              value={sidebarQuery}
              onChange={(e) => setSidebarQuery(e.target.value)}
              placeholder="Cerca articolo o parole nel testo..."
              className="w-full h-8 pl-8 pr-7 text-xs bg-white border border-slate-300 rounded-[6px] text-slate-900 focus:outline-none focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15"
            />
            {sidebarQuery && (
              <button
                type="button"
                aria-label="Pulisci filtro articoli"
                onClick={() => setSidebarQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <select
            aria-label="Filtra per fonte CCNL"
            value={selectedFonte}
            onChange={(e) => setSelectedFonte(e.target.value)}
            className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-[6px] text-slate-700 focus:outline-none focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 fp-tabular"
          >
            <option value="">Tutte le fonti CCNL ({raccoltaData.length})</option>
            {fontiDisponibili.map((item) => (
              <option key={item.fonte} value={item.fonte}>
                {item.fonte} ({item.count})
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-y-auto flex-1 p-3 space-y-1 custom-scrollbar">
          {Object.entries(hierarchy).length === 0 ? (
            <div className="text-center py-8 px-3 text-xs text-slate-500">
              Nessun articolo trovato con i filtri correnti.
              <button
                type="button"
                onClick={() => {
                  setSidebarQuery('');
                  setSelectedFonte('');
                }}
                className="block mx-auto mt-2 text-[#C8102E] font-semibold hover:underline"
              >
                Ripristina filtri
              </button>
            </div>
          ) : (
            Object.entries(hierarchy).map(([titolo, capi]) => {
              const isExpanded = isFilteringSidebar || !!expandedTitles[titolo];
              return (
                <div key={titolo} className="select-none">
                  <div
                    className="flex items-center gap-1.5 p-2 bg-[#F8F9FA] hover:bg-slate-100 rounded-[6px] cursor-pointer font-semibold text-[13px] transition-colors text-slate-800"
                    onClick={() => toggleTitolo(titolo)}
                  >
                    {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    <span className="truncate" title={titolo}>
                      {titolo}
                    </span>
                  </div>

                  {isExpanded && (
                    <div className="ml-3.5 mt-1 border-l border-slate-200 space-y-1">
                      {Object.entries(capi).map(([capo, articoli]) => (
                        <div key={capo} className="pl-3 py-1">
                          {capo !== 'Senza Capo' && (
                            <div
                              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5 truncate"
                              title={capo}
                            >
                              {capo}
                            </div>
                          )}
                          <div className="space-y-0.5">
                            {articoli.map((art) => {
                              const hasTitle = Boolean(art.titolo && art.titolo.trim());
                              const tooltip = hasTitle
                                ? `${art.label} — ${art.titolo}`
                                : art.label;

                                return (
                                  <button
                                    type="button"
                                    key={art.id}
                                    onClick={() => selectArticle(art.id)}
                                    aria-label={[art.label, art.fonte, art.titolo].filter(Boolean).join(' ')}
                                    className={`w-full text-left text-[13px] px-2.5 py-1.5 rounded-[6px] cursor-pointer transition-colors truncate block ${
                                      selectedArticleId === art.id
                                        ? 'bg-[#FDF2F4] text-[#C8102E] font-semibold border-l-2 border-[#C8102E]'
                                        : 'text-slate-600 hover:bg-[#F8F9FA] hover:text-slate-900 border-l-2 border-transparent'
                                    }`}
                                    title={tooltip}
                                  >
                                    <span className="font-medium">{art.label}</span>
                                    {hasTitle && (
                                      <span className="opacity-80"> — {art.titolo}</span>
                                    )}
                                  </button>
                                );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
        <div className="px-3 py-2 border-t border-slate-200 bg-[#F8F9FA] text-[11px] text-slate-500">
          {toc.autore}
        </div>
      </div>

      {/* Main Content Area */}
      <div
        ref={mainScrollRef}
        className="flex-1 min-w-0 overflow-y-auto custom-scrollbar"
      >
        {selectedArticle ? (
          <ArticoloViewer
            article={selectedArticle}
            pareriCollegati={pareriData.filter((p) =>
              selectedArticle.pareriCollegati?.includes(p.id)
            )}
            riferimentiEsterni={extRefsData}
            schedeCollegate={schedeByArticleId.get(selectedArticle.id) || []}
            onNavigateToArticle={selectArticle}
            onNavigateToScheda={(schedaId) => {
              dispatch({ type: 'SET_SELECTED_SCHEDA', payload: schedaId });
              dispatch({ type: 'SET_ACTIVE_TAB', payload: 'guidaContratto' });
            }}
            prevArticle={prevArticle}
            nextArticle={nextArticle}
          />
        ) : (
          <div className="h-full flex items-center justify-center text-slate-500 bg-white rounded-[8px] border border-dashed border-slate-300 p-8 text-[13.5px]">
            Seleziona un articolo dall'indice per leggerne il testo.
          </div>
        )}
      </div>
    </div>
  );
};
