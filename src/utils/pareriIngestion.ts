import { parseTxt, type ImportRow } from './aranTxt.mjs';
import { citazioniCcnl } from './rinviiCcnl.mjs';
import { articles, suggestions, norm } from '../pages/normativa/aranArchive';

export type Candidate = ImportRow & { urlFonte?: string };
export type Version = {
  record_id: string;
  aran_id: string;
  stato: string;
  version_no: number;
  updated_at: string;
  quesito: string;
  risposta: string;
  codici_secondari: string[];
  data_pubblicazione: string;
  url_fonte?: string;
  argomenti: string[];
  qa_flags: string[];
  note_admin?: string;
  articoli_collegati: string[];
  schede_collegate: string[];
  is_current: boolean;
  supersedes_record_id?: string | null;
  reviewed_links?: Record<string, string>;
  source_data?: Candidate;
};

export function parsePareriTxt(text: string): Candidate[] {
  return parseTxt(text).map((row) => ({
    ...row,
    urlFonte: /^\d+$/.test(row.id) ? 'https://www.aranagenzia.it/?p=' + row.id : undefined,
  }));
}
export function suggestCorrelations(text: string, tags: string[]) {
  const cited = citazioniCcnl(text, new Set(articles.keys()));
  return { cited, guide: suggestions(text, tags) };
}
export function preview(
  row: Candidate,
  versions: Version[],
  published?: {
    quesito: string;
    risposta: string;
    argomenti: string[];
    dataPubblicazione: string;
    codiciSecondari?: string[];
  },
) {
  const last = versions.filter((v) => v.aran_id === row.id).sort((a, b) => b.version_no - a.version_no)[0];
  const old = last?.source_data || published;
  const key = (p: typeof published) =>
    p &&
    [p.quesito, p.risposta, p.dataPubblicazione, ...p.argomenti, ...(p.codiciSecondari || [])]
      .join('|')
      .toLowerCase()
      .replace(/\s/g, '');
  if (old && key(old) === key(row)) return 'Invariato';
  return last || old ? 'Modificato' : 'Nuovo';
}
export function aliasConflicts(
  id: string,
  codes: string[],
  entries: { id: string; codiciSecondari?: string[] }[],
) {
  const keys = codes.map(norm);
  return entries
    .filter((p) => p.id !== id && [p.id, ...(p.codiciSecondari || [])].some((c) => keys.includes(norm(c))))
    .map((p) => p.id);
}
