import { calculateArt23Limit } from '../../../../logic/wizard2026/art23Limit';
import { describe, it, expect } from 'vitest';
import { initialWizard2026DraftState } from '../../initialState';
import { Wizard2026DraftState } from '../../types';
import { FundData } from '../../../../domain/types';
import { TipologiaEnte } from '../../../../domain/enums';
import {
  simulateWizard2026Transfer,
  buildWizard2026TransferPreview,
} from '../transferPreviewEngine';
import { applyWizard2026Transfer, restoreWizard2026TransferSnapshot, createWizard2026TransferSnapshot } from '../applyWizard2026Transfer';

describe('Wizard 2026 Transfer Preview Engine', () => {
  const setDl25Decision = (draft: Wizard2026DraftState, delta: number) => {
    Object.assign(draft.dl25, { currentYearDelta: delta, priorCumulativeApplied: 0,
      priorStockProvenance: 'Costituzione 2025: nessun incremento applicato',
      legacyQualification: 'CUMULATIVE_STOCK', popolazioneEnte: 5000, regimeDate: '2026-08-08',
      simulationInput: { simSpesaPersonaleConsuntivo2023: 0, simMediaEntrateCorrenti2021_2023: 1000000, simPercentualeOneriIncremento: 27.4 } });
  };
  const getMockFundData = (): FundData => ({
    historicalData: {
      fondoStraordinario2016: 5000,
    },
    annualData: {
      annoRiferimento: 2026,
      denominazioneEnte: 'Ente di Prova',
      ccnl2024: {},
      fondoLavoroStraordinario: 0,
    } as any,
    fondoAccessorioDipendenteData: {
      st_art58c1_CCNL2026_incremento014_MS2021: 0,
      vn_art58_CCNL2026_arretrati2024_2025: 0,
      vn_art58c2_incremento_max022_ms2021: 0,
      st_art60c2_CCNL2026_decurtazioneIndennitaComparto: 0,
      st_art79c1_art14c3_art67c2g_riduzioneStraordinario: 0,
      vn_art15c1m_art67c3e_risparmiStraordinario: 0,
      st_incrementoDL25_2025: 0,
      vn_dl13_art8c3_incrementoPNRR_max5stabile2016: 0,
    },
    fondoElevateQualificazioniData: {
      va_incremento022_ms2021_eq: 0,
    },
    fondoDirigenzaData: {
      va_dl13_2023_art8c3_incrementoPNRR: 0,
    },
    fondoSegretarioComunaleData: {},
    distribuzioneRisorseData: {},
    personaleServizio: {
      dettagli: [],
      isManualMode: false,
      manualProgressioni: 0,
      manualIndennita: 0,
      manualDipendentiEquivalenti: 0,
    },
  });

  const getPopulatedDraftState = (): Wizard2026DraftState => {
    return {
      ...initialWizard2026DraftState,
      ente: {
        ...initialWizard2026DraftState.ente,
        entityType: 'COMUNE',
        hasDirigenza: true,
        annoRiferimento: 2026,
        isPrimaFasciaDl34: true,
        isEquilibrioPluriennaleAsseverato: true,
      },
      ccnl2026: {
        monteSalari2021: 1000000,
        monteSalari2021Consolidato2026: 1000000,
        fondoRisorseDecentrate2024: 80000,
        risorseEQ2024: 20000,
        incremento022Anno: 2200,
        applicaIncremento022: true,
        percentualeApplicata022: 0.22,
        result: {
          isCalcolabile: true,
          isMs2021Consolidato: false,
          isSuperamentoLimite022: false,
          incrementoStabile014: 1400,
          arretrati014: undefined,
          incremento014Fondo: 1400,
          incremento014EQ: 0,
          arretrati014Fondo: undefined,
          arretrati014EQ: undefined,
          limiteMassimo022: 2200,
          incremento022Anno: 2200,
          incremento022Fondo: 1760,
          incremento022EQ: 440,
          incremento014: 1400,
          incremento022Massimo: 2200,
          incremento022Applicato: 2200,
        },
        checks: [],
      },
      conglobamentoArt60: {
        mode: 'guided',
        personaleInteroArea: {},
        partTimeNativi: [],
        result: {
          riduzioneTotale: 1200,
        } as any,
        checks: [],
      } as any,
      straordinario: {
        result: {
          fondoStraordinarioOrdinarioResiduo: 18000,
          totaleStraordinarioEsclusoArt23: 0,
          straordinarioOrdinarioFinaleSoggettoArt23: 18000,
          incrementoParteStabileDaRiduzioneStraordinario: 2000,
          economieDaTrasferireVariabileUnaTantum: 500,
          straordinarioOrdinarioSoggettoArt23: 50000, // Lo straordinario corrente è 50.000 €
        } as any,
        checks: [],
      },
      dl25: {
        stipendiTabellari2023NonDirigenti: 500000,
        fondoStabile2025Certificato: 100000,
        budgetEq2025: 20000,
        incrementoApplicato: 0,
        result: {
          soglia48: 240000,
          risorse2025DaSottrarre: 120000,
          quotaTrasferitaAderentiDL25_2025: 0,
          limiteMassimoDL25: 120000,
          isApplicabileDirettamente: true,
          applicabilityStatus: 'DIRECTLY_APPLICABLE',
        } as any,
        checks: [],
      } as any,
      pnrr: {
        result: {
          isApplicabile: true,
          isValidable: true,
          limiteMassimoPnrrFondoDipendenti: 4000,
          limiteMassimoPnrrFondoDirigenza: 1000,
          totaleLimiteMassimoPnrr: 5000,
          incrementoMassimoPnrr: 5000,
          incrementoApplicato: 0,
          incrementoNonAmmesso: 0,
        },
        checks: [],
      },
      art23: {
        fondoStraordinario2016: 5000, // Straordinario storico 2016
        limite2016CertificatoEnte: 120000,
        fondoPersonaleDipendente2016: 100000,
        fondoEqPo2016: 20000,
        result: {
          limiteArt23Attualizzato: 120000,
          incrementoProCapiteLimite: 0,
          dipendentiEquivalenti2018: 20,
          dipendentiEquivalenti2026: 20,
          valoreMedioProCapite2018: 6000,
        } as any,
        checks: [],
      },
    };
  };

  it('1. Genera la transfer preview senza mutare FundData', () => {
    const draft = getPopulatedDraftState();
    const originalFundData = getMockFundData();
    const originalJson = JSON.stringify(originalFundData);

    const simulated = simulateWizard2026Transfer(draft, originalFundData);

    // Verifica che l'originale non sia mutato
    expect(JSON.stringify(originalFundData)).toBe(originalJson);
    expect(simulated).not.toBe(originalFundData);
  });

  it('2. Corretta classificazione e valore dei campi trasferibili direttamente', () => {
    const draft = getPopulatedDraftState();
    const originalFundData = getMockFundData();

    // These are live automatic placeholders, not adopted zero values from hydration.
    const sources = Object.fromEntries(Object.keys(originalFundData.fondoAccessorioDipendenteData)
      .map(key => ['fondoAccessorioDipendenteData.' + key, 'system']));
    sources['fondoElevateQualificazioniData.va_incremento022_ms2021_eq'] = 'system';
    sources['annualData.fondoLavoroStraordinario'] = 'system';
    const simulated = simulateWizard2026Transfer(draft, originalFundData, sources);

    // 0.14% stabile Fondo (100% al Fondo Dipendenti)
    expect(simulated.fondoAccessorioDipendenteData?.st_art58c1_CCNL2026_incremento014_MS2021).toBe(1400);
    // 0.14% stabile EQ (nessuna quota automatica)
    expect(simulated.fondoElevateQualificazioniData?.st_incremento014_ms2021_eq).toBe(0);
    // Recuperi 0,14% assenti: nessun trasferimento automatico.
    expect(simulated.fondoAccessorioDipendenteData?.vn_art58_CCNL2026_arretrati2024_2025).toBe(0);
    expect(simulated.fondoElevateQualificazioniData?.va_arretrati014_eq).toBeUndefined();
    // 0.22% Fondo
    expect(simulated.fondoAccessorioDipendenteData?.vn_art58c2_CCNL2026_incremento022_MS2021).toBe(1760);
    // 0.22% EQ
    expect(simulated.fondoElevateQualificazioniData?.va_incremento022_ms2021_eq).toBe(440);
    // Riduzione stabile straordinario
    expect(simulated.fondoAccessorioDipendenteData?.st_art79c1_art14c3_art67c2g_riduzioneStraordinario).toBe(2000);
    // Risparmi straordinario (variabile una tantum)
    expect(simulated.fondoAccessorioDipendenteData?.vn_art15c1m_art67c3e_risparmiStraordinario).toBe(500);
    // Straordinario ordinario soggetto Art. 23 (va in annualData)
    expect(simulated.annualData?.fondoLavoroStraordinario).toBe(50000);
    
    // Allineamento parametri per evitare ricalcoli legacy
    expect(simulated.annualData?.ccnl2024?.monteSalari2021).toBe(1000000);
    expect(simulated.annualData?.ccnl2024?.fondoPersonale2025).toBe(80000);
    expect(simulated.annualData?.ccnl2024?.fondoEQ2025).toBe(20000);
    expect(simulated.annualData?.ccnl2024?.optionalIncreaseVariableFrom2026Percentage).toBeUndefined();
    expect(simulated.annualData?.ccnl2024?.ivcConglobation?.totalReduction).toBe(1200);
    expect(simulated.historicalData?.fondoStraordinario2016).toBe(5000);
  });

  it('3. D.L. 25/2025 con importo applicato vuoto resta solo limite massimo di controllo', () => {
    const draft = getPopulatedDraftState();
    const originalFundData = getMockFundData();

    const simulated = simulateWizard2026Transfer(draft, originalFundData);
    expect(simulated.fondoAccessorioDipendenteData?.st_incrementoDL25_2025).toBe(0); // Resta invariato a 0 nel clone

    const preview = buildWizard2026TransferPreview(draft, originalFundData);
    const dl25Item = preview.items.find(i => i.id === 'st_incrementoDL25_2025');

    expect(dl25Item).toBeDefined();
    expect(dl25Item?.status).toBe('REQUIRES_CONFIRMATION');
    expect(dl25Item?.valoreProposto).toBeUndefined();
    expect(dl25Item?.rilevanzaArt23).toBe('FUORI_LIMITE');
  });

  it('3-bis. D.L. 25/2025 trasferisce l importo applicato esplicito entro il massimo teorico', () => {
    const draft = getPopulatedDraftState();
    setDl25Decision(draft, 10000);
    draft.dl25.stipendiTabellari2023NonDirigenti = 300000;
    draft.dl25.result = {
      ...draft.dl25.result,
      soglia48: 144000,
      risorse2025DaSottrarre: 120000,
      limiteMassimoDL25: 24000,
      incrementoApplicato: 10000,
    } as any;
    const originalFundData = getMockFundData();
    // Impostiamo un valore EQ preesistente per testarne la conservazione
    if (!originalFundData.fondoElevateQualificazioniData) {
      originalFundData.fondoElevateQualificazioniData = {};
    }
    originalFundData.fondoElevateQualificazioniData.va_dl25_2025_armonizzazione = 5000;

    // Known live placeholder; persisted or unknown zero is covered by COR-01 tests.
    const sources = { 'fondoAccessorioDipendenteData.st_incrementoDL25_2025': 'system' };
    const simulated = simulateWizard2026Transfer(draft, originalFundData, sources);
    expect(simulated.fondoAccessorioDipendenteData?.st_incrementoDL25_2025).toBe(10000);
    // Verifica che il valore EQ preesistente non sia stato rimosso o modificato
    expect(simulated.fondoElevateQualificazioniData?.va_dl25_2025_armonizzazione).toBe(5000);

    const result = applyWizard2026Transfer(draft, originalFundData, sources);
    expect(result.fondoAccessorioDipendenteData?.st_incrementoDL25_2025).toBe(10000);
    expect(result.fondoElevateQualificazioniData?.va_dl25_2025_armonizzazione).toBe(5000);
    expect(result.wizard2026TransferSnapshot.computed.dl25MassimoTeorico).toBe(24000);
    expect(result.wizard2026TransferSnapshot.computed.dl25ImportoApplicato).toBe(10000);

    // Coerenza: verifichiamo che la preview riporti lo stesso valore proposto per il trasferimento
    const preview = buildWizard2026TransferPreview(draft, originalFundData, sources);
    const dl25Item = preview.items.find(i => i.id === 'st_incrementoDL25_2025');
    expect(dl25Item?.valoreProposto).toBe(10000);
  });

  it('3-ter. D.L. 25/2025 con incrementoApplicato undefined non genera voci di trasferimento', () => {
    const draft = getPopulatedDraftState();
    draft.dl25.incrementoApplicato = undefined;
    const originalFundData = getMockFundData();
    originalFundData.fondoAccessorioDipendenteData = { st_incrementoDL25_2025: 7500 } as any;

    const simulated = simulateWizard2026Transfer(draft, originalFundData);
    // Poiché incrementoApplicato è undefined, simulateWizard2026Transfer non sovrascrive st_incrementoDL25_2025
    expect(simulated.fondoAccessorioDipendenteData?.st_incrementoDL25_2025).toBe(7500);

    const preview = buildWizard2026TransferPreview(draft, originalFundData);
    const dl25Item = preview.items.find(i => i.id === 'st_incrementoDL25_2025');
    expect(dl25Item?.valoreProposto).toBeUndefined();
  });

  it('3-quater. D.L. 25/2025 trasferimento ripetuto (idempotenza)', () => {
    const draft = getPopulatedDraftState();
    setDl25Decision(draft, 12000);
    draft.dl25.result = {
      ...draft.dl25.result,
      limiteMassimoDL25: 20000,
      incrementoApplicato: 12000,
    } as any;
    const originalFundData = getMockFundData();

    // Primo trasferimento
    const fundAfterFirst = applyWizard2026Transfer(draft, originalFundData,
      { 'fondoAccessorioDipendenteData.st_incrementoDL25_2025': 'system' });
    expect(fundAfterFirst.fondoAccessorioDipendenteData?.st_incrementoDL25_2025).toBe(12000);

    // Secondo trasferimento sullo stesso oggetto
    const fundAfterSecond = applyWizard2026Transfer(draft, fundAfterFirst);
    expect(fundAfterSecond.fondoAccessorioDipendenteData?.st_incrementoDL25_2025).toBe(12000); // Idempotente, non si somma
    expect(fundAfterSecond.fondoElevateQualificazioniData?.va_dl25_2025_armonizzazione).toBeUndefined(); // Nessuno split EQ
  });

  it('3-quinquies. D.L. 25/2025 snapshot e rollback', () => {
    const draft = getPopulatedDraftState();
    setDl25Decision(draft, 15000);
    draft.dl25.result = {
      ...draft.dl25.result,
      limiteMassimoDL25: 25000,
      incrementoApplicato: 15000,
    } as any;
    const originalFundData = getMockFundData();
    originalFundData.fondoAccessorioDipendenteData = { st_incrementoDL25_2025: 4000 } as any;
    if (!originalFundData.fondoElevateQualificazioniData) {
      originalFundData.fondoElevateQualificazioniData = {};
    }
    originalFundData.fondoElevateQualificazioniData.va_dl25_2025_armonizzazione = 6000;

    // Creiamo lo snapshot di backup del Fondo prima del trasferimento
    const backupSnapshot = createWizard2026TransferSnapshot(originalFundData);

    // Applichiamo il trasferimento
    const result = applyWizard2026Transfer(draft, originalFundData,
      { 'fondoAccessorioDipendenteData.st_incrementoDL25_2025': 'wizard2026' });
    expect(result.fondoAccessorioDipendenteData?.st_incrementoDL25_2025).toBe(15000);

    // Eseguiamo il rollback passando il backupSnapshot
    const rolledBack = restoreWizard2026TransferSnapshot(backupSnapshot);

    // Il valore originario del Fondo dipendenti deve essere ripristinato
    expect(rolledBack.fondoAccessorioDipendenteData?.st_incrementoDL25_2025).toBe(4000);
    // Il valore EQ preesistente deve essere conservato/ripristinato correttamente
    expect(rolledBack.fondoElevateQualificazioniData?.va_dl25_2025_armonizzazione).toBe(6000);
  });

  it('4. PNRR come solo limite massimo, non trasferito automaticamente', () => {
    const draft = getPopulatedDraftState();
    const originalFundData = getMockFundData();

    const simulated = simulateWizard2026Transfer(draft, originalFundData);
    expect(simulated.fondoAccessorioDipendenteData?.vn_dl13_art8c3_incrementoPNRR_max5stabile2016).toBe(0);
    expect(simulated.fondoDirigenzaData?.va_dl13_2023_art8c3_incrementoPNRR).toBe(0);

    const preview = buildWizard2026TransferPreview(draft, originalFundData);
    const pnrrDipItem = preview.items.find(i => i.id === 'vn_dl13_art8c3_incrementoPNRR_max5stabile2016');
    const pnrrDirItem = preview.items.find(i => i.id === 'va_dl13_2023_art8c3_incrementoPNRR');

    expect(pnrrDipItem).toBeDefined();
    expect(pnrrDipItem?.status).toBe('CONTROL_ONLY');
    expect(pnrrDipItem?.valoreProposto).toBe(4000);
    expect(pnrrDipItem?.rilevanzaArt23).toBe('NON_RILEVANTE');

    expect(pnrrDirItem).toBeDefined();
    expect(pnrrDirItem?.status).toBe('CONTROL_ONLY');
    expect(pnrrDirItem?.valoreProposto).toBe(1000);
    expect(pnrrDirItem?.rilevanzaArt23).toBe('NON_RILEVANTE');
  });

  it('5. Limite Art. 23 come solo controllo', () => {
    const draft = getPopulatedDraftState();
    const originalFundData = getMockFundData();

    const preview = buildWizard2026TransferPreview(draft, originalFundData);
    const art23Item = preview.items.find(i => i.id === 'limite_art23_attualizzato');

    expect(art23Item).toBeDefined();
    expect(art23Item?.status).toBe('CONTROL_ONLY');
    expect(art23Item?.valoreProposto).toBe(120000);
    expect(art23Item?.rilevanzaArt23).toBe('SOLO_CONTROLLO');
  });

  it('6. Art. 60 come computo figurativo', () => {
    const draft = getPopulatedDraftState();
    const originalFundData = getMockFundData();

    const preview = buildWizard2026TransferPreview(draft, originalFundData,
      { 'fondoAccessorioDipendenteData.st_art60c2_CCNL2026_decurtazioneIndennitaComparto': 'system' });
    const art60Item = preview.items.find(i => i.id === 'st_art60c2_CCNL2026_decurtazioneIndennitaComparto');

    expect(art60Item).toBeDefined();
    expect(art60Item?.status).toBe('READY');
    expect(art60Item?.valoreProposto).toBe(1200);
    expect(art60Item?.rilevanzaArt23).toBe('COMPUTO_FIGURATIVO');
  });

  it('7. Rileva CONFLICT se il valore nel fondo è già valorizzato e diverso, e localSources non è wizard2026', () => {
    const draft = getPopulatedDraftState();
    const originalFundData = getMockFundData();
    // Simula valore modificato manualmente (ad es. 1000 invece di 0)
    originalFundData.fondoAccessorioDipendenteData.st_art58c1_CCNL2026_incremento014_MS2021 = 1000;

    // Chiamata con localSources che indica modifica manuale
    const localSources = {
      'fondoAccessorioDipendenteData.st_art58c1_CCNL2026_incremento014_MS2021': 'manual' as const,
    };
    const preview = buildWizard2026TransferPreview(draft, originalFundData, localSources);
    const item = preview.items.find(i => i.id === 'st_art58c1_CCNL2026_incremento014_MS2021');

    expect(item).toBeDefined();
    expect(item?.status).toBe('CONFLICT');

    // Applica e verifica che il campo non sia stato sovrascritto
    const simulated = simulateWizard2026Transfer(draft, originalFundData, localSources);
    expect(simulated.fondoAccessorioDipendenteData?.st_art58c1_CCNL2026_incremento014_MS2021).toBe(1000); // Rimane a 1000!
  });

  it('8. Sovrascrive se localSources dichiara wizard2026', () => {
    const draft = getPopulatedDraftState();
    const originalFundData = getMockFundData();
    originalFundData.fondoAccessorioDipendenteData.st_art58c1_CCNL2026_incremento014_MS2021 = 1000;

    const localSources = {
      'fondoAccessorioDipendenteData.st_art58c1_CCNL2026_incremento014_MS2021': 'wizard2026',
    };

    const simulated = simulateWizard2026Transfer(draft, originalFundData, localSources);
    expect(simulated.fondoAccessorioDipendenteData?.st_art58c1_CCNL2026_incremento014_MS2021).toBe(1400); // Viene aggiornato al valore 100% del wizard!
  });

  it('9. MOD-032-FIX4 — Verifica atomicità, payload e coerenza dati', () => {
    const draft = getPopulatedDraftState();
    const originalFundData = getMockFundData();
    
    const result = applyWizard2026Transfer(draft, originalFundData);
    
    // Verifica presenza e struttura snapshot
    expect(result.wizard2026TransferSnapshot).toBeDefined();
    expect(result.wizard2026TransferSnapshot.year).toBe(2026);
    expect(result.wizard2026TransferSnapshot.input.monteSalari2021).toBe(1000000);
    expect(result.wizard2026TransferSnapshot.computed.quota022Fondo).toBe(1760);
    expect(result.wizard2026TransferSnapshot.computed.quota022EQ).toBe(440);
    expect(result.wizard2026TransferSnapshot.transferPlan.length).toBeGreaterThan(0);
  });

  it('10. Mantiene nel riepilogo importato il massimo teorico PNRR anche se non applicato al fondo', () => {
    const draft = getPopulatedDraftState();
    const originalFundData = getMockFundData();

    const result = applyWizard2026Transfer(draft, originalFundData);

    expect(result.fondoAccessorioDipendenteData?.vn_dl13_art8c3_incrementoPNRR_max5stabile2016).toBe(0);
    expect(result.wizard2026TransferSnapshot.computed.pnrrMassimoFondoDipendenti).toBe(4000);
    expect(result.wizard2026TransferSnapshot.computed.pnrrMassimoFondoDirigenza).toBe(1000);
    expect(result.wizard2026TransferSnapshot.computed.pnrrMassimoTeorico).toBe(5000);
    expect(result.wizard2026TransferSnapshot.computed.pnrrImportoApplicato).toBe(0);
  });

  it('11. Mantiene nel riepilogo importato il limite Art. 23 attualizzato e lo distingue dallo storico 2016', () => {
    const draft = getPopulatedDraftState();
    draft.art23.limite2016CertificatoEnte = 100000;
    draft.art23.result = {
      ...draft.art23.result,
      limiteArt23Attualizzato: 262000,
    } as any;
    const originalFundData = getMockFundData();

    const result = applyWizard2026Transfer(draft, originalFundData);

    expect(result.wizard2026TransferSnapshot.input.limiteArt23Storico2016).toBe(100000);
    expect(result.wizard2026TransferSnapshot.input.limiteArt23Comma2Attualizzato).toBe(262000);
    expect(result.wizard2026TransferSnapshot.computed.limiteArt23Attualizzato).toBe(262000);
  });

  it('12. Verifica che D.L. 25 non applicato e PNRR abbiano destinationPath simulati', () => {
    const draft = getPopulatedDraftState();
    draft.dl25.incrementoApplicato = undefined; // Non applicato
    const originalFundData = getMockFundData();

    const result = applyWizard2026Transfer(draft, originalFundData);
    const plan = result.wizard2026TransferSnapshot.transferPlan;

    const dl25PlanItem = plan.find((p: any) => p.source === 'dl25.result.limiteMassimoDL25');
    const pnrrPlanItem = plan.find((p: any) => p.source === 'pnrr.result.totaleLimiteMassimoPnrr');

    expect(dl25PlanItem).toBeDefined();
    expect(dl25PlanItem.destinationPath).toBe('simulato.dl25.limiteMassimoDL25');
    expect(dl25PlanItem.status).toBe('CONTROL_ONLY');

    expect(pnrrPlanItem).toBeDefined();
    expect(pnrrPlanItem.destinationPath).toBe('simulato.pnrr.totaleLimiteMassimoPnrr');
    expect(pnrrPlanItem.status).toBe('CONTROL_ONLY');
  });

  // ─────────────────────────────────────────────────────────────────────────
  // TEST PR #21 — BLOCCO TRASFERIMENTO E REQUISITI D.L. 25/2025
  // ─────────────────────────────────────────────────────────────────────────

  it('13. Blocco trasferimento: errore bloccante in un qualunque step lancia eccezione in applyWizard2026Transfer', () => {
    const draft = getPopulatedDraftState();
    // Inseriamo un errore bloccante in CCNL (es. monteSalari2021 < 0)
    draft.ccnl2026.monteSalari2021 = -100;
    const originalFundData = getMockFundData();

    expect(() => applyWizard2026Transfer(draft, originalFundData)).toThrowError(
      /ccnl2026.monteSalari2021/
    );
  });

  it('14. D.L. 25/2025: incrementoApplicato = 0 consente il trasferimento anche se i requisiti specifici non sono compilati', () => {
    const draft = getPopulatedDraftState();
    draft.dl25.incrementoApplicato = 0;
    draft.ente.isPrimaFasciaDl34 = undefined; // Non compilato
    draft.ente.isEquilibrioPluriennaleAsseverato = undefined; // Non compilato
    const originalFundData = getMockFundData();

    expect(() => applyWizard2026Transfer(draft, originalFundData)).not.toThrow();
    const result = applyWizard2026Transfer(draft, originalFundData);
    expect(result.fondoAccessorioDipendenteData?.st_incrementoDL25_2025).toBe(0);
  });

  it('15. D.L. 25/2025: incrementoApplicato > 0 con requisito prima fascia non true causa errore bloccante', () => {
    const draft = getPopulatedDraftState();
    draft.dl25.incrementoApplicato = 10000;
    draft.ente.isPrimaFasciaDl34 = false; // False è bloccante quando incrementoApplicato > 0
    const originalFundData = getMockFundData();

    expect(() => applyWizard2026Transfer(draft, originalFundData)).toThrowError(
      /DL25-VIRTUSTEP-BLOCKED|DL25-REQUIRES-PRIMA-FASCIA/
    );
  });

  it('16. D.L. 25/2025: incrementoApplicato > 0 con equilibrio pluriennale non asseverato (undefined) causa errore bloccante', () => {
    const draft = getPopulatedDraftState();
    draft.dl25.incrementoApplicato = 10000;
    draft.ente.isEquilibrioPluriennaleAsseverato = undefined; // Undefined è bloccante quando incrementoApplicato > 0
    const originalFundData = getMockFundData();

    expect(() => applyWizard2026Transfer(draft, originalFundData)).toThrowError(
      /DL25-VIRTUSTEP-BLOCKED|DL25-VIRTUSTEP-MISSING-EQUILIBRIO/
    );
  });

  it('17. D.L. 25/2025: incrementoApplicato > limiteMassimoDL25 causa errore bloccante', () => {
    const draft = getPopulatedDraftState();
    draft.dl25.incrementoApplicato = 200000; // > limiteMassimoDL25 (120000)
    const originalFundData = getMockFundData();

    expect(() => applyWizard2026Transfer(draft, originalFundData)).toThrowError(
      /DL25-VIRTUSTEP-BLOCKED|DL25-APPLICATO-OLTRE-MASSIMO/
    );
  });

  it('18. Neutralizzazione automatici legacy PR 19 per 0.14% EQ senza intaccare altre risorse EQ', () => {
    const draft = getPopulatedDraftState();
    const originalFundData = getMockFundData();
    // Simuliamo valori legacy inseriti dalla precedente PR 19
    originalFundData.fondoElevateQualificazioniData = {
      st_incremento014_ms2021_eq: 280,
      va_arretrati014_eq: 560,
      va_dl25_2025_armonizzazione: 5000, // risorsa manuale EQ da preservare!
      va_incremento022_ms2021_eq: 440,
    };

    const result = applyWizard2026Transfer(draft, originalFundData,
      { 'fondoElevateQualificazioniData.st_incremento014_ms2021_eq': 'system' });

    // I campi automatici 0.14% EQ vengono azzerati/neutralizzati
    expect(result.fondoElevateQualificazioniData?.st_incremento014_ms2021_eq).toBe(0);
    expect(result.fondoElevateQualificazioniData?.va_arretrati014_eq).toBe(560);

    // Le altre voci EQ (manuali o 0,22%) restano preservate
    expect(result.fondoElevateQualificazioniData?.va_dl25_2025_armonizzazione).toBe(5000);
    expect(result.fondoElevateQualificazioniData?.va_incremento022_ms2021_eq).toBe(440);
  });

  it('19. buildWizard2026TransferPreview: modalita analitica con override manuali nel fondo rende esplicita la loro rimozione', () => {
    const draft = getPopulatedDraftState();
    draft.art23.usaCalcoloManualePersonaleArt23 = false;
    draft.art23.personale2018Art23 = [{ id: '1', partTimePercentage: 100 }];
    draft.art23.personale2026Art23 = [{ id: '1', partTimePercentage: 100, cedoliniEmessi: 12 }];
    draft.art23.manualDipendentiEquivalenti2018 = undefined;
    draft.art23.manualDipendentiEquivalenti2026 = undefined;

    const originalFundData = getMockFundData();
    originalFundData.annualData.manualDipendentiEquivalenti2018 = 10;
    originalFundData.annualData.manualDipendentiEquivalentiAnnoRif = 12;
    originalFundData.personaleServizio.manualDipendentiEquivalenti = 12;
    originalFundData.personaleServizio.isManualMode = true;

    const preview = buildWizard2026TransferPreview(draft, originalFundData);
    const fteItem = preview.items.find(i => i.id === 'art23_fte_quantification_mode');

    expect(fteItem).toBeDefined();
    expect(fteItem?.status).toBe('READY');
    expect(fteItem?.valoreAttuale).toContain('Manuale');
    expect(fteItem?.valoreAttuale).toContain('10');
    expect(fteItem?.valoreAttuale).toContain('12');
    expect(fteItem?.valoreProposto).toBe('Analitico — override manuali rimossi');
    expect(fteItem?.spiegazioneUtente).toContain('vengono rimossi');
    expect(fteItem?.spiegazioneUtente).toContain('snapshot');
  });

  it('20. buildWizard2026TransferPreview: modalita analitica con manuali stale nel draft comunica metodo analitico e non trasferisce numeri manuali', () => {
    const draft = getPopulatedDraftState();
    draft.art23.usaCalcoloManualePersonaleArt23 = false;
    draft.art23.personale2018Art23 = [{ id: '1', partTimePercentage: 100 }];
    draft.art23.personale2026Art23 = [{ id: '1', partTimePercentage: 100, cedoliniEmessi: 12 }];
    draft.art23.manualDipendentiEquivalenti2018 = 10;
    draft.art23.manualDipendentiEquivalenti2026 = 12;

    const originalFundData = getMockFundData();

    const preview = buildWizard2026TransferPreview(draft, originalFundData);
    const fteItem = preview.items.find(i => i.id === 'art23_fte_quantification_mode');

    expect(fteItem).toBeDefined();
    expect(fteItem?.valoreProposto).toBe('Analitico — override manuali rimossi');
    expect(fteItem?.valoreProposto).not.toContain('FTE 2018: 10');
  });

  it('21. buildWizard2026TransferPreview: modalita manuale mostra chiaramente i valori FTE proposti', () => {
    const draft = getPopulatedDraftState();
    draft.art23.usaCalcoloManualePersonaleArt23 = true;
    draft.art23.manualDipendentiEquivalenti2018 = 10;
    draft.art23.manualDipendentiEquivalenti2026 = 12;

    const originalFundData = getMockFundData();

    const preview = buildWizard2026TransferPreview(draft, originalFundData);
    const fteItem = preview.items.find(i => i.id === 'art23_fte_quantification_mode');

    expect(fteItem).toBeDefined();
    expect(fteItem?.status).toBe('READY');
    expect(fteItem?.valoreProposto).toContain('Manuale');
    expect(fteItem?.valoreProposto).toContain('10');
    expect(fteItem?.valoreProposto).toContain('12');
    expect(fteItem?.spiegazioneUtente).toContain('manuali');
  });

  it('22. buildWizard2026TransferPreview: modalita analitica con payload incompleto non dichiara rimozione override', () => {
    const draft = getPopulatedDraftState();
    draft.art23.usaCalcoloManualePersonaleArt23 = false;
    draft.art23.personale2018Art23 = [];
    draft.art23.personale2026Art23 = [];
    draft.art23.personaleServizio31122018 = 1;
    draft.art23.personalePrevisto2026Piao = 2;
    draft.art23.manualDipendentiEquivalenti2018 = undefined;
    draft.art23.manualDipendentiEquivalenti2026 = undefined;

    const originalFundData = getMockFundData();
    originalFundData.annualData.manualDipendentiEquivalenti2018 = 10;
    originalFundData.annualData.manualDipendentiEquivalentiAnnoRif = 12;
    originalFundData.personaleServizio.manualDipendentiEquivalenti = 12;
    originalFundData.personaleServizio.isManualMode = true;

    const preview = buildWizard2026TransferPreview(draft, originalFundData);
    const fteItem = preview.items.find(i => i.id === 'art23_fte_quantification_mode');

    expect(fteItem).toBeDefined();
    expect(fteItem?.valoreProposto).not.toBe('Analitico — override manuali rimossi');
    expect(fteItem?.valoreProposto).toContain('Manuale');
    expect(fteItem?.spiegazioneUtente).not.toContain('vengono rimossi');
    expect(fteItem?.spiegazioneUtente).toContain('mantenuti');

    // Anche con array parziali (2018 presente, 2026 vuoto), non deve promettere rimozione override
    draft.art23.personale2018Art23 = [{ id: '1', partTimePercentage: 100 }];
    draft.art23.personale2026Art23 = [];

    const previewPartial = buildWizard2026TransferPreview(draft, originalFundData);
    const fteItemPartial = previewPartial.items.find(i => i.id === 'art23_fte_quantification_mode');
    expect(fteItemPartial?.valoreProposto).not.toBe('Analitico — override manuali rimossi');
    expect(fteItemPartial?.spiegazioneUtente).not.toContain('vengono rimossi');
    expect(fteItemPartial?.spiegazioneUtente).toContain('mantenuti');
  });

  describe('23. Trasferimento entityClassification e preservazione legacy tipologiaEnte', () => {
    it.each([false, true])('transfers explicit Dirigenza %s only to a missing 2026 value', hasDirigenza => {
      const draft = getPopulatedDraftState();
      draft.ente.hasDirigenza = hasDirigenza;
      const fund = getMockFundData();
      const preview = buildWizard2026TransferPreview(draft, fund);
      expect(preview.items.find(item => item.campoDestinazione === 'annualData.hasDirigenza'))
        .toMatchObject({ valoreAttuale: null, valoreProposto: hasDirigenza });
      expect(simulateWizard2026Transfer(draft, fund).annualData.hasDirigenza).toBe(hasDirigenza);
      expect(fund.annualData.hasDirigenza).toBeUndefined();
      fund.annualData.hasDirigenza = !hasDirigenza;
      expect(simulateWizard2026Transfer(draft, fund).annualData.hasDirigenza).toBe(!hasDirigenza);
      delete fund.annualData.hasDirigenza;
      fund.annualData.annoRiferimento = 2027;
      expect(simulateWizard2026Transfer(draft, fund).annualData.hasDirigenza).toBeUndefined();
    });
    it('A. COMUNE -> annualData.entityClassification.entityType = COMUNE e territorialContext undefined', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'COMUNE',
          territorialContext: undefined,
        },
      };
      const fund = getMockFundData();
      const simulated = simulateWizard2026Transfer(draft, fund);
      expect(simulated.annualData.entityClassification?.entityType).toBe('COMUNE');
      expect(simulated.annualData.entityClassification?.territorialContext).toBeUndefined();
    });

    it('B. PROVINCIA + ORDINARY_REGIME -> entrambi trasferiti', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'PROVINCIA',
          territorialContext: 'ORDINARY_REGIME',
        },
      };
      const fund = getMockFundData();
      const simulated = simulateWizard2026Transfer(draft, fund);
      expect(simulated.annualData.entityClassification?.entityType).toBe('PROVINCIA');
      expect(simulated.annualData.entityClassification?.territorialContext).toBe('ORDINARY_REGIME');
    });

    it('C. PROVINCIA + context undefined -> entityType trasferito e context assente', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'PROVINCIA',
          territorialContext: undefined,
        },
      };
      const fund = getMockFundData();
      const simulated = simulateWizard2026Transfer(draft, fund);
      expect(simulated.annualData.entityClassification?.entityType).toBe('PROVINCIA');
      expect(simulated.annualData.entityClassification?.territorialContext).toBeUndefined();
    });

    it('D. UNIONE_COMUNI -> entityType trasferito e context assente', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'UNIONE_COMUNI',
          territorialContext: undefined,
        },
      };
      const fund = getMockFundData();
      const simulated = simulateWizard2026Transfer(draft, fund);
      expect(simulated.annualData.entityClassification?.entityType).toBe('UNIONE_COMUNI');
      expect(simulated.annualData.entityClassification?.territorialContext).toBeUndefined();
    });

    it('E. existing entityClassification diversa + conflict protection attiva -> preserva valore originale', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'COMUNE',
        },
      };
      const fund = getMockFundData();
      fund.annualData.entityClassification = {
        entityType: 'PROVINCIA',
        territorialContext: 'ORDINARY_REGIME',
      };
      const localSources = {
        'annualData.entityClassification.entityType': 'manual',
      };

      const simulated = simulateWizard2026Transfer(draft, fund, localSources, false);
      expect(simulated.annualData.entityClassification?.entityType).toBe('PROVINCIA');
    });

    it('F. bypassConflictProtection = true -> applica nuovo valore sovrascrivendo conflitto', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'COMUNE',
        },
      };
      const fund = getMockFundData();
      fund.annualData.entityClassification = {
        entityType: 'PROVINCIA',
      };
      const localSources = {
        'annualData.entityClassification.entityType': 'manual',
      };

      const simulated = simulateWizard2026Transfer(draft, fund, localSources, true);
      expect(simulated.annualData.entityClassification?.entityType).toBe('COMUNE');
    });

    it('G. Preservazione legacy tipologiaEnte durante il transfer (Section 33)', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'COMUNE',
        },
      };
      const fund = getMockFundData();
      fund.annualData.tipologiaEnte = TipologiaEnte.PROVINCIA;

      const simulated = simulateWizard2026Transfer(draft, fund);
      // Il transfer NON deve modificare il campo legacy tipologiaEnte
      expect(simulated.annualData.tipologiaEnte).toBe(TipologiaEnte.PROVINCIA);
      expect(simulated.annualData.entityClassification?.entityType).toBe('COMUNE');
    });

    it('H. cambio PROVINCIA -> COMUNE rimuove stale automatic territorialContext', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'COMUNE',
          territorialContext: undefined,
        },
      };
      const fund = getMockFundData();
      fund.annualData.entityClassification = {
        entityType: 'PROVINCIA',
        territorialContext: 'SICILIAN_AREA_VASTA',
      };
      fund.annualData.tipologiaEnte = TipologiaEnte.PROVINCIA;

      const simulated = simulateWizard2026Transfer(draft, fund);
      expect(simulated.annualData.entityClassification?.entityType).toBe('COMUNE');
      expect(simulated.annualData.entityClassification?.territorialContext).toBeUndefined();
      expect(simulated.annualData.tipologiaEnte).toBe(TipologiaEnte.PROVINCIA);
      // CLASSIFICAZIONE: STALE AUTOMATIC TERRITORIAL CONTEXT CLEARED
    });

    it('I. cambio regime territoriale da Sicilia a ordinario aggiorna territorialContext', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'PROVINCIA',
          territorialContext: 'ORDINARY_REGIME',
        },
      };
      const fund = getMockFundData();
      fund.annualData.entityClassification = {
        entityType: 'PROVINCIA',
        territorialContext: 'SICILIAN_AREA_VASTA',
      };

      const simulated = simulateWizard2026Transfer(draft, fund);
      expect(simulated.annualData.entityClassification?.entityType).toBe('PROVINCIA');
      expect(simulated.annualData.entityClassification?.territorialContext).toBe('ORDINARY_REGIME');
    });

    it('J. territorialContext con protezione manuale preserva valore originale se bypass è false', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'COMUNE',
          territorialContext: undefined,
        },
      };
      const fund = getMockFundData();
      fund.annualData.entityClassification = {
        entityType: 'PROVINCIA',
        territorialContext: 'SICILIAN_AREA_VASTA',
      };
      const localSources = {
        'annualData.entityClassification.territorialContext': 'manual',
      };

      const simulated = simulateWizard2026Transfer(draft, fund, localSources, false);
      expect(simulated.annualData.entityClassification?.entityType).toBe('COMUNE');
      expect(simulated.annualData.entityClassification?.territorialContext).toBe('SICILIAN_AREA_VASTA');
      // CLASSIFICAZIONE: MANUAL CONFLICT PROTECTION PRESERVED
    });

    it('K. territorialContext con protezione manuale viene azzerato se bypassConflictProtection è true', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'COMUNE',
          territorialContext: undefined,
        },
      };
      const fund = getMockFundData();
      fund.annualData.entityClassification = {
        entityType: 'PROVINCIA',
        territorialContext: 'SICILIAN_AREA_VASTA',
      };
      const localSources = {
        'annualData.entityClassification.territorialContext': 'manual',
      };

      const simulated = simulateWizard2026Transfer(draft, fund, localSources, true);
      expect(simulated.annualData.entityClassification?.entityType).toBe('COMUNE');
      expect(simulated.annualData.entityClassification?.territorialContext).toBeUndefined();
      // CLASSIFICAZIONE: CONFIRMED TRANSFER CLEARS STALE CONTEXT
    });
  });

  describe('24. Trasferimento protetto art33ManualDecision', () => {
    it('A. ALTRO + APPLY -> AnnualData.art33ManualDecision = APPLY', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'ALTRO',
          art33ManualDecision: 'APPLY',
        },
      };
      const fund = getMockFundData();

      const simulated = simulateWizard2026Transfer(draft, fund);
      expect(simulated.annualData.entityClassification?.entityType).toBe('ALTRO');
      expect(simulated.annualData.art33ManualDecision).toBe('APPLY');
    });

    it('B. ALTRO + DO_NOT_APPLY -> AnnualData.art33ManualDecision = DO_NOT_APPLY', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'ALTRO',
          art33ManualDecision: 'DO_NOT_APPLY',
        },
      };
      const fund = getMockFundData();

      const simulated = simulateWizard2026Transfer(draft, fund);
      expect(simulated.annualData.art33ManualDecision).toBe('DO_NOT_APPLY');
    });

    it('C. vecchio APPLY + draft undefined -> cancellato se non manualmente protetto', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'COMUNE',
          art33ManualDecision: undefined,
        },
      };
      const fund = getMockFundData();
      fund.annualData.art33ManualDecision = 'APPLY';

      const simulated = simulateWizard2026Transfer(draft, fund);
      expect(simulated.annualData.art33ManualDecision).toBeUndefined();
    });

    it('D. vecchio APPLY + draft undefined + localSources manual + bypass false -> preservato', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'COMUNE',
          art33ManualDecision: undefined,
        },
      };
      const fund = getMockFundData();
      fund.annualData.art33ManualDecision = 'APPLY';
      const localSources = {
        'annualData.art33ManualDecision': 'manual',
      };

      const simulated = simulateWizard2026Transfer(draft, fund, localSources, false);
      expect(simulated.annualData.art33ManualDecision).toBe('APPLY');
    });

    it('E. stesso scenario con bypass true -> cancellato', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'COMUNE',
          art33ManualDecision: undefined,
        },
      };
      const fund = getMockFundData();
      fund.annualData.art33ManualDecision = 'APPLY';
      const localSources = {
        'annualData.art33ManualDecision': 'manual',
      };

      const simulated = simulateWizard2026Transfer(draft, fund, localSources, true);
      expect(simulated.annualData.art33ManualDecision).toBeUndefined();
    });

    it('F. tipologiaEnte legacy -> invariato dal trasferimento di art33ManualDecision', () => {
      const draft: Wizard2026DraftState = {
        ...initialWizard2026DraftState,
        ente: {
          ...initialWizard2026DraftState.ente,
          entityType: 'ALTRO',
          art33ManualDecision: 'APPLY',
        },
      };
      const fund = getMockFundData();
      fund.annualData.tipologiaEnte = TipologiaEnte.COMUNE;

      const simulated = simulateWizard2026Transfer(draft, fund);
      expect(simulated.annualData.tipologiaEnte).toBe(TipologiaEnte.COMUNE);
      expect(simulated.annualData.art33ManualDecision).toBe('APPLY');
    });
  });

  it.each([undefined, 0, 125000.5])('PRR Art23 transfer preserves missing/zero/positive input %s', (limit) => {
    const draft = getPopulatedDraftState();
    for (const key of ['fondoPersonaleDipendente2016','fondoEqPo2016','fondoDirigenza2016','risorseSegretario2016','fondoStraordinario2016','altreVoci2016Soggette'] as const) draft.art23[key] = undefined;
    draft.art23.limite2016CertificatoEnte = limit;
    draft.art23.result = calculateArt23Limit(draft.art23);
    const canonical = structuredClone(draft.art23.result);
    const original = getMockFundData();
    const before = structuredClone(original);
    const preview = buildWizard2026TransferPreview(draft, original);
    const item = preview.items.find(i => i.id === 'limite_art23_attualizzato')!;
    expect(item.valoreProposto).toBe(limit === undefined ? null : canonical.limiteArt23Attualizzato);
    const result = applyWizard2026Transfer(draft, original);
    const persisted = JSON.parse(JSON.stringify(result.wizard2026TransferSnapshot));
    expect(persisted.input.limiteArt23Storico2016).toBe(limit);
    expect(persisted.input.limiteArt23Comma2Attualizzato).toBe(limit === undefined ? undefined : canonical.limiteArt23Attualizzato);
    expect(persisted.computed.limiteArt23Attualizzato).toBe(limit === undefined ? undefined : canonical.limiteArt23Attualizzato);
    const control = persisted.transferPlan.find((p: any) => p.source === 'art23.result.limiteArt23Attualizzato');
    if (limit === undefined) expect(control).toBeUndefined();
    else expect(control.proposedValue).toBe(canonical.limiteArt23Attualizzato);
    expect(draft.art23.result).toEqual(canonical);
    expect(original).toEqual(before);
  });
});
