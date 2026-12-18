export const stableLetters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export type StableLetter = typeof stableLetters[number];
export const stable2027Catalog: Record<
  StableLetter,
  { name: string; shortRef: string; reference: string; basis: string; limitReference: string; excluded?: boolean }
> = {
  a: {
    name: 'Quota per il personale al 31 dicembre 2023',
    shortRef: 'Art. 37, c. 3, lett. a), CCNL 28.10.2026',
    reference:
      'Art. 37, comma 3, lett. a) e comma 5, CCNL 28.10.2026 · ASP/assimilati: art. 4, c. 1, 7° alinea, CCNQ 28.10.2025',
    basis: 'Enti del comparto · 1° gennaio 2027. €52 annui per destinatario, €104 per ASP e assimilati del CCNQ.',
    limitReference: 'Esclusa dal limite art. 23, c. 2, D.Lgs. 75/2017 ai sensi dell’art. 37, c. 5, CCNL 28.10.2026.',
    excluded: true,
  },
  b: {
    name: 'Riparto a favore dei Comuni',
    shortRef: 'Art. 37, c. 3, lett. b) e art. 43, CCNL 28.10.2026',
    reference: 'Art. 37, comma 3, lett. b), comma 5 e art. 43, CCNL 28.10.2026 · Art. 1, c. 674, L. 199/2025',
    basis: 'Comuni destinatari · competenza 2027. Provvedimento ex art. 43 e assegnazione al netto di oneri riflessi e IRAP.',
    limitReference: 'Esclusa dal limite art. 23, c. 2 ai sensi dell’art. 1, c. 674, L. 199/2025 e dell’art. 37, c. 5, CCNL 28.10.2026.',
    excluded: true,
  },
  c: {
    name: 'Quota per gli enti non destinatari del riparto',
    shortRef: 'Art. 37, c. 3, lett. c), CCNL 28.10.2026',
    reference: 'Art. 37, comma 3, lett. c) e comma 5, CCNL 28.10.2026 · Enti non destinatari art. 1, c. 674, L. 199/2025',
    basis: 'Enti non destinatari · 1° luglio 2027. €164,75 annui per destinatario al 31 dicembre 2023.',
    limitReference: 'Esclusa dal limite art. 23, c. 2, D.Lgs. 75/2017 ai sensi dell’art. 37, c. 5, CCNL 28.10.2026.',
    excluded: true,
  },
  d: {
    name: 'Stanziamento D.L. 25/2025',
    shortRef: 'Art. 37, c. 3, lett. d), CCNL 28.10.2026 · Art. 14, c. 1-bis, D.L. 25/2025',
    reference: 'Art. 37, comma 3, lett. d) e comma 5, CCNL 28.10.2026 · Art. 14, comma 1-bis, D.L. 25/2025 (conv. L. 69/2025)',
    basis: 'Enti legittimati dall’art. 14, comma 1-bis, con decorrenza prevista dalla legge. Indicare atto, presupposti e importo stanziato per il 2027.',
    limitReference: 'Esclusa espressamente dal limite art. 23, c. 2 ex art. 14, c. 1-bis, D.L. 25/2025 e art. 37, c. 5, CCNL 28.10.2026.',
    excluded: true,
  },
  e: {
    name: 'RIA e assegni ad personam dei cessati',
    shortRef: 'Art. 37, c. 3, lett. e), CCNL 28.10.2026',
    reference: 'Art. 37, comma 3, lett. e), CCNL 28.10.2026',
    basis: 'Enti con cessazioni nel 2026 · confluenza stabile nel 2027. Valore annuo inclusa la tredicesima.',
    limitReference: 'Inclusa nel limite art. 23, c. 2, D.Lgs. 75/2017 (non rientra tra le esclusioni dell’art. 37, c. 5, CCNL 28.10.2026).',
  },
  f: {
    name: 'Risorse di terzi per personale a tempo indeterminato',
    shortRef: 'Art. 37, c. 3, lett. f), CCNL 28.10.2026',
    reference: 'Art. 37, comma 3, lett. f), CCNL 28.10.2026',
    basis: 'Enti con finanziamento di terzi per la spesa di personale a tempo indeterminato, inclusa la quota a carico del Fondo · competenza 2027.',
    limitReference: 'Inclusa / Esclusa: esclusa solo se ricorrono tutti i requisiti dell’eterofinanziamento (Corte dei conti, Sez. Autonomie, nn. 20/2017 e 23/2017; Sez. Liguria, n. 71/2026/PAR).',
  },
  g: {
    name: 'Stanziamento per incremento stabile del personale',
    shortRef: 'Art. 37, c. 3, lett. g), CCNL 28.10.2026',
    reference: 'Art. 37, comma 3, lett. g), CCNL 28.10.2026',
    basis: 'Enti con aumento stabile della consistenza · competenza 2027. Atto di stanziamento per i maggiori trattamenti economici a carico del Fondo.',
    limitReference: 'Inclusa nel limite art. 23, c. 2, D.Lgs. 75/2017 (salvo adeguamento del tetto ex art. 33, D.L. 34/2019).',
  },
  h: {
    name: 'Riduzione stabile dello straordinario',
    shortRef: 'Art. 37, c. 3, lett. h), CCNL 28.10.2026',
    reference: 'Art. 37, comma 3, lett. h), CCNL 28.10.2026',
    basis: 'Enti con riduzione stabile documentata · competenza 2027. Spostamento a invarianza complessiva, qualificato nella scheda straordinario.',
    limitReference: 'Inclusa nel limite art. 23, c. 2 complessivo (spostamento compensativo a invarianza tra Fondo straordinario e parte stabile).',
  },
};

export const stable2027FadKeys = {
  d: 'st_incrementoDL25_2025',
  e: 'st_art79c1_art4c2_art67c2c_integrazioneRIA',
  g: 'st_art79c1c_incrementoStabileConsistenzaPers',
} as const;

export interface Stable2027RowEvidence {
  amount?: number;
  source?: string;
  included?: number;
  confirmed?: boolean;
  absent?: boolean;
  treatment?: 'subject' | 'excluded';
  exclusionVerified?: boolean; exclusionSource?: string;
}

export interface Stable2027Cessation {
  id: string;
  reference?: string;
  year?: number;
  ria?: number;
  personal?: number;
  thirteenth?: number;
}

export const stable2027ExcludedItems = [
  {
    key: 'incr8320',
    label: 'Incremento € 83,20/unità (pers. 31.12.2015)',
    reference: 'Art. 67, c. 2, lett. a), CCNL 21.05.2018 · Art. 79, c. 1, CCNL 16.11.2022',
  },
  {
    key: 'diff2018',
    label: 'Incrementi stipendiali differenziali 2018',
    reference: 'Art. 67, c. 2, lett. b), CCNL 21.05.2018 · Art. 79, c. 1, CCNL 16.11.2022',
  },
  {
    key: 'incr8450',
    label: 'Incremento € 84,50/unità (pers. 31.12.2018)',
    reference: 'Art. 79, c. 1, lett. b), CCNL 16.11.2022',
  },
  {
    key: 'diff2022',
    label: 'Differenziali stipendiali 2022',
    reference: 'Art. 79, c. 1, lett. d), CCNL 16.11.2022',
  },
  {
    key: 'diffB3D3',
    label: 'Differenziali stipendiali posizioni B3 e D3',
    reference: 'Art. 79, c. 1-bis, CCNL 16.11.2022',
  },
  {
    key: 'incr014Ms2021',
    label: 'Incremento stabile 0,14% Monte Salari 2021',
    reference: 'Art. 58, c. 1 e c. 4, CCNL 23.02.2026',
  },
  {
    key: 'dl25UpTo2026',
    label: 'Incremento Decreto PA definito fino al 2026',
    reference: 'Art. 14, c. 1-bis, D.L. 25/2025 (alimenta lo spazio già utilizzato per la verifica residua 2027)',
  },
  {
    key: 'otherExcluded',
    label: 'Altre voci stabili 2026 escluse dal limite',
    reference: 'Altre risorse stabili escluse ex lege o CCNL dal limite Art. 23, c. 2',
  },
] as const;

export type Stable2027ExcludedItemKey = typeof stable2027ExcludedItems[number]['key'];

export type Stable2027ExcludedBreakdown = Partial<Record<Stable2027ExcludedItemKey, number>> & {
  otherNote?: string;
};

export interface Stable2027Evidence {
  baseSubject?: number;
  baseExcludedBreakdown?: Stable2027ExcludedBreakdown;
  baseSource?: string;
  census?: number;
  censusSource?: string;
  assimilated?: boolean;
  assimilationSource?: string;
  ripartoStatus?: 'recipient' | 'nonRecipient' | 'pending';
  ripartoSource?: string;
  rows?: Partial<Record<Exclude<StableLetter, 'h'>, Stable2027RowEvidence>>;
  cessations?: Stable2027Cessation[];
}
