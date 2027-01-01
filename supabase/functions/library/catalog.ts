export type Row = Record<string, string>;
export interface FileMeta {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  size?: string;
  md5Checksum?: string;
  parents?: string[];
  trashed?: boolean;
}
export interface Entry {
  id: string;
  main: boolean;
  title: string;
  description: string;
  file: string;
  version: string;
  area: string;
  author: string;
  kind: string;
  date: string;
  acquired: string;
  tags: string;
  reference: string;
  location: string;
  status: string;
  url: string;
  format: string;
  size: string;
  publisher: string;
  individualOnly?: boolean;
}
export type Edit = Partial<Pick<Entry, 'title' | 'description' | 'area'>> & {
  category?: string;
  edition?: string;
  featured?: boolean;
  hidden?: boolean;
  position?: number;
  cover?: string;
  published?: boolean;
};
export type Decision = { allowed: boolean; version: string; reason: string };
export const coverLimitKb = 500;
export const coverLimitBytes = coverLimitKb * 1000;
export const invalidCoverMessage = `Scegli una copertina PNG o JPEG fino a ${coverLimitKb} KB.`;

export function isValidCover(cover: unknown): cover is string {
  const maxEncodedLength = Math.ceil(coverLimitBytes / 3) * 4;
  if (typeof cover !== 'string' || cover.length > maxEncodedLength + 'data:image/jpeg;base64,'.length)
    return false;
  const encoded = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(cover)?.[1];
  if (!encoded) return false;
  const padding = encoded.endsWith('==') ? 2 : Number(encoded.endsWith('='));
  const digits = encoded.length - padding;
  if (digits % 4 === 1 || (padding > 0 && encoded.length % 4 !== 0)) return false;
  return Math.floor((digits * 3) / 4) <= coverLimitBytes;
}

export function rows(matrix: string[][], fields: string[]) {
  const [head, ...data] = matrix;
  if (!head || fields.some((k) => !head.includes(k))) throw Error('Struttura del registro non riconosciuta');
  return data
    .filter((r) => r.some(Boolean))
    .map((r) => Object.fromEntries(head.map((k, i) => [k, (r[i] ?? '').trim()])) as Row);
}
export function summaries(text: string) {
  const result: Record<string, string> = {};
  const parts = text
    .replace(/\r/g, '')
    .split(/^[ \t#*]*(?:(?:SCHEDA(?: FONTE)?|KB_ID)\s*[:—-]?\s*)?(KB-\d{4,})\b[^\n]*$/gim);
  for (let i = 1; i < parts.length; i += 2) {
    const s = parts[i + 1]
      .match(
        /^[ \t#*]*(?:B\.\s*)?sintesi (?:automatica|AI|operativa|redazionale|della fonte|interpretativa)[^:\n]*(?::[ \t]*|\n+)\s*([^\n]+)/im,
      )?.[1]
      ?.trim();
    if (!s || s.length < 45 || /https?:|@|testo originale|fine scheda/i.test(s) || /[A-Z_]{5,}:/.test(s))
      continue;
    const cut = s.slice(0, 499);
    result[parts[i]] =
      s.length <= 500
        ? s
        : cut.slice(0, cut.lastIndexOf('.') > 300 ? cut.lastIndexOf('.') + 1 : cut.lastIndexOf(' ')) +
          (cut.lastIndexOf('.') > 300 ? '' : '…');
  }
  return result;
}
const fileId = (v: string) => v?.match(/(?:\/d\/|[?&]id=|^)([\w-]{15,})(?=[/?&]|$)/)?.[1] || '';
export const version = (f: FileMeta) => f.md5Checksum || f.modifiedTime;
export function articles(index: Row[], log: Row[], units: Row[], summary: Record<string, string>) {
  const byId = new Map(units.filter((u) => u.KB_ID && u.UNIT_STATUS === 'ACQUIRED').map((u) => [u.KB_ID, u]));
  const known = new Set(units.filter((u) => u.UNIT_STATUS !== 'DUPLICATE').map((u) => u.KB_ID));
  const single = new Map(log.filter((r) => r.STATO_INGESTIONE === 'ACQUIRED').map((r) => [r.SOURCE_ID, r]));
  const containers = new Set(units.map((u) => u.CONTAINER_DRIVE_FILE_ID));
  const seen = new Set<string>();
  const out: Entry[] = [];
  for (const r of index) {
    const id = r.KB_ID;
    if (!/^KB-\d+$/.test(id)) continue;
    if (seen.has(id)) throw Error('Identificativo duplicato in indice');
    seen.add(id);
    const fallback = fileId(r.FILE_DRIVE_ORIGINALE);
    const u = byId.get(id),
      l =
        single.get(r.SOURCE_ID) ??
        (fallback && r.SOURCE_ID === 'DRIVE-' + fallback
          ? log.find((x) => x.DRIVE_FILE_ID === fallback && x.STATO_INGESTIONE === 'ACQUIRED')
          : undefined);
    if (u ? u.UNIT_SOURCE_ID !== r.SOURCE_ID : known.has(id) || !l || containers.has(l.DRIVE_FILE_ID))
      continue;
    const origin = u?.CONTAINER_DRIVE_FILE_ID || l?.DRIVE_FILE_ID || '';
    const file = origin && fallback && origin !== fallback ? '' : fileId(origin) || fallback;
    const area = r.MACROAREA.match(/\b(0[1-9]|1[0-7])\b/)?.[1] || '17';
    const url = /^https:\/\/(?![^/]*(?:google\.com|googleusercontent\.com))[^ ]+$/i.test(r.URL_ORIGINALE)
      ? r.URL_ORIGINALE
      : '';
    out.push({
      id,
      main: false,
      title: r.TITOLO,
      description: summary[id] || '',
      file,
      version:
        (u
          ? log.find(
              (x) =>
                x.DRIVE_FILE_ID === file &&
                x.INGESTION_ID === u.CONTAINER_INGESTION_ID &&
                x.STATO_INGESTIONE === 'ACQUIRED',
            )
          : l
        )?.SHA256_ORIGINALE?.toLowerCase() || '',
      individualOnly:
        !!u && units.some((x) => x.CONTAINER_DRIVE_FILE_ID === file && x.UNIT_STATUS !== 'ACQUIRED'),
      area,
      author: r.AUTORE_ENTE,
      kind: r.TIPO_FONTE,
      date: r.DATA_DOCUMENTO,
      acquired: r.DATA_ACQUISIZIONE,
      tags: r.SOTTOARGOMENTI,
      reference: [r.CCNL_RIFERIMENTO, r.ARTICOLI_CCNL, r.NORME_RICHIAMATE].filter(Boolean).join(' · '),
      location: u?.SEGMENT_LOCATION || '',
      status: r.STATO_TEMPORALE,
      url,
      format: 'PDF',
      size: '',
      publisher: r.AUTORE_ENTE,
    });
  }
  return out;
}
export function allowed(e: Entry, entries: Entry[], decisions: Record<string, Decision>) {
  if (!e.file || !/^[a-f0-9]{64}$/.test(e.version)) return false;
  const d = decisions['file:' + e.file];
  if (d) return d.allowed && d.version === e.version;
  return entries
    .filter((a) => a.file === e.file)
    .every((a) => !a.individualOnly && !!a.publisher && decisions['source:' + a.publisher]?.allowed === true);
}
export function visible(e: Entry, edit: Edit) {
  return !edit.hidden && !!(edit.description || e.description).trim() && (!e.main || !!edit.published);
}
export function mainPublication(edit: Edit, previous: Edit | undefined, requested: unknown): boolean | null {
  const described = !!edit.description?.trim();
  if (requested === true && (!described || edit.hidden)) return null;
  return described && (requested === true || previous?.published === true);
}
export function pageNumber(location: string) {
  return Number(location.match(/(?:^|\b(?:pag(?:ine|ina|g)?|pp?|pagg)\.?\s*)(\d+)\b/i)?.[1]) || 1;
}
