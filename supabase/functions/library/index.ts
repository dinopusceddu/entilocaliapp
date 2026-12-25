import { createClient } from 'npm:@supabase/supabase-js@2.49.8';
import { allowed, visible, type Entry, type Edit, type Decision } from './catalog.ts';
import { archive, binary, connect, env, principal, configure } from './drive.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
});
async function records<T>(table: string): Promise<Record<string, T>> {
  const all: Record<string, T> = Object.create(null);
  for (let start = 0; ; start += 500) {
    const { data, error } = await db
      .from(table)
      .select('id,value')
      .order('id')
      .range(start, start + 499);
    if (error) throw error;
    for (const row of data) all[row.id] = row.value;
    if (data.length < 500) return all;
  }
}
async function sync(actor: string | null) {
  const {data:run,error:lockError}=await db.rpc('fl24_sync',{stage:'begin',scheduled:!actor});
  if(lockError) throw lockError;
  if(!run) return reply({error:'Sincronizzazione in corso'},409);
  let failed=false;
  const started = new Date().toISOString();
  const results: Record<string, string> = {};
  for (const section of ['archive', 'main']) {
    let step="Accesso Drive";
    try {
      const read = await connect();
      step='Catalogo precedente';
      const { data: old, error } = await db
        .from('library_catalog')
        .select('cache')
        .eq('section', section)
        .maybeSingle();
      if (error) throw error;
      step='Lettura documenti';
      const data = section === 'main' ? { items: await principal(read) } : await archive(read, old?.cache);
      step='Salvataggio catalogo';
      const saved = await db.rpc('library_publish', { p_section: section, p_data: data, p_started: started });
      if (saved.error) throw saved.error;
      results[section] = saved.data
        ? data.items.length + ' schede'
        : 'Aggiornamento più recente già disponibile';
    } catch (err) {
      failed=true;
      const msg = err instanceof Error ? err.message : '';
      results[section] =
        /^(Configurazione mancante|Struttura del registro|Accesso Google|Lettura Google|Identificativo|Elenco Drive|Corpus tematici|Nessuna acquisizione|Cartella non)/.test(
          msg,
        )
          ? msg
          : step + ' · ' + (String((err as {code?:string})?.code || (err instanceof Error ? err.name : 'errore')).replace(/[^a-zA-Z0-9_]/g,'').slice(0,20)) + '. Catalogo precedente conservato.';
    }
  }
  const { error } = await db.from('library_events').insert({ action: 'sync', actor, detail: results });
  if (error) throw error;
  const finished=await db.rpc('fl24_sync',{stage:failed?'error':'ok',scheduled:!actor,run_id:run,results});
  if(finished.error)throw finished.error;
  return reply(results);
}
const clean = (value: unknown, max = 500) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({}, 405);
  try {
    const header = req.headers.get('authorization') || '';
    if (!header.startsWith('Bearer ')) return reply({}, 401);
    const input = await req.json();
    const action = input.action;
    if (action === 'sync' || action === 'file') {
      const { data: config, error } = await db
        .from('library_runtime')
        .select('folder,corpus,sheet_index,register_id,job_token,enabled')
        .maybeSingle();
      if (error) throw error;
      if (config) {
        configure(config);
        if (
          action === 'sync' &&
          config.enabled &&
          config.job_token.length >= 32 &&
          header === 'Bearer ' + config.job_token
        )
          return await sync(null);
      }
    }
    const {
      data: { user },
      error: authError,
    } = await db.auth.getUser(header.slice(7));
    if (!user || authError) return reply({}, 401);
    const { data: profile, error: roleError } = await db
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();
    if (roleError || !profile) return reply({}, 403);
    const admin = profile.role?.toUpperCase() === 'ADMIN';
    if (!['list', 'file'].includes(action) && !admin) return reply({}, 403);
    if (action === 'sync') return await sync(user.id);
    const [snapshot, edits, rights] = await Promise.all([
      db.from('library_catalog').select('section,items,refreshed,unmatched'),
      records<Edit>('library_edits'),
      records<Decision>('library_permissions'),
    ]);
    if (snapshot.error) throw snapshot.error;
    const entries: Entry[] = snapshot.data.flatMap((x) => x.items);
    const item = entries.find((x) => x.id === input.id);
    const manage = admin && input.manage === true;
    const authorized = (e: Entry) => e.main || allowed(e, entries, rights);
    if (action === 'list') {
      const items = entries
        .filter((e) => manage || visible(e, edits[e.id] || {}))
        .map((e) => {
          const edit = edits[e.id] || {};
          const { file, version, publisher, ...rest } = e;
          const available = authorized(e);
          return {
            ...rest,
            ...edit,
            description: edit.description || rest.description,
            title: edit.title || rest.title,
            area: edit.area || rest.area,
            available,
            ...(manage
              ? {
                  file,
                  version,
                  publisher,
                  edit,
                  original: e,
                  visible: visible(e, edit),
                  decision: rights['file:' + file],
                  rule: rights['source:' + publisher],
                }
              : {}),
          };
        });
      if (!manage) return reply({ items });
      const { data: events, error } = await db
        .from('library_events')
        .select('*')
        .order('happened', { ascending: false })
        .limit(40);
      if (error) throw error;
      return reply({
        items,
        events,
        sections: snapshot.data.map(({ section, refreshed, unmatched }) => ({
          section,
          refreshed,
          unmatched,
        })),
        configured: !!env('GOOGLE_SERVICE_ACCOUNT_JSON'),
        folder:
          !!(await db.from('library_runtime').select('folder').maybeSingle()).data?.folder ||
          !!env('LIBRARY_FOLDER_ID'),
      });
    }
    if (action === 'permission') {
      const reason = clean(input.reason);
      if (
        !reason ||
        typeof input.allowed !== 'boolean' ||
        !Array.isArray(input.ids) ||
        !input.ids.length ||
        input.ids.length > 500
      )
        return reply({}, 400);
      const batch = new Map();
      for (const id of input.ids) {
        const e = entries.find((x) => x.id === id);
        if (!e || e.main || !e.file || !/^[a-f0-9]{64}$/.test(e.version) || (input.source && !e.publisher))
          return reply({}, 400);
        if (input.versions?.[id] !== e.version) return reply({}, 409);
        const key = input.source ? 'source:' + e.publisher : 'file:' + e.file;
        batch.set(key, {
          id: key,
          actor: user.id,
          updated: new Date().toISOString(),
          value: { reason, allowed: input.allowed, version: e.version },
        });
      }
      const { error } = await db.from('library_permissions').upsert([...batch.values()]);
      if (error) throw error;
      return reply({ ok: true });
    }
    if (!item) return reply({}, 404);
    if (action === 'file') {
      if (!authorized(item) || !((manage && item.main) || visible(item, edits[item.id] || {})))
        return reply({}, 403);
      const { response, target } = await binary(await connect(), item, !!input.preview);
      return new Response(response.body, {
        headers: { ...cors, 'Content-Type': target, 'Content-Disposition': 'attachment' },
      });
    }
    if (action === 'edit') {
      const v = input.edit;
      if (!v || typeof v !== 'object') return reply({}, 400);
      const value: Edit = { hidden: !!v.hidden };
      for (const k of ['title', 'description'] as const)
        if (clean(v[k])) value[k] = clean(v[k], k === 'title' ? 300 : 1500);
      if (item.main) {
        value.category = clean(v.category, 90);
        value.edition = clean(v.edition, 80);
        value.featured = !!v.featured;
        value.position = Number.isSafeInteger(v.position) ? v.position : 999;
        value.published = !!value.description && !!edits[item.id]?.published;
        if (
          v.cover &&
          /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v.cover) &&
          v.cover.length < 130000
        )
          value.cover = v.cover;
      } else if (/^(0[1-9]|1[0-7])$/.test(v.area)) value.area = v.area;
      const { error } = await db
        .from('library_edits')
        .upsert({ id: item.id, value, actor: user.id, updated: new Date().toISOString() });
      if (error) throw error;
      return reply({ ok: true });
    }
    if (action === 'order' && item.main) {
      const ids: string[] = input.ids;
      if (
        !Array.isArray(ids) ||
        ids.length !== entries.filter((e) => e.main).length ||
        new Set(ids).size !== ids.length ||
        !ids.every((id) => entries.some((e) => e.id === id && e.main))
      )
        return reply({}, 409);
      const { error } = await db
        .from('library_edits')
        .upsert(
          ids.map((id, position) => ({
            id,
            actor: user.id,
            updated: new Date().toISOString(),
            value: { ...edits[id], position },
          })),
        );
      if (error) throw error;
      return reply({ ok: true });
    }
    return reply({}, 400);
  } catch (err) {
    return reply(
      {
        message:
          err instanceof Error && err.message.startsWith('Originale indisponibile')
            ? err.message
            : 'Servizio non disponibile. Controllare il catalogo e riprovare.',
      },
      502,
    );
  }
});
