import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { seedCurrent2027 } from './casi_risorse_correnti_2027.mjs';

export function seedArt332027(fund, index) {
  seedCurrent2027(fund, 0);
  fund.annualData.entityClassification = { entityType: index === 0 ? 'COMUNE' : 'COMUNITA_MONTANA', territorialContext: 'ORDINARY_REGIME' };
  if (index === 0) {
    fund.annualData.hasDirigenza = false;
    fund.personaleServizio = { ...fund.personaleServizio, manualDipendentiEquivalenti: 12 };
    fund.annualData.art33ManualDecision = 'DO_NOT_APPLY'; // Prior decision is retained, direct policy takes precedence.
    fund.annualData.personale2018PerArt23 = Array.from({ length: 10 }, (_, i) => ({ id: '2018-' + i, partTimePercentage: 100 }));
    fund.annualData.personaleAnnoRifPerArt23 = Array.from({ length: 10 }, (_, i) => ({ id: '2027-' + i, partTimePercentage: 100, cedoliniEmessi: 12 }));
    return;
  }
  fund.historicalData = {
    manualPersonalFundLimit2016: 193071.32,
    fondoSalarioAccessorioPersonaleNonDirEQ2016: 105261.91, fondoElevateQualificazioni2016: 87809.41,
  };
  fund.annualData.aperturaFondo2027 = { source: 'external', stableAmount: 100448.60, determination: 'Delibera G.E. n. 149/2026' };
  fund.annualData.art33Evidence = { eligibilityNote: 'Atti 2026 in fascicolo: acquisire Allegato C e base giuridica specifica.' };
  fund.fondoElevateQualificazioniData = {};
  delete fund.annualData.quadroRisorse2027;
}

export async function verifyArt332027({ entities, openSession, openFund, personnel, wizard, readRows, dir }) {
  // Independent expected figures: (80,000 + 20,000) / 10 = 10,000.
  // 12: 20,000; 10: 0; 9 and 0: floor 0; with PO zero: 16,000 at 12.
  // 10 + 50% x 6/12 = 10.25: 2,500; 3/12 gives 10.125: 1,250.
  const before = structuredClone(await readRows());
  const first = await openSession();
  await openFund(first);
  await wizard(first);
  await first.getByRole('button', { name: 'Riprendi la costituzione del Fondo 2027' }).click();
  const title = 'Adeguamento del limite per variazione del personale';
  await first.getByText(title, { exact: true }).click();
  const outcome = page => page.getByTestId('art33-2027-outcome');
  const label = name => first.getByLabel(name);
  await label('Fondo 2018 pertinente').fill('80.000,00');
  await label('Posizioni organizzative 2018 (€)').fill('20.000,00');
  await label('Fonte Fondo 2018').fill('Prospetto sintetico 2018, riga Fondo');
  await label('Fonte posizioni organizzative 2018').fill('Prospetto sintetico 2018, riga PO');
  await label('Perimetro delle risorse e del personale').fill('Comparto e PO, al netto delle poste escluse');
  await label('Fonte personale 2018').fill('Consistenza sintetica 31/12/2018');
  await label('Fonte personale 2027').fill('Previsione sintetica 2027');
  await label('Periodo e criterio del prospetto 2027').fill('Gennaio–dicembre, cedolini utili ponderati per l’orario');
  await label('Natura dei dati 2027').selectOption('forecast');
  const aggregate = first.getByRole('checkbox', { name: /Usa consistenze equivalenti/ });
  await aggregate.check();
  await label('Personale equivalente al 31 dicembre 2018').fill('10.004');
  const staff = label('Personale equivalente 2027');
  await expect(staff).toHaveValue('12');
  await staff.fill('');
  await expect(outcome(first)).toHaveText('Adeguamento non determinabile');
  await staff.fill('12');
  await expect(outcome(first)).toContainText('20.000,00');
  await expect(first.getByText(/Stima 2027 da verificare a consuntivo/)).toBeVisible();
  await expect(first.getByText(/pro capite\.$/)).toContainText('10.000,00');
  await staff.fill('10');
  await expect(outcome(first)).toContainText('0,00');
  await expect(first.getByText(/La consistenza è invariata/)).toBeVisible();
  await staff.fill('9');
  await expect(outcome(first)).toContainText('0,00');
  await expect(first.getByText(/salvaguardia del limite iniziale/)).toBeVisible();
  await staff.fill('0');
  await expect(outcome(first)).toContainText('€ 0,00');
  await staff.fill('12');
  const po = label('Posizioni organizzative 2018 (€)');
  await po.fill('');
  await expect(outcome(first)).toHaveText('Adeguamento non determinabile');
  await expect(first.getByText(/oppure documenta che erano pari a zero/)).toBeVisible();
  await po.fill('0');
  await expect(outcome(first)).toContainText('16.000,00');
  await po.fill('20.000,00');
  const staff2018 = label('Personale equivalente al 31 dicembre 2018');
  await staff2018.fill('0');
  await expect(outcome(first)).toHaveText('Adeguamento non determinabile');
  await staff2018.fill('10');

  await aggregate.uncheck();
  await first.getByRole('button', { name: 'Apri il dettaglio del personale' }).click();
  const dialog = first.getByRole('dialog');
  await dialog.getByRole('button', { name: /Aggiungi Dipendente/ }).last().click();
  await dialog.locator('#modal_pt_annoRif_10').fill('50');
  await dialog.locator('#modal_cedolini_annoRif_10').fill('6');
  await dialog.getByRole('button', { name: 'Conferma e Chiudi' }).click();
  await expect(outcome(first)).toContainText(/2\.?500,00/);
  await expect(first.getByText(/Scostamento del prospetto aggregato dal dettaglio/)).toBeVisible();
  await first.getByRole('button', { name: 'Apri il dettaglio del personale' }).click();
  await dialog.locator('#modal_cedolini_annoRif_10').fill('3');
  await dialog.getByRole('button', { name: 'Conferma e Chiudi' }).click();
  await label('Natura dei dati 2027').selectOption('actual');
  await label('Fonte personale 2027').fill('Cedolini sintetici di consuntivo 2027');
  await expect(outcome(first)).toContainText(/1\.?250,00/);
  await expect(first.getByText('Consuntivo 2027', { exact: true })).toBeVisible();
  await first.getByRole('button', { name: 'Salva istruttoria' }).click();
  await expect(first.getByText('Istruttoria salvata nella pratica 2027.')).toBeVisible();
  await first.close();

  const reopened = await openSession();
  await openFund(reopened);
  await personnel(reopened);
  await reopened.getByText(title, { exact: true }).click();
  await expect(outcome(reopened)).toContainText(/1\.?250,00/);
  await expect(reopened.getByLabel('Fonte personale 2027')).toHaveValue('Cedolini sintetici di consuntivo 2027');
  await expect(reopened.getByLabel('Natura dei dati 2027')).toHaveValue('actual');
  await expect(reopened.getByTestId('current-2027-documented')).toContainText('20.000,00');
  if (dir) {
    await reopened.getByText(title, { exact: true }).evaluate(node => {
      node.style.scrollMarginTop = '135px';
      node.scrollIntoView({ block: 'start' });
    });
    await reopened.screenshot({path: dir + '/istruttoria-art33-2027.png'});
  }
  await reopened.getByTestId('back-to-fondi-enti-btn').click();
  await reopened.getByTestId('btn-open-fondo-' + entities[1].id + '-2027').click();
  await personnel(reopened);
  await reopened.getByText(title, { exact: true }).click();
  await expect(outcome(reopened)).toHaveText('Adeguamento ordinario non applicato');
  await expect(reopened.getByText(/Questione da istruire/)).toBeVisible();
  await expect(reopened.getByLabel('Riferimento o verifica del regime')).toHaveValue(/Allegato C/);
  const after = await readRows();
  const key = entities[0].id + ':2027';
  const previous = before.get(key).fund_data;
  const updated = after.get(key).fund_data;
  assert.equal(updated.historicalData.manualPersonalFundLimit2016, previous.historicalData.manualPersonalFundLimit2016);
  assert.deepEqual(updated.historicalData.quadroStorico2016, previous.historicalData.quadroStorico2016);
  assert.deepEqual(updated.annualData.aperturaFondo2027, previous.annualData.aperturaFondo2027);
  assert.deepEqual(updated.annualData.quadroRisorse2027, previous.annualData.quadroRisorse2027);
  assert.deepEqual(updated.fondoElevateQualificazioniData, previous.fondoElevateQualificazioniData);
  assert.equal(updated.annualData.art33ManualDecision, 'DO_NOT_APPLY');
  assert.deepEqual(after.get(entities[1].id + ':2027'), before.get(entities[1].id + ':2027'));
  for (const entity of entities) assert.deepEqual(after.get(entity.id + ':2026'), before.get(entity.id + ':2026'));
  console.log('Art. 33: €20.000, invariato/contrazione €0, PO zero €16.000, part-time €2.500 → €1.250 al consuntivo.');
  console.log('Entrambi gli ingressi, riapertura, regime Comunità Montana, storico 2016, 2026 chiuso e isolamento verificati.');
}
