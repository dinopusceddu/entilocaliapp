import React, { useMemo } from 'react';
import { BookOpen, FileText, ArrowRight, ExternalLink } from 'lucide-react';
import { useAppContext } from '../../contexts/AppContext';
import { NavigationScope } from '../../types';
import raccoltaDataRaw from '../../data/normativa/raccolta.articles.json';
import guidaDataRaw from '../../data/normativa/guida.schede.json';
import { NormativaArticle, NormativaSchedaGuida } from '../../types';

const raccoltaData = raccoltaDataRaw as NormativaArticle[];
const guidaData = guidaDataRaw as NormativaSchedaGuida[];

interface NormeCollegatePanelProps {
  contextId: string;
  className?: string;
}

export const NormeCollegatePanel: React.FC<NormeCollegatePanelProps> = ({ contextId, className = '' }) => {
  const { dispatch } = useAppContext();

  // Find relevant articles
  const collegate = useMemo(() => {
    // Determine target based on contextId
    let keywords: string[] = [];
    if (contextId === 'fondoDipendenti') {
      keywords = ['Fondo risorse decentrate', 'Costituzione', 'Art. 37', 'Art. 38', 'Art. 79', 'Indennità di comparto'];
    } else if (contextId === 'distribuzioneRisorse') {
      keywords = ['Indennità durante le ferie', 'Art. 38', 'Art. 80', 'Indennità', 'Differenziali', 'Lavoro straordinario'];
    } else if (contextId === 'fondoEQ') {
      keywords = ['Elevate Qualificazioni', 'Retribuzione di posizione', 'Retribuzione di risultato', 'Incarichi di EQ'];
    } else if (contextId === 'fondoDirigenza') {
      keywords = ['Dirigenza', 'Retribuzione di risultato'];
    } else {
      keywords = []; // fallback
    }

    // Filtra gli articoli principali per costituzione / utilizzo
    const matchingArts = raccoltaData.filter(a => {
      if (contextId === 'fondoDipendenti') return /fondo risorse decentrate: costituzione/i.test(a.titolo);
      if (contextId === 'distribuzioneRisorse') return /fondo risorse decentrate: utilizzo/i.test(a.titolo);
      return false;
    }).slice(0, 3);

    const matchingSchede = guidaData.filter(s => {
      return keywords.some(k => 
        s.titolo.toLowerCase().includes(k.toLowerCase()) ||
        (s.testoCompleto || s.testoIntegrale || '').toLowerCase().includes(k.toLowerCase())
      );
    }).slice(0, 2);

    return { arts: matchingArts, schede: matchingSchede };
  }, [contextId]);

  if (collegate.arts.length === 0 && collegate.schede.length === 0) {
    return null;
  }

  const navigateToNormativa = (pageId: string) => {
    dispatch({ type: 'SET_NAVIGATION_SCOPE', payload: NavigationScope.NORMATIVA });
    dispatch({ type: 'SET_ACTIVE_TAB', payload: pageId });
  };

  const navigateToArticle = (articleId: string) => {
    dispatch({ type: 'SET_SELECTED_ARTICLE', payload: articleId });
    navigateToNormativa('raccoltaSistematica');
  };

  const navigateToScheda = (schedaId: string) => {
    dispatch({ type: 'SET_SELECTED_SCHEDA', payload: schedaId });
    navigateToNormativa('guidaContratto');
  };

  return (
    <div className={`bg-[#F8F9FA] border border-slate-200 rounded-[8px] p-5 ${className}`}>
      <div className="flex items-center gap-2 mb-3">
        <LibraryIcon />
        <h3 className="font-semibold text-slate-900">Bussola Normativa</h3>
      </div>
      
      <p className="text-sm text-slate-600 mb-4 leading-relaxed">
        Riferimenti contrattuali consigliati per questa sezione.
      </p>

      <div className="space-y-2.5">
        {collegate.arts.map(a => (
          <div key={a.id} className="group relative bg-white border border-slate-200 p-3 rounded-[6px] hover:border-[#C8102E]/40 transition-colors cursor-pointer overflow-hidden">
            <div className="flex items-start gap-3 relative z-10" onClick={() => navigateToArticle(a.id)}>
              <div className="mt-0.5 text-[#C8102E]">
                <BookOpen size={16} />
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold text-slate-900 group-hover:text-[#C8102E] transition-colors">
                  {a.label}
                </div>
                <div className="text-xs text-slate-500 mt-1 line-clamp-1">
                  {a.titolo}
                </div>
              </div>
              <ExternalLink size={14} className="text-slate-300 group-hover:text-[#C8102E] transition-colors" />
            </div>
          </div>
        ))}

        {collegate.schede.map(s => (
          <div key={s.id} className="group relative bg-white border border-slate-200 p-3 rounded-[6px] hover:border-[#C8102E]/40 transition-colors cursor-pointer overflow-hidden">
            <div className="flex items-start gap-3 relative z-10" onClick={() => navigateToScheda(s.id)}>
              <div className="mt-0.5 text-slate-600">
                <FileText size={16} />
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold text-slate-900 group-hover:text-[#C8102E] transition-colors line-clamp-1">
                  Guida: {s.titolo}
                </div>
                {s.sezione && (
                  <div className="text-xs text-slate-500 mt-1">
                    {s.sezione}
                  </div>
                )}
              </div>
              <ExternalLink size={14} className="text-slate-300 group-hover:text-[#C8102E] transition-colors" />
            </div>
          </div>
        ))}
      </div>
      
      <button 
        onClick={() => navigateToNormativa('normativaHome')}
        className="mt-4 flex items-center justify-center gap-2 w-full text-sm font-medium text-[#C8102E] hover:text-[#9E0B22] transition-colors pt-2.5 border-t border-slate-200"
      >
        Vai alla Normativa Completa
        <ArrowRight size={14} />
      </button>
    </div>
  );
};

const LibraryIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[#C8102E]">
    <path d="M4 19.5v-15A2.5 2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>
  </svg>
);
