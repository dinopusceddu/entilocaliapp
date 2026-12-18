import { describe, it, expect } from 'vitest';
import { calculateFundCompletely } from '../calculation/fundEngine';
import { NormalizedInput, TipologiaEnte } from '../../domain';

const createMockInput = (
  overrides: any = {}
): NormalizedInput => {
  const { fondi, annualData, historicalData, ...rest } = overrides;
  return {
    fondi: {
      dipendente: {
        st_art79c1_art67c1_unicoImporto2017: 100000,
        cl_totaleParzialeRisorsePerConfrontoTetto2016: 100000,
        ...fondi?.dipendente
      },
      eq: {
        ris_fondoPO2017: 15000,
        ...fondi?.eq
      },
      segretario: {
        fin_percentualeCoperturaPostoSegretario: 100,
        st_art3c6_CCNL2011_retribuzionePosizione: 8000,
        st_art60c1_CCNL2024_retribuzionePosizioneClassi: 2000,
        va_art61c2_CCNL2024_retribuzioneRisultato10: 1000,
        ...fondi?.segretario
      },
      dirigenza: {
        lim_totaleParzialeRisorseConfrontoTetto2016: 30000,
        ...fondi?.dirigenza
      }
    },
    annualData: {
      annoRiferimento: 2026,
      tipologiaEnte: TipologiaEnte.COMUNE,
      numeroAbitanti: 15000,
      hasDirigenza: true,
      fondoLavoroStraordinario: 10000,
      incrementoFondoStraordinario: 0,
      ...annualData
    },
    historicalData: {
      fondoSalarioAccessorioPersonaleNonDirEQ2016: 100000,
      fondoElevateQualificazioni2016: 15000,
      risorseSegretarioComunale2016: 11000,
      fondoDirigenza2016: 30000,
      fondoStraordinario2016: 10000,
      ...historicalData
    },
    distribuzione: {},
    personaleDettaglio: [],
    calculatedInputs: {
      isManualMode: true,
      manualProgressioni: 0,
      manualIndennita: 0,
      dipendentiEquivalentiAnnoRif: 10
    },
    ...rest
  } as any;
};

const mockNormativeData = {
  riferimenti_normativi: {}
} as any;

describe('MOD-031A - Central Art. 23 Compliance Engine Tests', () => {
  // Caso 1: Ente Ordinario (Nessuna deroga applicata, >3000 abitanti)
  it('Caso 1: Ente Ordinario (>3.000 abitanti)', () => {
    const input = createMockInput({
      annualData: {
        numeroAbitanti: 5000,
        tipologiaEnte: TipologiaEnte.COMUNE
      }
    });

    const result = calculateFundCompletely(input, mockNormativeData);
    const compliance = result.compliance.art23Compliance;
    expect(compliance).toBeDefined();
    
    // In regime ordinario, Segretario è incluso interamente (8000 + 2000 + 1000 = 11000)
    expect(compliance?.art23Componenti?.segretario).toBe(11000);
    expect(compliance?.art23Componenti?.segretarioQuotaEsclusaDL19_2026).toBe(0);
    expect(compliance?.limiteArt23Attualizzato).toBe(166000); // 100k + 15k + 11k + 30k + 10k
  });

  // Caso 2: Ente <= 3.000 abitanti in regime ordinario
  it('Caso 2: Ente <= 3.000 abitanti in regime ordinario', () => {
    const input = createMockInput({
      annualData: {
        numeroAbitanti: 2500,
        tipologiaEnte: TipologiaEnte.COMUNE
      },
      fondi: {
        segretario: {
          segretarioDerogaMode: 'ordinario',
          st_art3c6_CCNL2011_retribuzionePosizione: 8000,
          st_art60c1_CCNL2024_retribuzionePosizioneClassi: 2000,
          va_art61c2_CCNL2024_retribuzioneRisultato10: 1000
        }
      }
    });

    const result = calculateFundCompletely(input, mockNormativeData);
    const compliance = result.compliance.art23Compliance;
    expect(compliance?.art23Componenti?.segretario).toBe(11000);
    expect(compliance?.art23Componenti?.segretarioQuotaEsclusaDL19_2026).toBe(0);
  });

  // Caso 3: Ente <= 3.000 abitanti in deroga solo corrente
  it('Caso 3: Ente <= 3.000 abitanti in deroga solo corrente', () => {
    const input = createMockInput({
      annualData: {
        numeroAbitanti: 2500,
        tipologiaEnte: TipologiaEnte.COMUNE
      },
      fondi: {
        segretario: {
          segretarioDerogaMode: 'dl19_2026_solo_corrente',
          st_art3c6_CCNL2011_retribuzionePosizione: 8000,
          st_art60c1_CCNL2024_retribuzionePosizioneClassi: 2000,
          va_art61c2_CCNL2024_retribuzioneRisultato10: 1000
        }
      }
    });

    const result = calculateFundCompletely(input, mockNormativeData);
    const compliance = result.compliance.art23Compliance;
    // Spesa corrente esclusa: 8000 + 2000 + 1000 = 11000.
    // Il consumo netto del Segretario dovrebbe essere 0 (poichè le sole 3 voci inserite sono tutte escluse).
    expect(compliance?.art23Componenti?.segretario).toBe(0);
    expect(compliance?.art23Componenti?.segretarioQuotaEsclusaDL19_2026).toBe(11000);
    expect(compliance?.limiteArt23Attualizzato).toBe(166000); // Limite storico non modificato
  });

  // Caso 4: Ente <= 3.000 abitanti in deroga doppia neutralizzazione (con quota 2016)
  it('Caso 4: Ente <= 3.000 abitanti in deroga doppia neutralizzazione (con quota 2016)', () => {
    const input = createMockInput({
      annualData: {
        numeroAbitanti: 2500,
        tipologiaEnte: TipologiaEnte.COMUNE
      },
      fondi: {
        segretario: {
          segretarioDerogaMode: 'dl19_2026_doppia_neutralizzazione',
          quotaSegretario2016Neutralizzabile: 5000,
          st_art3c6_CCNL2011_retribuzionePosizione: 8000,
          st_art60c1_CCNL2024_retribuzionePosizioneClassi: 2000,
          va_art61c2_CCNL2024_retribuzioneRisultato10: 1000
        }
      }
    });

    const result = calculateFundCompletely(input, mockNormativeData);
    const compliance = result.compliance.art23Compliance;
    expect(compliance?.art23Componenti?.segretario).toBe(0);
    expect(compliance?.art23Componenti?.segretarioQuotaEsclusaDL19_2026).toBe(11000);
    // Limite storico ridotto di 5000: 166000 - 5000 = 161000
    expect(compliance?.limiteArt23Attualizzato).toBe(161000);
    // COR-02: secretary arithmetic is unchanged, but other missing prerequisites do not certify compliance.
    expect(compliance?.status).toBe('UNDETERMINED');
    expect(compliance?.warnings).toContain('Verifica Art. 23 non determinabile: completare o qualificare i prerequisiti.');
  });

  // Caso 5: Ente <= 3.000 abitanti in deroga doppia neutralizzazione (senza quota 2016)
  it('Caso 5: Ente <= 3.000 abitanti in deroga doppia neutralizzazione (senza quota 2016)', () => {
    const input = createMockInput({
      annualData: {
        numeroAbitanti: 2500,
        tipologiaEnte: TipologiaEnte.COMUNE
      },
      fondi: {
        segretario: {
          segretarioDerogaMode: 'dl19_2026_doppia_neutralizzazione',
          quotaSegretario2016Neutralizzabile: undefined, // assente
          st_art3c6_CCNL2011_retribuzionePosizione: 8000,
          st_art60c1_CCNL2024_retribuzionePosizioneClassi: 2000,
          va_art61c2_CCNL2024_retribuzioneRisultato10: 1000
        }
      }
    });

    const result = calculateFundCompletely(input, mockNormativeData);
    const compliance = result.compliance.art23Compliance;
    // Fallback automatico a 'dl19_2026_solo_corrente'
    expect(compliance?.art23Componenti?.segretario).toBe(0);
    expect(compliance?.limiteArt23Attualizzato).toBe(166000); // Nessuna neutralizzazione applicata
    expect(compliance?.warnings?.some(w => w.includes("Impossibile applicare la doppia neutralizzazione"))).toBe(true);
  });

  // Caso 6: Inclusione della Dirigenza nel consumo corrente
  it('Caso 6: Inclusione della Dirigenza nel consumo corrente', () => {
    const inputWithDir = createMockInput({
      annualData: { hasDirigenza: true },
      fondi: { dirigenza: { lim_totaleParzialeRisorseConfrontoTetto2016: 35000 } }
    });
    const resultWithDir = calculateFundCompletely(inputWithDir, mockNormativeData);
    // LEGACY_CACHE_TEST_EXPECTATION_UPDATE: no atomic detail, no economic fallback.
    expect(resultWithDir.compliance.art23Compliance?.art23Componenti?.dirigenza).toBe(0);
    expect(resultWithDir.compliance.dirigenzaArt23?.subjectAmount).toBeNull();
    expect(resultWithDir.compliance.dirigenzaArt23?.status).toBe('UNDETERMINED');
    expect(resultWithDir.compliance.art23c2.isCompliant).toBe(false);

    const inputWithoutDir = createMockInput({
      annualData: { hasDirigenza: false }
    });
    const resultWithoutDir = calculateFundCompletely(inputWithoutDir, mockNormativeData);
    expect(resultWithoutDir.compliance.art23Compliance?.art23Componenti?.dirigenza).toBe(0);
  });

  // Caso 7: Mantenimento del fondo straordinario corrente senza doppio conteggio
  it('Caso 7: Mantenimento del fondo straordinario corrente senza doppio conteggio', () => {
    const input = createMockInput({
      annualData: {
        fondoLavoroStraordinario: 10000,
        incrementoFondoStraordinario: 2000 // Non deve raddoppiare se già compreso
      },
      historicalData: {
        fondoStraordinario2016: 10000
      }
    });

    const result = calculateFundCompletely(input, mockNormativeData);
    const compliance = result.compliance.art23Compliance;
    expect(compliance?.art23Componenti?.straordinario).toBe(12000); // 10000 + 2000
  });

  // Caso 8: Disaggregazione per componenti
  it('Caso 8: Verifica disaggregazione DTO', () => {
    const input = createMockInput();
    const result = calculateFundCompletely(input, mockNormativeData);
    const components = result.compliance.art23Compliance?.art23Componenti;
    expect(components).toBeDefined();
    // La cache non include più ambiguamente lo straordinario: 100k analitici restano 100k di comparto.
    expect(components?.comparto).toBe(100000);
    expect(components?.eq).toBe(15000);
    expect(components?.segretario).toBe(11000);
    // LEGACY_CACHE_TEST_EXPECTATION_UPDATE: subtotal excludes unverified legacy cache.
    expect(components?.dirigenza).toBe(0);
    expect(result.compliance.dirigenzaArt23?.status).toBe('UNDETERMINED');
    expect(components?.straordinario).toBe(10000);
  });

  // Caso 9: Percentuale di copertura Segretario
  it('Caso 9: Percentuale di copertura Segretario', () => {
    const input = createMockInput({
      fondi: {
        segretario: {
          fin_percentualeCoperturaPostoSegretario: 60, // 60%
          st_art3c6_CCNL2011_retribuzionePosizione: 10000,
          st_art60c1_CCNL2024_retribuzionePosizioneClassi: 0,
          va_art61c2_CCNL2024_retribuzioneRisultato10: 0
        }
      }
    });

    const result = calculateFundCompletely(input, mockNormativeData);
    const compliance = result.compliance.art23Compliance;
    // 10000 * 60% = 6000
    expect(compliance?.art23Componenti?.segretario).toBe(6000);
    expect(compliance?.art23Componenti?.segretarioQuotaOrdinaria).toBe(6000);
  });

  // MOD-032-FIX4 specific tests
  it('Astra N07: il limite 0.22% resta annuale nel 2026', () => {
    // Anno 2026: 0.44% è consentito (sotto la soglia x2)
    const input2026 = createMockInput({
      annualData: {
        annoRiferimento: 2026,
        ccnl2024: {
          optionalIncreaseVariableFrom2026Percentage: 0.44
        }
      }
    });
    const result2026 = calculateFundCompletely(input2026, mockNormativeData);
    const errors2026 = result2026.compliance.art23Compliance?.errors || [];
    const has022Error = errors2026.some(e => e.includes('supera la soglia contrattuale massima dello 0.22%'));
    expect(has022Error).toBe(true); // 0,44% non è il massimo annuale del 2026
  });

  it('MOD-032-FIX4: Verifica limite 0.22% MS 2021 con moltiplicatore x1 nel 2027', () => {
    // Anno 2027: 0.44% deve generare errore
    const input2027 = createMockInput({
      annualData: {
        annoRiferimento: 2027,
        ccnl2024: {
          optionalIncreaseVariableFrom2026Percentage: 0.44
        }
      }
    });
    const result2027 = calculateFundCompletely(input2027, mockNormativeData);
    const errors2027 = result2027.compliance.art23Compliance?.errors || [];
    const has022Error = errors2027.some(e => e.includes('supera la soglia contrattuale massima dello 0.22%'));
    expect(has022Error).toBe(true); // Deve dare errore per lo 0.44% nel 2027
  });

  it('NORM-002: progressioni e indennità assorbite sono utilizzi e non incrementano il consumo Art. 23', () => {
    const baselineInput = createMockInput({
      calculatedInputs: {
        isManualMode: true,
        manualProgressioni: 0,
        manualIndennita: 0,
        dipendentiEquivalentiAnnoRif: 10
      }
    });

    const inputWithAbsorbedUses = createMockInput({
      calculatedInputs: {
        isManualMode: true,
        manualProgressioni: 15000,
        manualIndennita: 20000,
        dipendentiEquivalentiAnnoRif: 10
      }
    });

    const resBaseline = calculateFundCompletely(baselineInput, mockNormativeData);
    const resAbsorbed = calculateFundCompletely(inputWithAbsorbedUses, mockNormativeData);

    const compBaseline = resBaseline.compliance.art23Compliance?.art23Componenti;
    const compAbsorbed = resAbsorbed.compliance.art23Compliance?.art23Componenti;

    // Con FAD lordo = 100.000 e straordinario = 10.000, il comparto atteso è 90.000 in entrambi i casi
    expect(compBaseline?.comparto).toBe(100000);
    expect(compAbsorbed?.comparto).toBe(100000);
    expect(compAbsorbed?.comparto).toBe(compBaseline?.comparto);

    expect(resAbsorbed.compliance.art23c2.valoreSoggetto).toBe(
      resBaseline.compliance.art23c2.valoreSoggetto
    );
    expect(resAbsorbed.compliance.art23Compliance?.risorseRilevantiArt23).toBe(
      resBaseline.compliance.art23Compliance?.risorseRilevantiArt23
    );
  });

  it('Segretario: retribuzione aggiuntiva di convenzione e galleggiamento rilevano pro-quota anche con D.L. 19/2026 attivo', () => {
    // 1) Regime ordinario con copertura al 40%: (10.000 pos + 2.000 gall + 1.500 conv + 1.000 ris) * 40% = 5.800
    const inputOrdinario = createMockInput({
      annualData: {
        numeroAbitanti: 2500,
        tipologiaEnte: TipologiaEnte.COMUNE,
      },
      fondi: {
        segretario: {
          segretarioDerogaMode: 'ordinario',
          fin_percentualeCoperturaPostoSegretario: 40,
          st_art3c6_CCNL2011_retribuzionePosizione: 10000,
          st_art60c1_CCNL2024_retribuzionePosizioneClassi: 0,
          st_art60c5_CCNL2024_allineamentoDirigEQ: 2000,
          st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni: 1500,
          va_art61c2_CCNL2024_retribuzioneRisultato10: 1000,
        },
      },
    });
    const resOrd = calculateFundCompletely(inputOrdinario, mockNormativeData);
    expect(resOrd.compliance.art23Compliance?.art23Componenti?.segretario).toBe(5800);
    expect(resOrd.compliance.art23Compliance?.art23Componenti?.segretarioQuotaEsclusaDL19_2026).toBe(0);

    // 2) Deroga D.L. 19/2026 solo corrente con 40%:
    //    Esclusi ex D.L. 19/2026 = (10.000 + 1.000) * 40% = 4.400
    //    Rilevanti residui (galleggiamento + convenzione) = (2.000 + 1.500) * 40% = 1.400
    const inputDl19 = createMockInput({
      annualData: {
        numeroAbitanti: 2500,
        tipologiaEnte: undefined as any,
        entityClassification: { entityType: 'COMUNE', territorialContext: 'ORDINARY_REGIME' },
      },
      fondi: {
        segretario: {
          segretarioDerogaMode: 'dl19_2026_solo_corrente',
          fin_percentualeCoperturaPostoSegretario: 40,
          st_art3c6_CCNL2011_retribuzionePosizione: 10000,
          st_art60c1_CCNL2024_retribuzionePosizioneClassi: 0,
          st_art60c5_CCNL2024_allineamentoDirigEQ: 2000,
          st_art56c1g_CCNL2024_retribuzioneAggiuntivaConvenzioni: 1500,
          va_art61c2_CCNL2024_retribuzioneRisultato10: 1000,
        },
      },
    });
    const resDl19 = calculateFundCompletely(inputDl19, mockNormativeData);
    expect(resDl19.compliance.art23Compliance?.art23Componenti?.segretarioQuotaEsclusaDL19_2026).toBe(4400);
    expect(resDl19.compliance.art23Compliance?.art23Componenti?.segretario).toBe(1400);
  });
});
