import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { usesNames, seedUses2027 } from './casi_utilizzi_2027.mjs';

export const allocationNames = ['Comune prova riparto 2027', 'Comune prova isolamento riparto 2027', ...usesNames.slice(3)];

export function seedAllocation2027(fund, index, year) {
  seedUses2027(fund, index < 2 ? 0 : index + 1, year);
}

export async function verifyAllocation2027({ entities, openSession, openFund, personnel, wizard, readRows, dir, nav }) {
  const snapshot = structuredClone(await readRows());
  const mainKey = entities[0].id + ':2027';
  const form = page => page.locator('#prospetto-utilizzo-2027');
  const sheet = page => page.locator('#prospetto-costituzione-2027');
  const uses = page => page.locator('#disponibilita-contrattazione-2027');
  const row = (page, label) => form(page).getByTestId('allocation-row').filter({ has: page.locator('summary').filter({ hasText: label }) });
  const read = (page, field, value) => expect(page.getByTestId(field)).toHaveText(value);
  async function expand(details) {
    if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
  }
  const fill = (locator, label, value) => locator.getByLabel(label, { exact: true }).fill(String(value));
  async function add(page, institute, source, proposed) {
    await form(page).getByRole('button', { name: 'Aggiungi destinazione' }).click();
    const item = form(page).getByTestId('allocation-row').last();
    await expand(item);
    const id = await item.getAttribute('id');
    const exact = page.locator('[id="' + id + '"]');
    await exact.getByLabel('Istituto', { exact: true }).selectOption(institute);
    await exact.getByLabel('Fonte di finanziamento', { exact: true }).selectOption(source);
    await fill(exact, 'Importo proposto', proposed);
    await fill(exact, 'Riferimento della destinazione', 'Proposta sintetica P1/2027');
    await exact.locator(':scope > summary').click();
    return exact;
  }
  async function edit(item, value) {
    await expand(item);
    await fill(item, 'Importo proposto', value);
    await item.locator(':scope > summary').click();
  }
  async function save(page) {
    await form(page).getByRole('button', { name: 'Salva il riparto 2027' }).click();
    await expect(form(page).getByText('Riparto salvato nella pratica 2027.')).toBeVisible();
  }
  async function image(page, name) {
    if (!dir) return;
    await form(page).evaluate(node => node.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => window.scrollBy(0, -135));
    await page.screenshot({path: dir + '/' + name});
  }

  const page = await openSession();
  await openFund(page);
  await wizard(page);
  await page.getByRole('button', { name: 'Riprendi la costituzione del Fondo 2027' }).click();
  await expand(sheet(page));
  await sheet(page).getByRole('button', { name: 'Calcola le risorse disponibili per la contrattazione' }).click();
  await uses(page).getByRole('button', { name: 'Apri il prospetto di utilizzo 2027' }).click();
  await expect(form(page)).toBeFocused();
  await read(page, 'allocation-available', '€ 77.000,00');
  const reserved = row(page, 'Dipendenti incaricati delle funzioni tecniche');
  await expand(reserved);
  await expect(reserved).toContainText('Accertamento sintetico L1');
  await expect(reserved).toContainText(/Quota vincolata € 2\.?000,00/);
  await reserved.locator(':scope > summary').click();
  const perf = await add(page, 'organisational', 'variable', 1400);
  const responsibility = await add(page, 'responsibilities', 'variable', 1200);
  const welfare = await add(page, 'welfare', 'variable', 2400);
  const stable = await add(page, 'individual', 'stable', 70000);
  await read(page, 'allocation-reconciled', '€ 77.000,00');
  await read(page, 'allocation-status', 'Riparto quadrato con rilievi').catch(async error => {
    console.error((await form(page).innerText()).slice(0, 2300));
    console.error((await uses(page).innerText()).slice(0, 1350));
    throw error;
  });
  await expect(page.getByTestId('allocation-check-majority')).toContainText('Rispettato');
  await expect(page.getByTestId('allocation-check-performance')).toContainText('Mancano € 100,00');
  await save(page);
  await image(page, 'riparto-quadrato-irregolare.png');

  await edit(perf, 1500);
  await edit(welfare, 2300);
  await expect(page.getByTestId('allocation-check-performance')).toContainText('Rispettato');
  await read(page, 'allocation-status', 'Proposta quadrata e verificata');
  await save(page);
  await image(page, 'riparto-corretto.png');

  await edit(responsibility, 1000);
  await edit(welfare, 2500);
  await expect(page.getByTestId('allocation-check-performance')).toContainText('Rispettato');
  await expect(page.getByTestId('allocation-check-majority')).toContainText('Mancano € 0,01');
  await edit(responsibility, 1100);
  await edit(welfare, 2400);
  await edit(stable, 71000);
  await read(page, 'allocation-balance', /€ 1\.?000,00/);
  await expect(form(page)).toContainText('Eccedenza della proposta');
  await edit(stable, 70000);

  const wrong = await add(page, 'newProgressions', 'variable', 100);
  await expect(form(page)).toContainText('Copri i nuovi differenziali con risorse stabili correnti per € 100,00.');
  await expand(wrong);
  await wrong.getByLabel('Istituto', { exact: true }).selectOption('welfare');
  await wrong.getByLabel('Fonte di finanziamento', { exact: true }).selectOption('ART37_VAR:financed');
  await expect(form(page)).toContainText(/Mantieni € 2\.?000,00 per «Dipendenti incaricati delle funzioni tecniche»/);
  await wrong.getByRole('button', { name: 'Rimuovi destinazione' }).click();

  const allowance = page.getByTestId('allocation-allowance-conditions');
  await expand(allowance);
  await allowance.getByLabel('Applicabilità').selectOption('true');
  await fill(allowance, 'Valore giornaliero vigente', '1.50');
  await expect(allowance).toContainText('Acquisisci il prospetto del personale');
  await fill(allowance, 'Giornate pertinenti', 200);
  await fill(allowance, 'Prospetto delle indennità e delle giornate', 'Turni sintetici 2027');
  await expect(allowance).toContainText('Fabbisogno aggiuntivo € 100,00');
  const conditions = await add(page, 'conditions', 'stable', 100);
  await expand(conditions);
  await fill(conditions, 'Di cui proposti per adeguare il minimo giornaliero', 100);
  await edit(stable, 69900);
  await read(page, 'allocation-status', 'Proposta quadrata e verificata');

  await fill(form(page), 'Estremi del contratto integrativo sottoscritto', 'CCI sintetico 2027, n. 12');
  await expand(stable);
  await fill(stable, 'Importo concordato', 3000);
  await fill(stable, 'Importo liquidato', 1200);
  await fill(stable, 'Atto di liquidazione', 'Liquidazione sintetica n. 9/2027');
  await fill(stable, 'Importo proposto', 69800);
  await read(page, 'allocation-agreed', /€ 3\.?000,00/);
  await read(page, 'allocation-paid', /€ 1\.?200,00/);
  await read(page, 'allocation-outstanding', /€ 1\.?800,00/);
  await save(page);
  const firstSave = structuredClone((await readRows()).get(mainKey));
  await save(page);
  assert.ok(firstSave.fund_data.annualData.riparto2027.rows.length > 0);
  assert.deepEqual((await readRows()).get(mainKey).fund_data, firstSave.fund_data);
  await page.close();

  const fresh = await openSession();
  await openFund(fresh);
  await nav(fresh, 'nav-distribuzione').click();
  await read(fresh, 'allocation-outstanding', /€ 1\.?800,00/);
  const freshStable = row(fresh, 'Premi per la performance individuale');
  await expect(freshStable).toContainText(/Proposto € 69\.800,00 · Concordato € 3\.?000,00 · Liquidato € 1\.?200,00/);
  await read(fresh, 'allocation-available', '€ 77.000,00');
  await nav(fresh, 'nav-cabina-regia').click();
  await expect(fresh.getByTestId('cabina-allocation-2027')).toContainText(/3\.?000,00.*1\.?200,00/);
  await personnel(fresh);
  await expand(sheet(fresh));
  await read(fresh, 'constitution-total', '€ 107.000,00');
  await read(fresh, 'constitution-subject', '€ 105.000,00');
  await sheet(fresh).getByRole('button', { name: 'Apri la verifica complessiva', exact: true }).click();
  await read(fresh, 'art23-2027-current', '€ 145.000,00');

  // Change the step-13 source on the same practice and keep the original proposal and agreement.
  await nav(fresh, 'nav-distribuzione').click();
  const prog = fresh.getByTestId('uses-fixed-progression');
  await expand(prog);
  await prog.getByLabel('Importo documentato a carico del Fondo').fill('33000');
  await uses(fresh).getByRole('button', { name: 'Salva risorse disponibili' }).click();
  await expect(uses(fresh).getByText('Disponibilità salvate nella pratica 2027.')).toBeVisible();
  await read(fresh, 'allocation-available', '€ 76.000,00');
  await read(fresh, 'allocation-balance', '€ 900,00');
  await read(fresh, 'allocation-outstanding', /€ 1\.?800,00/);
  await expect(form(fresh)).toContainText('Rivedi la destinazione o correggi la fonte.');
  await fresh.close();

  for (let i = 1; i < entities.length; i++) {
    const other = await openSession();
    await openFund(other, entities[i]);
    await nav(other, 'nav-distribuzione').click();
    await read(other, 'allocation-agreed', 'Da acquisire');
    if (i > 1) {
      await read(other, 'allocation-status', 'Simulazione · fonti da completare');
      await expect(uses(other)).toContainText('Costituzione in bozza');
    }
    await other.close();
  }
  const after = await readRows();
  assert.equal(after.size, snapshot.size);
  for (const key of ['costituzione2027', 'risorseStabili2027', 'quadroRisorse2027', 'aperturaFondo2027'])
    assert.deepEqual(after.get(mainKey).fund_data.annualData[key], snapshot.get(mainKey).fund_data.annualData[key]);
  for (const [key, value] of snapshot) if (key !== mainKey) assert.deepEqual(after.get(key), value, 'Dati variati per ' + key);
  console.log('€77.000 = €75.000 proposti + €2.000 vincolati. Provati €1.000 di eccedenza, €100 mancanti sulla performance, €0,01 per la prevalenza.');
  console.log('Fabbisogno per indennità €100. Vietate fonte variabile per nuovi differenziali e destinazione diversa per il vincolo tecnico.');
  console.log('€3.000 concordati, €1.200 liquidati e €1.800 residui dopo nuova autenticazione. Registro €107.000/€105.000/€145.000 intatto, Cabina coerente, altri enti e 2026 invariati.');
}
