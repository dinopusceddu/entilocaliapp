import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import { expect } from '@playwright/test';
import { openPdf } from './casi_documenti_2027.mjs';

export async function verifyOfficeToolbox(openSession) {
  const page = await openSession();
  const dir = process.env.FONDO04_SCREENSHOTS;
  if (dir) await mkdir(dir, {recursive:true});
  async function save(button, name) {
    const [download] = await Promise.all([page.waitForEvent('download',{timeout:15000}), button.evaluate(control => control.click())])
      .catch(async error => {
        console.log('Esportazione ' + name + ': ' + (await page.locator('main').innerText()).slice(0,400));
        throw error;
      });
    if (dir) await download.saveAs(join(dir,name));
    return download.path();
  }
  async function home() {
    await page.getByRole('button',{name:'Torna al Toolbox'}).click();
  }
  const compensiOnly = process.argv.includes('--office-compensi');
  if (compensiOnly) {
    await page.getByTestId('card-straordinari').click();
    const result = page.locator('#riepilogo-compensi');
    const calculate = () => page.getByRole('button',{name:/Calcola Compensi/}).click();
    await page.getByLabel('Diurno (+15%)',{exact:true}).fill('2');
    await page.getByLabel('Modalità di recupero').selectOption('BANCA_ORE');
    await calculate();
    await expect(result.getByText(/Nota — Banca delle Ore/)).toBeVisible();
    await expect(result.getByText('Totale Complessivo').locator('..')).toContainText(/0,00/);
    await page.getByLabel('Tipo orario').selectOption('PART_TIME');
    await page.getByLabel('Percentuale part-time (%)').fill('50');
    await page.getByLabel('Ore entro il 25% (+15%)').fill('2');
    await calculate();
    await expect(result.getByText('Supplementare:',{exact:true}).locator('..')).toContainText(/€|EUR/);
    if (dir) await page.screenshot({path:join(dir,'compensi-individuali-part-time.png')});
    console.log('Compensi staging: banca ore a €0 e supplementare per due ore di part-time al 50%.');
    return;
  }
  if (!process.argv.includes('--office-normativa')) {
    await page.getByTestId('card-straordinari').click();
    await expect(page.getByRole('heading',{name:'Calcolo straordinari e indennità',level:1})).toBeVisible();
    await page.getByLabel('Diurno (+15%)',{exact:true}).fill('2');
    await page.getByRole('button',{name:/Calcola Compensi/}).click();
    const csv = await save(page.getByRole('button',{name:/Esporta CSV/}), 'compensi-individuali.csv');
    assert.match(await readFile(await csv,'utf8'), /STRAORDINARIO|Straordinario/);
    const individualPrint = page.getByRole('button',{name:/Esporta PDF/});
    await expect(async () => {
      if (!await individualPrint.isVisible()) {
        await page.getByLabel('Diurno (+15%)',{exact:true}).fill('2');
        await page.getByRole('button',{name:/Calcola Compensi/}).click();
      }
      await expect(individualPrint).toBeVisible({timeout:3500});
    }).toPass({timeout:12000});
    await page.evaluate(() => { window.print = () => { document.body.dataset.printRequested = 'true'; }; });
    await individualPrint.click();
    await expect(page.locator('body')).toHaveAttribute('data-print-requested', 'true');
    if (dir) await page.pdf({ path:join(dir,'compensi-individuali.pdf'), format:'A4' });
    await page.getByLabel('Modalità di recupero').selectOption('BANCA_ORE');
    await page.getByRole('button',{name:/Calcola Compensi/}).click();
    const bank = await save(page.getByRole('button',{name:/Esporta CSV/}),'compensi-banca-ore.csv');
    assert.match(await readFile(await bank,'utf8'), /TOTALE[^\n]*"0\.00"/);
    await page.getByLabel('Tipo orario').selectOption('PART_TIME');
    await page.getByLabel('Percentuale part-time (%)').fill('50');
    await page.getByLabel('Ore entro il 25% (+15%)').fill('2');
    await page.getByRole('button',{name:/Calcola Compensi/}).click();
    const partTime = await save(page.getByRole('button',{name:/Esporta CSV/}),'compensi-part-time.csv');
    assert.match(await readFile(await partTime,'utf8'), /Supplementare/i);
    console.log('Toolbox straordinari individuali: calcolo, CSV aperto e stampa browser, banca ore €0 e supplementare al 50%.');
    await home();
    await page.getByTestId('card-simulatore-ccnl-25-27').click();
    const xlsx = await save(page.getByRole('button',{name:/Export Excel/}),'tabellari-arretrati.xlsx');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(await xlsx);
    assert(workbook.worksheets.length >= 2);
    const pdf = await save(page.getByRole('button',{name:/Export PDF/}),'tabellari-arretrati.pdf');
    assert.match(await openPdf(await pdf), /Arretrati|ARRETRATI/);
    console.log('Toolbox tabellari: aperti XLSX (' + workbook.worksheets.map(s => s.name).join(', ') + ') e PDF arretrati');
  }
  async function openNormativa(name) {
    await home();
    await page.getByTestId('card-normativa').click();
    await page.getByText(name,{exact:true}).filter({visible:true}).last().click();
  }
  await openNormativa('Raccolta Sistematica');
  await expect(page.locator('main')).toContainText(/Art\.|Articolo/);
  await openNormativa('Guida al Contratto');
  await expect(page.locator('main')).toContainText(/contratto|schede/i);
  await openNormativa('Indice Analitico');
  await page.getByPlaceholder('Cerca voce indice...').fill('straordinario');
  await expect(page.locator('main')).toContainText(/straordinario/i);
  const article = page.getByRole('button',{name:/^Art\. \d/}).filter({visible:true}).first();
  await article.click();
  await expect(page.getByRole('heading',{name:'Raccolta Sistematica',exact:true}).first()).toBeVisible();
  await openNormativa('Indice Analitico');
  await page.getByPlaceholder('Cerca voce indice...').fill('straordinario');
  const guide = page.getByRole('button',{name:/^Scheda /}).filter({visible:true}).first();
  await guide.click();
  await expect(page.getByRole('heading',{name:'Guida al Contratto',exact:true}).first()).toBeVisible();
  await openNormativa('Ricerca Unificata');
  await page.getByRole('heading',{name:'Ricerca Normativa',level:1}).waitFor();
  const query = page.getByPlaceholder('Cerca articoli, commi, schede, argomenti...');
  await query.fill('straordinario');
  await query.press('Enter');
  await expect(page.getByText(/risultati? trovat[oi]/).first()).toBeVisible();
  await openNormativa('Pareri ARAN');
  await page.getByPlaceholder('Cerca per codice, testo o argomento...').fill('part-time');
  await expect(page.locator('main')).toContainText(/part-time/i);
  console.log('Toolbox Normativa: Raccolta, Guida, Indice, Ricerca e Pareri ARAN raggiunti');
}
