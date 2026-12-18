import React, { useState, useRef, useEffect } from 'react';

export interface NormativeInfoProps {
  contextLabelId?: string;
  normativeReferenceShort?: string;
  normativeReferenceFull?: string;
  helpText?: string;
  operationalWarning?: string;
  applicability?: string;
  titoloGuida?: string;
  descrizioneFunzionale?: string;
  quandoSiUsa?: string;
  fonteDato?: string;
  effettoLimiti?: string;
  erroriFrequenti?: string;
  tipoDato?: 'manuale' | 'automatico' | 'suggerito';
  livelloAttenzione?: 'info' | 'warning' | 'critical';
}

export const NormativaPopover: React.FC<NormativeInfoProps> = ({
  contextLabelId,
  normativeReferenceShort,
  normativeReferenceFull,
  helpText,
  operationalWarning,
  applicability,
  titoloGuida,
  descrizioneFunzionale,
  quandoSiUsa,
  fonteDato,
  effettoLimiti,
  erroriFrequenti,
  tipoDato,
  livelloAttenzione,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const contentId = React.useId();
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    } else {
      document.removeEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  if (!normativeReferenceShort && !helpText && !titoloGuida && !descrizioneFunzionale) return null;

  return (
    <div className="relative inline-block ml-2 align-middle" ref={popoverRef} onKeyDown={event => { if (event.key === 'Escape' && isOpen) { event.stopPropagation(); setIsOpen(false); triggerRef.current?.focus(); } }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center justify-center px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[#C8102E] bg-[#FDF2F4] border border-[#C8102E]/25 rounded-[6px] hover:bg-[#C8102E] hover:text-white transition-colors cursor-pointer uppercase select-none"
        aria-label="Dettagli normativi"
        aria-describedby={contextLabelId}
        aria-expanded={isOpen}
        aria-controls={isOpen ? contentId : undefined}
      >
        Rif.
      </button>

      {isOpen && (
        <div id={contentId} className={`absolute z-50 bottom-full left-1/2 transform -translate-x-1/2 mb-2 w-72 sm:w-80 bg-white rounded-[8px] p-4 border text-slate-900 ${
          livelloAttenzione === 'critical' ? 'border-[#FECACA]' : 
          livelloAttenzione === 'warning' ? 'border-amber-300' : 
          'border-slate-200'
        }`}>
          <div className="absolute bottom-[-6px] left-1/2 transform -translate-x-1/2 w-3 h-3 bg-white border-r border-b border-slate-200 rotate-45"></div>
          
          {titoloGuida && (
            <div className="mb-3 border-b border-slate-200 pb-1.5 flex justify-between items-start gap-2">
              <span className="text-sm font-semibold text-[#C8102E] uppercase tracking-wider block">{titoloGuida}</span>
              {tipoDato && (
                <span className={`text-[9px] px-1.5 py-0.5 rounded-[4px] font-semibold uppercase tracking-tight ${
                  tipoDato === 'automatico' ? 'bg-slate-100 text-slate-700 border border-slate-200' : 
                  tipoDato === 'suggerito' ? 'bg-amber-50 text-amber-800 border border-amber-200' : 
                  'bg-slate-100 text-slate-700'
                }`}>
                  {tipoDato}
                </span>
              )}
            </div>
          )}

          {normativeReferenceShort && (
            <div className="mb-2">
              <span className="text-[10px] font-semibold text-[#C8102E] uppercase tracking-wider block">Riferimento Normativo</span>
              <span className="text-sm font-semibold text-slate-900">{normativeReferenceShort}</span>
            </div>
          )}

          {descrizioneFunzionale && (
            <div className="mb-2">
              <span className="text-[10px] font-semibold text-[#C8102E] uppercase tracking-wider block">Descrizione</span>
              <p className="text-xs text-slate-700 leading-relaxed">{descrizioneFunzionale}</p>
            </div>
          )}

          {quandoSiUsa && (
            <div className="mb-2">
              <span className="text-[10px] font-semibold text-[#C8102E] uppercase tracking-wider block">Quando si usa</span>
              <p className="text-xs text-slate-700 leading-relaxed">{quandoSiUsa}</p>
            </div>
          )}

          {fonteDato && (
            <div className="mb-2 p-2 bg-[#F8F9FA] rounded-[6px] border border-slate-200">
              <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Fonte del dato</span>
              <p className="text-xs text-slate-900 font-medium">{fonteDato}</p>
            </div>
          )}

          {effettoLimiti && (
            <div className="mb-2">
              <span className="text-[10px] font-semibold text-[#C8102E] uppercase tracking-wider block">Effetto sui limiti</span>
              <p className="text-xs text-slate-700 leading-relaxed">{effettoLimiti}</p>
            </div>
          )}

          {erroriFrequenti && (
            <div className="mb-2 p-2 bg-amber-50 rounded-[6px] border border-amber-200">
              <span className="text-[10px] font-semibold text-amber-800 uppercase tracking-wider block">Evitare Errori</span>
              <p className="text-xs text-amber-900 leading-tight">{erroriFrequenti}</p>
            </div>
          )}

          {normativeReferenceFull && (
            <div className="mb-2 p-2 bg-[#F8F9FA] rounded-[6px] border border-slate-200">
              <p className="text-xs text-slate-600 leading-relaxed italic">{normativeReferenceFull}</p>
            </div>
          )}

          {helpText && (
            <div className="mb-2">
              <span className="text-[10px] font-semibold text-[#C8102E] uppercase tracking-wider block">Supporto Operativo</span>
              <p className="text-xs text-slate-700 leading-relaxed">{helpText}</p>
            </div>
          )}

          {operationalWarning && (
            <div className="mt-2 p-2 bg-[#FEF2F2] rounded-[6px] border border-[#FECACA] flex items-start gap-1.5">
              <svg className="w-4 h-4 text-[#991B1B] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <div>
                <span className="text-[10px] font-semibold text-[#991B1B] uppercase tracking-wider block">Attenzione</span>
                <p className="text-[11px] text-[#991B1B] leading-tight">{operationalWarning}</p>
              </div>
            </div>
          )}

          {applicability && (
            <div className="mt-2 pt-2 border-t border-slate-200 flex justify-between items-center text-[10px] text-slate-500">
              <span>Applicabilità:</span>
              <span className="font-semibold text-slate-700">{applicability}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
