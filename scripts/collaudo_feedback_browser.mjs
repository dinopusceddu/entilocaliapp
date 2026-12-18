import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';

const published = 'https://entilocaliapp.fpcgillombardia.workers.dev';
const productionApi = 'https://yggokplxleredipknfbq.supabase.co';
const candidateApi = 'https://feedback-passo17.invalid';
const isFeedback = (response, method, operation = 'app_feedback') =>
  response.request().method() === method &&
  new URL(response.url()).pathname === '/rest/v1/' + operation;

export async function startBrowser({ api, token, roles, add, request, ok }) {
  process.env.VITE_SUPABASE_URL = candidateApi;
  process.env.VITE_SUPABASE_ANON_KEY = 'synthetic-only';
  const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  } catch (error) {
    await server.close();
    throw error;
  }
  const vite = new URL(server.resolvedUrls.local[0]).origin;
  const cachedAssets = new Map();
  let publishedBundle;
  let oldTab;
  let oldRow;

  async function open(flavor, account, adminView) {
    const origin = flavor === 'pubblicato' ? published : vite;
    const supabase = flavor === 'pubblicato' ? productionApi : candidateApi;
    const access_token = token(account);
    const user = { id: account.id, email: account.email, aud: 'authenticated',
      role: 'authenticated', app_metadata: {}, user_metadata: { full_name: 'Collaudo Feedback' } };
    const session = { access_token, refresh_token: 'synthetic', token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, user };
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    await page.addInitScript(({ origin, key, session }) => {
      if (location.origin === origin) localStorage.setItem(key, JSON.stringify(session));
    }, { origin, key: 'sb-' + new URL(supabase).hostname.split('.')[0] + '-auth-token', session });
    await page.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      const path = url.pathname;
      if (url.origin === supabase) {
        if (path === '/rest/v1/app_feedback' || /^\/rest\/v1\/rpc\/(list|update|delete)_app_feedback_admin$/.test(path)) {
          const localUrl = api + path.slice('/rest/v1'.length) + url.search;
          const incoming = req.headers();
          const headers = { Authorization: 'Bearer ' + access_token };
          for (const name of ['accept', 'prefer', 'content-type', 'range', 'range-unit']) {
            if (incoming[name]) headers[name] = incoming[name];
          }
          const response = await fetch(localUrl, { method: req.method(), headers, body: req.postData() ?? undefined });
          return route.fulfill({ status: response.status,
            contentType: response.headers.get('content-type') ?? undefined,
            body: Buffer.from(await response.arrayBuffer()) });
        }
        if (path === '/rest/v1/profiles') {
          const profile = { id: account.id, role: account.role, full_name: 'Collaudo Feedback', email: account.email };
          return route.fulfill({ json: req.headers().accept?.includes('object') ? profile : [profile] });
        }
        if (path === '/auth/v1/user') return route.fulfill({ json: user });
        return route.fulfill({ json: [] });
      }
      if (url.origin === vite) return route.continue();
      if (url.origin === published && req.method() === 'GET') {
        if (!cachedAssets.has(req.url())) {
          const response = await route.fetch({ timeout: 20000, maxRedirects: 0 });
          const content = await response.body();
          cachedAssets.set(req.url(), { status: response.status(),
            contentType: response.headers()['content-type'], body: content });
          if (/^\/assets\/index-[\w-]+\.js$/.test(path)) {
            assert(content.includes(Buffer.from('from("app_feedback")')));
            publishedBundle = { path, sha256: createHash('sha256').update(content).digest('hex') };
          }
        }
        return route.fulfill(cachedAssets.get(req.url()));
      }
      return route.abort();
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('card-comunicazioni').click({ timeout: 25000 });
    const nav = page.getByTestId(adminView ? 'nav-feedbackAdmin' : 'nav-feedback').filter({ visible: true }).first();
    await nav.click();
    return page;
  }

  async function adminItem(page, title) {
    await page.getByText(title, { exact: true }).click({ timeout: 12000 });
    const notes = page.getByPlaceholder('Inserisci note tecniche o commenti sulla risoluzione...');
    await expect(notes).toBeVisible();
    return notes;
  }

  async function submit(page, title) {
    await page.getByPlaceholder('Es: Errore nel calcolo del limite Art. 23').fill(title);
    await page.getByPlaceholder('Descrivi il problema o la richiesta nel dettaglio...').fill('Descrizione sintetica');
    const [response] = await Promise.all([
      page.waitForResponse(r => isFeedback(r, 'POST')),
      page.getByRole('button', { name: 'Invia Segnalazione' }).click(),
    ]);
    assert(response.ok(), await response.text());
    await expect(page.getByRole('heading', { name: 'Segnalazione Inviata!' })).toBeVisible();
    return response.json();
  }

  async function save(page, flavor, note, status) {
    await page.locator('select').filter({ visible: true }).last().selectOption(status);
    await page.getByPlaceholder('Inserisci note tecniche o commenti sulla risoluzione...').fill(note);
    const [response] = await Promise.all([
      page.waitForResponse(r => flavor === 'pubblicato'
        ? isFeedback(r, 'PATCH') : isFeedback(r, 'POST', 'rpc/update_app_feedback_admin')),
      page.getByRole('button', { name: 'Salva Modifiche', exact: true }).click(),
    ]);
    return response;
  }

  async function remove(page, flavor) {
    await page.getByRole('button', { name: 'Elimina', exact: true }).click();
    const [response] = await Promise.all([
      page.waitForResponse(r => flavor === 'pubblicato'
        ? isFeedback(r, 'DELETE') : isFeedback(r, 'POST', 'rpc/delete_app_feedback_admin')),
      page.getByRole('button', { name: 'Conferma', exact: true }).click(),
    ]);
    return response;
  }

  async function run(flavor, phase) {
    const title = 'Feedback sintetico ' + flavor + ' ' + phase;
    const sent = await open(flavor, roles.reporter, false);
    const inserted = await submit(sent, title);
    await sent.close();
    const manager = await open(flavor, roles.manager, true);
    const notes = await adminItem(manager, title);
    await expect(notes).toHaveValue('');
    const note = 'nota privata ' + title;
    const first = await save(manager, flavor, note, 'IN_PROGRESS');
    assert(first.ok(), await first.text());
    const reporter = await open(flavor, roles.reporter, false);
    const ownRow = reporter.getByRole('heading', { name: title, exact: true }).locator('..');
    await expect(ownRow).toContainText('IN_PROGRESS');
    await expect(reporter.getByText(note, { exact: true })).toHaveCount(0);
    const outsider = await open(flavor, roles.outsider, false);
    await expect(outsider.getByText(title, { exact: true })).toHaveCount(0);
    await outsider.close();
    await reporter.close();
    await manager.close();

    const fresh = await open(flavor, roles.manager, true);
    await expect(await adminItem(fresh, title)).toHaveValue(note);
    const changed = await save(fresh, flavor, note + ' aggiornata', 'RESOLVED');
    assert(changed.ok(), await changed.text());
    const current = ok(await request('/rpc/list_app_feedback_admin', { user: roles.manager }))
      .find(row => row.id === inserted.id);
    assert.equal(current?.status, 'RESOLVED');
    assert.equal(current?.admin_notes, note + ' aggiornata');
    await expect(fresh.getByRole('button', { name: 'Salva Modifiche', exact: true })).toBeEnabled();
    const deletion = await remove(fresh, flavor);
    assert(deletion.ok(), await deletion.text());
    await expect(fresh.getByText(title, { exact: true })).toHaveCount(0);
    assert(!ok(await request('/rpc/list_app_feedback_admin', { user: roles.manager })).some(row => row.id === inserted.id));
    await fresh.close();
    console.log('Chrome ' + flavor + ' / ' + phase + ': invio, lettura, presa in carico, modifica, eliminazione e visibilità superati');
  }

  return {
    async compatibility() {
      await run('pubblicato', 'convivenza');
      assert(publishedBundle);
      console.log('Bundle pubblicato verificato: ' + publishedBundle.path + ' SHA-256 ' + publishedBundle.sha256);
      await run('candidato', 'convivenza');
      oldRow = await add('Prova scheda precedente ancora aperta');
      oldTab = await open('pubblicato', roles.manager, true);
      await adminItem(oldTab, oldRow.title);
    },
    async restricted() {
      await run('candidato', 'finale');
      const response = await save(oldTab, 'pubblicato', 'tentativo scheda precedente', 'IN_PROGRESS');
      assert.equal(response.status(), 403);
      await expect(oldTab.getByRole('button', { name: 'Salva Modifiche', exact: true })).toBeEnabled();
      const deletion = await remove(oldTab, 'pubblicato');
      assert.equal(deletion.status(), 204);
      await expect(oldTab.getByText(oldRow.title, { exact: true })).toHaveCount(0);
      const retained = ok(await request('/rpc/list_app_feedback_admin', { user: roles.manager }))
        .find(row => row.id === oldRow.id);
      assert.equal(retained?.status, 'OPEN');
      assert.equal(retained?.admin_notes, null);
      console.log('Scheda pubblicata rimasta aperta: PATCH 403, DELETE 204 senza cancellazione; la UI rimuove la riga');
    },
    async restored() {
      await run('pubblicato', 'ritorno dopo il ripristino');
      await oldTab.close();
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}
