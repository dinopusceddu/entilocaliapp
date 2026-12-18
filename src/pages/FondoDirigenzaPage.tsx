import { fundMessage } from '../domain/fundMessages';
// pages/FondoDirigenzaPage.tsx
import React, { useState } from 'react';
import { useAppContext } from '../contexts/AppContext.tsx';
import { FondoDirigenzaData, NavigationScope } from '../domain';
import type { Current2027Evidence } from '../domain/current2027';
import {
  dirigenzaConditionalByCode,
  dirigenzaNonSourceInstitutes,
  type Dirigenza2027Data,
  type DirigenzaConditionalCode,
  type DirigenzaConditionalItem2027,
  type DirigenzaConditionalStatus,
} from '../domain/dirigenza2027';
import { ENTITY_TYPE_LABELS } from '../features/wizard2026/excel/wizard2026ExcelSchema';
import { mapLegacyTipologiaEnteToArt33EntityType } from '../logic/shared/art33ApplicationPolicy';
import { resolveDirigenzaArt23Subject, reconcileDirigenzaArt23Cache } from '../logic/calculation/dirigenzaArt23';
import { resolveDirigenza2027Analysis } from '../logic/calculation/dirigenza2027';
import { focusArt23Source, returnToArt23 } from '../components/art23Navigation';
import {
  DirigenzaConditionalPanel,
  dirigenzaConditionalStatusLabels,
} from '../components/DirigenzaConditionalPanel';
import { DocumentReference2027 } from '../components/DocumentReference2027';
import { Current2027EvidenceFields } from '../components/Current2027Section';
import {
  fund2027Input,
  fund2027LinkBtn,
  fund2027Panel,
  fund2027PrimaryBtn,
  fund2027Surface,
} from '../components/fund2027Appearance';
import { Card } from '../components/shared/Card.tsx';
import { StatusAlert } from '../components/shared/StatusAlert';
import { MonetaryInput } from '../components/shared/MonetaryInput';
import { FundingItem } from '../components/shared/FundingItem.tsx';
import {
  RIF_CCNL_DIR_17122020_ART57C2A,
  RIF_CCNL_DIR_17122020_ART56C1,
  RIF_CCNL_DIR_17122020_ART57C2C,
  RIF_CCNL_DIR_17122020_ART57C2E,
  RIF_CCNL_DIR_16072024_ART39C1,
  RIF_CCNL_DIR_17122020_ART57C2B,
  RIF_CCNL_DIR_17122020_ART57C2D,
  RIF_CCNL_DIR_17122020_ART57C3,
  RIF_ART8_DL13_2023,
  RIF_CCNL_DIR_16072024_ART39C2,
  RIF_ART33_DL34_2019,
  RIF_ART23_DLGS75_2017,
  RIF_DL16_2014_ART4,
  RIF_CCNL_DIR_2022_2024_ART24C1,
  RIF_CCNL_DIR_2022_2024_ART24C3,
} from '../constants.ts';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters.ts';

const SectionTotal: React.FC<{ label: string; total?: number }> = ({ label, total }) => {
  return (
    <div className="mt-4 pt-3.5 border-t border-slate-200">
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
const btnCls = fund2027PrimaryBtn;
const badgeInclusa = 'inline-block rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-xs font-semibold text-[#991B1B]';
const badgeEsclusa = 'inline-block rounded-[6px] border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-900';
const badgeCondizionale = 'inline-block rounded-[6px] border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-900';
const badgeAvviso = 'inline-block rounded-[6px] border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900';

const dir2027NavItems = [
  { id: 'dir-a-2027', label: 'A · Stabili soggette' },
  { id: 'dir-b-2027', label: 'B · Stabili escluse' },
  { id: 'dir-c-2027', label: 'C · Variabili soggette' },
  { id: 'dir-d-2027', label: 'D · Variabili escluse' },
  { id: 'dir-e-2027', label: 'E · Condizionali (4 stati)' },
  { id: 'dir-f-2027', label: 'F · Residui e arretrati' },
  { id: 'dir-g-2027', label: 'G · Limite e utilizzi' },
  { id: 'dir-prospetto-2027', label: 'Prospetto e conferma' },
] as const;

export const FondoDirigenzaPage: React.FC = () => {
  const { state, dispatch, setScopeAndTab } = useAppContext();
  const isClosed = state.fundData?.metadata?.snapshotStatus === 'CLOSED';
  const data = (state.fundData.fondoDirigenzaData || {}) as FondoDirigenzaData;
  const annualData = state.fundData.annualData;
  const is2027 = state.currentYear === 2027 || annualData?.annoRiferimento === 2027;

  const [activeNavId, setActiveNavId] = useState<string>('dir-a-2027');
  const [editingConditional, setEditingConditional] = useState<DirigenzaConditionalItem2027 | undefined>();
  const [docSourcesOpen, setDocSourcesOpen] = useState(false);

  const handleChange = (field: keyof FondoDirigenzaData, value?: number) => {
    if (isClosed) return;
    dispatch({ type: 'UPDATE_FONDO_DIRIGENZA_DATA', payload: { [field]: value } });
  };

  if (is2027) {
    const d27: Dirigenza2027Data = annualData.dirigenza2027 ?? {};
    const updateDir2027 = (patch: Partial<Dirigenza2027Data>) => {
      if (isClosed) return;
      dispatch({
        type: 'UPDATE_ANNUAL_DATA',
        payload: { dirigenza2027: { ...d27, ...patch } },
      });
    };

    const analysis = resolveDirigenza2027Analysis(annualData, data);
    const reconciliation = reconcileDirigenzaArt23Cache(
      {
        status: analysis.status,
        subjectAmount: analysis.subjectNet,
        excludedAmount: analysis.excludedNet,
        issues: analysis.structuralIssues,
      },
      data.lim_totaleParzialeRisorseConfrontoTetto2016
    );

    const openSplit = (id: string) => {
      if (state.hydratedSnapshotKey) {
        returnToArt23(state.hydratedSnapshotKey, id);
      }
      void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
    };

    const entityType =
      annualData.entityClassification?.entityType ??
      mapLegacyTipologiaEnteToArt33EntityType(annualData.tipologiaEnte);
    const entityLabel = entityType ? ENTITY_TYPE_LABELS[entityType] ?? entityType : 'Tipologia da acquisire';
    const hasDirigenza = annualData.hasDirigenza;

    const review = annualData.quadroRisorse2027 ?? {};
    const dirEvidence: Current2027Evidence = review.evidence?.dirigenza ?? {};
    const hasDocValues = Boolean(dirEvidence.source?.trim() || dirEvidence.reason?.trim());
    const showDocSources = docSourcesOpen || hasDocValues;
    const editDirEvidence = (patch: Partial<Current2027Evidence>) => {
      if (isClosed) return;
      dispatch({
        type: 'UPDATE_ANNUAL_DATA',
        payload: {
          quadroRisorse2027: {
            ...review,
            evidence: {
              ...review.evidence,
              dirigenza: { ...dirEvidence, ...patch },
            },
          },
        },
      });
    };

    const renderDirField = (
      field: keyof FondoDirigenzaData,
      label: string,
      value: number | undefined,
      options?: { signed?: boolean; testId?: string }
    ) => {
      const id = `dir-2027-${String(field)}`;
      return (
        <div>
          <label htmlFor={id} className="block text-sm font-medium text-[#1b0e0e]">
            {label}
          </label>
          <MonetaryInput
            id={id}
            data-testid={options?.testId}
            name={String(field)}
            className={inputCls}
            monetaryPath={`fondoDirigenzaData.${String(field)}`}
            acceptLocaleDecimal
            placeholder="Da acquisire"
            disabled={isClosed}
            value={value ?? ''}
            onChange={event =>
              handleChange(field, event.target.value === '' ? undefined : Number(event.target.value))
            }
          />
        </div>
      );
    };

    const render2027Field = (
      field: keyof Omit<
        Dirigenza2027Data,
        'conditionalItems' | 'base2020IncludesRia' | 'base2020Includes153' | 'pnrrExtensionConfirmed'
      >,
      label: string,
      value: number | undefined
    ) => {
      const id = `dir2027-${String(field)}`;
      return (
        <div>
          <label htmlFor={id} className="block text-sm font-medium text-[#1b0e0e]">
            {label}
          </label>
          <MonetaryInput
            id={id}
            name={String(field)}
            className={inputCls}
            monetaryPath={`annualData.dirigenza2027.${String(field)}`}
            acceptLocaleDecimal
            placeholder="Da acquisire"
            disabled={isClosed}
            value={value ?? ''}
            onChange={event =>
              updateDir2027({
                [field]: event.target.value === '' ? undefined : Number(event.target.value),
              })
            }
          />
        </div>
      );
    };

    const ms15Calc = FinancialMath.roundTo2DP((d27.ms2015 ?? 0) * 0.0153);
    const ms201Calc = FinancialMath.roundTo2DP((d27.ms2018 ?? 0) * 0.0201);
    const ms305Calc = FinancialMath.roundTo2DP((d27.ms2021 ?? 0) * 0.0305);
    const ms022_18Calc = FinancialMath.roundTo2DP((d27.ms2018 ?? 0) * 0.0022);
    const ms022_21Calc = FinancialMath.roundTo2DP((d27.ms2021 ?? 0) * 0.0022);

    const applyCalculatorAmounts = () => {
      if (isClosed) return;
      const dirPatch: Partial<FondoDirigenzaData> = {};
      if (d27.ms2015 != null) dirPatch.st_art56c1_CCNL2020_incremento1_53MonteSalari2015 = ms15Calc;
      if (d27.ms2018 != null) {
        dirPatch.st_art39c1_CCNL2024_incremento2_01MonteSalari2018 = ms201Calc;
        dirPatch.va_art39c2_CCNL2024_incremento0_22MonteSalari2018_valorizzazione = ms022_18Calc;
      }
      if (d27.ms2021 != null) {
        dirPatch.st_art24c1_CCNL2022_2024_incremento3_05MonteSalari2021 = ms305Calc;
        dirPatch.va_art24c3_CCNL2022_2024_incremento0_22MonteSalari2021 = ms022_21Calc;
      }
      dispatch({ type: 'UPDATE_FONDO_DIRIGENZA_DATA', payload: dirPatch });
    };

    const convertLegacyToConditional = (
      field:
        | 'va_art57c2b_CCNL2020_risorseLeggeSponsor'
        | 'va_art57c2d_CCNL2020_sommeOnnicomprensivita'
        | 'va_compensiExLege_rilevanti'
        | 'va_compensiExLege_nonRilevanti',
      code: DirigenzaConditionalCode,
      targetStatus: DirigenzaConditionalStatus
    ) => {
      if (isClosed) return;
      const val = data[field];
      if (!val || val <= 0) return;
      const nextItem: DirigenzaConditionalItem2027 = {
        id: crypto.randomUUID(),
        code,
        amount: val,
        status: targetStatus,
        exclusionReference:
          targetStatus === 'ESCLUSA'
            ? dirigenzaConditionalByCode[code].normativeSource
            : undefined,
      };
      updateDir2027({
        conditionalItems: [...(d27.conditionalItems ?? []), nextItem],
      });
      handleChange(field, undefined);
    };

    const clearResidualDirigenza = () => {
      if (isClosed) return;
      dispatch({
        type: 'UPDATE_FONDO_DIRIGENZA_DATA',
        payload: {
          st_art57c2a_CCNL2020_unicoImporto2020: undefined,
          st_art57c2a_CCNL2020_riaPersonaleCessato2020: undefined,
          st_art56c1_CCNL2020_incremento1_53MonteSalari2015: undefined,
          st_art57c2c_CCNL2020_riaCessatidallAnnoSuccessivo: undefined,
          st_art57c2e_CCNL2020_risorseAutonomeStabili: undefined,
          st_art39c1_CCNL2024_incremento2_01MonteSalari2018: undefined,
          st_art24c1_CCNL2022_2024_incremento3_05MonteSalari2021: undefined,
          va_art57c2b_CCNL2020_risorseLeggeSponsor: undefined,
          va_art57c2d_CCNL2020_sommeOnnicomprensivita: undefined,
          va_art57c2e_CCNL2020_risorseAutonomeVariabili: undefined,
          va_art57c3_CCNL2020_residuiAnnoPrecedente: undefined,
          va_dl13_2023_art8c3_incrementoPNRR: undefined,
          va_art39c1_CCNL2024_recupero0_46MonteSalari2018_2020: undefined,
          va_art39c1_CCNL2024_recupero2_01MonteSalari2018_2021_2023: undefined,
          va_art39c2_CCNL2024_incremento0_22MonteSalari2018_valorizzazione: undefined,
          va_art33c2_DL34_2019_incrementoDeroga: undefined,
          va_art24c3_CCNL2022_2024_incremento0_22MonteSalari2021: undefined,
          va_compensiExLege_rilevanti: undefined,
          va_compensiExLege_nonRilevanti: undefined,
          lim_art23c2_DLGS75_2017_adeguamentoAnnualeTetto2016: undefined,
          lim_art4_DL16_2014_misureMancatoRispettoVincoli: undefined,
        },
      });
      updateDir2027({
        primaIstituzione: undefined,
        rateiRiaAnnoPrecedente: undefined,
        avvocaturaSpeseCompensate: undefined,
        incentiviImuTari: undefined,
        incentiviFunzioniTecniche: undefined,
        incentiviFunzioniTecnichePnrr: undefined,
        avvocaturaSpeseRecuperate: undefined,
        arretrati153Ms2015: undefined,
        arretrati305Ms2021: undefined,
        arretrati022Ms2018: undefined,
        arretrati022Ms2021: undefined,
        welfareIntegrativo: undefined,
        conditionalItems: [],
      });
    };

    const statusBadgeClass: Record<DirigenzaConditionalStatus, string> = {
      INCLUSA: badgeInclusa,
      ESCLUSA: badgeEsclusa,
      MISTA: badgeCondizionale,
      DA_VERIFICARE: badgeAvviso,
    };

    return (
      <div className="space-y-4 pb-12">
        <div className="rounded-[8px] border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
          <strong className="text-slate-800">CCNL Area Funzioni Locali 17.12.2020, 16.07.2024 e 23.02.2026</strong> · Costituzione e verifica Art. 23, c. 2 del Fondo Dirigenza 2027 (esclusi segretari comunali ed EQ).
        </div>

        {/* Barra navigazione rapida */}
        <nav
          aria-label="Navigazione rapida sezioni Fondo Dirigenza 2027"
          data-fund-sticky-chrome="true"
          className="sticky top-0 z-20 rounded-[8px] border border-slate-200 bg-white px-3 py-2"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
              Sezioni:
            </span>
            {dir2027NavItems.map(item => (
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
        <section className={fund2027Surface} aria-label="Contesto ente per Fondo Dirigenza 2027">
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
              <span className={hasDirigenza === true ? badgeEsclusa : hasDirigenza === false ? 'inline-block rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700' : badgeAvviso}>
                {hasDirigenza === true
                  ? 'Ente con dirigenza'
                  : hasDirigenza === false
                    ? 'Ente senza dirigenza · inapplicabile'
                    : 'Presenza dirigenza da impostare'}
              </span>
              <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                D.L. 25/2025 (48%) non applicabile
              </span>
            </div>
          </div>
          {hasDirigenza == null && (
            <p className="mt-2 text-xs text-amber-900">
              Indica se l’ente ha dirigenza in servizio nella scheda{' '}
              <button type="button" className={linkCls} onClick={() => openSplit('dati-ente-2027')}>
                Dati dell’ente
              </button>
              .
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-4">
            <button type="button" className={linkCls} onClick={() => openSplit('quadro-risorse-2027')}>
              Apri Quadro delle risorse 2027
            </button>
            <button type="button" className={linkCls} onClick={() => openSplit('verifica-art23-2027')}>
              Apri Verifica complessiva art. 23, c. 2
            </button>
          </div>
        </section>

        {/* Se ente senza dirigenza -> blocco inapplicabilità + eventuale rete di sicurezza */}
        {hasDirigenza === false ? (
          <section className={fund2027Surface} data-testid="dirigenza-inapplicable-card">
            <h3 className="text-lg font-semibold text-slate-900">
              Fondo Dirigenza non applicabile (ente privo di dirigenza)
            </h3>
            <p className="mt-2 text-sm text-slate-700">
              Nei Dati dell’ente hai indicato che l’amministrazione è priva di dirigenza nel 2027: il Fondo Dirigenza vale{' '}
              <strong>€ 0,00</strong> e risulta <strong>Inapplicabile</strong> nella verifica complessiva del limite ex art. 23, c. 2.
            </p>
            {analysis.hasResidualValues && (
              <div
                role="alert"
                data-testid="dirigenza-residual-alert"
                className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-2"
              >
                <p className="font-semibold">
                  Attenzione: nella pratica risultano ancora importi residui nella scheda Dirigenza.
                </p>
                <p>
                  Se l’ente non ha dirigenti nel 2027, azzera gli importi residui oppure verifica la qualifica dell’ente in Dati dell’ente.
                </p>
                {!isClosed && (
                  <button
                    type="button"
                    className="rounded border border-amber-700 bg-white px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
                    onClick={clearResidualDirigenza}
                  >
                    Azzera importi residui dirigenza
                  </button>
                )}
              </div>
            )}
          </section>
        ) : (
          <>
            {/* A — Risorse stabili soggette al limite */}
            <details id="dir-a-2027" open className={fund2027Surface}>
              <summary className="cursor-pointer text-lg font-semibold flex flex-wrap items-center gap-2">
                <span>A · Risorse stabili soggette al limite art. 23, c. 2</span>
                <span className={badgeInclusa}>Inclusa</span>
              </summary>
              <div className="mt-4 space-y-4">
                <div className={fund2027Panel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={badgeInclusa}>Inclusa</span>
                    <span className="text-xs text-slate-600">{RIF_CCNL_DIR_17122020_ART57C2A}</span>
                  </div>
                  {renderDirField(
                    'st_art57c2a_CCNL2020_unicoImporto2020',
                    '1. Importo unico consolidato 2020 (certe e stabili certificate) (€)',
                    data.st_art57c2a_CCNL2020_unicoImporto2020
                  )}
                  <div className="space-y-1.5 text-xs text-slate-700">
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5 rounded border-slate-300 text-red-800 focus:ring-red-800"
                        disabled={isClosed}
                        checked={d27.base2020IncludesRia === true}
                        onChange={event => updateDir2027({ base2020IncludesRia: event.target.checked })}
                      />
                      <span>
                        L’importo unico 2020 comprende già la RIA cessati fino al 31.12.2020 (evidenzia come «di cui» senza sommare due volte)
                      </span>
                    </label>
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5 rounded border-slate-300 text-red-800 focus:ring-red-800"
                        disabled={isClosed}
                        checked={d27.base2020Includes153 === true}
                        onChange={event => updateDir2027({ base2020Includes153: event.target.checked })}
                      />
                      <span>
                        L’importo unico 2020 comprende già l’1,53% MS 2015 (scorpora la quota dal soggetto al limite all’escluso senza duplicare)
                      </span>
                    </label>
                  </div>
                  {(d27.base2020IncludesRia || d27.base2020Includes153) && (
                    <p className="text-xs text-slate-600">
                      Quota 2020 rilevante al limite dopo lo scorporo: <strong>{formatCurrency(analysis.base2020SubjectScorporato)}</strong>
                    </p>
                  )}
                  {analysis.baseOverlapIssue && (
                    <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-xs font-semibold text-red-900">
                      {analysis.baseOverlapIssue}
                    </p>
                  )}
                </div>

                <div className={fund2027Panel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={d27.base2020IncludesRia ? badgeCondizionale : badgeInclusa}>
                      {d27.base2020IncludesRia ? 'Di cui · già nel consolidato 2020' : 'Inclusa'}
                    </span>
                    <span className="text-xs text-slate-600">Art. 57, c. 2, lett. a), CCNL 17.12.2020</span>
                  </div>
                  {renderDirField(
                    'st_art57c2a_CCNL2020_riaPersonaleCessato2020',
                    '2. RIA dei dirigenti cessati fino al 31.12.2020 (€)',
                    data.st_art57c2a_CCNL2020_riaPersonaleCessato2020
                  )}
                </div>

                <div className={fund2027Panel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={badgeInclusa}>Inclusa</span>
                    <span className="text-xs text-slate-600">{RIF_CCNL_DIR_17122020_ART57C2C}</span>
                  </div>
                  {renderDirField(
                    'st_art57c2c_CCNL2020_riaCessatidallAnnoSuccessivo',
                    '4. RIA dei dirigenti cessati dal 2021 (base annua + 13ª, dall’anno successivo) (€)',
                    data.st_art57c2c_CCNL2020_riaCessatidallAnnoSuccessivo
                  )}
                </div>

                <div className={fund2027Panel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={badgeInclusa}>Inclusa</span>
                    <span className="text-xs text-slate-600">{RIF_CCNL_DIR_17122020_ART57C2E}</span>
                  </div>
                  {renderDirField(
                    'st_art57c2e_CCNL2020_risorseAutonomeStabili',
                    '5. Risorse autonome stabili per scelte organizzative e gestionali (anche a fronte capienza art. 33 D.L. 34/2019) (€)',
                    data.st_art57c2e_CCNL2020_risorseAutonomeStabili
                  )}
                </div>

                <div className={fund2027Panel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={badgeInclusa}>Inclusa</span>
                    <span className="text-xs text-slate-600">Art. 57, c. 5, CCNL 17.12.2020</span>
                  </div>
                  {render2027Field(
                    'primaIstituzione',
                    '8. Risorse assegnate in occasione della prima istituzione della dirigenza (€)',
                    d27.primaIstituzione
                  )}
                  <p className="text-xs text-slate-600">
                    Non deroga automaticamente al tetto del 2016: possono rendersi necessarie compensazioni con le altre componenti accessorie dell’ente.
                  </p>
                </div>

                <SectionTotal label="Totale Sezione A · Risorse stabili soggette al limite" total={analysis.sectionASubject} />
              </div>
            </details>

            {/* B — Risorse stabili escluse dal limite */}
            <details id="dir-b-2027" open className={fund2027Surface}>
              <summary className="cursor-pointer text-lg font-semibold flex flex-wrap items-center gap-2">
                <span>B · Risorse stabili escluse dal limite (incrementi contrattuali)</span>
                <span className={badgeEsclusa}>Esclusa · Art. 11 D.L. 135/2018</span>
              </summary>
              <div className="mt-4 space-y-4">
                <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-3">
                  <summary className="cursor-pointer font-semibold text-slate-900">
                    Calcolatore rapido degli incrementi contrattuali esclusi (MS 2015, 2018 e 2021)
                  </summary>
                  <p className="text-slate-600">
                    Inserisci i monti salari della sola dirigenza. Il <strong>2,01% MS 2018</strong> sostituisce lo 0,46% (le due percentuali non si sommano).
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {render2027Field('ms2015', 'Monte salari dirigenza 2015 (€)', d27.ms2015)}
                    {render2027Field('ms2018', 'Monte salari dirigenza 2018 (€)', d27.ms2018)}
                    {render2027Field('ms2021', 'Monte salari dirigenza 2021 (€)', d27.ms2021)}
                  </div>
                  <div className="grid gap-2 rounded border border-slate-200 bg-white p-2.5 sm:grid-cols-3">
                    <span>1,53% MS 2015: <strong>{formatCurrency(ms15Calc)}</strong></span>
                    <span>2,01% MS 2018: <strong>{formatCurrency(ms201Calc)}</strong></span>
                    <span>3,05% MS 2021: <strong>{formatCurrency(ms305Calc)}</strong></span>
                    <span>0,22% MS 2018 (Sez. D): <strong>{formatCurrency(ms022_18Calc)}</strong></span>
                    <span>0,22% MS 2021 (Sez. D): <strong>{formatCurrency(ms022_21Calc)}</strong></span>
                  </div>
                  {!isClosed && (
                    <button type="button" className={btnCls} onClick={applyCalculatorAmounts}>
                      Applica importi calcolati al Fondo Dirigenza
                    </button>
                  )}
                </details>

                <div className={fund2027Panel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={badgeEsclusa}>Esclusa</span>
                    <span className="text-xs text-slate-600">{RIF_CCNL_DIR_17122020_ART56C1} · dal 01.01.2018</span>
                  </div>
                  {renderDirField(
                    'st_art56c1_CCNL2020_incremento1_53MonteSalari2015',
                    '3. Incremento dell’1,53% del monte salari 2015 (€)',
                    data.st_art56c1_CCNL2020_incremento1_53MonteSalari2015
                  )}
                </div>

                <div className={fund2027Panel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={badgeEsclusa}>Esclusa</span>
                    <span className="text-xs text-slate-600">{RIF_CCNL_DIR_16072024_ART39C1} · dal 01.01.2021</span>
                  </div>
                  {renderDirField(
                    'st_art39c1_CCNL2024_incremento2_01MonteSalari2018',
                    '6. Incremento del 2,01% del monte salari 2018 (sostituisce lo 0,46%) (€)',
                    data.st_art39c1_CCNL2024_incremento2_01MonteSalari2018
                  )}
                </div>

                <div className={fund2027Panel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={badgeEsclusa}>Esclusa</span>
                    <span className="text-xs text-slate-600">{RIF_CCNL_DIR_2022_2024_ART24C1} · dal 01.01.2024</span>
                  </div>
                  {renderDirField(
                    'st_art24c1_CCNL2022_2024_incremento3_05MonteSalari2021',
                    '7. Incremento stabile del 3,05% del monte salari 2021 (€)',
                    data.st_art24c1_CCNL2022_2024_incremento3_05MonteSalari2021
                  )}
                </div>

                <SectionTotal label="Totale Sezione B · Risorse stabili escluse dal limite" total={analysis.sectionBExcluded} />
              </div>
            </details>

            {/* C — Risorse variabili soggette al limite */}
            <details id="dir-c-2027" className={fund2027Surface}>
              <summary className="cursor-pointer text-lg font-semibold flex flex-wrap items-center gap-2">
                <span>C · Risorse variabili soggette al limite art. 23, c. 2</span>
                <span className={badgeInclusa}>Inclusa</span>
              </summary>
              <div className="mt-4 space-y-4">
                <div className={fund2027Panel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={badgeInclusa}>Inclusa · una tantum</span>
                    <span className="text-xs text-slate-600">Art. 57, c. 2, lett. c), CCNL 17.12.2020</span>
                  </div>
                  {render2027Field(
                    'rateiRiaAnnoPrecedente',
                    '9. Ratei di RIA dei dirigenti cessati nell’anno precedente (mensilità residue + 13ª, frazioni > 15 gg) (€)',
                    d27.rateiRiaAnnoPrecedente
                  )}
                </div>

                <div className={fund2027Panel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={badgeInclusa}>Inclusa</span>
                    <span className="text-xs text-slate-600">Art. 57, c. 2, lett. e), CCNL 17.12.2020</span>
                  </div>
                  {renderDirField(
                    'va_art57c2e_CCNL2020_risorseAutonomeVariabili',
                    '10. Stanziamenti aggiuntivi annuali autonomi per scelte organizzative e gestionali (€)',
                    data.va_art57c2e_CCNL2020_risorseAutonomeVariabili
                  )}
                </div>

                <div className={fund2027Panel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={badgeInclusa}>Inclusa · limite 2013</span>
                    <span className="text-xs text-slate-600">Art. 9, D.L. 90/2014 · Corte dei conti SS.RR. n. 56/CONTR/2011</span>
                  </div>
                  {render2027Field(
                    'avvocaturaSpeseCompensate',
                    '24. Compensi professionali avvocatura interna per cause favorevoli con compensazione delle spese (€)',
                    d27.avvocaturaSpeseCompensate
                  )}
                </div>

                {(data.va_art33c2_DL34_2019_incrementoDeroga ?? 0) > 0 && (
                  <div className={fund2027Panel}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={badgeInclusa}>Inclusa nel limite rideterminato</span>
                      <span className="text-xs text-slate-600">{RIF_ART33_DL34_2019} · Art. 57, c. 2, lett. e), CCNL 17.12.2020</span>
                    </div>
                    {renderDirField(
                      'va_art33c2_DL34_2019_incrementoDeroga',
                      'Stanziamento residuo da ex art. 33 D.L. 34/2019 (consigliato spostarlo nella voce 5 o 10 ex art. 57, c. 2, lett. e) (€)',
                      data.va_art33c2_DL34_2019_incrementoDeroga
                    )}
                  </div>
                )}

                <SectionTotal label="Totale Sezione C · Risorse variabili soggette al limite" total={analysis.sectionCSubject} />
              </div>
            </details>

            {/* D — Risorse variabili escluse dal limite */}
            <details id="dir-d-2027" className={fund2027Surface}>
              <summary className="cursor-pointer text-lg font-semibold flex flex-wrap items-center gap-2">
                <span>D · Risorse variabili escluse dal limite art. 23, c. 2</span>
                <span className={badgeEsclusa}>Esclusa</span>
              </summary>
              <div className="mt-4 space-y-4">
                <div className={fund2027Panel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={badgeEsclusa}>Esclusa</span>
                    <span className="text-xs text-slate-600">Art. 39, c. 3, CCNL 16.07.2024 · Art. 1, c. 604, L. 234/2021</span>
                  </div>
                  {renderDirField(
                    'va_art39c2_CCNL2024_incremento0_22MonteSalari2018_valorizzazione',
                    '11. Incremento fino allo 0,22% del monte salari 2018 (dal 2022) (€)',
                    data.va_art39c2_CCNL2024_incremento0_22MonteSalari2018_valorizzazione
                  )}
                </div>

                <div className={fund2027Panel}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={badgeEsclusa}>Esclusa</span>
                    <span className="text-xs text-slate-600">{RIF_CCNL_DIR_2022_2024_ART24C3} · Art. 1, c. 121, L. 207/2024 (risultato)</span>
                  </div>
                  {renderDirField(
                    'va_art24c3_CCNL2022_2024_incremento0_22MonteSalari2021',
                    '12. Incremento fino allo 0,22% del monte salari 2021 (cumulabile con lo 0,22% 2018) (€)',
                    data.va_art24c3_CCNL2022_2024_incremento0_22MonteSalari2021
                  )}
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className={fund2027Panel}>
                    <span className="text-xs text-slate-600">Art. 1, c. 1091, L. 145/2018</span>
                    {render2027Field(
                      'incentiviImuTari',
                      '20. Incentivi recupero evasione IMU e TARI (max 5% gettito) (€)',
                      d27.incentiviImuTari
                    )}
                  </div>
                  <div className={fund2027Panel}>
                    <span className="text-xs text-slate-600">Art. 45, D.Lgs. 36/2023 · D.Lgs. 209/2024 · D.L. 73/2025 (ANAC 38/2025)</span>
                    {render2027Field(
                      'incentiviFunzioniTecniche',
                      '22. Incentivi per funzioni tecniche nuovo Codice appalti (€)',
                      d27.incentiviFunzioniTecniche
                    )}
                  </div>
                </div>

                <div className={fund2027Panel}>
                  <span className="text-xs text-slate-600">Art. 9, D.L. 90/2014</span>
                  {render2027Field(
                    'avvocaturaSpeseRecuperate',
                    '23. Compensi professionali avvocatura interna da spese recuperate da controparte soccombente (€)',
                    d27.avvocaturaSpeseRecuperate
                  )}
                </div>

                {/* Voci PNRR 2023-2026 con avviso di scadenza */}
                <details open={analysis.hasPnrr2026Values} className="rounded-lg border border-amber-200 bg-amber-50/40 p-3 space-y-3">
                  <summary className="cursor-pointer font-semibold text-sm text-amber-950">
                    Deroghe PNRR 2023–2026 (non consolidabili sul 2027 salvo proroga legislativa)
                  </summary>
                  <p className="text-xs text-amber-900">
                    Le facoltà ex art. 8, commi 3–5, D.L. 13/2023 (conv. L. 41/2023) operano ordinariamente per gli anni 2023–2026. Non riproporle sul 2027 in assenza di proroga normativa.
                  </p>
                  {renderDirField(
                    'va_dl13_2023_art8c3_incrementoPNRR',
                    '13. Incremento straordinario fino al 5% della componente stabile 2016 del Fondo dirigenza per PNRR (art. 8, cc. 3–4, D.L. 13/2023) (€)',
                    data.va_dl13_2023_art8c3_incrementoPNRR
                  )}
                  {render2027Field(
                    'incentiviFunzioniTecnichePnrr',
                    '21. Incentivi per funzioni tecniche relativi a PNRR e PNC (art. 8, c. 5, D.L. 13/2023 — distinto dal 5%) (€)',
                    d27.incentiviFunzioniTecnichePnrr
                  )}
                  {analysis.hasPnrr2026Values && (
                    <label className="flex items-start gap-2 text-xs font-medium text-amber-950 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5 rounded border-amber-400 text-red-800 focus:ring-red-800"
                        disabled={isClosed}
                        checked={d27.pnrrExtensionConfirmed === true}
                        onChange={event => updateDir2027({ pnrrExtensionConfirmed: event.target.checked })}
                      />
                      <span>Confermo che l’ente applica una specifica proroga legislativa vigente per il 2027</span>
                    </label>
                  )}
                </details>

                <SectionTotal label="Totale Sezione D · Risorse variabili escluse dal limite" total={analysis.sectionDExcluded} />
              </div>
            </details>

            {/* E — Fonti a classificazione condizionale (4 stati) */}
            <details id="dir-e-2027" open className={fund2027Surface}>
              <summary className="cursor-pointer text-lg font-semibold flex flex-wrap items-center gap-2">
                <span>E · Risorse a classificazione condizionale (4 stati · Sez. 11)</span>
                <span className={badgeCondizionale}>Inclusa / Esclusa / Mista / Da verificare</span>
              </summary>
              <div className="mt-4 space-y-4">
                {analysis.hasLegacyConditionalValues && (
                  <div
                    role="alert"
                    data-testid="dirigenza-legacy-conditional-alert"
                    className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-2"
                  >
                    <p className="font-semibold">
                      Rilevate voci nei campi condizionali pregressi (2025/2026): puoi convertirle nella tabella a 4 stati
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(data.va_art57c2b_CCNL2020_risorseLeggeSponsor ?? 0) > 0 && !isClosed && (
                        <button
                          type="button"
                          className="rounded border border-amber-700 bg-white px-2.5 py-1 font-semibold hover:bg-amber-100"
                          onClick={() => convertLegacyToConditional('va_art57c2b_CCNL2020_risorseLeggeSponsor', 'C.02', 'ESCLUSA')}
                        >
                          Converti Sponsor/Legge ({formatCurrency(data.va_art57c2b_CCNL2020_risorseLeggeSponsor)})
                        </button>
                      )}
                      {(data.va_art57c2d_CCNL2020_sommeOnnicomprensivita ?? 0) > 0 && !isClosed && (
                        <button
                          type="button"
                          className="rounded border border-amber-700 bg-white px-2.5 py-1 font-semibold hover:bg-amber-100"
                          onClick={() => convertLegacyToConditional('va_art57c2d_CCNL2020_sommeOnnicomprensivita', 'C.01', 'INCLUSA')}
                        >
                          Converti Onnicomprensività ({formatCurrency(data.va_art57c2d_CCNL2020_sommeOnnicomprensivita)})
                        </button>
                      )}
                      {(data.va_compensiExLege_rilevanti ?? 0) > 0 && !isClosed && (
                        <button
                          type="button"
                          className="rounded border border-amber-700 bg-white px-2.5 py-1 font-semibold hover:bg-amber-100"
                          onClick={() => convertLegacyToConditional('va_compensiExLege_rilevanti', 'C.12', 'INCLUSA')}
                        >
                          Converti Ex lege rilevanti ({formatCurrency(data.va_compensiExLege_rilevanti)})
                        </button>
                      )}
                      {(data.va_compensiExLege_nonRilevanti ?? 0) > 0 && !isClosed && (
                        <button
                          type="button"
                          className="rounded border border-amber-700 bg-white px-2.5 py-1 font-semibold hover:bg-amber-100"
                          onClick={() => convertLegacyToConditional('va_compensiExLege_nonRilevanti', 'C.12', 'ESCLUSA')}
                        >
                          Converti Ex lege esclusi ({formatCurrency(data.va_compensiExLege_nonRilevanti)})
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {analysis.conditionalBreakdowns.map(({ item, effectiveStatus, subject, excluded, prudential, issue }) => {
                  const spec = dirigenzaConditionalByCode[item.code];
                  return (
                    <article
                      key={item.id}
                      data-testid="dirigenza-conditional-row"
                      className="space-y-2 rounded-xl border border-slate-200 bg-white p-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">
                            {item.code} · {item.title?.trim() || spec?.label}
                          </h4>
                          <p className="text-xs text-slate-600">{spec?.normativeSource}</p>
                        </div>
                        <span className={statusBadgeClass[effectiveStatus]}>
                          {effectiveStatus} · {dirigenzaConditionalStatusLabels[effectiveStatus]}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
                        <span><strong>Importo totale:</strong> {formatCurrency(item.amount)}</span>
                        <span><strong>Quota nel limite:</strong> {formatCurrency(subject)}</span>
                        <span><strong>Quota esclusa:</strong> {formatCurrency(excluded)}</span>
                        {prudential > 0 && (
                          <span className="font-semibold text-amber-900">
                            Computo prudenziale nel limite: {formatCurrency(prudential)}
                          </span>
                        )}
                      </div>
                      {item.exclusionReference?.trim() && (
                        <p className="text-xs text-slate-600">
                          <strong>Riferimento normativo/giurisprudenziale:</strong> {item.exclusionReference}
                        </p>
                      )}
                      {issue && <p className="text-xs font-medium text-amber-900">{fundMessage(issue)}</p>}
                      {!isClosed && (
                        <div className="flex flex-wrap gap-3 pt-1">
                          <button
                            type="button"
                            className={linkCls}
                            onClick={() => setEditingConditional(item)}
                          >
                            Modifica
                          </button>
                          <button
                            type="button"
                            className={linkCls}
                            onClick={() => {
                              if (editingConditional?.id === item.id) setEditingConditional(undefined);
                              updateDir2027({
                                conditionalItems: (d27.conditionalItems ?? []).filter(r => r.id !== item.id),
                              });
                            }}
                          >
                            Rimuovi
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}

                <DirigenzaConditionalPanel
                  editing={editingConditional}
                  disabled={isClosed}
                  onCancelEdit={() => setEditingConditional(undefined)}
                  onConfirm={row => {
                    if (editingConditional) {
                      updateDir2027({
                        conditionalItems: (d27.conditionalItems ?? []).map(item =>
                          item.id === editingConditional.id
                            ? { ...item, ...row, id: editingConditional.id }
                            : item
                        ),
                      });
                      setEditingConditional(undefined);
                    } else {
                      updateDir2027({
                        conditionalItems: [
                          ...(d27.conditionalItems ?? []),
                          { id: crypto.randomUUID(), ...row },
                        ],
                      });
                    }
                  }}
                />
              </div>
            </details>

            {/* F — Residui e arretrati contrattuali */}
            <details id="dir-f-2027" className={fund2027Surface}>
              <summary className="cursor-pointer text-lg font-semibold flex flex-wrap items-center gap-2">
                <span>F · Residui anno precedente e arretrati contrattuali</span>
                <span className={badgeEsclusa}>Esclusa · Una tantum</span>
              </summary>
              <div className="mt-4 space-y-4">
                <div className={fund2027Panel}>
                  <span className="text-xs text-slate-600">{RIF_CCNL_DIR_17122020_ART57C3}</span>
                  {renderDirField(
                    'va_art57c3_CCNL2020_residuiAnnoPrecedente',
                    '28. Residui del Fondo dell’anno precedente legittimamente riportabili (€)',
                    data.va_art57c3_CCNL2020_residuiAnnoPrecedente
                  )}
                  <p className="text-xs text-slate-600">
                    Non sono riportabili: stanziamenti privi dei presupposti, variabili non maturate, vincoli venuti meno o somme da costituzione illegittima.
                  </p>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className={fund2027Panel}>
                    {renderDirField(
                      'va_art39c1_CCNL2024_recupero0_46MonteSalari2018_2020',
                      'Arretrati 0,46% MS 2018 (anno 2020) (€)',
                      data.va_art39c1_CCNL2024_recupero0_46MonteSalari2018_2020
                    )}
                    {renderDirField(
                      'va_art39c1_CCNL2024_recupero2_01MonteSalari2018_2021_2023',
                      'Arretrati 2,01% MS 2018 (triennio 2021–2023) (€)',
                      data.va_art39c1_CCNL2024_recupero2_01MonteSalari2018_2021_2023
                    )}
                  </div>
                  <div className={fund2027Panel}>
                    {render2027Field('arretrati153Ms2015', 'Arretrati 1,53% MS 2015 (CCNL 17.12.2020) (€)', d27.arretrati153Ms2015)}
                    {render2027Field('arretrati305Ms2021', 'Arretrati 3,05% MS 2021 (CCNL 23.02.2026) (€)', d27.arretrati305Ms2021)}
                    {render2027Field('arretrati022Ms2018', 'Annualità pregresse 0,22% MS 2018 (€)', d27.arretrati022Ms2018)}
                    {render2027Field('arretrati022Ms2021', 'Annualità pregresse 0,22% MS 2021 (€)', d27.arretrati022Ms2021)}
                  </div>
                </div>

                <SectionTotal label="Totale Sezione F · Residui e arretrati esclusi" total={analysis.sectionFExcluded} />
              </div>
            </details>

            {/* G — Decurtazioni, limiti, utilizzi e promemoria */}
            <details id="dir-g-2027" open className={fund2027Surface}>
              <summary className="cursor-pointer text-lg font-semibold flex flex-wrap items-center gap-2">
                <span>G · Limite art. 23, decurtazioni e utilizzi del Fondo</span>
                <span className={badgeAvviso}>Controllo e utilizzi</span>
              </summary>
              <div className="mt-4 space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className={fund2027Panel}>
                    <span className="text-xs text-slate-600">{RIF_ART23_DLGS75_2017}</span>
                    {renderDirField(
                      'lim_art23c2_DLGS75_2017_adeguamentoAnnualeTetto2016',
                      'Decurtazione / adeguamento annuale per il rispetto del tetto 2016 (negativo per ridurre) (€)',
                      data.lim_art23c2_DLGS75_2017_adeguamentoAnnualeTetto2016,
                      { signed: true }
                    )}
                  </div>
                  <div className={fund2027Panel}>
                    <span className="text-xs text-slate-600">{RIF_DL16_2014_ART4}</span>
                    {renderDirField(
                      'lim_art4_DL16_2014_misureMancatoRispettoVincoli',
                      'Decurtazione per mancato rispetto vincoli / piani recupero art. 4 D.L. 16/2014 (da sottrarre) (€)',
                      data.lim_art4_DL16_2014_misureMancatoRispettoVincoli
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-600">
                  Nota: gli incarichi ex <strong>art. 110 TUEL</strong> e le eventuali indennità ad personam, anche se collocati contabilmente fuori Fondo, concorrono al limite complessivo dell’ente; eventuali trasferimenti di funzioni/dirigenti (artt. 30–31 D.Lgs. 165/2001) vanno neutralizzati tra ente cedente e ricevente.
                </p>

                <div className={fund2027Panel}>
                  <h4 className="text-sm font-semibold text-[#1b0e0e]">
                    Utilizzi del Fondo Dirigenza (non sommati alle fonti di finanziamento)
                  </h4>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div>
                      {render2027Field(
                        'welfareIntegrativo',
                        'Welfare integrativo dal Fondo (art. 15 CCNL 23.02.2026 · max 2,5%) (€)',
                        d27.welfareIntegrativo
                      )}
                      <p className="mt-1 text-xs text-slate-600">
                        Soglia max 2,5%: <strong data-testid="dir-welfare-max">{formatCurrency(analysis.welfareMax25)}</strong>
                      </p>
                      {analysis.welfareExceedsLimit && (
                        <p role="alert" data-testid="dir-welfare-exceed-alert" className="mt-1 text-xs font-semibold text-red-800">
                          Supera il limite del 2,5% delle disponibilità del Fondo.
                        </p>
                      )}
                    </div>
                    <div>
                      {renderDirField(
                        'u_art64c1_CCNL2024_coperturaInterimDirigenziale',
                        'Copertura incarichi dirigenziali ad interim (Art. 40 CCNL 16.07.2024) (€)',
                        data.u_art64c1_CCNL2024_coperturaInterimDirigenziale
                      )}
                    </div>
                    <div>
                      {renderDirField(
                        'u_art24c2_CCNL2026_arretratiRisultato',
                        'Arretrati retribuzione di risultato (Art. 24, c. 2, CCNL 23.02.2026) (€)',
                        data.u_art24c2_CCNL2026_arretratiRisultato
                      )}
                    </div>
                  </div>
                </div>

                <details className="rounded border border-slate-200 bg-white p-3 text-xs text-slate-700">
                  <summary className="cursor-pointer font-semibold text-slate-900">
                    Norme e istituti che NON costituiscono autonome fonti di finanziamento (Sez. 9)
                  </summary>
                  <ul className="mt-2 space-y-1">
                    {dirigenzaNonSourceInstitutes.map(item => (
                      <li key={item.institute}>
                        <strong>{item.institute}</strong> ({item.reference}) → {item.treatment}
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
            </details>

            {/* Prospetto riepilogativo e conferma integrata #risorse2027-dirigenza */}
            <section id="dir-prospetto-2027" className={fund2027Surface} aria-label="Prospetto riepilogativo Dirigenza 2027">
              <h3 className="text-lg font-semibold text-[#1b0e0e]">
                Prospetto riepilogativo Dirigenza 2027 e conferma per la verifica del limite
              </h3>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 flex flex-col items-center justify-center">
                  <span className="text-xs text-slate-500 font-medium text-center uppercase">Totale Risorse Nette</span>
                  <span data-testid="dir-kpi-net-total" className="text-xl font-bold text-slate-800 mt-1">
                    {formatCurrency(analysis.netTotal)}
                  </span>
                </div>
                <div className="bg-red-50 p-4 rounded-lg shadow-sm border border-red-100 flex flex-col items-center justify-center">
                  <span className="text-xs text-red-700 font-medium text-center uppercase">Quota Soggetta Netta Art. 23</span>
                  <span data-testid="dir-kpi-subject-net" className="text-xl font-bold text-red-700 mt-1">
                    {formatCurrency(analysis.subjectNet ?? undefined)}
                  </span>
                </div>
                <div className="bg-emerald-50 p-4 rounded-lg shadow-sm border border-emerald-100 flex flex-col items-center justify-center">
                  <span className="text-xs text-emerald-700 font-medium text-center uppercase">Quota Esclusa Netta</span>
                  <span data-testid="dir-kpi-excluded-net" className="text-xl font-bold text-emerald-700 mt-1">
                    {formatCurrency(analysis.excludedNet ?? undefined)}
                  </span>
                </div>
                <div className="bg-amber-50 p-4 rounded-lg shadow-sm border border-amber-100 flex flex-col items-center justify-center">
                  <span className="text-xs text-amber-800 font-medium text-center uppercase">Prudenziale Da Verificare</span>
                  <span data-testid="dir-kpi-prudential" className="text-xl font-bold text-amber-900 mt-1">
                    {formatCurrency(analysis.prudentialSubject)}
                  </span>
                </div>
              </div>

              {reconciliation.status === 'MISMATCH' && (
                <p className="mt-3 text-xs text-amber-900">
                  Il totale registrato in precedenza non coincide con le singole voci. La verifica considera il totale ricalcolato senza modificare gli importi registrati.
                </p>
              )}

              {analysis.validationIssues.length > 0 && (
                <div className="mt-3">
                  <StatusAlert
                    variant="error"
                    data-testid="dir-validation-issues"
                    title="Rilievi aperti (la riga Dirigenza resta «Proposto in bozza»)"
                  >
                    <ul className="list-disc pl-5 space-y-0.5 text-xs">
                      {analysis.validationIssues.map((issue, idx) => <li key={`${issue}-${idx}`}>{fundMessage(issue)}</li>)}
                    </ul>
                  </StatusAlert>
                </div>
              )}

              <section
                id="risorse2027-dirigenza"
                tabIndex={-1}
                className={'mt-4 scroll-mt-36 space-y-3 ' + fund2027Panel}
                aria-label="Conferma del Fondo Dirigenza per la verifica del limite art. 23, c. 2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-base font-semibold text-slate-900">
                    Conferma del Fondo Dirigenza per la verifica del limite art. 23, c. 2
                  </h4>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={dirEvidence.confirmed === true ? badgeEsclusa : badgeAvviso}>
                      {dirEvidence.confirmed === true ? 'Confermato' : 'Da confermare'}
                    </span>
                    {dirEvidence.forecast === true && (
                      <span className={badgeCondizionale}>Previsionale</span>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-700">
                  Questa conferma non modifica gli importi: attesta il riscontro sugli atti delle quote dirigenziali indicate (compresi gli eventuali zeri) e abilita lo stato «Documentato» quando tutte le fonti condizionali sono qualificate.
                </p>
                <fieldset disabled={isClosed} className="space-y-3">
                  <div className="space-y-2 text-sm text-slate-800">
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-1 rounded border-slate-300 text-red-800 focus:ring-red-800"
                        checked={dirEvidence.confirmed === true}
                        onChange={event => editDirEvidence({ confirmed: event.target.checked })}
                      />
                      <span>Ho verificato sugli atti le quote indicate, compresi gli eventuali zeri</span>
                    </label>
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-1 rounded border-slate-300 text-red-800 focus:ring-red-800"
                        checked={dirEvidence.forecast === true}
                        onChange={event => editDirEvidence({ forecast: event.target.checked })}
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
                      <span>Vuoi introdurre i riferimenti documentali e note del Fondo Dirigenza?</span>
                      <span className="text-slate-400">(facoltativo)</span>
                    </label>
                    {showDocSources && (
                      <div className="mt-2 grid gap-3 rounded-lg border border-slate-200 bg-white p-3 md:grid-cols-2">
                        <DocumentReference2027
                          label="Atto e riferimento · Fondo dirigenza"
                          value={dirEvidence.source}
                          onChange={source => editDirEvidence({ source })}
                        />
                        <label className="block text-sm font-medium">
                          Note, quote già comprese o precisazioni · Fondo dirigenza
                          <textarea
                            className={inputCls}
                            value={dirEvidence.reason ?? ''}
                            placeholder="Facoltativo"
                            onChange={event => editDirEvidence({ reason: event.target.value })}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </fieldset>
                <div className="flex flex-wrap gap-4">
                  <button type="button" className={linkCls} onClick={() => openSplit('quadro-risorse-2027')}>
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
          </>
        )}

        <div className="fixed bottom-0 left-0 lg:left-16 right-0 p-4 bg-[#fcf8f8]/80 backdrop-blur-sm border-t border-t-[#f3e7e8] shadow-[0_-4px_10px_rgba(0,0,0,0.05)] z-20">
          <div className="max-w-[960px] mx-auto flex justify-between items-center md:pl-52 xl:pl-24 2xl:pl-0">
            <span className="text-lg font-bold text-[#1b0e0e]">TOTALE RISORSE DISPONIBILI:</span>
            <span data-testid="dir-sticky-total" className="text-2xl font-bold text-[#ea2832]">
              {formatCurrency(analysis.netTotal)}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // -- VISTA LEGACY 2025 / 2026 INVARIATA --
  const sommaRisorseStabili =
    (data.st_art57c2a_CCNL2020_unicoImporto2020 || 0) +
    (data.st_art57c2a_CCNL2020_riaPersonaleCessato2020 || 0) +
    (data.st_art56c1_CCNL2020_incremento1_53MonteSalari2015 || 0) +
    (data.st_art57c2c_CCNL2020_riaCessatidallAnnoSuccessivo || 0) +
    (data.st_art57c2e_CCNL2020_risorseAutonomeStabili || 0) +
    (data.st_art39c1_CCNL2024_incremento2_01MonteSalari2018 || 0) +
    (data.st_art24c1_CCNL2022_2024_incremento3_05MonteSalari2021 || 0);

  const sommaRisorseVariabili =
    (data.va_art57c2b_CCNL2020_risorseLeggeSponsor || 0) +
    (data.va_art57c2d_CCNL2020_sommeOnnicomprensivita || 0) +
    (data.va_art57c2e_CCNL2020_risorseAutonomeVariabili || 0) +
    (data.va_art57c3_CCNL2020_residuiAnnoPrecedente || 0) +
    (data.va_dl13_2023_art8c3_incrementoPNRR || 0) +
    (data.va_art39c1_CCNL2024_recupero0_46MonteSalari2018_2020 || 0) +
    (data.va_art39c1_CCNL2024_recupero2_01MonteSalari2018_2021_2023 || 0) +
    (data.va_art39c2_CCNL2024_incremento0_22MonteSalari2018_valorizzazione || 0) +
    (data.va_art33c2_DL34_2019_incrementoDeroga || 0) +
    (data.va_art24c3_CCNL2022_2024_incremento0_22MonteSalari2021 || 0) +
    (data.va_compensiExLege_rilevanti || 0) +
    (data.va_compensiExLege_nonRilevanti || 0);

  const hasDirigenza = state.fundData.annualData.hasDirigenza;
  const dirigenzaArt23 = resolveDirigenzaArt23Subject(data, hasDirigenza === undefined ? false : hasDirigenza);
  const reconciliation = reconcileDirigenzaArt23Cache(dirigenzaArt23, data.lim_totaleParzialeRisorseConfrontoTetto2016);
  const lim_totaleParzialeRisorseConfrontoTetto2016_calculated = dirigenzaArt23.subjectAmount ?? undefined;

  const totaleRisorseEffettivamenteDisponibili =
    sommaRisorseStabili +
    sommaRisorseVariabili +
    (data.lim_art23c2_DLGS75_2017_adeguamentoAnnualeTetto2016 || 0) -
    (data.lim_art4_DL16_2014_misureMancatoRispettoVincoli || 0);

  const totaleRisorseEscluseDalLimite = dirigenzaArt23.excludedAmount ?? undefined;

  const infoTotaleRisorseRilevantiLimite = `Calcolato automaticamente come somma di: Unico Importo 2020, RIA Personale Cessato 2020, RIA Cessati Anno Successivo, Risorse Autonome Stabili, Somme Onnicomprensività, Risorse Autonome Variabili, Incremento Deroga DL 34/2019, Compensi ex Lege Rilevanti. Valore base: ${formatCurrency(lim_totaleParzialeRisorseConfrontoTetto2016_calculated)}.`;

  return (
    <div className="space-y-8 pb-20">
      <h2 className="text-[#1b0e0e] tracking-light text-2xl sm:text-[30px] font-bold leading-tight">Fondo Dirigenza</h2>
      <Current2027EvidenceFields id="dirigenza" />

      {isClosed && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl flex items-center gap-3 text-amber-900 text-sm font-medium shadow-sm">
          <span className="text-xl">🔒</span>
          <div>
            <strong>Annualità Chiusa (Sola Lettura):</strong> Questo esercizio è stato definitivamente chiuso. Tutte le modifiche sono disabilitate per garantire l'immutabilità dei dati storici.
          </div>
        </div>
      )}

      <Card title="RISORSE STABILI" className="mb-6" isCollapsible={true} defaultCollapsed={false}>
        <FundingItem<FondoDirigenzaData> id="st_art57c2a_CCNL2020_unicoImporto2020" description="Unico importo annuale nel quale confluiscono tutte le risorse certe e stabili -negli importi certificati dagli organi di controllo interno di cui all’art. 40-bis, comma 1 del d. lgs. n. 165/2001 - destinate a retribuzione di posizione e di risultato nell’anno di sottoscrizione del presente CCNL (2020)." riferimentoNormativo={RIF_CCNL_DIR_17122020_ART57C2A} value={data.st_art57c2a_CCNL2020_unicoImporto2020} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="st_art57c2a_CCNL2020_riaPersonaleCessato2020" description="La RIA del personale dirigenziale cessato fino al 31 dicembre del 2020." riferimentoNormativo={RIF_CCNL_DIR_17122020_ART57C2A} value={data.st_art57c2a_CCNL2020_riaPersonaleCessato2020} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="st_art56c1_CCNL2020_incremento1_53MonteSalari2015" description="A decorrere dal 1° gennaio 2018, le risorse destinate alla retribuzione di posizione e di risultato di cui all’art. 5 del CCNL del 3/8/2010 (biennio economico 2008-2009) per l’Area II, sono incrementate di una percentuale pari all’1,53% da calcolarsi sul monte salari anno 2015, relativo ai dirigenti di cui alla presente Sezione (non soggetto al limite del salario accessorio)." riferimentoNormativo={RIF_CCNL_DIR_17122020_ART56C1} value={data.st_art56c1_CCNL2020_incremento1_53MonteSalari2015} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="st_art57c2c_CCNL2020_riaCessatidallAnnoSuccessivo" description="Importo corrispondente alle retribuzioni individuali di anzianità non più corrisposte al personale cessato dal servizio dall’anno successivo a quello di sottoscrizione del presente CCNL (anno precedente a quello di competenza del Fondo), compresa la quota di tredicesima mensilità; l’importo confluisce stabilmente nel Fondo, dall’anno successivo alla cessazione dal servizio, in misura intera in ragione d’anno; solo per tale anno successivo, nel Fondo confluiscono altresì i ratei di RIA del personale cessato dal servizio nel corso dell’anno precedente, calcolati in misura pari alle mensilità residue dopo la cessazione, computandosi a tal fine, oltre ai ratei di tredicesima mensilità, le frazioni di mese superiori a quindici giorni." riferimentoNormativo={RIF_CCNL_DIR_17122020_ART57C2C} value={data.st_art57c2c_CCNL2020_riaCessatidallAnnoSuccessivo} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="st_art57c2e_CCNL2020_risorseAutonomeStabili" description="Risorse autonomamente stanziate dagli enti per adeguare il Fondo alle proprie scelte organizzative e gestionali, in base alla propria capacità di bilancio, ed entro i limiti di cui al comma 1 oltreché nel rispetto delle disposizioni derivanti dai rispettivi ordinamenti finanziari e contabili (componente stabile)." riferimentoNormativo={RIF_CCNL_DIR_17122020_ART57C2E} value={data.st_art57c2e_CCNL2020_risorseAutonomeStabili} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="st_art39c1_CCNL2024_incremento2_01MonteSalari2018" description="Incremento del 2,01% del monte salari dirigenza anno 2018 a decorrere dall'anno 2021 (non soggetto al limite del salario accessorio)." riferimentoNormativo={RIF_CCNL_DIR_16072024_ART39C1} value={data.st_art39c1_CCNL2024_incremento2_01MonteSalari2018} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="st_art24c1_CCNL2022_2024_incremento3_05MonteSalari2021" description="Incremento stabile del 3,05% del monte salari anno 2021. Da destinare al finanziamento degli incrementi della retribuzione di posizione o risultato. Non rileva ai fini del limite art. 23 c.2." riferimentoNormativo={RIF_CCNL_DIR_2022_2024_ART24C1} value={data.st_art24c1_CCNL2022_2024_incremento3_05MonteSalari2021} onChange={handleChange} disabled={isClosed} />
        <SectionTotal label="SOMMA RISORSE STABILI" total={sommaRisorseStabili} />
      </Card>

      <Card title="RISORSE VARIABILI" className="mb-6" isCollapsible={true} defaultCollapsed={true}>
        <FundingItem<FondoDirigenzaData> id="va_art57c2b_CCNL2020_risorseLeggeSponsor" description="Risorse previste da disposizioni di legge, ivi comprese quelle di cui all’art. 43 della legge 449/1997 (Contratti di sponsorizzazione ed accordi di collaborazione, convenzioni con soggetti pubblici o privati, contributi dell'utenza per i servizi pubblici non essenziali e misure di incentivazione della produttivita'), di cui all’art. 24, comma 3 del d.lgs. 165/2001 (qualsiasi incarico ad essi conferito in ragione del loro ufficio o comunque conferito dall'amministrazione presso cui prestano servizio o su designazione della stessa)." riferimentoNormativo={RIF_CCNL_DIR_17122020_ART57C2B} value={data.va_art57c2b_CCNL2020_risorseLeggeSponsor} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="va_art57c2d_CCNL2020_sommeOnnicomprensivita" description="Le somme connesse all’applicazione del principio di onnicomprensività della retribuzione ai sensi dell’art. 60 (c. 3. Le somme risultanti dall'applicazione del principio dell'onnicomprensività del trattamento economico dei dirigenti, riferite anche ai compensi per incarichi aggiuntivi non connessi direttamente alla posizione dirigenziale attribuita, integrano le risorse destinate al finanziamento della retribuzione di posizione e di risultato, secondo la disciplina dell'art. 57, garantendo comunque una quota a titolo di retribuzione di risultato al dirigente che ha reso la prestazione)." riferimentoNormativo={RIF_CCNL_DIR_17122020_ART57C2D} value={data.va_art57c2d_CCNL2020_sommeOnnicomprensivita} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="va_art57c2e_CCNL2020_risorseAutonomeVariabili" description="Risorse autonomamente stanziate dagli enti per adeguare il Fondo alle proprie scelte organizzative e gestionali, in base alla propria capacità di bilancio, ed entro i limiti di cui al comma 1 oltreché nel rispetto delle disposizioni derivanti dai rispettivi ordinamenti finanziari e contabili (componente variabile)." riferimentoNormativo={RIF_CCNL_DIR_17122020_ART57C2E} value={data.va_art57c2e_CCNL2020_risorseAutonomeVariabili} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="va_art57c3_CCNL2020_residuiAnnoPrecedente" description="Qualora l’integrale destinazione delle risorse in un determinato anno non sia stata oggettivamente possibile, gli importi residui incrementano una tantum le risorse destinate a retribuzione di risultato del Fondo dell’anno successivo (non soggetto al limite del salario accessorio)." riferimentoNormativo={RIF_CCNL_DIR_17122020_ART57C3} value={data.va_art57c3_CCNL2020_residuiAnnoPrecedente} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="va_dl13_2023_art8c3_incrementoPNRR" description="Per i segretari comunali e provinciali, la medesima facoltà di incremento percentuale (in misura non superiore al 5 per cento) del trattamento accessorio oltre il limite di cui all'articolo 23, comma 2, del decreto legislativo 25 maggio 2017, n. 75, è calcolata sui valori della retribuzione di posizione, spettanti in base all'ente di titolarità, come definiti dal comma 1 dell'articolo 107 del contratto collettivo nazionale di lavoro relativo al personale dell'area delle funzioni locali, sottoscritto in data 17 dicembre 2020, nonché sul valore della retribuzione di risultato come risultante dai contratti collettivi vigenti." riferimentoNormativo={RIF_ART8_DL13_2023} value={data.va_dl13_2023_art8c3_incrementoPNRR} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="va_art39c1_CCNL2024_recupero0_46MonteSalari2018_2020" description="Recupero incremento dello 0,46% del monte salari dirigenza anno 2018 per l'anno 2020 (non soggetto al limite del salario accessorio e al netto degli arretrati contrattuali liquidati)." riferimentoNormativo={RIF_CCNL_DIR_16072024_ART39C1} value={data.va_art39c1_CCNL2024_recupero0_46MonteSalari2018_2020} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="va_art39c1_CCNL2024_recupero2_01MonteSalari2018_2021_2023" description="Recupero incremento del 2,01% del monte salari dirigenza anno 2018 per gli anni 2021, 2022 e 2023 (non soggetto al limite del salario accessorio e al netto degli arretrati contrattuali liquidati)." riferimentoNormativo={RIF_CCNL_DIR_16072024_ART39C1} value={data.va_art39c1_CCNL2024_recupero2_01MonteSalari2018_2021_2023} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="va_art39c2_CCNL2024_incremento0_22MonteSalari2018_valorizzazione" description="Incremento fino allo 0,22% del monte salari dirigenza anno 2018 ai fini delle Misure per la valorizzazione del personale e per il riconoscimento del merito (non soggetto al limite del salario accessorio)." riferimentoNormativo={RIF_CCNL_DIR_16072024_ART39C2} value={data.va_art39c2_CCNL2024_incremento0_22MonteSalari2018_valorizzazione} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="va_art24c3_CCNL2022_2024_incremento0_22MonteSalari2021" description="Incremento variabile fino allo 0,22% del monte salari anno 2021, destinato alla retribuzione di risultato. Non rileva per il limite ex Legge Bilancio 2025." riferimentoNormativo={RIF_CCNL_DIR_2022_2024_ART24C3} value={data.va_art24c3_CCNL2022_2024_incremento0_22MonteSalari2021} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="va_art33c2_DL34_2019_incrementoDeroga" description="Eventuale incremento salario accessorio in deroga realizzabile nell'anno." riferimentoNormativo={RIF_ART33_DL34_2019} value={data.va_art33c2_DL34_2019_incrementoDeroga} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="va_compensiExLege_rilevanti" description="Compensi derivanti da disposizioni di legge transitate nel Fondo (soggetti a limite in assenza di espressa esclusione nella fonte primaria)." riferimentoNormativo="Dich. Congiunta n. 1, CCNL Area Funzioni Locali 23.02.2026" value={data.va_compensiExLege_rilevanti} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="va_compensiExLege_nonRilevanti" description="Compensi derivanti da disposizioni di legge transitate nel Fondo (NON soggetti a limite per espressa esclusione nella fonte primaria)." riferimentoNormativo="Dich. Congiunta n. 1, CCNL Area Funzioni Locali 23.02.2026" value={data.va_compensiExLege_nonRilevanti} onChange={handleChange} disabled={isClosed} />
        <SectionTotal label="SOMMA RISORSE VARIABILI" total={sommaRisorseVariabili} />
      </Card>

      <Card title="CALCOLO DEL RISPETTO DEI LIMITI DEL SALARIO ACCESSORIO" className="mb-6" isCollapsible={true} defaultCollapsed={true}>
        <FundingItem<FondoDirigenzaData> id="lim_totaleParzialeRisorseConfrontoTetto2016" description="Totale parziale risorse disponibili per il fondo anno corrente ai fini del confronto con il tetto complessivo del salario accessorio dell'anno 2016." riferimentoNormativo={RIF_ART23_DLGS75_2017} value={lim_totaleParzialeRisorseConfrontoTetto2016_calculated} onChange={() => { }} disabled={true} inputInfo={infoTotaleRisorseRilevantiLimite} />
        {dirigenzaArt23.status !== 'VALID' && <p className="text-sm text-amber-900">Consumo Dirigenza Art. 23 da verificare: completare o correggere il dettaglio delle risorse.</p>}
        {reconciliation.status === 'MISMATCH' && <p className="text-sm text-amber-900">Il totale registrato in precedenza non coincide con le singole voci. La verifica considera il totale ricalcolato senza modificare gli importi registrati.</p>}
        <FundingItem<FondoDirigenzaData> id="lim_art23c2_DLGS75_2017_adeguamentoAnnualeTetto2016" description="Eventuale decurtazione o aumento annuale rispetto il tetto complessivo del salario accessorio dell'anno 2016." riferimentoNormativo={RIF_ART23_DLGS75_2017} value={data.lim_art23c2_DLGS75_2017_adeguamentoAnnualeTetto2016} onChange={handleChange} disabled={isClosed} />
      </Card>

      <Card title="ALTRE RISORSE E DECURTAZIONI FINALI" className="mb-6" isCollapsible={true} defaultCollapsed={true}>
        <FundingItem<FondoDirigenzaData> id="lim_art4_DL16_2014_misureMancatoRispettoVincoli" description="Art. 4 DL 16/2014 Misure conseguenti al mancato rispetto di vincoli finanziari posti alla contrattazione integrativa e all'utilizzo dei relativi fondi" riferimentoNormativo={RIF_DL16_2014_ART4} value={data.lim_art4_DL16_2014_misureMancatoRispettoVincoli} onChange={handleChange} isSubtractor disabled={isClosed} />
        <div className="mt-8 pt-4 border-t-2 border-[#d1c0c1] flex justify-between items-center text-sm">
          <span className="font-medium text-gray-700">Delle quali Escluse dal Limite (Art. 23 c.2):</span>
          <span className="font-bold text-[#ea2832] pr-2">
            {formatCurrency(totaleRisorseEscluseDalLimite)}
          </span>
        </div>
      </Card>

      <Card title="UTILIZZI" className="mb-6" isCollapsible={true} defaultCollapsed={false}>
        <FundingItem<FondoDirigenzaData> id="u_art64c1_CCNL2024_coperturaInterimDirigenziale" description="Copertura incarico ad interim dirigenziale (Art. 64 c. 1 CCNL 16.07.2024)" riferimentoNormativo="Art. 64 c. 1 CCNL 16.07.2024" value={data.u_art64c1_CCNL2024_coperturaInterimDirigenziale} onChange={handleChange} disabled={isClosed} />
        <FundingItem<FondoDirigenzaData> id="u_art24c2_CCNL2026_arretratiRisultato" description="Arretrati contrattuali per indennità di risultato" riferimentoNormativo="Art. 24 c. 2 CCNL 23.02.2026" value={data.u_art24c2_CCNL2026_arretratiRisultato} onChange={handleChange} disabled={isClosed} />
      </Card>

      <div className="fixed bottom-0 left-0 lg:left-16 right-0 p-4 bg-[#fcf8f8]/80 backdrop-blur-sm border-t border-t-[#f3e7e8] shadow-[0_-4px_10px_rgba(0,0,0,0.05)] z-20">
        <div className="max-w-[960px] mx-auto flex justify-between items-center md:pl-52 xl:pl-24 2xl:pl-0">
          <span className="text-lg font-bold text-[#1b0e0e]">TOTALE RISORSE DISPONIBILI:</span>
          <span className="text-2xl font-bold text-[#ea2832]">
            {formatCurrency(totaleRisorseEffettivamenteDisponibili)}
          </span>
        </div>
      </div>
    </div>
  );
};
