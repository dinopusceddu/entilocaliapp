import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { seedArt332027 } from './casi_art33_2027.mjs';
import { seedCurrent2027 } from './casi_risorse_correnti_2027.mjs';

export const verificationNames = ['Comune sintetico art. 23', 'Ente prova Valchiavenna', 'Ente prova Cremona', 'Ente prova San Colombano'];

export function seedVerification2027(fund, index) {
  if (index === 1) {
    seedArt332027(fund, 1);
    const row = { treatment: 'included', source: 'Allegato B, p. 1', reason: 'Quota soggetta al limite nel 2016' };
    fund.historicalData.quadroStorico2016 = {
      scope: 'entity', source: 'Allegato B, p. 1, colonna 2016', perimeter: 'Fondo e posizione e risultato',
      components: { fondoSalarioAccessorioPersonaleNonDirEQ2016: row, fondoElevateQualificazioni2016: row },
      adjustedReported: 282294.41, adjustedOther: 282295.41,
      adjustedNotes: 'Scarto di €1,00 tra gli atti sul tetto adeguato. Acquisire l’Allegato C.',
    };
    return;
  }
  if (index === 2) {
    seedCurrent2027(fund, 1);
    return;
  }
  if (index === 3) {
    fund.historicalData = {
      manualPersonalFundLimit2016: 173714.48,
      quadroStorico2016: { scope: 'entity', source: 'Determina 618, Allegato A p. 3 riga 70', perimeter: 'Trattamento accessorio' },
    };
    fund.annualData.aperturaFondo2027 = {
      source: 'external', stableAmount: 105773.36, determination: '618 del 09/11/2026',
      review: '30 del 06/11/2026', area: 'employees', outcome: 'conditional',
      conditions: 'Adeguamento di €1.859,50, basi di riparto 0,22% e copertura di bilancio inclusi incentivi, oneri e IRAP.',
    };
    return;
  }
  seedArt332027(fund, 0);
  const { historicalData, annualData } = fund;
  historicalData.manualPersonalFundLimit2016 = 200000;
  historicalData.fondoPersonaleNonDirEQ2018_Art23 = 80000;
  historicalData.fondoEQ2018_Art23 = 20000;
  annualData.isArt23FteManualMode = true;
  annualData.manualDipendentiEquivalenti2018 = 10;
  annualData.manualDipendentiEquivalentiAnnoRif = 12;
  annualData.ccnl2024 = { ...annualData.ccnl2024, monteSalari2021: 1000000 };
  annualData.art33Evidence = {
    fundSource: 'Prospetto sintetico 2018, riga Fondo', poSource: 'Prospetto sintetico 2018, riga PO',
    perimeter: 'Comparto e PO', staff2018Source: 'Consistenza al 31 dicembre 2018',
    staff2027Source: 'Previsione sintetica 2027', staff2027Period: 'Anno intero, mensilità ponderate', staff2027Kind: 'forecast',
  };
  fund.fondoAccessorioDipendenteData = {
    st_art79c1_art67c1_unicoImporto2017: 180000,
    st_art60c2_CCNL2026_decurtazioneIndennitaComparto: 0,
  };
  fund.fondoElevateQualificazioniData.ris_fondoPO2017 = 30000;
  annualData.fondoLavoroStraordinario = 5000;
  annualData.quadroRisorse2027 = {
    secretaryMode: 'none', overtimeExcluded: 0,
    evidence: {
      dipendente: { source: 'Prospetto sintetico 2027, Fondo', reason: '€180.000 rilevanti. €1.400 esclusi, incremento CCNL dello 0,14%.', confirmed: true },
      eq: { source: 'Prospetto sintetico 2027, EQ', reason: 'Posizione e risultato ordinari', confirmed: true },
      straordinario: { source: 'Stanziamento sintetico 2027', reason: 'Ordinario rilevante. Esclusioni attestate a zero.', confirmed: true },
    },
  };
}

export async function verifyArt23Limit2027({ entities, openSession, openFund, personnel, wizard, save, readRows, dir, nav }) {
  const before = structuredClone(await readRows());
  const key = entities[0].id + ':2027';
  const page = await openSession();
  const panel = p => p.locator('#verifica-art23-2027');
  const verdict = p => p.getByTestId('art23-2027-verdict');
  async function inspect(p) {
    const details = panel(p);
    if (await details.getAttribute('open') === null) await details.locator('summary').click();
  }
  async function screenshot(name) {
    if (!dir) return;
    await panel(page).evaluate(node => node.scrollIntoView({ block: 'start' }));
    await page.screenshot({path: dir + '/' + name});
  }
  async function cabinet(p, expected) {
    await nav(p, 'nav-cabina-regia').click();
    await expect(p.getByTestId('cabina-art23-2027')).toContainText(expected);
    await p.getByRole('button', { name: 'Apri la verifica complessiva' }).click();
    await expect(verdict(p)).toBeVisible();
  }
  await openFund(page);
  await wizard(page);
  await page.getByRole('button', { name: 'Riprendi la costituzione del Fondo 2027' }).click();
  await inspect(page);
  await expect(page.getByTestId('art23-2027-limit')).toHaveText(/220\.000,00/);
  await expect(page.getByTestId('art23-2027-current')).toHaveText(/215\.000,00/).catch(async error => {
    console.error(await panel(page).innerText());
    throw error;
  });
  await expect(verdict(page)).toContainText('Limite rispettato, con margine');
  await expect(verdict(page)).toContainText(/5\.?000,00/);
  await expect(verdict(page)).toContainText('previsionale');
  await cabinet(page, 'Limite rispettato, con margine');

  const editEq = async amount => {
    await panel(page).getByRole('button', { name: /Verifica Elevate qualificazioni/ }).click();
    await page.locator('input[name=ris_fondoPO2017]').fill(String(amount));
    await save(page);
    await page.getByRole('button', { name: 'Torna alla verifica complessiva' }).click();
    await expect(verdict(page)).toBeVisible();
  };
  await editEq(35000);
  await expect(verdict(page)).toContainText('Limite raggiunto');
  await expect(verdict(page)).toContainText('€ 0,00');
  await editEq(36000);
  await expect(verdict(page)).toContainText('Limite superato');
  await expect(verdict(page)).toContainText(/1\.?000,00/);
  await expect(page.getByTestId('art23-2027-current')).toHaveText(/221\.000,00/);
  await expect(page.getByTestId('art23-2027-change')).toContainText(/35\.000,00 a € 36\.000,00/);
  await screenshot('eccedenza-spiegata.png');
  await cabinet(page, 'Limite superato');
  await nav(page, 'nav-verifica').click();
  await expect(page.getByText('Limite superato · Previsionale', { exact: true }).first()).toBeVisible();
  await personnel(page);
  await inspect(page);

  await panel(page).getByRole('button', { name: 'Verifica Lavoro straordinario' }).click();
  const overtime = page.locator('#risorse2027-straordinario');
  await overtime.getByLabel('Stanziamento ordinario di partenza').fill('');
  await overtime.getByRole('button', { name: 'Torna alla verifica complessiva' }).click();
  await expect(verdict(page)).toContainText('Verifica da completare');
  await expect(verdict(page)).not.toContainText('Limite superato');
  await expect(page.getByTestId('art23-2027-limit')).toHaveText(/220\.000,00/);
  await expect(page.getByTestId('art23-2027-current')).toHaveText(/216\.000,00/);
  await expect(panel(page).getByRole('row').filter({ hasText: 'Lavoro straordinario' })).toContainText('Acquisire lo stanziamento ordinario');
  await screenshot('verifica-incompleta.png');
  await cabinet(page, 'Verifica da completare');

  await panel(page).getByRole('button', { name: 'Verifica Lavoro straordinario' }).click();
  await overtime.getByLabel('Stanziamento ordinario di partenza').fill('5000');
  await save(page);
  const beforeActual = structuredClone((await readRows()).get(key).fund_data);
  await panel(page).getByRole('button', { name: 'Apri istruttoria art. 33', exact: true }).click();
  const instruction = page.locator('#istruttoria-art33-2027');
  await instruction.getByLabel('Personale equivalente 2027').fill('11');
  await instruction.getByLabel('Fonte personale 2027').fill('Consuntivo sintetico 2027');
  await instruction.getByLabel('Natura dei dati 2027').selectOption('actual');
  await instruction.getByRole('button', { name: 'Salva istruttoria' }).click();
  await expect(instruction.getByText('Istruttoria salvata nella pratica 2027.')).toBeVisible();
  await instruction.getByRole('button', { name: 'Torna alla verifica complessiva' }).click();
  await expect(page.getByTestId('art23-2027-limit')).toHaveText(/210\.000,00/);
  await expect(page.getByTestId('art23-2027-current')).toHaveText(/221\.000,00/);
  await expect(verdict(page)).not.toContainText('previsionale');
  await expect(verdict(page)).toContainText('11.000,00');
  await page.close();

  const reopened = await openSession();
  await openFund(reopened);
  await personnel(reopened);
  await inspect(reopened);
  await expect(verdict(reopened)).toContainText('11.000,00');
  await cabinet(reopened, '11.000,00');
  await reopened.close();

  for (const [index, entity] of entities.entries()) {
    if (!index) continue;
    const different = await openSession();
    await openFund(different, entity);
    await personnel(different);
    await inspect(different);
    await expect(verdict(different)).toContainText('Verifica da completare');
    await expect(different.getByTestId('art23-2027-limit')).toHaveText('Non determinabile');
    if (index === 1) {
      await expect(panel(different)).toContainText('193.071,32');
      await expect(panel(different)).toContainText('Allegato C');
      await expect(panel(different)).toContainText('€1,00');
    }
    if (index === 2) {
      await panel(different).getByRole('button', { name: 'Apri Quadro storico 2016' }).first().click();
      await expect(different.getByLabel('Importo documentato 2016')).toHaveValue('2165071');
      await expect(different.getByText(/Base complessiva per il confronto · da acquisire/)).toBeVisible();
    }
    if (index === 3) {
      await expect(different.getByLabel('Parte stabile proposta')).toHaveValue('105773.36');
      await expect(different.getByLabel('Verbale del revisore')).toHaveValue(/30 del/);
      await expect(different.getByLabel('Condizioni del revisore')).toHaveValue(/copertura di bilancio/);
    }
    await different.close();
  }
  const after = await readRows();
  const updated = after.get(key).fund_data;
  for (const source of ['fondoAccessorioDipendenteData', 'fondoElevateQualificazioniData', 'historicalData']) {
    assert.deepEqual(updated[source], beforeActual[source]);
  }
  assert.equal(updated.annualData.fondoLavoroStraordinario, beforeActual.annualData.fondoLavoroStraordinario);
  assert.deepEqual(updated.annualData.quadroRisorse2027, beforeActual.annualData.quadroRisorse2027);
  assert.deepEqual(updated.annualData.aperturaFondo2027, before.get(key).fund_data.annualData.aperturaFondo2027);
  for (const [index, entity] of entities.entries()) {
    assert.deepEqual(after.get(entity.id + ':2026'), before.get(entity.id + ':2026'));
    if (index) assert.deepEqual(after.get(entity.id + ':2027'), before.get(entity.id + ':2027'));
  }
  console.log('€220.000: margine €5.000, limite raggiunto €0, eccedenza €1.000, verifica incompleta con subtotale €216.000.');
  console.log('Consuntivo €210.000, risorse €221.000. Riapertura, Cabina, altri enti e storico 2026 verificati.');
}
