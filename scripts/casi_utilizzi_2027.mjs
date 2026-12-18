import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { seedConstitution2027, constitutionNames } from './casi_costituzione_2027.mjs';

export const usesNames = ['Comune prova utilizzi 2027', 'Comune prova semestri 2027', 'Comune prova copertura 2027', ...constitutionNames.slice(2)];

export function seedUses2027(fund, index, year) {
  if (year === 2026) {
    if (index === 0) fund.distribuzioneRisorseData.u_diffProgressioniStoriche = 32000;
    return;
  }
  seedConstitution2027(fund, index < 3 ? 0 : index - 1);
  if (index >= 3) {
    if (index === 3) fund.annualData.aperturaFondo2027.missingEvidence = 'Acquisire Allegato C e riconciliare il tetto adeguato nel quadro 2016.';
    return;
  }
  const a = fund.annualData;
  const data = fund.distribuzioneRisorseData;
  const absent = { mode: 'notApplicable', source: 'Prospetto sintetico personale 2027: nessun avente titolo' };
  const doc = { mode: 'document', source: 'Prospetto sintetico paghe P1', period: 'gennaio–dicembre 2027' };
  a.costituzione2027.reductions = [{ id: 'step12', target: 'ART37_VAR:performance', amount: 1000, absorbed: 0,
    title: 'Rettifica', act: 'Determina sintetica del passo 12', reason: 'Rettifica stanziamento', confirmed: true }];
  a.costituzione2027.constitutiveAct = 'Determina sintetica 2027 F1';
  a.costituzione2027.enactedTotal = 107000;
  a.utilizzi2027 = { residuesReview: 'Ricognizione contabile R1: assenza di residui 2027', fixed: {
    progression: doc, allowance: absent, nursery: absent, formerVIII: absent,
  } };
  if (index === 0) a.utilizzi2027.fixed.progression = { ...doc, releaseAmount: 2000, releaseSource: 'Prospetto cessazioni C1/2026',
    releaseCause: 'cessation', releaseMode: 'before' };
  if (index === 1) {
    a.utilizzi2027.fixed.allowance = { ...doc, mode: 'aggregate',
      cohorts: [{ id: 'i01', area: 'instructors', units: 10, percent: 100, firstMonths: 6, secondMonths: 6 }] };
    a.utilizzi2027.decree = 'Decreto sintetico di riparto 2027 D1';
    a.risorseStabili2027.rows.b = { amount: 1000, included: 0, confirmed: true, source: 'Decreto sintetico D1, riparto netto' };
    a.costituzione2027.enactedTotal = 108000;
  }
  data.u_diffProgressioniStoriche = index === 1 ? 0 : index === 2 ? 105000 : 32000;
}

export async function verifyUses2027({ entities, openSession, openFund, personnel, wizard, readRows, dir, nav }) {
  const snapshot = structuredClone(await readRows());
  const mainKey = entities[0].id + ':2027';
  const form = page => page.locator('#disponibilita-contrattazione-2027');
  const sheet = page => page.locator('#prospetto-costituzione-2027');
  const row = (page, kind) => page.getByTestId('uses-fixed-' + kind);
  const fill = (target, label, value) => target.getByLabel(label).fill(String(value));
  const read = (page, field, value) => expect(page.getByTestId(field)).toHaveText(value);
  async function expand(details) {
    if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
  }
  async function save(page) {
    await form(page).getByRole('button', { name: 'Salva risorse disponibili' }).click();
    await expect(form(page).getByText('Disponibilità salvate nella pratica 2027.')).toBeVisible();
  }
  async function image(page, field, name) {
    if (!dir) return;
    await field.evaluate(node => node.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => window.scrollBy(0, -135));
    await page.screenshot({path: dir + '/' + name});
  }
  async function verifySameConstitution(page) {
    await form(page).getByRole('button', { name: 'Torna al prospetto di costituzione' }).click();
    await expect(sheet(page).locator(':scope > summary')).toBeFocused();
    await read(page, 'constitution-gross', '€ 108.000,00');
    await read(page, 'constitution-total', '€ 107.000,00');
    await read(page, 'constitution-subject', '€ 105.000,00');
    await sheet(page).getByRole('button', { name: 'Apri la verifica complessiva', exact: true }).click();
    await read(page, 'art23-2027-current', '€ 145.000,00');
  }

  const page = await openSession();
  await openFund(page);
  await wizard(page);
  await page.getByRole('button', { name: 'Riprendi la costituzione del Fondo 2027' }).click();
  await expand(sheet(page));
  await sheet(page).getByRole('button', { name: 'Calcola le risorse disponibili per la contrattazione' }).click();
  await read(page, 'uses-fund-total', '€ 107.000,00');
  await read(page, 'uses-fixed', '€ 30.000,00');
  await read(page, 'uses-available', '€ 77.000,00');
  await read(page, 'uses-restricted', /€ 2\.?000,00/);
  await read(page, 'uses-free', '€ 75.000,00');
  await read(page, 'uses-status', 'Disponibilità documentata');
  await form(page).getByRole('button', { name: 'Consulta gli oneri della pratica 2026' }).click();
  await expect(form(page)).toContainText('Pratica 2026 consultata in sola lettura.');
  await expand(row(page, 'progression'));
  await expect(row(page, 'progression')).toContainText('Pratica 2026 · € 32.000,00');
  await read(page, 'uses-released', /€ 2\.?000,00/);
  await save(page);
  await image(page, page.locator('#riepilogo-disponibilita-2027'), 'riepilogo-disponibilita.png');
  await verifySameConstitution(page);
  await nav(page, 'nav-cabina-regia').click();
  await expect(page.getByTestId('cabina-uses-2027')).toContainText(/77\.000,00.*75\.000,00/);
  await expect(page.getByTestId('cabina-art23-2027')).toContainText(/75\.000,00/);
  assert.deepEqual((await readRows()).get(entities[1].id + ':2027'), snapshot.get(entities[1].id + ':2027'));
  await page.close();

  const fresh = await openSession();
  await openFund(fresh);
  await nav(fresh, 'nav-distribuzione').click();
  await read(fresh, 'uses-available', '€ 77.000,00');
  await expand(row(fresh, 'progression'));
  await fill(row(fresh, 'progression'), 'Importo documentato a carico del Fondo', 30000);
  await row(fresh, 'progression').getByLabel('L’onere riportato').selectOption('after');
  await read(fresh, 'uses-available', '€ 77.000,00');
  await read(fresh, 'uses-released', /€ 2\.?000,00/);
  await save(fresh);
  const stored = structuredClone((await readRows()).get(mainKey).fund_data);
  await save(fresh);
  assert.deepEqual((await readRows()).get(mainKey).fund_data, stored);
  await form(fresh).getByRole('button', { name: 'Aggiungi residuo documentato' }).click();
  const residue = fresh.getByTestId('uses-residue');
  await fill(residue, 'Esercizio di provenienza', 2025);
  await fill(residue, 'Importo ancora utilizzabile', 1500);
  await fill(residue, 'Riscontro contabile', 'Ricognizione sintetica dei residui R2');
  await fill(residue, 'Riferimento univoco a capitolo e riga', 'Cap. 200, r. 11');
  await residue.getByLabel(/^Provenienza/).selectOption('VARIABLE');
  await fill(residue, 'Eventuale vincolo di destinazione', 'Progetto sintetico vincolato');
  await fill(form(fresh), 'Attestazione contabile sulle disponibilità o sulla loro assenza', 'Ricognizione sintetica R2');
  await read(fresh, 'uses-available', '€ 78.500,00');
  await read(fresh, 'uses-restricted', /€ 3\.?500,00/);
  await read(fresh, 'uses-free', '€ 75.000,00');
  await save(fresh);
  await verifySameConstitution(fresh);
  await fresh.close();

  const semester = await openSession();
  await openFund(semester, entities[1]);
  await nav(semester, 'nav-distribuzione').click();
  const allowance = row(semester, 'allowance');
  await expand(allowance);
  await read(semester, 'allowance-first', /€ 1\.?923,60/);
  await read(semester, 'allowance-second', /€ 2\.?749,80/);
  await read(semester, 'allowance-increment', '€ 826,20');
  await read(semester, 'allowance-year', /€ 4\.?673,40/);
  await allowance.getByRole('button', { name: 'Aggiungi gruppo' }).click();
  const hired = semester.getByTestId('uses-cohort-allowance').nth(1);
  await hired.getByLabel('Area di inquadramento').selectOption('instructors');
  await fill(hired, 'Unità interessate', 2);
  await fill(hired, 'Percentuale di lavoro', 50);
  await fill(hired, 'Mesi di spettanza gennaio–giugno', 0);
  await fill(hired, 'Mesi di spettanza luglio–dicembre', 3);
  await read(semester, 'allowance-first', /€ 1\.?923,60/);
  await read(semester, 'allowance-second', /€ 2\.?887,29/);
  await read(semester, 'allowance-increment', '€ 867,51');
  await read(semester, 'allowance-year', /€ 4\.?810,89/);
  await expect(semester.getByTestId('uses-allowance-summary')).toContainText(/assorbita € 867,51/);
  await fill(allowance, 'Estremi del decreto di riparto ex art. 43', '');
  await expect(semester.getByTestId('uses-allowance-summary')).toContainText('Incremento stimato');
  await expect(semester.getByTestId('uses-status')).toContainText('Disponibilità in simulazione');
  await save(semester);
  await image(semester, allowance, 'indennita-comparto-semestri.png');
  await semester.close();

  const gap = await openSession();
  await openFund(gap, entities[2]);
  await nav(gap, 'nav-distribuzione').click();
  await read(gap, 'uses-available', /€ 2\.?000,00/);
  await expect(gap.getByTestId('uses-stable-gap')).toContainText(/5\.?000,00/);
  await gap.close();

  for (const [index, entity] of entities.entries()) {
    if (index < 3) continue;
    const real = await openSession();
    await openFund(real, entity);
    await personnel(real);
    await expand(sheet(real));
    await sheet(real).getByRole('button', { name: 'Calcola le risorse disponibili per la contrattazione' }).click();
    await expect(real.getByTestId('uses-status')).toContainText('Disponibilità in simulazione');
    await expect(form(real)).toContainText('Costituzione in bozza');
    await real.close();
  }
  const after = await readRows();
  assert.equal(after.size, snapshot.size);
  for (const [index, entity] of entities.entries()) {
    assert.deepEqual(after.get(entity.id + ':2026'), snapshot.get(entity.id + ':2026'));
    if (index >= 2) assert.deepEqual(after.get(entity.id + ':2027'), snapshot.get(entity.id + ':2027'));
  }
  const afterMain = after.get(mainKey).fund_data;
  for (const key of ['costituzione2027', 'risorseStabili2027', 'quadroRisorse2027'])
    assert.deepEqual(afterMain.annualData[key], snapshot.get(mainKey).fund_data.annualData[key]);
  console.log('€107.000 di Fondo, €30.000 di oneri, €77.000 disponibili, €2.000 vincolati e €75.000 da ripartire. Con residuo vincolato €1.500, disponibile €78.500.');
  console.log('Indennità Istruttori €826,20 di incremento su sei mesi; €867,51 dopo due ingressi al 50%. Stima nel Comune senza decreto.');
  console.log('Verificati €5.000 scoperti sulla stabile, due ingressi, riapertura, doppio salvataggio, Cabina, registro, isolamento e 2026 chiuso.');
}
