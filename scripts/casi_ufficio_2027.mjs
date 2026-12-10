import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import { expect } from '@playwright/test';
import { documentNames, seedDocuments2027, verifyDocuments2027 } from './casi_documenti_2027.mjs';

export const officeNames = ['Comune sintetico prova ufficio', 'Comune con dirigenza e riparto da acquisire', ...documentNames.slice(2)];
const real = [
  { act: 3625.59, net: 100448.60, gross: 104074.19, cuts: 3625.59, ref: 'G.E. 149/2026, Allegato A p. 1 · Riduzione per indennità di comparto' },
  { act: 70839, net: 1888675, gross: 2110930, cuts: 222255, ref: 'Relazione tecnico-finanziaria 2026, pp. 1–2 Modulo I e p. 5 sezione IV' },
  { act: 3442.25, net: 105773.36, gross: 136563.13, cuts: 30789.77, ref: 'Determina 618 del 09/11/2026, Allegato A p. 1 r. 27 e p. 3 rr. A–D' },
];

export function seedOffice2027(fund, index, year) {
  seedDocuments2027(fund, index, year);
  const a = fund.annualData;
  if (year === 2026) {
    // Synthetic outcome in whole euros for the independent three-prospect reconciliation.
    if (index === 0) Object.assign(fund.fondoAccessorioDipendenteData, {
      st_art79c1_art67c1_unicoImporto2017: 100000, st_art60c2_CCNL2026_decurtazioneIndennitaComparto: 0,
    });
    return;
  }
  if (index === 0) {
    a.aperturaFondo2027.compartment60 = { actAmount: 0, included: 0, actSource: 'Riscontro sintetico R1: assenza di destinatari 2026',
      rosterSource: 'Prospetto sintetico P1 al 1° gennaio 2026', rosterComplete: true, population: [], originalBase: 100000 };
    fund.personaleServizio.dettagli = [{ id: 'pt-ufficio', areaQualifica: 'ISTRUTTORE', partTimePercentage: 50, fullYearService: true }];
  } else if (index === 1) {
    a.hasDirigenza = true;
    a.haDirigenza2018 = true;
    delete a.risorseStabili2027.rows.b;
    a.aperturaFondo2027.compartment60 = { originalBase: 100000 };
    fund.historicalData.fondoDirigenza2016 = 50000;
    a.utilizzi2027.fixed.allowance = { mode: 'aggregate', source: 'Prospetto sintetico senza decreto', period: '2027',
      cohorts: [{ id: 'i', area: 'instructors', units: 1, percent: 100, firstMonths: 6, secondMonths: 6 }] };
  } else {
    const doc = real[index - 2];
    a.aperturaFondo2027.compartment60 = { actAmount: doc.act, actSource: doc.ref, included: doc.act,
      gross: doc.gross, deductions: doc.cuts, stockSource: doc.ref, originalBase: doc.net };
  }
}

const expand = async details => {
  if (await details.getAttribute('open') == null) await details.locator(':scope > summary').click();
};
const currency = value => new RegExp('€\\s*' + value.toFixed(2).split('.')[0].replace(/(\d)(?=(\d{3})+$)/g, '$1\\.?') + ',' + value.toFixed(2).slice(-2), 'u');
const field = (page, id, n) => expect(page.getByTestId(id)).toHaveText(currency(n));
const section = (page, id) => page.locator('#' + id);

export async function verifyOfficeInfo({ openSession, openFund, dir }) {
  const page = await openSession();
  await openFund(page);
  await page.getByRole('navigation', {name:'Sezioni del Fondo corrente'}).filter({visible:true})
    .getByRole('button',{name:'Richiedi info'}).click();
  async function ask(question) {
    await page.getByPlaceholder('Scrivi la tua domanda qui...').fill(question);
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/functions/v1/chat-rag') && r.request().method() === 'POST',{timeout:30000}),
      page.getByRole('button',{name:'Invia',exact:true}).click(),
    ]);
    return response;
  }
  const real = await ask('Quale documento attesta la costituzione del Fondo? Caso sintetico di collaudo.');
  if (real.ok()) {
    const payload = await real.json();
    console.log('Chat-rag reale: HTTP ' + real.status() + ', riferimenti restituiti ' + (payload.sources?.length ?? 0));
  } else {
    await expect(page.getByText('Errore:',{exact:true})).toBeVisible();
    await expect(page.getByText(/Assistente non disponibile. Riprova più tardi/)).toBeVisible();
    if (dir) await page.screenshot({path:join(dir,'chat-rag-staging-indisponibile.png')});
    console.log('Chat-rag reale: HTTP ' + real.status() + ', avviso di indisponibilità nel browser');
  }
  const excerpt = 'Nel caso sintetico il riferimento per costituire il Fondo è la determina di costituzione, sezione 2.';
  await page.route('**/functions/v1/chat-rag', route => {
    const {query} = route.request().postDataJSON();
    const adequate = query.includes('costituzione');
    return route.fulfill({ json: adequate
      ? {answer:'Il riferimento è la determina di costituzione.',sources:[{title:'Manuale sintetico di collaudo',part:2,excerpt}]}
      : {answer:'Non ho trovato questa informazione nelle fonti disponibili.',sources:[]} });
  });
  await ask('Nel corpus simulato quale atto documenta la costituzione?');
  await expect(page.getByText('Il riferimento è la determina di costituzione.',{exact:true})).toBeVisible();
  await page.getByText('Manuale sintetico di collaudo · parte 2',{exact:true}).click();
  await expect(page.getByText(excerpt,{exact:true})).toBeVisible();
  if (dir) await page.screenshot({path:join(dir,'fonte-interfaccia-simulata.png')});
  await ask('Nel corpus simulato qual è la data di chiusura del 2041?');
  await expect(page.getByText('Non ho trovato questa informazione nelle fonti disponibili.',{exact:true})).toBeVisible();
  console.log('Assistente con risposte simulate: fonte consultabile e risposta senza fonti verificati separatamente.');
}

export async function verifyOffice2027(context) {
  const { dir, nav, entities, openSession, openFund, personnel, readRows, releaseBuild } = context;
  const before = structuredClone(await readRows());
  async function visitOffice(page, download) {
    await page.getByRole('button', { name: 'Riprendi la costituzione del Fondo 2027', exact: true }).click();
    await expand(section(page, 'conglobamento-apertura-2027'));
    await field(page, 'art60-opening-base', 100000);
    await field(page, 'art60-opening-additional', 0);
    for (const id of ['quadro-storico-2016', 'quadro-risorse-2027', 'istruttoria-art33-2027', 'verifica-art23-2027',
      'risorse-stabili-2027', 'variabili-decurtazioni-2027', 'prospetto-costituzione-2027']) {
      const area = section(page, id);
      await expand(area);
      await expect(area.locator(':scope > summary')).toBeVisible();
    }
    await field(page, 'art23-2027-limit', 220000);
    await field(page, 'art23-2027-current', 145000);
    await field(page, 'constitution-gross', 108000);
    await field(page, 'constitution-total', 107000);
    await field(page, 'constitution-subject', 105000);
    await expect(page.getByTestId('nav-costituzione-dirigenza').filter({visible:true})).toHaveCount(0);
    for (const tab of ['nav-costituzione-eq', 'nav-costituzione-segretario', 'nav-verifica', 'nav-cabina-regia'])
      await nav(page, tab).click();
    await expect(page.getByTestId('cabina-art23-2027')).toContainText('Limite rispettato, con margine');
    const menus = page.getByRole('navigation', { name: 'Sezioni del Fondo corrente' }).filter({visible:true});
    await menus.getByRole('button', { name: 'Personale in servizio' }).click();
    await expect(page.getByRole('heading', { name: 'Riepilogo Risorse Assorbite' })).toBeVisible();
    await expect(page.getByText('Personale Equivalente (FTE) (Calcolato)', {exact:true}).locator('..')).toContainText('0.50');
    await menus.getByRole('button', { name: 'Richiedi info' }).click();
    await expect(page.getByRole('heading', { name: 'Chiedi informazioni' })).toBeVisible();
    await expect(page.getByPlaceholder('Scrivi la tua domanda qui...')).toBeEditable();
    if (releaseBuild) {
      await page.getByPlaceholder('Scrivi la tua domanda qui...').fill('Quale documento attesta la costituzione del Fondo? Caso sintetico.');
      const [response] = await Promise.all([
        page.waitForResponse(r => r.url().endsWith('/functions/v1/chat-rag') && r.request().method() === 'POST'),
        page.getByRole('button',{name:'Invia',exact:true}).click(),
      ]);
      assert.equal(response.status(),503);
      await expect(page.getByText(/Assistente non disponibile. Riprova più tardi/)).toBeVisible();
      if (dir) await page.screenshot({path:join(dir,'assistente-indisponibile.png')});
    }
    await personnel(page);
    const constitution = section(page, 'prospetto-costituzione-2027');
    await expand(constitution);
    await constitution.getByRole('button', {name:'Calcola le risorse disponibili per la contrattazione'}).click();
    await field(page, 'uses-fixed', 30000);
    await field(page, 'uses-available', 77000);
    await field(page, 'uses-restricted', 2000);
    await field(page, 'uses-free', 75000);
    await page.getByRole('button', {name:'Apri il prospetto di utilizzo 2027'}).click();
    await field(page, 'allocation-agreed', 3000);
    await field(page, 'allocation-paid', 1200);
    await field(page, 'allocation-outstanding', 1800);
    await page.getByRole('button', {name:'Apri Documenti del Fondo 2027'}).click();

    // Tabella 15 is a technical reconciliation, not a certified RGS schema.
    const reports = page.getByRole('heading', { name: /Tabella 15 del Conto Annuale/ }).locator('..');
    const preview = page.getByRole('button', { name: 'Anteprima', exact: true });
    await expect(reports).toBeVisible();
    const [xlsxDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', {name: /Scarica .*\(XLS\)$/}).click()]);
    const [csvDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', {name: /Scarica .*\(CSV\)$/}).click()]);
    if (dir) {
      await xlsxDownload.saveAs(join(dir, 'tabella-15-ufficio.xlsx'));
      await csvDownload.saveAs(join(dir, 'tabella-15-ufficio.csv'));
    }
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(await xlsxDownload.path());
    const sheet = workbook.getWorksheet('Tabella 15');
    const csv = await readFile(await csvDownload.path(), 'utf8');
    assert.match(csv, /RGS_SCHEMA_UNVERIFIED/);
    const totals = sheet.getRows(1, sheet.rowCount).filter(row => /TOTALE GENERALE TABELLA 15|SUBTOTALE VERIFICATO/.test(String(row.getCell(2).value)));
    assert.equal(totals.length, 1);
    assert.equal(totals[0].getCell(3).value, 107000);
    assert.match(csv, /SUBTOTALE VERIFICATO[^\n]*107000/);
    console.log('Tabella 15: ' + totals[0].getCell(2).value + ' XLSX ' + totals[0].getCell(3).value + ' · CSV aperto, schema RGS non verificato');
    await preview.click();
    await expect(page.getByRole('heading', {name:'Anteprima Tabella 15', exact:true})).toBeVisible();
    await nav(page, 'nav-documenti').click();
  }
  async function visitReal(page, entity, download) {
    const i = entities.indexOf(entity);
    if (i === 1) {
      await nav(page, 'nav-costituzione-dirigenza').click();
      await personnel(page);
      await expand(section(page, 'risorse-stabili-2027'));
      await expect(section(page, 'risorse-stabili-2027')).toContainText(/provvedimento di riparto/);
      await nav(page, 'nav-documenti').click();
      return;
    }
    const expected = real[i-2];
    await personnel(page);
    await expand(section(page, 'conglobamento-apertura-2027'));
    await field(page, 'art60-opening-act', expected.act);
    await field(page, 'art60-opening-base', expected.net);
    await field(page, 'art60-opening-additional', 0);
    await expect(section(page,'conglobamento-apertura-2027')).toContainText('il prospetto dei destinatari');
    await nav(page, 'nav-documenti').click();
    const pdf = await download(page, 'Scarica PDF', 'scorporo-fascicolo-' + i + '.pdf');
    for (const value of [expected.act, expected.net]) assert.match(pdf,currency(value));
    assert.match(pdf,/Ulteriore decurtazione nel 2027[^€]{0,40}€ 0,00/);
    assert.match(pdf,/prospetto dei destinatari dell’indennità/);
    if (i === 2) { assert.match(pdf,currency(0.01)); assert.match(pdf,currency(1)); assert.match(pdf,/Allegato C/); }
    if (i === 3) {
      assert.match(pdf,/Acquisisci il parere sul Fondo del personale non dirigente/);
      assert.match(pdf,/Parte stabile prima delle decurtazioni\s+Da acquisire/);
    }
    if (i === 4) assert.match(pdf,/30 del 06\/11\/2026/);
  }
  await verifyDocuments2027({ ...context, visitOffice, visitReal });
  const closed = await openSession();
  await closed.getByTestId('cta-open-fondo-tool').click();
  const openClosed = closed.getByTestId('btn-open-fondo-' + entities[0].id + '-2026');
  await expect(async () => {
    if (await openClosed.isVisible()) await openClosed.click({timeout:2500});
    await expect(closed.getByText('Annualità chiusa · sola lettura').first()).toBeVisible({timeout:3500});
  }).toPass({timeout:20000});
  await nav(closed,'nav-documenti').click();
  await expect(closed.getByRole('heading',{name:'Generazione Report e Documentazione'})).toBeVisible();
  await expect(closed.getByTestId('save-draft-btn')).toBeDisabled();
  const after = await readRows();
  for (const entity of entities) assert.deepEqual(after.get(entity.id+':2026'), before.get(entity.id+':2026'));
  console.log('Percorso normale completo, menu Personale in servizio e Richiedi info, esercizio chiuso riaperto dal catalogo.');
}
