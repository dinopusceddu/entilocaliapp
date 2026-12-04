// Local acceptance run. The browser only reaches Vite and an in-memory repository.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const api = 'https://fondo03.invalid';
process.env.VITE_SUPABASE_URL = api;
process.env.VITE_SUPABASE_ANON_KEY = 'local-test';
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
let browser;
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const { createEmptyFundData } = await server.ssrLoadModule('/src/domain/emptyFund.ts');
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const samples = [
    { name: 'San Colombano al Lambro', amount: 105773.36, act: '618 del 09/11/2026', review: '30 del 06/11/2026',
      schedule: 'Allegato A, p. 3, riga D', previous: '312 del 29/06/2026', total: 182394.53, outcome: 'conditional', area: 'employees',
      conditions: 'Adeguamento di €1.859,50, basi di riparto dello 0,22%, copertura di incentivi, oneri riflessi e IRAP.',
      evidence: 'Prospetti trasmessi prima dell’adozione, riscontro del revisore e verifica di fine esercizio. Nuovo parere in caso di difformità.' },
    { name: 'Comunità Montana della Valchiavenna', amount: 100448.60, act: 'G.E. 149 del 06/11/2026', review: '19 del 03/11/2026',
      schedule: 'Allegato A, p. 1, totale risorse stabili', area: 'employees', outcome: 'favorable',
      total: 188592.32, limit: 207494.11, fundNote: '€0,01 nel dettaglio variabile', limitNote: '€1,00 sul tetto adeguato, Allegato C da acquisire' },
    { name: 'Cremona', amount: 1888675, act: '519 del 25/03/2026', review: '70 del 04/06/2026',
      schedule: 'Relazione tecnico-finanziaria, Modulo I, sezione IV', total: 2518066, outcome: 'favorable', area: 'management' },
  ];
  for (const sample of samples) {
    const results = [];
    for (const source of ['internal','external']) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      const user = { id: randomUUID(), email: 'ufficio@example.invalid', user_metadata: {}, app_metadata: {}, aud: 'authenticated' };
      const entity = { id: randomUUID(), user_id: user.id, name: sample.name };
      const rows = new Map([2026,2027].map(year => {
        const fund = createEmptyFundData(year, entity.name);
        fund.metadata = { snapshotStatus: year === 2026 ? 'CLOSED' : 'OPEN' };
        if (year === 2026) {
          fund.annualData.art33ManualDecision = 'DO_NOT_APPLY';
          fund.annualData.hasDirigenza = false;
          fund.annualData.documentMetadata = { numeroDetermina: sample.act, numVerbaleRevisori: sample.review };
          fund.fondoAccessorioDipendenteData = { st_art79c1_art67c1_unicoImporto2017: sample.amount,
            st_art58c1_CCNL2026_incremento014_MS2021: 0, st_art60c2_CCNL2026_decurtazioneIndennitaComparto: 0 };
        }
        return [year, { entity_id: entity.id, current_year: year, user_id: user.id, email: user.email,
          role: 'GUEST', updated_at: new Date().toISOString(), b1i4_version: randomUUID(), fund_data: fund }];
      }));
      const original = JSON.stringify(rows.get(2026));
      const writes = [];
      const expires = Math.floor(Date.now()/1000)+3600;
      const token = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ exp: expires, sub: user.id })).toString('base64url'), 'local'].join('.');
      await page.addInitScript(({ user, entity, expires, token }) => {
        localStorage.setItem('sb-fondo03-auth-token', JSON.stringify({ user, expires_at: expires, expires_in: 3600, token_type: 'bearer', access_token: token, refresh_token: 'offline' }));
        localStorage.setItem('fl_last_context_' + user.id, JSON.stringify({ entityId: entity.id, year: 2027 }));
      }, { user, entity, expires, token });
      await page.route('**/*', async route => {
        const req = route.request(), address = new URL(req.url());
        if (address.origin === new URL(url).origin) return route.continue();
        if (address.origin !== api) return route.abort();
        const table = address.pathname.split('/').pop();
        let data = [];
        if (table === 'user') data = user;
        if (table === 'entities') data = [entity];
        if (table === 'profiles') data = { id: user.id, role: 'GUEST' };
        if (table === 'user_app_state') {
          const y = Number(address.searchParams.get('current_year')?.replace('eq.', ''));
          if (req.method() === 'PATCH') {
            writes.push(y);
            const row = { ...req.postDataJSON(), b1i4_version: randomUUID(), b1i4_expected: null, updated_at: new Date().toISOString() };
            rows.set(y, row);
          }
          data = y ? [rows.get(y)] : [...rows.values()];
          if (req.headers().accept?.includes('vnd.pgrst.object')) data = data[0];
        }
        await route.fulfill({ json: data });
      });
      try {
        await page.goto(url);
        await page.getByTestId('cta-open-fondo-tool').click();
        await page.getByTestId('btn-open-fondo-' + entity.id + '-2027').click();
        await page.getByTestId('nav-costituzione-personale').filter({ visible: true }).first().click();
        await page.getByLabel('Provenienza').selectOption(source);
        const amount = page.getByLabel('Parte stabile proposta', { exact: false });
        const act = page.getByLabel('Determina o atto di costituzione');
        const review = page.getByLabel('Verbale del revisore');
        if (source === 'internal') {
          await page.getByRole('button', { name: 'Recupera dati 2026 mancanti' }).click();
          await page.getByText('Pratica 2026 consultata.', { exact: false }).waitFor();
          assert.equal(Number(await amount.inputValue()), sample.amount);
          assert.equal(await act.inputValue(), sample.act);
          assert.equal(await review.inputValue(), sample.review);
        } else {
          await amount.fill(sample.amount.toLocaleString('it-IT', { minimumFractionDigits: 2 })); await act.fill(sample.act); await review.fill(sample.review);
        }
        await page.getByLabel('Prospetto · allegato').fill(sample.schedule);
        await page.getByLabel('Area contrattuale del verbale').selectOption(sample.area);
        await page.getByLabel('Esito del verbale').selectOption(sample.outcome);
        if (sample.previous) {
          await page.getByLabel('Eventuale atto precedente').fill(sample.previous);
          await page.getByLabel('Condizioni del revisore').fill(sample.conditions);
          await page.getByLabel('Atti ancora necessari').fill(sample.evidence);
        }
        await page.getByText('Altri dati dei prospetti 2026').click();
        await page.getByLabel('Totale del Fondo costituito').fill(String(sample.total));
        if (sample.limit) {
          await page.getByLabel('Trattamento accessorio soggetto').fill(String(sample.limit));
          await page.getByLabel('Rilievi su costituzione').fill(sample.fundNote);
          await page.getByLabel('Rilievi sul prospetto').fill(sample.limitNote);
        }
        const confirm = page.getByRole('button', { name: 'Conferma la parte stabile' });
        const certifiable = sample.outcome === 'favorable' && sample.area === 'employees';
        if (certifiable) { await confirm.click(); await page.getByText('Parte stabile confermata', {exact:true}).waitFor(); }
        else assert.equal(await confirm.isDisabled(), true);
        if (sample.area === 'management') await page.getByText('Questo verbale riguarda il personale dirigente.', { exact: false }).waitFor();
        await page.getByTestId('save-draft-btn').click();
        await page.waitForFunction(() => /Bozza salvata con conferma del server|Nessuna modifica da salvare/.test(document.body.innerText));
        assert.equal(JSON.stringify(rows.get(2026)), original);
        assert.ok(writes.length && writes.every(y => y === 2027));
        const saved = rows.get(2027).fund_data.annualData.aperturaFondo2027;
        assert.equal(saved.stableAmount, sample.amount);
        assert.equal(!!saved.confirmed, certifiable);
        assert.equal(saved.source, source);
        const { source: origin, ...common } = saved;
        assert.equal(saved.fundTotal, sample.total);
        assert.equal(saved.limitAmount, sample.limit);
        results.push(common);
        console.log(sample.name, source, saved.stableAmount, saved.confirmed ? 'confermato' : 'bozza');
      } catch (error) {
        console.error((await page.locator('body').innerText()).slice(0,1600)); throw error;
      } finally { await context.close(); }
    }
    assert.deepEqual(results[0], results[1]);
  }
} finally { await browser?.close(); await server.close(); }
