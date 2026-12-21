import { articles, rows, summaries, version, type Entry, type FileMeta } from './catalog.ts';
const drive = 'https://www.googleapis.com/drive/v3/files';
const docs = 'application/vnd.google-apps.';
const types: Record<string, string> = {
  'application/pdf': 'PDF',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PPTX',
  [docs + 'document']: 'PDF',
  [docs + 'spreadsheet']: 'XLSX',
  [docs + 'presentation']: 'PPTX',
};
declare const Deno: { env: { get: (key: string) => string | undefined } };
let settings: Record<string, string> = {};
export function configure(config: Record<string, string>) {
  settings = {
    LIBRARY_FOLDER_ID: config.folder,
    LIBRARY_CORPUS_ID: config.corpus,
    LIBRARY_INDEX_ID: config.sheet_index,
    LIBRARY_REGISTER_ID: config.register_id,
  };
}
export const env = (name: string) => settings[name] || Deno.env.get(name) || '';
function required(name: string) {
  const value = env(name);
  if (!value) throw Error('Configurazione mancante · ' + name);
  return value;
}
function base64(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}
const encode = (value: unknown) => base64(new TextEncoder().encode(JSON.stringify(value)));
export async function connect() {
  const { client_email, private_key } = JSON.parse(required('GOOGLE_SERVICE_ACCOUNT_JSON'));
  const now = Math.floor(Date.now() / 1000),
    aud = 'https://oauth2.googleapis.com/token';
  const jwt =
    encode({ alg: 'RS256', typ: 'JWT' }) +
    '.' +
    encode({
      iss: client_email,
      scope: 'https://www.googleapis.com/auth/drive.readonly',
      aud,
      iat: now,
      exp: now + 3600,
    });
  const key = await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(atob(private_key.replace(/-----.*?-----|\s/g, '')), (c) => c.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(jwt));
  const auth = await fetch(aud, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt + '.' + base64(new Uint8Array(sig)),
    }),
  });
  if (!auth.ok) throw Error('Accesso Google non riuscito');
  const token = (await auth.json()).access_token;
  return async (url: string) => {
    const response = await fetch(url, {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) throw Error('Lettura Google non riuscita · ' + response.status);
    return response;
  };
}
type Read = Awaited<ReturnType<typeof connect>>;
async function list(read: Read, folder: string) {
  if (!/^[\w-]{15,}$/.test(folder)) throw Error('Identificativo cartella non valido');
  const files: FileMeta[] = [];
  let pageToken = '';
  do {
    const query = new URLSearchParams({
      q: "'" + folder + "' in parents and trashed=false",
      fields: 'nextPageToken,incompleteSearch,files(id,name,mimeType,modifiedTime,size,md5Checksum)',
      pageSize: '1000',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (pageToken) query.set('pageToken', pageToken);
    const page = await (await read(drive + '?' + query)).json();
    if (page.incompleteSearch || !Array.isArray(page.files)) throw Error('Elenco Drive incompleto');
    files.push(...page.files);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return files;
}
export async function principal(read: Read) {
  const folder = required('LIBRARY_FOLDER_ID');
  const check = await (
    await read(
      drive + '/' + encodeURIComponent(folder) + '?fields=id,mimeType,trashed&supportsAllDrives=true',
    )
  ).json();
  if (check.trashed || check.mimeType !== docs + 'folder') throw Error('Cartella non disponibile');
  const result: Entry[] = [];
  for (const f of await list(read, folder)) {
    if (!types[f.mimeType]) continue;
    const id = Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(f.id))),
      (n) => n.toString(16).padStart(2, '0'),
    ).join('');
    result.push({
      id: 'doc-' + id,
      main: true,
      title: f.name,
      file: f.id,
      version: version(f),
      date: f.modifiedTime.slice(0, 10),
      acquired: f.modifiedTime,
      format: types[f.mimeType],
      size: f.size || '',
      kind: 'Documento principale',
      description: '',
      author: '',
      area: '',
      publisher: '',
      tags: '',
      reference: '',
      location: '',
      status: '',
      url: '',
    });
  }
  return result;
}
export type Cache = Record<string, { stamp: string; cards: Record<string, string> }>;
export async function archive(read: Read, previous: Cache = {}) {
  const sheet = async (key: string, range: string, fields: string[]) => {
    const url =
      'https://sheets.googleapis.com/v4/spreadsheets/' +
      encodeURIComponent(required(key)) +
      '/values/' +
      encodeURIComponent(range);
    return rows((await (await read(url)).json()).values, fields);
  };
  const [index, log, units, files] = await Promise.all([
    sheet('LIBRARY_INDEX_ID', 'A:Z', ['KB_ID', 'SOURCE_ID', 'TITOLO', 'MACROAREA', 'TIPO_FONTE']),
    sheet('LIBRARY_REGISTER_ID', 'INGESTION_LOG!A:R', [
      'SOURCE_ID',
      'STATO_INGESTIONE',
      'DRIVE_FILE_ID',
      'SHA256_ORIGINALE',
    ]),
    sheet('LIBRARY_REGISTER_ID', 'SOURCE_UNITS!A:Z', [
      'KB_ID',
      'UNIT_STATUS',
      'UNIT_SOURCE_ID',
      'CONTAINER_DRIVE_FILE_ID',
    ]),
    list(read, required('LIBRARY_CORPUS_ID')),
  ]);
  const corpus = files.filter((f) => /^KB_(0[1-9]|1[0-7])_/.test(f.name) && f.mimeType === docs + 'document');
  if (corpus.length !== 17 || new Set(corpus.map((f) => f.name.slice(0, 5))).size !== 17)
    throw Error('Corpus tematici incompleti');
  const cache: Cache = {},
    all: Record<string, string> = {};
  for (let i = 0; i < corpus.length; i += 3)
    await Promise.all(
      corpus.slice(i, i + 3).map(async (f) => {
        const stamp = version(f);
        const cards =
          previous[f.id]?.stamp === stamp
            ? previous[f.id].cards
            : summaries(await (await read(drive + '/' + f.id + '/export?mimeType=text%2Fplain')).text());
        cache[f.id] = { stamp, cards };
        Object.assign(all, cards);
      }),
    );
  const items = articles(index, log, units, all);
  if (!items.length || !items.some((i) => i.description)) throw Error('Nessuna acquisizione verificata');
  const ids = new Set(items.map((a) => a.id));
  return {
    items,
    cache,
    unmatched: index.map((r) => r.KB_ID).filter((id) => /^KB-\d+$/.test(id) && !ids.has(id)),
  };
}
export async function binary(read: Read, item: Entry, preview: boolean) {
  const base = drive + '/' + encodeURIComponent(item.file);
  const meta = async () =>
    await (
      await read(
        base +
          '?fields=parents,mimeType,trashed,modifiedTime,md5Checksum,sha256Checksum&supportsAllDrives=true',
      )
    ).json();
  const check = async () => {
    const f = await meta();
    if (
      f.trashed ||
      !item.version ||
      (item.main
        ? !f.parents?.includes(required('LIBRARY_FOLDER_ID')) || version(f) !== item.version
        : f.mimeType !== 'application/pdf' || f.sha256Checksum?.toLowerCase() !== item.version)
    )
      throw Error('Originale indisponibile o modificato. Aggiornare il catalogo.');
    return f.mimeType as string;
  };
  const mime = await check();
  if (!types[mime]) throw Error('Formato non supportato');
  const native = mime.startsWith(docs);
  const target = native
    ? preview
      ? 'application/pdf'
      : Object.keys(types).find((k) => types[k] === item.format)!
    : mime;
  const response = await read(
    base + (native ? '/export?mimeType=' + encodeURIComponent(target) : '?alt=media&supportsAllDrives=true'),
  );
  if (!item.main) {
    const bytes = await response.arrayBuffer();
    const actual = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('');
    if (actual !== item.version) throw Error('Originale indisponibile o modificato.');
    return { response: new Response(bytes), target };
  }
  await check();
  return { response, target };
}
