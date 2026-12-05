import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { seedStable2027, stableNames } from './casi_stabile_2027.mjs';

export const constitutionNames = ['Comune prova costituzione 2027', 'Comune prova eccedenza 2027', ...stableNames.slice(3)];

export function seedConstitution2027(fund, index) {
  seedStable2027(fund, index < 2 ? 0 : index + 1);
  const a = fund.annualData;
  const fad = fund.fondoAccessorioDipendenteData;
  const zeroSplit = { amount: 0, act: 'Ricognizione sintetica 2027, incremento non disposto', confirmed: true };
  a.costituzione2027 = {};
  if (index >= 2) {
    if (index === 2) a.aperturaFondo2027.fundNotes = 'Allegato A, p. 1. Dettaglio delle variabili €88.143,73 e subtotale attestato €88.143,72. Scarto €0,01 da riconciliare.';
    return;
  }
  a.aperturaFondo2027.stableAmount = index === 0 ? 100000 : 180000;
  a.risorseStabili2027.baseSubject = a.aperturaFondo2027.stableAmount;
  a.quadroRisorse2027.evidence.dipendente.reason = 'Quota della stabile e delle variabili rilevanti dal prospetto sintetico di costituzione.';

  a.risorseStabili2027.baseSource = 'Prospetto sintetico 2026, base interamente rilevante';
  a.risorseStabili2027.census = 0;
  a.risorseStabili2027.censusSource = 'Prospetto sintetico 2023';
  Object.assign(a.risorseStabili2027.rows, {
    a: { included: 0, confirmed: true }, b: { amount: 0, included: 0, confirmed: true, source: 'Prospetto sintetico: riparto attestato a zero' },
  });
  a.fondoLavoroStraordinario = index === 0 ? 10000 : 5000;
  fad.st_art79c1_art14c3_art67c2g_riduzioneStraordinario = undefined;
  fad.vn_art15c1m_art67c3e_risparmiStraordinario = index === 0 ? 0 : 2000;
  a.straordinario2027 = { savings: { origin: 2026, act: 'Consuntivo sintetico 2026', confirmed: true, used: 0 } };
  a.costituzione2027 = {
    split2018: zeroSplit, split2021: zeroSplit, perimeterAct: 'Ricognizione sintetica 2027 P1',
    resources: [{ id: 'performance', amount: 6000, kind: 'a', title: 'Risorsa di bilancio 2027', act: 'Delibera sintetica B1', confirmed: true }],
  };
  if (index === 0) a.costituzione2027.resources.push({
    id: 'financed', amount: 2000, kind: 'e', title: 'Incentivo tecnico sintetico', act: 'Accertamento sintetico L1',
    destination: 'Dipendenti incaricati delle funzioni tecniche', duration: '2027', reason: 'Incentivi da quadro economico, art. 45 D.Lgs. 36/2023',
    treatment: 'EXCLUDED', confirmed: true,
  });
}

export async function verifyConstitution2027({ entities, openSession, openFund, personnel, wizard, readRows, dir, nav }) {
  const before = structuredClone(await readRows());
  const variable = page => page.locator('#variabili-decurtazioni-2027');
  const sheet = page => page.locator('#prospetto-costituzione-2027');
  const overtime = page => page.locator('#risorse2027-straordinario');
  const fill = (target, label, value) => target.getByLabel(label).fill(String(value));
  async function expand(details) {
    if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
  }
  async function save(page) {
    await sheet(page).getByRole('button', { name: 'Salva prospetto di costituzione' }).click();
    await expect(sheet(page).getByText('Prospetto salvato nella pratica 2027.')).toBeVisible();
  }
  const total = (page, field, expected) => expect(page.getByTestId('constitution-' + field)).toHaveText(expected);
  async function screenshot(page, name) {
    if (!dir) return;
    await sheet(page).evaluate(node => node.scrollIntoView({ block: 'start' }));
    await page.screenshot({path: dir + '/' + name});
  }
  async function addCut(page) {
    await expand(variable(page));
    await variable(page).getByRole('button', { name: 'Aggiungi riduzione' }).click();
    const cut = page.getByTestId('fund-reduction');
    await cut.getByLabel('Risorsa interessata').selectOption('ART37_VAR:performance');
    await fill(cut, 'Titolo della riduzione', 'Riduzione documentata dello stanziamento');
    await fill(cut, 'Atto della riduzione', 'Determina sintetica 2027 D1');
    await fill(cut, 'Motivazione della riduzione', 'Rettifica stanziamento di bilancio');
    await fill(cut, 'Importo della riduzione', 1000);
    await fill(cut, 'Quota già assorbita nella base o nella voce', 0);
    await expect(cut).toContainText(/Effetto aggiuntivo sul Fondo € 1\.?000,00/);
    await cut.getByRole('button', { name: 'Conferma riduzione' }).click();
  }
  const page = await openSession();
  await openFund(page);
  await wizard(page);
  await page.getByRole('button', { name: 'Riprendi la costituzione del Fondo 2027' }).click();
  const stable = page.locator('#risorse-stabili-2027');
  await expand(stable);
  await stable.getByRole('button', { name: 'Prosegui a Risorse variabili e decurtazioni' }).click();
  await addCut(page);
  await variable(page).getByRole('button', { name: 'Apri il prospetto di costituzione 2027', exact: true }).first().click();
  await total(page, 'gross', '€ 108.000,00');
  await total(page, 'total', '€ 107.000,00');
  await total(page, 'subject', '€ 105.000,00');
  await fill(sheet(page), 'Estremi dell’atto di costituzione', 'Determina sintetica 2027 F1');
  await fill(sheet(page), 'Totale netto indicato nell’atto', 107000);
  await expect(page.getByTestId('constitution-status')).toHaveText('Fondo costituito');
  await save(page);
  await screenshot(page, 'prospetto-completo.png');
  await sheet(page).getByRole('button', { name: 'Apri la verifica complessiva', exact: true }).click();
  await expect(page.getByTestId('art23-2027-current')).toHaveText('€ 145.000,00');
  await nav(page, 'nav-cabina-regia').click();
  await expect(page.getByTestId('cabina-art23-2027')).toContainText(/75\.?000,00/);
  const mainKey = entities[0].id + ':2027';
  assert.deepEqual((await readRows()).get(entities[1].id + ':2027'), before.get(entities[1].id + ':2027'));
  await page.close();

  const fresh = await openSession();
  await openFund(fresh);
  await personnel(fresh);
  await expand(sheet(fresh));
  await total(fresh, 'total', '€ 107.000,00');
  const stored = structuredClone((await readRows()).get(mainKey).fund_data);
  await save(fresh);
  assert.deepEqual((await readRows()).get(mainKey).fund_data, stored);
  const legal = sheet(fresh).getByRole('row').filter({ hasText: 'Trattamenti previsti e finanziati' });
  await legal.getByRole('button', { name: 'Apri la fonte' }).click();
  await fill(fresh.getByTestId('variable-resource-e'), 'Atto 2027 e riferimento contabile', '');
  await fresh.getByTestId('variable-resource-e').getByRole('button', { name: 'Torna al prospetto' }).click();
  await expect(fresh.getByTestId('constitution-status')).toContainText('Costituzione in bozza');
  await expect(sheet(fresh)).toContainText('Il confronto del limite è determinabile.');
  await total(fresh, 'subject', '€ 105.000,00');
  await screenshot(fresh, 'prospetto-in-bozza.png');
  await fill(fresh.getByTestId('variable-resource-e'), 'Atto 2027 e riferimento contabile', 'Accertamento sintetico L1');
  await fresh.getByTestId('variable-resource-e').getByRole('button', { name: 'Conferma risorsa' }).click();
  await expand(variable(fresh));
  for (const [year, baseYear, salary, staff, eq, allocation, expected] of [
    [2018, 2021, 1000000, 100000, 50000, 2000, /Massimo € 2\.?200,00 · Fondo € 1\.?333,33 · EQ € 666,67/],
    [2021, 2024, 1500000, 80000, 20000, 3300, /Massimo € 3\.?300,00 · Fondo € 2\.?640,00 · EQ € 660,00/],
  ]) {
    const split = fresh.getByTestId('split-' + year);
    await expand(split);
    await fill(split, 'Monte salari ' + year, salary);
    await fill(split, 'Base di riparto Fondo ' + baseYear, staff);
    await fill(split, 'Base di riparto EQ ' + baseYear, eq);
    await fill(split, 'Fonti dei prospetti di riparto e monte salari', 'Prospetti sintetici ' + baseYear);
    await fill(split, 'Atto di stanziamento o riscontro di zero', 'Delibera sintetica ' + year);
    await fill(split, 'Stanziamento effettivo 2027', allocation);
    await expect(fresh.getByTestId('split-values-' + year)).toHaveText(new RegExp(expected.source + '.*Bozza'));
    await split.getByRole('button', { name: 'Conferma riparto ' + year }).click();
  }
  await total(fresh, 'variable', '€ 11.973,33');
  const verify = fresh.locator('#verifica-art23-2027');
  await sheet(fresh).getByRole('button', { name: 'Apri la verifica complessiva', exact: true }).click();
  await verify.getByRole('button', { name: /Verifica Elevate qualificazioni/ }).click();
  await expect(fresh.locator('input[name=ris_incremento022MonteSalari2018]')).toHaveValue(/666[.,]67/);
  await expect(fresh.locator('input[name=va_incremento022_ms2021_eq]')).toHaveValue(/660/);
  await fresh.getByRole('button', { name: 'Torna al prospetto di costituzione' }).click();
  await expect(sheet(fresh).locator(':scope > summary')).toBeFocused();
  await save(fresh);
  await fresh.close();

  const over = await openSession();
  await openFund(over, entities[1]);
  await personnel(over);
  await expand(sheet(over));
  await expect(over.getByTestId('constitution-limit')).toContainText(/Limite superato.*1\.?000,00/);
  await total(over, 'subject', '€ 186.000,00');
  await total(over, 'cut', '€ 0,00');
  await addCut(over);
  await expect(over.getByTestId('constitution-limit')).toContainText('Limite raggiunto');
  await total(over, 'subject', '€ 185.000,00');
  await total(over, 'variable', /€ 8\.?000,00/);
  await sheet(over).getByRole('row').filter({ hasText: 'Economie dello straordinario' }).getByRole('button', { name: 'Apri la fonte' }).click();
  await overtime(over).getByText('Economie accertate a consuntivo', { exact: true }).click();
  await fill(overtime(over), 'Quota già utilizzata', 500);
  await overtime(over).getByRole('button', { name: 'Conferma economie a consuntivo' }).click();
  await overtime(over).getByRole('button', { name: 'Torna al prospetto di costituzione' }).click();
  await total(over, 'variable', /€ 7\.?500,00/);
  await save(over);
  await save(over);
  await over.close();
  const reopened = await openSession();
  await openFund(reopened, entities[1]);
  await wizard(reopened);
  await reopened.getByRole('button', { name: 'Apri Prospetto di costituzione 2027', exact: true }).click();
  await total(reopened, 'variable', /€ 7\.?500,00/);
  await expect(reopened.getByTestId('constitution-limit')).toContainText('Limite raggiunto');
  await reopened.close();

  for (const [index, entity] of entities.entries()) {
    if (index < 2) continue;
    const p = await openSession();
    await openFund(p, entity);
    await personnel(p);
    await expand(sheet(p));
    await expect(p.getByTestId('constitution-status')).toContainText('Costituzione in bozza');
    if (index === 2) {
      await sheet(p).getByText('Riscontri storici degli atti', { exact: true }).click();
      await expect(sheet(p)).toContainText(/88\.143,73.*88\.143,72.*0,01/);
      await expect(sheet(p)).toContainText(/1,00.*Allegato C/);
    }
    await p.close();
  }
  const after = await readRows();
  assert.equal(after.size, before.size);
  for (const [index, entity] of entities.entries()) {
    assert.deepEqual(after.get(entity.id + ':2026'), before.get(entity.id + ':2026'));
    if (index >= 2) assert.deepEqual(after.get(entity.id + ':2027'), before.get(entity.id + ':2027'));
  }
  console.log('€108.000 lordi, €107.000 netti, €105.000 soggetti nel Fondo e €145.000 complessivi.');
  console.log('0,22% riconciliati: €1.333,33 + €666,67 e €2.640 + €660. Eccedenza €1.000 azzerata solo dopo la riduzione. Economie €2.000 → €1.500.');
  console.log('Nuovi accessi, fonte EQ e straordinario, Cabina, isolamento e storico verificati.');
}
