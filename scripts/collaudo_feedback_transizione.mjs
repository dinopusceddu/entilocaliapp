import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { delimiter, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const tooling = resolve(process.env.FEEDBACK_TEST_TOOLS ?? '../tmp/passo17-qualification');
const { default: EmbeddedPostgres } = await import(pathToFileURL(
  join(tooling, 'node_modules/embedded-postgres/dist/index.js')));
const inputs = resolve('supabase/feedback-transition');
const pgBin = join(tooling, 'node_modules/@embedded-postgres/windows-x64/native/bin');
const pgPassword = randomBytes(24).toString('hex');
const apiPassword = randomBytes(24).toString('hex');
const secret = randomBytes(32).toString('hex');
const reporter = { id: randomUUID(), role: 'GUEST', email: 'reporter@example.invalid' };
const outsider = { id: randomUUID(), role: 'GUEST', email: 'outsider@example.invalid' };
const manager = { id: randomUUID(), role: 'ADMIN', email: 'manager@example.invalid' };
const roles = { reporter, outsider, manager };
const archiveId = randomUUID();
const archiveNote = 'nota sintetica preesistente';
const fields = 'id,created_at,user_id,user_name,type,title,description,status';
const base64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');

function token(account, apiRole = 'authenticated') {
  const header = base64({ alg: 'HS256', typ: 'JWT' });
  const payload = base64({ sub: account?.id, role: apiRole, exp: Math.floor(Date.now() / 1000) + 3600 });
  const signature = createHmac('sha256', secret).update(header + '.' + payload).digest('base64url');
  return [header, payload, signature].join('.');
}

async function port() {
  const listener = createServer().listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const number = listener.address().port;
  await new Promise((ok, fail) => listener.close(error => error ? fail(error) : ok()));
  return number;
}

const pgPort = await port();
const apiPort = await port();
const api = 'http://127.0.0.1:' + apiPort;
const db = new EmbeddedPostgres({
  databaseDir: await mkdtemp(join(tooling, 'feedback-db-')),
  password: pgPassword, port: pgPort, persistent: false,
  postgresFlags: ['-h', '127.0.0.1'],
  onLog: () => {}, onError: error => console.error(String(error).replaceAll(pgPassword, '[redacted]')),
});
let sql;
let postgrest;
let apiLog = '';

async function request(path, { user, role, method = 'GET', body, single = false, representation = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (user || role) headers.Authorization = 'Bearer ' + token(user, role);
  if (single) headers.Accept = 'application/vnd.pgrst.object+json';
  if (representation) headers.Prefer = 'return=representation';
  const response = await fetch(api + path, {
    method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(10000),
  });
  const content = await response.text();
  return { status: response.status, data: content && JSON.parse(content) };
}

function ok(response) {
  assert(response.status >= 200 && response.status < 300, JSON.stringify(response));
  return response.data;
}

function forbidden(response) {
  assert([401, 403].includes(response.status), JSON.stringify(response));
}

const direct = '/app_feedback';
const rpc = '/rpc/';
const rowPath = id => direct + '?id=eq.' + id;
const listPath = rpc + 'list_app_feedback_admin';
const setPath = rpc + 'update_app_feedback_admin';
const deletePath = rpc + 'delete_app_feedback_admin';
const insertBody = title => ({
  user_id: reporter.id, user_name: 'Segnalante sintetico', type: 'BUG',
  title, description: 'Descrizione sintetica', status: 'OPEN',
});

async function add(title) {
  return ok(await request(direct + '?select=' + fields, {
    user: reporter, method: 'POST', body: insertBody(title), representation: true, single: true,
  }));
}

async function apply(file) {
  await sql.query(await readFile(join(inputs, file), 'utf8'));
}

async function expectApiReady() {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (postgrest.exitCode !== null) throw new Error(apiLog || 'PostgREST exited: ' + postgrest.exitCode);
    try {
      if ((await fetch(api + '/', { signal: AbortSignal.timeout(1500) })).ok) return;
    } catch { /* Wait for the loopback listener. */ }
    await delay(200);
  }
  throw new Error(apiLog || 'PostgREST did not become ready');
}

async function exerciseApi(phase, restricted) {
  const note = 'nota privata ' + phase;
  const inserted = await add('API ' + phase);
  const id = inserted.id;
  const patch = { status: 'IN_PROGRESS', admin_notes: note };
  const rpcPatch = { feedback_id: id, new_status: patch.status, new_notes: note };
  forbidden(await request(listPath));
  forbidden(await request(listPath, { user: reporter }));
  forbidden(await request(setPath, { user: reporter, method: 'POST', body: rpcPatch }));
  forbidden(await request(deletePath, { user: outsider, method: 'POST', body: { feedback_id: id } }));
  forbidden(await request(direct, { user: outsider, method: 'POST', body: insertBody('altro ente') }));
  forbidden(await request(direct, { user: reporter, method: 'POST',
    body: { ...insertBody('nota vietata'), admin_notes: note } }));
  assert.deepEqual(ok(await request(rowPath(id) + '&select=' + fields, { user: outsider })), []);
  ok(await request(setPath, { user: manager, method: 'POST', body: rpcPatch }));
  const adminRows = ok(await request(listPath, { user: manager }));
  assert.equal(adminRows.find(row => row.id === id)?.admin_notes, note);
  assert.equal(adminRows.find(row => row.id === archiveId)?.admin_notes, archiveNote);

  const own = ok(await request(rowPath(id) + '&select=' + fields, { user: reporter }))[0];
  assert.equal(own.status, 'IN_PROGRESS');
  assert(!('admin_notes' in own));
  const legacyRead = await request(rowPath(id) + '&select=*', { user: reporter });
  if (restricted) {
    forbidden(legacyRead);
    forbidden(await request(rowPath(id) + '&select=admin_notes', { user: reporter }));
    forbidden(await request(rowPath(id), { user: manager, method: 'PATCH', body: patch }));
  } else {
    assert.equal(ok(legacyRead)[0].admin_notes, null);
    const formerSender = ok(await request(direct + '?select=*', {
      user: reporter, method: 'POST', body: insertBody('Invio precedente ' + phase),
      representation: true, single: true,
    }));
    assert.equal(formerSender.admin_notes, null);
    ok(await request(rowPath(formerSender.id), { user: reporter, method: 'DELETE' }));
    assert.equal((await sql.query('select count(*)::int as n from feedback_private.app_feedback where id=$1', [formerSender.id])).rows[0].n, 0);
    const adminDirect = await request(rowPath(id) + '&select=*', { user: manager, method: 'PATCH',
      body: { ...patch, status: 'RESOLVED' }, single: true, representation: true });
    assert.equal(ok(adminDirect).admin_notes, note);
    forbidden(await request(rowPath(id), { user: reporter, method: 'PATCH', body: patch }));
  }
  await request(rowPath(id), { user: reporter, method: 'DELETE' }).then(ok);
  assert.equal((await sql.query('select admin_notes from feedback_private.app_feedback where id=$1', [id])).rows[0].admin_notes, note);
  const ownOpen = await add('Eliminazione propria ' + phase);
  await request(rowPath(ownOpen.id), { user: reporter, method: 'DELETE' }).then(ok);
  assert.equal((await sql.query('select count(*)::int as n from feedback_private.app_feedback where id=$1', [ownOpen.id])).rows[0].n, 0);
  assert.equal(ok(await request(rowPath(id), { role: 'service_role' }))[0].admin_notes, note);
  ok(await request(deletePath, { user: manager, method: 'POST', body: { feedback_id: id } }));
  assert.equal((await sql.query('select count(*)::int as n from feedback_private.app_feedback where id=$1', [id])).rows[0].n, 0);
  console.log(phase + ': API, ruoli, campo nota e permessi verificati');
}

try {
  await db.initialise();
  await db.start();
  sql = db.getPgClient();
  await sql.connect();
  console.log((await sql.query('show server_version')).rows[0].server_version);
  await apply('fixture.sql');
  await sql.query("create role authenticator noinherit login password '" + apiPassword + "'");
  await sql.query('grant anon, authenticated, service_role to authenticator');
  for (const account of Object.values(roles)) {
    await sql.query('insert into auth.users values ($1)', [account.id]);
    await sql.query('insert into public.profiles values ($1,$2)', [account.id, account.role]);
  }
  const archive = (await sql.query(`insert into public.app_feedback
    (id,user_id,user_name,type,title,description,status,admin_notes)
    values($1,$2,'Prova','BUG','Archivio sintetico','Conservazione nota','RESOLVED',$3)
    returning *`, [archiveId, reporter.id, archiveNote])).rows[0];
  const identity = (await sql.query("select 'public.app_feedback'::regclass::oid as id")).rows[0].id;
  postgrest = spawn(join(tooling, 'postgrest/postgrest.exe'), {
    env: { ...process.env,
      PATH: [pgBin, process.env.FEEDBACK_TEST_DLL_PATH, process.env.PATH].filter(Boolean).join(delimiter),
      PGRST_DB_URI: 'postgresql://authenticator:' + apiPassword + '@127.0.0.1:' + pgPort + '/postgres',
      PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon',
      PGRST_SERVER_HOST: '127.0.0.1', PGRST_SERVER_PORT: String(apiPort), PGRST_JWT_SECRET: secret,
    }, windowsHide: true,
  });
  postgrest.stderr.on('data', chunk => { apiLog += String(chunk).replaceAll(apiPassword, '[redacted]'); });
  await expectApiReady();
  assert.equal(ok(await request(rowPath(archiveId) + '&select=*', { user: reporter }))[0].admin_notes, archiveNote);
  console.log('Schema iniziale: SELECT * del segnalante include la nota al livello API');

  await apply('20261210152500_feedback_compatibility.sql');
  let available = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    const result = await request(listPath, { user: manager });
    if (result.status === 200) { available = true; break; }
    await delay(200);
  }
  assert(available, apiLog);
  await exerciseApi('Convivenza', false);
  const browserTest = process.argv.includes('--api-only') ? undefined
    : await (await import('./collaudo_feedback_browser.mjs')).startBrowser({ api, token, roles, add, request, ok });
  try {
    await browserTest?.compatibility();
    await apply('20261210152501_feedback_restrict_direct_access.sql');
    await exerciseApi('Finale', true);
    await browserTest?.restricted();
    await apply('restore_compatibility.sql');
    await exerciseApi('Ritorno compatibile', false);
    await browserTest?.restored();
  } finally {
    await browserTest?.close();
  }

  assert.equal((await sql.query("select 'feedback_private.app_feedback'::regclass::oid as id")).rows[0].id, identity);
  assert.deepEqual((await sql.query('select * from feedback_private.app_feedback where id=$1', [archiveId])).rows[0], archive);
  console.log('Identità della tabella, segnalazione e nota preesistenti conservate');

  if (process.argv.includes('--rollback-fase-1')) {
    await apply('rollback_phase1.sql');
    let restored = false;
    for (let attempt = 0; attempt < 30; attempt++) {
      const result = await request(rowPath(archiveId) + '&select=*', { user: manager });
      if (result.status === 200 && result.data[0]?.admin_notes === archiveNote) {
        restored = true;
        break;
      }
      await delay(200);
    }
    assert(restored, apiLog);
    const restoredArchive = await sql.query('select * from public.app_feedback where id=$1', [archiveId]);
    assert.deepEqual(restoredArchive.rows[0], archive);
    assert.equal((await sql.query("select 'public.app_feedback'::regclass::oid as id")).rows[0].id, identity);
    assert.equal((await sql.query("select to_regnamespace('feedback_private') as schema")).rows[0].schema, null);
    const row = await add('Prova ripristino fase 1');
    const updated = ok(await request(rowPath(row.id) + '&select=*', { user: manager, method: 'PATCH',
      body: { status: 'IN_PROGRESS', admin_notes: 'nota di prova' }, representation: true, single: true }));
    assert.equal(updated.admin_notes, 'nota di prova');
    ok(await request(rowPath(row.id), { user: manager, method: 'DELETE' }));
    assert.deepEqual(ok(await request(rowPath(row.id) + '&select=*', { user: manager })), []);
    console.log('Ripristino fase 1: tabella, policy, permessi e operazioni dirette precedenti verificati');
  }
} finally {
  if (postgrest && postgrest.exitCode === null) {
    postgrest.kill();
    await once(postgrest, 'exit');
  }
  await sql?.end();
  await db.stop();
}
