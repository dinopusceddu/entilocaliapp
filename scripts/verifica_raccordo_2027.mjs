import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
import { build, createServer, preview as previewBuild } from 'vite';
import { createClient } from '@supabase/supabase-js';
import { historicalCaseNames, verifyHistorical2016 } from './casi_quadro_storico_2016.mjs';
import { seedCurrent2027, verifyCurrent2027 } from './casi_risorse_correnti_2027.mjs';
import { seedArt332027, verifyArt332027 } from './casi_art33_2027.mjs';
import { seedVerification2027, verificationNames, verifyArt23Limit2027 } from './casi_verifica_art23_2027.mjs';
import { overtimeNames, seedOvertime2027, verifyOvertime2027 } from './casi_straordinario_2027.mjs';
import { stableNames, seedStable2027, verifyStable2027 } from './casi_stabile_2027.mjs';
import { dl25Names, seedDl25Instruction2027, verifyDl25Instruction2027 } from './casi_dl25_2027.mjs';
import { constitutionNames, seedConstitution2027, verifyConstitution2027 } from './casi_costituzione_2027.mjs';
import { usesNames, seedUses2027, verifyUses2027 } from './casi_utilizzi_2027.mjs';
import { allocationNames, seedAllocation2027, verifyAllocation2027 } from './casi_riparto_2027.mjs';
import { documentNames, seedDocuments2027, verifyDocuments2027 } from './casi_documenti_2027.mjs';
import { scorporoNames, seedScorporo2027, verifyScorporo2027 } from './casi_scorporo_2027.mjs';
import { officeNames, seedOffice2027, verifyOffice2027, verifyOfficeInfo } from './casi_ufficio_2027.mjs';
import { verifyOfficeCommunications } from './casi_comunicazioni_ufficio.mjs';
import { verifyOfficeToolbox } from './casi_toolbox_ufficio.mjs';
import { verifyOfficeLegacy } from './casi_wizard_2026_ufficio.mjs';
import { verifyAdvancedYears, verifyRemoteWizard } from './casi_chiusura_ufficio.mjs';
const remoteWizardOnly = process.argv.includes('--office-remote-wizard');
const advancedOnly = process.argv.includes('--office-advanced');
const legacyOnly = process.argv.includes('--office-legacy');
const toolboxOnly = process.argv.includes('--office-toolbox') || process.argv.includes('--office-normativa') || process.argv.includes('--office-compensi') || process.argv.includes('--office-export-part-time');
const adminsOnly = process.argv.includes('--office-admin');
const pareriOnly = process.argv.includes('--office-pareri');
const feedbackOnly = process.argv.includes('--office-feedback');
const bulkOnly = process.argv.includes('--office-notifiche');
const commsOnly = bulkOnly || adminsOnly || feedbackOnly || pareriOnly || process.argv.includes('--office-comms');
const infoOnly = process.argv.includes('--office-info');
const releaseBuild = process.argv.includes('--release-build');
const releasePaused = process.argv.includes('--release-paused');
const officeOnly = process.argv.includes('--office') || releasePaused;
const scorporoOnly = process.argv.includes('--scorporo');
const documentsOnly = process.argv.includes('--documents');
const allocationOnly = process.argv.includes('--allocation');
const usesOnly = process.argv.includes('--uses');
const constitutionOnly = process.argv.includes('--constitution');
const dl25Only = process.argv.includes('--dl25');
const historicalOnly = process.argv.includes('--historical');
const currentOnly = process.argv.includes('--current');
const art33Only = process.argv.includes('--art33');
const art23Only = process.argv.includes('--art23');
const overtimeOnly = process.argv.includes('--overtime');
const stableOnly = process.argv.includes('--stable');

const staging = process.argv.includes('--staging');
const project = 'mcasgpaivyosaroxrodm';
const cli = process.env.FONDO04_SUPABASE_CLI;
const api = staging ? `https://${project}.supabase.co` : 'https://fondo04.invalid';
const credentials = staging ? (() => {
  assert(cli, 'Impostare FONDO04_SUPABASE_CLI');
  const keys = JSON.parse(execFileSync(cli, ['projects', 'api-keys', '--project-ref', project, '-o', 'json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 }));
  const anon = keys.find(key => key.name === 'anon')?.api_key;
  const service = keys.find(key => key.name === 'service_role')?.api_key;
  assert(anon && service, 'Chiavi staging indisponibili');
  return { anon, service };
})() : undefined;
const scenarioTag = randomUUID();
const scenarioEmail = 'fondo04-' + scenarioTag + '@example.com';
if (remoteWizardOnly) {
  assert(staging, 'La bozza remota richiede il progetto di collaudo');
  process.env.VITE_ENABLE_WIZARD2026_REMOTE_DRAFTS = 'true';
  process.env.VITE_WIZARD2026_REMOTE_DRAFTS_ALLOWED_EMAILS = scenarioEmail;
}
process.env.VITE_SUPABASE_URL = api;
process.env.VITE_SUPABASE_ANON_KEY = credentials?.anon ?? 'offline';
const port = Number(process.env.FONDO04_PORT ?? 0);
const server = await createServer({ server: { host: '127.0.0.1', port }, logLevel: 'error' });
let browser, built;
try {
  let url;
  if (releaseBuild) {
    assert(staging && process.env.FONDO17_BUNDLE, 'Indicare una cartella di build e il solo progetto di staging');
    const config = { mode: 'staging-pages', base: '/', logLevel: 'error', build: {outDir:process.env.FONDO17_BUNDLE,emptyOutDir:false} };
    if (process.env.FONDO17_REUSE_BUNDLE !== 'true') await build(config);
    built = await previewBuild({...config,preview:{host:'127.0.0.1',port,strictPort:true}});
    url = built.resolvedUrls.local[0];
  } else {
    await server.listen();
    url = server.resolvedUrls.local[0];
  }
  if (commsOnly) {
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
    await verifyOfficeCommunications({ browser, url, api, adminsOnly, feedbackOnly, pareriOnly, bulkOnly, admin: credentials && createClient(api, credentials.service, { auth: { persistSession: false } }) });
    await browser.close();
  } else {
  const { createEmptyFundData } = await server.ssrLoadModule('/src/domain/emptyFund.ts');
  const user = { id: '00000000-0000-4000-8000-000000000001', email: 'ufficio@example.invalid', aud: 'authenticated', user_metadata: {}, app_metadata: {} };
  const entityNames = officeOnly || advancedOnly ? officeNames : scorporoOnly ? scorporoNames : documentsOnly ? documentNames : allocationOnly ? allocationNames : usesOnly ? usesNames : constitutionOnly ? constitutionNames : dl25Only ? dl25Names : stableOnly ? stableNames : overtimeOnly ? overtimeNames : art23Only ? verificationNames : historicalOnly ? historicalCaseNames.map(name => 'Ente prova ' + name)
    : currentOnly ? ['Caso sintetico con convenzione', 'Ente prova Cremona']
    : art33Only ? ['Comune sintetico Art. 33', 'Ente prova Valchiavenna'] : ['Ente prova San Colombano', 'Ente prova separato'];
  const entities = entityNames.map((name, i) =>
    ({ id: '00000000-0000-4000-8000-00000000000' + (i + 2), name, user_id: user.id }));
  const password = staging ? randomUUID() : 'collaudo-locale';
  const admin = credentials && createClient(api, credentials.service, { auth: { persistSession: false } });
  if (admin) {
    const tag = scenarioTag;
    user.email = scenarioEmail;
    const created = await admin.auth.admin.createUser({ email: user.email, password, email_confirm: true });
    assert(!created.error, created.error?.code);
    user.id = created.data.user.id;
    for (const entity of entities) {
      entity.id = randomUUID();
      entity.user_id = user.id;
      entity.name += ' · Fondo04 ' + tag.slice(0, 8);
    }
    const inserted = await admin.from('entities').insert(entities);
    assert(!inserted.error, inserted.error?.message);
    console.log('Fixtures staging', tag, entities.map(entity => entity.id).join(', '));
  }
  const rows = new Map();
  let writes = 0;
  let revision = 10;
  const version = () => '00000000-0000-4000-8000-0000000000' + ++revision;
  for (const entity of entities) for (const year of [2026, 2027]) {
    const fund = createEmptyFundData(year, entity.name);
    fund.metadata = { snapshotStatus: year === 2026 && !staging && !legacyOnly ? 'CLOSED' : 'OPEN' };
    if (historicalOnly) fund.annualData.hasDirigenza = false;
    if (currentOnly && year === 2027) seedCurrent2027(fund, entities.indexOf(entity));
    if (art33Only && year === 2027) seedArt332027(fund, entities.indexOf(entity));
    if (art23Only && year === 2027) seedVerification2027(fund, entities.indexOf(entity));
    if (overtimeOnly && year === 2027) seedOvertime2027(fund, entities.indexOf(entity));
    if ((legacyOnly || advancedOnly) && year === 2026) {
      fund.fondoAccessorioDipendenteData.st_art79c1_art67c1_unicoImporto2017 = 100000;
      Object.assign(fund.annualData, { tipologiaEnte: 'Comune', hasDirigenza: false, art33ManualDecision: 'DO_NOT_APPLY' });
      Object.assign(fund.historicalData, { fondoSalarioAccessorioPersonaleNonDirEQ2016: 220000, fondoPersonaleNonDirEQ2018_Art23: 100000 });
    }
    if (officeOnly || advancedOnly) seedOffice2027(fund, entities.indexOf(entity), year);
    if (scorporoOnly) seedScorporo2027(fund, entities.indexOf(entity), year);
    if (documentsOnly) seedDocuments2027(fund, entities.indexOf(entity), year);
    if (allocationOnly) seedAllocation2027(fund, entities.indexOf(entity), year);
    if (usesOnly) seedUses2027(fund, entities.indexOf(entity), year);
    if (constitutionOnly && year === 2027) seedConstitution2027(fund, entities.indexOf(entity));
    if (dl25Only) seedDl25Instruction2027(fund, entities.indexOf(entity), year);
    if (stableOnly && year === 2027) seedStable2027(fund, entities.indexOf(entity));
    rows.set(entity.id + ':' + year, { entity_id: entity.id, current_year: year, user_id: user.id, role: 'GUEST',
      email: user.email, b1i4_version: version(), fund_data: fund });
  }
  const mainKey = entities[0].id + ':2027';
  const historicalKey = entities[0].id + ':2026';
  if (admin) {
    const seed = await admin.from('user_app_state').insert([...rows.values()].map(({ b1i4_version, ...row }) =>
      ({ ...row, b1i4_expected: '00000000-0000-0000-0000-000000000000' })));
    assert(!seed.error, seed.error?.message);
    const closeFixture = `begin; select set_config('app.in_atomic_closure','true',true);
      update public.user_app_state set fund_data=jsonb_set(fund_data,'{metadata,snapshotStatus}','"CLOSED"')
      where current_year=2026 and user_id='${user.id}'
      and entity_id in (${entities.map(entity => "'" + entity.id + "'").join(',')}); commit;`;
    if (!legacyOnly && !infoOnly && !remoteWizardOnly) execFileSync(cli, ['db', 'query', '--linked', '--project-ref', project, closeFixture],
      { stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
  }
  async function readRows() {
    if (!admin) return rows;
    const { data, error } = await admin.from('user_app_state').select('*').in('entity_id', entities.map(entity => entity.id));
    assert(!error, error?.message);
    return new Map(data.map(row => [row.entity_id + ':' + row.current_year, row]));
  }
  const before = await readRows();
  const historical = JSON.stringify(before.get(historicalKey));
  const other = JSON.stringify(before.get(entities[1].id + ':2027'));
  assert.equal(before.get(historicalKey).fund_data.metadata.snapshotStatus, legacyOnly || infoOnly || remoteWizardOnly ? 'OPEN' : 'CLOSED');
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ exp: expires, sub: user.id })).toString('base64url'), 'offline'].join('.');
  const session = { user, access_token: token, refresh_token: 'offline', token_type: 'bearer', expires_at: expires, expires_in: 3600 };
  const preview = process.argv.includes('--preview');
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: !preview });
  const dir = process.env.FONDO04_SCREENSHOTS;
  if (dir) await mkdir(dir, { recursive: true });

  async function openSession() {
    const page = await browser.newPage({ viewport: { width: 1440, height: art33Only || stableOnly || dl25Only || constitutionOnly || usesOnly || allocationOnly || documentsOnly || scorporoOnly ? 1540 : 1300 } });
    if (stableOnly || dl25Only || constitutionOnly || usesOnly || allocationOnly || documentsOnly || scorporoOnly) page.on('pageerror', error => console.error(error.stack));
    await page.route('**/*', async route => {
      const request = route.request();
      const address = new URL(request.url());
      if (address.origin === new URL(url).origin) return route.continue();
      if (address.origin !== api) return route.abort();
      if (staging) return route.continue();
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
          assert.equal(year, legacyOnly ? 2026 : 2027);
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
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
    await page.locator('input[type=email]').fill(user.email);
    await page.locator('input[type=password]').fill(password);
    await page.locator('button[type=submit]').click();
    await page.getByTestId('cta-open-fondo-tool').waitFor();
    return page;
  }
  async function openFund(page, entity = entities[0]) {
    await page.getByTestId('cta-open-fondo-tool').click();
    const open = page.getByTestId('btn-open-fondo-' + entity.id + '-2027');
    await expect(async () => {
      if (await open.isVisible()) await open.click({ timeout: 3000 });
      await nav(page, 'nav-raccolta-dati').waitFor({ timeout: 4000 });
    }).toPass({ timeout: 25000 }).catch(async error => {
      console.error((await page.locator('body').innerText()).slice(0, 1300));
      throw error;
    });
  }
  const nav = (page, id) => page.getByTestId(id).filter({ visible: true }).first();
  const wizard = page => nav(page, 'nav-raccolta-dati').click();
  const personnel = page => nav(page, 'nav-costituzione-personale').click();
  const field = (page, name) => name === 'Provenienza' ? page.locator('label').filter({ hasText: /^Provenienza/ }).locator('select') : page.getByLabel(name);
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

  if (advancedOnly) {
    await verifyAdvancedYears({openSession, entity:entities[0], nav, readRows, dir});
    await browser.close();
  } else if (remoteWizardOnly) {
    await verifyRemoteWizard({openSession, entity:entities[0], nav, user, admin, server, dir});
    await browser.close();
  } else if (infoOnly) {
    await verifyOfficeInfo({openSession, openFund, dir});
    await browser.close();
  } else if (legacyOnly) {
    await verifyOfficeLegacy({server, openSession, nav, entity: entities[0], user, readRows});
    await browser.close();
  } else if (toolboxOnly) {
    await verifyOfficeToolbox(openSession, openFund);
    await browser.close();
  } else if (releasePaused) {
    const page = await openSession();
    await page.getByTestId('cta-open-fondo-tool').click();
    const banner = page.getByRole('status').filter({hasText:'Il percorso Fondo 2027 è temporaneamente sospeso'});
    await expect(banner).toBeVisible();
    await page.getByTestId('btn-open-fondo-' + entities[0].id + '-2027').click();
    await expect(banner).toBeVisible();
    await expect(nav(page,'nav-raccolta-dati')).toHaveCount(0);
    if (dir) await page.screenshot({path:dir + '/fondo-2027-sospeso.png'});
    await page.getByTestId('btn-open-fondo-' + entities[0].id + '-2026').click();
    await expect(page.getByText('Annualità chiusa · sola lettura').first()).toBeVisible();
    await nav(page,'nav-documenti').click();
    await expect(page.getByTestId('save-draft-btn')).toBeDisabled();
    await page.getByRole('navigation',{name:'Sezioni del Fondo corrente'}).filter({visible:true}).getByRole('button',{name:'Richiedi info'}).click();
    await expect(page.getByRole('heading',{name:'Chiedi informazioni'})).toBeVisible();
    assert.deepEqual(await readRows(),before);
    console.log('Sospensione: ingresso 2027 fermato, Consultazione 2026 e Richiedi info raggiungibili, tutte le righe identiche.');
    if (process.env.FONDO17_ACTIVE_BUNDLE) {
      const restored = await previewBuild({mode:'staging-pages',base:'/',logLevel:'error',build:{outDir:process.env.FONDO17_ACTIVE_BUNDLE},preview:{host:'127.0.0.1',port:port+20,strictPort:true}});
      try {
        url = restored.resolvedUrls.local[0];
        const fresh = await openSession();
        await openFund(fresh);
        await personnel(fresh);
        await fresh.locator('#prospetto-costituzione-2027 > summary').click();
        await expect(fresh.getByTestId('constitution-total')).toContainText('107.000,00');
        assert.deepEqual(await readRows(),before);
        console.log('Riattivazione: lo stesso account ha riaperto la stessa pratica con €107.000 e stessi snapshot.');
      } finally { await new Promise(resolve => restored.httpServer.close(resolve)); }
    }
  } else if (officeOnly) {
    await verifyOffice2027({ entities, openSession, openFund, personnel, wizard, save, readRows, dir, nav, staging, releaseBuild });
  } else if (scorporoOnly) {
    await verifyScorporo2027({ entities, openSession, openFund, personnel, wizard, save, readRows, dir, nav });
  } else if (documentsOnly) {
    await verifyDocuments2027({ entities, openSession, openFund, wizard, readRows, dir, nav });
  } else if (allocationOnly) {
    await verifyAllocation2027({ entities, openSession, openFund, personnel, wizard, readRows, dir, nav });
  } else if (usesOnly) {
    await verifyUses2027({ entities, openSession, openFund, personnel, wizard, readRows, dir, nav });
  } else if (constitutionOnly) {
    await verifyConstitution2027({ entities, openSession, openFund, personnel, wizard, readRows, dir, nav });
  } else if (dl25Only) {
    await verifyDl25Instruction2027({ entities, openSession, openFund, personnel, wizard, readRows, dir, nav });
  } else if (stableOnly) {
    await verifyStable2027({ entities, openSession, openFund, personnel, wizard, readRows, dir, nav });
  } else if (overtimeOnly) {
    await verifyOvertime2027({ entities, openSession, openFund, personnel, wizard, readRows, dir, nav });
  } else if (art23Only) {
    await verifyArt23Limit2027({ entities, openSession, openFund, personnel, wizard, save, readRows, dir, nav });
  } else if (art33Only) {
    await verifyArt332027({ entities, openSession, openFund, personnel, wizard, readRows, dir });
  } else if (currentOnly) {
    await verifyCurrent2027({ entities, openSession, openFund, personnel, wizard, save, readRows, dir });
  } else if (historicalOnly) {
    await verifyHistorical2016({ entities, openSession, openFund, personnel, wizard, save, readRows, dir });
  } else {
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
  assert.deepEqual((await readRows()).get(mainKey), before.get(mainKey));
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
  assert.equal((await readRows()).get(entities[1].id + ':2027').fund_data.annualData.aperturaFondo2027, undefined);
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
  assert.equal((await readRows()).get(mainKey).fund_data.annualData.aperturaFondo2027.schedule, 'Riferimento della prima sessione');
  await older.getByRole('button', { name: 'Consulta la versione server' }).click();
  older.once('dialog', dialog => dialog.accept());
  await older.getByRole('button', { name: 'Usa la versione consultata, conserva la bozza' }).click();
  await expect(field(older, 'Prospetto · allegato')).toHaveValue('Riferimento della prima sessione');
  await older.getByText(/Copia locale conservata: annualità 2027/).first().waitFor();
  await older.close();
  await browser.close();
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const reopened = await openSession();
  await openFund(reopened);
  await personnel(reopened);
  await check(reopened, 'Riferimento della prima sessione');
  assert.equal(await reopened.getByText(/Copia locale conservata: annualità 2027/).count(), 0);
  const after = await readRows();
  assert.equal(JSON.stringify(after.get(historicalKey)), historical);
  assert.equal(JSON.stringify(after.get(entities[1].id + ':2027')), other);
  assert.equal(after.size, 4);
  console.log('Conflitto segnalato, copia consultabile nella sessione e snapshot 2026 invariato.');
  console.log('Dopo il riavvio di Chrome resta la versione salvata. La copia tardiva in memoria non ricompare.');
  }
  }
  }
} finally {
  await browser?.close();
  if (built) await new Promise(resolve => built.httpServer.close(resolve));
  await server.close();
}
