import { fundMessage } from '../domain/fundMessages';
// pages/FondoElevateQualificazioniPage.tsx
import React, { useEffect, useRef, useState } from 'react';
import { eqWith2027Splits, resolveSplit2027 } from '../logic/calculation/constitution2027';
import { resolveEq2027Analysis } from '../logic/calculation/eq2027';
import { focusArt23Source, returnToArt23 } from '../components/art23Navigation';
import { NavigationScope } from '../domain';
import type { Current2027Evidence } from '../domain/current2027';
import type { ResolvedCcnlRecovery } from '../domain/ccnlRecovery';
import { ENTITY_TYPE_LABELS } from '../features/wizard2026/excel/wizard2026ExcelSchema';
import { mapLegacyTipologiaEnteToArt33EntityType } from '../logic/shared/art33ApplicationPolicy';
import { useAppContext } from '../contexts/AppContext.tsx';
import { FondoElevateQualificazioniData } from '../types.ts';
import { Card } from '../components/shared/Card.tsx';
import { StatusAlert } from '../components/shared/StatusAlert';
import { MonetaryInput } from '../components/shared/MonetaryInput.tsx';
import { Current2027EvidenceFields } from '../components/Current2027Section';
import { DocumentReference2027 } from '../components/DocumentReference2027.tsx';
import {
  fund2027Input,
  fund2027LinkBtn,
  fund2027Panel,
  fund2027Surface,
} from '../components/fund2027Appearance';
import { RIF_DELIBERA_ENTE, RIF_CCNL_2022_2024_INC_022_EQ } from '../constants.ts';
import { FundingItem } from '../components/shared/FundingItem.tsx';
import { useNormativeData } from '../hooks/useNormativeData.ts';
import FinancialMath from '../utils/financialMath.ts';
import { formatCurrency } from '../utils/formatters.ts';

const SectionTotal: React.FC<{ label: string; total?: number; className?: string }> = ({ label, total, className = '' }) => {
  return (
    <div className={`mt-4 pt-3.5 border-t border-slate-200 ${className}`}>
      <div className="flex justify-between items-center gap-3">
        <span className="text-[14px] font-semibold text-slate-900">{label}</span>
        <span className="text-lg font-bold text-slate-900 fp-tabular">
          {formatCurrency(total)}
        </span>
      </div>
    </div>
  );
};

const inputCls = fund2027Input;
const linkCls = fund2027LinkBtn;
const badgeSubject = 'inline-block rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-xs font-semibold text-[#991B1B]';
const badgeExcluded = 'inline-block rounded-[6px] border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-900';
const badgeCut = 'inline-block rounded-[6px] border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900';
const badgeInfo = 'inline-block rounded-[6px] border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-900';

const eq2027NavItems = [
  { id: 'eq-soggette-2027', label: 'Soggette al limite' },
  { id: 'eq-escluse-2027', label: 'Escluse dal limite' },
  { id: 'eq-decurtazione-2027', label: 'Decurtazione' },
  { id: 'eq-destinazione-2027', label: 'Destinazione e 15%' },
  { id: 'eq-rapporti-frd-2027', label: 'Rapporti con FRD' },
  { id: 'eq-prospetto-2027', label: 'Prospetto e conferma' },
] as const;

export const FondoElevateQualificazioniPage: React.FC = () => {
  const { state, dispatch, performLocalCalculation, setScopeAndTab } = useAppContext();
  const isClosed = state.fundData?.metadata?.snapshotStatus === 'CLOSED';
  const { data: normativeData } = useNormativeData();
  const [activeNavId, setActiveNavId] = useState<string>('eq-soggette-2027');
  const [docSourcesOpen, setDocSourcesOpen] = useState(false);

  const annualData = state.fundData.annualData;
  const is2027 = state.currentYear === 2027;
  const guided = is2027 && !!annualData.costituzione2027;
  const split2018 = guided ? resolveSplit2027(annualData, 2018) : undefined;
  const split2021 = guided ? resolveSplit2027(annualData, 2021) : undefined;
  const rawEq = state.fundData.fondoElevateQualificazioniData || {};
  const data = eqWith2027Splits(annualData, rawEq);

  const openSplit = (id: string) => {
    if (state.hydratedSnapshotKey) {
      returnToArt23(state.hydratedSnapshotKey, id);
    }
    void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
  };

  const localCalculation = useRef(performLocalCalculation);
  useEffect(() => { localCalculation.current = performLocalCalculation; }, [performLocalCalculation]);
  // Only leaving the page refreshes the projection. A changing callback identity
  // during a calculation must not trigger another cleanup/calculation cycle.
  useEffect(() => () => { void localCalculation.current(); }, []);

  if (!normativeData) return null;

  const { riferimenti_normativi: norme } = normativeData;

  const handleChange = (field: keyof FondoElevateQualificazioniData, value?: number) => {
    if (isClosed) return;
    dispatch({ type: 'UPDATE_FONDO_ELEVATE_QUALIFICAZIONI_DATA', payload: { [field]: value } });
  };

  const handleMultiPatch = (patch: Partial<FondoElevateQualificazioniData>) => {
    if (isClosed) return;
    dispatch({ type: 'UPDATE_FONDO_ELEVATE_QUALIFICAZIONI_DATA', payload: patch });
  };

  if (is2027) {
    const recoveryEq = FinancialMath.sumAll(
      ...(state.calculationResult?.canonicalFund?.entries ?? [])
        .filter(e => e.source === 'RECOVERY')
        .map(e => e.provenance as ResolvedCcnlRecovery)
        .filter(r => r.status === 'VALID' && r.route !== 'BOUND_RESIDUAL_CARRY' && !r.instruction.eqPerformanceClauseSource?.trim())
        .map(r => r.recoveryEqAmount ?? 0)
    );
    const analysis = resolveEq2027Analysis(
      annualData,
      rawEq,
      state.fundData.fondoAccessorioDipendenteData || {},
      recoveryEq
    );
    const entityType =
      annualData.entityClassification?.entityType ??
      mapLegacyTipologiaEnteToArt33EntityType(annualData.tipologiaEnte);
    const entityLabel = entityType ? ENTITY_TYPE_LABELS[entityType] ?? entityType : 'Tipologia da acquisire';
    const hasDirigenza = annualData.hasDirigenza;
    const review = annualData.quadroRisorse2027 ?? {};
    const eqEvidence: Current2027Evidence = review.evidence?.eq ?? {};
    const hasDocValues = Boolean(eqEvidence.source?.trim() || eqEvidence.reason?.trim());
    const showDocSources = docSourcesOpen || hasDocValues;
    const editEqEvidence = (patch: Partial<Current2027Evidence>) => {
      if (isClosed) return;
      dispatch({
        type: 'UPDATE_ANNUAL_DATA',
        payload: {
          quadroRisorse2027: {
            ...review,
            evidence: {
              ...review.evidence,
              eq: { ...eqEvidence, ...patch },
            },
          },
        },
      });
    };

    const moneyOrMissing = (val?: number | null) => (val == null ? 'Da acquisire' : formatCurrency(val));
    const renderAmountField = (
      field: keyof FondoElevateQualificazioniData,
      label: string,
      value: number | undefined,
      disabled = isClosed
    ) => {
      const id = `eq-2027-${String(field)}`;
      return (
        <div>
          <label htmlFor={id} className="block text-sm font-medium text-[#1b0e0e]">
            {label}
          </label>
          <MonetaryInput
            id={id}
            name={String(field)}
            className={inputCls}
            monetaryPath={`fondoElevateQualificazioniData.${String(field)}`}
            acceptLocaleDecimal
            placeholder="Da acquisire"
            disabled={disabled}
            value={value ?? ''}
            onChange={event =>
              handleChange(field, event.target.value === '' ? undefined : Number(event.target.value))
            }
          />
        </div>
      );
    };

    return (
      <div className="space-y-4 pb-12">
        <div className="rounded-[8px] border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
          <strong className="text-slate-800">CCNL 28.10.2026 (artt. 5, 7, 19–23 e 37)</strong> · Disciplina economica 2027 delle risorse Elevate Qualificazioni (EQ) e raccordi con il Fondo del personale dipendente (FRD).
        </div>

        {/* Barra di navigazione rapida EQ 2027 */}
        <nav
          aria-label="Navigazione rapida sezioni Fondo EQ 2027"
          data-fund-sticky-chrome="true"
          className="sticky top-0 z-20 rounded-[8px] border border-slate-200 bg-white px-3 py-2"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
              Sezioni:
            </span>
            {eq2027NavItems.map(item => (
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

        {isClosed && (
          <StatusAlert variant="warning" title="Annualità chiusa (sola lettura)">
            Questo esercizio è stato definitivamente chiuso. Tutte le modifiche sono disabilitate per garantire l’immutabilità dei dati storici.
          </StatusAlert>
        )}

        {/* Contesto ente in sola lettura */}
        <section className={fund2027Surface} aria-label="Contesto ente per Fondo EQ 2027">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#1b0e0e]">
                Contesto dell’ente (da Dati dell’ente · sola lettura)
              </h3>
              <p className="text-xs text-[#5f5252]">
                {annualData.denominazioneEnte || state.currentEntity?.name || 'Ente'} · Esercizio 2027 ·{' '}
                <strong>{entityLabel}</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={hasDirigenza === true ? badgeInfo : hasDirigenza === false ? badgeExcluded : badgeCut}>
                {hasDirigenza === true
                  ? 'Con dirigenza'
                  : hasDirigenza === false
                    ? 'Senza dirigenza (art. 23 CCNL 28.10.2026)'
                    : 'Dirigenza da impostare'}
              </span>
              <span className={analysis.dl25.inapplicable ? 'inline-block rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700' : badgeExcluded}>
                {analysis.dl25.inapplicable
                  ? 'D.L. 25/2025 non applicabile'
                  : 'D.L. 25/2025 attivo (tetto unico 48%)'}
              </span>
            </div>
          </div>
          {hasDirigenza == null && (
            <p className="mt-2 text-xs text-amber-900">
              Presenza dirigenza non ancora impostata in Fondo dipendenti:{' '}
              <button type="button" className={linkCls} onClick={() => openSplit('dati-ente-2027')}>
                Imposta in Dati dell’ente
              </button>
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-4">
            <button type="button" className={linkCls} onClick={() => openSplit('prospetto-costituzione-2027')}>
              Apri Prospetto di costituzione 2027 (FRD)
            </button>
            <button type="button" className={linkCls} onClick={() => openSplit('verifica-art23-2027')}>
              Apri Verifica complessiva art. 23, c. 2
            </button>
          </div>
        </section>

        {/* Scheda 1: Risorse EQ soggette al limite Art. 23, c. 2 */}
        <details id="eq-soggette-2027" open className={fund2027Surface}>
          <summary className="cursor-pointer text-lg font-semibold flex flex-wrap items-center gap-2">
            <span>1. Risorse EQ soggette al limite art. 23, c. 2</span>
            <span className={badgeSubject}>Rilevante art. 23, c. 2</span>
          </summary>
          <div className="mt-4 space-y-4">
            <p className="text-xs text-slate-700">
              Lo stanziamento di bilancio per posizione e risultato EQ concorre al tetto complessivo del trattamento accessorio dell’ente (art. 23, c. 2, D.Lgs. 75/2017) insieme al Fondo dipendenti e alle altre componenti rilevanti.
            </p>

            {/* ris_fondoPO2017 */}
            <div className={fund2027Panel}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={badgeSubject}>Rilevante art. 23, c. 2</span>
                <span className="text-xs text-slate-600">
                  Art. 67, c. 1, CCNL 21.05.2018 · Artt. 19–20 CCNL 28.10.2026
                </span>
              </div>
              {renderAmountField(
                'ris_fondoPO2017',
                'Risorse consolidate in bilancio per posizione e risultato EQ (base storica 2017 e variazioni successive) (€)',
                data.ris_fondoPO2017
              )}
              <p className="text-xs text-slate-600">
                Il valore 2017 costituisce la base di ricostruzione storica dopo la separazione dal Fondo; lo stanziamento corrente comprende le variazioni legittimamente intervenute fino al 2027.
              </p>
            </div>

            {/* ris_incrementoConRiduzioneFondoDipendenti */}
            <div className={fund2027Panel}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={badgeSubject}>Rilevante art. 23, c. 2 (effetto netto 0 sul tetto)</span>
                <span className="text-xs text-slate-600">
                  Art. 7, c. 4, lett. u) e art. 23, cc. 8–9, CCNL 28.10.2026
                </span>
              </div>
              {renderAmountField(
                'ris_incrementoConRiduzioneFondoDipendenti',
                'Incremento risorse EQ con contestuale riduzione del Fondo risorse decentrate (FRD) (€)',
                data.ris_incrementoConRiduzioneFondoDipendenti
              )}
              <p className="text-xs text-slate-700">
                {hasDirigenza === false
                  ? 'Ente senza dirigenza: l’aumento delle EQ che riduce il FRD richiede previa contrattazione integrativa ex art. 7, c. 4, lett. u). La deroga dell’art. 23, c. 9 opera solo se l’ente non ha mai stanziato risorse EQ per attuare il c. 1 (non per un semplice nuovo incarico).'
                  : 'Questo trasferimento aumenta lo stanziamento EQ e riduce in automatico di pari importo la parte stabile del Fondo dipendenti (+X su EQ, −X su FRD: effetto netto zero sul limite art. 23, c. 2).'}
              </p>
              {analysis.possibleD08Duplication && (
                <div
                  role="alert"
                  data-testid="eq-d08-duplication-alert"
                  className="rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-1.5"
                >
                  <p className="font-semibold">
                    Possibile doppia decurtazione rilevata con il Fondo dipendenti (voce D.08 · RGS F26J)
                  </p>
                  <p>
                    Hai indicato un incremento EQ con riduzione del FRD pari a{' '}
                    <strong>{formatCurrency(data.ris_incrementoConRiduzioneFondoDipendenti)}</strong> (che il motore sottrae già in automatico dal FRD) e nelle decurtazioni 2027 del FRD risulta inserita anche una riduzione D.08 di{' '}
                    <strong>{formatCurrency(analysis.d08FrdAmount)}</strong>. Verifica di non duplicare il taglio.
                  </p>
                  <button type="button" className={linkCls} onClick={() => openSplit('decurtazioni-2027')}>
                    Verifica in Decurtazioni FRD
                  </button>
                </div>
              )}
            </div>

            {/* ris_incrementoLimiteArt23c2_DL34 */}
            <div className={fund2027Panel}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={badgeSubject}>Rilevante art. 23, c. 2</span>
                <span className="text-xs text-slate-600">
                  Art. 23, c. 2, D.Lgs. 75/2017 · Art. 33, c. 2, D.L. 34/2019 · Art. 23, c. 8, CCNL 28.10.2026
                </span>
              </div>
              {renderAmountField(
                'ris_incrementoLimiteArt23c2_DL34',
                'Ulteriori risorse di bilancio entro capienza limite art. 23, c. 2 / adeguamento art. 33 D.L. 34/2019 (€)',
                data.ris_incrementoLimiteArt23c2_DL34
              )}
              <p className="text-xs text-slate-600">
                L’adeguamento ex art. 33 D.L. 34/2019 aumenta il limite complessivo dell’ente; lo stanziamento effettivo in bilancio rientra nel tetto art. 23, c. 2.
              </p>
            </div>

            <SectionTotal label="Quota soggetta lorda (prima della decurtazione)" total={analysis.subjectGross} />
          </div>
        </details>

        {/* Scheda 2: Risorse EQ escluse dal limite art. 23, c. 2 */}
        <details id="eq-escluse-2027" open className={fund2027Surface}>
          <summary className="cursor-pointer text-lg font-semibold flex flex-wrap items-center gap-2">
            <span>2. Risorse EQ escluse dal limite art. 23, c. 2</span>
            <span className={badgeExcluded}>Esclusa art. 23, c. 2</span>
          </summary>
          <div className="mt-4 space-y-4">
            <p className="text-xs text-slate-700">
              In questa sezione rientrano esclusivamente le <strong>fonti di finanziamento</strong> escluse dal limite per espressa previsione contrattuale o legislativa (CCNL 28.10.2026 art. 37, c. 4–5 e D.L. 25/2025 art. 14, c. 1-bis). Eventuali maggiorazioni per scavalco condiviso o compensi ad interim sono invece <strong>utilizzi</strong> da indicare nella Scheda 4.
            </p>

            {/* Rete di sicurezza residui 0,14% solo se presenti */}
            {analysis.hasLegacy014 && (
              <div
                role="alert"
                data-testid="eq-legacy-014-alert"
                className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-2"
              >
                <p className="font-semibold">
                  Attenzione: rilevati residui dello 0,14% MS 2021 su EQ (art. 58, c. 1, CCNL 23.02.2026)
                </p>
                <p>
                  L’incremento dello 0,14% (e i relativi arretrati) incrementa il solo Fondo risorse decentrate (FRD), senza quota EQ (ARAN ID 37357/2026): nella pratica risultano ancora valorizzati{' '}
                  <strong>{formatCurrency((rawEq.st_incremento014_ms2021_eq ?? 0) + (rawEq.va_arretrati014_eq ?? 0))}</strong> (non computati dal motore EQ 2027).
                </p>
                {!isClosed && (
                  <button
                    type="button"
                    className="rounded border border-amber-700 bg-white px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
                    onClick={() =>
                      handleMultiPatch({
                        st_incremento014_ms2021_eq: undefined,
                        va_arretrati014_eq: undefined,
                      })
                    }
                  >
                    Azzera residui 0,14%
                  </button>
                )}
              </div>
            )}

            {/* 0,22% MS 2018 */}
            <div className={fund2027Panel}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={badgeExcluded}>Esclusa art. 23, c. 2</span>
                  <span className="text-xs text-slate-600">
                    Art. 37, c. 4, lett. b) e c. 5, CCNL 28.10.2026 · Art. 1, c. 604, L. 234/2021
                  </span>
                </div>
                {guided && split2018 && (
                  <span className={split2018.derogationActive ? badgeInfo : badgeExcluded}>
                    {split2018.derogationActive
                      ? split2018.derogationArt23c9Active
                        ? 'Deroga art. 23, cc. 8 e 9'
                        : 'Deroga art. 23, c. 8'
                      : 'Riparto proporzionale (base 2021)'}
                  </span>
                )}
              </div>
              {guided && split2018 ? (
                <div className="space-y-2 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium">Quota EQ 0,22% Monte Salari 2018</span>
                    <strong className="text-base tabular-nums" data-testid="eq-split-2018-amount">
                      {moneyOrMissing(data.ris_incremento022MonteSalari2018)}
                    </strong>
                  </div>
                  <p className="text-xs text-slate-600">
                    Plafond complessivo ente: {moneyOrMissing(split2018.amount)} · Quota FRD: {moneyOrMissing(split2018.fund)} · Quota EQ: {moneyOrMissing(split2018.eq)}
                  </p>
                  {split2018.issue && <p className="text-xs text-amber-800">{split2018.issue}</p>}
                  <button type="button" className={linkCls} onClick={() => openSplit('riparto-2018')}>
                    Modifica riparto 2018 in Fondo dipendenti
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {renderAmountField(
                    'ris_incremento022MonteSalari2018',
                    'Quota EQ 0,22% Monte Salari 2018 (€)',
                    data.ris_incremento022MonteSalari2018
                  )}
                  <button type="button" className={linkCls} onClick={() => openSplit('variabili-decurtazioni-2027')}>
                    Oppure avvia il riparto guidato FRD/EQ nelle risorse variabili 2027
                  </button>
                </div>
              )}
            </div>

            {/* 0,22% MS 2021 */}
            <div className={fund2027Panel}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={badgeExcluded}>Esclusa art. 23, c. 2</span>
                  <span className="text-xs text-slate-600">
                    Art. 37, c. 4, lett. c) e c. 5, CCNL 28.10.2026 · Art. 1, c. 121, L. 207/2024 ({RIF_CCNL_2022_2024_INC_022_EQ})
                  </span>
                </div>
                {guided && split2021 && (
                  <span className={split2021.derogationActive ? badgeInfo : badgeExcluded}>
                    {split2021.derogationActive
                      ? split2021.derogationArt23c9Active
                        ? 'Deroga art. 23, cc. 8 e 9'
                        : 'Deroga art. 23, c. 8'
                      : 'Riparto proporzionale (base 2024)'}
                  </span>
                )}
              </div>
              {guided && split2021 ? (
                <div className="space-y-2 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium">Quota EQ 0,22% Monte Salari 2021</span>
                    <strong className="text-base tabular-nums" data-testid="eq-split-2021-amount">
                      {moneyOrMissing(data.va_incremento022_ms2021_eq)}
                    </strong>
                  </div>
                  <p className="text-xs text-slate-600">
                    Plafond complessivo ente: {moneyOrMissing(split2021.amount)} · Quota FRD: {moneyOrMissing(split2021.fund)} · Quota EQ: {moneyOrMissing(split2021.eq)}
                  </p>
                  {split2021.issue && <p className="text-xs text-amber-800">{split2021.issue}</p>}
                  <button type="button" className={linkCls} onClick={() => openSplit('riparto-2021')}>
                    Modifica riparto 2021 in Fondo dipendenti
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {renderAmountField(
                    'va_incremento022_ms2021_eq',
                    'Quota EQ 0,22% Monte Salari 2021 (€)',
                    data.va_incremento022_ms2021_eq
                  )}
                  <button type="button" className={linkCls} onClick={() => openSplit('variabili-decurtazioni-2027')}>
                    Oppure avvia il riparto guidato FRD/EQ nelle risorse variabili 2027
                  </button>
                </div>
              )}
            </div>

            {recoveryEq > 0 && (
              <div className={fund2027Panel}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-sm">Quota recupero CCNL per EQ (sola lettura dal motore)</span>
                  <strong className="text-base tabular-nums">{formatCurrency(recoveryEq)}</strong>
                </div>
              </div>
            )}

            {/* Armonizzazione D.L. 25/2025 */}
            {!analysis.dl25.inapplicable ? (
              <div className={fund2027Panel} data-testid="eq-dl25-panel">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={badgeExcluded}>Esclusa art. 23, c. 2 (entro tetto unico 48%)</span>
                  <span className="text-xs text-slate-600">
                    Art. 14, c. 1-bis, D.L. 25/2025 · Nota RGS 175706/2025
                  </span>
                </div>
                {renderAmountField(
                  'va_dl25_2025_armonizzazione',
                  'Armonizzazione trattamento accessorio EQ (D.L. 25/2025, compresa nei margini del 48%) (€)',
                  data.va_dl25_2025_armonizzazione
                )}
                <div className="grid gap-2 rounded border border-slate-200 bg-white p-3 text-xs sm:grid-cols-3">
                  <p>Capienza massima 48%: <strong>{moneyOrMissing(analysis.dl25.maximum)}</strong></p>
                  <p>Già utilizzato fino al 2026: <strong>{moneyOrMissing(analysis.dl25.used)}</strong></p>
                  <p>Capienza residua 2027: <strong>{moneyOrMissing(analysis.dl25.remaining)}</strong></p>
                  <p>Incremento FRD 2027: <strong>{moneyOrMissing(analysis.dl25.delta)}</strong></p>
                  <p>
                    Quota EQ 2027:{' '}
                    <strong>
                      {formatCurrency(analysis.dl25.eqDl25)}
                      {analysis.dl25.d12Transfer > 0 ? ` (via D.12: ${formatCurrency(analysis.dl25.d12Transfer)})` : ''}
                    </strong>
                  </p>
                  <p>Capienza residua dopo FRD + EQ: <strong>{moneyOrMissing(analysis.dl25.after)}</strong></p>
                </div>
                {analysis.dl25.combinedExceedsRemaining && (
                  <p role="alert" data-testid="eq-dl25-exceed-alert" className="rounded border border-red-300 bg-red-50 p-2 text-xs font-semibold text-red-900">
                    Sforamento limite 48%: la somma tra incremento FRD e quota EQ D.L. 25/2025 supera la capienza residua disponibile.
                  </p>
                )}
                <p className="text-xs text-slate-600">
                  La capienza residua del 48% è unica e non si rigenera ogni anno. L’eventuale passaggio dal FRD alle EQ tramite decurtazione D.12 non è duplicato nel calcolo della capienza. Richiede sostenibilità della spesa (oneri riflessi inclusi, esclusa IRAP), equilibrio pluriennale asseverato e invio del Conto annuale (indisponibilità del 25% in caso di inadempimento).
                </p>
                <button type="button" className={linkCls} onClick={() => openSplit('istruttoria-dl25-2027')}>
                  Apri istruttoria Decreto PA (D.L. 25/2025) in Fondo dipendenti
                </button>
              </div>
            ) : (
              (rawEq.va_dl25_2025_armonizzazione ?? 0) > 0 && (
                <div
                  role="alert"
                  data-testid="eq-dl25-inapplicable-alert"
                  className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-2"
                >
                  <p className="font-semibold">
                    Anomalia: valore D.L. 25/2025 presente su ente non destinatario
                  </p>
                  <p>
                    La tipologia ente corrente non rientra tra i destinatari diretti né tra gli enti autorizzati al trasferimento ex art. 14, c. 1-bis, D.L. 25/2025, ma risulta registrato un importo di{' '}
                    <strong>{formatCurrency(rawEq.va_dl25_2025_armonizzazione)}</strong>.
                  </p>
                  {!isClosed && (
                    <button
                      type="button"
                      className="rounded border border-amber-700 bg-white px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
                      onClick={() => handleChange('va_dl25_2025_armonizzazione', undefined)}
                    >
                      Azzera valore non applicabile
                    </button>
                  )}
                </div>
              )
            )}

            <SectionTotal label="Quota esclusa netta" total={analysis.excludedNet} />
          </div>
        </details>

        {/* Scheda 3: Decurtazione per adeguamento al tetto Art. 23, c. 2 */}
        <details id="eq-decurtazione-2027" open className={fund2027Surface}>
          <summary className="cursor-pointer text-lg font-semibold flex flex-wrap items-center gap-2">
            <span>3. Decurtazione per adeguamento al tetto art. 23, c. 2</span>
            <span className={badgeCut}>Decurtazione</span>
          </summary>
          <div className="mt-4 space-y-3">
            <div className={fund2027Panel}>
              {renderAmountField(
                'fin_art23c2_adeguamentoTetto2016',
                'Decurtazione delle risorse EQ per il rispetto del limite complessivo art. 23, c. 2 (€ · inserire importo positivo da sottrarre)',
                data.fin_art23c2_adeguamentoTetto2016
              )}
              {analysis.capReductionExceedsSubject && (
                <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-xs font-semibold text-red-900">
                  La decurtazione ({formatCurrency(analysis.capReduction)}) supera la quota EQ soggetta lorda ({formatCurrency(analysis.subjectGross)}): una riduzione delle risorse escluse non libera spazio sul tetto.
                </p>
              )}
              <p className="text-xs text-slate-700">
                Questa decurtazione riduce esclusivamente la <strong>quota EQ soggetta al limite</strong> ({formatCurrency(analysis.subjectGross)} → {formatCurrency(analysis.subjectNet)}). È distinta dalla riduzione formale dello stanziamento EQ (art. 20, c. 6, CCNL 28.10.2026), che amplia le facoltà di alimentazione del FRD tramite gli istituti dell’art. 37 previa verifica al confronto sindacale (art. 5, c. 3, lett. g).
              </p>
            </div>
          </div>
        </details>

        {/* Scheda 4: Destinazione risorse EQ (Posizione, Risultato, Di cui, Minimo 15%) */}
        <details id="eq-destinazione-2027" open className={fund2027Surface}>
          <summary className="cursor-pointer text-lg font-semibold flex flex-wrap items-center justify-between gap-2">
            <span>4. Destinazione risorse EQ: Posizione, Risultato e verifica minimo 15%</span>
            <span className={analysis.allocationBalanced && analysis.resultMeetsMinimum && !analysis.sediExceedsPosizione && !analysis.interimExceedsRisultato ? badgeExcluded : badgeCut}>
              {analysis.netTotal === 0
                ? 'Nessuno stanziamento'
                : analysis.allocationBalanced && analysis.resultMeetsMinimum && !analysis.sediExceedsPosizione && !analysis.interimExceedsRisultato
                  ? 'Quadratura e 15% verificati'
                  : 'Da completare / verificare'}
            </span>
          </summary>
          <div className="mt-4 space-y-4">
            <p className="text-xs text-slate-700">
              Verifica obbligatoria ai fini della validazione definitiva: la somma tra <strong>retribuzione di posizione</strong> e <strong>retribuzione di risultato</strong> deve coincidere con le risorse EQ nette ({formatCurrency(analysis.netTotal)}), destinando almeno il <strong>15%</strong> al risultato (art. 20, c. 4, CCNL 28.10.2026). Scavalco condiviso e interim sono utilizzi interni («di cui») che assorbono disponibilità già stanziate.
            </p>

            <div className="grid gap-4 md:grid-cols-2">
              <div className={fund2027Panel}>
                <h4 className="font-semibold text-sm text-[#1b0e0e]">Retribuzione di posizione complessiva</h4>
                {renderAmountField(
                  'st_art16c2_retribuzionePosizione',
                  'Posizione EQ complessiva destinata (€)',
                  data.st_art16c2_retribuzionePosizione
                )}
                <div className="border-l-2 border-slate-300 pl-3 space-y-1">
                  {renderAmountField(
                    'va_art18c5_CCNL2026_maggiorazioneSediLavoro',
                    'di cui Maggiorazione gravosità sedi convenzionate fino al 30% (€)',
                    data.va_art18c5_CCNL2026_maggiorazioneSediLavoro
                  )}
                  <p className="text-[11px] text-slate-600">
                    Art. 18, c. 5, CCNL 23.02.2026 · Utilizzo condiviso (scavalco condiviso ex art. 1, c. 124, L. 145/2018): ammessa oltre il massimale individuale di € 22.000, non estesa allo scavalco d’eccedenza ex art. 1, c. 557, L. 311/2004.
                  </p>
                </div>
              </div>

              <div className={fund2027Panel}>
                <h4 className="font-semibold text-sm text-[#1b0e0e]">Retribuzione di risultato complessiva</h4>
                {renderAmountField(
                  'va_art16c3_retribuzioneRisultato',
                  'Risultato EQ complessivo destinato (€ · minimo 15%)',
                  data.va_art16c3_retribuzioneRisultato
                )}
                <div className="border-l-2 border-slate-300 pl-3 space-y-1">
                  {renderAmountField(
                    'va_art16c5_CCNL2026_maggiorazioneInterim',
                    'di cui Compensi per incarichi ad interim (15%–25%) (€)',
                    data.va_art16c5_CCNL2026_maggiorazioneInterim
                  )}
                  <p className="text-[11px] text-slate-600">
                    Art. 20, c. 5, CCNL 28.10.2026 · Corrisposto nell’ambito della retribuzione di risultato tra il 15% e il 25% della posizione dell’incarico sostituito, rapportato alla durata.
                  </p>
                </div>
              </div>
            </div>

            {/* Pannello verifica quadratura impieghi e soglia 15% */}
            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3" aria-live="polite">
              <div>
                <span className="block text-slate-500">Totale destinato (Posizione + Risultato)</span>
                <strong data-testid="eq-allocated-total" className="text-sm text-slate-900">
                  {moneyOrMissing(analysis.allocatedTotal)}
                </strong>
                <span className="block text-slate-600">su {formatCurrency(analysis.netTotal)} netti disponibili</span>
              </div>
              <div>
                <span className="block text-slate-500">Quadratura risorse disponibili</span>
                <strong
                  data-testid="eq-allocation-balance"
                  className={`text-sm ${
                    analysis.allocationBalanced
                      ? 'text-emerald-800'
                      : (analysis.unallocatedDelta ?? 0) < 0
                        ? 'text-red-800'
                        : 'text-amber-800'
                  }`}
                >
                  {analysis.unallocatedDelta == null
                    ? 'Da verificare'
                    : analysis.unallocatedDelta === 0
                      ? 'Quadrato (€ 0,00)'
                      : analysis.unallocatedDelta > 0
                        ? `Da attribuire: ${formatCurrency(analysis.unallocatedDelta)}`
                        : `Superamento: ${formatCurrency(Math.abs(analysis.unallocatedDelta))}`}
                </strong>
              </div>
              <div>
                <span className="block text-slate-500">Incidenza risultato (minimo 15%)</span>
                <strong
                  data-testid="eq-result-percentage"
                  className={`text-sm ${analysis.resultMeetsMinimum ? 'text-emerald-800' : 'text-red-800'}`}
                >
                  {analysis.resultPercentage == null
                    ? 'Da verificare'
                    : `${analysis.resultPercentage.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`}
                </strong>
                <span className="block text-slate-600">
                  Minimo 15%: <strong>{formatCurrency(analysis.minResultAmount)}</strong>
                  {(analysis.posizione ?? 0) > 0 && ` · Da posizione (15/85): ${formatCurrency(analysis.minResultFromPosition)}`}
                </span>
              </div>
            </div>

            {analysis.issues.length > 0 && (
              <StatusAlert
                variant="error"
                data-testid="eq-validation-issues"
                title="Rilievi da risolvere per la validazione definitiva EQ 2027"
              >
                <ul className="list-disc pl-5 space-y-0.5 text-xs">
                  {analysis.issues.map((issue, idx) => <li key={`${issue}-${idx}`}>{fundMessage(issue)}</li>)}
                </ul>
              </StatusAlert>
            )}

            <details className="rounded border border-slate-200 bg-white p-3 text-xs text-slate-700">
              <summary className="cursor-pointer font-semibold text-slate-900">
                Promemoria operativo CCNL 28.10.2026 (valori individuali, cumuli art. 22 ed economie)
              </summary>
              <ul className="mt-2 list-disc pl-5 space-y-1">
                <li><strong>Fasce retribuzione di posizione:</strong> € 5.000–22.000 ordinaria (anche Istruttore eccezionale ex art. 23, cc. 2–4); € 3.000–9.500 ex art. 19, c. 4. Part-time ordinario ≥ 50% riproporzionato.</li>
                <li><strong>Compensi ulteriori art. 22:</strong> vigilanza, ISTAT, straordinario elettorale/calamità/leggi specifiche, manifestazioni private, incentivi PL, funzioni tecniche, avvocatura, IMU/TARI conservano la propria fonte e non aumentano la base del minimo del 15%.</li>
                <li><strong>Economie a consuntivo (CFL123):</strong> eventuali economie sulla posizione possono integrare il risultato dello stesso esercizio (garantendo prioritariamente gli interim), ma non confluiscono automaticamente nel FRD né creano nuova fonte per l’anno seguente.</li>
              </ul>
            </details>
          </div>
        </details>

        {/* Scheda 5: Rapporti con il Fondo del personale dipendente (FRD) */}
        <details id="eq-rapporti-frd-2027" className={fund2027Surface}>
          <summary className="cursor-pointer text-lg font-semibold">
            5. Rapporti tra Fondo EQ e Fondo del personale dipendente (FRD)
          </summary>
          <div className="mt-4 space-y-3 text-xs text-slate-700">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-900">
                    <th className="p-2">Raccordo</th>
                    <th className="p-2">Regola 2027</th>
                    <th className="p-2">Valore / Azione</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-slate-100">
                    <td className="p-2 font-semibold">Tetto unico art. 23, c. 2</td>
                    <td className="p-2">EQ soggette nette + FRD soggetto concorrono al medesimo limite 2016 + art. 33.</td>
                    <td className="p-2">
                      <strong>{formatCurrency(analysis.subjectNet)}</strong> ·{' '}
                      <button type="button" className={linkCls} onClick={() => openSplit('verifica-art23-2027')}>Verifica Art. 23</button>
                    </td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="p-2 font-semibold">Trasferimento FRD → EQ</td>
                    <td className="p-2">Effetto netto 0 sul tetto; contrattazione integrativa art. 7, c. 4, lett. u) (salva deroga art. 23, c. 9).</td>
                    <td className="p-2">
                      <strong>{formatCurrency(data.ris_incrementoConRiduzioneFondoDipendenti)}</strong> ·{' '}
                      <button type="button" className={linkCls} onClick={() => openSplit('decurtazioni-2027')}>Decurtazioni FRD</button>
                    </td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="p-2 font-semibold">Plafond unici 0,22% (2018 e 2021)</td>
                    <td className="p-2">Massimale unico condiviso FRD + EQ (deroga art. 23, c. 8 nei soli enti senza dirigenza).</td>
                    <td className="p-2">
                      <strong>{formatCurrency(FinancialMath.sumAll(data.ris_incremento022MonteSalari2018, data.va_incremento022_ms2021_eq))}</strong> ·{' '}
                      <button type="button" className={linkCls} onClick={() => openSplit('riparto-2018')}>Riparti 0,22%</button>
                    </td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="p-2 font-semibold">Plafond unico 48% D.L. 25/2025</td>
                    <td className="p-2">Capienza residua condivisa FRD + EQ (senza duplicare eventuale D.12).</td>
                    <td className="p-2">
                      <strong>{formatCurrency(analysis.dl25.eqDl25)}</strong> ·{' '}
                      <button type="button" className={linkCls} onClick={() => openSplit('istruttoria-dl25-2027')}>Decreto PA</button>
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 font-semibold">Riduzione formale EQ → FRD</td>
                    <td className="p-2">Amplia le facoltà di alimentazione del FRD tramite gli istituti art. 37; confronto sindacale art. 5, c. 3, lett. g).</td>
                    <td className="p-2">
                      <button type="button" className={linkCls} onClick={() => openSplit('risorse-stabili-2027')}>Risorse FRD</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </details>

        {/* Scheda 6: Prospetto riepilogativo EQ 2027 e Conferma per Verifica Art. 23 */}
        <section id="eq-prospetto-2027" className={fund2027Surface} aria-label="Prospetto riepilogativo EQ 2027">
          <h3 className="text-lg font-semibold text-[#1b0e0e]">
            6. Prospetto riepilogativo EQ 2027 e conferma per la verifica del limite
          </h3>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 flex flex-col items-center justify-center">
              <span className="text-xs text-slate-500 font-medium text-center uppercase">Risorse EQ Nette</span>
              <span data-testid="eq-kpi-net-total" className="text-2xl font-bold text-slate-800 mt-1">
                {formatCurrency(analysis.netTotal)}
              </span>
            </div>
            <div className="bg-red-50 p-4 rounded-lg shadow-sm border border-red-100 flex flex-col items-center justify-center">
              <span className="text-xs text-red-700 font-medium text-center uppercase">Quota Soggetta Netta Art. 23</span>
              <span data-testid="eq-kpi-subject-net" className="text-2xl font-bold text-red-700 mt-1">
                {formatCurrency(analysis.subjectNet)}
              </span>
            </div>
            <div className="bg-emerald-50 p-4 rounded-lg shadow-sm border border-emerald-100 flex flex-col items-center justify-center">
              <span className="text-xs text-emerald-700 font-medium text-center uppercase">Quota Esclusa Netta</span>
              <span data-testid="eq-kpi-excluded-net" className="text-2xl font-bold text-emerald-700 mt-1">
                {formatCurrency(analysis.excludedNet)}
              </span>
            </div>
          </div>

          {/* Sezione integrata #risorse2027-eq */}
          <section
            id="risorse2027-eq"
            tabIndex={-1}
            className={'mt-4 scroll-mt-36 space-y-3 ' + fund2027Panel}
            aria-label="Conferma delle Elevate Qualificazioni per la verifica del limite art. 23, c. 2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-base font-semibold text-slate-900">
                Conferma delle Elevate Qualificazioni per la verifica del limite art. 23, c. 2
              </h4>
              <div className="flex flex-wrap items-center gap-2">
                <span className={eqEvidence.confirmed === true ? badgeExcluded : badgeCut}>
                  {eqEvidence.confirmed === true ? 'Confermato' : 'Da confermare'}
                </span>
                {eqEvidence.forecast === true && (
                  <span className={badgeInfo}>Previsionale</span>
                )}
              </div>
            </div>
            <p className="text-xs text-slate-700">
              Questa conferma non modifica gli importi EQ: attesta la verifica sugli atti delle quote indicate (compresi gli eventuali zeri) e sblocca lo stato «Documentato» della riga Elevate qualificazioni nel Quadro delle risorse 2027 e nella Verifica complessiva art. 23, c. 2 una volta completate le quadrature e il minimo del 15%.
            </p>
            <fieldset disabled={isClosed} className="space-y-3">
              <div className="space-y-2 text-sm text-slate-800">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-1 rounded border-slate-300 text-red-800 focus:ring-red-800"
                    checked={eqEvidence.confirmed === true}
                    onChange={event => editEqEvidence({ confirmed: event.target.checked })}
                  />
                  <span>Ho verificato sugli atti le quote indicate, compresi gli eventuali zeri</span>
                </label>
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-1 rounded border-slate-300 text-red-800 focus:ring-red-800"
                    checked={eqEvidence.forecast === true}
                    onChange={event => editEqEvidence({ forecast: event.target.checked })}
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
                  <span>Vuoi introdurre i riferimenti documentali e note delle Elevate Qualificazioni?</span>
                  <span className="text-slate-400">(facoltativo)</span>
                </label>
                {showDocSources && (
                  <div className="mt-2 grid gap-3 rounded-lg border border-slate-200 bg-white p-3 md:grid-cols-2">
                    <DocumentReference2027
                      label="Atto e riferimento · Elevate qualificazioni"
                      value={eqEvidence.source}
                      onChange={source => editEqEvidence({ source })}
                    />
                    <label className="block text-sm font-medium">
                      Note, quote già comprese o precisazioni · Elevate qualificazioni
                      <textarea
                        className={inputCls}
                        value={eqEvidence.reason ?? ''}
                        placeholder="Facoltativo"
                        onChange={event => editEqEvidence({ reason: event.target.value })}
                      />
                    </label>
                  </div>
                )}
              </div>
            </fieldset>
            <div className="flex flex-wrap gap-4">
              <button
                type="button"
                className={linkCls}
                onClick={() => openSplit('quadro-risorse-2027')}
              >
                Torna al quadro delle risorse 2027
              </button>
              <button
                type="button"
                className={linkCls}
                onClick={() => {
                  if (state.hydratedSnapshotKey) {
                    returnToArt23(state.hydratedSnapshotKey);
                  }
                  void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
                }}
              >
                Torna alla verifica complessiva
              </button>
            </div>
          </section>
        </section>

        <div className="fixed bottom-0 left-0 lg:left-16 right-0 p-4 bg-[#fcf8f8]/80 backdrop-blur-sm border-t border-t-[#f3e7e8] shadow-[0_-4px_10px_rgba(0,0,0,0.05)] z-20">
          <div className="max-w-[960px] mx-auto flex justify-between items-center md:pl-52 xl:pl-24 2xl:pl-0">
            <span className="text-lg font-bold text-[#1b0e0e]">TOTALE RISORSE EQ:</span>
            <span data-testid="eq-sticky-total" className="text-2xl font-bold text-[#ea2832]">
              {formatCurrency(analysis.netTotal)}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // -- VISTA LEGACY 2025 / 2026 INVARIATA --
  const ms2021 = annualData?.ccnl2024?.monteSalari2021 || 0;
  const max022MS = (ms2021 * 0.22) / 100;
  // Preserve the former legacy split as information only, never an adopted amount.
  const settings = annualData.ccnl2024;
  const splitBase = (settings?.fondoPersonale2025 ?? 0) + (settings?.fondoEQ2025 ?? 0);
  const legacyEqProposal = Number(annualData.annoRiferimento) !== 2026 &&
    settings?.monteSalari2021 !== undefined && settings.optionalIncreaseVariableFrom2026Percentage !== undefined &&
    settings.fondoPersonale2025 !== undefined && settings.fondoEQ2025 !== undefined && splitBase > 0
    ? Number((settings.monteSalari2021 * settings.optionalIncreaseVariableFrom2026Percentage / 100 * settings.fondoEQ2025 / splitBase).toFixed(2))
    : undefined;

  const sommaRisorseStabiliBase =
    (data.ris_fondoPO2017 || 0) +
    (data.ris_incrementoConRiduzioneFondoDipendenti || 0) +
    (data.ris_incrementoLimiteArt23c2_DL34 || 0) -
    (data.fin_art23c2_adeguamentoTetto2016 || 0);

  const sommaVariabiliExtra =
    (data.ris_incremento022MonteSalari2018 || 0) +
    (data.st_incremento014_ms2021_eq || 0) +
    (data.va_incremento022_ms2021_eq || 0) +
    (data.va_arretrati014_eq || 0) +
    (data.va_art18c5_CCNL2026_maggiorazioneSediLavoro || 0) +
    (data.va_art16c5_CCNL2026_maggiorazioneInterim || 0) +
    (data.va_dl25_2025_armonizzazione || 0);

  const totaleRisorseDisponibili = sommaRisorseStabiliBase + sommaVariabiliExtra;

  const totaleSoggettoAlLimite =
    (data.ris_fondoPO2017 || 0) +
    (data.ris_incrementoConRiduzioneFondoDipendenti || 0) +
    (data.ris_incrementoLimiteArt23c2_DL34 || 0);

  const totaleEsclusoLimite = totaleRisorseDisponibili - totaleSoggettoAlLimite + (data.fin_art23c2_adeguamentoTetto2016 || 0);

  return (
    <div className="space-y-8 pb-20">
      <h2 className="text-[#1b0e0e] tracking-light text-2xl sm:text-[30px] font-bold leading-tight">Fondo delle Elevate Qualificazioni (EQ)</h2>
      <Current2027EvidenceFields id="eq" />

      {isClosed && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl flex items-center gap-3 text-amber-900 text-sm font-medium shadow-sm">
          <span className="text-xl">🔒</span>
          <div>
            <strong>Annualità Chiusa (Sola Lettura):</strong> Questo esercizio è stato definitivamente chiuso. Tutte le modifiche sono disabilitate per garantire l'immutabilità dei dati storici.
          </div>
        </div>
      )}

      <Card title="Risorse Finanziamento - Parte Stabile e Base" className="mb-6" isCollapsible={false}>
        <FundingItem<FondoElevateQualificazioniData> id="ris_fondoPO2017" description="Fondo delle Posizioni Organizzative nell'anno 2017 (valore storico di partenza)" riferimentoNormativo="Valore storico Ente / CCNL Precedente" value={data.ris_fondoPO2017} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoElevateQualificazioniData> id="ris_incrementoConRiduzioneFondoDipendenti" description="Incremento del Fondo Elevate Qualificazioni con contestuale riduzione del fondo del personale dipendente" riferimentoNormativo={RIF_DELIBERA_ENTE} value={data.ris_incrementoConRiduzioneFondoDipendenti} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoElevateQualificazioniData> id="ris_incrementoLimiteArt23c2_DL34" description="Incremento del Fondo Elevate Qualificazioni nel limite dell'art. 23 c. 2 del D.Lgs. n. 75/2017 (compreso art. 33 DL 34/2019)" riferimentoNormativo={`${norme.art23_dlgs75_2017} e ${norme.art33_dl34_2019}`} value={data.ris_incrementoLimiteArt23c2_DL34} onChange={handleChange} disabled={isClosed} />
        {Number(annualData?.annoRiferimento) !== 2026 && (
          <FundingItem<FondoElevateQualificazioniData>
            id="ris_incremento022MonteSalari2018"
            description="0,22% del monte salari anno 2018 con decorrenza dal 01.01.2022, quota d'incremento del fondo proporzionale (non rileva ai fini del limite)."
            riferimentoNormativo={norme.art79_ccnl2022 + ' c.3'}
            value={data.ris_incremento022MonteSalari2018}
            onChange={handleChange}
            disabled={isClosed || guided}
          />
        )}
        <div className="bg-blue-50/50 p-4 border border-blue-100 rounded-lg my-2">
          <FundingItem<FondoElevateQualificazioniData> id="st_incremento014_ms2021_eq" description={`Quota EQ dello 0,14% importata dal Wizard (Art. 58 c.1 CCNL 23.02.2026)`} riferimentoNormativo="Art. 58 c.1 CCNL 23.02.2026" value={data.st_incremento014_ms2021_eq} onChange={handleChange} disabled={true} inputInfo="Quota EQ dello 0,14% importata dal Wizard." />
          <FundingItem<FondoElevateQualificazioniData> id="va_arretrati014_eq" description={`Arretrati quota EQ dello 0,14% importata dal Wizard`} riferimentoNormativo="Art. 58 c.1 CCNL 23.02.2026" value={data.va_arretrati014_eq} onChange={handleChange} disabled={true} inputInfo="Arretrati quota EQ dello 0,14% importata dal Wizard." />
          <FundingItem<FondoElevateQualificazioniData>
            id="va_incremento022_ms2021_eq"
            description={`Incremento 0,22% Monte Salari 2021 (Art. 58 c.2 CCNL 23.02.2026) - Massimo applicabile calcolato: € ${formatCurrency(max022MS)}`}
            riferimentoNormativo={RIF_CCNL_2022_2024_INC_022_EQ}
            value={data.va_incremento022_ms2021_eq}
            onChange={handleChange}
            disabled={true}
            inputInfo="Voce alimentata automaticamente dal Wizard Step 4."
          />
          {legacyEqProposal !== undefined && (
            <p className="mt-2 text-xs text-slate-700" data-testid="eq-legacy-proposal">
              Quota EQ indicativa dai parametri salvati: {formatCurrency(legacyEqProposal)}.
              Verificare il regime applicabile all’annualità. La consultazione non modifica l’importo iscritto.
            </p>
          )}
          {state.localSources?.['fondoElevateQualificazioniData.va_incremento022_ms2021_eq'] &&
           data.va_incremento022_ms2021_eq !== undefined &&
           Math.abs((data.va_incremento022_ms2021_eq || 0) - max022MS) > 0.01 && (
            <div className="mt-2 text-xs text-amber-700 bg-amber-50 p-2 rounded border border-amber-200">
              ⚠️ <strong>Nota:</strong> Il valore presente (€ {formatCurrency(data.va_incremento022_ms2021_eq)}) differisce dal valore teorico contrattuale (€ {formatCurrency(max022MS)}) ed è protetto contro la sovrascrittura automatica (Sorgente: {state.localSources['fondoElevateQualificazioniData.va_incremento022_ms2021_eq']}).
              {!isClosed && (
                <button
                  type="button"
                  className="ml-2 text-blue-600 hover:underline font-semibold"
                  onClick={() => dispatch({
                    type: 'UPDATE_FONDO_ELEVATE_QUALIFICAZIONI_DATA',
                    payload: { va_incremento022_ms2021_eq: max022MS }
                  })}
                >
                  Riallinea al valore teorico
                </button>
              )}
            </div>
          )}
        </div>
        {Number(annualData?.annoRiferimento) !== 2026 && (
          <FundingItem<FondoElevateQualificazioniData> id="va_dl25_2025_armonizzazione" description="Armonizzazione del trattamento accessorio del personale dipendente (in deroga al limite dell'art. 23, c. 2)" riferimentoNormativo="Art. 14 c. 1-bis del DL 25/2025" value={data.va_dl25_2025_armonizzazione} onChange={handleChange} disabled={isClosed} />
        )}
        <FundingItem<FondoElevateQualificazioniData> id="va_art18c5_CCNL2026_maggiorazioneSediLavoro" description="Maggiorazione retribuzione per gravosità sedi/convenzioni (in eccedenza al limite)" riferimentoNormativo="Art. 18 c. 5 CCNL 23.02.2026" value={data.va_art18c5_CCNL2026_maggiorazioneSediLavoro} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoElevateQualificazioniData> id="va_art16c5_CCNL2026_maggiorazioneInterim" description="Maggiorazione risultato per incarichi ad interim (15% - 25% della posizione)" riferimentoNormativo="Art. 16 c. 5 CCNL 23.02.2026" value={data.va_art16c5_CCNL2026_maggiorazioneInterim} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoElevateQualificazioniData> id="fin_art23c2_adeguamentoTetto2016" description="Eventuale decurtazione annuale per il rispetto del tetto complessivo del salario accessorio dell'anno 2016." riferimentoNormativo={norme.art23_dlgs75_2017 as string} value={data.fin_art23c2_adeguamentoTetto2016} onChange={handleChange} isSubtractor={true} disabled={isClosed} />
        <SectionTotal label="Somma Risorse Base" total={sommaRisorseStabiliBase + sommaVariabiliExtra} />
      </Card>

      {/* Cruscotto di Riepilogo (Limit) */}
      <Card title="Cruscotto Limite Art. 23 c. 2 D.Lgs. 75/2017" className="mb-6 bg-slate-50" isCollapsible={false}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 flex flex-col items-center justify-center">
            <span className="text-sm text-slate-500 font-medium text-center uppercase">Totale Risorse (Finanziamento EQ)</span>
            <span className="text-2xl font-bold text-slate-800 mt-2">{formatCurrency(totaleRisorseDisponibili)}</span>
          </div>
          <div className="bg-red-50 p-4 rounded-lg shadow-sm border border-red-100 flex flex-col items-center justify-center">
            <span className="text-sm text-red-600 font-medium text-center uppercase">Quota Soggetta a Tetto</span>
            <span className="text-2xl font-bold text-red-700 mt-2">{formatCurrency(totaleSoggettoAlLimite)}</span>
          </div>
          <div className="bg-green-50 p-4 rounded-lg shadow-sm border border-green-100 flex flex-col items-center justify-center">
            <span className="text-sm text-green-600 font-medium text-center uppercase">Quota Esclusa dal Tetto</span>
            <span className="text-2xl font-bold text-green-700 mt-2">{formatCurrency(totaleEsclusoLimite)}</span>
          </div>
        </div>
      </Card>

      <div className="fixed bottom-0 left-0 lg:left-16 right-0 p-4 bg-[#fcf8f8]/80 backdrop-blur-sm border-t border-t-[#f3e7e8] shadow-[0_-4px_10px_rgba(0,0,0,0.05)] z-20">
        <div className="max-w-[960px] mx-auto flex justify-between items-center md:pl-52 xl:pl-24 2xl:pl-0">
          <span className="text-lg font-bold text-[#1b0e0e]">TOTALE RISORSE EQ:</span>
          <span className="text-2xl font-bold text-[#ea2832]">
            {formatCurrency(totaleRisorseDisponibili)}
          </span>
        </div>
      </div>
    </div>
  );
};
