// Run with PGlite installed separately. No remote database or credentials.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const { PGlite } = createRequire(process.argv[2] ? resolve(process.argv[2], 'package.json') : import.meta.url)('@electric-sql/pglite');
const db = new PGlite();
const sql = (name) => fs.readFileSync('supabase/migrations/' + name + '.sql', 'utf8');
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema fl24;
    create table fl24.access_requests(id uuid,state text);
    create table fl24.access_delivery_status(request uuid,kind text,status text,retry boolean);
    create table public.pareri_aran_staging(stato text,is_current boolean);
    create function public.fl24_hub_base(text,jsonb) returns jsonb language sql as $$
      select case when current_setting('test.role',true)='ADMIN'
        then '{"userManagement":0,"adminPareri":0,"missing":347}'::jsonb
        else '{"messages":1}'::jsonb end
    $$;
  `);
  await db.exec(sql('20261221090000_library'));
  const regional = sql('20261222100001_fl24_regional');
  await db.exec(regional.slice(regional.indexOf('create table fl24.published('), regional.indexOf('create function fl24.notice(')));
  await db.exec(sql('20270101194106_library_editorial_queue'));

  const doc = { id: 'doc-1', main: true, description: '' };
  const publishCatalog = (started) => db.query("select public.library_publish('main',$1::jsonb,$2::timestamptz)",
    [JSON.stringify({ items: [doc] }), started]);
  const actor = 'd990b880-d099-4b79-92e2-4907ea366929';
  const save = (published) => db.query(`
    insert into public.library_edits(id,value,actor,updated)
    values('doc-1',jsonb_build_object('description','Descrizione editoriale','published',$1::boolean),$2,'2027-01-01')
    on conflict(id) do update set value=excluded.value
  `, [published, actor]);
  await db.exec('set role service_role');
  await publishCatalog('2027-01-01');
  await save(false);
  await publishCatalog('2027-01-02');
  await db.exec('reset role');
  assert.equal((await db.query('select ready from fl24.catalog')).rows[0].ready, false);
  assert.equal((await db.query('select * from fl24.published')).rows.length, 0);
  await db.exec('set role service_role');
  await save(true);
  await db.query("select public.library_order_main(array['doc-1'],$1)", [actor]);
  await db.query("insert into public.library_permissions values('file:test',$1::jsonb,$2,now())", [
    JSON.stringify({ allowed: true, version: 'a'.repeat(64), reason: 'Documento pubblico / istituzionale' }), actor,
  ]);
  await db.exec('reset role');
  const current = await db.query('select c.ready,p.fingerprint=c.fingerprint as recorded from fl24.catalog c left join fl24.published p using(id)');
  assert.deepEqual(current.rows, [{ ready: true, recorded: true }]);
  assert.equal((await db.query("select detail->'value'->>'reason' as reason from public.library_events where action='library_permissions'")).rows[0].reason,
    'Documento pubblico / istituzionale');
  await db.exec("insert into public.pareri_aran_staging values('draft',false),('review',false),('discarded',false)");
  const counts = async () => (await db.query("select public.fl24_hub('counts') as counts")).rows[0].counts;
  await db.exec("set test.role='ADMIN'");
  assert.deepEqual(await counts(), { userManagement: 0, aranDrafts: 1, aranReviews: 1, missing: 347 });
  await db.exec("set role authenticated;set test.role='USER'");
  assert.deepEqual(await counts(), { messages: 1 });
  await assert.rejects(save(true), /permission denied/);
  await assert.rejects(db.query("select public.library_order_main(array['doc-1'],$1)", [actor]), /permission denied/);
  console.log('OK: bozze dopo sync, pubblicazione immediata e catalogo, audit motivazioni, conteggi e privilegi');
} finally {
  await db.close();
}
