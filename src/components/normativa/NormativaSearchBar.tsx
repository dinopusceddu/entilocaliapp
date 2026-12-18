import React, { useEffect, useState } from 'react';
import { Search, Filter, X } from 'lucide-react';

export type NormativaSearchType = 'all' | 'articolo' | 'guida' | 'aran';

interface NormativaSearchBarProps {
  onSearch: (query: string, type: NormativaSearchType) => void;
  initialQuery?: string;
  initialType?: NormativaSearchType;
}

export const NormativaSearchBar: React.FC<NormativaSearchBarProps> = ({ 
  onSearch, 
  initialQuery = '', 
  initialType = 'all' 
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [type, setType] = useState<NormativaSearchType>(initialType);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setType(initialType);
  }, [initialType]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(query.trim(), type);
  };

  return (
    <form onSubmit={handleSubmit} className="w-full flex flex-col sm:flex-row gap-2.5">
      <div className="relative flex-1 group">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400 group-focus-within:text-[#C8102E] transition-colors">
          <Search size={16} />
        </div>
        <input
          type="search"
          aria-label="Cerca in tutta la normativa"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="block w-full h-10 pl-9 pr-9 bg-white border border-slate-300 rounded-[6px] text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 transition-colors text-[14px]"
          placeholder="Cerca articoli, commi, schede, pareri ARAN..."
        />
        {query && (
          <button
            type="button"
            aria-label="Pulisci ricerca"
            onClick={() => { setQuery(''); onSearch('', type); }}
            className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X size={16} />
          </button>
        )}
      </div>
      
      <div className="flex gap-2.5">
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Filter size={15} />
          </div>
          <select
            aria-label="Tipo di documento"
            value={type}
            onChange={(e) => {
              const newType = e.target.value as NormativaSearchType;
              setType(newType);
              onSearch(query.trim(), newType);
            }}
            className="block w-full h-10 pl-9 pr-8 bg-white border border-slate-300 rounded-[6px] text-[13.5px] text-slate-800 focus:outline-none focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 appearance-none"
          >
            <option value="all">Tutti i documenti</option>
            <option value="articolo">Solo Raccolta Sistematica</option>
            <option value="aran">Solo Pareri ARAN</option>
            <option value="guida">Solo Guida al Contratto</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={!query.trim()}
          className="h-10 px-5 bg-[#C8102E] hover:bg-[#9E0B22] text-white font-semibold text-sm rounded-[6px] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center min-w-[100px]"
        >
          Cerca
        </button>
      </div>
    </form>
  );
};
