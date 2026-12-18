/**
 * SchedaGuidaViewer.tsx — Visualizzatore scheda guida con blocchi strutturati.
 *
 * Supporta:
 * - Blocchi standard ed estesi (Cos'è, Tempo determinato, Part-time, Trattamento economico, ecc.)
 * - Barra di salto rapido interna (jump-pills) e badge risposta «Può essere negato?»
 * - Rinvii inline cliccabili ad altre schede (vedi scheda «...»)
 * - Tabelle Markdown responsive
 * - Pareri ARAN della scheda in accordion + Avvertenza ARAN
 * - Articoli raccolta e ulteriori pareri ARAN collegati
 * - Stampa / PDF della singola scheda
 */
import React, { useMemo, useState } from 'react';
import {
  NormativaSchedaGuida,
  NormativaParereAran,
  NormativaGuidaMeta,
} from '../../types';
import {
  FileText,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Printer,
  ShieldCheck,
  AlertCircle,
  Info,
} from 'lucide-react';
import { ScrollableTable } from '../shared/ScrollableTable';

interface SchedaGuidaViewerProps {
  scheda: NormativaSchedaGuida;
  pareriCollegati?: NormativaParereAran[];
  onArticoloClick?: (articleId: string) => void;
  onSchedaClick?: (schedaId: string) => void;
  allSchede?: Array<{ id: string; titolo: string }>;
  avvertenzaAran?: Pick<NormativaGuidaMeta, 'avvertenzaAranTitolo' | 'avvertenzaAranParagrafi'>;
}

const LABELS_BLOCCO: Record<string, string> = {
  cosE: "Cos'è",
  quantoDura: 'Quanto dura',
  perQuantoTempo: 'Per quanto tempo',
  quando: 'Quando',
  aChi: 'A chi si applica',
  tempoDeterminato: 'Dipendenti a tempo determinato',
  tempoParziale: 'Dipendenti a tempo parziale',
  inCheMisura: 'Misura e durata',
  trattamentoEconomico: 'Trattamento economico',
  pagamento: 'Pagamento',
  finanziamento: 'Finanziamento',
  incompatibilita: 'Incompatibilità e cumulabilità',
  chiDispone: 'Chi lo dispone / Procedura',
  puoEssereNegato: 'Può essere negato?',
  requisiti: 'Requisiti e limiti',
  note: 'Note',
  pareriAran: 'Pareri ARAN',
};

const COLORI_BLOCCO: Record<string, string> = {
  cosE: 'bg-blue-50/70 dark:bg-blue-900/10 border-blue-200 dark:border-blue-800/30 text-blue-800 dark:text-blue-300',
  quantoDura: 'bg-purple-50/70 dark:bg-purple-900/10 border-purple-200 dark:border-purple-800/30 text-purple-800 dark:text-purple-300',
  perQuantoTempo: 'bg-purple-50/70 dark:bg-purple-900/10 border-purple-200 dark:border-purple-800/30 text-purple-800 dark:text-purple-300',
  quando: 'bg-indigo-50/70 dark:bg-indigo-900/10 border-indigo-200 dark:border-indigo-800/30 text-indigo-800 dark:text-indigo-300',
  aChi: 'bg-teal-50/70 dark:bg-teal-900/10 border-teal-200 dark:border-teal-800/30 text-teal-800 dark:text-teal-300',
  tempoDeterminato: 'bg-sky-50/70 dark:bg-sky-900/10 border-sky-200 dark:border-sky-800/30 text-sky-800 dark:text-sky-300',
  tempoParziale: 'bg-violet-50/70 dark:bg-violet-900/10 border-violet-200 dark:border-violet-800/30 text-violet-800 dark:text-violet-300',
  inCheMisura: 'bg-emerald-50/70 dark:bg-emerald-900/10 border-emerald-200 dark:border-emerald-800/30 text-emerald-800 dark:text-emerald-300',
  trattamentoEconomico: 'bg-emerald-50/70 dark:bg-emerald-900/10 border-emerald-200 dark:border-emerald-800/30 text-emerald-800 dark:text-emerald-300',
  pagamento: 'bg-emerald-50/70 dark:bg-emerald-900/10 border-emerald-200 dark:border-emerald-800/30 text-emerald-800 dark:text-emerald-300',
  finanziamento: 'bg-slate-50 dark:bg-slate-800/40 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200',
  incompatibilita: 'bg-rose-50/60 dark:bg-rose-900/10 border-rose-200 dark:border-rose-800/30 text-rose-800 dark:text-rose-300',
  chiDispone: 'bg-cyan-50/70 dark:bg-cyan-900/10 border-cyan-200 dark:border-cyan-800/30 text-cyan-800 dark:text-cyan-300',
  puoEssereNegato: 'bg-red-50/70 dark:bg-red-900/10 border-red-200 dark:border-red-800/30 text-red-800 dark:text-red-300',
  requisiti: 'bg-green-50/70 dark:bg-green-900/10 border-green-200 dark:border-green-800/30 text-green-800 dark:text-green-300',
  note: 'bg-amber-50/70 dark:bg-amber-900/10 border-amber-200 dark:border-amber-800/30 text-amber-800 dark:text-amber-300',
  pareriAran: 'bg-orange-50/70 dark:bg-orange-900/10 border-orange-200 dark:border-orange-800/30 text-orange-800 dark:text-orange-300',
};

const TAG_LABELS: Record<string, { label: string; cls: string }> = {
  'novita-2026-2027': {
    label: 'Novità 2026/27',
    cls: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 border border-amber-300/60',
  },
  'tempo-determinato': {
    label: 'Tempo det.',
    cls: 'bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200',
  },
  'part-time': {
    label: 'Part-time',
    cls: 'bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-200',
  },
  eq: {
    label: 'EQ',
    cls: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-900/40 dark:text-indigo-200',
  },
  'polizia-locale': {
    label: 'Polizia Locale',
    cls: 'bg-teal-100 text-teal-900 dark:bg-teal-900/40 dark:text-teal-200',
  },
};

const SCHEDA_ALIASES: Record<string, string> = {
  'lavoro supplementare': 'scheda-lavoro-supplementare-part-time-7',
  ferie: 'scheda-ferie-12',
  'orario di lavoro': 'scheda-orario-di-lavoro-4',
  'lavoro straordinario': 'scheda-lavoro-straordinario-6',
  'buono pasto': 'scheda-buono-pasto-10',
  'assenze per malattia': 'scheda-assenze-per-malattia-11',
  'congedo per le donne vittime di violenza': 'scheda-congedo-donne-vittime-di-violenza',
  'congedo non retribuito per gravi patologie': 'scheda-congedo-non-retribuito-per-gravi-patologie',
  'permessi retribuiti per visite e cure in caso di gravi patologie': 'scheda-permessi-retribuiti-gravi-patologie',
  'indennità durante le ferie': 'scheda-indennita-durante-le-ferie',
  'permessi per lutto': 'scheda-permessi-per-lutto-21',
  'permessi per controlli prenatali': 'scheda-permessi-per-controlli-prenatali-17',
  'permessi per partecipazione a concorsi o esami': 'scheda-permessi-per-partecipazione-a-concorsi-o-esami-13',
  'prestazioni lavorative rese nel giorno del riposo settimanale': 'scheda-prestazioni-giorno-riposo-settimanale',
  'indennità di turno': 'scheda-indennit-a-di-turno-40',
  'indennità di reperibilità': 'scheda-indennit-a-di-reperibilit-a-34',
  'congedo di paternità obbligatorio': 'scheda-congedo-di-paternit-a-obbligatorio-27',
  'retribuzione di risultato degli incarichi di elevata qualificazione': 'scheda-retribuzione-di-risultato-eq',
  'part time': 'scheda-part-time-5',
};

function renderTextWithSchedaLinks(
  text: string,
  titleToId: Map<string, string>,
  currentId: string,
  onSchedaClick?: (id: string) => void
): React.ReactNode {
  if (!onSchedaClick || (!/sched[ae]/i.test(text) && !/[«“"]/.test(text))) {
    return text;
  }

  const refPattern = /(vedi\s+sched[ae]\s+[^)\n.]+)/gi;
  const parts = text.split(refPattern);
  if (parts.length === 1) return text;

  return parts.map((segment, idx) => {
    if (!/^vedi\s+sched[ae]\s+/i.test(segment)) {
      return <React.Fragment key={idx}>{segment}</React.Fragment>;
    }

    const quotedPattern = /([«“"]([^»”"]+)[»”"])|(Ferie)\b/g;
    const nodes: React.ReactNode[] = [];
    let lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = quotedPattern.exec(segment)) !== null) {
      const rawMatch = m[0];
      const title = (m[2] ?? m[3] ?? '').trim();
      const lower = title.toLowerCase();
      const targetId = titleToId.get(lower) ?? SCHEDA_ALIASES[lower];

      if (m.index > lastIndex) {
        nodes.push(segment.slice(lastIndex, m.index));
      }
      if (targetId && targetId !== currentId) {
        nodes.push(
          <button
            key={`${idx}-${m.index}`}
            type="button"
            onClick={() => onSchedaClick(targetId)}
            className="inline font-semibold text-emerald-700 dark:text-emerald-400 underline decoration-dotted underline-offset-2 hover:text-emerald-900 dark:hover:text-emerald-200 transition-colors print:no-underline"
          >
            {rawMatch}
          </button>
        );
      } else {
        nodes.push(rawMatch);
      }
      lastIndex = m.index + rawMatch.length;
    }
    if (lastIndex < segment.length) {
      nodes.push(segment.slice(lastIndex));
    }
    return <React.Fragment key={idx}>{nodes.length ? nodes : segment}</React.Fragment>;
  });
}

function normalizeParereKey(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const SchedaGuidaViewer: React.FC<SchedaGuidaViewerProps> = ({
  scheda,
  pareriCollegati = [],
  onArticoloClick,
  onSchedaClick,
  allSchede = [],
  avvertenzaAran,
}) => {
  const [showExtraPareri, setShowExtraPareri] = useState(false);
  const [showArticoli, setShowArticoli] = useState(false);
  const [showAvvertenza, setShowAvvertenza] = useState(false);
  const [expandedInternalId, setExpandedInternalId] = useState<string | null>(null);
  const [expandedExtraId, setExpandedExtraId] = useState<string | null>(null);

  const titleToId = useMemo(
    () => new Map(allSchede.map(s => [s.titolo.toLowerCase(), s.id])),
    [allSchede]
  );

  const sezioni = useMemo(() => {
    const out: Array<{
      id: string;
      intestazione?: { label: string; chiave?: string | null };
      blocchi: typeof scheda.blocchi;
    }> = [];

    let currentSection: (typeof out)[0] = { id: 'scheda-sec-intro', blocchi: [] };

    scheda.blocchi.forEach((blocco, idx) => {
      if (blocco.tipo === 'intestazione') {
        if (currentSection.blocchi.length > 0 || currentSection.intestazione) {
          out.push(currentSection);
        }
        const rawLabel = String(blocco.contenuto);
        const mapped = blocco.chiaveStandard ? LABELS_BLOCCO[blocco.chiaveStandard] : undefined;
        // Prefer the editorial heading text when specific (e.g. "Spese di viaggio e trasporto", "Banca delle ore"),
        // or readable mapped label for standard blocks
        const label =
          blocco.chiaveStandard && ['cosE', 'puoEssereNegato', 'pareriAran'].includes(blocco.chiaveStandard)
            ? mapped || rawLabel
            : rawLabel || mapped || '';
        currentSection = {
          id: `scheda-sec-${idx}`,
          intestazione: {
            label,
            chiave: blocco.chiaveStandard,
          },
          blocchi: [],
        };
      } else {
        currentSection.blocchi.push(blocco);
      }
    });
    if (currentSection.blocchi.length > 0 || currentSection.intestazione) {
      out.push(currentSection);
    }
    return out;
  }, [scheda.blocchi]);

  const jumpTargets = useMemo(() => {
    const list = sezioni
      .filter(s => s.intestazione?.label)
      .map(s => ({ id: s.id, label: s.intestazione!.label.replace(/\?$/, '') }));
    if (scheda.pareriInterni && scheda.pareriInterni.length > 0) {
      list.push({ id: 'scheda-pareri-interni', label: `Pareri ARAN (${scheda.pareriInterni.length})` });
    }
    return list;
  }, [sezioni, scheda.pareriInterni]);

  const extraPareri = useMemo(() => {
    if (!pareriCollegati.length) return [];
    const internalKeys = new Set(
      (scheda.pareriInterni || []).map(p => normalizeParereKey(p.codice.split('·')[0]))
    );
    return pareriCollegati.filter(p => {
      const k1 = normalizeParereKey(p.id);
      const k2 = p.aranId ? normalizeParereKey(p.aranId) : '';
      return !internalKeys.has(k1) && (!k2 || !internalKeys.has(k2));
    });
  }, [pareriCollegati, scheda.pareriInterni]);

  const handleJump = (targetId: string) => {
    const el = document.getElementById(targetId);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePrint = () => {
    document.body.classList.add('printing-guida-scheda');
    const cleanup = () => document.body.classList.remove('printing-guida-scheda');
    window.addEventListener('afterprint', cleanup, { once: true });
    try {
      window.print();
    } finally {
      setTimeout(cleanup, 500);
    }
  };

  return (
    <div
      id="guida-scheda-print-area"
      className="bg-white rounded-[8px] border border-slate-200 overflow-hidden"
    >
      {/* Header scheda */}
      <div className="bg-[#F8F9FA] p-5 border-b border-slate-200 border-l-[3px] border-l-[#C8102E]">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C8102E]">
              Guida
            </span>
            {scheda.sezione && scheda.sezione !== scheda.titolo && (
              <span className="text-xs text-slate-600">— {scheda.sezione}</span>
            )}
            {scheda.puoEssereNegatoSintesi === 'no' && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-[6px] bg-emerald-50 text-emerald-900 border border-emerald-200">
                <ShieldCheck size={12} aria-hidden="true" />
                Diritto non negabile
              </span>
            )}
            {(scheda.puoEssereNegatoSintesi === 'si' || scheda.puoEssereNegatoSintesi === 'condizionato') && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-[6px] bg-amber-50 text-amber-900 border border-amber-200">
                <AlertCircle size={12} aria-hidden="true" />
                Valutazione esigenze di servizio
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handlePrint}
            className="print:hidden inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-[6px] border border-slate-300 bg-white text-slate-700 hover:border-[#C8102E] hover:text-[#C8102E] transition-colors"
            title="Stampa o salva in PDF questa scheda"
          >
            <Printer size={14} aria-hidden="true" />
            Stampa / PDF scheda
          </button>
        </div>

        <h2 className="text-xl font-bold text-slate-900">{scheda.titolo}</h2>

        {scheda.tags && scheda.tags.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {scheda.tags.map(tag => {
              const info = TAG_LABELS[tag];
              if (!info) return null;
              return (
                <span key={tag} className={`text-[11px] font-semibold px-2 py-0.5 rounded-[6px] ${info.cls}`}>
                  {info.label}
                </span>
              );
            })}
          </div>
        )}

        {scheda.riferimentiNormativi.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {scheda.riferimentiNormativi.map((ref, i) => (
              <span
                key={i}
                className="text-xs px-2 py-0.5 bg-white border border-slate-200 text-slate-700 rounded-[6px] font-medium"
              >
                {ref}
              </span>
            ))}
          </div>
        )}

        {/* Indice rapido interno (Jump-pills) */}
        {jumpTargets.length > 2 && (
          <nav aria-label="Indice della scheda" className="print:hidden mt-4 pt-3 border-t border-emerald-500/15">
            <div className="flex flex-wrap gap-1.5">
              {jumpTargets.map(target => (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => handleJump(target.id)}
                  className="text-xs px-2.5 py-1 rounded-full bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors"
                >
                  {target.label}
                </button>
              ))}
            </div>
          </nav>
        )}
      </div>

      {/* Corpo scheda - sezioni strutturate */}
      <div className="p-6 space-y-4">
        {sezioni.length > 0 ? (
          sezioni.map((sezione, i) => {
            const colore = sezione.intestazione?.chiave
              ? COLORI_BLOCCO[sezione.intestazione.chiave]
              : '';
            return (
              <div
                key={sezione.id || i}
                id={sezione.id}
                className={`scroll-mt-6 rounded-[8px] border p-4 space-y-2.5 ${
                  colore || 'bg-[#F8F9FA] border-slate-200'
                }`}
              >
                {sezione.intestazione && (
                  <h4 className="font-bold text-sm mb-1 flex items-center gap-1.5">
                    <FileText size={14} aria-hidden="true" />
                    {sezione.intestazione.label}
                  </h4>
                )}
                {sezione.blocchi.map((blocco, j) => {
                  if (blocco.tipo === 'testo') {
                    const text = String(blocco.contenuto);

                    // Markdown table rendering
                    if (text.includes('|') && text.includes('---')) {
                      const lines = text.split('\n').filter(l => l.trim());
                      const rows = lines.filter(l => l.includes('|') && !/^\|[\s-|:]+\|$/.test(l.trim()));
                      if (rows.length > 1) {
                        const headers = rows[0]
                          .split('|')
                          .slice(1, -1)
                          .map(c => c.trim());
                        const bodyRows = rows.slice(1).map(row =>
                          row
                            .split('|')
                            .slice(1, -1)
                            .map(c => c.trim())
                        );
                        return (
                          <div
                            key={j}
                            className="my-3 rounded-[6px] border border-slate-200 bg-white"
                          >
                            <ScrollableTable label={sezione.intestazione?.label || scheda.titolo}>
                              <table className="min-w-full divide-y divide-border-light dark:divide-border-dark">
                                <thead className="bg-slate-50 dark:bg-slate-800/50">
                                  <tr>
                                    {headers.map((col, k) => (
                                      <th
                                        key={k}
                                        scope="col"
                                        className="px-4 py-2.5 text-left text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider border-r border-border-light dark:border-border-dark last:border-0"
                                      >
                                        {col}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border-light dark:divide-border-dark">
                                  {bodyRows.map((cells, k) => (
                                    <tr
                                      key={k}
                                      className="odd:bg-white even:bg-slate-50/40 dark:odd:bg-surface-dark dark:even:bg-slate-800/20"
                                    >
                                      {cells.map((cell, m) => (
                                        <td
                                          key={m}
                                          className={`px-4 py-2.5 text-sm text-slate-800 dark:text-slate-200 border-r border-border-light dark:border-border-dark last:border-0 ${
                                            /^[€+\-\d.,%\s*]+$/.test(cell) ? 'whitespace-nowrap font-mono' : ''
                                          }`}
                                        >
                                          {renderTextWithSchedaLinks(cell, titleToId, scheda.id, onSchedaClick)}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </ScrollableTable>
                          </div>
                        );
                      }
                    }

                    return (
                      <p
                        key={j}
                        className="text-[15px] text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap"
                      >
                        {renderTextWithSchedaLinks(text, titleToId, scheda.id, onSchedaClick)}
                      </p>
                    );
                  }
                  if (blocco.tipo === 'lista') {
                    const items = Array.isArray(blocco.contenuto) ? blocco.contenuto : [blocco.contenuto];
                    return (
                      <ul key={j} className="space-y-1.5 mt-1">
                        {items.map((item, k) => (
                          <li
                            key={k}
                            className="text-[15px] text-slate-800 dark:text-slate-200 flex gap-2"
                          >
                            <span className="text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0">•</span>
                            <span className="leading-relaxed">
                              {renderTextWithSchedaLinks(String(item), titleToId, scheda.id, onSchedaClick)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    );
                  }
                  return null;
                })}
              </div>
            );
          })
        ) : (
          <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
            {scheda.testoCompleto || scheda.testoIntegrale}
          </div>
        )}
      </div>

      {/* Pareri ARAN interni alla scheda */}
      {scheda.pareriInterni && scheda.pareriInterni.length > 0 && (
        <div
          id="scheda-pareri-interni"
          className="scroll-mt-6 px-6 pb-6 border-t border-border-light dark:border-border-dark pt-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-orange-800 dark:text-orange-300">
              <MessageSquare size={15} aria-hidden="true" />
              Pareri ARAN richiamati nella scheda ({scheda.pareriInterni.length})
            </h3>
            {avvertenzaAran && (
              <button
                type="button"
                onClick={() => setShowAvvertenza(v => !v)}
                className="print:hidden inline-flex items-center gap-1 text-xs font-medium text-amber-800 dark:text-amber-300 hover:underline"
              >
                <Info size={13} aria-hidden="true" />
                {showAvvertenza ? 'Nascondi avvertenza ARAN' : 'Avvertenza consultazione ARAN'}
              </button>
            )}
          </div>

          {showAvvertenza && avvertenzaAran && (
            <div className="rounded-[6px] border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-1.5">
              <p className="font-bold">{avvertenzaAran.avvertenzaAranTitolo}</p>
              {avvertenzaAran.avvertenzaAranParagrafi.map((p, idx) => (
                <p key={idx} className="leading-relaxed">
                  {p}
                </p>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            {scheda.pareriInterni.map((parere, idx) => {
              const key = `${parere.codice}-${idx}`;
              const isExpanded = expandedInternalId === key;
              return (
                <div
                  key={key}
                  className="rounded-[8px] border border-amber-200 bg-amber-50/40 overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedInternalId(isExpanded ? null : key)}
                    className="w-full text-left p-4 flex items-start justify-between gap-3 hover:bg-orange-100/50 dark:hover:bg-orange-900/20 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <span className="inline-block text-xs font-bold px-2 py-0.5 rounded bg-orange-200/70 dark:bg-orange-900/60 text-orange-900 dark:text-orange-200">
                        {parere.codice}
                      </span>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {parere.quesito}
                      </p>
                    </div>
                    <span className="print:hidden shrink-0 text-slate-500 mt-1">
                      {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-orange-200/60 dark:border-orange-800/40 space-y-2.5 bg-white/70 dark:bg-surface-dark/70">
                      <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                        {renderTextWithSchedaLinks(parere.risposta, titleToId, scheda.id, onSchedaClick)}
                      </div>
                      {parere.nota && (
                        <p className="text-xs italic text-slate-700 dark:text-slate-300 bg-amber-50 dark:bg-amber-900/20 border-l-2 border-amber-500 px-3 py-2 rounded-r">
                          {renderTextWithSchedaLinks(parere.nota, titleToId, scheda.id, onSchedaClick)}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Articoli raccolta collegati */}
      {scheda.articoliCollegati?.length > 0 && (
        <div className="print:hidden px-6 pb-4 border-t border-border-light dark:border-border-dark pt-4">
          <button
            type="button"
            onClick={() => setShowArticoli(!showArticoli)}
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-primary transition-colors w-full text-left mb-2"
          >
            <BookOpen size={12} aria-hidden="true" />
            Articoli raccolta collegati ({scheda.articoliCollegati.length})
            {showArticoli ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
          {showArticoli && (
            <div className="flex flex-wrap gap-2">
              {scheda.articoliCollegati.map(artId => (
                <button
                  key={artId}
                  type="button"
                  onClick={() => onArticoloClick && onArticoloClick(artId)}
                  className="text-xs px-2.5 py-1 bg-[#F8F9FA] text-slate-700 border border-slate-200 rounded-[6px] hover:border-[#C8102E] hover:text-[#C8102E] transition-colors font-medium"
                >
                  {artId.replace(/ccnl-\d+-/, '').replace(/-/g, ' ').replace(/^art /, 'Art. ')}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Ulteriori pareri ARAN in archivio collegati */}
      {extraPareri.length > 0 && (
        <div className="print:hidden px-6 pb-6 border-t border-border-light dark:border-border-dark pt-4">
          <button
            type="button"
            onClick={() => setShowExtraPareri(!showExtraPareri)}
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-primary transition-colors w-full text-left mb-2"
          >
            <MessageSquare size={12} aria-hidden="true" />
            Altri pareri ARAN in archivio ({extraPareri.length})
            {showExtraPareri ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
          {showExtraPareri && (
            <div className="space-y-2">
              {extraPareri.map(parere => {
                const isExpanded = expandedExtraId === parere.id;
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
                    onClick={() => setExpandedExtraId(isExpanded ? null : parere.id)}
                    className={`p-3 rounded-[6px] border cursor-pointer transition-colors ${
                      isExpanded
                        ? 'bg-amber-100/60 border-amber-300'
                        : 'bg-amber-50/50 border-amber-200 hover:bg-amber-100/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                        Parere #{parere.id}
                      </span>
                      <span className="text-xs text-slate-500">{parere.dataPubblicazione || parere.data}</span>
                    </div>

                    <div className="mt-2">
                      <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Quesito</h4>
                      <p className={`text-sm text-slate-700 dark:text-slate-300 ${!isExpanded ? 'line-clamp-2' : ''}`}>
                        {dispQuesito}
                      </p>
                    </div>

                    {isExpanded && hasRisposta && (
                      <div className="mt-3 pt-3 border-t border-amber-200/50 dark:border-amber-800/50">
                        <h4 className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1">
                          Risposta / Orientamento
                        </h4>
                        <div className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                          {dispRisposta}
                        </div>
                      </div>
                    )}

                    <div className="mt-2 flex flex-wrap gap-1">
                      {(parere.hashTagsArgomento || parere.tags)?.slice(0, 3).map((tag, i) => (
                        <span
                          key={i}
                          className="text-[10px] px-1.5 py-0.5 bg-amber-200/50 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 rounded"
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
    </div>
  );
};

export default SchedaGuidaViewer;
