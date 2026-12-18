import React from 'react';
import { FileSpreadsheet, Layers, Search, X } from 'lucide-react';

export type Fondo2027Phase = 'inquadramento' | 'stabili' | 'variabili' | 'decurtazioni' | 'verifica';

export interface PhaseDefinition {
  id: Fondo2027Phase;
  stepNumber: number;
  label: string;
  status?: 'ok' | 'pending' | 'error';
  badge?: string;
}

interface Fondo2027PhaseNavProps {
  phases: PhaseDefinition[];
  activePhase: Fondo2027Phase;
  showAll: boolean;
  searchQuery: string;
  onSelectPhase: (phase: Fondo2027Phase) => void;
  onToggleShowAll: (next: boolean) => void;
  onSearchChange: (q: string) => void;
  onOpenWorkbookDrawer: () => void;
}

export const Fondo2027PhaseNav: React.FC<Fondo2027PhaseNavProps> = ({
  phases,
  activePhase,
  showAll,
  searchQuery,
  onSelectPhase,
  onToggleShowAll,
  onSearchChange,
  onOpenWorkbookDrawer,
}) => {
  return (
    <div
      data-testid="fondo-2027-phase-nav"
      className="rounded-[8px] border border-slate-200 bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
    >
      {/* Fasi lineari a pillole */}
      <nav aria-label="Fasi di costituzione del Fondo 2027" className="flex flex-wrap items-center gap-1.5">
        {phases.map((phase) => {
          const isActive = !showAll && activePhase === phase.id;
          const statusDot =
            phase.status === 'error'
              ? 'bg-[#991B1B]'
              : phase.status === 'ok'
                ? 'bg-emerald-600'
                : 'bg-amber-500';

          return (
            <button
              key={phase.id}
              type="button"
              data-testid={`phase-tab-${phase.id}`}
              aria-current={isActive ? 'step' : undefined}
              onClick={() => {
                if (showAll) onToggleShowAll(false);
                onSelectPhase(phase.id);
              }}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] text-[13px] transition-colors border ${
                isActive
                  ? 'bg-[#FDF2F4] text-[#C8102E] border-[#C8102E]/40 font-semibold'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 font-medium'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot}`} aria-hidden="true" />
              <span className="fp-tabular">{phase.stepNumber}.</span>
              <span>{phase.label}</span>
              {phase.badge && (
                <span className="text-[11px] font-semibold text-slate-500 fp-tabular">
                  ({phase.badge})
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Strumenti compatti: ricerca voci, toggle Mostra tutto, Importa/AI/Excel */}
      <div className="flex flex-wrap items-center gap-2 ml-auto">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
          <input
            type="search"
            aria-label="Cerca voce o articolo CCNL"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filtra voci o articoli..."
            className="w-44 sm:w-52 rounded-[6px] border border-slate-300 bg-[#F8F9FA] pl-8 pr-7 py-1.5 text-[12.5px] text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#C8102E] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Pulisci filtro"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-2 text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          data-testid="toggle-show-all-phases"
          aria-pressed={showAll}
          onClick={() => onToggleShowAll(!showAll)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-[12.5px] font-medium border transition-colors ${
            showAll
              ? 'bg-[#FDF2F4] text-[#C8102E] border-[#C8102E]/40 font-semibold'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
          }`}
        >
          <Layers className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>{showAll ? 'Vista a fasi' : 'Mostra tutto'}</span>
        </button>

        <button
          type="button"
          data-testid="open-workbook-drawer-btn"
          onClick={onOpenWorkbookDrawer}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[12.5px] font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-slate-600" strokeWidth={1.75} />
          <span>Importa / AI / Excel</span>
        </button>
      </div>
    </div>
  );
};
