export type ImportRow = {
  id: string;
  dataPubblicazione: string;
  quesito: string;
  risposta: string;
  argomenti: string[];
  codiciSecondari: string[];
  flags: string[];
};
export function parseTxt(source: string): ImportRow[];
export function aliases(text: string): string[];
