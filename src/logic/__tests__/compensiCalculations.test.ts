import { describe, expect, it } from 'vitest';
import {
  TABELLA_B_STIPENDI_TABELLARI,
  TABELLA_C_INDENNITA_COMPARTO,
} from '../../data/ccnl2025_2027Tables';
import { calcolaCompensatore } from '../compensiCalculations';
import {
  AreaCCNL,
  FaseContrattuale,
  InputCompensatore,
  ModalitaRecuperoStraordinario,
  SezioneSpeciale,
  TipoOrario,
  TipoPartTime,
  TipoStraordinario,
} from '../../types/compensiTypes';

function makeBaseInput(overrides: Partial<InputCompensatore> = {}): InputCompensatore {
  return {
    annoRiferimento: 2027,
    meseRiferimento: 1,
    faseContrattuale: FaseContrattuale.DAL_GEN_2027,
    area: AreaCCNL.ISTRUTTORE,
    posizioneEconomica: 'C1',
    sezioneSpeciale: SezioneSpeciale.NESSUNA,
    numeroDifferenziali: 0,
    tipoOrario: TipoOrario.ORE_36,
    orePerStraordinario: {},
    modalitaRecuperoStraordinario: ModalitaRecuperoStraordinario.PAGAMENTO,
    oreRiposoSettimanale: undefined,
    orePerTurno: {},
    ...overrides,
  };
}

describe('compensiCalculations — CCNL 28.10.2026 (solo post 01.01.2027)', () => {
  it('applica i tabellari dal 01.01.2027 per tutte le 4 Aree e il differenziale ex PEO', () => {
    const cases: Array<[AreaCCNL, string, number, number]> = [
      [AreaCCNL.OPERATORE, 'A1', TABELLA_B_STIPENDI_TABELLARI.OPERATORI.mensile_dal_2027_01_01, 0],
      [AreaCCNL.OPERATORE_ESPERTO, 'B1', TABELLA_B_STIPENDI_TABELLARI.OPERATORI_ESPERTI.mensile_dal_2027_01_01, 0],
      [AreaCCNL.ISTRUTTORE, 'C1', TABELLA_B_STIPENDI_TABELLARI.ISTRUTTORI.mensile_dal_2027_01_01, 0],
      [AreaCCNL.FUNZIONARIO_EQ, 'D1', TABELLA_B_STIPENDI_TABELLARI.FUNZIONARI_EQ.mensile_dal_2027_01_01, 0],
      [AreaCCNL.ISTRUTTORE, 'C3', TABELLA_B_STIPENDI_TABELLARI.ISTRUTTORI.mensile_dal_2027_01_01, 89.74],
    ];

    for (const [area, pos, expectedTab, expectedExPeo] of cases) {
      const res = calcolaCompensatore(
        makeBaseInput({ area, posizioneEconomica: pos })
      );
      expect(res.retribuzioniBase.stipendioTabellare).toBe(expectedTab);
      expect(res.retribuzioniBase.differenzialeStoricoExPeo).toBe(expectedExPeo);
      expect(res.retribuzioniBase.retribuzioneMensileBase).toBeCloseTo(
        expectedTab + expectedExPeo,
        2
      );
    }
  });

  it('aggiorna l’indennità di comparto (Tabella C) e la ROG dal 1° luglio 2027', () => {
    const preLug = calcolaCompensatore(
      makeBaseInput({ faseContrattuale: FaseContrattuale.DAL_GEN_2027 })
    );
    const postLug = calcolaCompensatore(
      makeBaseInput({ faseContrattuale: FaseContrattuale.DAL_LUG_2027 })
    );

    expect(preLug.retribuzioniBase.indennitaComparto).toBe(
      TABELLA_C_INDENNITA_COMPARTO.ISTRUTTORI.mensile_dal_2026_01_01
    );
    expect(postLug.retribuzioniBase.indennitaComparto).toBe(
      TABELLA_C_INDENNITA_COMPARTO.ISTRUTTORI.mensile_dal_2027_07_01
    );
    expect(postLug.retribuzioniBase.rog).toBeGreaterThan(preLug.retribuzioniBase.rog);
  });

  it('non raddoppia le tariffe orarie nel Part-Time orizzontale (divisore sempre 156)', () => {
    const fullTime = calcolaCompensatore(
      makeBaseInput({
        tipoOrario: TipoOrario.ORE_36,
      })
    );
    const partTime50 = calcolaCompensatore(
      makeBaseInput({
        tipoOrario: TipoOrario.PART_TIME,
        percentualePartTime: 50,
        tipoPartTime: TipoPartTime.ORIZZONTALE,
        oreSupplementariEntro25: 10,
      })
    );

    expect(partTime50.retribuzioniBase.divisoreOrario).toBe(156);
    expect(partTime50.retribuzioniBase.rt).toBe(fullTime.retribuzioniBase.rt);
    expect(partTime50.retribuzioniBase.rog).toBe(fullTime.retribuzioniBase.rog);
    expect(partTime50.righeSupplementare).toHaveLength(1);
    expect(partTime50.totaleSupplementare).toBeGreaterThan(0);
  });

  it('in Banca delle ore liquida subito le maggiorazioni e accantona le ore base con scadenza 31 dicembre', () => {
    const res = calcolaCompensatore(
      makeBaseInput({
        modalitaRecuperoStraordinario: ModalitaRecuperoStraordinario.BANCA_ORE,
        orePerStraordinario: { [TipoStraordinario.DIURNO]: 10 },
      })
    );

    const expectedMagg = Math.round((res.retribuzioniBase.rbo * 0.15 + Number.EPSILON) * 100) / 100;
    const expectedPagato = Math.round((expectedMagg * 10 + Number.EPSILON) * 100) / 100;

    expect(res.totaleStrordinario).toBe(expectedPagato);
    expect(res.totaleStrordinario).toBeGreaterThan(0);
    expect(res.oreAccantonateBancaOre).toBe(10);
    expect(res.totaleAccantonatoBancaOre).toBeCloseTo(res.retribuzioniBase.rbo * 10, 2);
    expect(res.noteBancaOre).toContain('31 dicembre');
  });

  it('calcola il Riposo settimanale lavorato (Art. 26) al +50% su RB senza 13ª e aggiunge avviso 24h', () => {
    const res = calcolaCompensatore(
      makeBaseInput({
        oreRiposoSettimanale: 4,
      })
    );

    expect(res.retribuzioniBase.rbArt26).toBeLessThan(res.retribuzioniBase.rbo);
    expect(res.righeRiposoSettimanale).toHaveLength(1);
    const maggOraria = Math.round((res.retribuzioniBase.rbArt26 * 0.5 + Number.EPSILON) * 100) / 100;
    expect(res.totaleRiposoSettimanale).toBeCloseTo(maggOraria * 4, 2);
    expect(res.totaleComplessivo).toBe(res.totaleRiposoSettimanale);
    expect(res.avvisi.some((a) => a.includes('24 ore consecutive'))).toBe(true);
  });

  it('emette gli avvisi operativi per >180 ore straordinario e per titolare EQ', () => {
    const res = calcolaCompensatore(
      makeBaseInput({
        area: AreaCCNL.FUNZIONARIO_EQ,
        posizioneEconomica: 'D1',
        indennitaPosizioneEQ: 800,
        orePerStraordinario: { [TipoStraordinario.DIURNO]: 185 },
      })
    );

    expect(res.avvisi.some((a) => a.includes('180 ore'))).toBe(true);
    expect(res.avvisi.some((a) => a.includes('titolari di EQ'))).toBe(true);
  });
});
