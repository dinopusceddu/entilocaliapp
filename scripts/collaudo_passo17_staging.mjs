import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { createServer } from 'vite';
import { seedOffice2027 } from './casi_ufficio_2027.mjs';

const project = 'mcasgpaivyosaroxrodm';
const api = 'https://' + project + '.supabase.co';
assert(process.env.FONDO04_SUPABASE_CLI, 'Specificare il client Supabase CLI');
const keys = JSON.parse(execFileSync(process.env.FONDO04_SUPABASE_CLI,
  ['projects', 'api-keys', '--project-ref', project, '-o', 'json'],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 }));
const anon = keys.find(key => key.name === 'anon')?.api_key;
const service = keys.find(key => key.name === 'service_role')?.api_key;
assert(anon && service, 'Chiavi staging indisponibili');
process.env.VITE_SUPABASE_URL = api;
process.env.VITE_SUPABASE_ANON_KEY = anon;

const client = key => createClient(api, key, { auth: { persistSession: false } });
const admin = client(service);
function checked({ data, error }) {
  assert(!error, error?.code + ': ' + error?.message);
  return data;
}

const tag = randomUUID().slice(0, 8);
const account = { email: 'fondo17-' + tag + '@example.com', password: randomUUID() };
const cases = [
  ['close', false], ['year', false], ['entity', false],
  ['close', true], ['year', true], ['entity', true],
];
const rpc = {
  close: 'close_annual_snapshot_versioned',
  year: 'delete_annual_snapshot_versioned',
  entity: 'delete_entity_versioned',
};
const year = 2027;
const absent = '00000000-0000-0000-0000-000000000000';
const nav = (page, id) => page.getByTestId(id).filter({ visible: true }).first();
const originalOnly = process.argv.includes('--pratica-originale');
const originalName = 'Comune sintetico prova ufficio · Fondo04 f6b2f6a2';
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
let browser;

try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  if (originalOnly) {
    await verifyOriginal(url);
  } else {
    await verifyVersionedOperations(url);
  }
} finally {
  if (browser) await browser.close();
  await server.close();
}

async function verifyOriginal(url) {
    const entity = checked(await admin.from('entities').select('id,user_id').eq('name', originalName).single());
    const { user } = checked(await admin.auth.admin.getUserById(entity.user_id));
    assert.match(user.email, /^fondo04-f6b2f6a2-[0-9a-f-]+@example\.com$/i);
    const { properties } = checked(await admin.auth.admin.generateLink({ type: 'magiclink', email: user.email }));
    const originalUser = client(anon);
    const { session } = checked(await originalUser.auth.verifyOtp({ type: 'magiclink', token_hash: properties.hashed_token }));
    const archivedRows = async () => checked(await originalUser.from('user_app_state')
      .select('*').eq('entity_id', entity.id).in('current_year', [2026, 2027]).order('current_year'));
    const baseline = await archivedRows();
    assert.equal(baseline.length, 2);
    assert.equal(baseline[0].fund_data.metadata.snapshotStatus, 'CLOSED');
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    await page.addInitScript(({ storageKey, initialSession }) => {
      localStorage.setItem(storageKey, JSON.stringify(initialSession));
    }, { storageKey: 'sb-' + project + '-auth-token', initialSession: session });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await openFund(page, entity, 2026);
    await expect(page.getByText('Annualità chiusa · sola lettura')).toBeVisible();
    await page.getByRole('button', { name: 'Torna al Toolbox' }).click();
    await openFund(page, entity);
    await checkTotals(page);
    assert.deepEqual(await archivedRows(), baseline);
    console.log('Pratica originale f6b2f6a2 verificata in Chrome. Totali 2027 confermati e righe 2026/2027 identiche.');
}

async function verifyVersionedOperations(url) {
  const { createEmptyFundData } = await server.ssrLoadModule('/src/domain/emptyFund.ts');
  const user = checked(await admin.auth.admin.createUser({ ...account, email_confirm: true })).user;
  const writer = client(anon);
  checked(await writer.auth.signInWithPassword(account));
  const entities = cases.map(([kind, stale]) => ({
    id: randomUUID(), user_id: user.id, name: 'Fondo17 ' + kind + (stale ? ' stale ' : ' ') + tag,
  }));
  checked(await admin.from('entities').insert(entities));
  checked(await writer.from('user_app_state').insert(entities.flatMap((entity, index) => {
    const years = cases[index][0] === 'year' ? [year, year + 1] : [year];
    return years.map(targetYear => {
      const fund = createEmptyFundData(targetYear, entity.name);
      fund.metadata = { snapshotStatus: 'OPEN' };
      if (targetYear === year) seedOffice2027(fund, 0, year);
      return { entity_id: entity.id, user_id: user.id, current_year: targetYear, email: user.email,
        role: 'GUEST', fund_data: fund, b1i4_expected: absent };
    });
  })));
  console.log('Fixture sintetiche staging ' + tag);
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });

  async function login() {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    page.on('dialog', dialog => dialog.accept());
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type=email]').fill(account.email);
    await page.locator('input[type=password]').fill(account.password);
    await page.locator('button[type=submit]').click();
    await expect(page.getByTestId('cta-open-fondo-tool')).toBeVisible({ timeout: 25000 });
    return page;
  }

  async function manage(page, entity, active) {
    if (active) {
      await openFund(page, entity);
      await page.getByRole('button', { name: 'Torna al Toolbox' }).click();
    }
    await page.getByTestId('cta-open-fondo-tool').click();
    const card = page.getByText(entity.name, { exact: true }).filter({ visible: true }).last()
      .locator('xpath=ancestor::div[.//*[@data-testid="menu-actions-btn"]][1]');
    await card.getByTestId('menu-actions-btn').click();
    await card.getByText('Gestione avanzata', { exact: true }).click();
    await page.getByTestId('entity-select-' + entity.name).click();
    await expect(page.getByRole('heading', { name: 'Annualità per ' + entity.name, exact: true })).toBeVisible();
    await expect(page.getByTestId('year-title-2027')).toBeVisible();
  }

  const row = async (entity, targetYear = year) => checked(await writer.from('user_app_state')
    .select('*').eq('entity_id', entity.id).eq('current_year', targetYear).maybeSingle());
  const entityRow = async entity => checked(await writer.from('entities').select('id').eq('id', entity.id).maybeSingle());
  const failures = [];
  for (const [index, [kind, stale]] of cases.entries()) {
    const entity = entities[index];
    const page = await login();
    try {
      await manage(page, entity, kind !== 'entity');
      const path = '/rest/v1/rpc/' + rpc[kind];
      let winningRow, writerError;
      if (stale) await page.route(api + path, async route => {
        try {
          const earlier = await row(entity);
          checked(await writer.from('user_app_state').update({
            fund_data: { ...earlier.fund_data, passo17Sessione: 1 },
            b1i4_expected: earlier.b1i4_version,
          }).eq('entity_id', entity.id).eq('current_year', year).select('b1i4_version').single());
          winningRow = await row(entity);
          assert.notEqual(winningRow.b1i4_version, earlier.b1i4_version);
        } catch (error) {
          writerError = error;
        }
        if (writerError) await route.abort();
        else await route.continue();
      });

      const item = page.getByTestId('entity-select-' + entity.name);
      const close = page.getByTestId('close-year-button');
      if (kind === 'close') {
        await expect(close, (await page.getByTestId('closure-not-ready').allTextContents()).join(' ')).toBeEnabled({ timeout: 12000 });
      }
      const yearCard = page.getByTestId('year-title-2027').locator('xpath=ancestor::div[.//button[@title="Elimina anno"]][1]');
      const button = kind === 'close' ? close : kind === 'year' ? yearCard.getByTitle('Elimina anno') : item.locator('button').last();
      const [response] = await Promise.all([
        page.waitForResponse(r => r.url().endsWith(path) && r.request().method() === 'POST'
          && r.request().postDataJSON().p_entity_id === entity.id, { timeout: 18000 }),
        button.click(),
      ]);
      if (writerError) throw writerError;
      if (stale) {
        assert(!response.ok());
        assert.equal((await response.json()).message, 'STATE_VERSION_CONFLICT');
        assert.deepEqual(await row(entity), winningRow);
      } else {
        assert(response.ok(), await response.text());
        if (kind === 'close') {
          assert.equal((await row(entity)).fund_data.metadata.snapshotStatus, 'CLOSED');
          assert.equal((await row(entity, year + 1)).fund_data.metadata.snapshotStatus, 'OPEN');
        } else {
          assert(!(await row(entity)), 'L’annualità esiste ancora dopo la cancellazione');
          assert.equal(Boolean(await entityRow(entity)), kind === 'year');
        }
      }

      const fresh = await login();
      try {
        if (stale) {
          await openFund(fresh, entity);
          assert.deepEqual(await row(entity), winningRow);
        } else if (kind === 'close') {
          await openFund(fresh, entity);
          await expect(fresh.getByText('Annualità chiusa · sola lettura')).toBeVisible();
        } else {
          await fresh.getByTestId('cta-open-fondo-tool').click();
          if (kind === 'entity') await expect(fresh.getByText(entity.name, { exact: true })).toHaveCount(0);
          await expect(fresh.getByTestId('btn-open-fondo-' + entity.id + '-' + year)).toHaveCount(0);
        }
      } finally {
        await fresh.close();
      }
      console.log(rpc[kind] + ' ' + (stale ? 'versione superata, prima scrittura conservata' : 'versione corrente, esito persistito'));
    } catch (error) {
      failures.push(kind + ' ' + (stale ? 'stale' : 'corrente') + ': ' + error.message);
    } finally {
      await page.close();
    }
  }
  assert.equal(failures.length, 0, failures.join('\n'));
}

async function openFund(page, entity, targetYear = year) {
  await page.getByTestId('cta-open-fondo-tool').click();
  const card = page.getByTestId('btn-open-fondo-' + entity.id + '-' + targetYear);
  await expect(async () => {
    if (await card.isVisible()) await card.click({ timeout: 3000 });
    await nav(page, 'nav-raccolta-dati').waitFor({ timeout: 4000 });
  }).toPass({ timeout: 25000 });
}

async function checkTotals(page) {
  const amount = value => new RegExp('^€\\s*' + value.replaceAll('.', '[.\\s]?') + '$', 'u');
  await nav(page, 'nav-raccolta-dati').click();
  await page.getByRole('button', { name: 'Riprendi la costituzione del Fondo 2027', exact: true }).click();
  for (const id of ['verifica-art23-2027', 'prospetto-costituzione-2027']) {
    const details = page.locator('#' + id);
    if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
  }
  for (const [id, value] of Object.entries({
    'constitution-gross': '108.000,00', 'constitution-total': '107.000,00',
    'constitution-subject': '105.000,00', 'art23-2027-limit': '220.000,00',
    'art23-2027-current': '145.000,00',
  })) await expect(page.getByTestId(id)).toHaveText(amount(value));
  await page.locator('#prospetto-costituzione-2027')
    .getByRole('button', { name: 'Calcola le risorse disponibili per la contrattazione' }).click();
  for (const [id, value] of Object.entries({
    'uses-fixed': '30.000,00', 'uses-available': '77.000,00',
    'uses-restricted': '2.000,00', 'uses-free': '75.000,00',
  })) await expect(page.getByTestId(id)).toHaveText(amount(value));
  await page.getByRole('button', { name: 'Apri il prospetto di utilizzo 2027' }).click();
  for (const [id, value] of Object.entries({
    'allocation-agreed': '3.000,00', 'allocation-paid': '1.200,00',
    'allocation-outstanding': '1.800,00',
  })) await expect(page.getByTestId(id)).toHaveText(amount(value));
}
