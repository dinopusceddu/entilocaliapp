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
    const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
    if (dir) await download.saveAs(join(dir,name));
    return download.path();
  }
  async function home() {
    await page.getByRole('button',{name:'Torna al Toolbox'}).click();
  }
  await page.getByTestId('card-straordinari').click();
  await expect(page.getByRole('heading',{name:'Calcolo straordinari e indennità',level:1})).toBeVisible();
  await page.getByLabel('Diurno (+15%)',{exact:true}).fill('2');
  await page.getByRole('button',{name:/Calcola Compensi/}).click();
  const csv = await save(page.getByRole('button',{name:/Esporta CSV/}), 'compensi-individuali.csv');
  assert.match(await readFile(await csv,'utf8'), /STRAORDINARIO|Straordinario/);
  const individualPrint = page.getByRole('button',{name:/Stampa|PDF/});
  await individualPrint.waitFor();
  await page.evaluate(() => { window.print = () => { document.body.dataset.printRequested = 'true'; }; });
  await individualPrint.click();
  await expect(page.locator('body')).toHaveAttribute('data-print-requested', 'true');
  if (dir) await page.pdf({ path:join(dir,'compensi-individuali.pdf'), format:'A4' });
  console.log('Toolbox straordinari individuali: calcolo, CSV aperto e stampa browser');
  await home();
  await page.getByTestId('card-simulatore-ccnl-25-27').click();
  const xlsx = await save(page.getByRole('button',{name:/Export Excel/}),'tabellari-arretrati.xlsx');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(await xlsx);
  assert(workbook.worksheets.length >= 2);
  const pdf = await save(page.getByRole('button',{name:/Export PDF/}),'tabellari-arretrati.pdf');
  assert.match(await openPdf(await pdf), /Arretrati|ARRETRATI/);
  console.log('Toolbox tabellari: aperti XLSX (' + workbook.worksheets.map(s => s.name).join(', ') + ') e PDF arretrati');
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
  await openNormativa('Ricerca Unificata');
  await page.getByRole('heading',{name:'Ricerca Normativa',level:1}).waitFor();
  await openNormativa('Pareri ARAN');
  await page.getByPlaceholder('Cerca per codice, testo o argomento...').fill('part-time');
  await expect(page.locator('main')).toContainText(/part-time/i);
  console.log('Toolbox Normativa: Raccolta, Guida, Indice, Ricerca e Pareri ARAN raggiunti');
}
