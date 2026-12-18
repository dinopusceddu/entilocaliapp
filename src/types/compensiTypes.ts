// ============================================================
// compensiTypes.ts
// Tipi per il Calcolatore Straordinari, Riposo Settimanale e Turni
// Riferimenti normativi:
//   - CCNL Funzioni Locali 28.10.2026 (decorrenza dal 01.01.2027)
//   - CCNL Funzioni Locali 23.02.2026 (Artt. 25, 26, 55)
//   - CCNL Funzioni Locali 16.11.2022 (Artt. 32, 33, 73, 74)
// ============================================================

/**
 * Decorrenza contrattuale dal 1° gennaio 2027 (CCNL 28.10.2026 a regime).
 * - DAL_GEN_2027: Dal 01.01.2027 al 30.06.2027 (tabellare a regime 2027 + comparto 2026)
 * - DAL_LUG_2027: Dal 01.07.2027 (tabellare a regime 2027 + comparto incrementato Tabella C)
 */
export enum FaseContrattuale {
  DAL_GEN_2027 = 'DAL_GEN_2027',
  DAL_LUG_2027 = 'DAL_LUG_2027',
}

/**
 * Sezioni speciali del CCNL che prevedono maggiorazioni sui differenziali.
 */
export enum SezioneSpeciale {
  NESSUNA = 'NESSUNA',
  PERSONALE_EDUCATIVO = 'PERSONALE_EDUCATIVO',
  POLIZIA_LOCALE = 'POLIZIA_LOCALE',
  ALBI_ORDINI_PROFESSIONALI = 'ALBI_ORDINI_PROFESSIONALI',
  SANITARIO_SOCIOSANITARIO = 'SANITARIO_SOCIOSANITARIO',
}

/**
 * Area contrattuale di appartenenza del dipendente.
 */
export enum AreaCCNL {
  OPERATORE = 'OPERATORE',
  OPERATORE_ESPERTO = 'OPERATORE_ESPERTO',
  ISTRUTTORE = 'ISTRUTTORE',
  FUNZIONARIO_EQ = 'FUNZIONARIO_EQ',
}

/**
 * Orario contrattuale settimanale.
 */
export enum TipoOrario {
  ORE_36 = 'ORE_36',
  ORE_35 = 'ORE_35',
  PART_TIME = 'PART_TIME',
}

/**
 * Tipologia di part-time per il calcolo delle ore supplementari.
 */
export enum TipoPartTime {
  ORIZZONTALE = 'ORIZZONTALE',
  VERTICALE = 'VERTICALE',
  MISTO = 'MISTO',
}

/**
 * Tipologia di lavoro straordinario (Art. 32 CCNL 16.11.2022).
 * Percentuali su RBO (Retribuzione Oraria Base con rateo 13ª):
 * - Diurno: +15%
 * - Notturno: +30%
 * - Festivo: +30%
 * - Festivo-Notturno: +50%
 */
export enum TipoStraordinario {
  DIURNO = 'DIURNO',
  NOTTURNO = 'NOTTURNO',
  FESTIVO = 'FESTIVO',
  FESTIVO_NOTTURNO = 'FESTIVO_NOTTURNO',
}

/**
 * Tipologia di turno (Art. 25 CCNL 23.02.2026 / Art. 30 CCNL 16.11.2022).
 * Percentuali su RT (Retribuzione Oraria di Turno, senza 13ª):
 * - Diurno: +10%
 * - Notturno: +30%
 * - Festivo: +30%
 * - Festivo-Notturno: +50%
 * - Festivo Infrasettimanale: +100% per giornata intera (0:00-23:59)
 */
export enum TipoTurno {
  DIURNO = 'DIURNO',
  NOTTURNO = 'NOTTURNO',
  FESTIVO = 'FESTIVO',
  FESTIVO_NOTTURNO = 'FESTIVO_NOTTURNO',
  FESTIVO_INFRASETTIMANALE = 'FESTIVO_INFRASETTIMANALE',
}

/**
 * Indica se lo straordinario viene liquidato interamente in busta paga
 * o conferito alla banca delle ore (Art. 33 CCNL 16.11.2022).
 */
export enum ModalitaRecuperoStraordinario {
  PAGAMENTO = 'PAGAMENTO',
  BANCA_ORE = 'BANCA_ORE',
}

// ---------------------------------------------------------------
// Interfacce di Input
// ---------------------------------------------------------------

export interface OrePerTipoStraordinario {
  [TipoStraordinario.DIURNO]?: number;
  [TipoStraordinario.NOTTURNO]?: number;
  [TipoStraordinario.FESTIVO]?: number;
  [TipoStraordinario.FESTIVO_NOTTURNO]?: number;
}

export interface OrePerTipoTurno {
  [TipoTurno.DIURNO]?: number;
  [TipoTurno.NOTTURNO]?: number;
  [TipoTurno.FESTIVO]?: number;
  [TipoTurno.FESTIVO_NOTTURNO]?: number;
  [TipoTurno.FESTIVO_INFRASETTIMANALE]?: number;
}

/**
 * Tutti i dati di input necessari per il calcolo dei compensi 2027+.
 */
export interface InputCompensatore {
  // Contesto temporale (dal 01.01.2027)
  annoRiferimento?: number;
  meseRiferimento?: number;
  faseContrattuale: FaseContrattuale;

  // Profilo professionale
  area: AreaCCNL;
  posizioneEconomica: string;       // Es. "A1".."D7"
  sezioneSpeciale: SezioneSpeciale;
  numeroDifferenziali: number;      // Nuovi differenziali post-2022

  // Voci retributive aggiuntive (Art. 74 CCNL 16.11.2022)
  ria?: number;
  assegnoPersonaleNonRiassorbibile?: number;
  assegnoPersonaleRiassorbibile?: number;
  indennitaPosizioneEQ?: number;    // Mensile lordo (solo Funzionari/EQ)
  altriCompensiAccessoriMese?: number; // Solo per calcolo ROG (Supplementare)

  // Orario di lavoro
  tipoOrario: TipoOrario;
  percentualePartTime?: number;     // 1-99, solo se PART_TIME
  tipoPartTime?: TipoPartTime;      // Solo se PART_TIME

  // Straordinario (solo full-time)
  orePerStraordinario: OrePerTipoStraordinario;
  modalitaRecuperoStraordinario: ModalitaRecuperoStraordinario;

  // Lavoro in giorno di riposo settimanale (Art. 26 CCNL 23.02.2026)
  oreRiposoSettimanale?: number;

  // Supplementare (solo per part-time, Art. 55 CCNL 23.02.2026)
  oreSupplementariEntro25?: number;
  oreSupplementariOltre25?: number;

  // Turni (Art. 25 CCNL 23.02.2026)
  orePerTurno: OrePerTipoTurno;
}

// ---------------------------------------------------------------
// Interfacce di Output
// ---------------------------------------------------------------

export interface RigaRiepilogo {
  voce: string;
  riferimentoNormativo: string;
  ore: number;
  valoreOrario: number;
  maggiorazionePercentuale: number;
  totale: number;
  note?: string;
}

export interface RetribuzioniBase {
  stipendioTabellare: number;         // Tabellare mensile dell'Area dal 01.01.2027
  differenzialeStoricoExPeo: number;  // Differenziale storico ex PEO (A1..D7)
  nuoviDifferenziali: number;         // Quota mensile nuovi differenziali + sezione speciale
  differenzialiAcquisiti: number;     // differenzialeStoricoExPeo + nuoviDifferenziali
  ria: number;
  assegnoPersonale: number;           // APNR + APR
  indennitaPosizioneEQ: number;
  indennitaComparto: number;          // Tabella C (pre o post 01.07.2027)

  rateo13a: number;                   // Retribuzione Base / 12

  retribuzioneMensileBase: number;     // Art. 74 c.2 lett. b
  retribuzioneIndividuale: number;     // Art. 74 c.2 lett. c
  retribuzioneGlobaleDiFatto: number;  // Art. 74 c.2 lett. d

  divisoreOrario: number;             // 156 (36h e PT) o 151.66 (35h)
  rbArt26: number;                    // Base oraria senza 13ª (Riposo settimanale Art. 26)
  rbo: number;                        // Base oraria con 13ª (Straordinario Art. 32)
  rog: number;                        // Globale oraria (Supplementare Art. 55)
  rt: number;                         // Individuale oraria senza 13ª (Turni Art. 25)
}

export interface RisultatoCompensatore {
  retribuzioniBase: RetribuzioniBase;

  righeStrordinario: RigaRiepilogo[];
  righeRiposoSettimanale: RigaRiepilogo[];
  righeSupplementare: RigaRiepilogo[];
  righeTurni: RigaRiepilogo[];

  totaleStrordinario: number;
  totaleRiposoSettimanale: number;
  totaleSupplementare: number;
  totaleTurni: number;
  totaleComplessivo: number;

  totaleAccantonatoBancaOre: number;
  oreAccantonateBancaOre: number;
  noteBancaOre?: string;
  avvisi: string[];
}
