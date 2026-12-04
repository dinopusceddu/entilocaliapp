import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { seedVerification2027 } from './casi_verifica_art23_2027.mjs';

export const overtimeNames = ['Comune prova riduzione stabile', 'Comune prova stanziamento mancante',
  'Ente prova con dirigenza', 'Comune prova economie e incremento', 'Ente prova Valchiavenna',
  'Ente prova Cremona', 'Ente prova San Colombano'];

export function seedOvertime2027(fund, index) {
  seedVerification2027(fund, index < 4 ? 0 : index - 3);
  if (index >= 4) return;
  fund.fondoAccessorioDipendenteData.st_art79c1_art67c1_unicoImporto2017 = 175000;
  fund.annualData.fondoLavoroStraordinario = 10000;
  fund.annualData.quadroRisorse2027.evidence.dipendente.reason = 'Quota ordinaria €175.000. Incremento CCNL €1.400 escluso.';
  if (index === 1) {
    fund.fondoAccessorioDipendenteData.st_art79c1_art67c1_unicoImporto2017 = 180000;
    fund.annualData.quadroRisorse2027.evidence.dipendente.reason = 'Quota ordinaria €180.000. Incremento CCNL €1.400 escluso.';
    fund.fondoElevateQualificazioniData.ris_fondoPO2017 = 36000;
    delete fund.annualData.fondoLavoroStraordinario;
    delete fund.annualData.quadroRisorse2027.evidence.straordinario;
  }
  if (index === 2) {
    fund.annualData.hasDirigenza = true;
    fund.fondoAccessorioDipendenteData.st_art79c1_art67c1_unicoImporto2017 = 174000;
    fund.annualData.quadroRisorse2027.evidence.dipendente.reason = 'Quota ordinaria €174.000. Incremento CCNL €1.400 escluso.';
    fund.fondoDirigenzaData.st_art57c2a_CCNL2020_unicoImporto2020 = 1000;
    fund.annualData.quadroRisorse2027.evidence.dirigenza = { source: 'Prospetto sintetico dirigenza', reason: 'Quota soggetta', confirmed: true };
  }
}

export async function verifyOvertime2027({ entities, openSession, openFund, personnel, wizard, readRows, dir, nav }) {
  const before = structuredClone(await readRows());
  const sheet = page => page.locator('#risorse2027-straordinario');
  const review = page => page.locator('#verifica-art23-2027');
  const openReview = async page => {
    if (await review(page).getAttribute('open') === null) await review(page).locator('summary').click();
  };
  const verdict = page => page.getByTestId('art23-2027-verdict');
  const fundsRow = page => review(page).getByRole('row').filter({ hasText: 'Fondo dipendenti' }).getByRole('cell').first();
  async function enter(page) {
    await wizard(page);
    await page.getByRole('button', { name: 'Apri la scheda straordinario 2027' }).click();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).locator('summary').first()).toBeFocused();
  }
  async function save(page) {
    await sheet(page).getByRole('button', { name: 'Salva scheda straordinario' }).click();
    await expect(sheet(page).getByText('Scheda straordinario salvata nella pratica 2027.')).toBeVisible();
  }
  const returnToReview = page => sheet(page).getByRole('button', { name: 'Torna alla verifica complessiva' }).click();
  async function capture(page, name) {
    if (!dir) return;
    await sheet(page).evaluate(node => node.scrollIntoView({ block: 'start' }));
    await page.screenshot({path: dir + '/' + name});
  }
  const openGroup = (page, name) => sheet(page).getByText(name, { exact: true }).click();
  const amount = (page, name, value) => sheet(page).getByLabel(name).fill(String(value));
  const selection = (page, name, value) => sheet(page).getByLabel(name).selectOption(value);
  const first = await openSession();
  await openFund(first, entities[0]);
  await enter(first);
  await expect(first.getByTestId('overtime-ordinary')).toHaveText('€ 10.000,00');
  await openGroup(first, 'Riduzione stabile dello straordinario');
  await amount(first, 'Importo della riduzione stabile', '2000');
  await amount(first, 'Atto della riduzione stabile', 'Atto sintetico 2027 R-1');
  await selection(first, 'La quota è già nella parte stabile consolidata?', 'false');
  await selection(first, 'Lo stanziamento di partenza è già al netto della riduzione?', 'false');
  await expect(first.getByTestId('overtime-preview')).toContainText(/Ordinario risultante € 8\.?000,00/);
  await expect(first.getByTestId('overtime-preview')).toContainText(/parte stabile € 2\.?000,00/);
  await expect(first.getByTestId('overtime-preview')).toContainText('Totale soggetto dopo la proposta € 215.000,00');
  await capture(first, 'prima-della-conferma.png');
  await sheet(first).getByRole('button', { name: 'Conferma riduzione stabile' }).click();
  await save(first);
  await expect(first.getByTestId('overtime-ordinary')).toHaveText(/8\.?000,00/);
  await returnToReview(first);
  await expect(fundsRow(first)).toHaveText('€ 177.000,00');
  await expect(first.getByTestId('art23-2027-current')).toHaveText('€ 215.000,00');
  await expect(verdict(first)).toContainText(/5\.?000,00/);
  if (dir) {
    await review(first).evaluate(node => node.scrollIntoView({ block: 'start' }));
    await first.screenshot({path: dir + '/dopo-la-conferma.png'});
  }
  await nav(first, 'nav-cabina-regia').click();
  await expect(first.getByTestId('cabina-art23-2027')).toContainText(/5\.?000,00/);
  await first.close();
  const mainKey = entities[0].id + ':2027';
  const saved = structuredClone((await readRows()).get(mainKey).fund_data);
  const fresh = await openSession();
  await openFund(fresh, entities[0]);
  await personnel(fresh);
  await openReview(fresh);
  await review(fresh).getByRole('button', { name: 'Verifica Lavoro straordinario' }).click();
  await expect(fresh.getByTestId('overtime-ordinary')).toHaveText(/8\.?000,00/);
  await save(fresh);
  assert.deepEqual((await readRows()).get(mainKey).fund_data, saved);
  await fresh.close();

  const missing = await openSession();
  await openFund(missing, entities[1]);
  await personnel(missing);
  await openReview(missing);
  await expect(verdict(missing)).toContainText('Verifica da completare');
  await expect(missing.getByTestId('art23-2027-current')).toHaveText('€ 216.000,00');
  await review(missing).getByRole('button', { name: 'Verifica Lavoro straordinario' }).click();
  await amount(missing, 'Stanziamento ordinario di partenza', 3000);
  await amount(missing, 'Atto e riferimento · Lavoro straordinario', 'Bilancio sintetico 2027, capitolo S');
  await amount(missing, 'Motivi, quote già comprese e dati da acquisire · Lavoro straordinario', 'Quota ordinaria rilevante');
  await sheet(missing).getByRole('checkbox', { name: /Ho verificato sugli atti/ }).check();
  await save(missing);
  await returnToReview(missing);
  await expect(missing.getByTestId('art23-2027-current')).toHaveText('€ 219.000,00');
  await expect(verdict(missing)).toContainText(/1\.?000,00/);
  await review(missing).getByRole('button', { name: 'Verifica Lavoro straordinario' }).click();
  await openGroup(missing, 'Risorse da specifiche disposizioni di legge');
  async function addSpecial(index, kind, value, title) {
    await sheet(missing).getByRole('button', { name: 'Aggiungi risorsa specifica' }).click();
    const row = sheet(missing).getByRole('group', { name: 'Risorsa specifica ' + index });
    await row.getByLabel('Fattispecie').selectOption(kind);
    await row.getByLabel('Importo della risorsa specifica').fill(String(value));
    await row.getByLabel('Titolo di finanziamento e atto di assegnazione').fill(title);
    await row.getByLabel('Trattamento ai fini del limite').selectOption('excluded');
    return row;
  }
  const excluded = await addSpecial(1, 'elezioni', 800, 'Decreto sintetico E-1, rimborso statale consultazione');
  await excluded.getByLabel('Titolo di esclusione dal limite').fill('Riscontro sintetico R-1, copertura integrale a carico dello Stato');
  await excluded.getByRole('button', { name: 'Conferma risorsa specifica' }).click();
  await expect(missing.getByTestId('overtime-excluded')).toHaveText('€ 800,00');
  await returnToReview(missing);
  await expect(missing.getByTestId('art23-2027-current')).toHaveText('€ 219.000,00');
  await review(missing).getByRole('button', { name: 'Verifica Lavoro straordinario' }).click();
  const pending = await addSpecial(2, 'calamita', 400, 'Ordinanza sintetica C-1');
  await expect(pending.getByRole('button', { name: 'Conferma risorsa specifica' })).toBeDisabled();
  await expect(pending).toContainText('Acquisire il titolo di esclusione');
  await save(missing);
  await returnToReview(missing);
  await expect(verdict(missing)).toContainText('Verifica da completare');
  await missing.close();

  for (const index of [2, 3]) {
    const page = await openSession();
    await openFund(page, entities[index]);
    await enter(page);
    if (index === 3) {
      await openGroup(page, 'Economie accertate a consuntivo');
      await amount(page, 'Economie complessive', 2000);
      await amount(page, 'Esercizio di provenienza', 2026);
      await amount(page, 'Quota già utilizzata', 0);
      await expect(sheet(page).getByRole('button', { name: 'Conferma economie a consuntivo' })).toBeDisabled();
      await amount(page, 'Atto di accertamento a consuntivo', 'Atto sintetico C-20, consuntivo 2026');
      await expect(page.getByTestId('overtime-preview')).toContainText(/Parte variabile € 2\.?000,00/);
      await sheet(page).getByRole('button', { name: 'Conferma economie a consuntivo' }).click();
      await save(page);
      await amount(page, 'Economie complessive', 2500);
      await amount(page, 'Quota già utilizzata', 1000);
      await expect(page.getByTestId('overtime-preview')).toContainText(/Parte variabile € 1\.?500,00/);
      await sheet(page).getByRole('button', { name: 'Conferma economie a consuntivo' }).click();
      await save(page);
      await returnToReview(page);
      await expect(review(page).getByRole('row').filter({ hasText: 'Fondo dipendenti' }).getByRole('cell').nth(1)).toHaveText(/2\.?900,00/);
    }
    await openGroup(page, 'Incremento ordinario delle risorse');
    await amount(page, 'Incremento ordinario', 1000);
    await amount(page, 'Atto di finanziamento e copertura', 'Atto sintetico I-1');
    await selection(page, 'Lo stanziamento di partenza comprende già l’incremento?', 'false');
    const confirm = sheet(page).getByRole('button', { name: 'Conferma incremento ordinario' });
    if (index === 2) {
      await amount(page, 'Incremento ordinario', 6000);
      await expect(sheet(page)).toContainText('L’incremento proposto supera il limite');
      await expect(confirm).toBeDisabled();
      await amount(page, 'Incremento ordinario', 1000);
    }
    if (index === 3) {
      await amount(page, 'Quota finanziata con riduzione del Fondo', 1000);
      await expect(confirm).toBeDisabled();
      await expect(sheet(page)).toContainText('Acquisire la previa contrattazione integrativa');
      await save(page);
      await expect(page.getByTestId('overtime-ordinary')).toHaveText('€ 10.000,00');
      await amount(page, 'Estremi della previa contrattazione integrativa', 'Contratto integrativo sintetico CCI-1');
    }
    await confirm.click();
    await save(page);
    await expect(page.getByTestId('overtime-ordinary')).toHaveText('€ 11.000,00');
    await returnToReview(page);
    await expect(fundsRow(page)).toHaveText('€ 174.000,00');
    await expect(page.getByTestId('art23-2027-current')).toHaveText(index === 2 ? '€ 216.000,00' : '€ 215.000,00');
    await page.close();
  }
  for (const [index, entity] of entities.entries()) {
    if (index < 4) continue;
    const page = await openSession();
    await openFund(page, entity);
    await personnel(page);
    await openReview(page);
    await expect(verdict(page)).toContainText('Verifica da completare');
    await expect(sheet(page).getByLabel('Stanziamento ordinario di partenza')).toHaveValue('');
    await page.close();
  }
  const after = await readRows();
  for (const [index, entity] of entities.entries()) {
    assert.deepEqual(after.get(entity.id + ':2026'), before.get(entity.id + ':2026'));
    if (index >= 4) assert.deepEqual(after.get(entity.id + ':2027'), before.get(entity.id + ':2027'));
  }
  console.log('Riduzione €2.000: straordinario €8.000, Fondo rilevante €177.000, totale €215.000, margine €5.000. Salvataggio ripetuto e accesso pulito.');
  console.log('Economie €2.000, poi residuo €1.500; incrementi con e senza dirigenza; ordinario mancante recuperato e titoli distinti. Cabina, isolamento e 2026 chiuso verificati.');
}
