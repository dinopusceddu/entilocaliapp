import React, { useState, useMemo, useEffect, useRef } from 'react';
import SchedaGuidaViewer from '../../components/normativa/SchedaGuidaViewer';
import {
  NormativaSchedaGuida,
  NormativaGuidaMeta,
  NavigationScope,
} from '../../types';
import { useAppContext } from '../../contexts/AppContext';
import guidaDataRaw from '../../data/normativa/guida.schede.json';
import guidaMetaRaw from '../../data/normativa/guida.meta.json';
import { useOpinions } from './aranArchive';
import { Modal } from '../../components/shared/Modal';
import { Button } from '../../components/shared/Button';
import {
  AlignLeft,
  Search,
  X,
  ChevronDown,
  ChevronRight,
  Info,
  BookOpen,
} from 'lucide-react';

const guidaData = guidaDataRaw as NormativaSchedaGuida[];
const guidaMeta = guidaMetaRaw as NormativaGuidaMeta;

interface GroupedSchede {
  [sezione: string]: NormativaSchedaGuida[];
}

const FILTER_CHIPS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'Tutti' },
  { id: 'novita-2026-2027', label: 'Novità 2026/27' },
  { id: 'tempo-determinato', label: 'Tempo det.' },
  { id: 'part-time', label: 'Part-time' },
  { id: 'eq', label: 'EQ' },
  { id: 'polizia-locale', label: 'Polizia Locale' },
];

export const GuidaPage: React.FC = () => {
  const pareriData = useOpinions();
  const { state, dispatch } = useAppContext();
  const [selectedSchedaId, setSelectedSchedaId] = useState<string | null>(
    state.selectedSchedaId || (guidaData.length > 0 ? guidaData[0].id : null)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    const initialId = state.selectedSchedaId || guidaData[0]?.id;
    const initialScheda = guidaData.find(s => s.id === initialId);
    const initial: Record<string, boolean> = { Introduzione: true };
    if (initialScheda?.sezione) initial[initialScheda.sezione] = true;
    return initial;
  });

  const mainScrollRef = useRef<HTMLDivElement>(null);

  const selectScheda = (id: string) => {
    setSelectedSchedaId(id);
    setMobileMenuOpen(false);
    const target = guidaData.find(s => s.id === id);
    if (target?.sezione) {
      setOpenSections(prev => ({ ...prev, [target.sezione]: true }));
    }
    if (mainScrollRef.current && typeof mainScrollRef.current.scrollTo === 'function') {
      mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Listen for external selection (from Indice Analitico, Ricerca, or Bussola Normativa)
  useEffect(() => {
    if (state.selectedSchedaId) {
      const targetId = state.selectedSchedaId;
      setSelectedSchedaId(targetId);
      const target = guidaData.find(s => s.id === targetId);
      if (target?.sezione) {
        setOpenSections(prev => ({ ...prev, [target.sezione]: true }));
      }
      dispatch({ type: 'SET_SELECTED_SCHEDA', payload: undefined });
    }
  }, [state.selectedSchedaId, dispatch]);

  const filteredSchede = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return guidaData.filter(scheda => {
      if (activeTag !== 'all' && !(scheda.tags || []).includes(activeTag)) {
        return false;
      }
      if (!q) return true;
      return (
        scheda.titolo.toLowerCase().includes(q) ||
        scheda.sezione.toLowerCase().includes(q) ||
        scheda.riferimentiNormativi.some(r => r.toLowerCase().includes(q)) ||
        (scheda.testoCompleto || '').toLowerCase().includes(q)
      );
    });
  }, [searchQuery, activeTag]);

  const hierarchy = useMemo<GroupedSchede>(() => {
    const tree: GroupedSchede = {};
    filteredSchede.forEach(scheda => {
      const sez = scheda.sezione || 'Senza Sezione';
      if (!tree[sez]) tree[sez] = [];
      tree[sez].push(scheda);
    });
    return tree;
  }, [filteredSchede]);

  const isFiltering = searchQuery.trim().length > 0 || activeTag !== 'all';

  const selectedScheda = useMemo(
    () => guidaData.find(s => s.id === selectedSchedaId),
    [selectedSchedaId]
  );

  const connectedPareri = useMemo(() => {
    if (!selectedScheda) return [];
    const relatedIds = selectedScheda.pareriCorrelati || [];
    return pareriData.filter(
      p => p.schedeCollegate.includes(selectedScheda.id) || relatedIds.includes(p.id)
    );
  }, [selectedScheda, pareriData]);

  const allSchedeRef = useMemo(
    () => guidaData.map(s => ({ id: s.id, titolo: s.titolo })),
    []
  );

  const handleArticoloClick = (articleId: string) => {
    dispatch({ type: 'SET_SELECTED_ARTICLE', payload: articleId });
    dispatch({ type: 'SET_NAVIGATION_SCOPE', payload: NavigationScope.NORMATIVA });
    dispatch({ type: 'SET_ACTIVE_TAB', payload: 'raccoltaSistematica' });
  };

  const toggleSection = (sezione: string) => {
    setOpenSections(prev => ({ ...prev, [sezione]: !prev[sezione] }));
  };

  return (
    <div className="flex flex-col md:flex-row h-[calc(100vh-8rem)] gap-5 text-slate-900">
      {/* Mobile index toggle */}
      <div className="md:hidden print:hidden flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-[8px] px-4 py-3">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(v => !v)}
          className="flex items-center gap-2 text-sm font-semibold text-[#C8102E] fp-tabular"
        >
          <AlignLeft size={16} aria-hidden="true" />
          Indice schede ({filteredSchede.length})
          {mobileMenuOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>
        <button
          type="button"
          onClick={() => setShowInfoModal(true)}
          className="text-xs font-semibold text-slate-600 inline-flex items-center gap-1"
        >
          <Info size={14} aria-hidden="true" /> Info edizione
        </button>
      </div>

      {/* Sidebar Navigation */}
      <aside
        aria-label="Indice delle schede della Guida"
        className={`print:hidden w-full md:w-80 lg:w-96 bg-white border border-slate-200 rounded-[8px] overflow-hidden flex-col shrink-0 ${
          mobileMenuOpen ? 'flex max-h-[60vh] md:max-h-none' : 'hidden md:flex'
        }`}
      >
        <div className="p-3.5 bg-[#F8F9FA] border-b border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-slate-800 uppercase tracking-wider text-[11px]">
              <AlignLeft size={15} className="text-[#C8102E]" aria-hidden="true" />
              Guida · Ed. Nov 2026
            </div>
            <button
              type="button"
              onClick={() => setShowInfoModal(true)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-[6px] bg-white text-slate-700 border border-slate-200 hover:border-[#C8102E]/40 hover:text-[#C8102E] transition-colors"
              title="Crediti editoriali e avvertenza per i pareri ARAN"
            >
              <Info size={12} aria-hidden="true" />
              Crediti e ARAN
            </button>
          </div>

          {/* Search box */}
          <div className="relative">
            <Search
              size={14}
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="search"
              aria-label="Cerca nella guida"
              placeholder="Cerca istituto, norma o parola..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full h-8 pl-8 pr-8 text-[13px] rounded-[6px] border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Pulisci ricerca"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Filter chips */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtri rapidi">
            {FILTER_CHIPS.map(chip => {
              const active = activeTag === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveTag(chip.id)}
                  className={`text-[11px] px-2.5 py-0.5 rounded-[6px] border font-semibold transition-colors ${
                    active
                      ? 'bg-[#C8102E] border-[#C8102E] text-white'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-[#C8102E]/40 hover:text-[#C8102E]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div className="text-[11px] font-medium text-slate-500 fp-tabular">
            {filteredSchede.length} di {guidaData.length} schede · CCNL 28.10.2026
          </div>
        </div>

        <div className="overflow-y-auto flex-1 p-3 space-y-2 custom-scrollbar">
          {Object.keys(hierarchy).length === 0 ? (
            <div className="text-center py-8 px-3 text-[13px] text-slate-500">
              Nessuna scheda corrisponde ai filtri selezionati.
            </div>
          ) : (
            Object.entries(hierarchy).map(([sezione, schede]) => {
              const isOpen = isFiltering || !!openSections[sezione];
              return (
                <div key={sezione} className="select-none border-b border-slate-100 pb-2 last:border-0">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleSection(sezione)}
                    className="w-full flex items-center justify-between gap-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-600 hover:text-[#C8102E] py-1.5 px-2 rounded-[6px] hover:bg-[#F8F9FA] transition-colors"
                  >
                    <span className="truncate">{sezione}</span>
                    <span className="inline-flex items-center gap-1 shrink-0 text-[11px] font-semibold text-slate-400 fp-tabular">
                      {schede.length}
                      {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="space-y-1 mt-1">
                      {schede.map(scheda => (
                        <button
                          key={scheda.id}
                          type="button"
                          onClick={() => selectScheda(scheda.id)}
                          className={`w-full text-left text-[13.5px] px-3 py-1.5 rounded-[6px] transition-colors border-l-2 ${
                            selectedSchedaId === scheda.id
                              ? 'bg-[#FDF2F4] text-[#C8102E] font-semibold border-[#C8102E]'
                              : 'text-slate-700 border-transparent hover:bg-[#F8F9FA]'
                          }`}
                        >
                          {scheda.titolo}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div ref={mainScrollRef} className="flex-1 min-w-0 overflow-y-auto custom-scrollbar">
        {selectedScheda ? (
          <SchedaGuidaViewer
            scheda={selectedScheda}
            pareriCollegati={connectedPareri}
            onArticoloClick={handleArticoloClick}
            onSchedaClick={selectScheda}
            allSchede={allSchedeRef}
            avvertenzaAran={guidaMeta}
          />
        ) : (
          <div className="h-full flex items-center justify-center text-slate-500 bg-white rounded-[8px] border border-dashed border-slate-300 text-[13.5px]">
            Seleziona una scheda dalla guida per visualizzarne i dettagli.
          </div>
        )}
      </div>

      {/* Modal Crediti ed Avvertenza ARAN */}
      <Modal
        isOpen={showInfoModal}
        onClose={() => setShowInfoModal(false)}
        title={guidaMeta.titolo}
        size="lg"
        footer={
          <div className="flex justify-end">
            <Button onClick={() => setShowInfoModal(false)}>Chiudi</Button>
          </div>
        }
      >
        <div className="space-y-4 text-[13.5px] text-slate-700">
          <div className="rounded-[8px] bg-[#F8F9FA] border border-slate-200 p-4 space-y-1">
            <p className="font-semibold text-slate-900 flex items-center gap-2">
              <BookOpen size={16} className="text-[#C8102E]" aria-hidden="true" />
              {guidaMeta.edizione}
            </p>
            <p>{guidaMeta.aggiornamentoCcnl}</p>
            <p className="text-xs text-slate-600 fp-tabular">
              Chiusa in redazione il {guidaMeta.dataChiusuraRedazione} · {guidaMeta.progettoEditoriale}
            </p>
            <p className="text-xs pt-1">
              <strong>Autore, revisione e aggiornamento:</strong> {guidaMeta.autore} ({guidaMeta.ruoloAutore})
            </p>
          </div>

          <div className="space-y-1.5">
            <h4 className="font-semibold text-slate-900">Fonti documentali e finalità</h4>
            <p className="leading-relaxed">{guidaMeta.fontiDocumentali}</p>
            <p className="leading-relaxed text-slate-600">{guidaMeta.notaFinalita}</p>
          </div>

          <div className="rounded-[8px] bg-amber-50 border border-amber-200 p-4 space-y-2">
            <h4 className="font-semibold text-amber-900">{guidaMeta.avvertenzaAranTitolo}</h4>
            {guidaMeta.avvertenzaAranParagrafi.map((p, idx) => (
              <p key={idx} className="leading-relaxed text-amber-900">
                {p}
              </p>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
};
