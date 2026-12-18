import type { AnnualData, FondoDirigenzaData, FondoSegretarioComunaleData } from '../../domain';
import {
  segretarioConditionalByCode,
  type Segretario2027Data,
  type SegretarioConditionalItem2027,
  type SegretarioConditionalStatus,
  type SegretarioScavalcoStatus,
} from '../../domain/segretario2027';
import { mapLegacyTipologiaEnteToArt33EntityType } from '../shared/art33ApplicationPolicy';
import FinancialMath from '../../utils/financialMath';
import { formatCurrency } from '../../utils/formatters';

const r2 = (value: number) => FinancialMath.roundTo2DP(value);
const n = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

export interface Segretario2027ConditionalBreakdown {
  item: SegretarioConditionalItem2027;
  effectiveStatus: SegretarioConditionalStatus;
  subject: number;
  excluded: number;
  prudential: number;
  issue?: string;
}

export interface Segretario2027Analysis {
  mode: 'entity' | 'shared' | 'scavalco' | 'none' | undefined;
  sharePercent: number;
  shareFactor: number;
  isPiccoloComune: boolean;
  isComuneOltre100k: boolean;
  validationIssues: string[];
  warnings: string[];
  hasResidualValues: boolean;

  // Deduplica 0,80% e 0,22% MS 2021
  effective080Ms2021: number;
  effective022Ms2021: number;
  hasDuplicate080Ms2021: boolean;
  hasDuplicate022Ms2021: boolean;

  // Calcolatore MS storici ente
  suggested022Ms2018: number;
  suggested080Ms2021: number;
  suggested022Ms2021: number;

  // Breakdown voci in convenzione vs dirette
  sectionAPositionGross: number;
  sectionARisultatoGross: number;
  sectionAGross: number;
  sharedExcludedGross: number;
  sharedGrossTotal: number;
  sharedSubjectEntity: number;
  sharedExcludedEntity: number;
  sharedEntityTotal: number;

  directExcludedTotal: number;
  directSubjectTotal: number;
  directEntityTotal: number;

  // Scavalco e condizionali
  scavalcoAmount: number;
  scavalcoStatus: SegretarioScavalcoStatus;
  scavalcoSubject: number;
  scavalcoExcluded: number;
  scavalcoPrudential: number;
  conditionalBreakdowns: Segretario2027ConditionalBreakdown[];
  conditionalSubject: number;
  conditionalExcluded: number;
  conditionalPrudential: number;
  legacyAltriCompensiSubject: number;

  // Totali e limiti Art. 23 c. 2
  entityTotal: number;
  stableEntityTotal: number;
  variableEntityTotal: number;
  subjectBeforeDeroga: number;
  derogaExcludedAmount: number;
  subjectAmount: number;
  excludedCcnlLawAmount: number;
  excludedTotal: number;
  prudentialSubject: number;

  // Raccordi e simulatore
  interimDirigenzialeFromDirigenza: number;
  welfareAlternativo080: number;
  welfareExceeds080: boolean;
  simLimite2016QuotaEnte: number;
}

export function resolveSegretario2027Analysis(
  annual: AnnualData,
  segRaw: FondoSegretarioComunaleData | null | undefined,
  dirRaw?: FondoDirigenzaData | null | undefined
): Segretario2027Analysis {
  const seg = (segRaw ?? {}) as FondoSegretarioComunaleData;
  const s27: Segretario2027Data = annual.segretario2027 ?? {};
  const mode = annual.quadroRisorse2027?.secretaryMode;
  const rawPercent = seg.fin_percentualeCoperturaPostoSegretario;
  const sharePercent = mode === 'scavalco' || mode === 'none'
    ? 0
    : mode === 'entity'
      ? 100
      : rawPercent == null
        ? 100
        : rawPercent;
  const shareFactor = sharePercent / 100;

  const entityType =
    annual.entityClassification?.entityType ??
    mapLegacyTipologiaEnteToArt33EntityType(annual.tipologiaEnte);
  const abitanti = annual.numeroAbitanti ?? 0;
  const isPiccoloComune = entityType === 'COMUNE' && abitanti > 0 && abitanti <= 3000;
  const isComuneOltre100k = entityType === 'COMUNE' && abitanti > 100000;

  const validationIssues: string[] = [];
  const warnings: string[] = [];

  // Deduplica campi 0,80% e 0,22% MS 2021 (CCNL 23.02.2026 art. 40)
  const v080_26 = n(seg.va_art40c1_CCNL2026_incremento080MS2021);
  const v080_24 = n(seg.va_art40c1_CCNL2022_2024_incremento0_80MonteSalari2021);
  const hasDuplicate080Ms2021 = v080_26 > 0 && v080_24 > 0;
  const effective080Ms2021 = v080_26 > 0 ? v080_26 : v080_24;
  if (hasDuplicate080Ms2021) {
    warnings.push(
      'Rilevati entrambi i campi 0,80% MS 2021 (CCNL 2026 e legacy): viene conteggiato una sola volta il valore CCNL 2026. Consolidare il campo per rimuovere il duplicato.'
    );
  }

  const v022_26 = n(seg.va_art40c2_CCNL2026_incremento022MS2021_L207);
  const v022_24 = n(seg.va_art40c2_CCNL2022_2024_incremento0_22MonteSalari2021);
  const hasDuplicate022Ms2021 = v022_26 > 0 && v022_24 > 0;
  const effective022Ms2021 = v022_26 > 0 ? v022_26 : v022_24;
  if (hasDuplicate022Ms2021) {
    warnings.push(
      'Rilevati entrambi i campi 0,22% MS 2021 (CCNL 2026 e legacy): viene conteggiato una sola volta il valore CCNL 2026. Consolidare il campo per rimuovere il duplicato.'
    );
  }

  // Sezione A · Voci ordinariamente rilevanti (in riparto convenzione pro-quota)
  const posBase3c6 = n(seg.st_art3c6_CCNL2011_retribuzionePosizione);
  const posClassi60c1 = n(seg.st_art60c1_CCNL2024_retribuzionePosizioneClassi);
  const posComplessita = n(seg.st_art60c3_CCNL2024_maggiorazioneComplessita);
  const posGalleggiamento = n(seg.st_art60c5_CCNL2024_allineamentoDirigEQ);
  const posCapoluogo = n(s27.maggiorazioneCapoluogo15);
  const posMetro = n(s27.maggiorazioneMetropolitana20);
  const posUnione = n(s27.maggiorazioneUnione);
  const posSalvaguardia = n(s27.clausolaSalvaguardia);
  const posDisponibilita = n(s27.posizioneDisponibilita30gg);
  const posDg = n(s27.indennitaDirettoreGenerale);

  const sectionAPositionGross = r2(
    FinancialMath.sumAll(
      posBase3c6,
      posClassi60c1,
      posComplessita,
      posGalleggiamento,
      posCapoluogo,
      posMetro,
      posUnione,
      posSalvaguardia,
      posDisponibilita,
      posDg
    )
  );

  const ris10 = n(seg.va_art61c2_CCNL2024_retribuzioneRisultato10);
  const ris15 = n(seg.va_art61c2bis_CCNL2024_retribuzioneRisultato15);
  const risMetro = n(seg.va_art61c2ter_CCNL2024_superamentoLimiteMetropolitane);
  const sectionARisultatoGross = r2(FinancialMath.sumAll(ris10, ris15, risMetro));

  const multipleRisultatoCount = [ris10, ris15, risMetro].filter(v => v > 0).length;
  if (multipleRisultatoCount > 1) {
    validationIssues.push(
      'Le fasce della retribuzione di risultato (10%, 15%/20%, oltre 20%) sono alternative e non cumulabili (art. 39 CCNL 23.02.2026): consolidare in un’unica soglia.'
    );
  }

  if (posDg > 0 && !isComuneOltre100k) {
    validationIssues.push(
      'L’indennità di Direttore Generale (art. 108 TUEL / art. 44 CCNL 2001) è consentita solo nei Comuni con oltre 100.000 abitanti (e nelle Province con specifica previsione).'
    );
  }

  const sectionAGross = r2(sectionAPositionGross + sectionARisultatoGross);

  // Sezione B · Voci escluse in riparto convenzione (incrementi contrattuali posizione + 25% convenzione RGS Tabella 15)
  const sharedIncrementiPosizioneGross = r2(
    FinancialMath.sumAll(
      n(s27.incrementoPosizioneCCNL2020),
      n(seg.st_art58c1_CCNL2024_differenzialeAumento),
      n(s27.effettiDisapplicazioneArt107c3),
      n(seg.st_art36_CCNL2022_2024_incrementoRetribuzionePosizione)
    )
  );
  const sharedConvenzione25Gross = n(seg.st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni);
  const sharedExcludedGross = r2(sharedIncrementiPosizioneGross + sharedConvenzione25Gross);
  const sharedGrossTotal = r2(sectionAGross + sharedExcludedGross);

  if (mode === 'scavalco' && sharedGrossTotal > 0) {
    validationIssues.push(
      'In modalità "Solo a scavalco" non vanno inserite voci ordinarie di posizione o risultato da titolarità.'
    );
  }

  const sharedSubjectEntity = r2(FinancialMath.multiplyExact(sectionAGross, shareFactor));
  const sharedExcludedEntity = r2(FinancialMath.multiplyExact(sharedExcludedGross, shareFactor));
  const sharedEntityTotal = r2(sharedSubjectEntity + sharedExcludedEntity);

  // Sezione B · Voci escluse DIRETTE al 100% dell'ente (non ridotte da % convenzione)
  const inc022Ms2018 = n(seg.va_art61c3_CCNL2024_incremento022MonteSalari2018);
  const dirittiRogito = n(seg.va_art56c1f_CCNL2024_dirittiSegreteria);
  const incentiviTecnici = n(seg.va_art21c1m_CCNL2026_incentiviFunzioniTecniche);
  const pnrr5 = n(seg.va_art8c3_DL13_2023_incrementoPNRR);

  if (pnrr5 > 0 && !s27.pnrrExtensionConfirmed) {
    validationIssues.push(
      'Incremento 5% PNRR (art. 8, cc. 3-4, D.L. 13/2023) scaduto al 31.12.2026: confermare eventuale proroga normativa sul 2027 o azzerare l’importo.'
    );
  }

  const welfareAlternativo080 = n(s27.welfareAlternativo080);
  const welfareExceeds080 = welfareAlternativo080 > 0 && welfareAlternativo080 > effective080Ms2021 + 0.01;
  if (welfareExceeds080) {
    validationIssues.push(
      `La quota destinata a welfare integrativo (${formatCurrency(welfareAlternativo080)}) non può superare lo 0,80% MS 2021 (${formatCurrency(effective080Ms2021)}).`
    );
  }

  // Coperture esterne (100% ente)
  const quotaRimborsataMinistero = n(s27.quotaRimborsataMinistero);
  const quotaEnteSuRimborsoMinistero = n(s27.quotaEnteSuRimborsoMinistero);
  const contributoStatalePnrr = n(s27.contributoStatalePnrrPiccoliComuni);

  // Indennità di reggenza/supplenza a scavalco (art. 62, 100% ente utilizzatore)
  const scavalcoAmount = n(seg.st_art56c1h_CCNL2024_indennitaReggenzaSupplenza);
  const scavalcoStatus: SegretarioScavalcoStatus = s27.scavalcoStatus ?? 'DA_VERIFICARE';
  const scavalcoMotivation = (s27.scavalcoMotivation ?? '').trim();
  let scavalcoSubject = 0;
  let scavalcoExcluded = 0;
  let scavalcoPrudential = 0;

  if (scavalcoAmount > 0) {
    if (scavalcoStatus === 'ESCLUSA') {
      scavalcoExcluded = scavalcoAmount;
      if (!scavalcoMotivation) {
        validationIssues.push(
          'Indicare la motivazione normativa o istruttoria per l’esclusione dell’indennità di reggenza/supplenza a scavalco (art. 62).'
        );
      }
    } else if (scavalcoStatus === 'INCLUSA') {
      scavalcoSubject = scavalcoAmount;
      if (!scavalcoMotivation) {
        validationIssues.push(
          'Indicare la motivazione della classificazione dell’indennità di reggenza/supplenza a scavalco (art. 62).'
        );
      }
    } else {
      scavalcoSubject = scavalcoAmount;
      scavalcoPrudential = scavalcoAmount;
      validationIssues.push(
        'Classificare l’indennità di reggenza/supplenza a scavalco (art. 62) come Inclusa o Esclusa con motivazione (attualmente computata in via prudenziale).'
      );
    }
  }

  // Altri compensi ex lege (art. 56, c. 1, lett. i) · pannello condizionale a 4 stati
  const conditionalBreakdowns: Segretario2027ConditionalBreakdown[] = [];
  let conditionalSubject = 0;
  let conditionalExcluded = 0;
  let conditionalPrudential = 0;

  for (const item of s27.conditionalItems ?? []) {
    const amount = n(item.amount);
    const effectiveStatus: SegretarioConditionalStatus = item.status ?? 'DA_VERIFICARE';
    const spec = segretarioConditionalByCode[item.code];
    let subject = 0;
    let excluded = 0;
    let prudential = 0;
    let issue: string | undefined;

    if (spec?.requiresTitle && !item.title?.trim()) {
      issue = `Specificare la norma primaria o descrizione per ${item.code}.`;
    }

    if (amount > 0) {
      if (effectiveStatus === 'INCLUSA') {
        subject = amount;
      } else if (effectiveStatus === 'ESCLUSA') {
        excluded = amount;
        if (!item.exclusionReference?.trim()) {
          issue = issue ?? `Inserire il riferimento normativo/giurisprudenziale di esclusione per ${item.code}.`;
        }
      } else if (effectiveStatus === 'MISTA') {
        subject = n(item.subjectAmount);
        excluded = n(item.excludedAmount);
        const diff = Math.abs(FinancialMath.subtractExact(amount, FinancialMath.sumAll(subject, excluded)));
        if (diff > 0.01) {
          issue = issue ?? `Nella voce mista ${item.code}, quota inclusa + esclusa deve coincidere con l’importo totale (${formatCurrency(amount)}).`;
          // In caso di squadratura mista, evitiamo di perdere consistenza contabile in entityTotal mantenendo un allineamento prudenziale
          subject = r2(Math.max(0, FinancialMath.subtractExact(amount, excluded)));
        }
        if (excluded > 0 && !item.exclusionReference?.trim()) {
          issue = issue ?? `Inserire il riferimento normativo di esclusione per la quota esclusa di ${item.code}.`;
        }
      } else {
        subject = amount;
        prudential = amount;
        issue = issue ?? `Qualificare definitivamente la fonte condizionale ${item.code} (in stato Da verificare).`;
      }
    }

    if (issue) {
      validationIssues.push(issue);
    }

    conditionalSubject = r2(conditionalSubject + subject);
    conditionalExcluded = r2(conditionalExcluded + excluded);
    conditionalPrudential = r2(conditionalPrudential + prudential);
    conditionalBreakdowns.push({ item, effectiveStatus, subject, excluded, prudential, issue });
  }

  const legacyAltriCompensiSubject = n(seg.va_art56c1i_CCNL2024_altriCompensiLegge);
  if (legacyAltriCompensiSubject > 0) {
    validationIssues.push(
      'Altri compensi ex lege legacy (art. 56, c. 1, lett. i): trasferirli e qualificarli nel pannello condizionale a 4 stati (attualmente computati in via prudenziale nel limite).'
    );
  }

  const directExcludedCore = r2(
    FinancialMath.sumAll(
      inc022Ms2018,
      effective080Ms2021,
      effective022Ms2021,
      dirittiRogito,
      incentiviTecnici,
      pnrr5,
      quotaRimborsataMinistero,
      contributoStatalePnrr
    )
  );
  const directExcludedTotal = r2(FinancialMath.sumAll(directExcludedCore, scavalcoExcluded, conditionalExcluded));
  const directSubjectTotal = r2(
    FinancialMath.sumAll(
      quotaEnteSuRimborsoMinistero,
      scavalcoSubject,
      conditionalSubject,
      legacyAltriCompensiSubject
    )
  );
  const directEntityTotal = r2(directSubjectTotal + directExcludedTotal);

  const entityTotal = r2(sharedEntityTotal + directEntityTotal);
  const subjectBeforeDeroga = r2(sharedSubjectEntity + directSubjectTotal);
  const excludedCcnlLawAmount = r2(sharedExcludedEntity + directExcludedTotal);

  // Stima divisione stabile/variabile al solo fine del riepilogo aggregato compatibile con FundResult
  const stableEntityTotal = r2(
    FinancialMath.sumAll(
      FinancialMath.multiplyExact(sectionAPositionGross + sharedExcludedGross, shareFactor),
      scavalcoSubject + scavalcoExcluded
    )
  );
  const variableEntityTotal = r2(FinancialMath.subtractExact(entityTotal, stableEntityTotal));

  // Deroghe legislative D.L. 19/2026 e D.L. 44/2023
  const derogaMode = seg.segretarioDerogaMode ?? 'ordinario';
  let derogaExcludedAmount = 0;

  if (derogaMode === 'dl19_2026_solo_corrente' || derogaMode === 'dl19_2026_doppia_neutralizzazione') {
    if (!isPiccoloComune) {
      validationIssues.push(
        'La deroga D.L. 19/2026 (art. 3, c. 3) si applica esclusivamente ai Comuni con popolazione fino a 3.000 abitanti.'
      );
    } else {
      // Esclude solo i valori puntuali ex art. 58 c. 1 (posizione base senza galleggiamento/maggiorazioni extra) + risultato fino al 10% (art. 61 c. 2)
      const maxBasePositionPool = Math.max(0, sectionAPositionGross - posGalleggiamento);
      const rawDefaultBasePos = posBase3c6 + posClassi60c1;
      const requestedPosBase = s27.dl19PosizioneBaseArt58c1 != null ? n(s27.dl19PosizioneBaseArt58c1) : rawDefaultBasePos;
      if (s27.dl19PosizioneBaseArt58c1 != null && requestedPosBase > maxBasePositionPool + 0.01) {
        validationIssues.push(
          'La quota di posizione indicata per il D.L. 19/2026 supera la retribuzione di posizione ordinaria (al netto del galleggiamento).'
        );
      }
      const posEsclusaEntity = r2(
        FinancialMath.multiplyExact(Math.min(requestedPosBase, maxBasePositionPool), shareFactor)
      );
      const ris10EsclusoEntity = r2(FinancialMath.multiplyExact(ris10, shareFactor));
      derogaExcludedAmount = r2(Math.min(subjectBeforeDeroga, posEsclusaEntity + ris10EsclusoEntity));
    }
  } else if (derogaMode === 'dl44_2023_temporanea') {
    if (!s27.dl44ExtensionConfirmed) {
      validationIssues.push(
        'La deroga temporanea D.L. 44/2023 (art. 3, c. 6) è scaduta al 31.12.2026: confermare eventuale proroga normativa sul 2027 o passare a regime ordinario / D.L. 19/2026.'
      );
    } else {
      derogaExcludedAmount = subjectBeforeDeroga;
    }
  }

  const subjectAmount = r2(Math.max(0, FinancialMath.subtractExact(subjectBeforeDeroga, derogaExcludedAmount)));
  const excludedTotal = r2(excludedCcnlLawAmount + derogaExcludedAmount);
  const prudentialSubject = r2(scavalcoPrudential + conditionalPrudential + legacyAltriCompensiSubject);

  const hasResidualValues =
    sharedGrossTotal > 0 ||
    directEntityTotal > 0 ||
    (s27.conditionalItems?.some(item => n(item.amount) > 0) ?? false);

  const suggested022Ms2018 = r2(FinancialMath.multiplyExact(n(s27.ms2018), 0.0022));
  const suggested080Ms2021 = r2(FinancialMath.multiplyExact(n(s27.ms2021), 0.008));
  const suggested022Ms2021 = r2(FinancialMath.multiplyExact(n(s27.ms2021), 0.0022));

  const simBase = n(s27.simulatoreLimite2016Convenzione);
  const simPct = n(s27.simulatorePercentualeEnte2016);
  const simLimite2016QuotaEnte = r2(FinancialMath.multiplyExact(simBase, simPct / 100));

  return {
    mode,
    sharePercent,
    shareFactor,
    isPiccoloComune,
    isComuneOltre100k,
    validationIssues,
    warnings,
    hasResidualValues,
    effective080Ms2021,
    effective022Ms2021,
    hasDuplicate080Ms2021,
    hasDuplicate022Ms2021,
    suggested022Ms2018,
    suggested080Ms2021,
    suggested022Ms2021,
    sectionAPositionGross,
    sectionARisultatoGross,
    sectionAGross,
    sharedExcludedGross,
    sharedGrossTotal,
    sharedSubjectEntity,
    sharedExcludedEntity,
    sharedEntityTotal,
    directExcludedTotal,
    directSubjectTotal,
    directEntityTotal,
    scavalcoAmount,
    scavalcoStatus,
    scavalcoSubject,
    scavalcoExcluded,
    scavalcoPrudential,
    conditionalBreakdowns,
    conditionalSubject,
    conditionalExcluded,
    conditionalPrudential,
    legacyAltriCompensiSubject,
    entityTotal,
    stableEntityTotal,
    variableEntityTotal,
    subjectBeforeDeroga,
    derogaExcludedAmount,
    subjectAmount,
    excludedCcnlLawAmount,
    excludedTotal,
    prudentialSubject,
    interimDirigenzialeFromDirigenza: n(dirRaw?.u_art64c1_CCNL2024_coperturaInterimDirigenziale),
    welfareAlternativo080,
    welfareExceeds080,
    simLimite2016QuotaEnte,
  };
}
