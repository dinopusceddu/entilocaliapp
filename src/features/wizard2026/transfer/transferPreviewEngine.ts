import { AnnualSnapshotStatus } from '../../../domain/snapshot';
import { Wizard2026DraftState } from '../types';
import { presentWizardArt23 } from '../art23Presentation';
import { validateMonetaryData } from '../../../domain/monetaryBoundary';
import { resolveWizardDl25Carry, resolveWizardDl25Simulation, dl25AnnualFacts, withDl25FundContext, isDl25YearConsistent } from '../dl25Contract';
import { FundData } from '../../../domain/types';
import { selectWizard2026BlockingErrors, selectWizard2026Warnings } from '../selectors';
import { resolveWizardPnrrFaculty, resolveWizardPnrrIncidence } from '../../../logic/wizard2026/pnrrIncrement';
import { validateWizard2026Dl25Step, validateWizard2026Ccnl2026Step, ccnl2026InputFromDraft } from '../validation';
import { calculateCcnl2026Increments, qualifyCcnl022AnnualAllocation } from '../../../logic/wizard2026/ccnl2026Increments';
import { resolve022LegacyValue } from '../../../logic/calculation/canonicalFundLedger';
import FinancialMath from '../../../utils/financialMath';
import { resolveCcnlRecoveries } from '../../../logic/shared/ccnlRecovery';

export type Wizard2026TransferCategory =
  | 'FONDO_DIPENDENTI_PARTE_STABILE'
  | 'FONDO_DIPENDENTI_PARTE_VARIABILE'
  | 'ELEVATE_QUALIFICAZIONI'
  | 'FONDO_DIRIGENTI'
  | 'CONFIGURAZIONE_ANNUALE'
  | 'SOLO_CONTROLLO'
  | 'NON_TRASFERIBILE';

export type Wizard2026TransferStatus =
  | 'READY'
  | 'REQUIRES_CONFIRMATION'
  | 'CONTROL_ONLY'
  | 'NOT_APPLICABLE'
  | 'MISSING_DATA'
  | 'BLOCKED'
  | 'CONFLICT';

export interface Wizard2026TransferPreviewItem {
  id: string;
  categoria: Wizard2026TransferCategory;
  etichetta: string;
  descrizione: string;
  campoDestinazione?: string;
  valoreAttuale?: number | string | boolean | null;
  valoreProposto?: number | string | boolean | null;
  differenza?: number;
  status: Wizard2026TransferStatus;
  rilevanzaArt23:
    | 'DENTRO_LIMITE'
    | 'FUORI_LIMITE'
    | 'COMPUTO_FIGURATIVO'
    | 'SOLO_CONTROLLO'
    | 'NON_RILEVANTE';
  notaArt23: string;
  spiegazioneUtente: string;
  rischioSovrascrittura?: boolean;
  parametroIstruttorioCollegato?: string;
  spiegazioneRischio?: string;
}

export interface Wizard2026TransferPreview {
  items: Wizard2026TransferPreviewItem[];
  hasBlockingIssues: boolean;
  warningCount: number;
}

// Historical/FTE configuration is explicitly replaced by the confirmed transfer.
// These are calculation parameters, not adopted resource amounts. No monetary
// resource field is exempt from the conservative conflict policy below.
const AUTOMATIC_OR_CONFIG_FIELDS = new Set([
  'historicalData.manualPersonalFundLimit2016',
  'historicalData.fondoSalarioAccessorioPersonaleNonDirEQ2016',
  'historicalData.fondoElevateQualificazioni2016',
  'historicalData.fondoDirigenza2016',
  'historicalData.risorseSegretarioComunale2016',
  'historicalData.fondoPersonaleNonDirEQ2018_Art23',
  'historicalData.fondoEQ2018_Art23',
  'historicalData.fondoStraordinario2016',
  'annualData.manualDipendentiEquivalenti2018',
  'annualData.manualDipendentiEquivalentiAnnoRif',
]);

/** Missing provenance after hydration is not evidence that an adopted value is replaceable. */
function hasProtectedValue(path: string, currentVal: unknown, proposedVal: unknown, localSources?: Record<string, string>) {
  const populated = currentVal !== null && currentVal !== undefined && currentVal !== '';
  const source = localSources?.[path];
  const replaceable = source === 'system' || source === 'wizard2026';
  // Preserve the existing handling of non-monetary classification/configuration.
  // Unknown provenance is conservative for numeric adopted values, including zero.
  const protectedOrigin = source === 'manual' || (!replaceable && typeof currentVal === 'number');
  return !AUTOMATIC_OR_CONFIG_FIELDS.has(path) && populated && currentVal !== proposedVal && protectedOrigin;
}

/**
 * Helper per impostare un campo nel fondo destinazione con protezione dai conflitti manuali.
 */
function setFieldWithProtection(
  cloned: FundData,
  currentFundData: FundData,
  path: string,
  proposedVal: any,
  localSources?: Record<string, string>,
  bypassConflictProtection = false
) {
  const parts = path.split('.');
  
  // Estrai valore attuale
  let currentVal: any = currentFundData;
  for (const part of parts) {
    currentVal = currentVal?.[part];
  }

  const isConflict = !bypassConflictProtection && hasProtectedValue(path, currentVal, proposedVal, localSources);

  if (isConflict) {
    // Mantieni il valore attuale ed evita di sovrascrivere
    return;
  }

  // Arrotonda gli importi al centesimo come richiesto
  let valueToSet = proposedVal;
  if (typeof proposedVal === 'number' && !Number.isInteger(proposedVal)) {
    valueToSet = Math.round(proposedVal * 100) / 100;
  }

  // Scrivi il valore proposto
  let target: any = cloned;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (!target[part]) {
      target[part] = {};
    }
    target = target[part];
  }
  target[parts[parts.length - 1]] = valueToSet;
}

/**
 * Simula il trasferimento del wizard 2026 alla Costituzione Fondo legacy.
 * Lavora solo su una copia profonda di currentFundData, senza mutare l’oggetto originale.
 */
export function simulateWizard2026Transfer(
  draftState: Wizard2026DraftState,
  currentFundData: FundData,
  localSources?: Record<string, string>,
  bypassConflictProtection = false
): FundData {
  if (currentFundData.metadata?.snapshotStatus === AnnualSnapshotStatus.CLOSED) return structuredClone(currentFundData);
  if (validateMonetaryData(draftState, 'wizard').length || validateMonetaryData(currentFundData).length) return structuredClone(currentFundData);
  draftState = withDl25FundContext(draftState, currentFundData);
  // Clona profondamente per evitare effetti collaterali
  const cloned: FundData = structuredClone(currentFundData);

  // Inizializza i sotto-oggetti se non esistono
  if (!cloned.annualData) {
    cloned.annualData = {} as any;
  }
  if (!cloned.fondoAccessorioDipendenteData) {
    cloned.fondoAccessorioDipendenteData = {} as any;
  }
  if (!cloned.fondoElevateQualificazioniData) {
    cloned.fondoElevateQualificazioniData = {} as any;
  }
  if (!cloned.fondoDirigenzaData) {
    cloned.fondoDirigenzaData = {} as any;
  }
  if (!cloned.historicalData) {
    cloned.historicalData = {} as any;
  }

  // --- Step 1: Dati Ente (Classificazione Canonica dell'Ente) ---
  if (currentFundData.annualData?.annoRiferimento === 2026 &&
      currentFundData.annualData.hasDirigenza === undefined &&
      draftState.ente.hasDirigenza !== undefined) {
    cloned.annualData.hasDirigenza = draftState.ente.hasDirigenza;
  }
  if (draftState.ente.entityType !== undefined) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'annualData.entityClassification.entityType',
      draftState.ente.entityType,
      localSources,
      bypassConflictProtection
    );
  }
  if (
    draftState.ente.territorialContext !== undefined ||
    currentFundData.annualData?.entityClassification?.territorialContext !== undefined
  ) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'annualData.entityClassification.territorialContext',
      draftState.ente.territorialContext,
      localSources,
      bypassConflictProtection
    );
  }
  if (
    draftState.ente.art33ManualDecision !== undefined ||
    currentFundData.annualData?.art33ManualDecision !== undefined
  ) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'annualData.art33ManualDecision',
      draftState.ente.art33ManualDecision,
      localSources,
      bypassConflictProtection
    );
  }

  // Trasferimento dello straordinario storico 2016 (protetto)
  if (draftState.art23.fondoStraordinario2016 !== undefined) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'historicalData.fondoStraordinario2016',
      draftState.art23.fondoStraordinario2016,
      localSources,
      bypassConflictProtection
    );
  }

  // --- Step 2: Dati Limite Art. 23 (Trasferimento Completo per Coerenza) ---
  if (draftState.art23.limite2016CertificatoEnte !== undefined) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'historicalData.manualPersonalFundLimit2016',
      draftState.art23.limite2016CertificatoEnte,
      localSources,
      bypassConflictProtection
    );
  }
  if (draftState.art23.fondoPersonaleDipendente2016 !== undefined) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'historicalData.fondoSalarioAccessorioPersonaleNonDirEQ2016',
      draftState.art23.fondoPersonaleDipendente2016,
      localSources,
      bypassConflictProtection
    );
  }
  if (draftState.art23.fondoEqPo2016 !== undefined) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'historicalData.fondoElevateQualificazioni2016',
      draftState.art23.fondoEqPo2016,
      localSources,
      bypassConflictProtection
    );
  }
  if (draftState.art23.fondoDirigenza2016 !== undefined) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'historicalData.fondoDirigenza2016',
      draftState.art23.fondoDirigenza2016,
      localSources,
      bypassConflictProtection
    );
  }
  if (draftState.art23.risorseSegretario2016 !== undefined) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'historicalData.risorseSegretarioComunale2016',
      draftState.art23.risorseSegretario2016,
      localSources,
      bypassConflictProtection
    );
  }
  if (draftState.art23.fondoDipendenti2018Soggetto !== undefined) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'historicalData.fondoPersonaleNonDirEQ2018_Art23',
      draftState.art23.fondoDipendenti2018Soggetto,
      localSources,
      bypassConflictProtection
    );
  }
  if (draftState.art23.risorsePoEq2018Soggette !== undefined) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'historicalData.fondoEQ2018_Art23',
      draftState.art23.risorsePoEq2018Soggette,
      localSources,
      bypassConflictProtection
    );
  }

  // Dipendenti equivalenti, manual mode e personale
  const isManualFteMode = draftState.art23.usaCalcoloManualePersonaleArt23;
  const hasCompleteAnalyticFtePayload =
    (draftState.art23.personale2018Art23?.length ?? 0) > 0 &&
    (draftState.art23.personale2026Art23?.length ?? 0) > 0;

  if (isManualFteMode === false && hasCompleteAnalyticFtePayload) {
    cloned.annualData.isArt23FteManualMode = false;
    delete (cloned.annualData as any).manualDipendentiEquivalenti2018;
    delete (cloned.annualData as any).manualDipendentiEquivalentiAnnoRif;
    if (cloned.personaleServizio) {
      delete (cloned.personaleServizio as any).manualDipendentiEquivalenti;
    }
  } else if (isManualFteMode === false) {
    // Comportamento legacy pre-PR28 per false con payload analitico incompleto
    if (draftState.art23.manualDipendentiEquivalenti2018 !== undefined) {
      setFieldWithProtection(
        cloned,
        currentFundData,
        'annualData.manualDipendentiEquivalenti2018',
        draftState.art23.manualDipendentiEquivalenti2018,
        localSources,
        bypassConflictProtection
      );
    }
    if (draftState.art23.manualDipendentiEquivalenti2026 !== undefined) {
      if (!cloned.personaleServizio) {
        cloned.personaleServizio = {} as any;
      }
      cloned.personaleServizio.manualDipendentiEquivalenti = draftState.art23.manualDipendentiEquivalenti2026;
      setFieldWithProtection(
        cloned,
        currentFundData,
        'annualData.manualDipendentiEquivalentiAnnoRif',
        draftState.art23.manualDipendentiEquivalenti2026,
        localSources,
        bypassConflictProtection
      );
    }
  } else if (isManualFteMode === true) {
    cloned.annualData.isArt23FteManualMode = true;
    if (draftState.art23.manualDipendentiEquivalenti2018 !== undefined) {
      setFieldWithProtection(
        cloned,
        currentFundData,
        'annualData.manualDipendentiEquivalenti2018',
        draftState.art23.manualDipendentiEquivalenti2018,
        localSources,
        bypassConflictProtection
      );
    }
    if (draftState.art23.manualDipendentiEquivalenti2026 !== undefined) {
      if (!cloned.personaleServizio) {
        cloned.personaleServizio = {} as any;
      }
      cloned.personaleServizio.manualDipendentiEquivalenti = draftState.art23.manualDipendentiEquivalenti2026;
      setFieldWithProtection(
        cloned,
        currentFundData,
        'annualData.manualDipendentiEquivalentiAnnoRif',
        draftState.art23.manualDipendentiEquivalenti2026,
        localSources,
        bypassConflictProtection
      );
    }
  } else {
    // Preserva il comportamento legacy quando usaCalcoloManualePersonaleArt23 è undefined
    if (draftState.art23.manualDipendentiEquivalenti2018 !== undefined) {
      setFieldWithProtection(
        cloned,
        currentFundData,
        'annualData.manualDipendentiEquivalenti2018',
        draftState.art23.manualDipendentiEquivalenti2018,
        localSources,
        bypassConflictProtection
      );
    }
    if (draftState.art23.manualDipendentiEquivalenti2026 !== undefined) {
      if (!cloned.personaleServizio) {
        cloned.personaleServizio = {} as any;
      }
      cloned.personaleServizio.manualDipendentiEquivalenti = draftState.art23.manualDipendentiEquivalenti2026;
      setFieldWithProtection(
        cloned,
        currentFundData,
        'annualData.manualDipendentiEquivalentiAnnoRif',
        draftState.art23.manualDipendentiEquivalenti2026,
        localSources,
        bypassConflictProtection
      );
    }
  }

  if (draftState.art23.personale2018Art23 !== undefined) {
    cloned.annualData.personale2018PerArt23 = draftState.art23.personale2018Art23;
  }
  if (draftState.art23.personale2026Art23 !== undefined) {
    cloned.annualData.personaleAnnoRifPerArt23 = draftState.art23.personale2026Art23;
  }
  if (draftState.art23.fondoCertificatoParteStabile2018 !== undefined) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'annualData.fondoCertificatoParteStabile2018',
      draftState.art23.fondoCertificatoParteStabile2018,
      localSources,
      bypassConflictProtection
    );
  }

  // ─── Step 4 — Incrementi CCNL 23.02.2026 ───
  const current022 = calculateCcnl2026Increments(ccnl2026InputFromDraft(draftState));
  const ms2021 = current022.monteSalari2021;

  const ccnlRes = draftState.ccnl2026.result;
  const isCcnlCalcolabile = ccnlRes?.isCalcolabile ?? false;

  // Sincronizzazione parametri annualData.ccnl2024 per evitare ricalcoli divergenti dei useEffect legacy
  if (!cloned.annualData.ccnl2024) {
    cloned.annualData.ccnl2024 = {};
  }
  if (ms2021 !== undefined) cloned.annualData.ccnl2024.monteSalari2021 = ms2021;
  cloned.annualData.ccnl2024.fondoPersonale2025 = draftState.ccnl2026.fondoRisorseDecentrate2024;
  cloned.annualData.ccnl2024.fondoEQ2025 = draftState.ccnl2026.risorseEQ2024;

  // Transfer qualified INPUTS once, not computed money or residuals. Never append.
  if (draftState.ccnl2026.recoveryInstructions !== undefined) {
    cloned.annualData.ccnlRecovery = {
      instructions: structuredClone(draftState.ccnl2026.recoveryInstructions),
      fondoRisorseDecentrate2024: draftState.ccnl2026.fondoRisorseDecentrate2024,
      risorseEQ2024: draftState.ccnl2026.risorseEQ2024,
    };
  }

  if (isCcnlCalcolabile && ccnlRes) {
    // 0.14% Fondo (quota ripartita)
    if (ccnlRes.incremento014Fondo !== undefined) {
      setFieldWithProtection(
        cloned,
        currentFundData,
        'fondoAccessorioDipendenteData.st_art58c1_CCNL2026_incremento014_MS2021',
        ccnlRes.incremento014Fondo,
        localSources,
        bypassConflictProtection
      );
    }
    
    // 0.14% EQ (quota ripartita)
    if (ccnlRes.incremento014EQ !== undefined) {
      setFieldWithProtection(
        cloned,
        currentFundData,
        'fondoElevateQualificazioniData.st_incremento014_ms2021_eq',
        ccnlRes.incremento014EQ,
        localSources,
        bypassConflictProtection
      );
    }
    
    // I recuperi 0,14% non vengono generati automaticamente. Sono trasferibili
    // solo quando un futuro flusso istruttorio li rappresenterà per originYear.
    if (ccnlRes.arretrati014Fondo !== undefined) {
      setFieldWithProtection(
        cloned,
        currentFundData,
        'fondoAccessorioDipendenteData.vn_art58_CCNL2026_arretrati2024_2025',
        ccnlRes.arretrati014Fondo,
        localSources,
        bypassConflictProtection
      );
    }

    // Arretrati 0.14% EQ
    if (ccnlRes.arretrati014EQ !== undefined) {
      setFieldWithProtection(
        cloned,
        currentFundData,
        'fondoElevateQualificazioniData.va_arretrati014_eq',
        ccnlRes.arretrati014EQ,
        localSources,
        bypassConflictProtection
      );
    }

    // 0.22% Fondo: una sola destinazione economica canonica.
    if (!validateWizard2026Ccnl2026Step(draftState).some(c => c.severity === 'error') && current022.incremento022Fondo !== undefined) {
      setFieldWithProtection(
        cloned,
        currentFundData,
        'fondoAccessorioDipendenteData.vn_art58c2_CCNL2026_incremento022_MS2021',
        current022.incremento022Fondo,
        localSources,
        bypassConflictProtection
      );
    }

    // 0.22% EQ (quota ripartita)
    if (!validateWizard2026Ccnl2026Step(draftState).some(c => c.severity === 'error') && current022.incremento022EQ !== undefined) {
      setFieldWithProtection(
        cloned,
        currentFundData,
        'fondoElevateQualificazioniData.va_incremento022_ms2021_eq',
        current022.incremento022EQ,
        localSources,
        bypassConflictProtection
      );
    }

    // Non sincronizzare una seconda formula economica nei parametri legacy.
  }

  // ─── Step 5 — Conglobamento Art. 60 ───
  const art60Res = draftState.conglobamentoArt60.result;
  if (art60Res?.riduzioneTotale !== undefined) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'fondoAccessorioDipendenteData.st_art60c2_CCNL2026_decurtazioneIndennitaComparto',
      art60Res.riduzioneTotale,
      localSources,
      bypassConflictProtection
    );

    // Sincronizzazione parametro ivcConglobation per evitare azzeramento da useEffect legacy
    cloned.annualData.ccnl2024.ivcConglobation = {
      mode: 'analytic',
      totalReduction: art60Res.riduzioneTotale,
    };
  }

  // ─── Step 6 — Straordinario ───
  const strRes = draftState.straordinario.result;
  if (strRes) {
    if (strRes.incrementoParteStabileDaRiduzioneStraordinario !== undefined) {
      setFieldWithProtection(
        cloned,
        currentFundData,
        'fondoAccessorioDipendenteData.st_art79c1_art14c3_art67c2g_riduzioneStraordinario',
        strRes.incrementoParteStabileDaRiduzioneStraordinario,
        localSources,
        bypassConflictProtection
      );
    }
    if (strRes.riduzioneFondoDecentratoPerStraordinario !== undefined) {
      setFieldWithProtection(
        cloned,
        currentFundData,
        'fondoAccessorioDipendenteData.st_riduzioneFondoStraordinario',
        strRes.riduzioneFondoDecentratoPerStraordinario,
        localSources,
        bypassConflictProtection
      );
      setFieldWithProtection(
        cloned,
        currentFundData,
        'annualData.incrementoFondoStraordinario',
        strRes.riduzioneFondoDecentratoPerStraordinario,
        localSources,
        bypassConflictProtection
      );
      setFieldWithProtection(
        cloned,
        currentFundData,
        'annualData.riduzioneFondoParteStabile',
        strRes.riduzioneFondoDecentratoPerStraordinario > 0,
        localSources,
        bypassConflictProtection
      );
    }
    if (strRes.economieDaTrasferireVariabileUnaTantum !== undefined) {
      setFieldWithProtection(
        cloned,
        currentFundData,
        'fondoAccessorioDipendenteData.vn_art15c1m_art67c3e_risparmiStraordinario',
        strRes.economieDaTrasferireVariabileUnaTantum,
        localSources,
        bypassConflictProtection
      );
    }
    if (strRes.straordinarioOrdinarioSoggettoArt23 !== undefined) {
      setFieldWithProtection(
        cloned,
        currentFundData,
        'annualData.fondoLavoroStraordinario',
        strRes.straordinarioOrdinarioSoggettoArt23,
        localSources,
        bypassConflictProtection
      );
    }
  }

  const dl25Carry = resolveWizardDl25Carry(draftState);
  const dl25Applicato = dl25Carry.currentCumulativeApplied;
  if (dl25Carry.state === 'VALID' && dl25Applicato !== undefined && isDl25YearConsistent(draftState, currentFundData) && !validateWizard2026Dl25Step(draftState).some(c => c.severity === 'error')) {
    setFieldWithProtection(
      cloned,
      currentFundData,
      'fondoAccessorioDipendenteData.st_incrementoDL25_2025',
      dl25Applicato,
      localSources,
      bypassConflictProtection
    );
    // Facts and stock are one operation; don't persist facts if manual conflict kept the old stock.
    if (cloned.fondoAccessorioDipendenteData?.st_incrementoDL25_2025 === dl25Applicato) {
      cloned.annualData.dl25 = dl25AnnualFacts(draftState);
      // Same explicit transfer: preserve the existing qualified financial result, never a numeric maximum alone.
      cloned.annualData.simulatoreRisultati = resolveWizardDl25Simulation(draftState);
      cloned.fondoAccessorioDipendenteData.st_incrementoDecretoPA = undefined;
      if (draftState.dl25.simulationInput) cloned.annualData.simulatoreInput = { ...draftState.dl25.simulationInput };
      if (draftState.dl25.popolazioneEnte !== undefined) cloned.annualData.numeroAbitanti = draftState.dl25.popolazioneEnte;
    }
  }

  const pnrr = resolveWizardPnrrFaculty({ ...draftState.pnrr, annoRiferimento: draftState.ente.annoRiferimento });
  if (draftState.pnrr.exerciseDecision !== undefined) {
    // Move the annual decision and its evidence together; a result cache is never evidence.
    cloned.annualData = { ...cloned.annualData,
      pnrrExerciseDecision: draftState.pnrr.exerciseDecision,
      pnrrSubject: draftState.pnrr.soggettoAttuatorePnrr ?? undefined,
      fondoStabile2016PNRR: draftState.pnrr.componenteStabileFondoDipendenti2016,
      calcolatoIncrementoPNRR3: pnrr.maximumAvailable,
      rispettoEquilibrioBilancioPrecedente: draftState.pnrr.equilibrioEsercizioPrecedente ?? undefined,
      rispettoDebitoCommercialePrecedente: draftState.pnrr.parametriDebitoCommercialeEsercizioPrecedente ?? undefined,
      approvazioneRendicontoPrecedente: draftState.pnrr.rendicontoApprovatoTermini ?? undefined,
      incidenzaSalarioAccessorioUltimoRendiconto: resolveWizardPnrrIncidence(draftState.pnrr),
    };
    setFieldWithProtection(cloned, currentFundData,
      'fondoAccessorioDipendenteData.vn_dl13_art8c3_incrementoPNRR_max5stabile2016',
      pnrr.exerciseDecision === 'NOT_EXERCISED' ? 0 : draftState.pnrr.incrementoApplicato,
      localSources, bypassConflictProtection);
  }

  // Nota: i limiti massimi D.L. 25/2025, PNRR e il limite Art. 23 non vengono scritti su cloned
  // in quanto rappresentano tetti massimi o dati di controllo. D.L. 25 alimenta il fondo
  // solo se l'ente indica un importo applicato esplicito.

  return cloned;
}

/**
 * Genera la griglia di anteprima dei campi da trasferire, calcolando i delta
 * rispetto allo stato attuale.
 */
export function buildWizard2026TransferPreview(
  draftState: Wizard2026DraftState,
  currentFundData: FundData,
  localSources?: Record<string, string>
): Wizard2026TransferPreview {
  draftState = withDl25FundContext(draftState, currentFundData);
  const simulatedFundData = simulateWizard2026Transfer(draftState, currentFundData, localSources, false);
  const rawSimulatedFundData = simulateWizard2026Transfer(draftState, currentFundData, localSources, true);
  const items: Wizard2026TransferPreviewItem[] = [];

  const blockingErrors = [...selectWizard2026BlockingErrors(draftState), ...validateWizard2026Dl25Step(draftState).filter(c => c.severity === 'error'), ...validateWizard2026Ccnl2026Step(draftState).filter(c => c.severity === 'error')];
  const raw022 = FinancialMath.addExact(resolve022LegacyValue(rawSimulatedFundData.fondoAccessorioDipendenteData).amount,
    rawSimulatedFundData.fondoElevateQualificazioniData?.va_incremento022_ms2021_eq ?? 0);
  const canonical022 = qualifyCcnl022AnnualAllocation({ annoRiferimento: rawSimulatedFundData.annualData.annoRiferimento,
    monteSalari2021: rawSimulatedFundData.annualData.ccnl2024?.monteSalari2021, amount: raw022,
    isStrutturalmenteDeficitario: currentFundData.annualData.isEnteStrutturalmenteDeficitario });
  const scopeMismatch022 = raw022 > 0 && draftState.ente.isStrutturalmenteDeficitario === true
    && currentFundData.annualData.isEnteStrutturalmenteDeficitario !== true;
  if (canonical022.reason === 'CCNL2026-022-COSFEL-UNDETERMINED' || scopeMismatch022) blockingErrors.push({
    id: scopeMismatch022 ? 'CCNL2026-022-COSFEL-CANONICAL-SCOPE-UNQUALIFIED' : canonical022.reason!, severity: 'error', step: 'Step 4 - Incrementi CCNL',
    message: 'Qualificazione COSFEL non rappresentata nel FundData: completare la verifica del regime applicabile prima di applicare importi.',
    field: 'incremento022Anno', norma: 'Regime da verificare - LEGAL_REVIEW_REQUIRED' });
  const isBlocked = currentFundData.metadata?.snapshotStatus === AnnualSnapshotStatus.CLOSED || blockingErrors.length > 0;
  const isCcnlCalcolabile = draftState.ccnl2026.result?.isCalcolabile ?? false;

  // Helper per valutare lo status del campo considerando la protezione CONFLICT
  const getFieldStatus = (path: string, defaultStatus: Wizard2026TransferStatus) => {
    if (isBlocked) return 'BLOCKED';
    
    // Estrai valore attuale
    const parts = path.split('.');
    let currentVal: any = currentFundData;
    for (const part of parts) {
      currentVal = currentVal?.[part];
    }
    
    // Estrai valore proposto grezzo (senza protezione per rilevare conflitti rispetto alla proposta reale del wizard)
    let proposedVal: any = rawSimulatedFundData;
    for (const part of parts) {
      proposedVal = proposedVal?.[part];
    }
    
    if (hasProtectedValue(path, currentVal, proposedVal, localSources)) {
      return 'CONFLICT';
    }
    return defaultStatus;
  };

  if (currentFundData.annualData?.annoRiferimento === 2026 &&
      currentFundData.annualData.hasDirigenza === undefined &&
      draftState.ente.hasDirigenza !== undefined) {
    items.push({
      id: 'annualData_hasDirigenza',
      categoria: 'CONFIGURAZIONE_ANNUALE',
      etichetta: 'Ente dotato di personale dirigente',
      descrizione: 'Risposta registrata nei dati dell’ente.',
      campoDestinazione: 'annualData.hasDirigenza',
      valoreAttuale: null,
      valoreProposto: draftState.ente.hasDirigenza,
      status: isBlocked ? 'BLOCKED' : 'READY',
      rilevanzaArt23: 'NON_RILEVANTE',
      notaArt23: 'Definisce se il quadro dell’ente comprende la Dirigenza.',
      spiegazioneUtente: 'Completa il dato mancante nella Costituzione del Fondo 2026.',
    });
  }

  // 1. Straordinario storico 2016
  const valStr2016Attuale = currentFundData.historicalData?.fondoStraordinario2016 ?? 0;
  const valStr2016Proposto = simulatedFundData.historicalData?.fondoStraordinario2016 ?? 0;
  const statusStr2016 = getFieldStatus(
    'historicalData.fondoStraordinario2016',
    draftState.art23.fondoStraordinario2016 === undefined ? 'MISSING_DATA' : 'READY'
  );
  items.push({
    id: 'historicalData_fondoStraordinario2016',
    categoria: 'CONFIGURAZIONE_ANNUALE',
    etichetta: 'Fondo straordinario storico anno 2016',
    descrizione: 'Consistenza dello straordinario storico 2016, impiegato per la determinazione del limite Art. 23 complessivo.',
    campoDestinazione: 'historicalData.fondoStraordinario2016',
    valoreAttuale: valStr2016Attuale,
    valoreProposto: valStr2016Proposto,
    differenza: valStr2016Proposto - valStr2016Attuale,
    status: statusStr2016,
    rilevanzaArt23: 'NON_RILEVANTE',
    notaArt23: 'Dato storico di configurazione per il tetto di spesa.',
    spiegazioneUtente: 'Configurazione del parametro dello straordinario storico 2016 nel database locale.',
  });

  // 1b. Fondo certificato di parte stabile 2018
  const valFondoStabile2018Attuale = currentFundData.annualData?.fondoCertificatoParteStabile2018 ?? 0;
  const valFondoStabile2018Proposto = simulatedFundData.annualData?.fondoCertificatoParteStabile2018 ?? 0;
  const statusFondoStabile2018 = getFieldStatus(
    'annualData.fondoCertificatoParteStabile2018',
    draftState.art23.fondoCertificatoParteStabile2018 === undefined ? 'MISSING_DATA' : 'READY'
  );
  items.push({
    id: 'annualData_fondoCertificatoParteStabile2018',
    categoria: 'CONFIGURAZIONE_ANNUALE',
    etichetta: 'Fondo certificato di parte stabile 2018',
    descrizione: 'Fondo di parte stabile del 2018, usato per determinare l\'incremento stabile da assunzioni.',
    campoDestinazione: 'annualData.fondoCertificatoParteStabile2018',
    valoreAttuale: valFondoStabile2018Attuale,
    valoreProposto: valFondoStabile2018Proposto,
    differenza: valFondoStabile2018Proposto - valFondoStabile2018Attuale,
    status: statusFondoStabile2018,
    rilevanzaArt23: 'NON_RILEVANTE',
    notaArt23: 'Dato di input per il calcolo dell\'incremento del personale.',
    spiegazioneUtente: 'Alimenta il calcolo dell\'incremento stabile ex Art. 79 comma 1 lett. c).',
  });

  // 1c. Stima legacy incremento stabile personale — NON trasferita al Fondo (SOLO CONTROLLO se presente stima legacy > 0)
  const legacyEstimateArt79c1c = draftState.art23.legacyArt79c1cEstimate;
  if (legacyEstimateArt79c1c !== undefined && legacyEstimateArt79c1c > 0) {
    const valIncStabilePersAttuale = currentFundData.fondoAccessorioDipendenteData?.st_art79c1c_incrementoStabileConsistenzaPers ?? 0;
    items.push({
      id: 'st_art79c1c_incrementoStabileConsistenzaPers',
      categoria: 'SOLO_CONTROLLO',
      etichetta: 'Stima legacy incremento stabile personale — NON trasferita',
      descrizione: 'Stima istruttoria basata sul differenziale di personale rispetto al 2018 non applicata al Fondo.',
      campoDestinazione: 'simulato.art79c1c.stimaLegacy',
      valoreAttuale: valIncStabilePersAttuale,
      valoreProposto: legacyEstimateArt79c1c,
      differenza: 0,
      status: 'CONTROL_ONLY',
      rilevanzaArt23: 'SOLO_CONTROLLO',
      notaArt23: 'Non trasferito al Fondo (solo a fini istruttori).',
      spiegazioneUtente:
        'Il calcolo 2018→anno corrente non costituisce la metodologia canonica dell\'art.79 c.1 lett.c. La stima resta visibile esclusivamente a fini istruttori e non modifica il Fondo.',
    });
  }

  // 1d. Metodo di quantificazione personale Art. 23 (FTE)
  const isManualModeDraft = draftState.art23.usaCalcoloManualePersonaleArt23;
  const hasCompleteAnalyticFtePayload =
    (draftState.art23.personale2018Art23?.length ?? 0) > 0 &&
    (draftState.art23.personale2026Art23?.length ?? 0) > 0;

  const manual2018Current = currentFundData.annualData?.manualDipendentiEquivalenti2018;
  const manualAnnoRifCurrent =
    currentFundData.annualData?.manualDipendentiEquivalentiAnnoRif ??
    currentFundData.personaleServizio?.manualDipendentiEquivalenti;
  const isManualModeCurrent =
    currentFundData.annualData?.isArt23FteManualMode !== undefined
      ? currentFundData.annualData.isArt23FteManualMode
      : (currentFundData.personaleServizio?.isManualMode ||
         manual2018Current !== undefined ||
         manualAnnoRifCurrent !== undefined);

  let fteValoreAttuale: string;
  if (isManualModeCurrent && (manual2018Current !== undefined || manualAnnoRifCurrent !== undefined)) {
    fteValoreAttuale = `Manuale — FTE 2018: ${manual2018Current ?? 'n/d'}; FTE anno: ${manualAnnoRifCurrent ?? 'n/d'}`;
  } else if (isManualModeCurrent) {
    fteValoreAttuale = 'Manuale';
  } else {
    fteValoreAttuale = 'Analitico (Elenco personale)';
  }

  let fteValoreProposto: string;
  if (isManualModeDraft === false && hasCompleteAnalyticFtePayload) {
    if (isManualModeCurrent || draftState.art23.manualDipendentiEquivalenti2018 !== undefined || draftState.art23.manualDipendentiEquivalenti2026 !== undefined) {
      fteValoreProposto = 'Analitico — override manuali rimossi';
    } else {
      fteValoreProposto = 'Analitico (Elenco personale)';
    }
  } else if (isManualModeDraft === false) {
    // False con payload incompleto: i manuali di destinazione (se presenti) o del draft (se definiti) vengono preservati
    if (draftState.art23.manualDipendentiEquivalenti2018 !== undefined || draftState.art23.manualDipendentiEquivalenti2026 !== undefined) {
      const fte2018Prop = draftState.art23.manualDipendentiEquivalenti2018 ?? manual2018Current ?? 'n/d';
      const fte2026Prop = draftState.art23.manualDipendentiEquivalenti2026 ?? manualAnnoRifCurrent ?? 'n/d';
      fteValoreProposto = `Manuale (draft) — FTE 2018: ${fte2018Prop}; FTE anno: ${fte2026Prop}`;
    } else if (isManualModeCurrent) {
      fteValoreProposto = fteValoreAttuale;
    } else {
      fteValoreProposto = 'Analitico (Elenco personale incompleto)';
    }
  } else if (isManualModeDraft === true) {
    const fte2018Prop = draftState.art23.manualDipendentiEquivalenti2018 ?? 'n/d';
    const fte2026Prop = draftState.art23.manualDipendentiEquivalenti2026 ?? 'n/d';
    fteValoreProposto = `Manuale — FTE 2018: ${fte2018Prop}; FTE anno: ${fte2026Prop}`;
  } else {
    fteValoreProposto = fteValoreAttuale;
  }

  let fteSpiegazioneUtente: string;
  if (isManualModeDraft === false && hasCompleteAnalyticFtePayload) {
    fteSpiegazioneUtente =
      'Il Wizard dispone degli elenchi analitici completi 2018 e anno di riferimento. Gli eventuali FTE manuali memorizzati nel Fondo vengono rimossi dal dato trasferito. Prima del trasferimento viene creato uno snapshot di sicurezza per il rollback.';
  } else if (isManualModeDraft === false) {
    fteSpiegazioneUtente =
      'Il payload analitico non contiene entrambi gli elenchi completi. Gli eventuali override FTE manuali già presenti vengono mantenuti secondo il comportamento legacy e non vengono cancellati automaticamente.';
  } else if (isManualModeDraft === true) {
    fteSpiegazioneUtente =
      'Il Wizard trasferisce i valori FTE manuali indicati per il 2018 e per l’anno di riferimento.';
  } else {
    fteSpiegazioneUtente =
      'Il metodo FTE non è stato esplicitamente definito nel draft: viene preservato il comportamento legacy.';
  }

  if (isManualModeDraft !== undefined || isManualModeCurrent) {
    items.push({
      id: 'art23_fte_quantification_mode',
      categoria: 'CONFIGURAZIONE_ANNUALE',
      etichetta: 'Metodo di quantificazione personale Art. 23',
      descrizione: 'Metodo di determinazione delle unità equivalenti (FTE) per l\'adeguamento del limite 2016.',
      valoreAttuale: fteValoreAttuale,
      valoreProposto: fteValoreProposto,
      status: isBlocked ? 'BLOCKED' : 'READY',
      rilevanzaArt23: 'NON_RILEVANTE',
      notaArt23: 'Configurazione del calcolo del personale per il limite 2016.',
      spiegazioneUtente: fteSpiegazioneUtente,
    });
  }

  // 2. Quota 0,14% Fondo
  const valStabile014Attuale = currentFundData.fondoAccessorioDipendenteData?.st_art58c1_CCNL2026_incremento014_MS2021 ?? 0;
  const valStabile014Proposto = simulatedFundData.fondoAccessorioDipendenteData?.st_art58c1_CCNL2026_incremento014_MS2021 ?? 0;
  const statusStabile014 = getFieldStatus(
    'fondoAccessorioDipendenteData.st_art58c1_CCNL2026_incremento014_MS2021',
    !isCcnlCalcolabile || draftState.ccnl2026.result?.incremento014Fondo === undefined
      ? 'MISSING_DATA'
      : 'READY'
  );
  items.push({
    id: 'st_art58c1_CCNL2026_incremento014_MS2021',
    categoria: 'FONDO_DIPENDENTI_PARTE_STABILE',
    etichetta: 'Quota 0,14% destinata al Fondo risorse decentrate',
    descrizione: 'Quota dell\'incremento stabile dello 0,14% del Monte Salari 2021 ripartita al Fondo Dipendenti.',
    campoDestinazione: 'fondoAccessorioDipendenteData.st_art58c1_CCNL2026_incremento014_MS2021',
    valoreAttuale: valStabile014Attuale,
    valoreProposto: valStabile014Proposto,
    differenza: valStabile014Proposto - valStabile014Attuale,
    status: statusStabile014,
    rilevanzaArt23: 'FUORI_LIMITE',
    notaArt23: 'Escluso dal limite del trattamento accessorio.',
    spiegazioneUtente: 'Quota stabile dello 0,14% destinata al fondo del personale, esclusa dal limite dell\'Art. 23 c. 2.',
    rischioSovrascrittura: statusStabile014 !== 'CONFLICT',
    parametroIstruttorioCollegato: 'annualData.ccnl2024.monteSalari2021',
    spiegazioneRischio: 'Il campo è calcolato dinamicamente dalla pagina legacy. Se il Monte Salari 2021 non viene aggiornato nei parametri istruttori, il valore verrà ricalcolato all\'apertura della pagina.',
  } as any);

  // 2b. Quota 0,14% EQ
  const val014EqAttuale = currentFundData.fondoElevateQualificazioniData?.st_incremento014_ms2021_eq ?? 0;
  const val014EqProposto = simulatedFundData.fondoElevateQualificazioniData?.st_incremento014_ms2021_eq ?? 0;
  const status014Eq = getFieldStatus(
    'fondoElevateQualificazioniData.st_incremento014_ms2021_eq',
    !isCcnlCalcolabile || draftState.ccnl2026.result?.incremento014EQ === undefined
      ? 'MISSING_DATA'
      : 'READY'
  );
  items.push({
    id: 'st_incremento014_ms2021_eq',
    categoria: 'ELEVATE_QUALIFICAZIONI',
    etichetta: 'Quota 0,14% destinata alle Elevate Qualificazioni',
    descrizione: 'Quota dell\'incremento stabile dello 0,14% del Monte Salari 2021 ripartita alle EQ.',
    campoDestinazione: 'fondoElevateQualificazioniData.st_incremento014_ms2021_eq',
    valoreAttuale: val014EqAttuale,
    valoreProposto: val014EqProposto,
    differenza: val014EqProposto - val014EqAttuale,
    status: status014Eq,
    rilevanzaArt23: 'FUORI_LIMITE',
    notaArt23: 'Escluso dal limite del trattamento accessorio.',
    spiegazioneUtente: 'Quota stabile dello 0,14% destinata alle Elevate Qualificazioni, esclusa dal limite dell\'Art. 23 c. 2.',
  });

  // 3. Arretrati 0,14% Fondo
  const valArretrati014Attuale = currentFundData.fondoAccessorioDipendenteData?.vn_art58_CCNL2026_arretrati2024_2025 ?? 0;
  const valArretrati014Proposto = simulatedFundData.fondoAccessorioDipendenteData?.vn_art58_CCNL2026_arretrati2024_2025 ?? 0;
  const statusArretrati014 = getFieldStatus(
    'fondoAccessorioDipendenteData.vn_art58_CCNL2026_arretrati2024_2025',
    !isCcnlCalcolabile || draftState.ccnl2026.result?.arretrati014Fondo === undefined
      ? 'MISSING_DATA'
      : 'READY'
  );
  items.push({
    id: 'vn_art58_CCNL2026_arretrati2024_2025',
    categoria: 'FONDO_DIPENDENTI_PARTE_VARIABILE',
    etichetta: 'Recupero 0,14% istruito e destinato al Fondo',
    descrizione: 'Recupero distinto dalla quota corrente: viene trasferito solo se importo e annualità di origine sono stati istruiti.',
    campoDestinazione: 'fondoAccessorioDipendenteData.vn_art58_CCNL2026_arretrati2024_2025',
    valoreAttuale: valArretrati014Attuale,
    valoreProposto: valArretrati014Proposto,
    differenza: valArretrati014Proposto - valArretrati014Attuale,
    status: statusArretrati014,
    rilevanzaArt23: 'FUORI_LIMITE',
    notaArt23: 'Escluso dal limite del trattamento accessorio.',
    spiegazioneUtente: 'Quota variabile una tantum destinata al fondo del personale, esclusa dal limite dell\'Art. 23.',
  });

  // 3b. Arretrati 0,14% EQ
  const valArretrati014EqAttuale = currentFundData.fondoElevateQualificazioniData?.va_arretrati014_eq ?? 0;
  const valArretrati014EqProposto = simulatedFundData.fondoElevateQualificazioniData?.va_arretrati014_eq ?? 0;
  const statusArretrati014Eq = getFieldStatus(
    'fondoElevateQualificazioniData.va_arretrati014_eq',
    !isCcnlCalcolabile || draftState.ccnl2026.result?.arretrati014EQ === undefined
      ? 'MISSING_DATA'
      : 'READY'
  );
  items.push({
    id: 'va_arretrati014_eq',
    categoria: 'ELEVATE_QUALIFICAZIONI',
    etichetta: 'Recupero 0,14% istruito e destinato alle Elevate Qualificazioni',
    descrizione: 'Recupero distinto dalla quota corrente: viene trasferito alle EQ solo se importo e annualità di origine sono stati istruiti.',
    campoDestinazione: 'fondoElevateQualificazioniData.va_arretrati014_eq',
    valoreAttuale: valArretrati014EqAttuale,
    valoreProposto: valArretrati014EqProposto,
    differenza: valArretrati014EqProposto - valArretrati014EqAttuale,
    status: statusArretrati014Eq,
    rilevanzaArt23: 'FUORI_LIMITE',
    notaArt23: 'Escluso dal limite del trattamento accessorio.',
    spiegazioneUtente: 'Quota variabile una tantum destinata alle Elevate Qualificazioni, esclusa dal limite dell\'Art. 23.',
  });

  // 4. Quota 0,22% Fondo: il preview espone la stessa destinazione canonica del transfer.
  const val022FondoAttuale = currentFundData.fondoAccessorioDipendenteData?.vn_art58c2_CCNL2026_incremento022_MS2021 ?? 0;
  const val022FondoProposto = simulatedFundData.fondoAccessorioDipendenteData?.vn_art58c2_CCNL2026_incremento022_MS2021 ?? 0;
  const hasChosen022 = draftState.ccnl2026.incremento022Anno !== undefined;
  const status022Fondo = getFieldStatus(
    'fondoAccessorioDipendenteData.vn_art58c2_CCNL2026_incremento022_MS2021',
    !isCcnlCalcolabile ? 'MISSING_DATA' : !hasChosen022 ? 'MISSING_DATA' : 'READY'
  );
  items.push({
    id: 'CCNL_022_CURRENT',
    categoria: 'FONDO_DIPENDENTI_PARTE_VARIABILE',
    etichetta: 'Quota 0,22% destinata al Fondo risorse decentrate',
    descrizione: 'Quota dell\'incremento dello 0,22% del Monte Salari 2021 ripartita al Fondo Dipendenti.',
    campoDestinazione: 'fondoAccessorioDipendenteData.vn_art58c2_CCNL2026_incremento022_MS2021',
    valoreAttuale: val022FondoAttuale,
    valoreProposto: val022FondoProposto,
    differenza: val022FondoProposto - val022FondoAttuale,
    status: status022Fondo,
    rilevanzaArt23: 'FUORI_LIMITE',
    notaArt23: 'Escluso dal limite del trattamento accessorio.',
    spiegazioneUtente: 'Quota dello 0,22% destinata al fondo del personale, esclusa dal limite dell\'Art. 23 c. 2.',
    rischioSovrascrittura: status022Fondo !== 'CONFLICT',
    parametroIstruttorioCollegato: 'wizard2026.ccnl2026.incremento022Anno',
    spiegazioneRischio: 'Il massimo annuale resta un dato di controllo; qui viene trasferito solo lo stanziamento effettivamente scelto.',
  } as any);

  // 5. Quota 0,22% EQ
  const val022EqAttuale = currentFundData.fondoElevateQualificazioniData?.va_incremento022_ms2021_eq ?? 0;
  const val022EqProposto = simulatedFundData.fondoElevateQualificazioniData?.va_incremento022_ms2021_eq ?? 0;
  const status022Eq = getFieldStatus(
    'fondoElevateQualificazioniData.va_incremento022_ms2021_eq',
    !isCcnlCalcolabile ? 'MISSING_DATA' : !hasChosen022 ? 'MISSING_DATA' : 'READY'
  );
  items.push({
    id: 'va_incremento022_ms2021_eq',
    categoria: 'ELEVATE_QUALIFICAZIONI',
    etichetta: 'Quota 0,22% destinata alle Elevate Qualificazioni',
    descrizione: 'Quota dell\'incremento dello 0,22% del Monte Salari 2021 ripartita alle EQ.',
    campoDestinazione: 'fondoElevateQualificazioniData.va_incremento022_ms2021_eq',
    valoreAttuale: val022EqAttuale,
    valoreProposto: val022EqProposto,
    differenza: val022EqProposto - val022EqAttuale,
    status: status022Eq,
    rilevanzaArt23: 'FUORI_LIMITE',
    notaArt23: 'Escluso dal limite del trattamento accessorio.',
    spiegazioneUtente: 'Quota dello 0,22% destinata alle Elevate Qualificazioni, esclusa dal limite dell\'Art. 23 c. 2.',
    rischioSovrascrittura: status022Eq !== 'CONFLICT',
    parametroIstruttorioCollegato: 'annualData.ccnl2024.optionalIncreaseVariableFrom2026Percentage',
    spiegazioneRischio: 'La consultazione della pagina EQ non modifica l’importo. Gli aggiornamenti richiedono un’azione esplicita.',
  } as any);

  // 6. Riduzione stabile Fondo per conglobamento indennità di comparto
  const valCompartoAttuale = currentFundData.fondoAccessorioDipendenteData?.st_art60c2_CCNL2026_decurtazioneIndennitaComparto ?? 0;
  const valCompartoProposto = simulatedFundData.fondoAccessorioDipendenteData?.st_art60c2_CCNL2026_decurtazioneIndennitaComparto ?? 0;
  const hasArt60 = draftState.conglobamentoArt60.result?.riduzioneTotale !== undefined;
  const statusComparto = getFieldStatus(
    'fondoAccessorioDipendenteData.st_art60c2_CCNL2026_decurtazioneIndennitaComparto',
    !hasArt60 ? 'MISSING_DATA' : 'READY'
  );
  items.push({
    id: 'st_art60c2_CCNL2026_decurtazioneIndennitaComparto',
    categoria: 'FONDO_DIPENDENTI_PARTE_STABILE',
    etichetta: 'Riduzione stabile Fondo per conglobamento indennità di comparto',
    descrizione: 'Taglio stabile del Fondo dovuto al conglobamento di quota parte dell\'indennità di comparto.',
    campoDestinazione: 'fondoAccessorioDipendenteData.st_art60c2_CCNL2026_decurtazioneIndennitaComparto',
    valoreAttuale: valCompartoAttuale,
    valoreProposto: valCompartoProposto,
    differenza: valCompartoProposto - valCompartoAttuale,
    status: statusComparto,
    rilevanzaArt23: 'COMPUTO_FIGURATIVO',
    notaArt23: 'Rilevanza figurativa.',
    spiegazioneUtente: 'Questa riduzione ha natura figurativa: il taglio stabile non libera spazio finanziario all\'interno del limite Art. 23.',
    rischioSovrascrittura: statusComparto !== 'CONFLICT',
    parametroIstruttorioCollegato: 'annualData.ccnl2024.ivcConglobation.totalReduction',
    spiegazioneRischio: 'Se la riduzione non viene allineata anche nel parametro istruttorio, la pagina legacy ricalcolerà o azzererà il valore contabile.',
  } as any);

  // 7. Riduzione stabile del fondo straordinario destinata alla parte stabile
  const valRiduzioneStrAttuale = currentFundData.fondoAccessorioDipendenteData?.st_art79c1_art14c3_art67c2g_riduzioneStraordinario ?? 0;
  const valRiduzioneStrProposto = simulatedFundData.fondoAccessorioDipendenteData?.st_art79c1_art14c3_art67c2g_riduzioneStraordinario ?? 0;
  const hasStr = draftState.straordinario.result !== undefined;
  const statusRiduzioneStr = getFieldStatus(
    'fondoAccessorioDipendenteData.st_art79c1_art14c3_art67c2g_riduzioneStraordinario',
    !hasStr ? 'MISSING_DATA' : 'READY'
  );
  items.push({
    id: 'st_art79c1_art14c3_art67c2g_riduzioneStraordinario',
    categoria: 'FONDO_DIPENDENTI_PARTE_STABILE',
    etichetta: 'Riduzione stabile del fondo straordinario destinata alla parte stabile',
    descrizione: 'Trasferimento stabile di risorse dallo straordinario alla parte stabile del Fondo.',
    campoDestinazione: 'fondoAccessorioDipendenteData.st_art79c1_art14c3_art67c2g_riduzioneStraordinario',
    valoreAttuale: valRiduzioneStrAttuale,
    valoreProposto: valRiduzioneStrProposto,
    differenza: valRiduzioneStrProposto - valRiduzioneStrAttuale,
    status: statusRiduzioneStr,
    rilevanzaArt23: 'DENTRO_LIMITE',
    notaArt23: 'Soggetto al limite del trattamento accessorio.',
    spiegazioneUtente: 'La riduzione dello straordinario incrementa stabilmente il fondo dipendenti ed è soggetta al tetto Art. 23.',
  });

  // 7-bis. Riduzione per incremento fondo del Lavoro Straordinario (da sottrarre)
  const valRiduzioneFondoStrAttuale = currentFundData.fondoAccessorioDipendenteData?.st_riduzioneFondoStraordinario ?? 0;
  const valRiduzioneFondoStrProposto = simulatedFundData.fondoAccessorioDipendenteData?.st_riduzioneFondoStraordinario ?? 0;
  const statusRiduzioneFondoStr = getFieldStatus(
    'fondoAccessorioDipendenteData.st_riduzioneFondoStraordinario',
    !hasStr ? 'MISSING_DATA' : 'READY'
  );
  items.push({
    id: 'st_riduzioneFondoStraordinario',
    categoria: 'FONDO_DIPENDENTI_PARTE_STABILE',
    etichetta: 'Riduzione per incremento fondo del Lavoro Straordinario (da sottrarre)',
    descrizione: 'Decremento delle risorse stabili del fondo per finanziare l\'incremento dello straordinario.',
    campoDestinazione: 'fondoAccessorioDipendenteData.st_riduzioneFondoStraordinario',
    valoreAttuale: valRiduzioneFondoStrAttuale,
    valoreProposto: valRiduzioneFondoStrProposto,
    differenza: valRiduzioneFondoStrProposto - valRiduzioneFondoStrAttuale,
    status: statusRiduzioneFondoStr,
    rilevanzaArt23: 'DENTRO_LIMITE',
    notaArt23: 'Riduce la spesa soggetta al limite dell\'Art. 23.',
    spiegazioneUtente: 'La riduzione del fondo decentrato per finanziare lo straordinario.',
  });

  // 8. Economie del fondo straordinario da riversare una tantum
  const valEcoStrAttuale = currentFundData.fondoAccessorioDipendenteData?.vn_art15c1m_art67c3e_risparmiStraordinario ?? 0;
  const valEcoStrProposto = simulatedFundData.fondoAccessorioDipendenteData?.vn_art15c1m_art67c3e_risparmiStraordinario ?? 0;
  const statusEcoStr = getFieldStatus(
    'fondoAccessorioDipendenteData.vn_art15c1m_art67c3e_risparmiStraordinario',
    !hasStr ? 'MISSING_DATA' : 'READY'
  );
  items.push({
    id: 'vn_art15c1m_art67c3e_risparmiStraordinario',
    categoria: 'FONDO_DIPENDENTI_PARTE_VARIABILE',
    etichetta: 'Economie del fondo straordinario da riversare una tantum',
    descrizione: 'Risparmi dello straordinario dell\'anno precedente riversati nella parte variabile del fondo.',
    campoDestinazione: 'fondoAccessorioDipendenteData.vn_art15c1m_art67c3e_risparmiStraordinario',
    valoreAttuale: valEcoStrAttuale,
    valoreProposto: valEcoStrProposto,
    differenza: valEcoStrProposto - valEcoStrAttuale,
    status: statusEcoStr,
    rilevanzaArt23: 'FUORI_LIMITE',
    notaArt23: 'Escluso dal limite del trattamento accessorio.',
    spiegazioneUtente: 'Le economie dello straordinario destinate alla parte variabile sono escluse dal tetto dell\'Art. 23.',
  });

  // 9. Fondo lavoro straordinario ordinario dell’anno
  const valStrOrdAttuale = currentFundData.annualData?.fondoLavoroStraordinario ?? 0;
  const valStrOrdProposto = simulatedFundData.annualData?.fondoLavoroStraordinario ?? 0;
  const statusStrOrd = getFieldStatus(
    'annualData.fondoLavoroStraordinario',
    !hasStr ? 'MISSING_DATA' : 'READY'
  );
  items.push({
    id: 'annualData_fondoLavoroStraordinario',
    categoria: 'CONFIGURAZIONE_ANNUALE',
    etichetta: 'Fondo lavoro straordinario ordinario dell’anno',
    descrizione: 'Consistenza delle risorse dello straordinario ordinario per l\'anno corrente.',
    campoDestinazione: 'annualData.fondoLavoroStraordinario',
    valoreAttuale: valStrOrdAttuale,
    valoreProposto: valStrOrdProposto,
    differenza: valStrOrdProposto - valStrOrdAttuale,
    status: statusStrOrd,
    rilevanzaArt23: 'DENTRO_LIMITE',
    notaArt23: 'Soggetto al limite del trattamento accessorio.',
    spiegazioneUtente: 'Lo straordinario ordinario è calcolato nel trattamento accessorio soggetto al tetto complessivo.',
  });

  // 10. D.L. 25/2025 (Solo Limite - REQUIRES_CONFIRMATION)
  const valDl25Attuale = currentFundData.fondoAccessorioDipendenteData?.st_incrementoDL25_2025 ?? 0;
  const dl25Res = draftState.dl25.result;
  const dl25CarryPreview = resolveWizardDl25Carry(draftState);
  const valDl25Proposto = dl25CarryPreview.currentCumulativeApplied;
  const hasDl25 = dl25CarryPreview.totalCeiling !== undefined || dl25Res !== undefined;
  const isDl25Applicabile = dl25Res?.applicabilityStatus !== 'NOT_APPLICABLE';
  const isDl25ApplicatoValid =
    dl25CarryPreview.state === 'VALID';
  items.push({
    id: 'st_incrementoDL25_2025',
    categoria: isDl25ApplicatoValid ? 'FONDO_DIPENDENTI_PARTE_STABILE' : 'SOLO_CONTROLLO',
    etichetta: 'Stock stabile cumulativo D.L. 25/2025',
    descrizione: 'Stock precedente più il nuovo incremento deciso nell’anno, entro il plafond complessivo.',
    campoDestinazione: 'fondoAccessorioDipendenteData.st_incrementoDL25_2025',
    valoreAttuale: valDl25Attuale,
    valoreProposto: valDl25Proposto,
    differenza: valDl25Proposto === undefined ? undefined : valDl25Proposto - valDl25Attuale,
    status: isBlocked || dl25CarryPreview.state === 'INVALID' || !isDl25YearConsistent(draftState, currentFundData) ? 'BLOCKED' : !hasDl25 ? 'MISSING_DATA' : !isDl25Applicabile ? 'NOT_APPLICABLE' : isDl25ApplicatoValid ? getFieldStatus('fondoAccessorioDipendenteData.st_incrementoDL25_2025', 'READY') : 'REQUIRES_CONFIRMATION',
    rilevanzaArt23: 'FUORI_LIMITE',
    notaArt23: 'Escluso dal limite ordinario (opera in deroga al tetto 2016).',
    spiegazioneUtente: 'Il Fondo riceve una sola voce stabile: stock precedente più decisione dell’anno, previa verifica dei requisiti. Il delta resta nell’istruttoria.',
  });

  // 11. PNRR — Art. 8, comma 3, D.L. 13/2023 (Fondo Dipendenti - CONTROL_ONLY)
  const valPnrrDipAttuale = currentFundData.fondoAccessorioDipendenteData?.vn_dl13_art8c3_incrementoPNRR_max5stabile2016 ?? null;
  const pnrrRes = draftState.pnrr.result;
  const pnrrFaculty = resolveWizardPnrrFaculty({ ...draftState.pnrr, annoRiferimento: draftState.ente.annoRiferimento });
  const hasPnrrDecision = draftState.pnrr.exerciseDecision !== undefined;
  const valPnrrDipProposto = hasPnrrDecision ? pnrrFaculty.amountApplied ?? null : pnrrRes?.limiteMassimoPnrrFondoDipendenti ?? null;
  const hasPnrr = pnrrRes !== undefined;
  const isPnrrApplicabile = pnrrRes?.isApplicabile ?? false;
  items.push({
    id: 'vn_dl13_art8c3_incrementoPNRR_max5stabile2016',
    categoria: 'SOLO_CONTROLLO',
    etichetta: hasPnrrDecision ? 'Importo PNRR applicato al Fondo dipendenti' : 'Limite massimo PNRR Fondo dipendenti',
    descrizione: 'Limite massimo per gli incentivi PNRR relativi al personale dipendente.',
    campoDestinazione: 'fondoAccessorioDipendenteData.vn_dl13_art8c3_incrementoPNRR_max5stabile2016',
    valoreAttuale: valPnrrDipAttuale,
    valoreProposto: valPnrrDipProposto,
    differenza: valPnrrDipProposto === null || valPnrrDipAttuale === null ? undefined : valPnrrDipProposto - valPnrrDipAttuale,
    status: hasPnrrDecision ? pnrrFaculty.status === 'INVALID' ? 'BLOCKED' : pnrrFaculty.status === 'UNDETERMINED' ? 'MISSING_DATA' : 'READY'
      : isBlocked ? 'BLOCKED' : !hasPnrr ? 'MISSING_DATA' : !isPnrrApplicabile ? 'NOT_APPLICABLE' : 'CONTROL_ONLY',
    rilevanzaArt23: 'NON_RILEVANTE',
    notaArt23: 'Escluso dal limite del trattamento accessorio.',
    spiegazioneUtente: 'Rappresenta il tetto massimo delle risorse escluse dall\'Art. 23. Non alimenta in automatico la costituzione; l\'ente inserirà l\'importo effettivo.',
  });

  // 12. PNRR — Art. 8, comma 3, D.L. 13/2023 (Fondo Dirigenti - CONTROL_ONLY)
  const valPnrrDirAttuale = currentFundData.fondoDirigenzaData?.va_dl13_2023_art8c3_incrementoPNRR ?? 0;
  const valPnrrDirProposto = pnrrRes?.limiteMassimoPnrrFondoDirigenza ?? 0;
  const hasDirigenti = draftState.ente.hasDirigenza === true;
  items.push({
    id: 'va_dl13_2023_art8c3_incrementoPNRR',
    categoria: 'FONDO_DIRIGENTI',
    etichetta: 'Limite massimo PNRR Fondo dirigenti',
    descrizione: 'Limite massimo per gli incentivi PNRR relativi alla dirigenza.',
    campoDestinazione: 'fondoDirigenzaData.va_dl13_2023_art8c3_incrementoPNRR',
    valoreAttuale: valPnrrDirAttuale,
    valoreProposto: valPnrrDirProposto,
    differenza: valPnrrDirProposto - valPnrrDirAttuale,
    status: isBlocked ? 'BLOCKED' : !hasDirigenti ? 'NOT_APPLICABLE' : !hasPnrr ? 'MISSING_DATA' : !isPnrrApplicabile ? 'NOT_APPLICABLE' : 'CONTROL_ONLY',
    rilevanzaArt23: 'NON_RILEVANTE',
    notaArt23: 'Escluso dal limite del trattamento accessorio.',
    spiegazioneUtente: 'Rappresenta il tetto massimo delle risorse escluse dall\'Art. 23 per la dirigenza. Visibile solo se l\'ente ha personale dirigente.',
  });

  // 13. Limite Art. 23, comma 2, attualizzato (CONTROL_ONLY)
  const art23Presentation = presentWizardArt23(draftState.art23, draftState.ente.hasDirigenza);
  const valArt23Proposto = art23Presentation.adjustedLimit ?? null;
  const hasArt23 = art23Presentation.adjustedLimit !== undefined;
  items.push({
    id: 'limite_art23_attualizzato',
    categoria: 'SOLO_CONTROLLO',
    etichetta: 'Limite Art. 23, comma 2, attualizzato',
    descrizione: 'Limite massimo complessivo delle risorse accessorie dell\'ente.',
    campoDestinazione: 'N/A',
    valoreAttuale: null,
    valoreProposto: valArt23Proposto,
    status: isBlocked ? 'BLOCKED' : !hasArt23 ? 'MISSING_DATA' : 'CONTROL_ONLY',
    rilevanzaArt23: 'SOLO_CONTROLLO',
    notaArt23: 'Tetto complessivo del trattamento accessorio.',
    spiegazioneUtente: 'Dato di controllo generale. Non rappresenta una risorsa finanziabile, ma il limite complessivo di spesa.',
  });

  if (draftState.ccnl2026.recoveryInstructions !== undefined) {
    for (const recovery of resolveCcnlRecoveries(simulatedFundData.annualData.ccnlRecovery,
      draftState.ente.annoRiferimento ?? 2026, simulatedFundData.annualData.ccnl2024?.monteSalari2021)) {
      const i = recovery.instruction;
      items.push({
        id: `RECOVERY_INSTRUCTION:${i.kind}:${i.competenceYear}`, categoria: 'CONFIGURAZIONE_ANNUALE',
        etichetta: `Istruttoria ${i.kind === 'CCNL_014' ? '0,14%' : '0,22%'} competenza ${i.competenceYear}`,
        descrizione: `Riconoscimento ${i.recognitionYear}; ${recovery.route ?? 'destinazione da istruire'}; fonte: ${i.source ?? 'mancante'}`,
        campoDestinazione: 'annualData.ccnlRecovery.instructions',
        valoreProposto: recovery.status === 'VALID' ? `Fondo/performance: ${recovery.recoveryAmount}; EQ distinta: ${recovery.recoveryEqAmount}; ${recovery.decision}` : 'Da istruire',
        status: isBlocked || recovery.status === 'INVALID' ? 'BLOCKED' : recovery.status === 'UNDETERMINED' ? 'MISSING_DATA' : 'READY',
        rilevanzaArt23: 'FUORI_LIMITE', notaArt23: 'Esclusione art. 23, comma 2.',
        spiegazioneUtente: 'Trasferisce le istruzioni e le fonti per annualità. Il ledger determina il contributo al Fondo; la destinazione performance e la quota EQ restano distinte.',
      });
    }
  }
  // Preview must show the real proposal even when the protected simulation keeps
  // the adopted amount. Both paths use the same conflict decision above.
  for (const item of items) {
    if (item.status !== 'CONFLICT' || !item.campoDestinazione) continue;
    const proposal = item.campoDestinazione.split('.').reduce<any>((value, key) => value?.[key], rawSimulatedFundData);
    item.valoreProposto = proposal;
    if (typeof proposal === 'number' && typeof item.valoreAttuale === 'number') item.differenza = proposal - item.valoreAttuale;
    item.rischioSovrascrittura = false;
    item.spiegazioneRischio = 'Valore già presente: origine manuale o non ricostruibile. Conservato; ogni sostituzione richiede una decisione esplicita.';
  }
  return {
    items,
    hasBlockingIssues: isBlocked,
    warningCount: selectWizard2026Warnings(draftState).length,
  };
}
