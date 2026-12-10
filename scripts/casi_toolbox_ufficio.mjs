import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import { expect } from '@playwright/test';
import { openPdf } from './casi_documenti_2027.mjs';

async function verifyPartTimeDownload(page, dir) {
  await page.getByTestId('app-ready').click();
  await expect(page.getByText('GUEST',{exact:true})).toBeVisible();
  await page.getByTestId('app-ready').click();
  await page.getByTestId('card-straordinari').click();
  await page.getByLabel('Tipo orario').selectOption('PART_TIME');
  await page.getByLabel('Percentuale part-time (%)').fill('50');
  await page.getByLabel('Ore entro il 25% (+15%)').fill('2');
  await page.getByRole('button',{name:/Calcola Compensi/}).press('Enter');

  const row = page.getByRole('row').filter({hasText:'Ore supplementari entro il 25%'});
  const price = (2017.97 + 168.16 + 32.06) / 78;
  const hourly = price.toFixed(2);
  const total = (Number(hourly) * 2 * 1.15).toFixed(2);
  await expect(row).toContainText(hourly.replace('.',','));
  await expect(row).toContainText(total.replace('.',','));

  const trace = [];
  await page.exposeFunction('recordExportStage', event => trace.push(event));
  await page.evaluate(() => {
    for (const type of ['pointerdown', 'pointerup', 'click']) {
      document.addEventListener(type, event => {
        const button = event.target.closest('button');
        void window.recordExportStage({action:type,target:button?.innerText.trim() || event.target.tagName});
      },true);
    }
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    const click = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = blob => {
      const url = create(blob);
      if (blob.type.startsWith('text/csv')) void window.recordExportStage({action:'blob',bytes:blob.size,type:blob.type});
      return url;
    };
    URL.revokeObjectURL = url => {
      if (url.startsWith('blob:')) void window.recordExportStage({action:'revoke'});
      revoke(url);
    };
    HTMLAnchorElement.prototype.click = function () {
      if (this.href.startsWith('blob:')) void window.recordExportStage({action:'anchor', filename:this.download, connected:this.isConnected});
      click.call(this);
    };
  });

  const exportButton = page.getByRole('button',{name:/Esporta CSV/});
  await exportButton.scrollIntoViewIfNeeded();
  const [download] = await Promise.all([
    page.waitForEvent('download',{timeout:15000}),
    process.argv.includes('--export-keyboard')
      ? exportButton.press('Enter')
      : exportButton.click(),
  ]).catch(error => {
    console.error('Download CSV: '+JSON.stringify(trace));
    throw error;
  });
  assert.equal(await download.failure(),null);
  const csv = await readFile(await download.path(),'utf8');
  assert.match(download.suggestedFilename(), /^compensi_[\d-]+\.csv$/);
  const rows = csv.trim().split(/\r?\n/);
  assert.equal(rows.length,3);
  assert.deepEqual(rows[1].split(';'), [
    '"Ore supplementari entro il 25%"','"Art. 62 c.2a CCNL 2018"','2.0',hourly,'15%',total,
  ]);
  assert.equal(rows[2].split(';').at(-1),'"'+total+'"');
  assert(trace.some(event => event.action === 'blob' && event.bytes > 0));
  assert(trace.some(event => event.action === 'anchor'));
  if (dir) {
    await download.saveAs(join(dir,'compensi-part-time-50.csv'));
    await page.screenshot({path:join(dir,'compensi-part-time-50.png')});
  }
  console.log('CSV part-time scaricato e aperto: C3, 50%, 2 ore, base oraria €'+hourly+', maggiorazione 15%, totale €'+total);
  console.log('Traccia download: '+JSON.stringify(trace));
}

export async function verifyOfficeToolbox(openSession, openFund) {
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
  if (process.argv.includes('--office-export-part-time')) {
    await openFund(page);
    await home();
    await verifyPartTimeDownload(page, dir);
    return;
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
