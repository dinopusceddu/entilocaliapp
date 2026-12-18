import assert from 'node:assert/strict';
import { expect } from '@playwright/test';

export function seedCurrent2027(fund, index) {
  const historical = fund.historicalData;
  if (index === 0) {
    historical.manualPersonalFundLimit2016 = 150000;
    historical.fondoDirigenza2016 = 50000;
    historical.quadroStorico2016 = { scope: 'entity', source: 'Prospetto sintetico 2016', perimeter: 'Intero ente',
      components: { fondoDirigenza2016: { source: 'Prospetto sintetico, riga 3', treatment: 'included', reason: 'Dirigenza presente nel 2016' } } };
    fund.annualData.aperturaFondo2027 = { source: 'external', stableAmount: 60000, determination: 'Atto sintetico 2026' };
    fund.fondoElevateQualificazioniData.ris_fondoPO2017 = 20000;
    fund.annualData.quadroRisorse2027 = { evidence: { eq: { source: 'Prospetto EQ sintetico 2027, riga base', reason: 'Posizione e risultato ordinari', confirmed: true } } };
  } else {
    historical.manualPersonalFundLimit2016 = 2165071;
    historical.quadroStorico2016 = { scope: 'partial', source: 'Determina n. 519 p. 1, premessa 2',
      perimeter: 'Fondo del personale non dirigente costituito nel 2016',
      missingEvidence: 'Acquisire il confronto complessivo aggiornato e le relative esclusioni.' };
    fund.annualData.aperturaFondo2027 = { source: 'external', stableAmount: 1888675, determination: 'Determina n. 519 del 25/03/2026' };
  }
}

export async function verifyCurrent2027({ entities, openSession, openFund, personnel, wizard, save, readRows, dir }) {
  const before = structuredClone(await readRows());
  const first = await openSession();
  const doc = page => page.getByTestId('current-2027-documented');
  async function review(page, label, source, reason) {
    await page.getByLabel('Atto e riferimento · ' + label).fill(source);
    await page.getByLabel('Motivi, quote già comprese e dati da acquisire · ' + label).fill(reason);
    await page.getByRole('checkbox', { name: /Ho verificato sugli atti/ }).check();
  }
  await openFund(first);
  await wizard(first);
  await first.getByRole('button', { name: 'Riprendi la costituzione del Fondo 2027' }).click();
  await expect(doc(first)).toContainText('20.000,00');
  await first.getByLabel('Dirigenza in servizio nel 2027').selectOption('false');
  await first.getByRole('button', { name: /Apri Elevate qualificazioni/ }).click();
  await first.locator('input[name=ris_fondoPO2017]').fill('21000');
  await save(first);
  await first.getByRole('button', { name: 'Torna al quadro delle risorse 2027' }).click();
  await expect(doc(first)).toContainText('21.000,00');
  await expect(first.getByRole('row').filter({ hasText: 'Fondo dirigenza' })).toContainText('Inapplicabile');
  await first.getByText('Quadro storico 2016', { exact: true }).click();
  await expect(first.getByText('Dirigenza · € 50.000,00', { exact: false })).toBeVisible();
  await first.getByText('Quadro storico 2016', { exact: true }).click();
  await expect(first.getByLabel('Parte stabile proposta')).toHaveValue('60000');

  await first.getByRole('button', { name: 'Apri Trattamento accessorio del segretario' }).click();
  await first.getByText('Atto e trattamento 2027 · Trattamento accessorio del segretario').click();
  await first.getByLabel('Attribuzione del segretario nel 2027').selectOption('shared');
  await first.locator('input[name=st_art3c6_CCNL2011_retribuzionePosizione]').fill('10000');
  await first.locator('input[name=fin_percentualeCoperturaPostoSegretario]').fill('40');
  await review(first, 'Trattamento accessorio del segretario', 'Convenzione sintetica 2027, art. 3',
    'Posizione €10.000,00. Quota a carico dell’ente 40%. La restante quota è a carico degli altri enti.');
  await save(first);
  await first.getByRole('button', { name: 'Torna al quadro delle risorse 2027' }).click();
  await expect(doc(first)).toContainText('25.000,00');

  await first.getByRole('button', { name: 'Apri Lavoro straordinario' }).click();
  await first.getByLabel('Stanziamento ordinario di partenza').fill('3.000,00');
  const str = first.locator('#risorse2027-straordinario');
  await str.getByText('Risorse da specifiche disposizioni di legge', { exact: true }).click();
  for (const [index, kind, value] of [[1, 'elezioni', '1.000,00'], [2, 'calamita', '200,00']]) {
    await str.getByRole('button', { name: 'Aggiungi risorsa specifica' }).click();
    const row = str.getByRole('group', { name: 'Risorsa specifica ' + index });
    await row.getByLabel('Fattispecie').selectOption(kind);
    await row.getByLabel('Importo della risorsa specifica').fill(value);
    await row.getByLabel('Titolo di finanziamento e atto di assegnazione').fill('Assegnazione sintetica ' + kind);
    await row.getByLabel('Trattamento ai fini del limite').selectOption('excluded');
    await row.getByLabel('Titolo di esclusione dal limite').fill('Riscontro sintetico ' + kind);
    await row.getByRole('button', { name: 'Conferma risorsa specifica' }).click();
  }
  await review(first.locator('#risorse2027-straordinario'), 'Lavoro straordinario',
    'Prospetto sintetico 2027, righe 1–3', 'Ordinario €3.000,00. Elettorale €1.000,00 e calamità €200,00 coperti da stanziamenti specifici.');
  await save(first);
  await first.close();

  const reopened = await openSession();
  await openFund(reopened);
  await personnel(reopened);
  await expect(doc(reopened)).toContainText('28.000,00');
  const overtime = reopened.getByRole('row').filter({ hasText: 'Lavoro straordinario' });
  await expect(overtime.getByRole('cell').nth(0)).toContainText(/4\.?200,00/);
  await expect(overtime.getByRole('cell').nth(1)).toContainText(/3\.?000,00/);
  await expect(overtime.getByRole('cell').nth(2)).toContainText(/1\.?200,00/);
  await expect(reopened.getByRole('row').filter({ hasText: 'Trattamento accessorio del segretario' }).getByRole('cell').nth(1)).toContainText(/4\.?000,00/);
  await expect(reopened.getByRole('row').filter({ hasText: 'Elevate qualificazioni' })).toContainText('21.000,00');
  if (dir) {
    await reopened.getByText('Quadro delle risorse 2027 ai fini del limite', { exact: true }).evaluate(node => {
      node.style.scrollMarginTop = '135px';
      node.scrollIntoView({ block: 'start' });
    });
    await reopened.screenshot({path: dir + '/quadro-risorse-2027.png'});
  }
  await reopened.getByTestId('back-to-fondi-enti-btn').click();
  await reopened.getByTestId('btn-open-fondo-' + entities[1].id + '-2027').click();
  await personnel(reopened);
  await expect(doc(reopened)).toContainText('Da acquisire');
  await reopened.getByText('Quadro storico 2016', { exact: true }).click();
  await expect(reopened.getByLabel('Importo documentato 2016')).toHaveValue('2165071');
  await expect(reopened.getByText('Base complessiva per il confronto · da acquisire')).toBeVisible();
  await expect(reopened.getByLabel('Documenti e dati 2016 da acquisire')).toHaveValue(/confronto complessivo aggiornato/);
  const after = await readRows();
  const key = entities[0].id + ':2027';
  assert.deepEqual(after.get(key).fund_data.historicalData, before.get(key).fund_data.historicalData);
  assert.deepEqual(after.get(key).fund_data.annualData.aperturaFondo2027, before.get(key).fund_data.annualData.aperturaFondo2027);
  assert.deepEqual(after.get(entities[1].id + ':2027'), before.get(entities[1].id + ':2027'));
  for (const entity of entities) assert.deepEqual(after.get(entity.id + ':2026'), before.get(entity.id + ':2026'));
  console.log('EQ +1000 una volta, segretario 4000, straordinario 3000 soggetto +1200 escluso, totale documentato 28000.');
  console.log('Riapertura e prove di dirigenza storica, perimetro parziale, isolamento e 2026 chiuso riuscite.');
}
