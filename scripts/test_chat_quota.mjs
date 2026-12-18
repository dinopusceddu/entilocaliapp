import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

const tooling = resolve(process.env.FEEDBACK_TEST_TOOLS ?? '../tmp/passo17-qualification');
const { default: Postgres } = await import(pathToFileURL(join(tooling, 'node_modules/embedded-postgres/dist/index.js')));
const listener = createServer().listen(0, '127.0.0.1');
await once(listener, 'listening');
const port = listener.address().port;
await new Promise(ok => listener.close(ok));
const db = new Postgres({
  databaseDir: await mkdtemp(join(tmpdir(), 'chat-test-')), password: randomBytes(24).toString('hex'),
  port, persistent: false, postgresFlags: ['-h', '127.0.0.1'], onLog: () => {},
});
await db.initialise();
await db.start();
const a = db.getPgClient(), b = db.getPgClient();
try {
  await a.connect();
  await b.connect();
  await a.query(`create role authenticated; create role anon; create role service_role;
    create schema auth; create table auth.users(id uuid primary key);
    create function public.is_admin() returns boolean language sql as $$select current_setting('test.admin',true)='yes'$$;`);
  await a.query(await readFile('supabase/migrations/20261218091000_chat_limits.sql','utf8'));
  const id = randomUUID(), other = randomUUID();
  await a.query('insert into auth.users values ($1), ($2)', [id,other]);
  const call = async (q,args=[],client=a) => (await client.query('select public.'+q+' as result', args)).rows[0].result;
  await a.query('set role authenticated');
  await assert.rejects(call('chat_admin(5)'), {code:'42501'});
  await assert.rejects(call('chat_reserve($1)',[id]), {code:'42501'});
  await a.query("set test.admin='yes'");
  assert.equal((await call('chat_admin()')).limit,20);
  await a.query('reset role');
  await a.query("insert into chat_attempts(account_id,started_at,state) select $1,now(),'completed' from generate_series(1,19)",[id]);
  const reserve = client => call('chat_reserve($1)',[id],client);
  assert.equal(await reserve(a),'rate');
  await a.query("update chat_attempts set started_at=date_trunc('day',now(),'Europe/Rome')");
  if (await reserve(a)==='rate') throw Error('Run outside the first minute of the day');
  const failed = (await a.query("select id from chat_attempts where state='pending'")).rows[0].id;
  assert.equal(await call('chat_finish($1,false)',[failed]),true);
  const tickets = await Promise.all([reserve(a),reserve(b)]);
  assert.equal(tickets.filter(t=>t==='daily').length,1);
  const ticket=tickets.find(t=>t!=='daily');
  assert.equal(await call('chat_finish($1,true)',[ticket]),true);
  assert.equal(await call('chat_finish($1,true)',[ticket]),false);
  assert.equal(await reserve(b),'daily');
  assert.equal((await call('chat_admin()')).usage[id].today,20);
  assert.equal((await call('chat_admin(21)')).limit,21);
  assert.match(await reserve(b),/^[a-f0-9-]{36}$/);
  assert.match(await call('chat_reserve($1)',[other]),/^[a-f0-9-]{36}$/);
  console.log('OK: permissions, limits, retries, concurrency, isolation and monitoring');
} finally {
  await Promise.all([a.end(),b.end()]);
  await db.stop();
}
