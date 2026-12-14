export const stableLetters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export type StableLetter = typeof stableLetters[number];
export const stable2027Catalog: Record<StableLetter, { name: string; basis: string; excluded?: boolean }> = {
  a: { name: 'Quota per il personale al 31 dicembre 2023', basis: 'Enti del comparto · 1° gennaio 2027. €52 annui per destinatario, €104 per ASP e assimilati del CCNQ.', excluded: true },
  b: { name: 'Riparto a favore dei Comuni', basis: 'Comuni destinatari · competenza 2027. Provvedimento ex art. 43 e assegnazione al netto di oneri riflessi e IRAP.', excluded: true },
  c: { name: 'Quota per gli enti non destinatari del riparto', basis: 'Enti non destinatari · 1° luglio 2027. €164,75 annui per destinatario al 31 dicembre 2023.', excluded: true },
  d: { name: 'Stanziamento D.L. 25/2025', basis: 'Enti legittimati dall’art. 14, comma 1-bis, con decorrenza prevista dalla legge. Indicare atto, presupposti e importo stanziato per il 2027.', excluded: true },
  e: { name: 'RIA e assegni ad personam dei cessati', basis: 'Enti con cessazioni nel 2026 · confluenza stabile nel 2027. Valore annuo inclusa la tredicesima.' },
  f: { name: 'Risorse di terzi per personale a tempo indeterminato', basis: 'Enti con finanziamento di terzi per la spesa di personale a tempo indeterminato, inclusa la quota a carico del Fondo · competenza 2027.' },
  g: { name: 'Stanziamento per incremento stabile del personale', basis: 'Enti con aumento stabile della consistenza · competenza 2027. Atto di stanziamento per i maggiori trattamenti economici a carico del Fondo.' },
  h: { name: 'Riduzione stabile dello straordinario', basis: 'Enti con riduzione stabile documentata · competenza 2027. Spostamento a invarianza complessiva, qualificato nella scheda straordinario.' },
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

export interface Stable2027Evidence {
  baseSubject?: number;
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
