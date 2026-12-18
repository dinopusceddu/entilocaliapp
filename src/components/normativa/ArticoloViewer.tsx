/**
 * ArticoloViewer.tsx — Visualizzatore articolo con struttura normativa gerarchica.
 *
 * Supporta:
 * - Commi numerati (1., 2., ...)
 * - Lettere (a), b), ..., e bis), ...)
 * - Sotto-punti annidati
 * - Rinvii interni cliccabili
 * - Riferimenti esterni (link Normattiva in nuova scheda)
 * - Schede della Guida al Contratto collegate (navigazione bidirezionale)
 * - Pareri ARAN collegati
 * - Copia testo, stampa articolo e navigazione articolo precedente/successivo
 */
import React, { useState } from 'react';
import {
  NormativaArticle,
  NormativaUnita,
  NormativaParereAran,
  NormativaExternalRef,
} from '../../types';
import {
  ExternalLink,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Link2,
  FileText,
  Copy,
  Check,
  Printer,
} from 'lucide-react';

interface SchedaCollegataSummary {
  id: string;
  titolo: string;
  sezione?: string;
}

interface AdjacentArticleLink {
  id: string;
  label: string;
}

interface ArticoloViewerProps {
  article: NormativaArticle;
  pareriCollegati?: NormativaParereAran[];
  riferimentiEsterni?: NormativaExternalRef[];
  schedeCollegate?: SchedaCollegataSummary[];
  onNavigateToArticle?: (articleId: string) => void;
  onNavigateToScheda?: (schedaId: string) => void;
  prevArticle?: AdjacentArticleLink | null;
  nextArticle?: AdjacentArticleLink | null;
}

// Componente ricorsivo per renderizzare le unità normative
const UnitaNormativa: React.FC<{
  unita: NormativaUnita;
  depth: number;
  onNavigateToArticle?: (id: string) => void;
}> = ({ unita, depth, onNavigateToArticle }) => {
  const [collapsed, setCollapsed] = useState(false);

  const indentClass = depth === 0 ? '' : depth === 1 ? 'ml-4' : 'ml-8';

  const tipoStyle: Record<string, string> = {
    comma: 'font-medium text-slate-800 dark:text-slate-100 my-3 text-[15px] leading-relaxed',
    lettera: 'text-slate-700 dark:text-slate-200 my-1.5 text-sm leading-relaxed',
    sublettera: 'text-slate-600 dark:text-slate-300 my-1 text-sm',
    punto: 'text-slate-600 dark:text-slate-300 my-1 text-sm',
    appendice: 'text-slate-500 dark:text-slate-400 my-1 text-sm italic',
  };

  const labelStyle: Record<string, string> = {
    comma: 'font-bold text-primary mr-2 min-w-[2rem] inline-block',
    lettera: 'text-emerald-700 dark:text-emerald-400 font-semibold mr-1.5 min-w-[2.5rem] inline-block',
    sublettera: 'text-slate-500 mr-1 min-w-[2rem] inline-block',
    punto: 'text-slate-500 mr-1 min-w-[1.5rem] inline-block',
    appendice: 'mr-1 text-slate-400',
  };

  const hasFigli = unita.figli && unita.figli.length > 0;

  return (
    <div className={`${indentClass} ${tipoStyle[unita.tipo] || ''}`}>
      <div className="flex items-start gap-1">
        {hasFigli && (
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="mt-0.5 shrink-0 text-slate-400 hover:text-primary transition-colors print:hidden"
            title={collapsed ? 'Espandi' : 'Comprimi'}
          >
            {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
        )}
        <div className="flex-1">
          {unita.label && (
            <span className={labelStyle[unita.tipo] || ''}>
              {unita.label}
            </span>
          )}
          <span className="leading-relaxed">{unita.testo}</span>
        </div>
      </div>

      {!collapsed && hasFigli && (
        <div className="mt-1">
          {unita.figli!.map((figlio, i) => (
            <UnitaNormativa
              key={i}
              unita={figlio}
              depth={depth + 1}
              onNavigateToArticle={onNavigateToArticle}
            />
          ))}
        </div>
      )}
    </div>
  );
};

const ArticoloViewer: React.FC<ArticoloViewerProps> = ({
  article,
  pareriCollegati = [],
  riferimentiEsterni = [],
  schedeCollegate = [],
  onNavigateToArticle,
  onNavigateToScheda,
  prevArticle = null,
  nextArticle = null,
}) => {
  const [showPareri, setShowPareri] = useState(false);
  const [expandedParereId, setExpandedParereId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const hasStruttura = article.strutturaNormativa && article.strutturaNormativa.length > 0;
  const hasCommiLegacy = !hasStruttura && article.commi && article.commi.length > 0;

  const extRefsApplicabili = riferimentiEsterni.filter((r) =>
    article.riferimentiEsterni?.includes(r.id)
  );

  const handleCopy = async () => {
    const header = [
      `${article.label} (${article.fonte})`,
      article.titolo || '',
    ]
      .filter(Boolean)
      .join(' — ');
    const payload = `${header}\n\n${article.testoIntegrale || ''}`;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Clipboard API non disponibile o negata
    }
  };

  const handlePrint = () => {
    document.body.classList.add('printing-raccolta-articolo');
    const cleanup = () => {
      document.body.classList.remove('printing-raccolta-articolo');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1000);
  };

  return (
    <div
      id="raccolta-articolo-print-area"
      className="bg-white rounded-[8px] border border-slate-200 overflow-hidden"
    >
      {/* Header articolo */}
      <div className="bg-[#F8F9FA] p-5 border-b border-slate-200 border-l-[3px] border-l-[#C8102E]">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C8102E]">
                {article.fonte}
              </span>
              {article.capo && (
                <span className="text-xs text-slate-500">— {article.capo}</span>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              {article.label}
            </h2>
            {article.titolo && (
              <p className="mt-1 text-base font-semibold text-slate-700">
                {article.titolo}
              </p>
            )}
            {article.titoloSezione && (
              <p className="mt-0.5 text-xs text-slate-500">
                {article.titoloSezione}
              </p>
            )}
          </div>

          {/* Azioni rapide */}
          <div className="flex items-center gap-2 shrink-0 print:hidden">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-[6px] border border-slate-300 bg-white text-slate-700 hover:border-[#C8102E] hover:text-[#C8102E] transition-colors"
              title="Copia il testo dell'articolo negli appunti"
            >
              {copied ? <Check size={14} className="text-emerald-700" /> : <Copy size={14} />}
              {copied ? 'Copiato!' : 'Copia testo'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-[6px] border border-slate-300 bg-white text-slate-700 hover:border-[#C8102E] hover:text-[#C8102E] transition-colors"
              title="Stampa solo questo articolo"
            >
              <Printer size={14} />
              Stampa
            </button>
          </div>
        </div>
      </div>

      {/* Corpo articolo */}
      <div className="p-4 sm:p-6 overflow-x-auto">
        {article.htmlValidato && (
          <div
            className="space-y-4 leading-relaxed break-words [&_a]:underline [&_h5]:font-semibold [&_ul]:list-disc [&_ol]:list-decimal [&_li]:ml-6 [&_table]:w-full [&_table]:text-sm [&_th]:bg-primary/10 [&_th]:border [&_td]:border [&_th]:p-2 [&_td]:p-2 [&_td]:align-top [&_th]:min-w-24"
            dangerouslySetInnerHTML={{ __html: article.htmlValidato }}
          />
        )}
        {hasStruttura && (
          <div className="space-y-0.5 text-sm leading-relaxed font-serif">
            {article.strutturaNormativa.map((unita, i) => (
              <UnitaNormativa
                key={i}
                unita={unita}
                depth={0}
                onNavigateToArticle={onNavigateToArticle}
              />
            ))}
          </div>
        )}

        {hasCommiLegacy && (
          <div className="space-y-3 text-sm">
            {article.commi!.map((comma, i) => (
              <div key={i} className="flex gap-2">
                <span className="font-bold text-primary shrink-0 min-w-[2rem]">{comma.numero}.</span>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{comma.testo}</p>
              </div>
            ))}
          </div>
        )}

        {!article.htmlValidato && !hasStruttura && !hasCommiLegacy && article.testoIntegrale && (
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
            {article.testoIntegrale}
          </p>
        )}
      </div>

      {/* Rinvii normativi interni */}
      {article.rinviiInterni && article.rinviiInterni.length > 0 && (
        <div className="px-6 pb-4 border-t border-border-light dark:border-border-dark pt-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1">
            <Link2 size={12} /> Rinvii normativi interni
          </h4>
          <div className="flex flex-wrap gap-2">
            {[...new Set(article.rinviiInterni.map((r) => r.targetId))].map((targetId) => {
              const rinvio = article.rinviiInterni.find((r) => r.targetId === targetId);
              return (
                <button
                  type="button"
                  key={targetId}
                  onClick={() => onNavigateToArticle && onNavigateToArticle(targetId)}
                  className="text-xs px-2.5 py-1 bg-[#F8F9FA] text-slate-700 border border-slate-200 rounded-[6px] hover:border-[#C8102E] hover:text-[#C8102E] transition-colors font-medium"
                  title={`Vai a ${rinvio?.label}`}
                >
                  {rinvio?.label || targetId}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Schede Guida al Contratto collegate */}
      {schedeCollegate.length > 0 && (
        <div className="px-6 pb-4 border-t border-border-light dark:border-border-dark pt-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 mb-2 flex items-center gap-1.5">
            <FileText size={13} /> Schede Guida al Contratto collegate ({schedeCollegate.length})
          </h4>
          <div className="flex flex-wrap gap-2">
            {schedeCollegate.map((scheda) => (
              <button
                type="button"
                key={scheda.id}
                onClick={() => onNavigateToScheda && onNavigateToScheda(scheda.id)}
                className="text-xs px-2.5 py-1.5 bg-[#FDF2F4] text-[#C8102E] border border-[#C8102E]/25 rounded-[6px] hover:bg-[#C8102E] hover:text-white transition-colors font-medium text-left"
                title={scheda.sezione ? `${scheda.titolo} (${scheda.sezione})` : scheda.titolo}
              >
                {scheda.titolo}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Riferimenti esterni */}
      {extRefsApplicabili.length > 0 && (
        <div className="px-6 pb-4 border-t border-border-light dark:border-border-dark pt-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1">
            <ExternalLink size={12} /> Riferimenti normativi esterni
          </h4>
          <div className="flex flex-wrap gap-2">
            {extRefsApplicabili.map((ref) => (
              <a
                key={ref.id}
                href={ref.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-[6px] hover:bg-emerald-100 transition-colors flex items-center gap-1 font-medium"
              >
                {ref.label} <ExternalLink size={10} />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Pareri ARAN collegati */}
      {pareriCollegati.length > 0 && (
        <div className="px-6 pb-6 border-t border-border-light dark:border-border-dark pt-4">
          <button
            type="button"
            onClick={() => setShowPareri(!showPareri)}
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-primary transition-colors w-full text-left mb-2"
          >
            <MessageSquare size={12} />
            Pareri ARAN collegati ({pareriCollegati.length})
            {showPareri ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
          {showPareri && (
            <div className="space-y-2">
              {pareriCollegati.map((parere) => {
                const isExpanded = expandedParereId === parere.id;

                let dispQuesito = parere.quesito || parere.domanda || '';
                let dispRisposta = parere.risposta || '';

                if (!dispRisposta.trim() && dispQuesito.includes('\n')) {
                  const parts = dispQuesito.split(/\n+/);
                  dispQuesito = parts[0];
                  dispRisposta = parts.slice(1).join('\n\n');
                }

                const hasRisposta = dispRisposta.trim().length > 0;

                return (
                  <div
                    key={parere.id}
                    onClick={() => setExpandedParereId(isExpanded ? null : parere.id)}
                    className={`p-3 rounded-[6px] border cursor-pointer transition-colors ${
                      isExpanded
                        ? 'bg-amber-100/60 border-amber-300'
                        : 'bg-amber-50/50 border-amber-200 hover:bg-amber-100/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-amber-700 dark:text-amber-400">
                        Parere #{parere.id}
                      </span>
                      <span className="text-xs text-slate-500">
                        {parere.dataPubblicazione || parere.data}
                      </span>
                    </div>

                    <div className="mt-2">
                      <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        Quesito
                      </h4>
                      <p
                        className={`text-sm text-slate-700 dark:text-slate-300 ${
                          !isExpanded ? 'line-clamp-2' : ''
                        }`}
                      >
                        {dispQuesito}
                      </p>
                    </div>

                    {isExpanded && hasRisposta && (
                      <div className="mt-3 pt-3 border-t border-amber-200/50 dark:border-amber-800/50">
                        <h4 className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-500 mb-1">
                          Risposta / Orientamento
                        </h4>
                        <div className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                          {dispRisposta}
                        </div>
                      </div>
                    )}

                    <div className="mt-2">
                      {(parere.hashTagsArgomento || parere.tags)?.slice(0, 3).map((tag, i) => (
                        <span
                          key={i}
                          className="inline-block mt-1 mr-1 text-[10px] px-1.5 py-0.5 bg-amber-200/50 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 rounded"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Navigazione articolo precedente / successivo */}
      {(prevArticle || nextArticle) && (
        <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-800/40 border-t border-border-light dark:border-border-dark flex items-center justify-between gap-3 print:hidden">
          {prevArticle ? (
            <button
              type="button"
              onClick={() => onNavigateToArticle && onNavigateToArticle(prevArticle.id)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-primary transition-colors"
            >
              <ChevronLeft size={15} />
              <span>Precedente: {prevArticle.label}</span>
            </button>
          ) : (
            <span />
          )}
          {nextArticle && (
            <button
              type="button"
              onClick={() => onNavigateToArticle && onNavigateToArticle(nextArticle.id)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-primary transition-colors"
            >
              <span>Successivo: {nextArticle.label}</span>
              <ChevronRight size={15} />
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default ArticoloViewer;
