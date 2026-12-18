import React, { useEffect, useState } from 'react';
import type { AnnualData, FondoAccessorioDipendenteData, FondoElevateQualificazioniData } from '../domain';
import type { EntityClassification, EntityClassificationType } from '../domain/entityClassification';
import { ENTITY_TYPE_LABELS } from '../features/wizard2026/excel/wizard2026ExcelSchema';
import { resolveDl25Instruction2027 } from '../logic/calculation/dl25Instruction2027';
import { resolveArt33ApplicationPolicy } from '../logic/shared/art33ApplicationPolicy';
import { formatCurrency } from '../utils/formatters';
import { focusArt23Source } from './art23Navigation';

interface QuickNavItem {
  id: string;
  label: string;
}

export const Fondo2027QuickNavBar: React.FC<{ dl25Eligible: boolean }> = ({ dl25Eligible }) => {
  const [activeId, setActiveId] = useState<string>('dati-ente-2027');

  const items: QuickNavItem[] = [
    { id: 'dati-ente-2027', label: 'Dati ente' },
    { id: 'quadro-storico-2016', label: 'Limite 2016' },
    { id: 'istruttoria-art33-2027', label: 'Incremento Art. 33' },
    { id: 'verifica-art23-2027', label: 'Verifica Art. 23' },
    ...(dl25Eligible ? [{ id: 'decreto-pa-2027', label: 'Decreto PA' }] : []),
    { id: 'apertura-stabile-2026', label: 'Stabile 2026' },
    { id: 'risorse-stabili-2027', label: 'Stabili 2027' },
    { id: 'variabili-decurtazioni-2027', label: 'Variabili' },
    { id: 'decurtazioni-2027', label: 'Decurtazioni' },
    { id: 'quadro-risorse-2027', label: 'Quadro ente' },
    { id: 'prospetto-costituzione-2027', label: 'Prospetto 2027' },
  ];

  const handleJump = (id: string) => {
    setActiveId(id);
    focusArt23Source(id);
  };

  return (
    <nav
      aria-label="Navigazione rapida sezioni Fondo 2027"
      data-fund-sticky-chrome="true"
      className="sticky top-0 z-20 rounded-[8px] border border-slate-200 bg-white px-3 py-2"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
          Vai a:
        </span>
        {items.map((item) => {
          const isCurrent = activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleJump(item.id)}
              className={`px-2.5 py-1 rounded-[6px] text-xs font-semibold transition-colors border ${
                isCurrent
                  ? 'bg-[#C8102E] text-white border-[#C8102E]'
                  : 'bg-[#F8F9FA] text-slate-700 border-slate-200 hover:border-[#C8102E] hover:text-[#C8102E]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

interface Fondo2027EntityInfoCardProps {
  entityName: string;
  year: number;
  annualData: AnnualData;
  effectiveEntityType?: EntityClassificationType;
  dl25Eligible: boolean;
  disabled: boolean;
  onUpdateAnnualData: (patch: Partial<AnnualData>) => void;
}

export const Fondo2027EntityInfoCard: React.FC<Fondo2027EntityInfoCardProps> = ({
  entityName,
  year,
  annualData,
  effectiveEntityType,
  dl25Eligible,
  disabled,
  onUpdateAnnualData,
}) => {
  const classification = annualData.entityClassification ?? {};
  const entityLabel = effectiveEntityType
    ? ENTITY_TYPE_LABELS[effectiveEntityType] ?? effectiveEntityType
    : 'Tipologia da acquisire';
  const dirigenzaLabel =
    annualData.hasDirigenza === true
      ? 'Con dirigenza'
      : annualData.hasDirigenza === false
      ? 'Senza dirigenza'
      : 'Dirigenza da acquisire';

  const art33Policy = resolveArt33ApplicationPolicy({
    entityType: effectiveEntityType,
    territorialContext: classification.territorialContext ?? 'ORDINARY_REGIME',
    referenceYear: year,
    manualDecision: annualData.art33ManualDecision,
  });

  const art33BadgeText = !effectiveEntityType
    ? 'Art. 33 D.L. 34/2019: seleziona la tipologia ente'
    : art33Policy.applicability.status === 'DIRECTLY_APPLICABLE'
    ? 'Adeguamento Art. 33 D.L. 34/2019 applicabile direttamente'
    : art33Policy.applicability.status === 'NOT_DIRECTLY_APPLICABLE'
    ? 'Adeguamento Art. 33 D.L. 34/2019 non applicabile direttamente'
    : 'Adeguamento Art. 33 D.L. 34/2019 da verificare';

  const dl25BadgeText = !effectiveEntityType
    ? 'Decreto PA (D.L. 25/2025): seleziona la tipologia ente'
    : dl25Eligible
    ? 'Decreto PA (D.L. 25/2025) attivo per questa tipologia'
    : 'Decreto PA (D.L. 25/2025) non applicabile a questa tipologia';

  const isComune = effectiveEntityType === 'COMUNE';
  const abitanti = annualData.numeroAbitanti;
  const isPiccoloComuneDl19 =
    isComune && abitanti != null && abitanti > 0 && abitanti <= 3000;

  return (
    <details
      id="dati-ente-2027"
      open
      className="scroll-mt-32 rounded-[8px] border border-slate-200 bg-white p-4"
    >
      <summary className="cursor-pointer font-semibold text-[15px] text-slate-900 flex flex-wrap items-center justify-between gap-2">
        <span>Dati dell’ente</span>
        <span className="text-[12.5px] font-normal text-slate-600 fp-tabular">
          {entityName || 'Non indicato'} · Esercizio {year} · {entityLabel}
          {isComune && abitanti != null && abitanti > 0
            ? ` · ${abitanti.toLocaleString('it-IT')} ab.`
            : ''}{' '}
          · {dirigenzaLabel}
        </span>
      </summary>

      <div className="mt-4 space-y-4 text-[13.5px]">
        <div
          className={`grid gap-4 sm:grid-cols-2 ${
            isComune ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
          }`}
        >
          <div>
            <span className="block text-xs font-semibold text-slate-500 mb-1">Nome dell’ente</span>
            <div className="rounded-[6px] border border-slate-200 bg-[#F8F9FA] px-3 py-1.5 font-semibold text-slate-800">
              {entityName || 'Non indicato'}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-500 mb-1">Annualità</span>
            <div className="rounded-[6px] border border-slate-200 bg-[#F8F9FA] px-3 py-1.5 font-semibold text-slate-800 fp-tabular">
              {year}
            </div>
          </div>

          <label className="block">
            <span className="block text-xs font-semibold text-slate-500 mb-1">
              Tipologia di ente
            </span>
            <select
              className="block w-full border border-slate-300 rounded-[6px] px-2.5 py-1.5 bg-white text-[13.5px]"
              value={effectiveEntityType ?? ''}
              disabled={disabled}
              onChange={(event) => {
                const entityClassification: EntityClassification = {
                  ...classification,
                  entityType: (event.target.value || undefined) as EntityClassification['entityType'],
                  territorialContext: classification.territorialContext ?? 'ORDINARY_REGIME',
                };
                onUpdateAnnualData({ entityClassification });
              }}
            >
              <option value="" disabled>
                Da acquisire
              </option>
              {Object.entries(ENTITY_TYPE_LABELS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-slate-500 mb-1">
              Presenza di dirigenza
            </span>
            <select
              className="block w-full border border-slate-300 rounded-[6px] px-2.5 py-1.5 bg-white text-[13.5px]"
              disabled={disabled}
              value={annualData.hasDirigenza == null ? '' : String(annualData.hasDirigenza)}
              onChange={(event) =>
                onUpdateAnnualData({
                  hasDirigenza:
                    event.target.value === '' ? undefined : event.target.value === 'true',
                })
              }
            >
              <option value="">Da acquisire</option>
              <option value="true">Presente (ente con dirigenza)</option>
              <option value="false">Assente (ente senza dirigenza)</option>
            </select>
          </label>

          {isComune && (
            <label className="block">
              <span className="block text-xs font-semibold text-slate-500 mb-1">
                Numero abitanti
              </span>
              <input
                type="number"
                min={1}
                step={1}
                placeholder="Es. 2500"
                disabled={disabled}
                className="block w-full border border-slate-300 rounded-[6px] px-2.5 py-1.5 bg-white text-[13.5px] fp-tabular"
                value={abitanti ?? ''}
                onChange={(event) => {
                  const raw = event.target.value.trim();
                  if (raw === '') {
                    onUpdateAnnualData({ numeroAbitanti: undefined });
                    return;
                  }
                  const parsed = Number(raw);
                  if (!Number.isFinite(parsed)) return;
                  onUpdateAnnualData({ numeroAbitanti: Math.max(0, Math.floor(parsed)) });
                }}
              />
            </label>
          )}
        </div>

        {/* Stato sintetico regime applicabile */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[6px] border border-slate-200 bg-[#F8F9FA] text-slate-700">
            <span>{art33BadgeText}</span>
            <button
              type="button"
              onClick={() => focusArt23Source('verifica-art23-2027')}
              className="font-semibold text-slate-800 hover:text-[#C8102E] underline underline-offset-2"
            >
              Vai alla verifica Art. 23
            </button>
          </div>

          <div
            className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-[6px] border ${
              dl25Eligible
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-[#F8F9FA] text-slate-600'
            }`}
          >
            <span>{dl25BadgeText}</span>
            {dl25Eligible && (
              <button
                type="button"
                onClick={() => focusArt23Source('decreto-pa-2027')}
                className="font-semibold text-emerald-800 underline underline-offset-2"
              >
                Vai al Decreto PA
              </button>
            )}
          </div>

          {isPiccoloComuneDl19 && (
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[6px] border border-sky-200 bg-sky-50 text-sky-900">
              <span>Deroga Segretario D.L. 19/2026 (Comune ≤ 3.000 ab.) attiva nella scheda Segretario</span>
            </div>
          )}
        </div>
      </div>
    </details>
  );
};

interface Fondo2027DecretoPaSummaryCardProps {
  annualData: AnnualData;
  fad: FondoAccessorioDipendenteData;
  eq?: Partial<FondoElevateQualificazioniData>;
  disabled?: boolean;
  onActivateStable2027?: () => void;
}

export const Fondo2027DecretoPaSummaryCard: React.FC<Fondo2027DecretoPaSummaryCardProps> = ({
  annualData,
  fad,
  eq,
  disabled = false,
  onActivateStable2027,
}) => {
  const [pendingOpenInstruction, setPendingOpenInstruction] = useState(false);
  const view = resolveDl25Instruction2027(annualData, fad, eq);
  const money = (value?: number) => (value == null ? 'Da acquisire' : formatCurrency(value));

  useEffect(() => {
    if (!pendingOpenInstruction) return;
    if (document.getElementById('istruttoria-dl25-2027')) {
      setPendingOpenInstruction(false);
      focusArt23Source('istruttoria-dl25-2027');
      return;
    }
    if (annualData.risorseStabili2027 != null) {
      setPendingOpenInstruction(false);
      focusArt23Source('risorse-stabili-2027');
    }
  }, [pendingOpenInstruction, annualData.risorseStabili2027]);

  const handleOpenInstruction = () => {
    if (document.getElementById('istruttoria-dl25-2027')) {
      focusArt23Source('istruttoria-dl25-2027');
      return;
    }
    if (!disabled && onActivateStable2027) {
      setPendingOpenInstruction(true);
      onActivateStable2027();
      return;
    }
    focusArt23Source('risorse-stabili-2027');
  };

  return (
    <details
      id="decreto-pa-2027"
      className="scroll-mt-36 rounded-[8px] border border-emerald-200 bg-emerald-50/50 p-4"
    >
      <summary className="cursor-pointer font-semibold text-emerald-900 flex flex-wrap items-center justify-between gap-2">
        <span>Verifica incremento Decreto PA (D.L. 25/2025) · {view.status}</span>
        {view.remaining != null && (
          <span className="text-xs font-bold text-emerald-800 fp-tabular">
            Capacità residua {money(view.remaining)}
          </span>
        )}
      </summary>

      <div className="mt-3 space-y-3 text-sm text-slate-800">
        <p className="text-xs text-slate-600">
          Art. 14, comma 1-bis, D.L. 25/2025: incremento della parte stabile fino alla soglia del 48% degli stipendi tabellari 2023 (comprensivo di Fondo stabile ed EQ 2025), nel rispetto della sostenibilità DM 17.03.2020 e dell’equilibrio pluriennale asseverato dall’Organo di revisione. I precedenti limiti storici L. 296/2006 non si applicano agli enti soggetti all’art. 33 D.L. 34/2019 per effetto dell’art. 2, c. 1, D.L. 144/2026 (conv. L. 174/2026).
        </p>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 rounded-[6px] bg-white border border-emerald-200 p-3">
          <div>
            <span className="block text-xs text-slate-500">Soglia 48% stipendi 2023</span>
            <strong className="fp-tabular text-slate-900">{money(view.threshold)}</strong>
          </div>
          <div>
            <span className="block text-xs text-slate-500">Base 2025 (stabile + EQ)</span>
            <strong className="fp-tabular text-slate-900">{money(view.baseline)}</strong>
          </div>
          <div>
            <span className="block text-xs text-slate-500">Capacità residua D.L. 25/2025</span>
            <strong className="fp-tabular text-emerald-800">{money(view.remaining)}</strong>
          </div>
          <div>
            <span className="block text-xs text-slate-500">Importo disposto 2027</span>
            <strong className="fp-tabular text-slate-900">{money(view.gross)}</strong>
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={handleOpenInstruction}
            className="rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
          >
            Compila o modifica l’istruttoria Decreto PA (D.L. 25/2025)
          </button>
        </div>
      </div>
    </details>
  );
};
