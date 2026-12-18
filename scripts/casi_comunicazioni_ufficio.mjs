import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { verifyOfficePareri } from './casi_pareri_ufficio.mjs';

export async function verifyOfficeCommunications({ browser, url, admin, api, adminsOnly = false, feedbackOnly = false, pareriOnly = false, bulkOnly = false }) {
  assert(admin, 'Usare il progetto Supabase di staging');
  const tag = randomUUID().slice(0, 12);
  async function create(role, suffix) {
    const email = 'ufficio16-' + tag + '-' + suffix + '@example.com';
    const password = randomUUID();
    const res = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    assert(!res.error, res.error?.message);
    const id = res.data.user.id;
    const profile = await admin.from('profiles').update({ role }).eq('id', id).select('id').single();
    assert(!profile.error, profile.error?.message);
    return { id, email, password };
  }
  async function login(account, configurePage) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await context.route('**/*', route => {
      const origin = new URL(route.request().url()).origin;
      return origin === api || origin === new URL(url).origin ? route.continue() : route.abort();
    });
    await configurePage?.(page);
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
    await page.locator('input[type=email]').fill(account.email);
    await page.locator('input[type=password]').fill(account.password);
    await page.locator('button[type=submit]').click();
    await page.getByTestId('app-ready').waitFor();
    return page;
  }
  const administrator = await create('ADMIN', 'admin');
  const recipient = await create('GUEST', 'destinatario');
  const third = await create('GUEST', 'terzo');
  const sender = await login(administrator);
  async function verifyRoles() {
    const ownA = { id:randomUUID(), name:'Ente sintetico A ' + tag, user_id:recipient.id };
    const ownB = { id:randomUUID(), name:'Ente sintetico B ' + tag, user_id:third.id };
    const inserted = await admin.from('entities').insert([ownA,ownB]);
    assert(!inserted.error,inserted.error?.message);
    await sender.getByTestId('card-gestione-utenti').click();
    const row = sender.getByRole('row').filter({ hasText:third.email });
    await row.getByRole('button',{name:'Promuovi'}).click();
    await expect(row.getByText('ADMIN',{exact:true})).toBeVisible();
    const promoted = await login(third);
    await expect(promoted.getByTestId('card-gestione-utenti')).toBeVisible();
    await row.getByRole('button',{name:'Retrocedi'}).click();
    await expect(row.getByText('GUEST',{exact:true})).toBeVisible();
    const demoted = await login(third);
    await expect(demoted.getByTestId('card-gestione-utenti')).toHaveCount(0);
    await demoted.getByTestId('cta-open-fondo-tool').click();
    await expect(demoted.getByText(ownB.name,{exact:true})).toBeVisible();
    await expect(demoted.getByText(ownA.name,{exact:true})).toHaveCount(0);
    console.log('Gestione utenti staging: promozione, revoca ruolo e nuovo accesso verificati su account sintetico', tag);
  }
  if (adminsOnly) {
    await verifyRoles();
    await sender.getByRole('button',{name:/Nuovo Utente/}).click();
    const UIAccount = {email:'ufficio16-' + tag + '-creato@example.com',password:randomUUID()};
    await sender.getByPlaceholder('email@esempio.it').fill(UIAccount.email);
    await sender.getByPlaceholder('password123').fill(UIAccount.password);
    await sender.getByRole('button',{name:'Crea Utente',exact:true}).click();
    const created = sender.getByRole('row').filter({hasText:UIAccount.email});
    await expect(created).toBeVisible({timeout:15000});
    await login(UIAccount);
    const newPassword = randomUUID();
    await created.getByTitle('Cambia Password').click();
    await sender.getByPlaceholder('Nuova password sicura').fill(newPassword);
    await sender.getByRole('button',{name:'Aggiorna Password',exact:true}).click();
    await expect(sender.getByText(/Password aggiornata per/)).toBeVisible({timeout:15000});
    await login({...UIAccount,password:newPassword});
    const ordinary = createClient(api,process.env.VITE_SUPABASE_ANON_KEY,{auth:{persistSession:false}});
    const prior = await ordinary.auth.signInWithPassword(UIAccount);
    assert.equal(prior.error?.code,'invalid_credentials');
    console.log('Gestione utenti staging: creazione e nuova password da interfaccia a buon fine; credenziale precedente respinta.');
    return;
  }
  if (pareriOnly) return verifyOfficePareri({page:sender,login,admin,api,administrator,reader:recipient,tag});
  if (feedbackOnly) {
    const prerequisite = await admin.from('app_feedback').select('id').limit(0);
    assert(!prerequisite.error, 'Prerequisito app_feedback staging: ' + prerequisite.error?.code + ' ' + prerequisite.error?.message);
    const title = 'Feedback sintetico prova ufficio ' + tag;
    const feedbackPage = async account => {
      const page = await login(account);
      await page.getByTestId('card-comunicazioni').click();
      await page.getByTestId('nav-feedback').filter({visible:true}).first().click();
      return page;
    };
    const reviewer = await feedbackPage(recipient);
    await reviewer.getByPlaceholder('Es: Errore nel calcolo del limite Art. 23').pressSequentially(title);
    await reviewer.getByPlaceholder('Descrivi il problema o la richiesta nel dettaglio...').pressSequentially('Segnalazione sintetica sul prospetto');
    const [sent] = await Promise.all([
      reviewer.waitForResponse(r => r.url().includes('/rest/v1/app_feedback') && r.request().method() === 'POST',{timeout:12000}),
      reviewer.getByRole('button',{name:'Invia Segnalazione'}).click(),
    ]);
    assert(sent.ok(),'POST app_feedback staging: ' + sent.status() + ' ' + (await sent.text()));
    await expect(reviewer.getByRole('heading',{name:'Segnalazione Inviata!'})).toBeVisible({timeout:10000});
    await sender.getByTestId('card-comunicazioni').click();
    await sender.getByTestId('nav-feedbackAdmin').filter({visible:true}).first().click();
    await sender.getByText(title,{exact:true}).click();
    await sender.locator('select').filter({visible:true}).last().selectOption({label:'In Lavorazione'});
    await sender.getByPlaceholder('Inserisci note tecniche o commenti sulla risoluzione...').fill('Presa in carico per il solo collaudo');
    await sender.getByRole('button',{name:'Salva Modifiche',exact:true}).click();
    await expect(async () => {
      const {data,error} = await admin.from('app_feedback').select('admin_notes').eq('title',title).single();
      assert(!error,error?.message);
      assert.equal(data.admin_notes,'Presa in carico per il solo collaudo');
    }).toPass({timeout:12000});
    const restored = await feedbackPage(recipient);
    const ownRow = restored.getByRole('heading',{name:title,exact:true}).locator('..');
    await expect(ownRow).toContainText('IN_PROGRESS');
    const other = await feedbackPage(third);
    await expect(other.getByText(title,{exact:true})).toHaveCount(0);
    const freshAdmin = await login(administrator);
    await freshAdmin.getByTestId('card-comunicazioni').click();
    await freshAdmin.getByTestId('nav-feedbackAdmin').filter({visible:true}).first().click();
    await freshAdmin.getByText(title,{exact:true}).click();
    await expect(freshAdmin.getByPlaceholder('Inserisci note tecniche o commenti sulla risoluzione...')).toHaveValue('Presa in carico per il solo collaudo');
    const dir = process.env.FONDO04_SCREENSHOTS;
    if (dir) {
      await mkdir(dir,{recursive:true});
      await freshAdmin.screenshot({path:join(dir,'feedback-presa-in-carico.png')});
      await restored.screenshot({path:join(dir,'feedback-stato-segnalante.png')});
    }
    const ordinary = createClient(api, process.env.VITE_SUPABASE_ANON_KEY, {auth:{persistSession:false}});
    const { error: signInError } = await ordinary.auth.signInWithPassword({email:recipient.email,password:recipient.password});
    assert(!signInError,signInError?.message);
    const privateColumn = await ordinary.from('app_feedback').select('admin_notes').eq('title',title);
    assert.equal(privateColumn.error?.code,'42501');
    const adminOnly = await ordinary.rpc('list_app_feedback_admin');
    assert.equal(adminOnly.error?.code,'42501');
    console.log('Feedback staging: invio, presa in carico, nota, visibilità soltanto al segnalante e al ruolo amministratore', tag);
    return;
  }
  async function markMenu(page) {
    await page.getByTestId('app-ready').click();
    await page.getByTestId('app-ready').locator('..').getByRole('button', { name: /^Notifiche(?:\s+\d+)?$/ }).click();
  }
  if (bulkOnly) {
    await verifyBulk();
    return;
  }
  await sender.route(/\/rest\/v1\/(messages|notifications)(?:\?|$)/, route => {
    if (route.request().method() === 'POST' && route.request().postDataJSON().user_id !== recipient.id)
      return route.abort();
    return route.fallback();
  });
  await sender.getByTestId('card-comunicazioni').click();
  await sender.getByRole('heading', { name: 'Bacheca Messaggi' }).waitFor();
  const subject = 'Prova sintetica messaggio ' + tag;
  const notice = 'Prova sintetica notifica ' + tag;
  async function chooseRecipient(page) {
    const picker = page.getByPlaceholder('Cerca utente per email...');
    await expect(async () => {
      if (await page.getByText(recipient.email, { exact:true }).isVisible() && !await picker.isVisible()) return;
      if (!await picker.isVisible()) await page.getByText(/^(Tutti gli utenti \(Globale\)|Seleziona destinatario)$/).first().click({timeout:2000});
      await picker.fill(recipient.email, {timeout:2000});
      await page.getByText(recipient.email, { exact:true }).evaluate(option => option.click(), undefined, {timeout:2000});
      await expect(picker).toHaveCount(0, {timeout:1000});
      await expect(page.getByText(recipient.email, { exact:true })).toBeVisible({timeout:1000});
    }).toPass({timeout:12000});
  }
  const enterMessage = async (titleHint, title, bodyHint) => {
    await chooseRecipient(sender);
    const titleField = sender.getByPlaceholder(titleHint);
    const bodyField = sender.getByPlaceholder(bodyHint);
    await expect(async () => {
      await titleField.fill('');
      await titleField.pressSequentially(title);
      await bodyField.fill('');
      await bodyField.pressSequentially('Solo destinatario sintetico');
      await expect(titleField).toHaveValue(title,{timeout:1000});
      await expect(bodyField).toHaveValue('Solo destinatario sintetico',{timeout:1000});
    }).toPass({timeout:8000});
    await chooseRecipient(sender);
    await expect(titleField).toHaveValue(title);
    await expect(bodyField).toHaveValue('Solo destinatario sintetico');
  };
  await enterMessage('Es: Aggiornamento CCNL', subject, 'Scrivi qui il corpo del messaggio...');
  async function send(table) {
    const [response] = await Promise.all([
      sender.waitForResponse(r => r.url().includes('/rest/v1/' + table) && r.request().method() === 'POST', { timeout: 10000 }),
      sender.getByRole('button', { name: 'Invia Ora' }).evaluate(button => {
        if (!button.form?.checkValidity()) throw new Error('Campi non validi: ' + [...(button.form?.querySelectorAll(':invalid') ?? [])].map(field => field.placeholder).join(', '));
        button.form.requestSubmit(button);
      }),
    ]);
    assert(response.ok(), table + ' POST ' + response.status() + ' ' + (await response.text()));
  }
  await send('messages');
  const checkSent = async (table, title) => {
    const result = await admin.from(table).select('id,user_id').eq('title', title).maybeSingle();
    assert(!result.error, result.error?.message);
    assert.equal(result.data?.user_id, recipient.id, table + ' consegnata al solo destinatario sintetico');
    return result.data.id;
  };
  let messageId;
  await expect(async () => { messageId = await checkSent('messages', subject); }).toPass({ timeout: 12000 });
  await sender.getByTestId('nav-notifications').filter({visible:true}).first().click();
  await sender.getByPlaceholder('Es: Riorganizzazione Fondi').waitFor();
  await enterMessage('Es: Riorganizzazione Fondi', notice, 'Scrivi qui il messaggio...');
  await send('notifications');
  let notificationId;
  await expect(async () => { notificationId = await checkSent('notifications', notice); }).toPass({ timeout: 12000 });
  const thirdPage = await login(third);
  await thirdPage.getByTestId('card-comunicazioni').click();
  await expect(thirdPage.getByText(subject, { exact:true })).toHaveCount(0);
  await thirdPage.getByTestId('nav-notifications').filter({visible:true}).first().click();
  await expect(thirdPage.getByText(notice,{exact:true})).toHaveCount(0);
  const target = await login(recipient);
  await target.getByTestId('card-comunicazioni').click();
  await expect(target.getByText(subject,{exact:true})).toBeVisible();
  await target.getByText(subject,{exact:true}).locator('../../..').getByRole('button',{name:'Segna come letto'}).click();
  await markMenu(target);
  const card = target.getByRole('heading',{name:notice}).locator('..');
  await expect(card).toBeVisible();
  const failed = async route => route.request().method() === 'POST'
    ? route.fulfill({ status:503, json:{message:'Interruzione simulata per prova ufficio'} })
    : route.fallback();
  await target.route('**/rest/v1/notification_reads*', failed);
  await card.getByTitle('Segna come letta').click();
  await expect(target.getByRole('alert')).toContainText('registrare la lettura');
  await expect(card).toBeVisible();
  await target.unroute('**/rest/v1/notification_reads*', failed);
  await card.getByTitle('Segna come letta').click();
  await expect(card).toHaveCount(0);
  await target.context().close();
  const fresh = await login(recipient);
  await markMenu(fresh);
  await expect(fresh.getByRole('heading',{name:notice})).toHaveCount(0);
  for (const [table, key, id] of [['message_reads','message_id',messageId],['notification_reads','notification_id',notificationId]]) {
    const result = await admin.from(table).select('user_id').eq(key,id);
    assert.deepEqual(result.data,[{user_id:recipient.id}]);
  }
  await verifyBulk();
  console.log('Comunicazioni staging: invii individuali, altro utente escluso, letture persistenti e conservazione contatore dopo errore simulato', tag);

  async function verifyBulk() {
    const bulkTitles = ['Notifica cumulativa A ' + tag, 'Notifica cumulativa B ' + tag];
    const bulk = await admin.from('notifications').insert(bulkTitles.map(title => ({
      user_id:recipient.id, title, message:'Prova sintetica della lettura cumulativa', author_id:administrator.id,
    }))).select('id');
    assert(!bulk.error,bulk.error?.message);
    const bulkPage = await login(recipient);
    await markMenu(bulkPage);
    for (const title of bulkTitles) await expect(bulkPage.getByRole('heading',{name:title})).toBeVisible();
    await bulkPage.getByRole('button',{name:'Segna tutte come lette'}).click();
    await expect(bulkPage.getByText('Non hai nuove notifiche.',{exact:true})).toBeVisible();
    const bulkReads = await admin.from('notification_reads').select('notification_id').eq('user_id',recipient.id)
      .in('notification_id',bulk.data.map(row => row.id));
    assert.equal(bulkReads.data?.length,2);
    const afterBulk = await login(recipient);
    await markMenu(afterBulk);
    for (const title of bulkTitles) await expect(afterBulk.getByRole('heading',{name:title})).toHaveCount(0);
    console.log('Notifiche staging: lettura cumulativa di due notifiche, archivio e nuovo accesso verificati', tag);
  }
}
