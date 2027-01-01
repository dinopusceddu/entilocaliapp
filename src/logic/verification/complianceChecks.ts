import Big from 'big.js';
import { resolveSplit2027 } from '../calculation/constitution2027';
import { resolveAllocation2027 } from '../distribution/allocation2027';
import { qualifyCcnl022AnnualAllocation } from '../wizard2026/ccnl2026Increments';
import { resolve022LegacyValue } from '../calculation/canonicalFundLedger';
import FinancialMath from '../../utils/financialMath';
import { presentArt23Verification } from '../../domain/art23Verification';
import {
  NormalizedInput,
  CalculationResult,
  ComplianceCheck,
  DistribuzioneRisorseData,
  RisorsaVariabileDetail,
  NormativeData
} from '../../domain';

import { formatCurrency } from '../../utils/formatters.ts';
import { resolveDL25IncrementValue } from '../calculation/fundCalculations';

/**
 * Interfaccia interna per mappare fonti e usi vincolati in modo tipizzato.
 */
interface VincoloMapping {
  fonteKey: string; // keyof FondoAccessorioDipendenteData
  usoKey?: keyof DistribuzioneRisorseData;
  usoKeys?: (keyof DistribuzioneRisorseData)[];
  descrizione: string;
  riferimento: string;
}

/**
 * Verifica la corrispondenza tra le fonti di finanziamento vincolate e il loro utilizzo nella distribuzione delle risorse.
 * @param {NormalizedInput} input - L'input normalizzato.
 * @returns {ComplianceCheck[]} Un array di controlli di conformità relativi alle risorse vincolate.
 */
const verificaCorrispondenzaRisorseVincolate = (input: NormalizedInput): ComplianceCheck[] => {
  const { fondi, distribuzione } = input;
  const { dipendente } = fondi;
  
  const results: ComplianceCheck[] = [];

  const MAPPINGS_FONTI_USI_VINCOLATI: VincoloMapping[] = [
    {
      fonteKey: 'vn_art54_art67c3f_rimborsoSpeseNotifica',
      usoKey: 'p_compensiMessiNotificatori',
      descrizione: 'Corrispondenza Risorse Messi Notificatori',
      riferimento: 'Art. 54 CCNL 01.04.1999',
    },
    {
      fonteKey: 'vs_art67c3g_personaleCaseGioco',
      usoKey: 'p_compensiCaseGioco',
      descrizione: 'Corrispondenza Risorse Personale Case da Gioco',
      riferimento: 'Art. 67 c.3g CCNL 2018',
    },
    {
      fonteKey: 'vn_l145_art1c1091_incentiviRiscossioneIMUTARI',
      usoKey: 'p_incentiviIMUTARI',
      descrizione: 'Corrispondenza Risorse Incentivi IMU/TARI',
      riferimento: 'L. 145/2018 Art.1 c.1091',
    },
    {
      fonteKey: 'vn_art15c1k_art67c3c_incentiviTecniciCondoni',
      usoKeys: ['p_incentiviFunzioniTecnichePost2018', 'p_incentiviCondonoFunzioniTecnichePre2018'],
      descrizione: 'Corrispondenza Risorse Incentivi Funzioni Tecniche',
      riferimento: 'Art. 45 D.Lgs 36/2023',
    }
  ];

  for (const mapping of MAPPINGS_FONTI_USI_VINCOLATI) {
    const fonteImporto = (dipendente as any)[mapping.fonteKey] || 0;

    let usoImporto = 0;
    if (mapping.usoKey) {
      const detail = distribuzione[mapping.usoKey];
      usoImporto = (detail && typeof detail === 'object') ? (detail as RisorsaVariabileDetail).stanziate || 0 : 0;
    } else if (mapping.usoKeys) {
      usoImporto = mapping.usoKeys.reduce((sum: number, key) => {
        const detail = distribuzione[key];
        const val = (detail && typeof detail === 'object') ? (detail as RisorsaVariabileDetail).stanziate || 0 : 0;
        return sum + val;
      }, 0);
    }

    const id = `corrispondenza_${mapping.fonteKey}`;
    const valoreAttuale = `Fonte: ${formatCurrency(fonteImporto)}, Uso: ${formatCurrency(usoImporto)}`;

    if (usoImporto > fonteImporto) {
      results.push({
        id,
        descrizione: mapping.descrizione,
        isCompliant: false,
        valoreAttuale,
        limite: `Uso <= Fonte`,
        messaggio: `L'importo distribuito per questa finalità (${formatCurrency(usoImporto)}) supera la fonte dedicata (${formatCurrency(fonteImporto)}). Questo costituisce un'errata imputazione delle risorse.`,
        riferimentoNormativo: mapping.riferimento,
        gravita: 'error',
        relatedPage: 'distribuzioneRisorse',
      });
    } else if (fonteImporto > 0 && usoImporto < fonteImporto) {
      results.push({
        id,
        descrizione: mapping.descrizione,
        isCompliant: true,
        valoreAttuale,
        limite: `Uso <= Fonte`,
        messaggio: `Non tutte le risorse della fonte dedicata (${formatCurrency(fonteImporto)}) sono state allocate per questa finalità. Si suggerisce di verificare la corretta allocazione di ${formatCurrency(fonteImporto - usoImporto)}.`,
        riferimentoNormativo: mapping.riferimento,
        gravita: 'warning',
        relatedPage: 'distribuzioneRisorse',
      });
    } else {
      results.push({
        id,
        descrizione: mapping.descrizione,
        isCompliant: true,
        valoreAttuale,
        limite: `Uso <= Fonte`,
        messaggio: "Le risorse stanziate corrispondono a quelle allocate.",
        riferimentoNormativo: mapping.riferimento,
        gravita: 'info',
      });
    }
  }

  return results;
};

export function guidedAllocationChecks2027(
  fund: Parameters<typeof resolveAllocation2027>[0], calculationResult: CalculationResult,
): ComplianceCheck[] {
  const checks: ComplianceCheck[] = [];
  const allocation = resolveAllocation2027(fund, calculationResult);
  const addIssue = (id: string, title: string, message: string, rule: string) => checks.push({
    id, descrizione: title, isCompliant: false, messaggio: message,
    riferimentoNormativo: 'Art. 38, comma ' + rule + ', CCNL 28.10.2026',
    gravita: 'warning', relatedPage: 'distribuzioneRisorse',
  });
  if (allocation.uses.stableGap) addIssue('distribuzione_copertura_stabile_2027', 'Oneri fissi senza copertura stabile',
    'Quota scoperta ' + formatCurrency(allocation.uses.stableGap) + '. Verifica oneri fissi e risorse stabili.', '1');
  const phases = [['proposta', allocation.proposal], ...(allocation.hasAgreement ? [['accordo', allocation.agreed] as const] : [])] as const;
  for (const [phase, check] of phases) {
    if (check.performanceGap && (allocation.hasAgreement || fund.annualData.riparto2027?.rows?.length))
      addIssue('riparto_performance_' + phase, 'Quota minima alla performance', 'Mancano ' + formatCurrency(check.performanceGap / 100) + ' nel riparto (' + phase + ').', '3');
    if (check.majorityGap && (allocation.hasAgreement || fund.annualData.riparto2027?.rows?.length))
      addIssue('riparto_prevalenza_' + phase, 'Parte prevalente alle lettere a)–f)', 'Mancano ' + formatCurrency(check.majorityGap / 100) + ' nel riparto (' + phase + ').', '3');
  }
  allocation.issues.forEach((issue, index) => addIssue('riparto_2027_' + index, 'Destinazione da riesaminare', issue.message, '2–4'));
  return checks;
}

export function refreshGuidedAllocationChecks2027(
  fund: Parameters<typeof resolveAllocation2027>[0], result: CalculationResult, checks: ComplianceCheck[],
): ComplianceCheck[] {
  const isGuidedCheck = (id: string) => id === 'distribuzione_copertura_stabile_2027'
    || /^(riparto_2027_\d+|riparto_(performance|prevalenza)_(proposta|accordo))$/.test(id);
  const updated = guidedAllocationChecks2027(fund, result);
  const index = checks.findIndex(check => isGuidedCheck(check.id));
  const otherChecks = checks.filter(check => !isGuidedCheck(check.id));
  if (index < 0) return [...otherChecks, ...updated];
  otherChecks.splice(index, 0, ...updated);
  return otherChecks;
}

/**
 * Esegue tutti i controlli di conformità normativa sul fondo calcolato e sui dati di input.
 * @param {CalculationResult} calculationResult - L'oggetto del fondo calcolato.
 * @param {NormalizedInput} input - L'input normalizzato.
 * @param {NormativeData} normativeData - I dati normativi.
 * @returns {ComplianceCheck[]} Un array di oggetti che rappresentano i risultati di ogni controllo.
 */
export const runAllComplianceChecks = (
  calculationResult: CalculationResult, 
  input: NormalizedInput, 
  normativeData: NormativeData
): ComplianceCheck[] => {
  let checks: ComplianceCheck[] = [];
  const { annualData, fondi, distribuzione, calculatedInputs, historicalData } = input;
  const { riferimenti_normativi } = normativeData;

  const pnrrEntry = calculationResult.canonicalFund?.entries?.find(entry => entry.id === 'PNRR_APPLIED');
  if (pnrrEntry?.status === 'INVALID') {
    const reasons = (pnrrEntry.provenance as { reasons: string[] }).reasons;
    checks.push({ id: 'PNRR_INVALID', descrizione: 'Facoltà PNRR non utilizzabile',
      isCompliant: false, valoreAttuale: 'Non ammissibile', limite: 'Art. 8, commi 3 e 4, D.L. 13/2023',
      messaggio: `Incremento PNRR non utilizzabile: ${reasons.join(', ')}`,
      riferimentoNormativo: 'Art. 8, commi 3 e 4, D.L. 13/2023', gravita: 'error', relatedPage: 'fondoDipendenti' });
  }

  // 1. Verifica Limite Art. 23, comma 2, D.Lgs. 75/2017
  const { limite, valoreSoggetto, delta } = calculationResult.compliance.art23c2;
  const superamento = delta < 0 ? Math.abs(delta) : 0;

  const art23View = presentArt23Verification(calculationResult);
  const dirigenzaArt23 = calculationResult.compliance.dirigenzaArt23;
  if (calculationResult.compliance.art23c2.review2027) {
    checks.push({
      id: 'limite_art23_c2', descrizione: art23View.label, isCompliant: art23View.isCompliant,
      valoreAttuale: art23View.ready ? formatCurrency(valoreSoggetto) : art23View.label,
      limite: art23View.formattedLimit,
      messaggio: !art23View.ready ? art23View.guidance : art23View.isOverLimit
        ? `Eccedenza di ${formatCurrency(superamento)}. Riesaminare le componenti nella verifica complessiva.`
        : `Margine entro il limite ${art23View.formattedMargin}.`,
      riferimentoNormativo: String(riferimenti_normativi.art23_dlgs75_2017),
      gravita: art23View.isOverLimit ? 'error' : art23View.ready ? 'info' : 'warning',
      relatedPage: 'fondoDipendenti',
    });
  } else if (!art23View.ready) {
    checks.push({ id: 'limite_art23_c2', descrizione: art23View.status === 'STALE' ? 'Verifica Art. 23 da ricalcolare' : 'Verifica limite Art. 23 non determinabile',
      isCompliant: false, valoreAttuale: art23View.label, limite: 'Non determinabile',
      messaggio: art23View.guidance,
      riferimentoNormativo: String(riferimenti_normativi.art23_dlgs75_2017),
      gravita: art23View.status === 'INVALID' ? 'error' : 'warning', relatedPage: 'fondoDipendenti' });
  } else if (dirigenzaArt23 && dirigenzaArt23.status !== 'VALID') {
    checks.push({
      id: 'limite_art23_c2', descrizione: 'Consumo Art. 23 della Dirigenza non verificato',
      isCompliant: false, valoreAttuale: dirigenzaArt23.status === 'INVALID' ? 'Non valido' : 'Da completare',
      limite: formatCurrency(limite), messaggio: `Verificare i dati atomici della Dirigenza: ${dirigenzaArt23.issues.join(', ')}`,
      riferimentoNormativo: String(riferimenti_normativi.art23_dlgs75_2017),
      gravita: dirigenzaArt23.status === 'INVALID' ? 'error' : 'warning', relatedPage: 'fondoDirigenza',
    });
  } else if (art23View.isOverLimit) {
    checks.push({
      id: 'limite_art23_c2',
      descrizione: "Superamento limite Art. 23 c.2 D.Lgs. 75/2017 (Fondo 2016)",
      isCompliant: false,
      valoreAttuale: formatCurrency(valoreSoggetto),
      limite: formatCurrency(limite),
      messaggio: `Rilevato superamento del limite di ${formatCurrency(superamento)}. È necessario applicare una riduzione di pari importo su uno o più fondi per rispettare il vincolo.`,
      riferimentoNormativo: riferimenti_normativi.art23_dlgs75_2017,
      gravita: 'error',
      relatedPage: 'fundDetails',
    });
  } else {
    checks.push({
      id: 'limite_art23_c2',
      descrizione: "Rispetto limite Art. 23 c.2 D.Lgs. 75/2017 (Fondo 2016)",
      isCompliant: true,
      valoreAttuale: formatCurrency(valoreSoggetto),
      limite: formatCurrency(limite),
      messaggio: "Il totale delle risorse soggette al limite dei fondi specifici rispetta il tetto storico del 2016 (come modificato).",
      riferimentoNormativo: String(riferimenti_normativi.art23_dlgs75_2017),
      gravita: 'info',
    });
  }

  // 2. Informativa sull'incremento per consistenza di personale (Art. 79 c. 1 lett. c)
  const valoreInseritoArt79c1c = fondi.dipendente?.st_art79c1c_incrementoStabileConsistenzaPers;
  if (valoreInseritoArt79c1c !== undefined && valoreInseritoArt79c1c > 0) {
    checks.push({
      id: 'verifica_incremento_consistenza',
      descrizione: "Incremento stabile della consistenza di personale",
      isCompliant: true,
      valoreAttuale: formatCurrency(valoreInseritoArt79c1c),
      limite: "—",
      messaggio: "La voce è stata valorizzata dall'ente. L'app non applica una formula automatica di congruità per l'art.79 c.1 lett.c. Verificare i presupposti istruttori e la metodologia adottata dall'ente. Il rispetto del limite complessivo del trattamento accessorio è verificato separatamente.",
      riferimentoNormativo: "Art. 79 c.1 lett. c CCNL 16.11.2022",
      gravita: 'info',
      relatedPage: 'fondoDipendenti',
    });
  }

  const guidedAllocation = annualData.annoRiferimento === 2027 && !!annualData.costituzione2027;
  if (guidedAllocation) checks.push(...guidedAllocationChecks2027({
    annualData,
    distribuzioneRisorseData: distribuzione,
    personaleServizio: { dettagli: input.personaleDettaglio },
  }, calculationResult));

  if (annualData.isDistributionMode || guidedAllocation) {
    const risorseDaDistribuire = calculationResult.fondi.dipendente.summary.totaleFondo;
    if (!guidedAllocation && risorseDaDistribuire > 0) {
      const data = distribuzione;
      const utilizziParteStabile = (
        (data.u_diffProgressioniStoriche || 0) +
        (data.u_indennitaComparto || 0) +
        (data.u_incrIndennitaEducatori?.stanziate || 0) +
        (data.u_incrIndennitaScolastico?.stanziate || 0) +
        (data.u_indennitaEx8QF?.stanziate || 0));

      const utilizziParteVariabile = Object.keys(data)
        .filter(key => key.startsWith('p_'))
        .reduce((sum, key) => {
          const value = data[key as keyof DistribuzioneRisorseData];
          const val = (value && typeof value === 'object') ? (value as RisorsaVariabileDetail).stanziate || 0 : 0;
          return sum + val;
        }, 0);

      const totaleAllocato = utilizziParteStabile + utilizziParteVariabile;
      const importoRimanente = risorseDaDistribuire - totaleAllocato;
      const importoDisponibileContrattazione = risorseDaDistribuire - utilizziParteStabile;

      if (utilizziParteStabile > risorseDaDistribuire) {
        checks.push({
          id: 'distribuzione_stabile_supera_totale',
          descrizione: "Costi Parte Stabile superano le Risorse Disponibili",
          isCompliant: false,
          valoreAttuale: formatCurrency(utilizziParteStabile),
          limite: formatCurrency(risorseDaDistribuire),
          messaggio: `I costi fissi della Parte Stabile superano il totale da distribuire. Impossibile procedere con l'allocazione della parte variabile.`,
          riferimentoNormativo: "Principi di corretta gestione finanziaria",
          gravita: 'error',
          relatedPage: 'distribuzioneRisorse',
        });
      }

      if (importoRimanente < -0.005) { // Tolleranza per errori di arrotondamento
        checks.push({
          id: 'distribuzione_superamento_budget',
          descrizione: "Superamento del budget nella Distribuzione Risorse Dipendenti",
          isCompliant: false,
          valoreAttuale: formatCurrency(totaleAllocato),
          limite: formatCurrency(risorseDaDistribuire),
          messaggio: `L'importo totale allocato per il personale dipendente supera le risorse disponibili di ${formatCurrency(Math.abs(importoRimanente))}.`,
          riferimentoNormativo: "Art. 80 CCNL 16.11.2022",
          gravita: 'error',
          relatedPage: 'distribuzioneRisorse',
        });
      } else {
        checks.push({
          id: 'distribuzione_rispetto_budget',
          descrizione: "Rispetto del budget nella Distribuzione Risorse Dipendenti",
          isCompliant: true,
          valoreAttuale: formatCurrency(totaleAllocato),
          limite: formatCurrency(risorseDaDistribuire),
          messaggio: `L'allocazione delle risorse per il personale dipendente rispetta il budget. Rimanenza: ${formatCurrency(importoRimanente)}.`,
          riferimentoNormativo: "Art. 80 CCNL 16.11.2022",
          gravita: 'info',
        });
      }

      if (importoDisponibileContrattazione > 0) {
        const pIndividuale = data.p_performanceIndividuale?.stanziate || 0;
        const pMaggiorazione = data.p_maggiorazionePerformanceIndividuale?.stanziate || 0;

        // Determiniamo il totale dei dipendenti dell'ente (GIÀ CALCOLATO IN NORMALIZED INPUT)
        const numDipendenti = calculatedInputs.numDipendentiContrattazione;
        const isArt48Applicable = calculatedInputs.isArt48Applicabile;

        if (!isArt48Applicable) {
          checks.push({
            id: 'art48_applicabilita',
            descrizione: "Applicabilità Art. 48 (Differenziazione del premio)",
            isCompliant: true,
            valoreAttuale: `${numDipendenti} dipendenti`,
            limite: "> 5 dipendenti",
            messaggio: "L'ente ha un organico pari o inferiore a 5 dipendenti: l'istituto della differenziazione del premio (Art. 48) non trova applicazione (Errata Corrige ARAN).",
            riferimentoNormativo: "Art. 48 CCNL Funzioni Locali 23.02.2026",
            gravita: 'info',
            relatedPage: 'distribuzioneRisorse',
          });
        } else {
          // Indicatore 2: Soglia minima maggiorazione
          let minPercent = 30;
          if (numDipendenti <= 10) {
            minPercent = 25;
          }
          if (data.art48_applicaObiettiviEnte) {
            minPercent = 20;
          }

          const percImpostata = data.criteri_percMaggiorazionePremio || 0;
          const isSogliaCompliant = percImpostata >= minPercent;

          checks.push({
            id: 'art48_soglia_maggiorazione',
            descrizione: "Soglia minima maggiorazione premio individuale",
            isCompliant: isSogliaCompliant,
            valoreAttuale: `${percImpostata}%`,
            limite: `≥ ${minPercent}%`,
            messaggio: isSogliaCompliant
              ? `La maggiorazione impostata per l'incentivo rispetta il vincolo contrattuale minimo (${minPercent}%).`
              : `La maggiorazione impostata (${percImpostata}%) è inferiore alla soglia contrattuale minima applicabile del ${minPercent}% in base all'organico e/o obiettivi integrati.`,
            riferimentoNormativo: "Art. 48 CCNL Funzioni Locali 23.02.2026",
            gravita: isSogliaCompliant ? 'info' : 'error',
            relatedPage: 'distribuzioneRisorse',
          });

        }

        // Indicatore 4: Coerenza premio vs maggiorazione
        if (pMaggiorazione > 0 && pIndividuale === 0) {
          checks.push({
            id: 'art48_coerenza_premio',
            descrizione: "Coerenza maggiorazione performance individuale",
            isCompliant: false,
            valoreAttuale: `Premio Base: ${formatCurrency(pIndividuale)}, Maggiorazione: ${formatCurrency(pMaggiorazione)}`,
            limite: "Stanziato Base > 0",
            messaggio: "Attenzione: è stata allocata in bilancio una sommatoria per la maggiorazione del premio individuale, ma lo stanziamento del premio base risulta a zero. Verifica l'input della tabella di distribuzione.",
            riferimentoNormativo: "Coerenza di bilancio / Art. 48 CCNL Funzioni Locali 23.02.2026",
            gravita: 'warning',
            relatedPage: 'distribuzioneRisorse',
          });
        }
      }
    }

    const totaleFondoEQ = calculationResult.fondi.eq.summary.totaleFondo;
    if (totaleFondoEQ > 0) {
      const posizioneOrdinaria = fondi.eq.st_art16c2_retribuzionePosizione || 0;
      const risultatoStanziatoEQ = fondi.eq.va_art16c3_retribuzioneRisultato || 0;

      const sommaDistribuzioneFondoEQ = posizioneOrdinaria + risultatoStanziatoEQ;

      if (sommaDistribuzioneFondoEQ > totaleFondoEQ) {
        checks.push({
          id: 'distribuzione_eq_superamento_budget',
          descrizione: "Superamento budget nella Distribuzione Risorse EQ",
          isCompliant: false,
          valoreAttuale: formatCurrency(sommaDistribuzioneFondoEQ),
          limite: formatCurrency(totaleFondoEQ),
          messaggio: `La somma delle retribuzioni di posizione e risultato per le EQ supera il fondo disponibile di ${formatCurrency(sommaDistribuzioneFondoEQ - totaleFondoEQ)}.`,
          riferimentoNormativo: "Principi di corretta gestione finanziaria",
          gravita: 'error',
          relatedPage: 'distribuzioneRisorse',
        });
      }

      const budgetDisponibilePosRes = totaleFondoEQ;
      const minimoRisultatoEQ = Number(new Big(budgetDisponibilePosRes).times(0.15).round(2, Big.roundUp).toString());

      if (risultatoStanziatoEQ < minimoRisultatoEQ && budgetDisponibilePosRes > 0) {
        checks.push({
          id: 'verifica_quota_minima_risultato_eq',
          descrizione: "Verifica quota minima Retribuzione di Risultato EQ",
          isCompliant: false,
          valoreAttuale: formatCurrency(risultatoStanziatoEQ),
          limite: `≥ ${formatCurrency(minimoRisultatoEQ)}`,
          messaggio: "La quota destinata alla retribuzione di risultato è inferiore al 15% delle risorse destinate complessivamente a posizione e risultato.",
          riferimentoNormativo: "Art. 20, comma 4, CCNL Funzioni Locali 28.10.2026",
          gravita: 'warning',
          relatedPage: 'fondoEQ',
        });
      }
    }

    if (!guidedAllocation) checks = [...checks, ...verificaCorrispondenzaRisorseVincolate(input)];
  }

  // 3. Verifica Limite 48% (D.L. 25/2025) - Risorse Stabili / Tabellari 2023
  const tabellari2023 = historicalData.spesaStipendiTabellari2023 || 0;
  if (tabellari2023 > 0) {
    const computoArt60 = annualData.annoRiferimento === 2027 && annualData.risorseStabili2027
      ? calculationResult.canonicalFund?.entries.find(row => row.id === 'ART60_ART23_FIGURATIVE' && row.status === 'VALID')?.amount : 0;
    const risorseStabiliGlobali = FinancialMath.sumAll(calculationResult.fondi.dipendente.summary.totaleStabile,
      calculationResult.fondi.eq.summary.totaleStabile, computoArt60);
    const rapporto = (risorseStabiliGlobali / tabellari2023) * 100;
    
    const isCompliant48 = rapporto <= 48.005; // Tolleranza arrotondamento
    checks.push({
      id: 'limite_48_percento',
      descrizione: "Verifica limite 48% (D.L. 25/2025)",
      isCompliant: isCompliant48,
      valoreAttuale: `${rapporto.toFixed(2)}%`,
      limite: "48.00%",
      messaggio: isCompliant48 
        ? "Il rapporto tra risorse stabili e stipendi tabellari 2023 rispetta il limite del 48%."
        : `Il totale delle risorse stabili (Dipendenti + EQ) supera il 48% degli stipendi tabellari 2023. Ai sensi dell'Art. 14 c. 1-bis D.L. 25/2025, l'incremento non può eccedere tale soglia.`,
      riferimentoNormativo: "Art. 14 c. 1-bis D.L. 25/2025",
      gravita: isCompliant48 ? 'info' : 'error',
      relatedPage: 'fundDetails'
    });
  }

  // 4. Verifica Incremento Art. 58 c. 2 CCNL 23.02.2026 (0,22% MS 2021)
  const quotaFondo022 = resolve022LegacyValue(fondi.dipendente ?? {}).amount;
  const quotaEQ022 = fondi.eq?.va_incremento022_ms2021_eq ?? 0;
  const split022 = annualData.annoRiferimento === 2027 && annualData.costituzione2027 ? resolveSplit2027(annualData, 2021) : undefined;
  const totaleStanziato022 = split022 ? split022.amount : FinancialMath.addExact(quotaFondo022, quotaEQ022);
  const cosfelPending2027 = split022 && (split022.amount ?? 0) > 0 && annualData.isEnteStrutturalmenteDeficitario !== false;
  const annual022 = split022
    ? { status: split022.amount != null && split022.maximum != null && split022.amount > split022.maximum ? 'INVALID' : split022.qualified && !cosfelPending2027 ? 'VALID' : 'UNDETERMINED', maximum: split022.maximum, reason: undefined }
    : qualifyCcnl022AnnualAllocation({ annoRiferimento: annualData.annoRiferimento,
      monteSalari2021: annualData.ccnl2024?.monteSalari2021, amount: totaleStanziato022, isStrutturalmenteDeficitario: annualData.isEnteStrutturalmenteDeficitario });
  const zero022 = split022?.qualified && split022.amount === 0;
  checks.push({ id: 'limite_022_ms2021_complessivo',
    descrizione: split022 ? 'Verifica incremento art. 37, comma 4, lett. c), CCNL 28.10.2026 — Fondo ed EQ' : 'Verifica incremento art. 58, comma 2, CCNL 23.02.2026 — massimo annuale Fondo + EQ',
    isCompliant: annual022.status === 'VALID',
    valoreAttuale: !split022 && annual022.status === 'UNDETERMINED' ? 'NON DETERMINABILE' : totaleStanziato022 == null ? 'Da acquisire' : formatCurrency(totaleStanziato022),
    limite: annual022.maximum === undefined ? (zero022 ? 'Non applicabile' : 'Non determinabile') : formatCurrency(annual022.maximum),
    messaggio: split022
      ? zero022 ? 'Nessun incremento stanziato per il 2027 (importo zero confermato).'
        : cosfelPending2027 ? (annualData.isEnteStrutturalmenteDeficitario == null ? 'Indica la condizione strutturalmente deficitaria dell’ente e verifica l’eventuale regime COSFEL.' : 'Acquisisci gli atti relativi al regime COSFEL prima di qualificare lo stanziamento.')
        : split022.qualified ? 'Stanziamento complessivo qualificato e ripartito tra Fondo ed EQ.'
        : split022.issue || 'Conferma lo stanziamento e il riparto tra Fondo ed EQ.'
      : annual022.status === 'UNDETERMINED'
        ? annual022.reason === 'CCNL2026-022-COSFEL-UNDETERMINED'
          ? 'NON DETERMINABILE: regime e atti COSFEL da qualificare. Dato non rappresentato nel modello canonico; LEGAL_REVIEW_REQUIRED. Nessuna attestazione complessiva.'
          : 'NON DETERMINABILE: completare il Monte Salari 2021. Nessun esito conforme attribuito.'
        : 'Incremento corrente Fondo + EQ: ' + formatCurrency(totaleStanziato022)
          + '; massimo annuale 0,22%: ' + formatCurrency(annual022.maximum)
          + '. Recuperi delle annualità precedenti verificati separatamente. Esito: '
          + (annual022.status === 'VALID' ? 'conforme.' : 'non valido o superato.'),
    riferimentoNormativo: split022 ? 'Art. 37 c. 4 lett. c) CCNL 28.10.2026' : 'Art. 58 c. 2 CCNL 23.02.2026',
    gravita: annual022.status === 'VALID' ? 'info' : annual022.status === 'UNDETERMINED' ? 'warning' : 'error',
    relatedPage: split022 ? 'fondoDipendenti' : 'wizard2026Preview' });
  const maxIncrementoSimulatore = annualData.simulatoreRisultati?.fase5_incrementoNettoEffettivoFondo;
  if (maxIncrementoSimulatore !== undefined && maxIncrementoSimulatore > 0) {
    const incrementoInserito = resolveDL25IncrementValue(fondi.dipendente || {});
    if (incrementoInserito > maxIncrementoSimulatore) {
      checks.push({
        id: 'coerenza_simulatore_decreto_pa',
        descrizione: "Incoerenza tra Simulatore e Incremento D.L. 25/2025",
        isCompliant: false,
        valoreAttuale: formatCurrency(incrementoInserito),
        limite: formatCurrency(maxIncrementoSimulatore),
        messaggio: "L'incremento D.L. 25/2025 inserito nel fondo dipendenti supera il valore massimo calcolato dal simulatore.",
        riferimentoNormativo: riferimenti_normativi.art14_dl25_2025,
        gravita: 'warning',
        relatedPage: 'fondoDipendenti',
      });
    }
  }

  return checks;
};
