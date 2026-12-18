import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { seedOvertime2027 } from './casi_straordinario_2027.mjs';

export const stableNames = ['Comune prova stabile 2027', 'Unione prova stabile 2027', 'ASP prova stabile 2027',
  'Ente prova Valchiavenna', 'Ente prova Cremona', 'Ente prova San Colombano'];

export function seedStable2027(fund, index) {
  seedOvertime2027(fund, index < 3 ? 0 : index + 1);
  const { annualData: annual } = fund;
  if (index >= 3) {
    annual.risorseStabili2027 = {};
    if (index === 3) {
      Object.assign(annual.aperturaFondo2027, {
        schedule: 'Allegato A, p. 1', review: 'Verbale n. 19 del 03/11/2026',
        area: 'employees', outcome: 'favorable', confirmed: true,
      });
    } else if (index === 4) {
      Object.assign(annual.aperturaFondo2027, {
        review: 'Verbale n. 70 del 04/06/2026', area: 'management',
        missingEvidence: 'Acquisire il parere sul Fondo del personale non dirigente.',
      });
    }
    return;
  }
  annual.entityClassification.entityType = ['COMUNE', 'UNIONE_COMUNI', 'ASP'][index];
  annual.aperturaFondo2027 = {
    source: 'external', stableAmount: 176400, determination: 'Determina sintetica 2026 C1',
    schedule: 'Prospetto sintetico 2026 C1', review: 'Verbale sintetico 2026 R1',
    area: 'employees', outcome: 'favorable', confirmed: true,
  };
  const absent = { absent: true, source: 'Riscontro sintetico: presupposto assente', confirmed: true };
  if (index !== 2) {
    annual.risorseStabili2027 = {
      baseSubject: 175000, baseSource: 'Prospetto sintetico 2026: €175.000 soggetti e €1.400 esclusi',
      rows: { d: absent, e: absent, f: absent, g: absent },
    };
  }
  if (index === 0) {
    fund.fondoAccessorioDipendenteData.st_art79c1_art14c3_art67c2g_riduzioneStraordinario = 2000;
    annual.straordinario2027 = {
      stable: { act: 'Atto sintetico 2027 R-1', consolidated: false, ordinaryNet: false, confirmed: true },
    };
  }
}

export async function verifyStable2027({ entities, openSession, openFund, personnel, wizard, readRows, dir, nav }) {
  const before = structuredClone(await readRows());
  const card = page => page.locator('#risorse-stabili-2027');
  const row = (page, letter) => page.getByTestId('stable-letter-' + letter);
  const expansion = async (target) => {
    if (await target.getAttribute('open') === null) await target.locator(':scope > summary').click();
  };
  const fill = (target, label, value) => target.getByLabel(label).fill(String(value));
  async function save(page) {
    await card(page).getByRole('button', { name: 'Salva risorse stabili' }).click();
    await expect(card(page).getByText('Risorse stabili salvate nella pratica 2027.')).toBeVisible();
  }
  async function census(page) {
    await fill(card(page), 'Unità destinatarie presenti al 31 dicembre 2023', 10);
    await fill(card(page), 'Fonte della consistenza al 31 dicembre 2023', 'Elenco sintetico personale comparto, 31/12/2023');
  }
  async function confirm(page, letter, included = 0) {
    const line = row(page, letter);
    await expansion(line);
    await fill(line, 'Quota già compresa nella base 2026', included);
    await line.getByRole('button', { name: 'Conferma voce ' + letter }).click();
  }
  async function image(page, target, name, offset = 0) {
    if (!dir) return;
    await target.evaluate((node, offset) => {
      node.scrollIntoView({ block: 'start' });
      if (offset) window.scrollBy(0, offset);
    }, offset);
    await page.screenshot({path: dir + '/' + name});
  }
  const town = await openSession();
  await openFund(town, entities[0]);
  await wizard(town);
  await town.getByRole('button', { name: 'Riprendi la costituzione del Fondo 2027' }).click();
  await expansion(card(town));
  await census(town);
  await confirm(town, 'a');
  await expect(row(town, 'a')).toContainText('€ 520,00');
  await expect(row(town, 'a')).toContainText('quota rilevante € 0,00');
  await expect(row(town, 'h')).toContainText(/2\.?000,00/);
  await expect(row(town, 'c')).toContainText('Inapplicabile');
  await expansion(row(town, 'b'));
  await expect(row(town, 'b')).toContainText('Manca il provvedimento di riparto del Comune');
  await expect(town.getByTestId('stable-2027-total')).toHaveText('€ 178.920,00');
  await image(town, row(town, 'a').locator('summary'), 'comune-riparto-da-acquisire.png', -290);
  await fill(row(town, 'b'), 'Risorse trasferite al netto di oneri riflessi e IRAP', 300);
  await fill(row(town, 'b'), 'Atto, fonte e presupposto', 'Riparto sintetico 2027, assegnazione netta');
  await confirm(town, 'b', 300);
  await expect(row(town, 'b')).toContainText('nuova iscrizione € 0,00');
  await save(town);
  const townKey = entities[0].id + ':2027';
  const stored = structuredClone((await readRows()).get(townKey).fund_data);
  await save(town);
  assert.deepEqual((await readRows()).get(townKey).fund_data, stored);
  const registry = town.getByTestId('stable-2027-register');
  await expect(registry).toContainText('178.920,00');
  await expect(registry.getByText(/Riduzione stabile dello straordinario/)).toHaveCount(1);
  await card(town).getByRole('button', { name: 'Apri la verifica complessiva del limite' }).click();
  await expect(town.getByTestId('art23-2027-current')).toHaveText('€ 215.000,00');
  await expect(town.getByTestId('art23-2027-verdict')).toContainText(/5\.?000,00/);
  await nav(town, 'nav-cabina-regia').click();
  await expect(town.getByTestId('cabina-art23-2027')).toContainText(/5\.?000,00/);
  await town.close();

  const fresh = await openSession();
  await openFund(fresh, entities[0]);
  await personnel(fresh);
  await expansion(card(fresh));
  await expect(fresh.getByTestId('stable-2027-total')).toHaveText('€ 178.920,00');
  await expect(row(fresh, 'h')).toContainText('Atto sintetico 2027 R-1');
  await card(fresh).getByRole('button', { name: 'Apri la verifica complessiva del limite' }).click();
  await expect(fresh.getByTestId('art23-2027-current')).toHaveText('€ 215.000,00');
  await fresh.getByTestId('art23-2027-verdict').waitFor();
  await expansion(row(fresh, 'b'));
  await fill(row(fresh, 'b'), 'Risorse trasferite al netto di oneri riflessi e IRAP', 500);
  await confirm(fresh, 'b', 300);
  await save(fresh);
  await expect(fresh.getByTestId('stable-2027-total')).toHaveText('€ 179.120,00');
  await expect(fresh.getByTestId('art23-2027-current')).toHaveText('€ 215.000,00');
  await fresh.close();

  for (const index of [1, 2]) {
    const page = await openSession();
    await openFund(page, entities[index]);
    await wizard(page);
    await page.getByRole('button', { name: 'Apri Risorse stabili 2027' }).click();
    await expect(card(page).locator(':scope > summary')).toBeFocused();
    if (index === 2) {
      await card(page).getByRole('button', { name: 'Avvia la ricostruzione della stabile' }).click();
      await fill(card(page), 'Quota rilevante della base 2026', 175000);
      await fill(card(page), 'Fonte del perimetro della base 2026', 'Prospetto sintetico 2026');
    }
    await census(page);
    await confirm(page, 'a');
    await confirm(page, 'c');
    await expect(row(page, 'b')).toContainText('Inapplicabile');
    await expect(row(page, 'a')).toContainText(index === 1 ? '€ 520,00' : /1\.?040,00/);
    await expect(row(page, 'c')).toContainText(/Valore annuo € 1647,50 · competenza luglio–dicembre 2027 € 823,75/);
    if (index === 1) {
      await expansion(row(page, 'e'));
      await row(page, 'e').getByRole('checkbox', { name: /Presupposto assente/ }).uncheck();
      await row(page, 'e').getByRole('button', { name: 'Aggiungi cessazione' }).click();
      await fill(row(page, 'e'), 'Riferimento univoco della riga del prospetto', 'Prospetto paghe 2026, riga C1');
      await fill(row(page, 'e'), 'RIA mensile', 100);
      await fill(row(page, 'e'), 'Assegno ad personam mensile', 20);
      await fill(row(page, 'e'), 'Quota annua di tredicesima', 110);
      await fill(row(page, 'e'), 'Atto, fonte e presupposto', 'Consuntivo sintetico, cessazioni 2026');
      await confirm(page, 'e');
      await expect(row(page, 'e')).toContainText(/Valore annuo € 1\.?550,00 · confluenza 2027/);
      await expect(page.getByTestId('stable-2027-total')).toHaveText('€ 179.293,75');
      await save(page);
      await fill(row(page, 'e'), 'RIA mensile', 200);
      await confirm(page, 'e');
      await expect(row(page, 'e')).toContainText(/nuova iscrizione € 2\.?750,00/);
      await expect(page.getByTestId('stable-2027-total')).toHaveText('€ 180.493,75');
      await image(page, row(page, 'a').locator('summary'), 'nuove-risorse-documentate.png', -290);
    }
    await save(page);
    await page.close();
  }
  for (const [index, entity] of entities.entries()) {
    if (index < 3) continue;
    const page = await openSession();
    await openFund(page, entity).catch(error => {
      console.error('Apertura pratica di prova', entity.name);
      throw error;
    });
    await personnel(page);
    await expansion(card(page));
    await expect(page.getByTestId('stable-2027-base')).toHaveText(['€ 100.448,60', '€ 1.888.675,00', '€ 105.773,36'][index - 3]);
    if (index === 3) await expect(card(page)).toContainText('Stabile certificata');
    if (index === 4) await expect(card(page)).toContainText('Parere favorevole sulla parte stabile');
    if (index === 5) await expect(card(page)).toContainText('Conferma delle condizioni poste dal revisore');
    await card(page).getByRole('button', { name: 'Apri la verifica complessiva del limite' }).click();
    await expect(page.getByTestId('art23-2027-verdict')).toContainText('Verifica da completare');
    if (index === 3) await expect(page.locator('#verifica-art23-2027')).toContainText('Allegato C');
    await page.close();
  }
  const after = await readRows();
  assert.deepEqual(after.get(townKey).fund_data.annualData.straordinario2027, before.get(townKey).fund_data.annualData.straordinario2027);
  for (const [index, entity] of entities.entries()) {
    assert.deepEqual(after.get(entity.id + ':2026'), before.get(entity.id + ':2026'));
    if (index >= 3) assert.deepEqual(after.get(entity.id + ':2027'), before.get(entity.id + ':2027'));
  }
  console.log('A €520 / ASP €1.040, C €1.647,50 annui e €823,75 nel 2027, Comune B da acquisire con A visibile.');
  console.log('H €2.000 una sola volta, totale rilevante €215.000. Base già inclusa intera/parziale, cessazione €1.550→€2.750, Cabina, storia e isolamento verificati.');
}
