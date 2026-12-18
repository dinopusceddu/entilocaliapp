import { describe, expect, it } from 'vitest';
import { calculateFundCompletely } from '../calculation/fundEngine';
import { resolveDirigenza2027Analysis } from '../calculation/dirigenza2027';
import { createEmptyFundData } from '../../domain/emptyFund';
import { TipologiaEnte, type NormalizedInput } from '../../domain';

const mockNormativeData = {
  riferimenti_normativi: {},
} as any;

function buildDirigenza2027Input(overrides: {
  dirigenza?: Record<string, unknown>;
  annualData?: Record<string, unknown>;
} = {}): NormalizedInput {
  const fund = createEmptyFundData(2027, 'Comune Dirigenza 2027');
  return {
    fondi: {
      dipendente: { st_art79c1_art67c1_unicoImporto2017: 0 },
      eq: { ris_fondoPO2017: 0 },
      segretario: { fin_percentualeCoperturaPostoSegretario: 100 },
      dirigenza: { ...(overrides.dirigenza ?? {}) },
    },
    annualData: {
      ...fund.annualData,
      annoRiferimento: 2027,
      tipologiaEnte: TipologiaEnte.COMUNE,
      numeroAbitanti: 25000,
      hasDirigenza: true,
      quadroRisorse2027: {
        evidence: { dirigenza: { confirmed: true } },
      },
      ...(overrides.annualData ?? {}),
    },
    historicalData: {
      fondoSalarioAccessorioPersonaleNonDirEQ2016: 100000,
      fondoElevateQualificazioni2016: 0,
      risorseSegretarioComunale2016: 0,
      fondoDirigenza2016: 350000,
      fondoStraordinario2016: 0,
    },
    distribuzione: {},
    personaleDettaglio: [],
    calculatedInputs: {
      isManualMode: true,
      manualProgressioni: 0,
      manualIndennita: 0,
      dipendentiEquivalentiAnnoRif: 10,
    },
  } as any;
}

describe('Dirigenza 2027 — Consolidato 2020, 4 stati condizionali, decurtazioni e vincoli', () => {
  it('scorpora 1,53% MS 2015 e evidenzia RIA 2020 dal consolidato 2020 senza duplicare il totale del Fondo', () => {
    const input = buildDirigenza2027Input({
      dirigenza: {
        st_art57c2a_CCNL2020_unicoImporto2020: 250000,
        st_art57c2a_CCNL2020_riaPersonaleCessato2020: 12000,
        st_art56c1_CCNL2020_incremento1_53MonteSalari2015: 15300,
        st_art39c1_CCNL2024_incremento2_01MonteSalari2018: 20100,
        st_art24c1_CCNL2022_2024_incremento3_05MonteSalari2021: 30500,
      },
      annualData: {
        dirigenza2027: {
          base2020IncludesRia: true,
          base2020Includes153: true,
        },
      },
    });

    const result = calculateFundCompletely(input, mockNormativeData);
    // 250.000 (unico2020 già comprensivo di RIA 12k e 1,53% 15.3k) + 20.100 + 30.500 = 300.600
    expect(result.fondi.dirigenza.summary.totaleFondo).toBe(300600);
    // Soggetto: 250.000 - 15.300 = 234.700
    expect(result.compliance.dirigenzaArt23?.subjectAmount).toBe(234700);
    // Escluso: 15.300 + 20.100 + 30.500 = 65.900
    expect(result.compliance.dirigenzaArt23?.excludedAmount).toBe(65900);

    const row = result.compliance.art23c2.review2027?.rows.find(r => r.id === 'dirigenza');
    expect(row?.reconciliation).toBe(0);
    expect(row?.status).toBe('Documentato');
  });

  it('gestisce i 4 stati condizionali: DA_VERIFICARE ed ESCLUSA senza norma vanno prudenzialmente nel limite in Proposto in bozza', () => {
    // Caso 1: DA_VERIFICARE -> computo prudenziale nel limite + riga Proposto in bozza
    const pendingInput = buildDirigenza2027Input({
      dirigenza: { st_art57c2a_CCNL2020_unicoImporto2020: 200000 },
      annualData: {
        dirigenza2027: {
          conditionalItems: [
            { id: 'c1', code: 'C.02', amount: 10000, status: 'DA_VERIFICARE' },
          ],
        },
      },
    });
    const pendingResult = calculateFundCompletely(pendingInput, mockNormativeData);
    expect(pendingResult.fondi.dirigenza.summary.totaleFondo).toBe(210000);
    expect(pendingResult.compliance.dirigenzaArt23?.subjectAmount).toBe(210000);
    expect(pendingResult.compliance.dirigenzaArt23?.excludedAmount).toBe(0);
    const pendingRow = pendingResult.compliance.art23c2.review2027?.rows.find(r => r.id === 'dirigenza');
    expect(pendingRow?.status).toBe('Proposto in bozza');
    expect(pendingRow?.issues.some(i => i.includes('prudenzialmente'))).toBe(true);

    // Caso 2: ESCLUSA senza riferimento normativo -> resta prudenzialmente nel limite e segnala errore
    const unverifiedExcluded = buildDirigenza2027Input({
      dirigenza: { st_art57c2a_CCNL2020_unicoImporto2020: 200000 },
      annualData: {
        dirigenza2027: {
          conditionalItems: [
            { id: 'c2', code: 'C.02', amount: 10000, status: 'ESCLUSA' },
          ],
        },
      },
    });
    const unverifiedResult = calculateFundCompletely(unverifiedExcluded, mockNormativeData);
    expect(unverifiedResult.compliance.dirigenzaArt23?.subjectAmount).toBe(210000);
    expect(unverifiedResult.compliance.dirigenzaArt23?.excludedAmount).toBe(0);
    const unverifiedRow = unverifiedResult.compliance.art23c2.review2027?.rows.find(r => r.id === 'dirigenza');
    expect(unverifiedRow?.status).toBe('Proposto in bozza');

    // Caso 3: ESCLUSA con riferimento + MISTA quadrata con riferimento -> Documentato senza errori
    const qualifiedInput = buildDirigenza2027Input({
      dirigenza: { st_art57c2a_CCNL2020_unicoImporto2020: 200000 },
      annualData: {
        dirigenza2027: {
          conditionalItems: [
            {
              id: 'c2',
              code: 'C.02',
              amount: 10000,
              status: 'ESCLUSA',
              exclusionReference: 'Art. 43 L. 449/1997 · Corte conti Liguria 105/2018',
            },
            {
              id: 'c3',
              code: 'C.07',
              amount: 8000,
              status: 'MISTA',
              subjectAmount: 3000,
              excludedAmount: 5000,
              exclusionReference: 'Art. 208 CdS · Sez. Autonomie 5/2019',
            },
          ],
        },
      },
    });
    const qualifiedResult = calculateFundCompletely(qualifiedInput, mockNormativeData);
    expect(qualifiedResult.fondi.dirigenza.summary.totaleFondo).toBe(218000);
    expect(qualifiedResult.compliance.dirigenzaArt23?.subjectAmount).toBe(203000);
    expect(qualifiedResult.compliance.dirigenzaArt23?.excludedAmount).toBe(15000);
    const qualifiedRow = qualifiedResult.compliance.art23c2.review2027?.rows.find(r => r.id === 'dirigenza');
    expect(qualifiedRow?.reconciliation).toBe(0);
    expect(qualifiedRow?.status).toBe('Documentato');
  });

  it('abbatte la quota soggetta con le decurtazioni, controlla welfare ≤ 2,5% e segnala PNRR 2023–2026 sul 2027', () => {
    const input = buildDirigenza2027Input({
      dirigenza: {
        st_art57c2a_CCNL2020_unicoImporto2020: 200000,
        lim_art23c2_DLGS75_2017_adeguamentoAnnualeTetto2016: -10000,
        lim_art4_DL16_2014_misureMancatoRispettoVincoli: 5000,
        va_dl13_2023_art8c3_incrementoPNRR: 4000,
      },
      annualData: {
        dirigenza2027: {
          welfareIntegrativo: 6000, // > 2,5% di 189.000 (4.725)
        },
      },
    });

    const result = calculateFundCompletely(input, mockNormativeData);
    // Soggetto: 200.000 - 10.000 - 5.000 = 185.000; Escluso: 4.000; Totale: 189.000
    expect(result.fondi.dirigenza.summary.totaleFondo).toBe(189000);
    expect(result.compliance.dirigenzaArt23?.subjectAmount).toBe(185000);
    expect(result.compliance.dirigenzaArt23?.excludedAmount).toBe(4000);

    const row = result.compliance.art23c2.review2027?.rows.find(r => r.id === 'dirigenza');
    expect(row?.reconciliation).toBe(0);
    expect(row?.status).toBe('Proposto in bozza');
    expect(row?.issues.some(i => i.includes('PNRR'))).toBe(true);
    expect(row?.issues.some(i => i.includes('2,5%'))).toBe(true);
  });

  it('segnala eventuali residui se hasDirigenza === false mantenendo i totali a zero', () => {
    const empty = createEmptyFundData(2027);
    empty.annualData.hasDirigenza = false;
    empty.fondoDirigenzaData.st_art57c2a_CCNL2020_unicoImporto2020 = 50000;

    const analysis = resolveDirigenza2027Analysis(empty.annualData, empty.fondoDirigenzaData);
    expect(analysis.status).toBe('VALID');
    expect(analysis.netTotal).toBe(0);
    expect(analysis.subjectNet).toBe(0);
    expect(analysis.hasResidualValues).toBe(true);
  });
});
