import type { Edit, Entry, Decision } from '../../supabase/functions/library/catalog';
import { invalidCoverMessage } from '../../supabase/functions/library/catalog';
export {
  coverLimitBytes,
  coverLimitKb,
  invalidCoverMessage,
  pageNumber,
} from '../../supabase/functions/library/catalog';
export type { Edit };
export type Card = Entry &
  Edit & {
    available: boolean;
    visible?: boolean;
    original?: Entry;
    edit?: Edit;
    decision?: Decision;
    rule?: Decision;
  };
export interface Catalog {
  items: Card[];
  events?: { id: string; action: string; detail: Record<string, unknown>; happened: string }[];
  sections?: { section: string; refreshed: string; unmatched: string[] }[];
  configured?: boolean;
  folder?: boolean;
}
export const areas = [
  'Relazioni sindacali e partecipazione',
  'Contrattazione integrativa e CCDI',
  'Ordinamento professionale e mansioni',
  'Progressioni e sviluppo professionale',
  'Rapporto di lavoro, reclutamento e mobilità',
  'Orario, turni, reperibilità e straordinario',
  'Ferie, permessi, assenze e congedi',
  'Trattamento economico',
  'Costituzione, incrementi e limiti del Fondo',
  'Utilizzo del Fondo, performance e premi',
  'Indennità e compensi',
  'Elevate Qualificazioni',
  'Polizia Locale',
  'Personale educativo, scolastico e sezioni speciali',
  'Lavoro agile, welfare e previdenza',
  'Disciplina, responsabilità e cessazione',
  'Questioni trasversali',
];
export const code = (i: number) => String(i + 1).padStart(2, '0');
export const areaName = (key: string) => areas[Number(key) - 1] || '';
export const date = (v: string) => v?.slice(0, 10).replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$3/$2/$1');
export const ordered = (a: Card, b: Card) =>
  (a.position ?? 999) - (b.position ?? 999) || a.title.localeCompare(b.title, 'it');
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
export function score(item: Card, q: string) {
  const heading = normalize(item.title);
  const body = normalize(
    [
      item.description,
      item.tags,
      item.author,
      item.reference,
      item.kind,
      areaName(item.area),
      item.category,
      item.edition,
      item.date,
    ].join(' '),
  );
  return normalize(q)
    .trim()
    .split(/\s+/)
    .reduce((s, w) => s * (heading.includes(w) ? 2 : body.includes(w) ? 1 : 0), 1);
}
export const topics = [
  [
    'Costituzione del Fondo risorse decentrate',
    '09',
    'Confrontare le risorse stabili e variabili con la determinazione di costituzione e con il prospetto delle decurtazioni.',
    'costituzione|risorse stabili|fondo decentrato',
  ],
  [
    'Limite del trattamento accessorio',
    '09',
    'Ricostruire il perimetro del limite storico e controllare le componenti già comprese nel totale dell’ente.',
    'limite|tetto|art[.]? 23',
  ],
  [
    'Incremento del Fondo mediante Decreto PA',
    '09',
    'Verificare base di calcolo, sostenibilità e quota effettivamente stanziata dall’ente.',
    'decreto pa|25/2025|48%',
  ],
  [
    'Differenziali stipendiali',
    '04',
    'Distinguere il costo dei differenziali già attribuiti dalle risorse destinate alle nuove progressioni.',
    'differenzial|progression',
  ],
  [
    'Indennità di turno',
    '06',
    'Confrontare l’organizzazione del servizio con i turni effettivamente prestati e le relative fasce orarie.',
    'turnazion|turni|turno',
  ],
];
export async function call<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  const { supabase } = await import('../services/supabase');
  const { data, error } = await supabase.functions.invoke('library', { body: { action, ...params } });
  if (error?.context?.status === 422 && action === 'edit') throw new Error(invalidCoverMessage);
  if (error)
    throw new Error(
      error.context?.status === 403
        ? 'Operazione non autorizzata.'
        : error.context?.status === 409
          ? 'La revisione è cambiata. Aggiorna il catalogo.'
          : 'Servizio non disponibile. Aggiorna il catalogo e riprova.',
    );
  return data as T;
}
export async function getFile(id: string, manage: boolean, preview: boolean) {
  const { supabase } = await import('../services/supabase');
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw Error('Accedi nuovamente per aprire il file.');
  const res = await fetch(import.meta.env.VITE_SUPABASE_URL + '/functions/v1/library', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + data.session.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'file', id, manage, preview }),
  });
  if (!res.ok)
    throw Error(
      res.status === 403
        ? 'Download non autorizzato.'
        : 'Originale non disponibile o modificato. Aggiorna il catalogo.',
    );
  return res.blob();
}
export async function extractPreview(blob: Blob, format: string) {
  const arrayBuffer = await blob.arrayBuffer();
  if (format === 'DOCX')
    return (await (await import('mammoth')).extractRawText({ arrayBuffer })).value.slice(0, 20000);
  if (format === 'XLSX') {
    const x = await import('xlsx');
    const book = x.read(arrayBuffer, { sheetRows: 40 });
    return book.SheetNames.map((k) => k + '\n' + x.utils.sheet_to_csv(book.Sheets[k]))
      .join('\n')
      .slice(0, 20000);
  }
  const zip = await (await import('jszip')).default.loadAsync(arrayBuffer);
  const slides = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    .sort((a, b) => a.localeCompare(b, 'it', { numeric: true }));
  return (
    await Promise.all(
      slides.slice(0, 20).map(async (k) => {
        const xml = new DOMParser().parseFromString(await zip.files[k].async('string'), 'application/xml');
        return Array.from(xml.getElementsByTagName('a:t'), (n) => n.textContent).join(' ');
      }),
    )
  ).join('\n\n');
}

export function originalIssue(i: Card) {
  if (!i.file) return 'Collegamento al PDF assente o discordante tra indice e registro.';
  if (!i.version) return 'Impronta del PDF assente nel registro o acquisizione non associata.';
  if (!/^[a-f0-9]{64}$/.test(i.version)) return 'Impronta del PDF incompleta o non valida nel registro.';
  return '';
}
export function uniquePdfs(cards: Card[]) {
  const files = new Map<string, Card>();
  for (const i of cards) if (!i.main && !originalIssue(i) && !files.has(i.file)) files.set(i.file,i);
  return [...files.values()];
}
