import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { focusArt23Source } from '../art23Navigation';
import type { Fondo2027Phase } from './Fondo2027PhaseNav';

interface Fondo2027KpiStripProps {
  netTotal: number | null | undefined;
  stableTotal?: number | null;
  variableTotal?: number | null;
  reductionTotal?: number | null;
  limitAmount?: number;
  subjectTotal?: number | null;
  excludedTotal?: number | null;
  art23Delta?: number;
  art23Ready: boolean;
  art23OverLimit: boolean;
  art23StatusLabel: string;
  art23PendingCount?: number;
  art23PendingSummary?: string;
  dl25Eligible: boolean;
  dl25Threshold?: number;
  dl25Remaining?: number;
  overtimeTotal?: number | null;
  onSelectPhase: (phase: Fondo2027Phase) => void;
  onOpenDl25Drawer: () => void;
}

const money = (value: number | null | undefined, fallback = 'Da determinare') =>
  value == null ? fallback : formatCurrency(value);

export const Fondo2027KpiStrip: React.FC<Fondo2027KpiStripProps> = ({
  netTotal,
  stableTotal,
  variableTotal,
  reductionTotal,
  limitAmount,
  subjectTotal,
  excludedTotal,
  art23Delta,
  art23Ready,
  art23OverLimit,
  art23StatusLabel,
  art23PendingCount = 0,
  art23PendingSummary,
  dl25Eligible,
  dl25Threshold,
  dl25Remaining,
  overtimeTotal,
  onSelectPhase,
  onOpenDl25Drawer,
}) => {
  const kpiRef = useRef<HTMLElement | null>(null);
  const [showStickyCompact, setShowStickyCompact] = useState(false);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !kpiRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setShowStickyCompact(!entry.isIntersecting && entry.boundingClientRect.top < 140);
      },
      { threshold: 0.05 }
    );
    observer.observe(kpiRef.current);
    return () => observer.disconnect();
  }, []);

  const kpiCardBase =
    'rounded-[8px] border border-slate-200 bg-white px-4 py-3 text-left transition-colors';

  const pendingShort =
    art23PendingCount > 0
      ? `Mancano ${art23PendingCount} ${art23PendingCount === 1 ? 'elemento' : 'elementi'} · Vai →`
      : art23StatusLabel;

  return (
    <>
      {showStickyCompact && (
        <div
          data-testid="fondo-2027-kpi-sticky-bar"
          className="fixed top-[122px] left-4 right-4 lg:left-[264px] max-w-[1320px] z-20 rounded-[8px] border border-slate-200 bg-white px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-[12.5px] fp-tabular"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              <span className="text-slate-500">Fondo netto:</span>{' '}
              <strong className="text-slate-900">{money(netTotal, 'In attesa')}</strong>
            </span>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <button
              type="button"
              onClick={() => {
                onSelectPhase('verifica');
                focusArt23Source('verifica-art23-2027');
              }}
              className="inline-flex items-center gap-1.5 text-left hover:underline"
            >
              <span className="text-slate-500">Limite Art. 23:</span>
              <strong className="text-slate-900">{money(limitAmount)}</strong>
              {art23OverLimit ? (
                <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 font-semibold text-[#991B1B]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Eccedenza −{formatCurrency(Math.abs(art23Delta ?? 0))}
                </span>
              ) : art23Ready ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Margine +{formatCurrency(Math.max(0, art23Delta ?? 0))}
                </span>
              ) : (
                <span className="font-medium text-amber-800">{pendingShort}</span>
              )}
            </button>
          </div>
          <div className="flex items-center gap-2">
            {dl25Eligible && (
              <button
                type="button"
                onClick={() => {
                  onSelectPhase('stabili');
                  onOpenDl25Drawer();
                }}
                className="rounded-[6px] border border-slate-200 bg-[#F8F9FA] px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#C8102E] hover:text-[#C8102E]"
              >
                Decreto PA: {dl25Remaining != null ? formatCurrency(dl25Remaining) : 'Da istruire'}
              </button>
            )}
          </div>
        </div>
      )}

      <section
        ref={kpiRef}
        aria-label="Indicatori sintetici e limiti del Fondo 2027"
        data-testid="fondo-2027-kpi-strip"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
      >
      {/* 1. Fondo dopo le decurtazioni */}
      <button
        type="button"
        onClick={() => onSelectPhase('verifica')}
        className={`${kpiCardBase} hover:border-slate-300`}
      >
        <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Fondo dopo le decurtazioni
        </span>
        <span className="mt-1 block text-xl font-bold text-slate-900 fp-tabular">
          {money(netTotal, 'In attesa di calcolo')}
        </span>
        <span className="mt-1 block text-[12px] text-slate-500 fp-tabular truncate">
          Stab. {money(stableTotal, '—')} · Var. {money(variableTotal, '—')} · Dec.{' '}
          {reductionTotal != null ? `−${formatCurrency(Math.abs(reductionTotal))}` : '—'}
        </span>
      </button>

      {/* 2. Limite Art. 23, c. 2 & Margine/Eccedenza */}
      <button
        type="button"
        title={art23PendingSummary || undefined}
        onClick={() => {
          onSelectPhase('verifica');
          focusArt23Source('verifica-art23-2027');
        }}
        className={`${kpiCardBase} ${
          art23OverLimit
            ? 'border-[#FECACA] bg-[#FEF2F2]/40 hover:border-[#C8102E]'
            : 'hover:border-slate-300'
        }`}
      >
        <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Limite Art. 23, c. 2 (Ente)
        </span>
        <span className="mt-1 block text-xl font-bold text-slate-900 fp-tabular">
          {money(limitAmount)}
        </span>
        <div className="mt-1 flex items-center gap-1.5 text-[12px] fp-tabular">
          {art23OverLimit ? (
            <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 font-semibold text-[#991B1B]">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Eccedenza −{formatCurrency(Math.abs(art23Delta ?? 0))}
            </span>
          ) : art23Ready ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Margine +{formatCurrency(Math.max(0, art23Delta ?? 0))}
            </span>
          ) : (
            <span className="font-medium text-amber-800">{pendingShort}</span>
          )}
        </div>
      </button>

      {/* 3. Soggette vs Escluse */}
      <button
        type="button"
        onClick={() => onSelectPhase('variabili')}
        className={`${kpiCardBase} hover:border-slate-300`}
      >
        <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Risorse soggette al limite
        </span>
        <span className="mt-1 block text-xl font-bold text-slate-900 fp-tabular">
          {money(subjectTotal)}
        </span>
        <span className="mt-1 block text-[12px] text-slate-500 fp-tabular">
          Escluse dal limite: {money(excludedTotal)}
        </span>
      </button>

      {/* 4. Decreto PA (D.L. 25/2025) oppure Straordinario */}
      {dl25Eligible ? (
        <button
          type="button"
          onClick={() => {
            onSelectPhase('stabili');
            onOpenDl25Drawer();
          }}
          className={`${kpiCardBase} hover:border-slate-300`}
        >
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Capacità Decreto PA (D.L. 25/2025)
          </span>
          <span className="mt-1 block text-xl font-bold text-slate-900 fp-tabular">
            {dl25Remaining != null ? formatCurrency(dl25Remaining) : 'Da istruire'}
          </span>
          <span className="mt-1 block text-[12px] text-slate-500 fp-tabular">
            Soglia 48%: {money(dl25Threshold, 'Da acquisire')} · Apri istruttoria →
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onSelectPhase('variabili')}
          className={`${kpiCardBase} hover:border-slate-300`}
        >
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Fondo Lavoro Straordinario
          </span>
          <span className="mt-1 block text-xl font-bold text-slate-900 fp-tabular">
            {money(overtimeTotal, 'Da acquisire')}
          </span>
          <span className="mt-1 block text-[12px] text-slate-500">
            Aggregato autonomo Ente · Apri scheda →
          </span>
        </button>
      )}
    </section>
    </>
  );
};
