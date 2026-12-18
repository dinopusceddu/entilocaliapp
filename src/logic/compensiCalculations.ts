// ============================================================
// compensiCalculations.ts
// Logica di calcolo compensi per lavoro straordinario, riposo
// settimanale lavorato, lavoro supplementare e indennità di turno.
//
// Fonte unica tabelle: src/data/ccnl2025_2027Tables.ts
// Decorrenza: esclusivamente dal 1° gennaio 2027 (CCNL 28.10.2026 a regime).
// ============================================================

import {
  CONTRACTUAL_ALLOWANCE_CONSTANTS,
  HISTORICAL_LEVELS_MAP,
  NEW_DIFFERENTIALS_RULES,
  TABELLA_B_STIPENDI_TABELLARI,
  TABELLA_C_INDENNITA_COMPARTO,
  type ContractualArea,
  type HistoricalLevelCode,
  type SpecialSectionKey,
} from '../data/ccnl2025_2027Tables';
import {
  AreaCCNL,
  FaseContrattuale,
  InputCompensatore,
  ModalitaRecuperoStraordinario,
  RetribuzioniBase,
  RigaRiepilogo,
  RisultatoCompensatore,
  SezioneSpeciale,
  TipoOrario,
  TipoStraordinario,
  TipoTurno,
} from '../types/compensiTypes';

// ---------------------------------------------------------------
// 1. PARAMETRI CCNL
// ---------------------------------------------------------------

export const PARAMETRI_CCNL = {
  divisoreOrdinario36h: CONTRACTUAL_ALLOWANCE_CONSTANTS.DIVISORE_ORARIO_36H,
  divisoreOrdinario35h: CONTRACTUAL_ALLOWANCE_CONSTANTS.DIVISORE_ORARIO_35H,

  // Straordinario — Art. 32 CCNL 16.11.2022 (su RBO con 13ª)
  straordDiurno: 0.15,
  straordNotturno: 0.30,
  straordFestivo: 0.30,
  straordFestivoNotturno: 0.50,

  // Lavoro in giorno di riposo settimanale — Art. 26 CCNL 23.02.2026 (su RB senza 13ª)
  riposoSettimanale: 0.50,

  // Lavoro supplementare part-time — Art. 55 CCNL 23.02.2026 (su ROG con 13ª + comparto)
  supplementareEntro25: 0.15,
  supplementareOltre25: 0.25,

  // Indennità di turno — Art. 25 CCNL 23.02.2026 (su RT senza 13ª)
  turnoDiurno: 0.10,
  turnoNotturno: 0.30,
  turnoFestivo: 0.30,
  turnoFestivoNotturno: 0.50,
  turnoFestivoInfrasettimanale: 1.00,
};

// ---------------------------------------------------------------
// 2. MAPPATURA E TABELLE DA UNICA FONTE (CCNL 28.10.2026 — DAL 01.01.2027)
// ---------------------------------------------------------------

const AREA_TO_CONTRACTUAL: Record<AreaCCNL, ContractualArea> = {
  [AreaCCNL.OPERATORE]: 'OPERATORI',
  [AreaCCNL.OPERATORE_ESPERTO]: 'OPERATORI_ESPERTI',
  [AreaCCNL.ISTRUTTORE]: 'ISTRUTTORI',
  [AreaCCNL.FUNZIONARIO_EQ]: 'FUNZIONARI_EQ',
};

const SEZIONE_TO_KEY: Record<SezioneSpeciale, SpecialSectionKey> = {
  [SezioneSpeciale.NESSUNA]: 'NONE',
  [SezioneSpeciale.PERSONALE_EDUCATIVO]: 'EDUCATORI_INSEGNANTI_ART92',
  [SezioneSpeciale.POLIZIA_LOCALE]: 'POLIZIA_LOCALE_COORDINAMENTO_ART96',
  [SezioneSpeciale.ALBI_ORDINI_PROFESSIONALI]: 'ALBI_ORDINI_SANITARI_ART102_106',
  [SezioneSpeciale.SANITARIO_SOCIOSANITARIO]: 'ALBI_ORDINI_SANITARI_ART102_106',
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function buildTabellaPosizioni2027(): Record<AreaCCNL, Record<string, number>> {
  const result: Record<AreaCCNL, Record<string, number>> = {
    [AreaCCNL.OPERATORE]: {},
    [AreaCCNL.OPERATORE_ESPERTO]: {},
    [AreaCCNL.ISTRUTTORE]: {},
    [AreaCCNL.FUNZIONARIO_EQ]: {},
  };

  (Object.keys(AREA_TO_CONTRACTUAL) as AreaCCNL[]).forEach((area) => {
    const contractualArea = AREA_TO_CONTRACTUAL[area];
    const baseMensile2027 = TABELLA_B_STIPENDI_TABELLARI[contractualArea].mensile_dal_2027_01_01;
    Object.values(HISTORICAL_LEVELS_MAP).forEach((hist) => {
      if (hist.area === contractualArea) {
        result[area][hist.code] = round2(baseMensile2027 + hist.monthlyDifferential13m);
      }
    });
  });

  return result;
}

const TABELLA_POSIZIONI_2027 = buildTabellaPosizioni2027();

/**
 * Stipendi tabellari mensili + differenziale storico ex-PEO dal 01.01.2027 (CCNL 28.10.2026).
 * Esportato per la selezione delle posizioni economiche nel form.
 */
export const STIPENDI_TABELLARI: Record<FaseContrattuale, Record<AreaCCNL, Record<string, number>>> = {
  [FaseContrattuale.DAL_GEN_2027]: TABELLA_POSIZIONI_2027,
  [FaseContrattuale.DAL_LUG_2027]: TABELLA_POSIZIONI_2027,
};

export function getMaxDifferenzialiPerArea(area: AreaCCNL): number {
  return NEW_DIFFERENTIALS_RULES[AREA_TO_CONTRACTUAL[area]].maxAllowedCount;
}

export function getValoreAnnuoDifferenziale(area: AreaCCNL, sezione: SezioneSpeciale): number {
  const rules = NEW_DIFFERENTIALS_RULES[AREA_TO_CONTRACTUAL[area]];
  const sectionKey = SEZIONE_TO_KEY[sezione];
  const addon = rules.specialAddonsAnnual13m[sectionKey] ?? 0;
  return rules.baseAnnualAmount13m + addon;
}

export function getIndennitaCompartoMensile(
  area: AreaCCNL,
  fase: FaseContrattuale
): number {
  const row = TABELLA_C_INDENNITA_COMPARTO[AREA_TO_CONTRACTUAL[area]];
  return fase === FaseContrattuale.DAL_LUG_2027
    ? row.mensile_dal_2027_07_01
    : row.mensile_dal_2026_01_01;
}

// ---------------------------------------------------------------
// 3. DIVISORE ORARIO E RETRIBUZIONI BASE
// ---------------------------------------------------------------

/**
 * Divisore orario mensile sui valori tabellari full-time.
 * Anche in part-time (orizzontale, verticale o misto) la tariffa oraria si ricava
 * dividendo gli emolumenti full-time per 156 (o 151,66 per orario 35h).
 */
function calcolaDivisore(tipoOrario: TipoOrario): number {
  return tipoOrario === TipoOrario.ORE_35
    ? PARAMETRI_CCNL.divisoreOrdinario35h
    : PARAMETRI_CCNL.divisoreOrdinario36h;
}

function emptyRetribuzioniBase(divisoreOrario: number): RetribuzioniBase {
  return {
    stipendioTabellare: 0,
    differenzialeStoricoExPeo: 0,
    nuoviDifferenziali: 0,
    differenzialiAcquisiti: 0,
    ria: 0,
    assegnoPersonale: 0,
    indennitaPosizioneEQ: 0,
    indennitaComparto: 0,
    rateo13a: 0,
    retribuzioneMensileBase: 0,
    retribuzioneIndividuale: 0,
    retribuzioneGlobaleDiFatto: 0,
    divisoreOrario,
    rbArt26: 0,
    rbo: 0,
    rog: 0,
    rt: 0,
  };
}

export function calcolaRetribuzioniBase(input: InputCompensatore): RetribuzioniBase {
  const divisoreOrario = calcolaDivisore(input.tipoOrario);
  const contractualArea = AREA_TO_CONTRACTUAL[input.area];
  const histDef = HISTORICAL_LEVELS_MAP[input.posizioneEconomica as HistoricalLevelCode];

  if (!histDef || histDef.area !== contractualArea) {
    return emptyRetribuzioniBase(divisoreOrario);
  }

  const stipendioTabellare = TABELLA_B_STIPENDI_TABELLARI[contractualArea].mensile_dal_2027_01_01;
  const differenzialeStoricoExPeo = histDef.monthlyDifferential13m;

  const valoreAnnuoSingoloDiff = getValoreAnnuoDifferenziale(input.area, input.sezioneSpeciale);
  const nuoviDifferenziali = round2((valoreAnnuoSingoloDiff / 13) * (input.numeroDifferenziali ?? 0));
  const differenzialiAcquisiti = round2(differenzialeStoricoExPeo + nuoviDifferenziali);

  const ria = input.ria ?? 0;
  const apnr = input.assegnoPersonaleNonRiassorbibile ?? 0;
  const apr = input.assegnoPersonaleRiassorbibile ?? 0;
  const indennitaPosizioneEQ =
    input.area === AreaCCNL.FUNZIONARIO_EQ ? (input.indennitaPosizioneEQ ?? 0) : 0;
  const altriAccessori = input.altriCompensiAccessoriMese ?? 0;

  // 1. Retribuzione BASE mensile (Art. 74 c.2 lett. b): Tabellare + Differenziali + APNR + APR
  const retribuzioneMensileBase = round2(
    stipendioTabellare + differenzialiAcquisiti + apnr + apr
  );
  const rateo13a = round2(retribuzioneMensileBase / 12);

  // Base oraria senza 13ª (Riposo settimanale Art. 26 CCNL 23.02.2026)
  const rbArt26 = round2(retribuzioneMensileBase / divisoreOrario);

  // RBO con 13ª (Straordinario Art. 32 CCNL 16.11.2022)
  const rbo = round2((retribuzioneMensileBase + rateo13a) / divisoreOrario);

  // 2. Retribuzione INDIVIDUALE mensile (Art. 74 c.2 lett. c): Base + RIA + Posizione EQ
  const retribuzioneIndividuale = round2(retribuzioneMensileBase + ria + indennitaPosizioneEQ);

  // RT senza 13ª (Indennità di turno Art. 25 CCNL 23.02.2026)
  const rt = round2(retribuzioneIndividuale / divisoreOrario);

  // 3. Retribuzione GLOBALE DI FATTO mensile (Art. 74 c.2 lett. d)
  const rateo13aIndividuale = round2(retribuzioneIndividuale / 12);
  const indennitaComparto = getIndennitaCompartoMensile(input.area, input.faseContrattuale);

  const retribuzioneGlobaleDiFatto = round2(
    retribuzioneIndividuale + rateo13aIndividuale + indennitaComparto + altriAccessori
  );

  // ROG (Lavoro supplementare part-time Art. 55 CCNL 23.02.2026)
  const rog = round2(retribuzioneGlobaleDiFatto / divisoreOrario);

  return {
    stipendioTabellare,
    differenzialeStoricoExPeo,
    nuoviDifferenziali,
    differenzialiAcquisiti,
    ria,
    assegnoPersonale: round2(apnr + apr),
    indennitaPosizioneEQ,
    indennitaComparto,
    rateo13a,
    retribuzioneMensileBase,
    retribuzioneIndividuale,
    retribuzioneGlobaleDiFatto,
    divisoreOrario,
    rbArt26,
    rbo,
    rog,
    rt,
  };
}

// ---------------------------------------------------------------
// 4. CALCOLO STRAORDINARIO E BANCA DELLE ORE
// ---------------------------------------------------------------

const DESCRIZIONI_STRAORDINARIO: Record<
  TipoStraordinario,
  { label: string; normativa: string; maggiorazione: number }
> = {
  [TipoStraordinario.DIURNO]: {
    label: 'Straordinario diurno',
    normativa: 'Art. 32 c.1a CCNL 16.11.2022 / CCNL 28.10.2026',
    maggiorazione: PARAMETRI_CCNL.straordDiurno,
  },
  [TipoStraordinario.NOTTURNO]: {
    label: 'Straordinario notturno',
    normativa: 'Art. 32 c.1b CCNL 16.11.2022 / CCNL 28.10.2026',
    maggiorazione: PARAMETRI_CCNL.straordNotturno,
  },
  [TipoStraordinario.FESTIVO]: {
    label: 'Straordinario festivo',
    normativa: 'Art. 32 c.1c CCNL 16.11.2022 / CCNL 28.10.2026',
    maggiorazione: PARAMETRI_CCNL.straordFestivo,
  },
  [TipoStraordinario.FESTIVO_NOTTURNO]: {
    label: 'Straordinario festivo-notturno',
    normativa: 'Art. 32 c.1d CCNL 16.11.2022 / CCNL 28.10.2026',
    maggiorazione: PARAMETRI_CCNL.straordFestivoNotturno,
  },
};

export function calcolaStraordinario(
  input: InputCompensatore,
  retribuzioni: RetribuzioniBase
): {
  righe: RigaRiepilogo[];
  totaleAccantonatoBancaOre: number;
  oreAccantonateBancaOre: number;
} {
  if (input.tipoOrario === TipoOrario.PART_TIME) {
    return { righe: [], totaleAccantonatoBancaOre: 0, oreAccantonateBancaOre: 0 };
  }

  const righe: RigaRiepilogo[] = [];
  let totaleAccantonatoBancaOre = 0;
  let oreAccantonateBancaOre = 0;

  for (const tipo of Object.values(TipoStraordinario)) {
    const ore = input.orePerStraordinario[tipo] ?? 0;
    if (ore <= 0) continue;

    const { label, normativa, maggiorazione } = DESCRIZIONI_STRAORDINARIO[tipo];

    if (input.modalitaRecuperoStraordinario === ModalitaRecuperoStraordinario.BANCA_ORE) {
      // Art. 33 CCNL 16.11.2022: le maggiorazioni vengono pagate il mese successivo,
      // mentre le ore base vengono accantonate in Banca delle ore.
      const valoreMaggiorazione = round2(retribuzioni.rbo * maggiorazione);
      const totaleMaggiorazionePagata = round2(valoreMaggiorazione * ore);
      const quotaBaseAccantonata = round2(retribuzioni.rbo * ore);

      totaleAccantonatoBancaOre = round2(totaleAccantonatoBancaOre + quotaBaseAccantonata);
      oreAccantonateBancaOre += ore;

      righe.push({
        voce: `${label} → Banca Ore (sola maggiorazione)`,
        riferimentoNormativo: 'Art. 33 CCNL 16.11.2022 (Banca Ore)',
        ore,
        valoreOrario: retribuzioni.rbo,
        maggiorazionePercentuale: maggiorazione,
        totale: totaleMaggiorazionePagata,
        note: `Liquidata la maggiorazione (+${(maggiorazione * 100).toFixed(0)}%). Accantonate ${ore.toFixed(1)} ore base in Banca Ore (valore teorico € ${quotaBaseAccantonata.toFixed(2).replace('.', ',')}).`,
      });
    } else {
      const valoreOrarioMaggiorato = round2(retribuzioni.rbo * (1 + maggiorazione));
      const totale = round2(valoreOrarioMaggiorato * ore);

      righe.push({
        voce: label,
        riferimentoNormativo: normativa,
        ore,
        valoreOrario: retribuzioni.rbo,
        maggiorazionePercentuale: maggiorazione,
        totale,
      });
    }
  }

  return { righe, totaleAccantonatoBancaOre, oreAccantonateBancaOre };
}

// ---------------------------------------------------------------
// 5. CALCOLO RIPOSO SETTIMANALE LAVORATO (Art. 26 CCNL 23.02.2026)
// ---------------------------------------------------------------

export function calcolaRiposoSettimanale(
  input: InputCompensatore,
  retribuzioni: RetribuzioniBase
): RigaRiepilogo[] {
  const ore = input.oreRiposoSettimanale ?? 0;
  if (ore <= 0) return [];

  const maggiorazione = PARAMETRI_CCNL.riposoSettimanale;
  const maggiorazioneOraria = round2(retribuzioni.rbArt26 * maggiorazione);
  const totale = round2(maggiorazioneOraria * ore);

  return [
    {
      voce: 'Lavoro in giorno di riposo settimanale (+50%)',
      riferimentoNormativo: 'Art. 26 CCNL 23.02.2026 / Art. 24 CCNL 21.05.2018',
      ore,
      valoreOrario: retribuzioni.rbArt26,
      maggiorazionePercentuale: maggiorazione,
      totale,
      note: 'Maggiorazione oraria +50% su base senza 13ª, in aggiunta ad almeno 24 ore consecutive di riposo compensativo.',
    },
  ];
}

// ---------------------------------------------------------------
// 6. CALCOLO LAVORO SUPPLEMENTARE (Art. 55 CCNL 23.02.2026)
// ---------------------------------------------------------------

export function calcolaSupplementare(
  input: InputCompensatore,
  retribuzioni: RetribuzioniBase
): RigaRiepilogo[] {
  if (input.tipoOrario !== TipoOrario.PART_TIME) return [];

  const righe: RigaRiepilogo[] = [];

  const oreEntro = input.oreSupplementariEntro25 ?? 0;
  if (oreEntro > 0) {
    const maggiorazione = PARAMETRI_CCNL.supplementareEntro25;
    righe.push({
      voce: 'Ore supplementari entro il 25%',
      riferimentoNormativo: 'Art. 55 CCNL 23.02.2026 / CCNL 28.10.2026',
      ore: oreEntro,
      valoreOrario: retribuzioni.rog,
      maggiorazionePercentuale: maggiorazione,
      totale: round2(round2(retribuzioni.rog * (1 + maggiorazione)) * oreEntro),
    });
  }

  const oreOltre = input.oreSupplementariOltre25 ?? 0;
  if (oreOltre > 0) {
    const maggiorazione = PARAMETRI_CCNL.supplementareOltre25;
    righe.push({
      voce: 'Ore supplementari oltre il 25%',
      riferimentoNormativo: 'Art. 55 CCNL 23.02.2026 / CCNL 28.10.2026',
      ore: oreOltre,
      valoreOrario: retribuzioni.rog,
      maggiorazionePercentuale: maggiorazione,
      totale: round2(round2(retribuzioni.rog * (1 + maggiorazione)) * oreOltre),
    });
  }

  return righe;
}

// ---------------------------------------------------------------
// 7. CALCOLO INDENNITÀ DI TURNO (Art. 25 CCNL 23.02.2026)
// ---------------------------------------------------------------

const DESCRIZIONI_TURNO: Record<TipoTurno, { label: string; maggiorazione: number }> = {
  [TipoTurno.DIURNO]: { label: 'Turno diurno', maggiorazione: PARAMETRI_CCNL.turnoDiurno },
  [TipoTurno.NOTTURNO]: { label: 'Turno notturno', maggiorazione: PARAMETRI_CCNL.turnoNotturno },
  [TipoTurno.FESTIVO]: { label: 'Turno festivo', maggiorazione: PARAMETRI_CCNL.turnoFestivo },
  [TipoTurno.FESTIVO_NOTTURNO]: {
    label: 'Turno festivo-notturno',
    maggiorazione: PARAMETRI_CCNL.turnoFestivoNotturno,
  },
  [TipoTurno.FESTIVO_INFRASETTIMANALE]: {
    label: 'Turno festivo infrasettimanale',
    maggiorazione: PARAMETRI_CCNL.turnoFestivoInfrasettimanale,
  },
};

export function calcolaTurni(
  input: InputCompensatore,
  retribuzioni: RetribuzioniBase
): RigaRiepilogo[] {
  const righe: RigaRiepilogo[] = [];
  const baseOraria = retribuzioni.rt;

  for (const tipo of Object.values(TipoTurno)) {
    const ore = input.orePerTurno[tipo] ?? 0;
    if (ore <= 0) continue;

    const { label, maggiorazione } = DESCRIZIONI_TURNO[tipo];
    const totale = round2(baseOraria * maggiorazione * ore);

    righe.push({
      voce: label,
      riferimentoNormativo: 'Art. 25 CCNL 23.02.2026 / CCNL 28.10.2026',
      ore,
      valoreOrario: baseOraria,
      maggiorazionePercentuale: maggiorazione,
      totale,
    });
  }

  return righe;
}

// ---------------------------------------------------------------
// 8. ENTRY POINT
// ---------------------------------------------------------------

export function calcolaCompensatore(input: InputCompensatore): RisultatoCompensatore {
  const retribuzioniBase = calcolaRetribuzioniBase(input);

  const {
    righe: righeStrordinario,
    totaleAccantonatoBancaOre,
    oreAccantonateBancaOre,
  } = calcolaStraordinario(input, retribuzioniBase);
  const righeRiposoSettimanale = calcolaRiposoSettimanale(input, retribuzioniBase);
  const righeSupplementare = calcolaSupplementare(input, retribuzioniBase);
  const righeTurni = calcolaTurni(input, retribuzioniBase);

  const totaleStrordinario = round2(righeStrordinario.reduce((s, r) => s + r.totale, 0));
  const totaleRiposoSettimanale = round2(
    righeRiposoSettimanale.reduce((s, r) => s + r.totale, 0)
  );
  const totaleSupplementare = round2(righeSupplementare.reduce((s, r) => s + r.totale, 0));
  const totaleTurni = round2(righeTurni.reduce((s, r) => s + r.totale, 0));

  const totaleComplessivo = round2(
    totaleStrordinario + totaleRiposoSettimanale + totaleSupplementare + totaleTurni
  );

  const totaleOreStraordinario = Object.values(input.orePerStraordinario || {}).reduce(
    (sum, v) => sum + (v ?? 0),
    0
  );

  const avvisi: string[] = [];
  if (input.tipoOrario !== TipoOrario.PART_TIME && totaleOreStraordinario > 180) {
    avvisi.push(
      `Attenzione: hai inserito ${totaleOreStraordinario} ore di straordinario. Il limite individuale annuo ordinario è di 180 ore (Art. 14 CCNL 1.4.1999), elevabile solo tramite contrattazione integrativa nei casi eccezionali.`
    );
  }
  if (
    input.area === AreaCCNL.FUNZIONARIO_EQ &&
    (input.indennitaPosizioneEQ ?? 0) > 0 &&
    totaleOreStraordinario > 0
  ) {
    avvisi.push(
      'Nota incarichi di Elevata Qualificazione: per i titolari di EQ il compenso per lavoro straordinario ordinario è assorbito dalla retribuzione di posizione, fatte salve le deroghe di legge (es. consultazioni elettorali o calamità).'
    );
  }
  if ((input.oreRiposoSettimanale ?? 0) > 0) {
    avvisi.push(
      'Riposo settimanale lavorato: in aggiunta alla maggiorazione del 50%, al dipendente spetta il diritto irrinunciabile ad almeno 24 ore consecutive di riposo compensativo (Art. 26 CCNL 23.02.2026).'
    );
  }

  const noteBancaOre =
    input.modalitaRecuperoStraordinario === ModalitaRecuperoStraordinario.BANCA_ORE &&
    oreAccantonateBancaOre > 0
      ? 'Le maggiorazioni percentuali (+15% / +30% / +50%) vengono pagate il mese successivo alla prestazione. Le ore base restano accantonate nella Banca delle ore e vanno fruite come riposo compensativo o richieste a pagamento entro il 31 dicembre dell’anno successivo a quello di maturazione (Art. 33 CCNL 16.11.2022).'
      : undefined;

  return {
    retribuzioniBase,
    righeStrordinario,
    righeRiposoSettimanale,
    righeSupplementare,
    righeTurni,
    totaleStrordinario,
    totaleRiposoSettimanale,
    totaleSupplementare,
    totaleTurni,
    totaleComplessivo,
    totaleAccantonatoBancaOre,
    oreAccantonateBancaOre,
    noteBancaOre,
    avvisi,
  };
}
