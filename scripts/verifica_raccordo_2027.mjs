import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';

const api = 'https://fondo04.invalid';
process.env.VITE_SUPABASE_URL = api;
process.env.VITE_SUPABASE_ANON_KEY = 'offline';
const server = await createServer({ server: { host: '127.0.0.1', port: Number(process.env.FONDO04_PORT ?? 0) }, logLevel: 'error' });
let browser;
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const { createEmptyFundData } = await server.ssrLoadModule('/src/domain/emptyFund.ts');
  const user = { id: '00000000-0000-4000-8000-000000000001', email: 'ufficio@example.invalid', aud: 'authenticated', user_metadata: {}, app_metadata: {} };
  const entities = ['Ente prova San Colombano', 'Ente prova separato'].map((name, i) =>
    ({ id: '00000000-0000-4000-8000-00000000000' + (i + 2), name, user_id: user.id }));
  const rows = new Map();
  let writes = 0;
  let revision = 10;
  const version = () => '00000000-0000-4000-8000-0000000000' + ++revision;
  for (const entity of entities) for (const year of [2026, 2027]) {
    const fund = createEmptyFundData(year, entity.name);
    fund.metadata = { snapshotStatus: year === 2026 ? 'CLOSED' : 'OPEN' };
    rows.set(entity.id + ':' + year, { entity_id: entity.id, current_year: year, user_id: user.id, role: 'GUEST',
      email: user.email, b1i4_version: version(), fund_data: fund });
  }
  const mainKey = entities[0].id + ':2027';
  const historicalKey = entities[0].id + ':2026';
  const historical = JSON.stringify(rows.get(historicalKey));
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ exp: expires, sub: user.id })).toString('base64url'), 'offline'].join('.');
  const session = { user, access_token: token, refresh_token: 'offline', token_type: 'bearer', expires_at: expires, expires_in: 3600 };
  const preview = process.argv.includes('--preview');
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: !preview });
  const dir = process.env.FONDO04_SCREENSHOTS;
  if (dir) await mkdir(dir, { recursive: true });

  async function openSession() {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1300 } });
    await page.route('**/*', async route => {
      const request = route.request();
      const address = new URL(request.url());
      if (address.origin === new URL(url).origin) return route.continue();
      if (address.origin !== api) return route.abort();
      const table = address.pathname.split('/').pop();
      let json = [];
      if (table === 'token') json = session;
      if (table === 'user') json = user;
      if (table === 'profiles') json = { id: user.id, role: 'GUEST' };
      if (table === 'entities') json = entities;
      if (table === 'user_app_state') {
        const entity = address.searchParams.get('entity_id')?.replace('eq.', '');
        const year = Number(address.searchParams.get('current_year')?.replace('eq.', ''));
        if (request.method() === 'PATCH') {
          const key = entity + ':' + year;
          const previous = rows.get(key);
          assert.equal(year, 2027);
          const payload = request.postDataJSON();
          if (previous.b1i4_version !== payload.b1i4_expected) {
            return route.fulfill({ status: 409, json: { code: 'P0001', message: 'STATE_VERSION_CONFLICT' } });
          }
          ++writes;
          rows.set(key, { ...payload, b1i4_version: version(), b1i4_expected: null });
        }
        json = [...rows.values()].filter(row => (!entity || row.entity_id === entity) && (!year || row.current_year === year));
        if (request.headers().accept?.includes('vnd.pgrst.object')) json = json[0] ?? null;
      }
      await route.fulfill({ json });
    });
    await page.goto(url);
    await page.locator('input[type=email]').fill(user.email);
    await page.locator('input[type=password]').fill('collaudo-locale');
    await page.locator('button[type=submit]').click();
    await page.getByTestId('cta-open-fondo-tool').waitFor();
    return page;
  }
  async function openFund(page, entity = entities[0]) {
    await page.getByTestId('cta-open-fondo-tool').click();
    await page.getByTestId('btn-open-fondo-' + entity.id + '-2027').click();
  }
  const nav = (page, id) => page.getByTestId(id).filter({ visible: true }).first();
  const wizard = page => nav(page, 'nav-raccolta-dati').click();
  const personnel = page => nav(page, 'nav-costituzione-personale').click();
  const field = (page, name) => page.getByLabel(name);
  const conditions = 'Confermare adeguamento €1.859,50, basi del riparto allo 0,22% e copertura di bilancio inclusi incentivi, oneri e IRAP.';
  const evidence = 'Prospetti prima dell’adozione, riscontro del revisore e verifica di fine esercizio. Nuovo parere in caso di difformità.';
  async function save(page) {
    await page.getByTestId('save-draft-btn').click();
    await page.getByText(/Bozza salvata con conferma del server|Nessuna modifica da salvare/).first().waitFor();
  }
  async function check(page, schedule) {
    await page.getByText('Apertura in bozza', { exact: true }).waitFor();
    assert.equal(await field(page, 'Provenienza').inputValue(), 'external');
    assert.equal(Number(await field(page, 'Parte stabile proposta').inputValue()), 105773.36);
    assert.equal(await field(page, 'Determina o atto').inputValue(), '618 del 09/11/2026');
    assert.equal(await field(page, 'Verbale del revisore').inputValue(), '30 del 06/11/2026');
    assert.equal(await field(page, 'Esito del verbale').inputValue(), 'conditional');
    assert.equal(await field(page, 'Prospetto · allegato').inputValue(), schedule);
    assert.equal(await field(page, 'Condizioni del revisore').inputValue(), conditions);
    assert.equal(await field(page, 'Atti ancora necessari').inputValue(), evidence);
    await page.getByText('Fondo 2027', { exact: true }).first().waitFor();
  }

  const first = await openSession();
  if (preview) {
    console.log('Anteprima locale del passo 04. Parti dalla Toolbox. Chiudi Chrome per terminare.');
    await first.waitForEvent('close', { timeout: 0 });
    process.exitCode = 0;
  } else {
  await openFund(first);
  await wizard(first);
  await first.getByRole('button', { name: 'Avvia la costituzione del Fondo 2027' }).click();
  await field(first, 'Provenienza').waitFor();
  assert.equal(writes, 0);
  await field(first, 'Provenienza').selectOption('external');
  await field(first, 'Parte stabile proposta').fill('105.773,36');
  await field(first, 'Determina o atto').fill('618 del 09/11/2026');
  await field(first, 'Eventuale atto precedente').fill('312 del 29/06/2026');
  await field(first, 'Verbale del revisore').fill('30 del 06/11/2026');
  await field(first, 'Area contrattuale del verbale').selectOption('employees');
  await field(first, 'Esito del verbale').selectOption('conditional');
  await field(first, 'Condizioni del revisore').fill(conditions);
  await field(first, 'Atti ancora necessari').fill(evidence);
  await field(first, 'Prospetto · allegato').fill('Allegato A, p. 3, riga D');
  await save(first);
  await first.close();

  const second = await openSession();
  await openFund(second);
  await personnel(second);
  await check(second, 'Allegato A, p. 3, riga D');
  const integrated = 'Allegato A, p. 3, riga D · riferimento integrato nel collaudo';
  await field(second, 'Prospetto · allegato').fill(integrated);
  await save(second);
  await wizard(second);
  const resume = second.getByRole('button', { name: 'Riprendi la costituzione del Fondo 2027' });
  await resume.waitFor();
  if (dir) await second.screenshot({ path: dir + '/wizard-riprendi.png' });
  const writesBeforeOpening = writes;
  await resume.click();
  await check(second, integrated);
  assert.equal(writes, writesBeforeOpening);
  if (dir) await second.screenshot({ path: dir + '/bozza-condizionata.png' });
  console.log('A e B riusciti con accesso da due sessioni e una sola pratica.');

  await second.getByTestId('back-to-fondi-enti-btn').click();
  await second.getByTestId('btn-open-fondo-' + entities[1].id + '-2027').click();
  await wizard(second);
  await second.getByRole('button', { name: 'Avvia la costituzione del Fondo 2027' }).click();
  assert.equal(await field(second, 'Provenienza').inputValue(), '');
  assert.equal(rows.get(entities[1].id + ':2027').fund_data.annualData.aperturaFondo2027, undefined);
  console.log('Secondo ente isolato.');

  const newer = await openSession();
  const older = await openSession();
  for (const page of [newer, older]) { await openFund(page); await personnel(page); await check(page, integrated); }
  await field(newer, 'Prospetto · allegato').fill('Riferimento della prima sessione');
  await save(newer);
  await field(older, 'Prospetto · allegato').fill('Riferimento tardivo conservato nel browser');
  await older.getByTestId('save-draft-btn').click();
  await older.getByText(/Questa annualità è stata modificata da un['’]altra sessione/).first().waitFor();
  await older.getByText(/Copia locale conservata: annualità 2027/).first().click();
  await older.locator('pre').filter({ hasText: 'Riferimento tardivo conservato nel browser' }).first().waitFor();
  assert.equal(rows.get(mainKey).fund_data.annualData.aperturaFondo2027.schedule, 'Riferimento della prima sessione');
  await older.getByRole('button', { name: 'Consulta la versione server' }).click();
  older.once('dialog', dialog => dialog.accept());
  await older.getByRole('button', { name: 'Usa la versione consultata, conserva la bozza' }).click();
  await expect(field(older, 'Prospetto · allegato')).toHaveValue('Riferimento della prima sessione');
  await older.getByText(/Copia locale conservata: annualità 2027/).first().waitFor();
  assert.equal(JSON.stringify(rows.get(historicalKey)), historical);
  assert.equal(rows.size, 4);
  console.log('Conflitto segnalato, copia consultabile nella sessione e snapshot 2026 invariato.');
  }
} finally {
  await browser?.close();
  await server.close();
}
