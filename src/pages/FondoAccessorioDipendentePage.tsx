import { fundMessage, fundLabel, transferFieldLabel } from '../domain/fundMessages';
import { presentArt23Verification } from '../domain/art23Verification';
import { current2027Labels } from '../domain/current2027';
import { presentTransferredArt23 } from '../features/wizard2026/art23Presentation';
// pages/FondoAccessorioDipendentePage.tsx
import React, { useEffect, useLayoutEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useAppContext } from '../contexts/AppContext.tsx';
import { FondoAccessorioDipendenteData } from '../types.ts';
import { Card } from '../components/shared/Card.tsx';
import { SlideOverDrawer } from '../components/shared/SlideOverDrawer';
import { StatusAlert } from '../components/shared/StatusAlert';
import { FundOpening2027Card } from '../components/FundOpening2027Card';
import { Historical2016Section } from '../components/Historical2016Section';
import { Current2027EvidenceFields } from '../components/Current2027Section';
import { Art33Instruction2027 } from '../components/Art33Instruction2027';
import { Art23Verification2027 } from '../components/Art23Verification2027';
import { Constitution2027Sections } from '../components/Constitution2027Sections';
import { Stable2027Section } from '../components/Stable2027Section';
import { FundWorkbook2027Panel } from '../components/FundWorkbook2027Panel';
import { Fondo2027EntityInfoCard } from '../components/Fondo2027QuickNavAndEntityCard';
import { Fondo2027KpiStrip } from '../components/fondo2027/Fondo2027KpiStrip';
import {
  Fondo2027PhaseNav,
  type Fondo2027Phase,
  type PhaseDefinition,
} from '../components/fondo2027/Fondo2027PhaseNav';
import { fund2027SecondaryBtn } from '../components/fund2027Appearance';
import { overtimeFadKeys } from '../domain/overtime2027';
import { focusArt23Source, registerFondo2027Navigator } from '../components/art23Navigation';
import { loadAnnualSnapshot } from '../application/snapshots/snapshotWorkflow';
import { SupabaseStateRepository } from '../infrastructure/persistence/SupabaseStateRepository';
import { proposeFrom2026 } from '../application/readFundOpening2026';
import type { FundData } from '../domain';
import { mapLegacyTipologiaEnteToArt33EntityType } from '../logic/shared/art33ApplicationPolicy';
import { getDl25ApplicabilityStatus } from '../logic/wizard2026/dl25Increment';
import { resolveDl25Instruction2027 } from '../logic/calculation/dl25Instruction2027';
import { resolveOvertime2027 } from '../logic/calculation/overtime2027';
import { constitutionReport2027 } from '../logic/calculation/constitutionReport2027';
import { calculateHistoricalLimit2016Core } from '../logic/shared/historicalLimit2016Core';
import { readHistorical2016 } from '../domain/historical2016';

import { getFadFieldDefinitions } from '../logic/fundFieldDefinitions.ts';
import { projectCanonicalFadSections } from '../domain/canonicalFadProjection';
import { FundingItem } from '../components/shared/FundingItem.tsx';
import { useNormativeData } from '../hooks/useNormativeData.ts';

import { formatCurrency } from '../utils/formatters.ts';
import { resolveAnnualPnrrFaculty } from '../logic/shared/pnrrFaculty';

import { Undo2, AlertCircle, CheckCircle2, AlertTriangle, Info } from 'lucide-react';

const SectionTotal: React.FC<{ label: string; total?: number | null; status?: string }> = ({ label, total, status }) => {
  return (
    <div className="mt-4 pt-4 border-t-2 border-[#d1c0c1]">
      <div className="flex justify-between items-center">
        <span className="text-base font-bold text-[#1b0e0e]">{status && status !== 'VALID' && total != null ? 'Subtotale verificato — ' : ''}{label}</span>
        <span className="text-lg font-bold text-[#ea2832]">
          {total == null ? 'Non disponibile' : formatCurrency(total)}
        </span>
      </div>
    </div>
  );
};

export const FondoAccessorioDipendentePage: React.FC = () => {
  const { state, dispatch, saveState, performLocalCalculation } = useAppContext();
  const art23TransferPresentation = presentTransferredArt23(state.fundData.wizard2026TransferSnapshot);
  const isClosed = state.fundData?.metadata?.snapshotStatus === 'CLOSED';
  const { data: normativeData } = useNormativeData();
  const data = state.fundData.fondoAccessorioDipendenteData || {} as FondoAccessorioDipendenteData;
  const performLocalCalculationRef = useRef(performLocalCalculation);
  const fondoAccessorioDipendenteSignature = useMemo(() => JSON.stringify(data), [data]);
  const annualDataSignature = useMemo(() => JSON.stringify(state.fundData.annualData), [state.fundData.annualData]);
  const historicalDataSignature = useMemo(() => JSON.stringify(state.fundData.historicalData), [state.fundData.historicalData]);

  useEffect(() => {
    performLocalCalculationRef.current = performLocalCalculation;
  }, [performLocalCalculation]);

  // Ricalcolo live prospetto Art. 23 (MOD-031E-FIX1)
  useEffect(() => {
    performLocalCalculationRef.current();
  }, [
    fondoAccessorioDipendenteSignature,
    annualDataSignature,
    historicalDataSignature,
    state.fundData.fondoElevateQualificazioniData?.ris_incrementoConRiduzioneFondoDipendenti
  ]);
  
  const [showTransferAlert, setShowTransferAlert] = useState(false);
  const [activePhase, setActivePhase] = useState<Fondo2027Phase>('inquadramento');
  const [showAllPhases, setShowAllPhases] = useState(false);
  const [phaseSearchQuery, setPhaseSearchQuery] = useState('');
  const [workbookDrawerOpen, setWorkbookDrawerOpen] = useState(false);
  const [dl25DrawerOpen, setDl25DrawerOpen] = useState(false);

  const userId = state.currentUser?.id || '';
  const entityId = state.currentEntity?.id || '';
  const year = state.currentYear || 2026;
  const successKey = `wizard2026_transfer_success_${userId}_${entityId}_${year}`;
  const snapshotKey = `wizard2026_transfer_snapshot_${userId}_${entityId}_${year}`;

  useEffect(() => {
    if (userId && entityId && sessionStorage.getItem(successKey) === 'true') {
      setShowTransferAlert(true);
    }
  }, [userId, entityId, successKey]);

  const handleRollback = useCallback(async () => {
    if (isClosed) return;
    if (!userId || !entityId) return;
    const snapshotStr = sessionStorage.getItem(snapshotKey);
    if (!snapshotStr) {
      alert("Non è disponibile una copia per il ripristino dei dati precedenti.");
      return;
    }
    try {
      const snapshot = JSON.parse(snapshotStr);
      dispatch({ type: 'IMPORT_FUND_DATA', payload: snapshot });
      
      // Keep recovery data until the versioned save has actually been acknowledged.
      setTimeout(async () => {
        const result = await saveState();
        if (!result.success) { alert(result.error || 'Ripristino conservato nella bozza ma non salvato.'); return; }
        sessionStorage.removeItem(successKey);
        sessionStorage.removeItem(snapshotKey);
        setShowTransferAlert(false);
        alert(result.noWrite ? 'I dati corrispondono già alla versione caricata.' : 'Ripristino salvato con conferma del server.');
      }, 100);
    } catch (err) {
      console.error("Errore durante il rollback dello snapshot:", err);
      alert("Errore durante il ripristino dei dati precedenti.");
    }
  }, [dispatch, isClosed, saveState, userId, entityId, successKey, snapshotKey]);

  const {
    simulatoreRisultati,
    isEnteDissestato,
    isEnteStrutturalmenteDeficitario,
    isEnteRiequilibrioFinanziario,
  } = state.fundData.annualData;



  const isEnteInCondizioniSpeciali = !!isEnteDissestato || !!isEnteStrutturalmenteDeficitario || !!isEnteRiequilibrioFinanziario;
  const enteCondizioniSpecialiInfo = "Disabilitato a causa dello stato dell'ente (dissesto, deficit strutturale o riequilibrio finanziario).";

  const pnrrFaculty = resolveAnnualPnrrFaculty(state.fundData.annualData, data.vn_dl13_art8c3_incrementoPNRR_max5stabile2016);
  const arePNRR3ConditionsMet = pnrrFaculty.exerciseDecision === 'EXERCISED' &&
    pnrrFaculty.period === 'APPLICABLE_PERIOD' && pnrrFaculty.eligibility === 'ELIGIBLE' && pnrrFaculty.maximumAvailable !== undefined;
  const valoreMassimoPNRR3 = pnrrFaculty.maximumAvailable;

  // AG-123: Rimossa auto-popolazione del valore PNRR. 
  // Il valore deve restare manuale o quello caricato dal DB.
  // Il limite massimo viene mostrato come informazione e validato nell'onChange.

  let displayInfoPerPNRR3: React.ReactNode = (
    <div className="flex flex-col gap-1">
      <span className="font-semibold text-primary">Input Manuale Richiesto</span>
      <span>Massimo teorico utilizzabile: {valoreMassimoPNRR3 === undefined ? 'n/d' : formatCurrency(valoreMassimoPNRR3)}</span>
      <span className="text-[10px] opacity-70">Il valore inserito deve rientrare nel massimo teorico indicato qui sopra.</span>
    </div>
  );

  if (pnrrFaculty.period === 'NOT_APPLICABLE') {
    displayInfoPerPNRR3 = <span className="text-[#994d51]">La facoltà PNRR è applicabile alle annualità 2023–2026. Per questo esercizio il campo è in sola lettura.</span>;
  } else if (isEnteInCondizioniSpeciali) {
    displayInfoPerPNRR3 = <span className="text-[#994d51]">{enteCondizioniSpecialiInfo}</span>;
  } else if (!arePNRR3ConditionsMet) {
    displayInfoPerPNRR3 = <span className="text-[#994d51]">Per rendere disponibile l’incremento, verifica la scelta di esercitare la facoltà, i requisiti A–D e il Fondo stabile certificato 2016.</span>;
  }

  const isYear2026ForDl25 = Number(state.fundData.annualData.annoRiferimento) === 2026;
  const wizardDL25Max = state.fundData.wizard2026TransferSnapshot?.input?.datiDL25?.result?.limiteMassimoDL25;
  const wizardPnrrMax =
    valoreMassimoPNRR3;
  const wizardPnrrApplied =
    pnrrFaculty.amountApplied;
  const maxIncrementoDL25 = (isYear2026ForDl25 && wizardDL25Max !== undefined)
    ? wizardDL25Max
    : (simulatoreRisultati?.fase5_incrementoNettoEffettivoFondo ?? 0);
  const isIncrementoDL25Active = maxIncrementoDL25 > 0;

  const handleChange = useCallback((field: keyof FondoAccessorioDipendenteData, value?: number) => {
    if (isClosed) return;
    let processedValue = value;
    if (field === 'st_incrementoDL25_2025') {
      if (isIncrementoDL25Active) {
        processedValue = (value !== undefined) ? Math.min(Math.max(0, value), maxIncrementoDL25) : undefined;
      } else {
        processedValue = 0;
      }
    }
    dispatch({ type: 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA', payload: { [field]: processedValue } });
  }, [isClosed, dispatch, isIncrementoDL25Active, arePNRR3ConditionsMet, isEnteInCondizioniSpeciali, valoreMassimoPNRR3, maxIncrementoDL25]);

  // Gli incrementi CCNL sono risorse del ledger. La pagina non li ricalcola e non li persiste.

  const fadFieldDefinitions = useMemo(() => {
    if (!normativeData) return [];
    return getFadFieldDefinitions(normativeData);
  }, [normativeData]);

  const fadProjection = useMemo(() => projectCanonicalFadSections(state.calculationResult?.canonicalFund), [state.calculationResult?.canonicalFund]);


  const incrementoDL25Description = (
    <>
      Incremento D.L. 25/2025 (48%)
      {!isIncrementoDL25Active && (
        <span className="block text-xs text-[#994d51]">
          {isYear2026ForDl25
            ? 'Compilare lo Step 3 (D.L. 25/2025) del Wizard 2026 per attivare.'
            : 'Compilare il Simulatore Incremento nella pagina "Dati Costituzione Fondo" per attivare.'}
        </span>
      )}
    </>
  );

  // `cl_totaleParziale...` resta visualizzabile come cache legacy, ma non viene più scritto né letto come fonte autoritativa.

  if (!normativeData) {
    return <div>Caricamento dati normativi...</div>;
  }

  const pregressaKeys = new Set([
    'st_art79c1_art67c1_unicoImporto2017',
    'st_art79c1_art67c1_alteProfessionalitaNonUtil',
    'st_art79c1_art67c2a_incr8320',
    'st_art79c1b_euro8450',
    'vn_art79c3_022MonteSalari2018_da2022Proporzionale',
    'vn_art79c3_022MonteSalari2018_da2022UnaTantum2022',
    'vn_art79c1b_euro8450_unaTantum2021_2022'
  ]);

  const renderSection = (title: string, section: 'stabili' | 'vs_soggette' | 'vn_non_soggette' | 'fin_decurtazioni' | 'cl_limiti', sectionTotal: number | null, totalLabel: string) => {
    let cardTitle = title.toUpperCase();
    if (section === 'fin_decurtazioni') {
      cardTitle = "RIDUZIONI, DECURTAZIONI E COMPUTI FIGURATIVI (SEZIONE E)";
    }
    return (
      <Card title={cardTitle} className="mb-6" isCollapsible={true} defaultCollapsed={true}>
        <p className="text-xs text-[#5f5252] mb-3">Indicare gli importi e i relativi atti di riferimento. Il prospetto riepiloga le risorse riconosciute nel Fondo.</p>
        {fadFieldDefinitions.filter(def => {
          if (def.isHidden) return false;
          const isYear2026 = Number(state.fundData.annualData.annoRiferimento) === 2026;
          const hasDirigenza = state.fundData.annualData.hasDirigenza === true;

          if (isYear2026) {
            if (def.key === 'vn_art79c3_022MonteSalari2018_da2022UnaTantum2022' || 
                def.key === 'vn_art79c1b_euro8450_unaTantum2021_2022' ||
                def.key === 'vn_art58c2_incremento_max022_ms2021' || 
                def.key === 'vn_art58c2_incremento_max022_ms2021_anno2025' ||
                def.key === 'st_art79c1_art14c3_art67c2g_riduzioneStraordinario') {
              return false;
            }
          } else {
            if (def.key === 'vn_art58c2_CCNL2026_incremento022_MS2021') {
              return false;
            }
          }

          if (def.key === 'st_art67c1_decurtazionePO_AP_EntiDirigenza' && !hasDirigenza) {
            return false;
          }
          if (def.key === 'st_riduzionePerIncrementoEQ' && hasDirigenza) {
            return false;
          }

          return def.section === section;
        }).map(def => {
          let currentDescription: string | React.ReactNode = def.description;
          let currentDisabled = def.isDisabledByCondizioniSpeciali && isEnteInCondizioniSpeciali;
          let currentInputInfo: string | React.ReactNode | undefined = def.isDisabledByCondizioniSpeciali && isEnteInCondizioniSpeciali ? enteCondizioniSpecialiInfo : undefined;

          // Badging based on applicability for Regioni/Città Metropolitane
          const isRegioneOrCittaMetroField = def.key === 'st_art79c1_art15c1i_art67c2f_regioniRiduzioneDirig' || def.key === 'vn_art67c3j_regioniCittaMetro_art23c4_incrPercentuale';
          const tipologiaStr = String(state.fundData.annualData.tipologiaEnte || '');
          const isRegioneOrCittaMetroEnte = tipologiaStr === 'REGIONE' || tipologiaStr === 'CITTA_METROPOLITANA' || tipologiaStr === 'Regione' || tipologiaStr === 'Citta Metropolitana';
          
          if (isRegioneOrCittaMetroField && !isRegioneOrCittaMetroEnte) {
            currentDisabled = true;
            currentInputInfo = (
              <span className="inline-block px-2.5 py-0.5 text-[10px] font-bold text-amber-800 bg-amber-100 rounded-md border border-amber-200">
                Non applicabile alla tipologia di ente selezionata
              </span>
            );
          }

          if (def.key === 'st_incrementoDL25_2025') {
            currentDescription = incrementoDL25Description;
            currentDisabled = !isIncrementoDL25Active;
            currentInputInfo = isIncrementoDL25Active ? (
              <div className="flex flex-col gap-1">
                <span className="inline-block px-2 py-0.5 text-[10px] font-bold text-emerald-800 bg-emerald-100 rounded self-start">
                  Importato da Wizard 2026
                </span>
                <span>Max: {formatCurrency(maxIncrementoDL25, '0.00')}</span>
              </div>
            ) : "Attivabile tramite Simulatore";
          } else if (def.key === 'vn_dl13_art8c3_incrementoPNRR_max5stabile2016') {
            currentDisabled = (!arePNRR3ConditionsMet || isEnteInCondizioniSpeciali);
            currentInputInfo = (
              <div className="flex flex-col gap-1">
                {arePNRR3ConditionsMet && !isEnteInCondizioniSpeciali && (
                  <span className="inline-block px-2 py-0.5 text-[10px] font-bold text-emerald-800 bg-emerald-100 rounded self-start">
                    Importato da Wizard 2026
                  </span>
                )}
                {displayInfoPerPNRR3}
              </div>
            );

          } else if (def.key === 'st_art79c1c_incrementoStabileConsistenzaPers') {
            const fieldPath = 'fondoAccessorioDipendenteData.st_art79c1c_incrementoStabileConsistenzaPers';
            const isLegacyWizardSource = state.localSources?.[fieldPath] === 'wizard2026';
            currentInputInfo = (
              <div className="flex flex-col gap-2">
                {isLegacyWizardSource && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 leading-relaxed font-sans">
                    <strong>Avviso:</strong> Questo valore risulta trasferito da una precedente versione del Wizard 2026 tramite una metodologia di stima non più utilizzata automaticamente. Verificarne la quantificazione prima di confermare il Fondo.
                  </div>
                )}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed font-sans">
                  Importo stanziato dall'ente per incremento stabile della consistenza di personale ai sensi dell'art. 79, comma 1, lett. c) del CCNL 16.11.2022.
                  <br />
                  La voce non viene determinata automaticamente dall'app. Verificare l'effettivo incremento strutturale di personale, la coerenza con il PIAO/piano dei fabbisogni, la metodologia di quantificazione adottata dall'ente e la capienza del limite complessivo Art. 23/Art. 33.
                </div>
              </div>
            );
            currentDisabled = false;
          } else if (def.key === 'st_riduzionePerIncrementoEQ') {
            currentInputInfo = (
              <div className="flex flex-col gap-1">
                <span className="inline-block px-2 py-0.5 text-[10px] font-bold text-emerald-800 bg-emerald-100 rounded self-start">
                  Riduzione determinata nel calcolo dal Fondo Elevate Qualificazioni.
                </span>
                <span>I parametri si modificano nel Fondo EQ; l’importo iscritto non viene aggiornato in apertura.</span>
              </div>
            );
            currentDisabled = true;
          } else if (def.key === 'st_art67c1_decurtazionePO_AP_EntiDirigenza') {
            currentInputInfo = (
              <div className="flex flex-col gap-1">
                <span className="inline-block px-2 py-0.5 text-[10px] font-bold text-emerald-800 bg-emerald-100 rounded self-start">
                  Riduzione determinata nel calcolo dal Fondo Elevate Qualificazioni.
                </span>
                <span>I parametri si modificano nel Fondo EQ; l’importo iscritto non viene aggiornato in apertura.</span>
              </div>
            );
            currentDisabled = true;
          } else if (state.currentYear === 2027 && Object.values(overtimeFadKeys).some(key => key === def.key)) {
            currentInputInfo = <button type="button" className="text-red-800 underline" onClick={() => focusArt23Source('risorse2027-straordinario')}>Apri la scheda straordinario 2027 per modificare l’operazione</button>;
            currentDisabled = true;
          } else if (def.key === 'st_riduzioneFondoStraordinario') {
            currentInputInfo = "Voce alimentata dal Wizard Step 6.";
            currentDisabled = true;
          } else if (def.key === 'vn_art58c2_CCNL2026_incremento022_MS2021' || def.key === 'vn_art58c2_incremento_max022_ms2021_anno2025') {
            currentInputInfo = (
              <div className="flex flex-col gap-1">
                <span className="inline-block px-2 py-0.5 text-[10px] font-bold text-emerald-800 bg-emerald-100 rounded self-start">
                  Importato da Wizard 2026
                </span>
                <span>Valore calcolato automaticamente da Monte Salari 2021 e % scelta (Step 3).</span>
              </div>
            );
            currentDisabled = true;
          } else if (def.key === 'st_art60c2_CCNL2026_decurtazioneIndennitaComparto') {
            currentInputInfo = (
              <div className="flex flex-col gap-1 text-gray-500 text-xs">
                <span>
                  La decurtazione Art. 60 riduce realmente la parte stabile del Fondo risorse decentrate. Ai fini del limite Art. 23, comma 2, D.Lgs. 75/2017, il valore viene però computato figurativamente per evitare che la riduzione liberi nuovo spazio finanziario.
                </span>
                <span className="inline-block mt-1 px-2 py-0.5 text-[9px] font-bold text-emerald-800 bg-emerald-100 rounded self-start">
                  Campo alimentato dal Wizard Step 5. Il valore è consolidato dal 2026 e resta invariato negli anni successivi, salvo correzione manuale motivata.
                </span>
              </div>
            );
            currentDisabled = true;
          } else if (def.key === 'st_art58c1_CCNL2026_incremento014_MS2021') {
            currentInputInfo = (
              <div className="flex flex-col gap-1">
                <span className="inline-block px-2 py-0.5 text-[10px] font-bold text-emerald-800 bg-emerald-100 rounded self-start">
                  Importato da Wizard 2026
                </span>
                <span>Quota Fondo dipendenti dello 0,14% calcolata automaticamente su base Monte Salari 2021 (Step 3).</span>
              </div>
            );
            currentDisabled = true;
          } else if (def.key === 'vn_art58_CCNL2026_arretrati2024_2025') {
            currentInputInfo = (
              <div className="flex flex-col gap-1">
                <span className="inline-block px-2 py-0.5 text-[10px] font-bold text-emerald-800 bg-emerald-100 rounded self-start">
                  Importato da Wizard 2026 (Step 5)
                </span>
                <span>Valore non modificabile, alimentato dal Wizard.</span>
              </div>
            );
            currentDisabled = true;
          }

          // Pregressa/storica badge
          if (pregressaKeys.has(String(def.key)) && !isRegioneOrCittaMetroField) {
            currentInputInfo = (
              <div className="flex flex-col gap-1.5">
                <span className="inline-block px-2 py-0.5 text-[9px] font-semibold text-gray-700 bg-gray-150 rounded self-start uppercase tracking-wider">
                  Pregressa / Storica
                </span>
                {currentInputInfo && <div className="text-gray-500">{currentInputInfo}</div>}
              </div>
            );
          }

          const guidedVariable = year === 2027 && !!state.fundData.annualData.costituzione2027 && section !== 'stabili'
            && def.key !== 'vn_dl13_art8c3_incrementoPNRR_max5stabile2016'
            && !Object.values(overtimeFadKeys).some(key => key === def.key);
          if (guidedVariable) {
            currentDisabled = true;
            currentInputInfo = <button type="button" className="text-red-800 underline"
              onClick={() => focusArt23Source('variabili-decurtazioni-2027')}>Apri l’istruttoria della voce 2027</button>;
          }
          return (
            <div key={String(def.key)} id={'fad-campo-' + String(def.key)} tabIndex={-1} className="scroll-mt-36">
            <FundingItem<FondoAccessorioDipendenteData>
              id={def.key}
              description={currentDescription}
              value={(data as any)[def.key]}
              onChange={handleChange}
              riferimentoNormativo={def.riferimento}
              isSubtractor={def.isSubtractor}
              disabled={isClosed || currentDisabled}
              inputInfo={currentInputInfo}
              normativeReferenceShort={def.normativeReferenceShort || (typeof def.riferimento === 'string' ? def.riferimento : undefined)}
              normativeReferenceFull={def.normativeReferenceFull}
              helpText={def.helpText}
              operationalWarning={def.operationalWarning}
              applicability={def.applicability}
              titoloGuida={def.titoloGuida}
              descrizioneFunzionale={def.descrizioneFunzionale}
              quandoSiUsa={def.quandoSiUsa}
              fonteDato={def.fonteDato}
              effettoLimiti={def.effettoLimiti}
              erroriFrequenti={def.erroriFrequenti}
              tipoDato={def.tipoDato}
              livelloAttenzione={def.livelloAttenzione}
            />
            </div>
          );
        })}

        <SectionTotal label={totalLabel} total={sectionTotal} status={fadProjection.status} />
      </Card>
    );
  };

  const read2026 = async () => {
    if (!entityId || !state.currentUser) throw new Error('Contesto storico non disponibile.');
    const result = await loadAnnualSnapshot({ stateRepository: new SupabaseStateRepository() }, state.currentUser, entityId, 2026);
    if (!result.success) throw new Error(result.error);
    if (!result.snapshot) return undefined;
    if (result.snapshot.entityId !== entityId || result.snapshot.year !== 2026) throw new Error('Contesto storico incoerente.');
    return result.snapshot.fundData as FundData;
  };

  const art23Compliance = state.calculationResult?.compliance?.art23Compliance;
  const art23View = presentArt23Verification(state.calculationResult);
  const canonicalFund = state.calculationResult?.canonicalFund;
  const dl25InstructionLink = year === 2027 && state.fundData.annualData.risorseStabili2027
    ? <button type="button" className="font-semibold text-red-800 underline"
      onClick={() => focusArt23Source('istruttoria-dl25-2027')}>Apri l’istruttoria D.L. 25/2025</button> : null;
  const canonicalAmount = (value: number | null | undefined) =>
    value == null || fadProjection.status !== 'VALID' ? 'Non determinabile' : formatCurrency(value);
  const effectiveEntityType =
    state.fundData.annualData.entityClassification?.entityType ??
    mapLegacyTipologiaEnteToArt33EntityType(state.fundData.annualData.tipologiaEnte);
  const dl25Eligible =
    !!effectiveEntityType && getDl25ApplicabilityStatus(effectiveEntityType) === 'DIRECTLY_APPLICABLE';
  const show2027Path =
    year === 2027 &&
    !!entityId &&
    !!userId &&
    state.hydratedSnapshotKey === entityId + ':2027' &&
    !state.isYearSwitching;

  // Art23Verification2027 reads cross-page destinations in its mount effect.
  useLayoutEffect(() => {
    if (!show2027Path) {
      registerFondo2027Navigator(null);
      return;
    }
    registerFondo2027Navigator((targetId: string) => {
      if (targetId === 'dati-ente-2027' || targetId === 'quadro-storico-2016' || targetId === 'istruttoria-art33-2027') {
        setActivePhase('inquadramento');
        return;
      }
      if (targetId === 'istruttoria-dl25-2027' || targetId === 'decreto-pa-2027') {
        setActivePhase('stabili');
        if (state.fundData.annualData.risorseStabili2027 == null && state.fundData.metadata?.snapshotStatus === 'OPEN') {
          dispatch({
            type: 'UPDATE_ANNUAL_DATA',
            payload: { risorseStabili2027: {} },
          });
        }
        setDl25DrawerOpen(true);
        return;
      }
      if (
        targetId === 'apertura-stabile-2026' ||
        targetId === 'conglobamento-apertura-2027' ||
        targetId === 'risorse-stabili-2027' ||
        targetId === 'totale-stabile-2027' ||
        targetId.startsWith('stabile-lettera-')
      ) {
        if (targetId === 'totale-stabile-2027') setDl25DrawerOpen(false);
        setActivePhase('stabili');
        return;
      }
      if (
        targetId === 'variabili-decurtazioni-2027' ||
        targetId === 'riparto-2018' ||
        targetId === 'riparto-2021' ||
        targetId === 'risorse2027-straordinario' ||
        targetId.startsWith('variabile-') ||
        targetId.startsWith('risorsa-')
      ) {
        setActivePhase('variabili');
        return;
      }
      if (targetId === 'decurtazioni-2027' || targetId.startsWith('costituzione-riduzione-')) {
        setActivePhase('decurtazioni');
        return;
      }
      if (
        targetId === 'verifica-art23-2027' ||
        targetId === 'quadro-risorse-2027' ||
        targetId === 'prospetto-costituzione-2027' ||
        targetId === 'risorse2027-dipendente' ||
        targetId === 'atto-costituzione-2027'
      ) {
        setActivePhase('verifica');
      }
    });
    return () => registerFondo2027Navigator(null);
  }, [show2027Path, dispatch, state.fundData.annualData.risorseStabili2027, state.fundData.metadata?.snapshotStatus]);

  const dl25View = useMemo(
    () =>
      show2027Path
        ? resolveDl25Instruction2027(state.fundData.annualData, data, state.fundData.fondoElevateQualificazioniData)
        : undefined,
    [show2027Path, state.fundData.annualData, data, state.fundData.fondoElevateQualificazioniData]
  );
  const overtime2027 = useMemo(
    () => (show2027Path ? resolveOvertime2027(state.fundData.annualData, data) : undefined),
    [show2027Path, state.fundData.annualData, data]
  );
  const constitution2027 = useMemo(
    () => (show2027Path ? constitutionReport2027(state.calculationResult) : undefined),
    [show2027Path, state.calculationResult]
  );
  const historical2016Status = useMemo(
    () =>
      show2027Path
        ? calculateHistoricalLimit2016Core(readHistorical2016(state.fundData.historicalData, 2027))
        : undefined,
    [show2027Path, state.fundData.historicalData]
  );

  const orderedPhases: PhaseDefinition[] = show2027Path
    ? [
        {
          id: 'inquadramento',
          stepNumber: 1,
          label: 'Inquadramento e Limiti',
          status:
            historical2016Status?.status === 'VALID' && Boolean(effectiveEntityType)
              ? 'ok'
              : 'pending',
        },
        {
          id: 'stabili',
          stepNumber: 2,
          label: 'Risorse Stabili',
          status:
            state.fundData.annualData.aperturaFondo2027?.confirmed &&
            constitution2027?.stable != null
              ? 'ok'
              : 'pending',
          badge:
            constitution2027?.stable != null
              ? formatCurrency(constitution2027.stable)
              : undefined,
        },
        {
          id: 'variabili',
          stepNumber: 3,
          label: 'Variabili e Straordinario',
          status: state.fundData.annualData.costituzione2027 != null ? 'ok' : 'pending',
          badge:
            constitution2027?.variable != null
              ? formatCurrency(constitution2027.variable)
              : undefined,
        },
        {
          id: 'decurtazioni',
          stepNumber: 4,
          label: 'Decurtazioni',
          status: 'ok',
          badge:
            constitution2027?.reductionAmount != null && constitution2027.reductionAmount !== 0
              ? formatCurrency(constitution2027.reductionAmount)
              : undefined,
        },
        {
          id: 'verifica',
          stepNumber: 5,
          label: 'Verifica e Prospetto',
          status: art23View.isOverLimit
            ? 'error'
            : art23View.ready && art23View.isCompliant
              ? 'ok'
              : 'pending',
        },
      ]
    : [];

  const activePhaseIndex = orderedPhases.findIndex((p) => p.id === activePhase);
  const netFundTotal2027 =
    fadProjection.status === 'VALID'
      ? fadProjection.total
      : constitution2027?.verifiedEconomicTotal ?? null;

  const art23Review2027 =
    art23View.status !== 'STALE' ? state.calculationResult?.compliance?.art23c2?.review2027 : undefined;
  const art23PendingLabels = useMemo(() => {
    if (art23View.ready || !art23Review2027) return [] as string[];
    const items: string[] = [];
    if (art23Review2027.initialLimit == null) items.push('Quadro storico 2016');
    if (art23Review2027.art33 == null) items.push('Istruttoria Art. 33');
    for (const row of art23Review2027.rows) {
      if (!row.documented && !row.notApplicable) {
        items.push(current2027Labels[row.id]);
      }
    }
    return items;
  }, [art23View.ready, art23Review2027]);

  return (
    <div className={show2027Path ? 'space-y-4 pb-10' : 'space-y-8 pb-20'}>
      {!show2027Path && (
        <h2 className="text-[#1b0e0e] tracking-light text-2xl sm:text-[30px] font-bold leading-tight">
          Fondo accessorio personale dipendente
        </h2>
      )}
      {year === 2027 && !show2027Path && <FundWorkbook2027Panel />}
      {show2027Path && (
        <>
          <Fondo2027KpiStrip
            netTotal={netFundTotal2027}
            stableTotal={constitution2027?.stable}
            variableTotal={constitution2027?.variable}
            reductionTotal={constitution2027?.reductionAmount}
            limitAmount={
              art23View.ready || (art23View.status !== 'STALE' && state.calculationResult?.compliance?.art23c2?.review2027?.limitReady)
                ? state.calculationResult?.compliance?.art23c2?.limite
                : undefined
            }
            subjectTotal={constitution2027?.knownSubject}
            excludedTotal={canonicalFund?.verifiedArt23Excluded}
            art23Delta={state.calculationResult?.compliance?.art23c2?.delta}
            art23Ready={art23View.ready}
            art23OverLimit={art23View.isOverLimit}
            art23StatusLabel={art23View.outcome}
            art23PendingCount={art23PendingLabels.length}
            art23PendingSummary={art23PendingLabels.join(', ')}
            dl25Eligible={dl25Eligible}
            dl25Threshold={dl25View?.threshold}
            dl25Remaining={dl25View?.remaining}
            overtimeTotal={overtime2027?.total}
            onSelectPhase={(phase) => {
              setShowAllPhases(false);
              setActivePhase(phase);
            }}
            onOpenDl25Drawer={() => {
              if (state.fundData.annualData.risorseStabili2027 == null && !isClosed) {
                dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { risorseStabili2027: {} } });
              }
              setDl25DrawerOpen(true);
            }}
          />

          <Fondo2027PhaseNav
            phases={orderedPhases}
            activePhase={activePhase}
            showAll={showAllPhases}
            searchQuery={phaseSearchQuery}
            onSelectPhase={setActivePhase}
            onToggleShowAll={setShowAllPhases}
            onSearchChange={setPhaseSearchQuery}
            onOpenWorkbookDrawer={() => setWorkbookDrawerOpen(true)}
          />

          {isClosed && (
            <StatusAlert variant="warning" title="Annualità chiusa (sola lettura)">
              Questo esercizio è stato definitivamente chiuso. Tutte le modifiche sono disabilitate per garantire l’immutabilità dei dati storici.
            </StatusAlert>
          )}

          {/* FASE 1: Inquadramento e Limiti */}
          <div hidden={!showAllPhases && activePhase !== 'inquadramento'} className="space-y-4">
            <Fondo2027EntityInfoCard
              entityName={state.currentEntity?.name || state.fundData.annualData.denominazioneEnte || ''}
              year={year}
              annualData={state.fundData.annualData}
              effectiveEntityType={effectiveEntityType}
              dl25Eligible={dl25Eligible}
              disabled={state.fundData.metadata?.snapshotStatus !== 'OPEN'}
              onUpdateAnnualData={(payload) => dispatch({ type: 'UPDATE_ANNUAL_DATA', payload })}
            />
            <Historical2016Section
              key={entityId}
              defaultOpen
              history={state.fundData.historicalData}
              currentAmount={state.fundData.annualData.aperturaFondo2027?.limitAmount}
              currentNotes={state.fundData.annualData.aperturaFondo2027?.limitNotes}
              disabled={state.fundData.metadata?.snapshotStatus !== 'OPEN'}
              update={payload => dispatch({ type: 'UPDATE_HISTORICAL_DATA', payload })}
            />
            <Art33Instruction2027 key={entityId + ':art33'} normative={normativeData} />
            {art23Review2027?.initialLimit != null && (
              <section className="rounded-[8px] border border-slate-200 bg-white p-4 text-sm space-y-2 fp-tabular">
                <h3 className="font-semibold">Dal limite 2016 al limite 2027</h3>
                <p>Base storica 2016 · {formatCurrency(art23Review2027.initialLimit)}</p>
                {art23Review2027.secretaryNeutralization != null && (
                  <p>Rettifica per il segretario · {formatCurrency(art23Review2027.secretaryNeutralization)}</p>
                )}
                <p>Adeguamento per il personale{state.fundData.annualData.art33Evidence?.staff2027Kind === 'forecast' && ' (previsione)'} · {art23Review2027.art33 == null
                  ? 'Da determinare nella sezione Art. 33'
                  : formatCurrency(art23Review2027.art33)}</p>
                <p className="font-semibold">Limite 2027 · {art23Review2027.limitReady ? art23View.formattedLimit : 'Da determinare'}</p>
                {art23Review2027.limitReady && !art23View.ready && <p>Per verificare il rispetto del limite, completa le risorse soggette del 2027.</p>}
              </section>
            )}
          </div>

          {/* FASE 2: Risorse Stabili */}
          <div hidden={!showAllPhases && activePhase !== 'stabili'} className="space-y-4">
            <section id="apertura-stabile-2026" className="scroll-mt-32" tabIndex={-1}>
              <FundOpening2027Card
                key={userId + ':' + entityId}
                disabled={state.fundData.metadata?.snapshotStatus !== 'OPEN'}
                draft={state.fundData.annualData.aperturaFondo2027 ?? {}}
                onChange={aperturaFondo2027 => dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { aperturaFondo2027 } })}
                readPrevious={async () => {
                  const previous = await read2026();
                  return previous ? proposeFrom2026(previous, normativeData) : undefined;
                }}
              />
            </section>
            <Stable2027Section
              key={entityId + ':stable'}
              read2026={read2026}
              embeddedMode
              dl25DrawerOpen={dl25DrawerOpen}
              onOpenDl25Drawer={() => {
                if (state.fundData.annualData.risorseStabili2027 == null && !isClosed) {
                  dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { risorseStabili2027: {} } });
                }
                setDl25DrawerOpen(true);
              }}
              onCloseDl25Drawer={() => setDl25DrawerOpen(false)}
            />
          </div>

          {/* FASE 3: Variabili e Straordinario */}
          <div hidden={!showAllPhases && activePhase !== 'variabili'} className="space-y-4">
            <Constitution2027Sections
              key={entityId + ':variables'}
              sectionMode="variables"
              searchQuery={phaseSearchQuery}
              defaultOpen
            />
            <Current2027EvidenceFields id="straordinario" />
          </div>

          {/* FASE 4: Decurtazioni */}
          <div hidden={!showAllPhases && activePhase !== 'decurtazioni'} className="space-y-4">
            <Constitution2027Sections
              key={entityId + ':reductions'}
              sectionMode="reductions"
              searchQuery={phaseSearchQuery}
              defaultOpen
            />
          </div>

          {/* FASE 5: Verifica e Prospetto */}
          <div hidden={!showAllPhases && activePhase !== 'verifica'} className="space-y-4">
            <Art23Verification2027
              key={entityId + ':art23'}
              snapshotKey={entityId + ':2027'}
              defaultOpen
              unifiedMode
            />
            <Constitution2027Sections
              key={entityId + ':prospectus'}
              sectionMode="prospectus"
              searchQuery={phaseSearchQuery}
              defaultOpen
            />
          </div>

          {!showAllPhases && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-slate-200 bg-white px-4 py-3 text-[13px]">
              <button
                type="button"
                className={fund2027SecondaryBtn}
                disabled={activePhaseIndex <= 0}
                onClick={() => {
                  if (activePhaseIndex > 0) setActivePhase(orderedPhases[activePhaseIndex - 1].id);
                }}
              >
                ← Fase precedente
              </button>
              <span className="text-xs font-medium text-slate-500 fp-tabular">
                Fase {activePhaseIndex + 1} di {orderedPhases.length} · {orderedPhases[activePhaseIndex]?.label}
              </span>
              <button
                type="button"
                className={fund2027SecondaryBtn}
                disabled={activePhaseIndex < 0 || activePhaseIndex >= orderedPhases.length - 1}
                onClick={() => {
                  if (activePhaseIndex >= 0 && activePhaseIndex < orderedPhases.length - 1) {
                    setActivePhase(orderedPhases[activePhaseIndex + 1].id);
                  }
                }}
              >
                Fase successiva →
              </button>
            </div>
          )}

          <SlideOverDrawer
            isOpen={workbookDrawerOpen}
            onClose={() => setWorkbookDrawerOpen(false)}
            title="Importa / Esporta dati del Fondo 2027"
            subtitle="Modello Excel ufficiale, estrazione da PDF (AI) o inserimento da descrizione testuale (AI)"
            width="lg"
            data-testid="workbook-2027-drawer"
          >
            <FundWorkbook2027Panel />
          </SlideOverDrawer>
        </>
      )}
      {!show2027Path && !fadProjection.canonicalAvailable && <p role="status">Totale del Fondo non disponibile. Attendere il completamento del calcolo.</p>}

      {!show2027Path && isClosed && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl flex items-center gap-3 text-amber-900 text-sm font-medium shadow-sm">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
          <div>
            <strong>Annualità Chiusa (Sola Lettura):</strong> Questo esercizio è stato definitivamente chiuso. Tutte le modifiche sono disabilitate per garantire l'immutabilità dei dati storici.
          </div>
        </div>
      )}

      {canonicalFund && canonicalFund.status !== 'VALID' && (() => {
        const uniquePrereqs = Array.from(new Set(canonicalFund.missingPrerequisites.map(fundMessage)));
        const body = (
          <>
            <span>
              Il subtotale verificato è <strong className="fp-tabular">{formatCurrency(canonicalFund.verifiedTotal)}</strong>. Completare l’istruttoria delle risorse indicate prima di usare il totale complessivo.
            </span>
            {uniquePrereqs.length > 0 && (
              <ul className="list-disc pl-5 mt-2 text-xs space-y-0.5">
                {uniquePrereqs.map((item, idx) => <li key={`${item}-${idx}`}>{item}</li>)}
              </ul>
            )}
          </>
        );
        return show2027Path ? (
          <StatusAlert
            variant="warning"
            title={`Risorse 2027 · Totale ${canonicalFund.status === 'INVALID' ? 'non valido' : 'ancora da determinare'}`}
          >
            {body}
          </StatusAlert>
        ) : (
          <div className="p-4 bg-amber-50 border border-amber-300 rounded-[8px] text-sm text-amber-900">
            <strong>Totale del Fondo {canonicalFund.status === 'INVALID' ? 'non valido' : 'non determinabile'}.</strong>{' '}
            {body}
          </div>
        );
      })()}

      {showTransferAlert && (
        <div className="p-4 bg-green-50 border border-green-200 text-green-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-start sm:items-center gap-3">
            <AlertCircle className="w-5 h-5 text-green-600 flex-shrink-0" />
            <div className="text-xs leading-relaxed">
              <strong>Trasferimento completato.</strong> È stata salvata una copia dei dati precedenti.
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            {isClosed && (
              <span className="text-xs font-semibold text-amber-800">
                Rollback non disponibile per un’annualità chiusa.
              </span>
            )}
            <button
              type="button"
              onClick={handleRollback}
              disabled={isClosed}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-green-250 hover:bg-green-100 text-green-800 text-xs font-semibold rounded-lg shadow-xs transition-colors self-start sm:self-auto disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Annulla trasferimento e ripristina dati precedenti</span>
            </button>
          </div>
        </div>
      )}

      {/* SEZIONE A - PROSPETTO ART. 23 - FONDO PERSONALE DIPENDENTE */}
      {year !== 2027 && canonicalFund && art23Compliance && (
      <div className="p-6 bg-[#FFF4F2] border border-[#CC4331] rounded-2xl shadow-sm mb-8">
        <h3 className="text-lg font-bold text-[#A83226] mb-2 flex items-center gap-2">
          <AlertCircle className="w-5 h-5 text-[#CC4331]" />
          Prospetto Art. 23 - Limite Unico Complessivo dell'Ente
        </h3>
        <p className="text-xs text-[#A83226]/85 mb-4 leading-relaxed">
          <strong>Verifica Complessiva:</strong> Questo prospetto monitora il limite unico e complessivo dell'Art. 23, comma 2, D.Lgs. 75/2017 a livello di Ente, aggregando i valori del Comparto, Elevate Qualificazioni (EQ), Segretario Comunale e Dirigenza.
        </p>

        {art23Compliance?.art23Componenti && (
          <div className="mb-6 p-4 bg-white/90 border border-red-100 rounded-xl text-xs text-gray-700 shadow-2xs">
            <div className="font-bold flex items-center gap-1.5 mb-3 text-[13px] text-[#A83226]">
              <Info className="w-4.5 h-4.5 text-red-600 flex-shrink-0" />
              <span>Dettaglio Componenti Rilevanti del Consumo Corrente Art. 23</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-[11px]">
              <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-150">
                <span className="text-gray-500 block font-semibold mb-1">Comparto</span>
                <span className="font-mono font-bold text-gray-800">{formatCurrency(art23Compliance.art23Componenti.comparto)}</span>
              </div>
              <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-150">
                <span className="text-gray-500 block font-semibold mb-1">EQ</span>
                <span className="font-mono font-bold text-gray-800">{formatCurrency(art23Compliance.art23Componenti.eq)}</span>
              </div>
              <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-150">
                <span className="text-gray-500 block font-semibold mb-1">Segretario</span>
                <span className="font-mono font-bold text-gray-800" title={`Quota ordinaria: ${formatCurrency(art23Compliance.art23Componenti.segretarioQuotaOrdinaria)}. Esclusa D.L. 19/2026: ${formatCurrency(art23Compliance.art23Componenti.segretarioQuotaEsclusaDL19_2026)}`}>
                  {formatCurrency(art23Compliance.art23Componenti.segretario)}
                </span>
              </div>
              <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-150">
                <span className="text-gray-500 block font-semibold mb-1">Dirigenza</span>
                <span className="font-mono font-bold text-gray-800">{formatCurrency(art23Compliance.art23Componenti.dirigenza)}</span>
              </div>
              <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-150">
                <span className="text-gray-500 block font-semibold mb-1">Straordinario</span>
                <span className="font-mono font-bold text-gray-800">{formatCurrency(art23Compliance.art23Componenti.straordinario)}</span>
              </div>
            </div>
          </div>
        )}

        {art23Compliance?.showWarningDisallineamento && (
          <div className="mb-6 p-4 bg-amber-50 border border-amber-250 text-amber-900 rounded-xl flex items-start gap-2.5 text-xs shadow-2xs">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <strong>Attenzione:</strong> il valore della decurtazione Art. 60 inserito nella Costituzione Fondo ({formatCurrency(art23Compliance.valoreArt60VoceFondo ?? 0)}) non coincide con il valore calcolato o consolidato nei parametri CCNL/wizard ({formatCurrency(art23Compliance.valoreArt60Contrattuale ?? 0)}). Ai fini del fondo reale viene utilizzato il valore inserito nella voce contabile; verificare la coerenza della costituzione del fondo.
            </div>
          </div>
        )}

        {art23Compliance?.showWarningStraordinario2016 && (
          <div className="mb-6 p-4 bg-amber-50 border border-amber-250 text-amber-900 rounded-xl flex items-start gap-2.5 text-xs shadow-2xs">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <strong>Attenzione (Dato storico assente):</strong> Il Fondo straordinario storico del 2016 non è stato configurato nei Dati Generali/Storici dell'Ente. Lo straordinario dell'anno corrente non viene utilizzato per ricostruire lo storico. Inserire il dato 2016 oppure un limite storico certificato; senza una base qualificata il confronto resta non determinabile.
            </div>
          </div>
        )}
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white p-4 rounded-xl border border-gray-150 shadow-xs">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1 text-[11px]">
              Fondo Costituito Totale
            </span>
            <span className="text-xl font-bold text-gray-800">
              {canonicalAmount(fadProjection.total)}
            </span>
            <span className="block text-[10px] text-gray-400 mt-1">
              Fondo accessorio dipendenti complessivo
            </span>
          </div>
          
          <div className="bg-white p-4 rounded-xl border border-gray-150 shadow-xs">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1 text-[11px]">
              Risorse Escluse Art. 23
            </span>
            <span className="text-xl font-bold text-gray-800">
              {formatCurrency(art23Compliance?.risorseEscluseArt23 ?? 0)}
            </span>
            <span className="block text-[10px] text-gray-400 mt-1">
              Risorse stabili/variabili in deroga
            </span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-gray-150 shadow-xs">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1 text-[11px]">
              Risorse Rilevanti Art. 23 (Effettive)
            </span>
            <span className="text-xl font-bold text-[#A83226]">
              {formatCurrency(art23Compliance?.risorseRilevantiArt23 ?? 0)}
            </span>
            <span className="block text-[10px] text-gray-400 mt-1">
              Incidono sul limite storico (incl. computo figurativo Art. 60)
            </span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-gray-150 shadow-xs">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1 text-[11px]">
              Limite Art. 23 Attualizzato
            </span>
            <span className="text-xl font-bold text-gray-800">
              {art23View.formattedLimit}
            </span>
            <span className="block text-[10px] text-gray-400 mt-1">
              Tetto massimo consentito all'ente
            </span>
          </div>
        </div>

        {/* Dettaglio Computo Figurativo Raccordo Row */}
        {art23Compliance?.valoreArt60Effettivo !== undefined && art23Compliance.valoreArt60Effettivo > 0 && (
          <div className="mb-6 p-4 bg-white/90 border border-amber-200 rounded-xl text-xs text-gray-700 shadow-2xs">
            <div className="font-bold text-gray-850 flex items-center gap-1.5 mb-3 text-[13px] text-[#A83226]">
              <Info className="w-4.5 h-4.5 text-amber-600 flex-shrink-0" />
              <span>Dettaglio Decurtazione & Computo Figurativo (Art. 60 CCNL 23.02.2026)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3 text-[11px]">
              <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-150">
                <span className="text-gray-500 block font-semibold mb-0.5">Valore in Costituzione Fondo</span>
                <span className="font-mono font-bold text-gray-800">{formatCurrency(art23Compliance.valoreArt60VoceFondo ?? 0)}</span>
              </div>
              <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-150">
                <span className="text-gray-500 block font-semibold mb-0.5">Parametro Wizard / CCNL</span>
                <span className="font-mono font-bold text-gray-800">{formatCurrency(art23Compliance.valoreArt60Contrattuale ?? 0)}</span>
              </div>
              <div className="bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                <span className="text-amber-700 block font-semibold mb-0.5">Valore Effettivo Applicato</span>
                <span className="font-mono font-bold text-amber-900">+{formatCurrency(art23Compliance.valoreArt60Effettivo)}</span>
              </div>
            </div>
            <div className="leading-relaxed text-gray-600 text-[11px]">
              La decurtazione di <strong>{formatCurrency(art23Compliance.valoreArt60Effettivo)}</strong> riduce realmente la parte stabile del fondo (fondo accessorio reale costituito), ma viene reintegrata come <strong>computo figurativo positivo (+{formatCurrency(art23Compliance.valoreArt60Effettivo)})</strong> ai fini del limite dell'Art. 23 per garantire la neutralità finanziaria del tetto storico di spesa.
            </div>
          </div>
        )}

        {/* Compliance Status Banner: absence of exceedance is not proof of compliance. */}
        <div data-testid="art23-verification-banner" role="status" className={
          'p-4 rounded-xl flex items-start gap-3 border ' + (art23View.isCompliant
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : art23View.isOverLimit || art23View.status === 'INVALID' ? 'bg-red-50 border-red-200 text-red-900'
            : 'bg-amber-50 border-amber-200 text-amber-900')}>
          <div className="flex-shrink-0 mt-0.5">
            {art23View.isCompliant ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <AlertTriangle className="w-5 h-5" />}
          </div>
          <div className="flex-1 text-sm">
            <div className="font-bold mb-1">{art23View.isCompliant ? 'Conforme al Limite Art. 23'
              : art23View.isOverLimit ? 'Superamento Limite Rilevato!' : 'Verifica Art. 23: ' + art23View.label}</div>
            <div>{!art23View.ready ? art23View.guidance
              : art23View.isOverLimit ? 'Le risorse rilevanti superano il limite attualizzato di ' + formatCurrency(Math.abs(art23Compliance?.margineResiduo ?? 0)) + '.'
              : 'Margine residuo disponibile nel limite: ' + art23View.formattedMargin + '.'}</div>
            {art23Compliance?.warnings && art23Compliance.warnings.length > 0 && (
              <ul className="list-disc pl-5 mt-2 space-y-1 text-xs text-amber-800">
                {art23Compliance.warnings.map((w, idx) => <li key={idx}>{fundMessage(w)}</li>)}
              </ul>
            )}
            {art23Compliance?.errors && art23Compliance.errors.length > 0 && (
              <ul className="list-disc pl-5 mt-2 space-y-1 text-xs text-red-800">
                {art23Compliance.errors.map((e, idx) => <li key={idx}>{e}</li>)}
              </ul>
            )}
          </div>
        </div>
      </div>

      )}
      {year !== 2027 && (
        <>
          <Card title="Prospetto di costituzione del Fondo del personale dipendente">
            <SectionTotal label="TOTALE RISORSE VARIABILI" total={fadProjection.canonicalAvailable ? canonicalFund?.verifiedVariableTotal : null} status={fadProjection.status} />
            <SectionTotal label="RISORSE FAD SOGGETTE ART. 23" total={fadProjection.verifiedSubject} status={fadProjection.status} />
            <SectionTotal label="RISORSE FAD ESCLUSE ART. 23" total={fadProjection.verifiedExcluded} status={fadProjection.status} />
          </Card>
          {renderSection("Fonti di Finanziamento Stabili", 'stabili', fadProjection.canonicalAvailable ? fadProjection.sections.stabili.total : null, "SOMMA RISORSE STABILI")}
          {renderSection("Fonti di Finanziamento Variabili Soggette al Limite", 'vs_soggette', fadProjection.canonicalAvailable ? fadProjection.sections.vs_soggette.total : null, "SOMMA RISORSE VARIABILI SOGGETTE AL LIMITE")}
          {renderSection("Fonti di Finanziamento Variabili Non Soggette al Limite", 'vn_non_soggette', fadProjection.canonicalAvailable ? fadProjection.sections.vn_non_soggette.total : null, "SOMMA RISORSE VARIABILI NON SOGGETTE AL LIMITE")}
          {renderSection("Altre Risorse e Decurtazioni Finali", 'fin_decurtazioni', fadProjection.verifiedDeductions, "DECURTAZIONI CANONICHE (GIÀ INCLUSE NEI TOTALI)")}
        </>
      )}

      {year === 2027 && Math.abs(Number(data.cl_art23c2_decurtazioneIncrementoAnnualeTetto2016 || 0)) > 0 && (
        <div
          role="status"
          data-testid="legacy-art23-cut-notice-2027"
          className="p-4 bg-amber-50 border border-amber-300 rounded-xl text-sm text-amber-950 space-y-2"
        >
          <p>
            <strong>Decurtazione legacy rilevata:</strong> è presente un importo residuo di{' '}
            <strong>{formatCurrency(Math.abs(Number(data.cl_art23c2_decurtazioneIncrementoAnnualeTetto2016 || 0)))}</strong>{' '}
            nel campo precedente per il rispetto del tetto Art. 23. Nel percorso 2027 le riduzioni si registrano nella scheda «Decurtazioni 2027».
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="font-semibold text-red-800 underline"
              onClick={() => focusArt23Source('decurtazioni-2027')}
            >
              Apri Decurtazioni 2027
            </button>
            <button
              type="button"
              disabled={isClosed}
              className="rounded border border-amber-400 bg-white px-3 py-1 text-xs font-semibold text-amber-950 disabled:opacity-50"
              onClick={() => handleChange('cl_art23c2_decurtazioneIncrementoAnnualeTetto2016', undefined)}
            >
              Azzera voce legacy
            </button>
          </div>
        </div>
      )}

      {/* SEZIONE F - RIEPILOGO DATI WIZARD 2026 */}
      {(state.currentYear !== 2027 || state.fundData.wizard2026TransferSnapshot) && <Card title="RIEPILOGO DATI IMPORTATI DAL WIZARD 2026 (SEZIONE F)" className="mb-6" isCollapsible={true} defaultCollapsed={state.currentYear === 2027}>
        <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-4 text-sm text-gray-700">
          {state.fundData.wizard2026TransferSnapshot ? (
            <div className="space-y-4">
              <div className="text-xs text-gray-500 flex justify-between">
                <span>Data/ora trasferimento: <span className="font-semibold text-gray-700">{new Date(state.fundData.wizard2026TransferSnapshot.transferredAt).toLocaleString('it-IT')}</span></span>
                <span>ID Ente: <span className="font-semibold text-gray-700">{state.fundData.wizard2026TransferSnapshot.entityId}</span></span>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-3 bg-white border border-gray-150 rounded-lg shadow-2xs">
                  <span className="font-semibold text-gray-800 block mb-1 text-[13px]">Dati Generali Istruttori</span>
                  <div className="space-y-1 text-xs text-gray-600">
                    <div>Monte Salari 2021: <span className="font-semibold text-gray-900">{formatCurrency(state.fundData.wizard2026TransferSnapshot.input.monteSalari2021)}</span></div>
                    <div>Limite Art. 23 c. 2 attualizzato: <span className="font-semibold text-gray-900">{art23TransferPresentation.adjusted}</span></div>
                    <div>Limite storico 2016 certificato: <span className="font-semibold text-gray-900">{art23TransferPresentation.historical}</span></div>
                  </div>
                </div>

                <div className="p-3 bg-white border border-gray-150 rounded-lg shadow-2xs">
                  <span className="font-semibold text-gray-800 block mb-1 text-[13px]">0,22% MS 2021 (Art. 58 c. 2)</span>
                  <div className="space-y-1 text-xs text-gray-600">
                    <div>Limite massimo 0,22%: <span className="font-semibold text-gray-900">{formatCurrency(state.fundData.wizard2026TransferSnapshot.computed.limiteMassimo022)}</span></div>
                    <div>Annualità considerate: <span className="font-semibold text-gray-900">{state.fundData.wizard2026TransferSnapshot.computed.annualita022Considerate}</span></div>
                    <div>Importo effettivo: <span className="font-semibold text-gray-900">{formatCurrency(state.fundData.wizard2026TransferSnapshot.input.incrementoEffettivo022 || 0)}</span></div>
                    <div>Quota Fondo: <span className="font-semibold text-emerald-700">{formatCurrency(state.fundData.wizard2026TransferSnapshot.computed.quota022Fondo || 0)}</span></div>
                    <div>Quota EQ: <span className="font-semibold text-blue-700">{formatCurrency(state.fundData.wizard2026TransferSnapshot.computed.quota022EQ || 0)}</span></div>
                    <div>Trattamento Art. 23: <span className="font-semibold text-gray-950">FUORI_LIMITE (Escluso)</span></div>
                  </div>
                </div>

                <div className="p-3 bg-white border border-gray-150 rounded-lg shadow-2xs">
                  <span className="font-semibold text-gray-800 block mb-1 text-[13px]">D.L. 25/2025 & PNRR</span>
                  <div className="space-y-1 text-xs text-gray-600">
                    {dl25InstructionLink ?? <><div>Massimo teorico DL25: <span className="font-semibold text-gray-900">{formatCurrency(maxIncrementoDL25)}</span></div>
                    <div>Stanz. DL25 (READY/CONFERMATO): <span className="font-semibold text-gray-900">{formatCurrency(data.st_incrementoDL25_2025 || 0)}</span></div></>}
                    <div>Massimo teorico PNRR: <span className="font-semibold text-gray-900">{wizardPnrrMax === undefined ? 'n/d' : formatCurrency(wizardPnrrMax)}</span></div>
                    <div>Importo PNRR scelto dall'ente: <span className="font-semibold text-gray-900">{wizardPnrrApplied === undefined ? 'n/d' : formatCurrency(wizardPnrrApplied)}</span></div>
                  </div>
                </div>

                <div className="p-3 bg-white border border-gray-150 rounded-lg shadow-2xs md:col-span-3">
                  <span className="font-semibold text-gray-800 block mb-1 text-[13px]">Art. 79 c. 1 lett. c) CCNL 16.11.2022 (Aumento Personale)</span>
                  <div className="space-y-1 text-xs text-gray-600 grid grid-cols-1 sm:grid-cols-2 gap-x-4">
                    <div>Fondo certificato parte stabile 2018: <span className="font-semibold text-gray-900">{formatCurrency(state.fundData.wizard2026TransferSnapshot.input.fondoCertificatoParteStabile2018 || 0)}</span></div>
                    <div>Personale al 31.12.2018: <span className="font-semibold text-gray-900">{(state.fundData.wizard2026TransferSnapshot.computed.dipendentiEquivalenti2018 || 0).toFixed(4)} FTE</span></div>
                    <div>Personale previsto nel 2026 (PIAO): <span className="font-semibold text-gray-900">{(state.fundData.wizard2026TransferSnapshot.computed.dipendentiEquivalenti2026 || 0).toFixed(4)} FTE</span></div>
                    <div>Stima precedente non riportata nel Fondo: <span className="font-semibold text-emerald-700">{formatCurrency(state.fundData.wizard2026TransferSnapshot.computed.incrementoStabileAumentoPersonale || 0)}</span></div>
                    <div className="sm:col-span-2">Trattamento della stima: <span className="font-semibold text-blue-700">SOLO CONTROLLO</span></div>
                  </div>
                  <div className="mt-2 pt-2 border-t border-gray-100 text-[11px] text-gray-500 leading-relaxed">
                    La stima visualizzata appartiene al precedente calcolo Wizard e non modifica la voce effettiva del Fondo. L'eventuale importo effettivamente stanziato dall'ente resta verificato separatamente nell'ambito del limite complessivo Art. 23/Art. 33.
                  </div>
                </div>
              </div>

              {state.fundData.wizard2026TransferSnapshot.transferPlan && state.fundData.wizard2026TransferSnapshot.transferPlan.length > 0 && (
                <div className="p-3 bg-white border border-gray-150 rounded-lg shadow-2xs">
                  <span className="font-semibold text-gray-800 block mb-1 text-[13px]">Esito del trasferimento per voce</span>
                  <div className="space-y-1 text-xs">
                    {state.fundData.wizard2026TransferSnapshot.transferPlan.map((planItem: any, idx: number) => (
                      <div key={idx} className="flex justify-between border-b border-gray-100 pb-1 last:border-0">
                        <span className="text-xs text-gray-600">{transferFieldLabel(planItem.destinationPath, fadFieldDefinitions)}</span>
                        <div className="space-x-2">
                          <span className="text-gray-400">({typeof planItem.proposedValue === 'number' ? formatCurrency(planItem.proposedValue) : typeof planItem.proposedValue === 'boolean' ? (planItem.proposedValue ? 'Sì' : 'No') : fundLabel(planItem.proposedValue ?? 'MISSING')})</span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            planItem.status === 'READY' ? 'bg-emerald-100 text-emerald-800' :
                            planItem.status === 'CONFLICT' ? 'bg-rose-100 text-rose-800' :
                            'bg-amber-100 text-amber-800'
                          }`}>{fundLabel(planItem.status)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3 bg-white border border-gray-150 rounded-lg shadow-2xs">
                <span className="font-semibold text-gray-800 block mb-1 text-[13px]">D.L. 25/2025 (Limite 48%)</span>
                <div className="space-y-1 text-xs">
                  {dl25InstructionLink ?? <><div>Massimo teorico calcolato: <span className="font-semibold">{formatCurrency(maxIncrementoDL25)}</span></div>
                  <div>Valore effettivamente stanziato: <span className="font-semibold">{formatCurrency(data.st_incrementoDL25_2025 || 0)}</span></div></>}
                </div>
              </div>
              
              <div className="p-3 bg-white border border-gray-150 rounded-lg shadow-2xs">
                <span className="font-semibold text-gray-800 block mb-1 text-[13px]">PNRR (Quota 5% Stabile 2016)</span>
                <div className="space-y-1 text-xs">
                  <div>Massimo teorico calcolato: <span className="font-semibold">{valoreMassimoPNRR3 === undefined ? 'n/d' : formatCurrency(valoreMassimoPNRR3)}</span></div>
                  <div>Importo scelto dall'ente: <span className="font-semibold">{pnrrFaculty.amountApplied === undefined ? 'n/d' : formatCurrency(pnrrFaculty.amountApplied)}</span></div>
                </div>
              </div>

              <div className="p-3 bg-white border border-gray-150 rounded-lg shadow-2xs">
                <span className="font-semibold text-gray-800 block mb-1 text-[13px]">0,22% MS 2021 (Art. 58 c. 2)</span>
                <div className="space-y-1 text-xs">
                  <div>Massimo teorico annuale: <span className="font-semibold">{formatCurrency(Number(state.fundData.annualData.annoRiferimento) >= 2025 ? (state.fundData.annualData.ccnl2024?.monteSalari2021 ?? 0) * 0.0022 : 0)}</span></div>
                  <div>Quota effettivamente destinata: <span className="font-semibold">{formatCurrency(data.vn_art58c2_CCNL2026_incremento022_MS2021 || 0)}</span></div>
                </div>
              </div>

              <div className="p-3 bg-white border border-gray-150 rounded-lg shadow-2xs">
                <span className="font-semibold text-gray-800 block mb-1 text-[13px]">Conglobamento Comparto (Art. 60)</span>
                <div className="space-y-1 text-xs">
                  <div>Decurtazione permanente applicata: <span className="font-semibold text-[#A83226]">{formatCurrency(data.st_art60c2_CCNL2026_decurtazioneIndennitaComparto || 0)}</span></div>
                  <div>Riaggiunta figurativa Art. 23: <span className="font-semibold text-emerald-700">+{formatCurrency(data.st_art60c2_CCNL2026_decurtazioneIndennitaComparto || 0)}</span></div>
                </div>
              </div>
            </div>
          )}
          <div className="text-[11px] text-gray-400 border-t border-gray-200 pt-2 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5" />
            <span>Questi valori provengono dal payload atomico e coerente del Wizard 2026.</span>
          </div>
        </div>
      </Card>}

      {year !== 2027 && (() => {
        const totParzialeDef = fadFieldDefinitions.find(def => def.key === 'cl_totaleParzialeRisorsePerConfrontoTetto2016');
        const art23Def = fadFieldDefinitions.find(def => def.key === 'cl_art23c2_decurtazioneIncrementoAnnualeTetto2016');
        const isYear2026 = Number(state.fundData.annualData.annoRiferimento) === 2026;
        return (
          <Card title="CALCOLO DEL RISPETTO DEI LIMITI DEL SALARIO ACCESSORIO" className="mb-6" isCollapsible={true} defaultCollapsed={true}>
            {!isYear2026 && totParzialeDef && (
              <FundingItem<FondoAccessorioDipendenteData>
                id="cl_totaleParzialeRisorsePerConfrontoTetto2016"
                description={(
                  <span>
                    {totParzialeDef?.description}<br />
                    <span className="text-sm font-normal text-gray-600">
                      (Include il "Nuovo fondo Lavoro Straordinario" da Step 3: {formatCurrency((state.fundData.annualData.fondoLavoroStraordinario || 0) + (state.fundData.annualData.incrementoFondoStraordinario || 0))})
                    </span>
                  </span>
                )}
                value={data.cl_totaleParzialeRisorsePerConfrontoTetto2016}
                onChange={() => { }}
                riferimentoNormativo={totParzialeDef?.riferimento}
                disabled={true}
                inputInfo="Valore calcolato automaticamente"
                titoloGuida={totParzialeDef?.titoloGuida}
                descrizioneFunzionale={totParzialeDef?.descrizioneFunzionale}
                quandoSiUsa={totParzialeDef?.quandoSiUsa}
                fonteDato={totParzialeDef?.fonteDato}
                effettoLimiti={totParzialeDef?.effettoLimiti}
                tipoDato={totParzialeDef?.tipoDato}
              />
            )}
            <FundingItem<FondoAccessorioDipendenteData>
              id="cl_art23c2_decurtazioneIncrementoAnnualeTetto2016"
              description={art23Def?.description || ''}
              value={data.cl_art23c2_decurtazioneIncrementoAnnualeTetto2016}
              onChange={handleChange}
              riferimentoNormativo={art23Def?.riferimento}
              isSubtractor={true}
              disabled={isClosed}
              normativeReferenceShort={art23Def?.normativeReferenceShort}
              normativeReferenceFull={art23Def?.normativeReferenceFull}
              helpText={art23Def?.helpText}
              operationalWarning={art23Def?.operationalWarning}
              applicability={art23Def?.applicability}
              titoloGuida={art23Def?.titoloGuida}
              descrizioneFunzionale={art23Def?.descrizioneFunzionale}
              quandoSiUsa={art23Def?.quandoSiUsa}
              fonteDato={art23Def?.fonteDato}
              effettoLimiti={art23Def?.effettoLimiti}
              tipoDato={art23Def?.tipoDato}
            />
          </Card>
        );
      })()}


      {year !== 2027 && (
        <div className="fixed bottom-0 left-0 lg:left-16 right-0 p-4 bg-[#fcf8f8]/80 backdrop-blur-sm border-t border-t-[#f3e7e8] shadow-[0_-4px_10px_rgba(0,0,0,0.05)] z-20">
          <div className="max-w-[960px] mx-auto flex flex-wrap justify-between items-center gap-x-3 md:pl-52 xl:pl-24 2xl:pl-0">
            <span className="text-lg font-bold text-[#1b0e0e]">TOTALE RISORSE DISPONIBILI:</span>
            <span className="whitespace-nowrap text-2xl font-bold text-[#ea2832]">
              {canonicalAmount(fadProjection.total)}
            </span>
          </div>
        </div>
      )}

    </div>
  );
};
