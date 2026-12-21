import { LibraryLinks } from '../../library/LibraryPage';
import React, { useState } from 'react';
import {
  BookOpen,
  FileText,
  Search,
  List as ListIcon,
  MessageSquare,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { useAppContext } from '../../contexts/AppContext';
import raccoltaDataRaw from '../../data/normativa/raccolta.articles.json';
import guidaSchedeRaw from '../../data/normativa/guida.schede.json';
import indiceAnaliticoRaw from '../../data/normativa/normativa.indiceAnalitico.json';
import { useOpinions } from './aranArchive';
import { NORMATIVA_PENDING_SEARCH_KEY } from './RicercaNormativaPage';

const NOVITA_CCNL_2026_SCHEDE: Array<{
  id: string;
  titolo: string;
  nota: string;
}> = [
  {
    id: 'scheda-indennita-durante-le-ferie',
    titolo: 'Indennità durante le ferie',
    nota: 'Nuova disciplina e calcolo retribuzione feriale',
  },
  {
    id: 'scheda-ferie-12',
    titolo: 'Ferie',
    nota: 'Aggiornamenti CCNL 28.10.2026',
  },
  {
    id: 'scheda-tabellari-nuove-aree-41',
    titolo: 'Tabellari nuove aree',
    nota: 'Decorrenze 2025–2027 e nuovi valori',
  },
  {
    id: 'scheda-incarichi-di-elevata-qualificazione',
    titolo: 'Incarichi di Elevata Qualificazione',
    nota: 'Fasce e criteri EQ aggiornati',
  },
  {
    id: 'scheda-congedo-non-retribuito-per-gravi-patologie',
    titolo: 'Congedo gravi patologie',
    nota: 'Nuove tutele contrattuali',
  },
  {
    id: 'scheda-diritto-di-assemblea-sindacale',
    titolo: 'Assemblea sindacale',
    nota: 'Regime orario e modalità di fruizione',
  },
];

export const NormativaHomePage: React.FC = () => {
  const { dispatch } = useAppContext();
  const [heroQuery, setHeroQuery] = useState('');

  const navigateTo = (tabId: string) => {
    dispatch({ type: 'SET_ACTIVE_TAB', payload: tabId });
  };

  const navigateToScheda = (schedaId: string) => {
    dispatch({ type: 'SET_SELECTED_SCHEDA', payload: schedaId });
    dispatch({ type: 'SET_ACTIVE_TAB', payload: 'guidaContratto' });
  };

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = heroQuery.trim();
    if (!trimmed) return;
    try {
      sessionStorage.setItem(NORMATIVA_PENDING_SEARCH_KEY, trimmed);
    } catch {
      // sessionStorage non disponibile
    }
    dispatch({ type: 'SET_ACTIVE_TAB', payload: 'ricercaNormativa' });
  };

  const opinions = useOpinions();
  const articoliCount = (raccoltaDataRaw as unknown[]).length;
  const schedeCount = (guidaSchedeRaw as unknown[]).length;
  const pareriCount = opinions.length;
  const indiceCount = (indiceAnaliticoRaw as unknown[]).length;

  return (
    <div className="max-w-[1200px] mx-auto py-6 px-4 sm:px-6 space-y-8 text-slate-900">
      {/* Header operativo sobrio con ricerca rapida */}
      <div className="rounded-[8px] bg-white border border-slate-200 border-l-[3px] border-l-[#C8102E] p-5 space-y-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#C8102E]">
            <span>FP CGIL</span>
            <span>·</span>
            <span>Normativa e Contratti</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Esplora la Normativa
          </h1>
          <p className="text-[13.5px] text-slate-600 leading-relaxed">
            L&apos;hub unificato per consultare la Raccolta Sistematica del CCNL Funzioni Locali, la Guida al Contratto e l&apos;archivio dei pareri ARAN associati.
          </p>
        </div>

        <form onSubmit={handleHeroSearch} className="flex flex-col sm:flex-row gap-2.5 max-w-xl">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="search"
              aria-label="Cerca in tutta la normativa dalla home"
              value={heroQuery}
              onChange={(e) => setHeroQuery(e.target.value)}
              placeholder="Cerca in tutta la normativa (es. indennità ferie, EQ, 39101)..."
              className="w-full h-10 pl-9 pr-3.5 rounded-[6px] bg-white border border-slate-300 text-slate-900 placeholder-slate-400 text-[13.5px] focus:outline-none focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15"
            />
          </div>
          <button
            type="submit"
            disabled={!heroQuery.trim()}
            className="h-10 px-4 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] text-white font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
          >
            Cerca ora
          </button>
        </form>
      </div>

      {/* Fascia Novità CCNL 28.10.2026 */}
      <section aria-labelledby="novita-ccnl-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h2
            id="novita-ccnl-heading"
            className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5"
          >
            <Sparkles size={14} className="text-[#C8102E]" strokeWidth={1.75} />
            Novità CCNL 28.10.2026 e decorrenze 2027 — Accesso rapido Guida
          </h2>
          <button
            type="button"
            onClick={() => navigateTo('guidaContratto')}
            className="text-xs font-semibold text-[#C8102E] hover:text-[#9E0B22] hover:underline inline-flex items-center gap-1 fp-tabular"
          >
            Tutte le {schedeCount} schede <ArrowRight size={13} strokeWidth={1.75} />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {NOVITA_CCNL_2026_SCHEDE.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateToScheda(item.id)}
              className="text-left p-3.5 rounded-[8px] bg-white border border-slate-200 hover:border-slate-300 transition-colors group flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="font-semibold text-[13.5px] text-slate-900 group-hover:text-[#C8102E] truncate transition-colors">
                  {item.titolo}
                </div>
                <div className="text-xs text-slate-600 truncate mt-0.5">
                  {item.nota}
                </div>
              </div>
              <ArrowRight
                size={15}
                strokeWidth={1.75}
                className="text-[#C8102E] shrink-0 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all"
              />
            </button>
          ))}
        </div>
      </section>

      <LibraryLinks />
      {/* Grid Menu */}
      <section className="space-y-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Archivi e Consultazione
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <DashboardCard
            title="Raccolta Sistematica"
            badge={`${articoliCount} articoli`}
            description="CCNL Funzioni Locali del 28.10.2026 · Ricerca negli articoli, nelle tabelle, negli allegati e nelle dichiarazioni congiunte."
            icon={<BookOpen size={18} strokeWidth={1.75} />}
            onClick={() => navigateTo('raccoltaSistematica')}
          />

          <DashboardCard
            title="Guida al Contratto"
            badge={`${schedeCount} schede · Ed. Nov 2026`}
            description="Seconda edizione (Novembre 2026) aggiornata al CCNL 28.10.2026: 59 schede tematiche operative con filtri rapidi, tabelle e pareri ARAN."
            icon={<FileText size={18} strokeWidth={1.75} />}
            onClick={() => navigateTo('guidaContratto')}
          />

          <DashboardCard
            title="Ricerca Unificata"
            badge="Multi-parola"
            description="Testo pieno su Raccolta CCNL, Guida al Contratto e Pareri ARAN, con filtri per fonte e snippet evidenziati."
            icon={<Search size={18} strokeWidth={1.75} />}
            onClick={() => navigateTo('ricercaNormativa')}
          />

          <DashboardCard
            title="Indice Analitico"
            badge={`${indiceCount} voci`}
            description="Trova articoli CCNL e schede della Guida partendo dalle parole chiave raggruppate in ordine alfabetico."
            icon={<ListIcon size={18} strokeWidth={1.75} />}
            onClick={() => navigateTo('indiceAnalitico')}
          />

          <DashboardCard
            title="Pareri ARAN"
            badge={`${pareriCount} pareri`}
            description="Archivio strutturato dei quesiti e degli orientamenti applicativi ARAN collegati a schede e articoli CCNL."
            icon={<MessageSquare size={18} strokeWidth={1.75} />}
            onClick={() => navigateTo('pareriAran')}
          />
        </div>
      </section>
    </div>
  );
};

interface DashboardCardProps {
  title: string;
  badge?: string;
  description: string;
  icon: React.ReactNode;
  onClick: () => void;
}

const DashboardCard: React.FC<DashboardCardProps> = ({
  title,
  badge,
  description,
  icon,
  onClick,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="p-4 rounded-[8px] bg-white border border-slate-200 hover:border-slate-300 transition-colors cursor-pointer flex flex-col justify-between text-left group h-full"
    >
      <div>
        <div className="flex items-center justify-between mb-3 gap-2">
          <div className="w-8 h-8 rounded-[6px] border border-slate-200 bg-[#F8F9FA] text-slate-700 flex items-center justify-center shrink-0">
            {icon}
          </div>
          {badge && (
            <span className="px-2 py-0.5 rounded-[6px] border border-slate-200 bg-[#F8F9FA] text-slate-600 text-[11px] font-medium fp-tabular">
              {badge}
            </span>
          )}
        </div>
        <h3 className="text-[15px] font-semibold text-slate-900 mb-1">
          {title}
        </h3>
        <p className="text-slate-600 text-[13px] leading-relaxed mb-4">
          {description}
        </p>
      </div>

      <div className="flex items-center text-xs font-semibold text-[#C8102E] gap-1">
        <span>Consulta</span>
        <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
      </div>
    </button>
  );
};
