import { describe, expect, it } from 'vitest';
import { readHistorical2016 } from '../historical2016';
import type { HistoricalData } from '../types';
import { calculateHistoricalLimit2016Core } from '../../logic/shared/historicalLimit2016Core';

describe('Quadro storico del Fondo 2027', () => {
  it('conserva il comportamento del motore per i dati preesistenti', () => {
    expect(readHistorical2016({ manualPersonalFundLimit2016: 0, fondoDirigenza2016: 10 }, 2026))
      .toMatchObject({ certificato: 0, fondoDirigenza: 10 });
  });

  it('esclude il totale documentato sul solo comparto dal confronto complessivo', () => {
    const data: HistoricalData = { manualPersonalFundLimit2016: 2165071,
      quadroStorico2016: { scope: 'partial', source: 'Determina 519', perimeter: 'Personale non dirigente' } };
    expect(calculateHistoricalLimit2016Core(readHistorical2016(data, 2027)).status).toBe('UNDETERMINED');
  });

  it('include la dirigenza storica e non somma due volte una quota già compresa', () => {
    const data: HistoricalData = { fondoDirigenza2016: 50000, risorseSegretarioComunale2016: 5000,
      fondoSalarioAccessorioPersonaleNonDirEQ2016: 100000, fondoElevateQualificazioni2016: 0,
      quadroStorico2016: { components: {
        fondoDirigenza2016: { treatment: 'included', source: 'Prospetto', reason: 'In servizio nel 2016' },
        fondoSalarioAccessorioPersonaleNonDirEQ2016: { treatment: 'included', source: 'Prospetto', reason: 'Totale dipendenti' },
        fondoElevateQualificazioni2016: { treatment: 'included', source: 'Prospetto', reason: 'Zero attestato' },
        risorseSegretarioComunale2016: { treatment: 'includedElsewhere', source: 'Prospetto', reason: 'Nel Fondo dipendenti' },
        fondoStraordinario2016: { treatment: 'notApplicable', source: 'Prospetto', reason: 'Inapplicabile nel 2016' },
      } } };
    expect(calculateHistoricalLimit2016Core(readHistorical2016(data, 2027)))
      .toMatchObject({ status: 'VALID', limite2016Base: 150000, fonte: 'RICOSTRUITO' });
    expect(data.risorseSegretarioComunale2016).toBe(5000);
  });
});
