import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { seedStable2027, stableNames } from './casi_stabile_2027.mjs';

export const dl25Names = ['Comune prova DL25 2027', 'Comune separato DL25 2027', ...stableNames.slice(3)];

export function seedDl25Instruction2027(fund, index, year) {
  const { annualData: annual, fondoAccessorioDipendenteData: fad } = fund;
  if (year === 2026) {
    if (index === 0) {
      annual.dl25 = { stipendiTabellari2023NonDirigenti: 500000, fondoStabile2025Certificato: 198000, budgetEq2025: 30000 };
      fad.st_art58c1_CCNL2026_incremento014_MS2021 = 520;
      fad.vn_art58c2_incremento_max022_ms2021_anno2025 = 720;
      fad.st_art60c2_CCNL2026_decurtazioneIndennitaComparto = 200;
    }
    return;
  }
  seedStable2027(fund, index < 2 ? 0 : index + 1);
  if (index < 2) {
    const stable = annual.risorseStabili2027;
    Object.assign(stable, { census: 0, censusSource: 'Prospetto sintetico personale 2023' });
    Object.assign(stable.rows, { a: { included: 0, confirmed: true }, b: { amount: 0, included: 0, confirmed: true, source: 'Riparto sintetico a zero' } });
    delete stable.rows.d;
    if (index === 1) {
      annual.dl25 = { stipendiTabellari2023NonDirigenti: 500000, fondoStabile2025Certificato: 210000, budgetEq2025: 30000,
        priorCumulativeApplied: 0, priorStockProvenance: 'Prospetto sintetico 2026 B', instruction2027: {
          salarySource: 'Paghe 2023 B', stableSource: 'Certificazione 2025 B', eqSource: 'Bilancio EQ 2025 B',
        } };
    }
  } else if (index === 2) {
    annual.dl25 = { priorCumulativeApplied: 0, priorStockProvenance: 'Allegato A, stabile 2026, G.E. n. 149' };
  } else if (index === 3) {
    annual.dl25 = { priorCumulativeApplied: 90000, priorStockProvenance: 'Determina n. 519 e relazione tecnico-finanziaria 2026, Modulo I' };
  }
}

export async function verifyDl25Instruction2027({ entities, openSession, openFund, personnel, wizard, readRows, dir, nav }) {
  const before = structuredClone(await readRows());
  const card = page => page.locator('#risorse-stabili-2027');
  const panel = page => page.getByTestId('stable-letter-d');
  async function expand(details) {
    if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
  }
  async function open(page, entity, fromWizard) {
    await openFund(page, entity);
    if (fromWizard) {
      await wizard(page);
      await page.getByRole('button', { name: 'Apri Risorse stabili 2027' }).click();
    } else await personnel(page);
    await expand(card(page));
    await expand(panel(page));
  }
  const fill = (page, label, value) => panel(page).getByLabel(label).fill(String(value));
  const decision = (page, value) => panel(page).getByLabel('Decisione dell’ente per il 2027').selectOption(value);
  const confirm = page => panel(page).getByRole('button', { name: 'Conferma istruttoria' }).click();
  const confirmButton = page => panel(page).getByRole('button', { name: 'Conferma istruttoria' });
  async function save(page) {
    await panel(page).getByRole('button', { name: 'Salva istruttoria' }).click();
    await expect(panel(page).getByText('Istruttoria salvata nella pratica 2027.')).toBeVisible();
  }
  async function capture(page, name) {
    if (!dir) return;
    await panel(page).locator(':scope > summary').evaluate(node => node.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => window.scrollBy(0, -130));
    await page.screenshot({ path: dir + '/' + name });
  }
  const town = await openSession();
  await open(town, entities[0], true);
  await panel(town).getByText('Riscontri della pratica 2026 e provenienza', { exact: true }).click();
  await panel(town).getByRole('button', { name: 'Leggi la pratica 2026' }).click();
  await expect(panel(town)).toContainText('Pratica 2026 consultata in sola lettura.');
  await expect(panel(town)).toContainText('0,14% Fondo 2026 € 520,00');
  await expect(panel(town)).toContainText('0,22% Fondo 2025 € 720,00');
  await panel(town).getByRole('button', { name: 'Riprendi gli importi di base mancanti' }).click();
  await panel(town).getByText('Riscontri della pratica 2026 e provenienza', { exact: true }).click();
  await panel(town).getByText('Dati per il 48% e fonti', { exact: true }).click();
  await expect(panel(town).getByLabel('Stipendi tabellari 2023 (€)')).toHaveValue('500000');
  await fill(town, 'Prospetto tabellari 2023', 'Tabulato sintetico paghe 2023');
  await fill(town, 'Prospetto e certificazione della stabile 2025', 'Prospetto sintetico e verbale R5/2025');
  await fill(town, 'Atto di bilancio EQ 2025', 'Bilancio sintetico EQ 2025');
  await panel(town).getByText('Dati per il 48% e fonti', { exact: true }).click();
  await fill(town, 'Quota D.L. 25 già compresa nella stabile 2026 (€)', 0);
  await fill(town, 'Fonte della quota già consolidata o dello zero', 'Prospetto sintetico 2026, nessuna quota ');
  await decision(town, 'ADDITIONAL');
  await fill(town, 'Atto o riscontro della decisione 2027', 'Delibera sintetica 2027 D1');
  await fill(town, 'Importo dell’atto destinato al Fondo dipendenti (€)', 5000);
  await expect(panel(town).getByTestId('dl25-residual')).toHaveText('€ 12.000,00');
  await expect(panel(town).getByTestId('dl25-new')).toHaveText('Da acquisire');
  await expect(panel(town)).toContainText('Acquisisci la verifica 2027 della spesa di personale');
  await expect(confirmButton(town)).toBeDisabled();
  await save(town);
  await capture(town, 'istruttoria-da-completare.png');
  await panel(town).getByText('Sostenibilità finanziaria 2027', { exact: true }).click();
  await fill(town, 'Valore soglia della spesa di personale (€)', 780000);
  await fill(town, 'Spesa di personale dopo l’incremento (€)', 735000);
  await fill(town, 'Prospetto e verifica dei vincoli di spesa di personale', 'Prospetto sintetico 2027 spesa e oneri');
  await fill(town, 'Asseverazione dell’equilibrio pluriennale', 'Verbale sintetico 2027 R11');
  await panel(town).getByText('Sostenibilità finanziaria 2027', { exact: true }).click();
  await fill(town, 'Importo dell’atto destinato al Fondo dipendenti (€)', 13000);
  await expect(panel(town)).toContainText('L’importo aggiuntivo supera la capacità residua.');
  await expect(confirmButton(town)).toBeDisabled();
  await fill(town, 'Importo dell’atto destinato al Fondo dipendenti (€)', 5000);
  await confirm(town);
  await expect(panel(town)).toContainText('Incremento disposto');
  await expect(panel(town).getByTestId('dl25-new')).toHaveText(/€ 5\.?000,00/);
  await save(town);
  const townKey = entities[0].id + ':2027';
  const stored = structuredClone((await readRows()).get(townKey).fund_data);
  await save(town);
  assert.deepEqual((await readRows()).get(townKey).fund_data, stored);
  await capture(town, 'massimo-e-importo-disposto.png');
  await panel(town).getByRole('button', { name: 'Torna al totale stabile' }).click();
  await expect(town.getByTestId('stable-2027-total')).toHaveText('€ 183.400,00');
  await expect(town.getByTestId('stable-2027-register').getByText(/Stanziamento D\.L\. 25\/2025/)).toHaveCount(1);
  await card(town).getByRole('button', { name: 'Apri la verifica complessiva del limite' }).click();
  await expect(town.getByTestId('art23-2027-current')).toHaveText('€ 215.000,00');
  await nav(town, 'nav-cabina-regia').click();
  await expect(town.getByTestId('cabina-art23-2027')).toContainText(/5\.?000,00/);
  await town.close();

  const fresh = await openSession();
  await open(fresh, entities[0], false);
  await expect(panel(fresh).getByTestId('dl25-new')).toHaveText(/€ 5\.?000,00/);
  await expect(panel(fresh).getByLabel('Atto o riscontro della decisione 2027')).toHaveValue('Delibera sintetica 2027 D1');
  await panel(fresh).getByRole('button', { name: 'Apri la scheda EQ 2027' }).click();
  await expect(fresh.getByRole('heading', { name: 'Fondo delle Elevate Qualificazioni (EQ)' })).toBeVisible();
  await fresh.getByRole('button', { name: 'Torna alla verifica complessiva' }).click();
  await expect(panel(fresh).locator(':scope > summary')).toBeFocused();
  await fill(fresh, 'Quota D.L. 25 già compresa nella stabile 2026 (€)', 3000);
  await fill(fresh, 'Fonte della quota già consolidata o dello zero', 'Prospetto sintetico 2026, €3.000 nella base');
  await decision(fresh, 'TOTAL');
  await fill(fresh, 'Importo dell’atto destinato al Fondo dipendenti (€)', 3000);
  await confirm(fresh);
  await expect(panel(fresh).getByTestId('dl25-new')).toHaveText('€ 0,00');
  await fill(fresh, 'Importo dell’atto destinato al Fondo dipendenti (€)', 5000);
  await confirm(fresh);
  await expect(panel(fresh).getByTestId('dl25-new')).toHaveText(/€ 2\.?000,00/);
  await save(fresh);
  await expect(fresh.getByTestId('stable-2027-total')).toHaveText('€ 180.400,00');
  await fill(fresh, 'Importo dell’atto destinato al Fondo dipendenti (€)', '');
  await decision(fresh, 'NOT_EXERCISED');
  await fill(fresh, 'Atto o riscontro della decisione 2027', 'Delibera sintetica 2027 D2: nessun nuovo incremento');
  await confirm(fresh);
  await expect(panel(fresh).locator('summary').first()).toContainText('Facoltà non esercitata');
  await expect(panel(fresh).getByTestId('dl25-new')).toHaveText('€ 0,00');
  await save(fresh);
  await expect(fresh.getByTestId('stable-2027-register').getByText(/Stanziamento D\.L\. 25/)).toHaveCount(0);
  await fresh.close();

  const second = await openSession();
  await open(second, entities[1], false);
  await expect(panel(second).locator('summary').first()).toContainText('Nessuna capacità residua');
  await expect(panel(second).getByTestId('dl25-residual')).toHaveText('€ 0,00');
  await confirm(second);
  await expect(panel(second).getByTestId('dl25-new')).toHaveText('€ 0,00');
  await second.close();

  for (const [index, entity] of entities.entries()) {
    if (index < 2) continue;
    const page = await openSession();
    await open(page, entity, false);
    await expect(panel(page)).toContainText(['€ 100.448,60', '€ 1.888.675,00', '€ 105.773,36'][index - 2]);
    if (index === 2) await expect(panel(page)).toContainText('certificazione della riduzione permanente');
    if (index === 3) await expect(panel(page)).toContainText('€ 90.000,00');
    if (index === 4) await expect(panel(page)).toContainText('30 del 06/11/2026');
    await expect(panel(page).getByTestId('dl25-new')).toHaveText('Da acquisire');
    await page.close();
  }
  const after = await readRows();
  assert.equal(after.size, before.size);
  for (const [index, entity] of entities.entries()) {
    assert.deepEqual(after.get(entity.id + ':2026'), before.get(entity.id + ':2026'));
    if (index > 0) assert.deepEqual(after.get(entity.id + ':2027'), before.get(entity.id + ':2027'));
  }
  console.log('€12.000 residui, €5.000 iscritti una sola volta, €215.000 soggetti e €5.000 di margine. Atto complessivo €3.000 → zero e €5.000 → €2.000.');
  console.log('Bozza senza sostenibilità e sopra massimo, facoltà non esercitata, capacità esaurita, Cabina, storia e isolamento verificati.');
}
