// pages/FondoSegretarioComunalePage.tsx
import React, { useState } from 'react';
import { useAppContext } from '../contexts/AppContext.tsx';
import { FondoSegretarioComunaleData, NavigationScope } from '../domain';
import type { Current2027Evidence, Current2027Review } from '../domain/current2027';
import {
  segretarioConditionalByCode,
  segretarioNonApplicableNorms,
  type Segretario2027Data,
  type SegretarioConditionalItem2027,
  type SegretarioGraduazioneCriterio,
  type SegretarioRisultatoSoglia,
  type SegretarioScavalcoStatus,
} from '../domain/segretario2027';
import { ENTITY_TYPE_LABELS } from '../features/wizard2026/excel/wizard2026ExcelSchema';
import { mapLegacyTipologiaEnteToArt33EntityType } from '../logic/shared/art33ApplicationPolicy';
import { resolveSegretario2027Analysis } from '../logic/calculation/segretario2027';
import { focusArt23Source, returnToArt23 } from '../components/art23Navigation';
import { DocumentReference2027 } from '../components/DocumentReference2027';
import {
  SegretarioConditionalPanel,
  segretarioConditionalStatusLabels,
} from '../components/SegretarioConditionalPanel';
import {
  fund2027Input,
  fund2027LinkBtn,
  fund2027Panel,
  fund2027PrimaryBtn,
  fund2027Surface,
} from '../components/fund2027Appearance';
import { Select } from '../components/shared/Select.tsx';
import { Input } from '../components/shared/Input.tsx';
import { MonetaryInput } from '../components/shared/MonetaryInput';
import { Card } from '../components/shared/Card.tsx';
import { StatusAlert } from '../components/shared/StatusAlert';
import {
  TEXTS_UI,
  RIF_CCNL_SEG_2022_2024_ART36,
  RIF_CCNL_SEG_2022_2024_ART40C1,
  RIF_CCNL_SEG_2022_2024_ART40C2,
  RIF_CCNL_SEG_2022_2024_ART39,
} from '../constants.ts';
import { FundingItem } from '../components/shared/FundingItem.tsx';
import { useNormativeData } from '../hooks/useNormativeData.ts';
import { formatNumber, formatCurrency } from '../utils/formatters.ts';
import FinancialMath from '../utils/financialMath';

const positionDescription =
  'A seguito del conglobamento di cui al comma 5, con decorrenza dal 31.12.2009, i valori complessivi annui lordi, per tredici mensilità, della retribuzione di posizione dei segretari comunali e provinciali, di cui all’art. 3 del CCNL del 16 maggio 2001 per il biennio economico 2000-2001, sono così determinati.';

const SectionTotal: React.FC<{ label: string; total?: number; isPercentage?: boolean }> = ({
  label,
  total,
  isPercentage = false,
}) => {
  const formatValue = () => {
    if (total === undefined || isNaN(total)) return TEXTS_UI.notApplicable;
    if (isPercentage) return `${formatNumber(total)}%`;
    return formatCurrency(total);
  };
  return (
    <div className="mt-4 pt-3.5 border-t border-slate-200">
      <div className="flex justify-between items-center gap-3">
        <span className="text-[14px] font-semibold text-slate-900">{label}</span>
        <span className="text-lg font-bold text-slate-900 fp-tabular">{formatValue()}</span>
      </div>
    </div>
  );
};

const inputCls = fund2027Input;
const linkCls = fund2027LinkBtn;
const btnCls = fund2027PrimaryBtn;
const badgeInclusa = 'inline-block rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-xs font-semibold text-[#991B1B]';
const badgeEsclusa = 'inline-block rounded-[6px] border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-900';
const badgeCondizionale = 'inline-block rounded-[6px] border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-900';
const badgeAvviso = 'inline-block rounded-[6px] border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900';

const seg2027NavItems = [
  { id: 'seg-contesto-2027', label: 'Contesto e regime' },
  { id: 'seg-a-2027', label: 'A · Rilevanti' },
  { id: 'seg-b-2027', label: 'B · Escluse' },
  { id: 'seg-c-2027', label: 'C · Condizionali e deroghe' },
  { id: 'seg-d-2027', label: 'D · Raccordi e simulatore' },
  { id: 'seg-prospetto-2027', label: 'Prospetto e conferma' },
] as const;

function detectActiveRisultatoSoglia(
  data: FondoSegretarioComunaleData,
  stored?: SegretarioRisultatoSoglia
): SegretarioRisultatoSoglia {
  if (stored) return stored;
  if ((data.va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane ?? 0) > 0) return 'oltre_20_metro';
  if ((data.va_art61c2bis_CCNL2024_retribuzioneRisultato15 ?? 0) > 0) return '15';
  return '10';
}

export const FondoSegretarioComunalePage: React.FC = () => {
  const { state, dispatch, setScopeAndTab } = useAppContext();
  const isClosed = state.fundData?.metadata?.snapshotStatus === 'CLOSED';
  const { data: normativeData } = useNormativeData();
  const data = (state.fundData.fondoSegretarioComunaleData || {}) as FondoSegretarioComunaleData;
  const annualData = state.fundData.annualData;
  const is2027 = state.currentYear === 2027 || annualData?.annoRiferimento === 2027;

  const [activeNavId, setActiveNavId] = useState<string>('seg-contesto-2027');
  const [editingConditional, setEditingConditional] = useState<SegretarioConditionalItem2027 | undefined>();
  const [docSourcesOpen, setDocSourcesOpen] = useState(false);

  const handleChange = (field: keyof FondoSegretarioComunaleData, value?: number) => {
    if (isClosed) return;
    dispatch({ type: 'UPDATE_FONDO_SEGRETARIO_COMUNALE_DATA', payload: { [field]: value } });
  };

  const handlePatchSegretario = (patch: Partial<FondoSegretarioComunaleData>) => {
    if (isClosed) return;
    dispatch({ type: 'UPDATE_FONDO_SEGRETARIO_COMUNALE_DATA', payload: patch });
  };

  if (is2027) {
    const s27: Segretario2027Data = annualData.segretario2027 ?? {};
    const updateSeg2027 = (patch: Partial<Segretario2027Data>) => {
      if (isClosed) return;
      dispatch({
        type: 'UPDATE_ANNUAL_DATA',
        payload: { segretario2027: { ...s27, ...patch } },
      });
    };

    const review: Current2027Review = annualData.quadroRisorse2027 ?? {};
    const updateReview = (patch: Partial<Current2027Review>) => {
      if (isClosed) return;
      dispatch({
        type: 'UPDATE_ANNUAL_DATA',
        payload: { quadroRisorse2027: { ...review, ...patch } },
      });
    };

    const segEvidence: Current2027Evidence = review.evidence?.segretario ?? {};
    const hasDocValues = Boolean(segEvidence.source?.trim() || segEvidence.reason?.trim());
    const showDocSources = docSourcesOpen || hasDocValues;
    const editSegEvidence = (patch: Partial<Current2027Evidence>) => {
      if (isClosed) return;
      updateReview({
        evidence: {
          ...review.evidence,
          segretario: { ...segEvidence, ...patch },
        },
      });
    };

    const analysis = resolveSegretario2027Analysis(annualData, data, state.fundData.fondoDirigenzaData);

    const entityType =
      annualData.entityClassification?.entityType ??
      mapLegacyTipologiaEnteToArt33EntityType(annualData.tipologiaEnte);
    const entityLabel = entityType ? ENTITY_TYPE_LABELS[entityType] ?? entityType : 'Tipologia da acquisire';

    const activeRisultatoSoglia = detectActiveRisultatoSoglia(data, s27.risultatoSoglia);
    const activeRisultatoField: keyof FondoSegretarioComunaleData =
      activeRisultatoSoglia === '10'
        ? 'va_art61c2_CCNL2024_retribuzioneRisultato10'
        : activeRisultatoSoglia === 'oltre_20_metro'
          ? 'va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane'
          : 'va_art61c2bis_CCNL2024_retribuzioneRisultato15';
    const activeRisultatoValue = data[activeRisultatoField];
    const hasMultipleRisultatoFields =
      [
        data.va_art61c2_CCNL2024_retribuzioneRisultato10 ?? 0,
        data.va_art61c2bis_CCNL2024_retribuzioneRisultato15 ?? 0,
        data.va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane ?? 0,
      ].filter(v => v > 0).length > 1;

    const handleRisultatoSogliaChange = (nextSoglia: SegretarioRisultatoSoglia) => {
      if (isClosed) return;
      const currentSum = FinancialMath.roundTo2DP(
        FinancialMath.sumAll(
          data.va_art61c2_CCNL2024_retribuzioneRisultato10 ?? 0,
          data.va_art61c2bis_CCNL2024_retribuzioneRisultato15 ?? 0,
          data.va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane ?? 0
        )
      );
      const nextVal = currentSum > 0 ? currentSum : undefined;
      updateSeg2027({ risultatoSoglia: nextSoglia });
      handlePatchSegretario({
        va_art61c2_CCNL2024_retribuzioneRisultato10: nextSoglia === '10' ? nextVal : undefined,
        va_art61c2bis_CCNL2024_retribuzioneRisultato15:
          nextSoglia === '15' || nextSoglia === '20' ? nextVal : undefined,
        va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane:
          nextSoglia === 'oltre_20_metro' ? nextVal : undefined,
      });
    };

    const handleRisultatoAmountChange = (val?: number) => {
      if (isClosed) return;
      handlePatchSegretario({
        va_art61c2_CCNL2024_retribuzioneRisultato10: activeRisultatoSoglia === '10' ? val : undefined,
        va_art61c2bis_CCNL2024_retribuzioneRisultato15:
          activeRisultatoSoglia === '15' || activeRisultatoSoglia === '20' ? val : undefined,
        va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane:
          activeRisultatoSoglia === 'oltre_20_metro' ? val : undefined,
      });
    };

    const openSplit = (id: string) => {
      if (state.hydratedSnapshotKey) {
        returnToArt23(state.hydratedSnapshotKey, id);
      }
      void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
    };

    const openComparisonOverview = () => {
      if (state.hydratedSnapshotKey) {
        returnToArt23(state.hydratedSnapshotKey);
      }
      void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
    };

    const renderSegField = (
      field: keyof FondoSegretarioComunaleData,
      label: string,
      value: number | undefined,
      hint?: string
    ) => (
      <label className="block text-sm font-medium text-slate-900">
        {label}
        <MonetaryInput
          className={inputCls}
          name={String(field)}
          monetaryPath={`fondoSegretarioComunaleData.${String(field)}`}
          acceptLocaleDecimal
          placeholder="0,00"
          disabled={isClosed}
          value={value ?? ''}
          onChange={event =>
            handleChange(field, event.target.value === '' ? undefined : Number(event.target.value))
          }
        />
        {hint && <span className="mt-1 block text-xs font-normal text-slate-600">{hint}</span>}
      </label>
    );

    const render2027Field = (
      field: keyof Segretario2027Data,
      label: string,
      value: number | undefined,
      hint?: string
    ) => (
      <label className="block text-sm font-medium text-slate-900">
        {label}
        <MonetaryInput
          className={inputCls}
          name={`segretario2027.${String(field)}`}
          monetaryPath={`annualData.segretario2027.${String(field)}`}
          acceptLocaleDecimal
          placeholder="0,00"
          disabled={isClosed}
          value={value ?? ''}
          onChange={event =>
            updateSeg2027({ [field]: event.target.value === '' ? undefined : Number(event.target.value) })
          }
        />
        {hint && <span className="mt-1 block text-xs font-normal text-slate-600">{hint}</span>}
      </label>
    );

    const conditionalItems = s27.conditionalItems ?? [];
    const handleConfirmConditional = (draft: Omit<SegretarioConditionalItem2027, 'id'>) => {
      if (isClosed) return;
      if (editingConditional) {
        updateSeg2027({
          conditionalItems: conditionalItems.map(item =>
            item.id === editingConditional.id ? { ...draft, id: editingConditional.id } : item
          ),
        });
        setEditingConditional(undefined);
        return;
      }
      const nextId = `seg-cond-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      updateSeg2027({ conditionalItems: [...conditionalItems, { ...draft, id: nextId }] });
    };

    const handleRemoveConditional = (id: string) => {
      if (isClosed) return;
      updateSeg2027({ conditionalItems: conditionalItems.filter(item => item.id !== id) });
      if (editingConditional?.id === id) setEditingConditional(undefined);
    };

    const handleConsolidateDuplicates = () => {
      if (isClosed) return;
      handlePatchSegretario({
        va_art40c1_CCNL2026_incremento080MS2021: analysis.effective080Ms2021 || undefined,
        va_art40c1_CCNL2022_2024_incremento0_80MonteSalari2021: undefined,
        va_art40c2_CCNL2026_incremento022MS2021_L207: analysis.effective022Ms2021 || undefined,
        va_art40c2_CCNL2022_2024_incremento0_22MonteSalari2021: undefined,
      });
    };

    const handleMigrateLegacyAltri = () => {
      if (isClosed || !(data.va_art56c1i_CCNL2024_altriCompensiLegge && data.va_art56c1i_CCNL2024_altriCompensiLegge > 0)) {
        return;
      }
      const nextId = `seg-cond-legacy-${Date.now().toString(36)}`;
      const migrated: SegretarioConditionalItem2027 = {
        id: nextId,
        code: 'S.06',
        title: 'Altri compensi ex lege trasferiti da campo pregresso',
        amount: data.va_art56c1i_CCNL2024_altriCompensiLegge,
        status: 'DA_VERIFICARE',
      };
      updateSeg2027({ conditionalItems: [...conditionalItems, migrated] });
      handleChange('va_art56c1i_CCNL2024_altriCompensiLegge', undefined);
      setEditingConditional(migrated);
    };

    const sharePercent = data.fin_percentualeCoperturaPostoSegretario;
    const isSharedMode = review.secretaryMode === 'shared';
    const isNoneMode = review.secretaryMode === 'none';

    return (
      <div className="space-y-4 pb-12">
        <div className="rounded-[8px] border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
          <strong className="text-slate-800">CCNL 23.02.2026 (artt. 36, 38, 39 e 40) · D.Lgs. 75/2017, art. 23, c. 2</strong> · Il segretario non ha un Fondo autonomo distinto in parte stabile e variabile (Corte dei conti Lombardia n. 195/2024/PAR): le risorse si distinguono in rilevanti o escluse ai fini del limite complessivo dell’ente.
        </div>

        {isClosed && (
          <StatusAlert variant="warning" title="Annualità chiusa (sola lettura)">
            Questo esercizio è stato definitivamente chiuso. Tutte le modifiche sono disabilitate per garantire l’immutabilità dei dati storici.
          </StatusAlert>
        )}

        {/* Barra di navigazione rapida */}
        <nav
          aria-label="Navigazione rapida sezioni Segretario 2027"
          data-fund-sticky-chrome="true"
          className="sticky top-0 z-20 rounded-[8px] border border-slate-200 bg-white px-3 py-2"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
              Sezioni:
            </span>
            {seg2027NavItems.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNavId(item.id);
                  focusArt23Source(item.id);
                }}
                className={`px-2.5 py-1 rounded-[6px] text-xs font-semibold transition-colors border ${
                  activeNavId === item.id
                    ? 'bg-[#FDF2F4] text-[#C8102E] border-[#C8102E]/40'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </nav>

        {/* Contesto ente e Regime attribuzione Segretario 2027 */}
        <section id="seg-contesto-2027" className={fund2027Surface} aria-label="Contesto ente e attribuzione Segretario 2027">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Contesto dell’ente e attribuzione del segretario 2027
              </h3>
              <p className="mt-1 text-sm text-slate-700">
                {annualData.denominazioneEnte || state.currentEntity?.name || 'Ente'} · Annualità{' '}
                <strong>{annualData.annoRiferimento || 2027}</strong> · {entityLabel} ·{' '}
                {annualData.numeroAbitanti ? `${annualData.numeroAbitanti.toLocaleString('it-IT')} abitanti` : 'Popolazione da acquisire'}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {analysis.isPiccoloComune ? (
                <span className={badgeEsclusa}>Idoneo a deroga D.L. 19/2026 (Comune ≤ 3.000 ab.)</span>
              ) : (
                <span className={badgeCondizionale}>D.L. 19/2026 non applicabile (regime ordinario)</span>
              )}
              <span className={badgeCondizionale}>D.L. 25/2025 (48%) non applicabile al segretario</span>
            </div>
          </div>

          <fieldset disabled={isClosed} className="mt-3 grid gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-900">
              Attribuzione del segretario nel 2027
              <select
                aria-label="Attribuzione del segretario nel 2027"
                className={inputCls}
                value={review.secretaryMode ?? ''}
                onChange={event =>
                  updateReview({
                    secretaryMode: (event.target.value || undefined) as Current2027Review['secretaryMode'],
                  })
                }
              >
                <option value="">Da acquisire</option>
                <option value="entity">Interamente a carico dell’ente (100%)</option>
                <option value="shared">In convenzione (riparto pro-quota voci di titolarità)</option>
                <option value="scavalco">Solo a scavalco / reggenza (nessun titolare)</option>
                <option value="none">Inapplicabile / Assenza di servizio</option>
              </select>
            </label>

            {(isSharedMode || (review.secretaryMode === 'entity' && sharePercent != null && sharePercent !== 100)) && (
              <label className="block text-sm font-medium text-slate-900">
                Percentuale a carico dell’ente in convenzione (%)
                <input
                  aria-label="Percentuale a carico dell’ente in convenzione (%)"
                  className={inputCls}
                  name="fin_percentualeCoperturaPostoSegretario"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  placeholder="Es. 60"
                  value={sharePercent ?? ''}
                  onChange={event => {
                    const raw = event.target.value;
                    const value = Number(raw);
                    if (raw !== '' && (value < 0 || value > 100)) return;
                    handleChange('fin_percentualeCoperturaPostoSegretario', raw === '' ? undefined : value);
                  }}
                />
                <span className="mt-1 block text-xs font-normal text-slate-600">
                  Si applica <strong>solo</strong> alle voci di titolarità (posizione, risultato, incrementi posizione, 25% convenzione), <strong>non</strong> a diritti di rogito, incentivi tecnici, incrementi su MS storici o scavalco.
                </span>
              </label>
            )}
          </fieldset>

          {isNoneMode && analysis.hasResidualValues && (
            <div role="alert" data-testid="seg-none-residual-alert" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <strong>Attenzione · Valori residui presenti:</strong> risultano importi nella scheda Segretario per un ente con attribuzione «Inapplicabile / Assenza di servizio». Verificare o azzerare gli importi residui.
            </div>
          )}

          {review.secretaryMode === 'scavalco' && analysis.sharedGrossTotal > 0 && (
            <div role="alert" data-testid="seg-scavalco-titolarita-alert" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <strong>Incongruenza di regime:</strong> in modalità «Solo a scavalco» le voci ordinarie di titolarità (posizione/risultato) vanno lasciate a zero; compilare solo l’indennità art. 62 in Sezione C ed eventuali voci dirette.
            </div>
          )}

          <p className="mt-2 text-xs text-slate-600">
            Per modificare denominazione, tipologia o popolazione dell’ente utilizza{' '}
            <button type="button" className={linkCls} onClick={() => openSplit('dati-ente-2027')}>
              Dati dell’ente (Fondo dipendenti)
            </button>
            .
          </p>
        </section>

        {/* Sezione A · Voci ordinariamente rilevanti */}
        <section id="seg-a-2027" className={fund2027Surface} aria-label="Sezione A · Voci ordinariamente rilevanti">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-[#1b0e0e]">
                Sezione A · Voci ordinariamente rilevanti ai fini del limite art. 23, c. 2
              </h3>
              <p className="text-xs text-slate-600">
                Art. 38 e art. 39 CCNL 23.02.2026. In caso di segreteria convenzionata inserire gli importi complessivi prima del riparto: l’app calcola automaticamente la quota a carico dell’ente ({analysis.sharePercent.toLocaleString('it-IT')}%).
              </p>
            </div>
            <span className={badgeInclusa}>Inclusa nel limite</span>
          </div>

          <div className="mt-4 space-y-4">
            <div className={fund2027Panel + ' space-y-3'}>
              <h4 className="text-sm font-semibold text-slate-900">
                A.1 · Retribuzione di posizione e maggiorazioni (Art. 38 CCNL 23.02.2026)
              </h4>
              <div className="grid gap-4 md:grid-cols-2">
                {renderSegField(
                  'st_art3c6_CCNL2011_retribuzionePosizione',
                  'Retribuzione di posizione base storica (art. 3, c. 6, CCNL 01.03.2011) (€)',
                  data.st_art3c6_CCNL2011_retribuzionePosizione,
                  'Importo lordo annuo per 13 mensilità prima del riparto in convenzione.'
                )}
                {renderSegField(
                  'st_art60c1_CCNL2024_retribuzionePosizioneClassi',
                  'Retribuzione di posizione per fascia demografica (art. 38, cc. 1–2, CCNL 23.02.2026) (€)',
                  data.st_art60c1_CCNL2024_retribuzionePosizioneClassi,
                  'Valore complessivo per classe di segreteria al netto dei differenziali incrementali in Sezione B.'
                )}

                <label className="block text-sm font-medium text-slate-900">
                  Criterio di graduazione (art. 38, c. 3, lett. a–c · non cumulabile)
                  <select
                    aria-label="Criterio di graduazione della posizione"
                    className={inputCls}
                    disabled={isClosed}
                    value={s27.graduazioneCriterio ?? 'nessuno'}
                    onChange={event =>
                      updateSeg2027({ graduazioneCriterio: event.target.value as SegretarioGraduazioneCriterio })
                    }
                  >
                    <option value="nessuno">Nessuna maggiorazione di graduazione</option>
                    <option value="lett_a">Lett. a) · Complessità organizzativa e strutture</option>
                    <option value="lett_b">Lett. b) · Rilevanza strategica e funzioni</option>
                    <option value="lett_c">Lett. c) · Specifiche situazioni di disagio</option>
                  </select>
                  <span className="mt-1 block text-xs font-normal text-slate-600">
                    Le fasce delle lettere a), b) e c) sono alternative e non cumulabili.
                  </span>
                </label>

                {renderSegField(
                  'st_art60c3_CCNL2024_maggiorazioneComplessita',
                  'Maggiorazione di posizione per criteri di graduazione / complessità (art. 38, c. 3) (€)',
                  data.st_art60c3_CCNL2024_maggiorazioneComplessita
                )}

                {render2027Field(
                  'maggiorazioneCapoluogo15',
                  'Maggiorazione Comuni capoluogo / Province (+15%, art. 38, c. 4) (€)',
                  s27.maggiorazioneCapoluogo15
                )}
                {render2027Field(
                  'maggiorazioneMetropolitana20',
                  'Maggiorazione Città metropolitane (+20%, art. 38, c. 4) (€)',
                  s27.maggiorazioneMetropolitana20
                )}
                {render2027Field(
                  'maggiorazioneUnione',
                  'Maggiorazione Unioni di Comuni / forme associative (art. 38, c. 4) (€)',
                  s27.maggiorazioneUnione
                )}
                {renderSegField(
                  'st_art60c5_CCNL2024_allineamentoDirigEQ',
                  'Allineamento / galleggiamento a dirigenza o EQ (art. 38, c. 5) (€)',
                  data.st_art60c5_CCNL2024_allineamentoDirigEQ,
                  'Rileva sempre nel limite art. 23, c. 2, anche nei Comuni fino a 3.000 abitanti (D.L. 19/2026).'
                )}
                {render2027Field(
                  'clausolaSalvaguardia',
                  'Clausola di salvaguardia (art. 60, c. 7, CCNL 16.07.2024) (€)',
                  s27.clausolaSalvaguardia
                )}
                {render2027Field(
                  'posizioneDisponibilita30gg',
                  'Quota posizione per incarico segretario in disponibilità ≥ 30 gg (art. 38, c. 6) (€)',
                  s27.posizioneDisponibilita30gg,
                  'Distinta dall’indennità di reggenza/supplenza a scavalco ex art. 62 (Sezione C).'
                )}
                {(analysis.isComuneOltre100k || (s27.indennitaDirettoreGenerale ?? 0) > 0) &&
                  render2027Field(
                    'indennitaDirettoreGenerale',
                    'Indennità di Direttore Generale (art. 44 CCNL 2001 / art. 108 TUEL) (€)',
                    s27.indennitaDirettoreGenerale,
                    'Applicabile solo nei Comuni con popolazione superiore a 100.000 abitanti.'
                  )}
              </div>
            </div>

            <div className={fund2027Panel + ' space-y-3'}>
              <h4 className="text-sm font-semibold text-slate-900">
                A.2 · Retribuzione di risultato (Art. 39 CCNL 23.02.2026 · soglie non cumulabili)
              </h4>
              {hasMultipleRisultatoFields && (
                <div role="alert" className="rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-950">
                  Sono valorizzate più fasce di risultato contemporaneamente: le percentuali dell’art. 39 sono alternative e non cumulabili. Seleziona una sola soglia per consolidare l’importo.
                </div>
              )}
              <div className="grid gap-4 md:grid-cols-2">
                <label className="block text-sm font-medium text-slate-900">
                  Soglia contrattuale applicabile
                  <select
                    aria-label="Soglia contrattuale della retribuzione di risultato"
                    className={inputCls}
                    disabled={isClosed}
                    value={activeRisultatoSoglia}
                    onChange={event => handleRisultatoSogliaChange(event.target.value as SegretarioRisultatoSoglia)}
                  >
                    <option value="10">Fino al 10% · Regola ordinaria (art. 39, c. 2)</option>
                    <option value="15">Fino al 15% · Ricorrendo i presupposti di legge (art. 39, c. 2-bis)</option>
                    <option value="20">Fino al 20% · Enti con specifica maggiorazione (art. 39, c. 2-ter)</option>
                    <option value="oltre_20_metro">Oltre il 20% · Città metropolitane allineate (art. 39, c. 2-quater)</option>
                  </select>
                  <span className="mt-1 block text-xs font-normal text-slate-600">
                    Nei Comuni ≤ 3.000 abitanti, la deroga D.L. 19/2026 copre la sola fascia ordinaria fino al 10%.
                  </span>
                </label>

                <label className="block text-sm font-medium text-slate-900">
                  Importo retribuzione di risultato prima del riparto (€)
                  <MonetaryInput
                    aria-label="Importo retribuzione di risultato (€)"
                    className={inputCls}
                    name={String(activeRisultatoField)}
                    monetaryPath={`fondoSegretarioComunaleData.${String(activeRisultatoField)}`}
                    acceptLocaleDecimal
                    placeholder="0,00"
                    disabled={isClosed}
                    value={activeRisultatoValue ?? ''}
                    onChange={event =>
                      handleRisultatoAmountChange(
                        event.target.value === '' ? undefined : Number(event.target.value)
                      )
                    }
                  />
                </label>
              </div>
            </div>
          </div>

          <SectionTotal
            label={
              isSharedMode
                ? `Subtotale Sezione A a carico dell’ente (${analysis.sharePercent.toLocaleString('it-IT')}% di ${formatCurrency(analysis.sectionAGross)})`
                : 'Subtotale Sezione A (Voci ordinariamente rilevanti)'
            }
            total={analysis.sharedSubjectEntity}
          />
        </section>

        {/* Sezione B · Voci ordinariamente escluse */}
        <section id="seg-b-2027" className={fund2027Surface} aria-label="Sezione B · Voci ordinariamente escluse">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-[#1b0e0e]">
                Sezione B · Voci ordinariamente escluse dal limite art. 23, c. 2
              </h3>
              <p className="text-xs text-slate-600">
                Include i soli differenziali contrattuali di posizione (pro-quota convenzione), gli incrementi su monte salari 2018/2021 e i compensi ex lege a imputazione diretta 100% ente.
              </p>
            </div>
            <span className={badgeEsclusa}>Esclusa dal limite</span>
          </div>

          <div className="mt-4 space-y-4">
            {/* B.1 Incrementi contrattuali di posizione + 25% convenzione */}
            <div className={fund2027Panel + ' space-y-3'}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">
                  B.1 · Incrementi contrattuali di posizione e 25% convenzioni (riparto pro-quota convenzione)
                </h4>
                <span className={badgeCondizionale}>Pro-quota convenzione</span>
              </div>
              <p className="text-xs text-slate-600">
                Inserire <strong>solo il differenziale contrattuale</strong> (non l’intera posizione). La retribuzione aggiuntiva del 25% per sedi convenzionate è esclusa dal limite art. 23, c. 2 in coerenza con le istruzioni RGS Conto Annuale (Tabella 15 dal 2021).
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                {render2027Field(
                  'incrementoPosizioneCCNL2020',
                  'Differenziale incremento posizione CCNL 17.12.2020 (art. 107, cc. 1–2) (€)',
                  s27.incrementoPosizioneCCNL2020
                )}
                {renderSegField(
                  'st_art58c1_CCNL2024_differenzialeAumento',
                  'Differenziale incremento posizione CCNL 16.07.2024 (art. 58, c. 1) (€)',
                  data.st_art58c1_CCNL2024_differenzialeAumento
                )}
                {render2027Field(
                  'effettiDisapplicazioneArt107c3',
                  'Effetti disapplicazione art. 107, c. 3 (art. 38, c. 7, CCNL 23.02.2026) (€)',
                  s27.effettiDisapplicazioneArt107c3
                )}
                {renderSegField(
                  'st_art36_CCNL2022_2024_incrementoRetribuzionePosizione',
                  'Incremento contrattuale di posizione (art. 36 CCNL 23.02.2026) (€)',
                  data.st_art36_CCNL2022_2024_incrementoRetribuzionePosizione
                )}
                <div className="md:col-span-2">
                  {renderSegField(
                    'st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni',
                    'Retribuzione aggiuntiva per sedi convenzionate · max 25% (art. 63, c. 1, CCNL 16.07.2024 · RGS Tab. 15) (€)',
                    data.st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni,
                    'Automaticamente esclusa dal limite art. 23, c. 2 dal 2027 (Tabella 15 RGS) e ripartita pro-quota convenzione.'
                  )}
                </div>
              </div>
            </div>

            {/* B.2 Calcolatore integrato su MS 2018 e 2021 (100% ente) */}
            <div className={fund2027Panel + ' space-y-3'}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">
                  B.2 · Fonti aggiuntive su Monte Salari 2018 e 2021 (imputazione diretta 100% ente)
                </h4>
                <span className={badgeEsclusa}>100% ente · Non ridotte da % convenzione</span>
              </div>
              <p className="text-xs text-slate-600">
                Calcolate sul monte salari storico di competenza dell’ente (art. 61, c. 3, CCNL 16.07.2024 · art. 40, cc. 1–2, CCNL 23.02.2026 · RGS F18J / F24K / F33T / F33U). Non vanno moltiplicate per la percentuale di convenzione attuale.
              </p>

              {(analysis.hasDuplicate080Ms2021 || analysis.hasDuplicate022Ms2021) && (
                <div role="alert" data-testid="seg-duplicate-ms2021-alert" className="rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Rilevati valori duplicati nei vecchi campi 0,80% / 0,22% MS 2021: il calcolo ne evita la doppia somma. Puoi consolidare definitivamente nei campi CCNL 2026.
                  </span>
                  <button type="button" className={btnCls} disabled={isClosed} onClick={handleConsolidateDuplicates}>
                    Consolida nel campo 2027
                  </button>
                </div>
              )}

              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded border border-slate-200 bg-white p-3 space-y-2">
                  {render2027Field(
                    'ms2018',
                    'Monte salari 2018 Segretario di competenza dell’ente (€)',
                    s27.ms2018
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                    <span>0,22% stimato: <strong>{formatCurrency(analysis.suggested022Ms2018)}</strong></span>
                    <button
                      type="button"
                      className={linkCls}
                      disabled={isClosed || !s27.ms2018}
                      onClick={() =>
                        handleChange('va_art61c3_CCNL2024_incremento022MonteSalari2018', analysis.suggested022Ms2018)
                      }
                    >
                      Applica 0,22% MS 2018
                    </button>
                  </div>
                </div>

                <div className="rounded border border-slate-200 bg-white p-3 space-y-2">
                  {render2027Field(
                    'ms2021',
                    'Monte salari 2021 Segretario di competenza dell’ente (€)',
                    s27.ms2021
                  )}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                    <span>
                      0,80%: <strong>{formatCurrency(analysis.suggested080Ms2021)}</strong>{' '}
                      <button
                        type="button"
                        className={linkCls}
                        disabled={isClosed || !s27.ms2021}
                        onClick={() =>
                          handlePatchSegretario({
                            va_art40c1_CCNL2026_incremento080MS2021: analysis.suggested080Ms2021,
                            va_art40c1_CCNL2022_2024_incremento0_80MonteSalari2021: undefined,
                          })
                        }
                      >
                        Applica 0,80%
                      </button>
                    </span>
                    <span>
                      0,22%: <strong>{formatCurrency(analysis.suggested022Ms2021)}</strong>{' '}
                      <button
                        type="button"
                        className={linkCls}
                        disabled={isClosed || !s27.ms2021}
                        onClick={() =>
                          handlePatchSegretario({
                            va_art40c2_CCNL2026_incremento022MS2021_L207: analysis.suggested022Ms2021,
                            va_art40c2_CCNL2022_2024_incremento0_22MonteSalari2021: undefined,
                          })
                        }
                      >
                        Applica 0,22%
                      </button>
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {renderSegField(
                  'va_art61c3_CCNL2024_incremento022MonteSalari2018',
                  'Incremento facoltativo fino allo 0,22% MS 2018 (art. 61, c. 3, CCNL 16.07.2024 · RGS F18J/F24K) (€)',
                  data.va_art61c3_CCNL2024_incremento022MonteSalari2018
                )}
                {renderSegField(
                  'va_art40c1_CCNL2026_incremento080MS2021',
                  'Incremento obbligatorio 0,80% MS 2021 (art. 40, c. 1, CCNL 23.02.2026 · RGS F33T) (€)',
                  data.va_art40c1_CCNL2026_incremento080MS2021 ??
                    data.va_art40c1_CCNL2022_2024_incremento0_80MonteSalari2021
                )}
                {renderSegField(
                  'va_art40c2_CCNL2026_incremento022MS2021_L207',
                  'Incremento facoltativo fino allo 0,22% MS 2021 (art. 40, c. 2, CCNL 23.02.2026 · RGS F33U) (€)',
                  data.va_art40c2_CCNL2026_incremento022MS2021_L207 ??
                    data.va_art40c2_CCNL2022_2024_incremento0_22MonteSalari2021
                )}
                {render2027Field(
                  'welfareAlternativo080',
                  'Di cui · quota dello 0,80% destinata in alternativa a welfare integrativo (art. 40, c. 1) (€)',
                  s27.welfareAlternativo080,
                  'Campo puramente informativo: costituisce destinazione alternativa e non aggiunge ulteriori risorse.'
                )}
              </div>
              {analysis.welfareExceeds080 && (
                <p role="alert" data-testid="seg-welfare-exceed-alert" className="text-xs font-semibold text-red-800">
                  La quota destinata a welfare integrativo supera lo 0,80% del monte salari 2021.
                </p>
              )}
            </div>

            {/* B.3 Compensi diretti e PNRR 5% */}
            <div className={fund2027Panel + ' space-y-3'}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">
                  B.3 · Compensi diretti dell’ente e incremento PNRR 5% (imputazione diretta 100% ente)
                </h4>
                <span className={badgeEsclusa}>100% ente</span>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {renderSegField(
                  'va_art56c1f_CCNL2024_dirittiSegreteria',
                  'Diritti di rogito / segreteria (art. 10, c. 2-bis, D.L. 90/2014 · RGS F24T) (€)',
                  data.va_art56c1f_CCNL2024_dirittiSegreteria,
                  'Imputazione al 100% all’ente presso cui maturano; esclusi dal monte salari (Corte dei conti Lombardia n. 158/2025).'
                )}
                {renderSegField(
                  'va_art21c1m_CCNL2026_incentiviFunzioniTecniche',
                  'Incentivi per funzioni tecniche (art. 45, D.Lgs. 36/2023 · art. 21, c. 1, lett. m) CCNL 23.02.2026 · RGS F24P) (€)',
                  data.va_art21c1m_CCNL2026_incentiviFunzioniTecniche,
                  'Imputazione al 100% all’ente titolare della procedura; esclusi dal limite art. 23, c. 2.'
                )}
              </div>

              <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 space-y-2">
                <p className="text-xs text-amber-950">
                  <strong>Avviso temporale PNRR 5% (art. 8, cc. 3–4, D.L. 13/2023):</strong> disciplina prevista per il periodo <strong>2023–2026</strong>, calcolata secondo la formula 5% × (Posizione base art. 107 c. 1 CCNL 2020 + Risultato). Per mantenerla nel 2027 occorre confermare l’eventuale proroga normativa.
                </p>
                <div className="grid gap-3 md:grid-cols-2 items-end">
                  {renderSegField(
                    'va_art8c3_DL13_2023_incrementoPNRR',
                    'Incremento fino al 5% per attuazione PNRR (art. 8, cc. 3–4, D.L. 13/2023) (€)',
                    data.va_art8c3_DL13_2023_incrementoPNRR
                  )}
                  <label className="flex items-start gap-2 text-xs text-slate-800 pb-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5 rounded border-slate-300 text-red-800 focus:ring-red-800"
                      disabled={isClosed}
                      checked={Boolean(s27.pnrrExtensionConfirmed)}
                      onChange={event => updateSeg2027({ pnrrExtensionConfirmed: event.target.checked })}
                    />
                    <span>Confermo espressamente che l’incremento 5% PNRR beneficia di proroga normativa applicabile al 2027</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Sezione C · Voci condizionali, coperture esterne e deroghe */}
        <section id="seg-c-2027" className={fund2027Surface} aria-label="Sezione C · Voci condizionali, coperture esterne e deroghe">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-[#1b0e0e]">
                Sezione C · Voci condizionali, coperture esterne e deroghe legislative
              </h3>
              <p className="text-xs text-slate-600">
                Indennità a scavalco selezionabile e motivata, rimborsi ministeriali/statali, altri compensi ex lege a 4 stati e deroghe D.L. 19/2026 / D.L. 44/2023.
              </p>
            </div>
            <span className={badgeCondizionale}>Qualificazione motivata</span>
          </div>

          <div className="mt-4 space-y-4">
            {/* C.1 Scavalco / reggenza */}
            <div className={fund2027Panel + ' space-y-3'}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">
                  C.1 · Indennità di reggenza o supplenza a scavalco (art. 62 CCNL 16.07.2024 · 100% ente utilizzatore)
                </h4>
                <span className={badgeCondizionale}>Selezionabile e motivata</span>
              </div>
              <p className="text-xs text-slate-600">
                Massimali contrattuali: <strong>15%</strong> per incarichi fino a 60 giorni; <strong>fino al 25%</strong> oltre 60 giorni. Grava al 100% sull’ente utilizzatore (non si ripartisce con l’eventuale convenzione di titolarità). Non concorre al Monte Salari (Corte dei conti Lombardia n. 158/2025).
              </p>
              <div className="grid gap-4 md:grid-cols-3">
                {renderSegField(
                  'st_art56c1h_CCNL2024_indennitaReggenzaSupplenza',
                  'Indennità di reggenza / supplenza a scavalco (€)',
                  data.st_art56c1h_CCNL2024_indennitaReggenzaSupplenza
                )}
                <label className="block text-sm font-medium text-slate-900">
                  Trattamento ai fini del limite art. 23, c. 2
                  <select
                    aria-label="Trattamento indennità di reggenza o supplenza"
                    className={inputCls}
                    disabled={isClosed}
                    value={analysis.scavalcoStatus}
                    onChange={event =>
                      updateSeg2027({ scavalcoStatus: event.target.value as SegretarioScavalcoStatus })
                    }
                  >
                    <option value="DA_VERIFICARE">Da verificare (computo prudenziale in bozza)</option>
                    <option value="INCLUSA">Inclusa nel limite art. 23, c. 2</option>
                    <option value="ESCLUSA">Esclusa dal limite art. 23, c. 2</option>
                  </select>
                </label>
                <label className="block text-sm font-medium text-slate-900">
                  Motivazione classificazione scavalco {(data.st_art56c1h_CCNL2024_indennitaReggenzaSupplenza ?? 0) > 0 ? '(obbligatoria)' : '(facoltativa)'}
                  <input
                    aria-label="Motivazione classificazione indennità di reggenza"
                    type="text"
                    className={inputCls}
                    disabled={isClosed}
                    placeholder="Es. Atto/parere applicato per inclusione o esclusione"
                    value={s27.scavalcoMotivation ?? ''}
                    onChange={event => updateSeg2027({ scavalcoMotivation: event.target.value })}
                  />
                </label>
              </div>
            </div>

            {/* C.2 Coperture esterne */}
            <div className={fund2027Panel + ' space-y-3'}>
              <h4 className="text-sm font-semibold text-slate-900">
                C.2 · Quote rimborsate dal Ministero dell’Interno e contributi statali PNRR
              </h4>
              <div className="grid gap-4 md:grid-cols-3">
                {render2027Field(
                  'quotaRimborsataMinistero',
                  'Quota rimborsata dal Ministero dell’Interno (art. 43, c. 2, CCNL 2001 · RGS F20M) (€)',
                  s27.quotaRimborsataMinistero,
                  'Esclusa dal limite (eterofinanziamento integrale Ministero).'
                )}
                {render2027Field(
                  'quotaEnteSuRimborsoMinistero',
                  'Eventuale quota a carico ente su incarico non rimborsata (€)',
                  s27.quotaEnteSuRimborsoMinistero,
                  'Inclusa nel limite art. 23, c. 2.'
                )}
                {render2027Field(
                  'contributoStatalePnrrPiccoliComuni',
                  'Contributo statale piccoli Comuni / PNRR (art. 31-bis, c. 5, D.L. 152/2021) (€)',
                  s27.contributoStatalePnrrPiccoliComuni,
                  'Escluso dal limite; non duplicabile con eventuale deroga D.L. 44/2023.'
                )}
              </div>
            </div>

            {/* C.3 Altri compensi ex lege */}
            <div className={fund2027Panel + ' space-y-3'}>
              <h4 className="text-sm font-semibold text-slate-900">
                C.3 · Altri compensi ex lege (art. 56, c. 1, lett. i, CCNL 16.07.2024)
              </h4>

              {(data.va_art56c1i_CCNL2024_altriCompensiLegge ?? 0) > 0 && (
                <div role="alert" data-testid="seg-legacy-altri-alert" className="rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Importo pregresso di <strong>{formatCurrency(data.va_art56c1i_CCNL2024_altriCompensiLegge)}</strong> presente nel campo generico legacy: trasferiscilo nel pannello condizionale per qualificarne il titolo e il trattamento rispetto al limite.
                  </span>
                  <button type="button" className={btnCls} disabled={isClosed} onClick={handleMigrateLegacyAltri}>
                    Sposta nelle fonti condizionali
                  </button>
                </div>
              )}

              <SegretarioConditionalPanel
                editing={editingConditional}
                disabled={isClosed}
                onCancelEdit={() => setEditingConditional(undefined)}
                onConfirm={handleConfirmConditional}
              />

              {analysis.conditionalBreakdowns.length > 0 && (
                <div className="space-y-2" data-testid="seg-conditional-list">
                  {analysis.conditionalBreakdowns.map(({ item, effectiveStatus, subject, excluded, issue }) => {
                    const spec = segretarioConditionalByCode[item.code];
                    return (
                      <div
                        key={item.id}
                        className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-800 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold text-sm text-slate-900">
                            {item.code} · {item.title || spec?.label}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={
                                effectiveStatus === 'INCLUSA'
                                  ? badgeInclusa
                                  : effectiveStatus === 'ESCLUSA'
                                    ? badgeEsclusa
                                    : effectiveStatus === 'MISTA'
                                      ? badgeCondizionale
                                      : badgeAvviso
                              }
                            >
                              {effectiveStatus}
                            </span>
                            {effectiveStatus === 'DA_VERIFICARE' && (
                              <span className={badgeAvviso}>Proposto in bozza</span>
                            )}
                            <button
                              type="button"
                              className={linkCls}
                              disabled={isClosed}
                              onClick={() => setEditingConditional(item)}
                            >
                              Modifica
                            </button>
                            <button
                              type="button"
                              className={linkCls}
                              disabled={isClosed}
                              onClick={() => handleRemoveConditional(item.id)}
                            >
                              Elimina
                            </button>
                          </div>
                        </div>
                        <p>
                          Totale: <strong>{formatCurrency(item.amount ?? 0)}</strong> · Inclusa:{' '}
                          <strong>{formatCurrency(subject)}</strong> · Esclusa:{' '}
                          <strong>{formatCurrency(excluded)}</strong> · {segretarioConditionalStatusLabels[effectiveStatus]}
                        </p>
                        {item.exclusionReference && (
                          <p className="text-slate-600">
                            <strong>Riferimento:</strong> {item.exclusionReference}
                          </p>
                        )}
                        {issue && (
                          <p role="alert" className="font-semibold text-amber-900">
                            {issue}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* C.4 Deroghe legislative D.L. 19/2026 e D.L. 44/2023 */}
            <div className={fund2027Panel + ' space-y-3'} data-testid="seg-deroghe-box">
              <h4 className="text-sm font-semibold text-slate-900">
                C.4 · Deroghe legislative al limite 2016 (D.L. 19/2026 e D.L. 44/2023)
              </h4>
              <p className="text-xs text-slate-700">
                <strong>D.L. 19/2026 (art. 3, c. 3, conv. L. 50/2026 · permanente dal 20.02.2026):</strong> nei Comuni fino a 3.000 abitanti (anche se in convenzione con popolazione complessiva superiore a 3.000 ab., per la sola quota sostenuta dal singolo Comune · Corte dei conti Umbria n. 86/2026/PAR), sono esclusi dal tetto i soli valori base della posizione (art. 58, c. 1) e la retribuzione di risultato fino al 10% (art. 61, c. 2). Restano rilevanti il galleggiamento, le maggiorazioni extra e gli incrementi non già esclusi ex art. 36.
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="block text-sm font-medium text-slate-900">
                  Regime di deroga applicato nel 2027
                  <select
                    aria-label="Regime di deroga applicato nel 2027"
                    className={inputCls}
                    disabled={isClosed}
                    value={data.segretarioDerogaMode ?? 'ordinario'}
                    onChange={event =>
                      handlePatchSegretario({ segretarioDerogaMode: event.target.value as FondoSegretarioComunaleData['segretarioDerogaMode'] })
                    }
                  >
                    <option value="ordinario">Regime ordinario (nessuna deroga D.L. 19/2026)</option>
                    <option value="dl19_2026_solo_corrente">D.L. 19/2026 · Solo corrente (Comuni ≤ 3.000 ab.)</option>
                    <option value="dl19_2026_doppia_neutralizzazione">D.L. 19/2026 · Doppia neutralizzazione (corrente + scomputo 2016)</option>
                    <option value="dl44_2023_temporanea">D.L. 44/2023, art. 3, c. 6 (validità 2023–2026 · richiede proroga sul 2027)</option>
                  </select>
                </label>

                {(data.segretarioDerogaMode === 'dl19_2026_solo_corrente' ||
                  data.segretarioDerogaMode === 'dl19_2026_doppia_neutralizzazione') &&
                  render2027Field(
                    'dl19PosizioneBaseArt58c1',
                    'Quota posizione base art. 58, c. 1 CCNL 16.07.2024 coperta dal D.L. 19/2026 (€)',
                    s27.dl19PosizioneBaseArt58c1,
                    'Facoltativo: se vuoto usa la somma dei campi base posizione al netto del galleggiamento e degli incrementi art. 36.'
                  )}
              </div>

              {data.segretarioDerogaMode === 'dl19_2026_doppia_neutralizzazione' && (
                <div className="rounded border border-slate-200 bg-white p-3 space-y-2">
                  {renderSegField(
                    'quotaSegretario2016Neutralizzabile',
                    'Quota storica 2016 del Segretario da scomputare dal limite iniziale (doppia neutralizzazione) (€)',
                    data.quotaSegretario2016Neutralizzabile,
                    'La quota viene scomputata dal limite 2016 verificato in Quadro storico 2016.'
                  )}
                  <button type="button" className={linkCls} onClick={() => openSplit('quadro-storico-2016')}>
                    Verifica in Quadro storico 2016
                  </button>
                </div>
              )}

              {data.segretarioDerogaMode === 'dl44_2023_temporanea' && (
                <div className="rounded border border-amber-300 bg-amber-50 p-3 space-y-2 text-xs text-amber-950">
                  <p>
                    <strong>Deroga temporanea scaduta al 31.12.2026:</strong> l’art. 3, c. 6, D.L. 44/2023 riguardava gli esercizi 2023–2026 per Comuni sprovvisti di segretario al 23.04.2023 (al netto del contributo statale D.L. 152/2021). Nel 2027 opera solo se confermata una proroga legislativa; per i Comuni ≤ 3.000 abitanti è ora vigente il D.L. 19/2026.
                  </p>
                  <label className="flex items-start gap-2 cursor-pointer text-slate-900">
                    <input
                      type="checkbox"
                      className="mt-0.5 rounded border-slate-300 text-red-800 focus:ring-red-800"
                      disabled={isClosed}
                      checked={Boolean(s27.dl44ExtensionConfirmed)}
                      onChange={event => updateSeg2027({ dl44ExtensionConfirmed: event.target.checked })}
                    />
                    <span>Confermo eventuale proroga normativa del D.L. 44/2023 applicabile all’esercizio 2027</span>
                  </label>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Sezione D · Raccordi inter-fondo, simulatore limite 2016 e norme non applicabili */}
        <section id="seg-d-2027" className={fund2027Surface} aria-label="Sezione D · Raccordi e simulatore limite storico">
          <details>
            <summary className="cursor-pointer text-lg font-semibold text-[#1b0e0e]">
              Sezione D · Raccordi inter-fondo, simulatore limite storico 2016 e norme non applicabili
            </summary>
            <div className="mt-4 space-y-4">
              {/* Interim dirigenziale read-only */}
              <div className={fund2027Panel + ' flex flex-wrap items-center justify-between gap-3'} data-testid="seg-interim-dirigenza-card">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Interim su posizioni dirigenziali vacanti (art. 64 CCNL 16.07.2024)
                  </h4>
                  <p className="text-xs text-slate-600">
                    La relativa retribuzione di risultato grava sul <strong>Fondo Dirigenza</strong> (anche in presenza di D.L. 19/2026) e non va sommata tra le spese del Segretario. Importo attualmente rilevato nel Fondo Dirigenza:{' '}
                    <strong data-testid="seg-interim-dirigenza-value">{formatCurrency(analysis.interimDirigenzialeFromDirigenza)}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  className={linkCls}
                  onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'fondoDirigenza')}
                >
                  Modifica in Fondo Dirigenza
                </button>
              </div>

              {/* Welfare integrativo e spese di viaggio */}
              <div className="rounded border border-slate-200 bg-white p-3 text-xs text-slate-700">
                <strong>Welfare integrativo (art. 40, c. 1) e rimborsi spese di viaggio (art. 10 CCNL 2001):</strong> il welfare rappresenta una destinazione alternativa sullo 0,80% MS 2021 (senza generare risorse ulteriori); i rimborsi spese di viaggio hanno natura restitutoria e sono estranei al trattamento accessorio e al limite art. 23, c. 2.
              </div>

              {/* Simulatore rideterminazione limite storico 2016 in convenzione */}
              <div className={fund2027Panel + ' space-y-3'} data-testid="seg-sim-limite-2016">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Simulatore di rideterminazione del limite storico 2016 in convenzione (codici SICI LEG433 · LEG436 · LEG428)
                  </h4>
                  <button type="button" className={linkCls} onClick={() => openSplit('quadro-storico-2016')}>
                    Apri Quadro storico 2016
                  </button>
                </div>
                <p className="text-xs text-slate-600">
                  Strumento di ausilio decisionale (non costituisce una nuova fonte di finanziamento): calcola la quota proporzionale del limite storico 2016 dell’ente convenzionato secondo la formula <em>L₂₀₁₆,ᵢ = A₂₀₁₆ × qᵢ</em>.
                </p>
                <div className="grid gap-4 md:grid-cols-3 items-end">
                  {render2027Field(
                    'simulatoreLimite2016Convenzione',
                    'Base storica complessiva 2016 della segreteria (LEG433) (€)',
                    s27.simulatoreLimite2016Convenzione
                  )}
                  <label className="block text-sm font-medium text-slate-900">
                    Quota convenzionale attuale dell’ente (LEG436) (%)
                    <input
                      aria-label="Quota convenzionale storica ente (%)"
                      className={inputCls}
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      disabled={isClosed}
                      placeholder="Es. 60"
                      value={s27.simulatorePercentualeEnte2016 ?? ''}
                      onChange={event => {
                        const raw = event.target.value;
                        const val = Number(raw);
                        if (raw !== '' && (val < 0 || val > 100)) return;
                        updateSeg2027({ simulatorePercentualeEnte2016: raw === '' ? undefined : val });
                      }}
                    />
                  </label>
                  <div className="rounded border border-slate-200 bg-white p-3">
                    <span className="text-xs text-slate-500 block">Quota limite 2016 risultante (LEG428)</span>
                    <strong data-testid="seg-sim-limite-2016-result" className="text-base text-slate-900">
                      {formatCurrency(analysis.simLimite2016QuotaEnte)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Norme non applicabili */}
              <div className="rounded border border-slate-200 bg-white p-3 text-xs text-slate-700 space-y-1.5">
                <p className="font-semibold text-slate-900">Norme e istituti non applicabili al Segretario Comunale:</p>
                <ul className="list-disc pl-5 space-y-1">
                  {segretarioNonApplicableNorms.map(item => (
                    <li key={item.institute}>
                      <strong>{item.institute}</strong> ({item.reference}) → {item.treatment}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </details>
        </section>

        {/* Prospetto riepilogativo 2027 e conferma integrata #risorse2027-segretario */}
        <section id="seg-prospetto-2027" className={fund2027Surface} aria-label="Prospetto riepilogativo Segretario 2027">
          <h3 className="text-lg font-semibold text-[#1b0e0e]">
            Prospetto riepilogativo Segretario Comunale 2027 e conferma per la verifica del limite
          </h3>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 flex flex-col items-center justify-center text-center">
              <span className="text-xs text-slate-500 font-medium uppercase">Totale imputato all’ente</span>
              <span data-testid="seg-kpi-entity-total" className="text-xl font-bold text-slate-800 mt-1">
                {formatCurrency(analysis.entityTotal)}
              </span>
              <span className="mt-1 text-[11px] text-slate-500">
                Convenzione {formatCurrency(analysis.sharedEntityTotal)} + Dirette {formatCurrency(analysis.directEntityTotal)}
              </span>
            </div>
            <div className="bg-red-50 p-4 rounded-lg shadow-sm border border-red-100 flex flex-col items-center justify-center text-center">
              <span className="text-xs text-red-700 font-medium uppercase">Quota rilevante Art. 23</span>
              <span data-testid="seg-kpi-subject" className="text-xl font-bold text-red-700 mt-1">
                {formatCurrency(analysis.subjectAmount)}
              </span>
              {analysis.prudentialSubject > 0 && (
                <span className="mt-1 text-[11px] text-amber-800">
                  Di cui prudenziale da verificare: {formatCurrency(analysis.prudentialSubject)}
                </span>
              )}
            </div>
            <div className="bg-emerald-50 p-4 rounded-lg shadow-sm border border-emerald-100 flex flex-col items-center justify-center text-center">
              <span className="text-xs text-emerald-700 font-medium uppercase">Quota esclusa (CCNL / legge)</span>
              <span data-testid="seg-kpi-excluded-law" className="text-xl font-bold text-emerald-700 mt-1">
                {formatCurrency(analysis.excludedCcnlLawAmount)}
              </span>
            </div>
            <div className="bg-sky-50 p-4 rounded-lg shadow-sm border border-sky-100 flex flex-col items-center justify-center text-center">
              <span className="text-xs text-sky-800 font-medium uppercase">Quota esclusa D.L. 19/2026 / deroga</span>
              <span data-testid="seg-kpi-deroga" className="text-xl font-bold text-sky-900 mt-1">
                {formatCurrency(analysis.derogaExcludedAmount)}
              </span>
            </div>
          </div>

          {analysis.warnings.length > 0 && (
            <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-950 space-y-1">
              {analysis.warnings.map(warn => (
                <p key={warn}>{warn}</p>
              ))}
            </div>
          )}

          {analysis.validationIssues.length > 0 && (
            <div className="mt-3">
              <StatusAlert
                variant="error"
                data-testid="seg-validation-issues"
                title="Rilievi aperti (la riga Segretario resta «Proposto in bozza»)"
              >
                <ul className="list-disc pl-5 space-y-0.5 text-xs">
                  {analysis.validationIssues.map((issue, idx) => (
                    <li key={`${issue}-${idx}`}>{issue}</li>
                  ))}
                </ul>
              </StatusAlert>
            </div>
          )}

          <section
            id="risorse2027-segretario"
            tabIndex={-1}
            className={'mt-4 scroll-mt-36 space-y-3 ' + fund2027Panel}
            aria-label="Conferma del Segretario Comunale per la verifica del limite art. 23, c. 2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-base font-semibold text-slate-900">
                Conferma del Segretario Comunale per la verifica del limite art. 23, c. 2
              </h4>
              <div className="flex flex-wrap items-center gap-2">
                <span className={segEvidence.confirmed === true ? badgeEsclusa : badgeAvviso}>
                  {segEvidence.confirmed === true ? 'Confermato' : 'Da confermare'}
                </span>
                {segEvidence.forecast === true && <span className={badgeCondizionale}>Previsionale</span>}
              </div>
            </div>
            <p className="text-xs text-slate-700">
              Questa conferma non modifica gli importi: attesta il riscontro sugli atti delle voci del Segretario Comunale (compresi gli eventuali zeri) ai fini del Quadro risorse 2027.
            </p>
            <fieldset disabled={isClosed} className="space-y-3">
              <div className="space-y-2 text-sm text-slate-800">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-1 rounded border-slate-300 text-red-800 focus:ring-red-800"
                    checked={segEvidence.confirmed === true}
                    onChange={event => editSegEvidence({ confirmed: event.target.checked })}
                  />
                  <span>Ho verificato sugli atti le quote indicate, compresi gli eventuali zeri</span>
                </label>
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-1 rounded border-slate-300 text-red-800 focus:ring-red-800"
                    checked={segEvidence.forecast === true}
                    onChange={event => editSegEvidence({ forecast: event.target.checked })}
                  />
                  <span>Importi previsionali, da verificare a consuntivo</span>
                </label>
              </div>

              <div className="pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                    checked={showDocSources}
                    onChange={event => setDocSourcesOpen(event.target.checked)}
                  />
                  <span>Vuoi introdurre i riferimenti documentali e note del Segretario?</span>
                  <span className="text-slate-400">(facoltativo)</span>
                </label>
                {showDocSources && (
                  <div className="mt-2 grid gap-3 rounded-lg border border-slate-200 bg-white p-3 md:grid-cols-2">
                    <DocumentReference2027
                      label="Atto e riferimento · Segretario comunale"
                      value={segEvidence.source}
                      onChange={source => editSegEvidence({ source })}
                    />
                    <label className="block text-sm font-medium text-slate-900">
                      Note o precisazioni · Segretario comunale
                      <textarea
                        className={inputCls}
                        placeholder="Facoltativo"
                        value={segEvidence.reason ?? ''}
                        onChange={event => editSegEvidence({ reason: event.target.value })}
                      />
                    </label>
                  </div>
                )}
              </div>
            </fieldset>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                className={linkCls}
                onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti')}
              >
                Torna al quadro delle risorse 2027
              </button>
              <button type="button" className={linkCls} onClick={openComparisonOverview}>
                Torna alla verifica complessiva
              </button>
            </div>
          </section>
        </section>

        <div className="fixed bottom-0 left-0 lg:left-16 right-0 p-4 bg-[#fcf8f8]/80 backdrop-blur-sm border-t border-t-[#f3e7e8] shadow-[0_-4px_10px_rgba(0,0,0,0.05)] z-20">
          <div className="max-w-[960px] mx-auto flex flex-wrap justify-between items-center gap-x-3 md:pl-52 xl:pl-24 2xl:pl-0">
            <span className="text-lg font-bold text-[#1b0e0e]">
              {isSharedMode ? 'Quota Segretario a carico dell’ente:' : 'TOTALE RISORSE SEGRETARIO:'}
            </span>
            <span className="whitespace-nowrap text-2xl font-bold text-[#ea2832]">
              {formatCurrency(analysis.entityTotal)}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // ===================== RAMO LEGACY <= 2026 (INVARIATO) =====================
  const sommaRisorseStabili =
    (data.st_art3c6_CCNL2011_retribuzionePosizione || 0) +
    (data.st_art58c1_CCNL2024_differenzialeAumento || 0) +
    (data.st_art60c1_CCNL2024_retribuzionePosizioneClassi || 0) +
    (data.st_art60c3_CCNL2024_maggiorazioneComplessita || 0) +
    (data.st_art60c5_CCNL2024_allineamentoDirigEQ || 0) +
    (data.st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni || 0) +
    (data.st_art56c1h_CCNL2024_indennitaReggenzaSupplenza || 0) +
    (data.st_art36_CCNL2022_2024_incrementoRetribuzionePosizione || 0);

  const sommaRisorseVariabili =
    (data.va_art56c1f_CCNL2024_dirittiSegreteria || 0) +
    (data.va_art56c1i_CCNL2024_altriCompensiLegge || 0) +
    (data.va_art8c3_DL13_2023_incrementoPNRR || 0) +
    (data.va_art61c2_CCNL2024_retribuzioneRisultato10 || 0) +
    (data.va_art61c2bis_CCNL2024_retribuzioneRisultato15 || 0) +
    (data.va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane || 0) +
    (data.va_art61c3_CCNL2024_incremento022MonteSalari2018 || 0) +
    (data.va_art40c1_CCNL2022_2024_incremento0_80MonteSalari2021 || 0) +
    (data.va_art40c2_CCNL2022_2024_incremento0_22MonteSalari2021 || 0) +
    (data.va_art40c1_CCNL2026_incremento080MS2021 || 0) +
    (data.va_art40c2_CCNL2026_incremento022MS2021_L207 || 0) +
    (data.va_art21c1m_CCNL2026_incentiviFunzioniTecniche || 0);

  const totaleRisorse = sommaRisorseStabili + sommaRisorseVariabili;
  const percentualeCopertura =
    data.fin_percentualeCoperturaPostoSegretario === undefined ? 100 : data.fin_percentualeCoperturaPostoSegretario;
  const entityType =
    state.fundData.annualData.entityClassification?.entityType ??
    mapLegacyTipologiaEnteToArt33EntityType(state.fundData.annualData.tipologiaEnte);
  const itemsRilevantiPerLimite: (keyof FondoSegretarioComunaleData)[] = [
    'st_art3c6_CCNL2011_retribuzionePosizione',
    'st_art60c1_CCNL2024_retribuzionePosizioneClassi',
    'st_art60c3_CCNL2024_maggiorazioneComplessita',
    'st_art60c5_CCNL2024_allineamentoDirigEQ',
    'st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni',
    'va_art61c2_CCNL2024_retribuzioneRisultato10',
    'va_art61c2bis_CCNL2024_retribuzioneRisultato15',
    'va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane',
  ];
  const sommaBaseRisorseRilevantiLimite = itemsRilevantiPerLimite.reduce((sum, key) => {
    return sum + ((data as any)[key] || 0);
  }, 0);

  const isPiccoloComune =
    entityType === 'COMUNE' &&
    state.fundData.annualData.numeroAbitanti !== undefined &&
    state.fundData.annualData.numeroAbitanti > 0 &&
    state.fundData.annualData.numeroAbitanti <= 3000;

  const baseSegEsclusoDL19 =
    (data.st_art3c6_CCNL2011_retribuzionePosizione || 0) +
    (data.st_art60c1_CCNL2024_retribuzionePosizioneClassi || 0) +
    (data.va_art61c2_CCNL2024_retribuzioneRisultato10 || 0);
  const derogaDL19Attiva =
    isPiccoloComune &&
    (data.segretarioDerogaMode === 'dl19_2026_solo_corrente' ||
      data.segretarioDerogaMode === 'dl19_2026_doppia_neutralizzazione');
  const quotaEsclusaDL19 = derogaDL19Attiva
    ? FinancialMath.multiplyExact(baseSegEsclusoDL19, percentualeCopertura / 100)
    : 0;

  const totaleRisorseRilevantiLimiteCalcolato = Math.max(
    0,
    FinancialMath.subtractExact(
      FinancialMath.multiplyExact(sommaBaseRisorseRilevantiLimite, percentualeCopertura / 100),
      quotaEsclusaDL19
    )
  );

  if (!normativeData) {
    return <div className="p-4 text-center">Caricamento dati normativi...</div>;
  }

  const { riferimenti_normativi: norme } = normativeData;

  const totaleRisorseEffettivamenteDisponibili = totaleRisorse * (percentualeCopertura / 100);
  const totaleRisorseEscluseDalLimite = totaleRisorseEffettivamenteDisponibili - totaleRisorseRilevantiLimiteCalcolato;
  const infoTotaleRisorseRilevantiLimite = `Calcolato come: (Somma voci rilevanti per Art. 23 c.2) * (% Copertura Segretario)${
    derogaDL19Attiva ? ' al netto della quota esclusa ex D.L. 19/2026' : ''
  }. Valore base: ${
    TEXTS_UI.notApplicable ===
    sommaBaseRisorseRilevantiLimite.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      ? 'N/D'
      : '€ ' +
        sommaBaseRisorseRilevantiLimite.toLocaleString('it-IT', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
  }.`;

  const handleDerogaModeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    if (isClosed) return;
    dispatch({
      type: 'UPDATE_FONDO_SEGRETARIO_COMUNALE_DATA',
      payload: { segretarioDerogaMode: e.target.value as any },
    });
  };

  const handleQuota2016Change = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isClosed) return;
    const val = e.target.value === '' ? undefined : Number(e.target.value);
    dispatch({
      type: 'UPDATE_FONDO_SEGRETARIO_COMUNALE_DATA',
      payload: { quotaSegretario2016Neutralizzabile: val },
    });
  };

  return (
    <div className="space-y-8 pb-20">
      <h2 className="text-[#1b0e0e] tracking-light text-2xl sm:text-[30px] font-bold leading-tight">
        Risorse Segretario Comunale
      </h2>

      {isClosed && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl flex items-center gap-3 text-amber-900 text-sm font-medium shadow-sm">
          <span className="text-xl">🔒</span>
          <div>
            <strong>Annualità Chiusa (Sola Lettura):</strong> Questo esercizio è stato definitivamente chiuso. Tutte le modifiche sono disabilitate per garantire l'immutabilità dei dati storici.
          </div>
        </div>
      )}

      <Card title="RISORSE STABILI" className="mb-6" isCollapsible={true} defaultCollapsed={false}>
        <FundingItem<FondoSegretarioComunaleData>
          id="st_art3c6_CCNL2011_retribuzionePosizione"
          description={positionDescription}
          riferimentoNormativo={norme.ccnl_seg_01032011_art3c6 as string}
          value={data.st_art3c6_CCNL2011_retribuzionePosizione}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="st_art58c1_CCNL2024_differenzialeAumento"
          description="Con decorrenza dal 1° gennaio 2021, i valori complessivi annui lordi, per tredici mensilità, della retribuzione di posizione dei segretari comunali e provinciali, di cui all’art. 107, comma 1 del CCNL del 17.12.2020 sono rideterminati come indicato nella seguente tabella (riportare il solo differenziale di aumento rispetto il CCNL precedente che non rileva ai fini del limite)"
          riferimentoNormativo={norme.ccnl_seg_16072024_art58c1 as string}
          value={data.st_art58c1_CCNL2024_differenzialeAumento}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="st_art60c1_CCNL2024_retribuzionePosizioneClassi"
          description="La retribuzione di posizione è erogata, in base alle classi demografiche degli enti, entro i seguenti valori minimi e massimi complessivi annui lordi per tredici mensilità."
          riferimentoNormativo={norme.ccnl_seg_16072024_art60c1 as string}
          value={data.st_art60c1_CCNL2024_retribuzionePosizioneClassi}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="st_art60c3_CCNL2024_maggiorazioneComplessita"
          description="Nei comuni capoluogo, nelle province e nelle città metropolitane la soglia massima della retribuzione di posizione di cui al comma 1 può essere autonomamente rideterminata, per tener conto dell’esercizio delle funzioni in presenza di strutture complesse, in misura non superiore al 15%, ove sussista la relativa capacità di bilancio e nel rispetto dell’art. 23, comma 2 del D. Lgs. n. 75/2017."
          riferimentoNormativo={norme.ccnl_seg_16072024_art60c3 as string}
          value={data.st_art60c3_CCNL2024_maggiorazioneComplessita}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="st_art60c5_CCNL2024_allineamentoDirigEQ"
          description="Gli enti assicurano, altresì, che nel complessivo rispetto dell’art. 23 comma 2 del D. Lgs. 75/2017 la retribuzione di posizione non sia inferiore a quella stabilita nell’Ente per l’incarico dirigenziale più elevato in essere o, in assenza di dirigenti, a quella più elevata, stabilita nell’Ente, per il personale con incarico di elevata qualificazione."
          riferimentoNormativo={norme.ccnl_seg_16072024_art60c5 as string}
          value={data.st_art60c5_CCNL2024_allineamentoDirigEQ}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni"
          description="La struttura della retribuzione dei segretari comunali e provinciali si compone delle seguenti voci: g) retribuzione aggiuntiva per sedi convenzionate, ove spettante (rileva pro-quota ai fini del limite ex art. 23, c. 2, D.Lgs. 75/2017, anche in presenza della deroga D.L. 19/2026)."
          riferimentoNormativo={norme.ccnl_seg_16072024_art56c1g as string}
          value={data.st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="st_art56c1h_CCNL2024_indennitaReggenzaSupplenza"
          description="La struttura della retribuzione dei segretari comunali e provinciali si compone delle seguenti voci: h) indennità di reggenza o supplenza ove spettante, per gli incarichi di cui all’art. 62 (risorse che non rilevano sul limite del salario accessorio)."
          riferimentoNormativo={norme.ccnl_seg_16072024_art56c1h as string}
          value={data.st_art56c1h_CCNL2024_indennitaReggenzaSupplenza}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="st_art36_CCNL2022_2024_incrementoRetribuzionePosizione"
          description="Incremento della retribuzione di posizione in funzione delle classi. La quota incrementale contrattuale NON rileva ai fini del limite ex art. 23 c.2 mentre la parte pregressa vi rientra."
          riferimentoNormativo={RIF_CCNL_SEG_2022_2024_ART36}
          value={data.st_art36_CCNL2022_2024_incrementoRetribuzionePosizione}
          onChange={handleChange}
          disabled={isClosed}
        />
        <SectionTotal label="SOMMA RISORSE STABILI" total={sommaRisorseStabili} />
      </Card>

      <Card title="RISORSE VARIABILI" className="mb-6" isCollapsible={true} defaultCollapsed={true}>
        <FundingItem<FondoSegretarioComunaleData>
          id="va_art56c1f_CCNL2024_dirittiSegreteria"
          description="La struttura della retribuzione dei segretari comunali e provinciali si compone delle seguenti voci: f) diritti di segreteria, ove spettanti in base alle vigenti disposizioni di legge in materia (risorse che non rilevano sul limite del salario accessorio)."
          riferimentoNormativo={norme.ccnl_seg_16072024_art56c1f as string}
          value={data.va_art56c1f_CCNL2024_dirittiSegreteria}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="va_art56c1i_CCNL2024_altriCompensiLegge"
          description="La struttura della retribuzione dei segretari comunali e provinciali si compone delle seguenti voci: i) altri compensi previsti da norme di legge (risorse che non rilevano sul limite del salario accessorio)."
          riferimentoNormativo={norme.ccnl_seg_16072024_art56c1i as string}
          value={data.va_art56c1i_CCNL2024_altriCompensiLegge}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="va_art8c3_DL13_2023_incrementoPNRR"
          description="Per i segretari comunali e provinciali, la medesima facoltà di incremento percentuale (in misura non superiore al 5 per cento) del trattamento accessorio oltre il limite di cui all'articolo 23, comma 2, del decreto legislativo 25 maggio 2017, n. 75, è calcolata sui valori della retribuzione di posizione, spettanti in base all'ente di titolarità, come definiti dal comma 1 dell'articolo 107 del contratto collettivo nazionale di lavoro relativo al personale dell'area delle funzioni locali, sottoscritto in data 17 dicembre 2020, nonché sul valore della retribuzione di risultato come risultante dai contratti collettivi vigenti."
          riferimentoNormativo={norme.art8_dl13_2023 as string}
          value={data.va_art8c3_DL13_2023_incrementoPNRR}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="va_art61c2_CCNL2024_retribuzioneRisultato10"
          description="Gli enti destinano a tale compenso (retribuzione di risultato), con risorse a carico dei rispettivi bilanci e nei limiti della propria capacità di spesa un importo non superiore al 10% del monte salari erogato (Ordinariamente RILEVANTE nel limite dell'art. 23 c. 2)."
          riferimentoNormativo={RIF_CCNL_SEG_2022_2024_ART39}
          value={data.va_art61c2_CCNL2024_retribuzioneRisultato10}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="va_art61c2bis_CCNL2024_retribuzioneRisultato15"
          description="Gli enti possono elevare fino al 15% il limite percentuale per retribuzione di risultato in casi di seguito indicati (es. enti con dirigenza). Tali somme sono RILEVANTI per il rispetto dell'art. 23, comma 2."
          riferimentoNormativo={RIF_CCNL_SEG_2022_2024_ART39}
          value={data.va_art61c2bis_CCNL2024_retribuzioneRisultato15}
          onChange={handleChange}
          disabled={isClosed}
        />
        <p className="mt-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600">
          Incarichi ad interim su posizioni dirigenziali vacanti: la relativa retribuzione di risultato finanziata a carico del Fondo dirigenti non va inserita qui tra le voci rilevanti del Segretario, ma nella voce dedicata della scheda Fondo Dirigenza (Art. 64, c. 1, CCNL 16.07.2024).
        </p>
        <FundingItem<FondoSegretarioComunaleData>
          id="va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane"
          description="I limiti stabiliti possono essere superati negli enti metropolitani per allineamento rispetto alle retribuzioni dirigenziali (RILEVANTE per rispetto dell'art. 23, comma 2 del D. Lgs. 75/2017)."
          riferimentoNormativo={RIF_CCNL_SEG_2022_2024_ART39}
          value={data.va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="va_art61c3_CCNL2024_incremento022MonteSalari2018"
          description="Facoltà di ulteriore incremento fino allo 0,22% MS 2018 (NON rileva ex Legge bilancio 2022)."
          riferimentoNormativo={`${norme.ccnl_seg_16072024_art61c3}`}
          value={data.va_art61c3_CCNL2024_incremento022MonteSalari2018}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="va_art40c1_CCNL2022_2024_incremento0_80MonteSalari2021"
          description="Incremento annuo di risorse destinate alla retribuzione di risultato pari allo 0,80% del monte salari 2021 dei segretari. Ai sensi della Dichiarazione congiunta n. 2, NON rileva ai fini del limite art. 23 c.2."
          riferimentoNormativo={RIF_CCNL_SEG_2022_2024_ART40C1}
          value={data.va_art40c1_CCNL2022_2024_incremento0_80MonteSalari2021}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="va_art40c2_CCNL2022_2024_incremento0_22MonteSalari2021"
          description="Ulteriore incremento per retribuzione di risultato nel limite dello 0,22% del monte salari 2021 riferito ai segretari. Qualificato espressamente come oltre il limite (NON rileva)."
          riferimentoNormativo={RIF_CCNL_SEG_2022_2024_ART40C2}
          value={data.va_art40c2_CCNL2022_2024_incremento0_22MonteSalari2021}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="va_art40c1_CCNL2026_incremento080MS2021"
          description="Incremento 0,80% MS 2021 (Art. 40 c. 1 CCNL 23.02.2026, destinabile a welfare, NON rileva ai fini del limite)"
          riferimentoNormativo="Art. 40 c. 1 CCNL 23.02.2026"
          value={data.va_art40c1_CCNL2026_incremento080MS2021}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="va_art40c2_CCNL2026_incremento022MS2021_L207"
          description="Ulteriore incremento 0,22% MS 2021 da Legge Bilancio 2025 (Art. 40 c. 2 CCNL 23.02.2026, NON rileva ai fini del limite)"
          riferimentoNormativo="Art. 40 c. 2 CCNL 23.02.2026"
          value={data.va_art40c2_CCNL2026_incremento022MS2021_L207}
          onChange={handleChange}
          disabled={isClosed}
        />
        <FundingItem<FondoSegretarioComunaleData>
          id="va_art21c1m_CCNL2026_incentiviFunzioniTecniche"
          description="Incentivi per lo svolgimento di funzioni tecniche (NON rileva ai fini del limite)"
          riferimentoNormativo="Art. 21 c. 1 lett m) CCNL 23.02.2026"
          value={data.va_art21c1m_CCNL2026_incentiviFunzioniTecniche}
          onChange={handleChange}
          disabled={isClosed}
        />
        <SectionTotal label="SOMMA RISORSE VARIABILI" total={sommaRisorseVariabili} />
      </Card>

      {isPiccoloComune && (
        <Card title="DEROGA PICCOLI COMUNI D.L. 19/2026" className="mb-6">
          <div className="p-4 space-y-4">
            <p className="text-sm text-[#5f5252]">
              Ai sensi dell’art. 3, comma 3, del D.L. n. 19/2026 (conv. in L. n. 50/2026), i Comuni con popolazione fino a 3.000 abitanti possono escludere dal limite ex Art. 23 c. 2 la spesa per il trattamento accessorio del Segretario Comunale, limitatamente alle voci tassative di posizione base (art. 3 c. 6 / art. 60 c. 1) e risultato (10%, art. 61 c. 2). Continuano invece a rilevare il galleggiamento e la retribuzione aggiuntiva di convenzione.
            </p>

            <Select
              id="segretarioDerogaMode"
              label="Modalità Applicazione Deroga"
              value={data.segretarioDerogaMode || 'ordinario'}
              onChange={handleDerogaModeChange}
              disabled={isClosed}
              options={[
                { value: 'ordinario', label: 'Ordinario (Nessuna deroga / Rilevante)' },
                { value: 'dl19_2026_solo_corrente', label: 'Solo Corrente (Esclusione spesa corrente)' },
                {
                  value: 'dl19_2026_doppia_neutralizzazione',
                  label: 'Doppia Neutralizzazione (Esclusione corrente + Scomputo storico 2016)',
                },
              ]}
            />

            {data.segretarioDerogaMode === 'dl19_2026_doppia_neutralizzazione' && (
              <Input
                monetaryPath="quotaSegretario2016Neutralizzabile"
                id="quotaSegretario2016Neutralizzabile"
                label="Quota Storica 2016 da Neutralizzare (Euro)"
                type="number"
                value={data.quotaSegretario2016Neutralizzabile ?? ''}
                onChange={handleQuota2016Change}
                disabled={isClosed}
                placeholder="Inserire quota 2016 storica per le sole voci escluse"
                inputInfo="Specificare l'importo storico del 2016 relativo alla retribuzione di posizione e risultato del Segretario da sottrarre dal limite 2016 complessivo dell'ente."
              />
            )}
          </div>
        </Card>
      )}

      <Card title="RIEPILOGO E ADEGUAMENTI FINALI" className="mb-6" isCollapsible={true} defaultCollapsed={true}>
        <FundingItem<FondoSegretarioComunaleData>
          id="fin_totaleRisorseRilevantiLimite"
          description="Totale risorse che rilevano ai fini del limite del salario accessorio"
          riferimentoNormativo="Calcolato automaticamente sulla base delle voci rilevanti e della % di copertura."
          value={totaleRisorseRilevantiLimiteCalcolato}
          onChange={handleChange}
          disabled={true}
          inputInfo={infoTotaleRisorseRilevantiLimite}
        />
        <SectionTotal label="TOTALE RISORSE (Stabili + Variabili)" total={totaleRisorse} />
        <FundingItem<FondoSegretarioComunaleData>
          id="fin_percentualeCoperturaPostoSegretario"
          description="Percentuale di copertura del posto di Segretario a carico dell'Ente nell'anno di riferimento"
          riferimentoNormativo="Es. 100% se interamente a carico, 50% se condiviso con altro ente, ecc."
          value={data.fin_percentualeCoperturaPostoSegretario}
          onChange={handleChange}
          isPercentage={true}
          disabled={isClosed}
        />
        <div className="mt-8 pt-4 border-t-2 border-[#d1c0c1] flex justify-between items-center text-sm">
          <span className="font-medium text-gray-700">Delle quali Escluse dal Limite (Art. 23 c.2):</span>
          <span className="font-bold text-[#ea2832] pr-2">{formatCurrency(totaleRisorseEscluseDalLimite)}</span>
        </div>
      </Card>

      <div className="fixed bottom-0 left-0 lg:left-16 right-0 p-4 bg-[#fcf8f8]/80 backdrop-blur-sm border-t border-t-[#f3e7e8] shadow-[0_-4px_10px_rgba(0,0,0,0.05)] z-20">
        <div className="max-w-[960px] mx-auto flex flex-wrap justify-between items-center gap-x-3 md:pl-52 xl:pl-24 2xl:pl-0">
          <span className="text-lg font-bold text-[#1b0e0e]">TOTALE RISORSE DISPONIBILI:</span>
          <span className="whitespace-nowrap text-2xl font-bold text-[#ea2832]">
            {formatCurrency(totaleRisorseEffettivamenteDisponibili)}
          </span>
        </div>
      </div>
    </div>
  );
};
