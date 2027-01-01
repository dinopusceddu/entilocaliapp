// Run with PGlite installed separately. No remote database or credentials.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const { PGlite } = createRequire(process.argv[2] ? resolve(process.argv[2], 'package.json') : import.meta.url)('@electric-sql/pglite');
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
  const bundled = JSON.parse(fs.readFileSync('src/data/normativa/aran.pareri.json'));
  const first = bundled.find((p) => p.id === '37131');
  const metadataOnly = {
    ...first, dataPubblicazione: '03 Novembre 2020', argomenti: ['# Nuovo', '# Altro'],
  };
  const stage = async (item) =>
    (await db.query('select public.aran_stage($1::jsonb) as result', [JSON.stringify(item)])).rows[0].result;
  await db.exec("set test.role='ADMIN'");
  assert.equal(await stage(metadataOnly), 'changed');
  assert.equal(await stage({ ...metadataOnly, argomenti: ['Metadati diversi'] }), 'changed');
  await db.exec("update public.pareri_aran_staging set note_admin='Revisione da conservare' where version_no=2");
  await db.exec(sql('20270101194036_aran_canonical'));
  const states = await db.query('select stato,note_admin from public.pareri_aran_staging order by version_no');
  assert.deepEqual(states.rows, [
    { stato: 'discarded', note_admin: null },
    { stato: 'review', note_admin: 'Revisione da conservare' },
  ]);
  assert.equal((await db.query("select count(*)::int as total from public.aran_events where action='prune_unchanged'")).rows[0].total, 1);
  const unmatched = await db.query(`
    select p->>'id' from jsonb_array_elements($1::jsonb) p
    left join public.aran_baseline b on b.aran_id=p->>'id'
    where b.fingerprint is distinct from public.aran_canonical_fingerprint(
      p->>'quesito',p->>'risposta',p->>'dataPubblicazione',
      array(select jsonb_array_elements_text(p->'argomenti')),
      array(select jsonb_array_elements_text(p->'codiciSecondari'))
    )
  `, [JSON.stringify(bundled)]);
  assert.deepEqual(unmatched.rows, []);
  await db.exec('set role authenticated');
  assert.equal(await stage(first), 'unchanged');
  assert.equal(await stage(metadataOnly), 'unchanged');
  const item = {
    id: '39695',
    quesito: 'L’ente chiede: «come si applica?»',
    risposta: 'A — la\nnorma del 14/09/200 0',
    dataPubblicazione: '03 Novembre 2020',
    argomenti: ['Ferie', 'Turni'],
    codiciSecondari: ['CFL 999999', 'RAL999999'],
  };
  assert.equal(await stage(item), 'new');
  assert.equal(await stage(item), 'unchanged');
  const formatted = {
    ...item, quesito: 'L\'ente chiede: " come si applica ? "', risposta: 'Precedente ID: CFL999999bis A - la  norma del 14/09/2000',
    dataPubblicazione: '3 novembre 2020', argomenti: ['# turni', ' Ferie ', 'ferie'],
    codiciSecondari: ['ral 999999', 'cfl999999'],
  };
  assert.equal(await stage(formatted), 'unchanged');
  const hash = async (p) => (await db.query('select public.aran_canonical_fingerprint($1,$2,$3,$4,$5) as hash',
    [p.quesito, p.risposta, p.dataPubblicazione, p.argomenti, p.codiciSecondari])).rows[0].hash;
  assert.equal(await hash(item), await hash(formatted));
  assert.equal((await db.query('select count(*)::int as total from public.pareri_aran_staging where aran_id=$1', [item.id])).rows[0].total, 1);
  const decide = async (v, action, doc = item) =>
    db.query(
      'select public.aran_decide(record_id,updated_at,$1,$2::jsonb) from public.pareri_aran_staging where version_no=$3 and aran_id=$4',
      [
        action,
        JSON.stringify({ ...doc, note: 'riservata', links: {}, articoliCollegati: ['ccnl-16112022-art-84'] }),
        v,
        item.id,
      ],
    );
  const visible = async () => (await db.query('select document from public.aran_public')).rows;
  assert.equal((await visible()).length, 0);
  await assert.rejects(decide(1, 'publish', { ...item, codiciSecondari: ['CFL72'] }), /ambiguo/);
  assert.equal((await visible()).length, 0);
  await decide(1, 'publish');
  assert.equal((await visible()).length, 1);
  assert.ok(!JSON.stringify(await visible()).includes('riservata'));
  assert.equal(await stage({ ...formatted, argomenti: ['Nuova classificazione'], dataPubblicazione: '4 Novembre 2020' }), 'unchanged');
  const second = { ...item, risposta: 'B' };
  assert.equal(await stage(second), 'changed');
  await assert.rejects(decide(2, 'publish', { ...item, risposta: '' }));
  assert.equal((await visible())[0].document.risposta, item.risposta);
  await decide(2, 'publish', second);
  assert.equal((await visible())[0].document.risposta, 'B');
  await decide(1, 'restore');
  assert.equal((await visible())[0].document.risposta, item.risposta);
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
