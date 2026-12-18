// Run with PGlite installed separately. No remote database or credentials.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const { PGlite } = createRequire(process.argv[2] + '/package.json')('@electric-sql/pglite');
const db = new PGlite();
const sql = (name) => fs.readFileSync('supabase/migrations/' + name + '.sql', 'utf8');
try {
  await db.exec(
    "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create function auth.uid() returns uuid language sql as $$select null::uuid$$;create function public.get_my_role() returns text language sql as $$select current_setting('test.role',true)$$;",
  );
  await db.exec(sql('20260415120000_create_pareri_aran_staging'));
  await db.exec(sql('20261216130000_aran_editorial').split('create function public.aran_worker_ok')[0]);
  for (const name of [
    '130100_aran_baseline',
    '130200_aran_catalog',
    '130300_aran_fingerprint',
    '130400_aran_compare',
    '130500_aran_alias_guard',
  ])
    await db.exec(sql('20261216' + name));
  await db.exec("set role authenticated;set test.role='ADMIN';");
  const first = JSON.parse(fs.readFileSync('src/data/normativa/aran.pareri.json')).find(
    (p) => p.id === '37131',
  );
  const stage = async (item) =>
    (await db.query('select public.aran_stage($1::jsonb) as result', [JSON.stringify(item)])).rows[0].result;
  assert.equal(await stage(first), 'unchanged');
  const item = {
    id: '39695',
    quesito: 'Q?',
    risposta: 'A',
    dataPubblicazione: '15 Dicembre 2026',
    argomenti: ['Test'],
    codiciSecondari: [],
  };
  assert.equal(await stage(item), 'new');
  assert.equal(await stage(item), 'unchanged');
  const decide = async (v, action, doc = item) =>
    db.query(
      'select public.aran_decide(record_id,updated_at,$1,$2::jsonb) from public.pareri_aran_staging where version_no=$3',
      [
        action,
        JSON.stringify({ ...doc, note: 'riservata', links: {}, articoliCollegati: ['ccnl-16112022-art-84'] }),
        v,
      ],
    );
  const visible = async () => (await db.query('select document from public.aran_public')).rows;
  assert.equal((await visible()).length, 0);
  await assert.rejects(decide(1, 'publish', { ...item, codiciSecondari: ['CFL72'] }), /ambiguo/);
  assert.equal((await visible()).length, 0);
  await decide(1, 'publish');
  assert.equal((await visible()).length, 1);
  assert.ok(!JSON.stringify(await visible()).includes('riservata'));
  const second = { ...item, risposta: 'B' };
  assert.equal(await stage(second), 'changed');
  await assert.rejects(decide(2, 'publish', { ...item, risposta: '' }));
  assert.equal((await visible())[0].document.risposta, 'A');
  await decide(2, 'publish', second);
  assert.equal((await visible())[0].document.risposta, 'B');
  await decide(1, 'restore');
  assert.equal((await visible())[0].document.risposta, 'A');
  await db.exec("set test.role='USER'");
  assert.equal((await db.query('select * from public.pareri_aran_staging')).rows.length, 0);
  await assert.rejects(stage(item));
  await db.exec('reset role;set role anon');
  assert.equal((await visible()).length, 1);
  await assert.rejects(db.query('select * from public.pareri_aran_staging'));
  console.log(
    'OK: baseline, deduplica, versioni, pubblicazione, errore atomico, ripristino, accesso utente e anonimo',
  );
} finally {
  await db.close();
}
