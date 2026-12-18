import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { createRequire } from 'node:module';
import ExcelJS from 'exceljs';
import { expect } from '@playwright/test';
import { allocationNames, seedAllocation2027 } from './casi_riparto_2027.mjs';

export const documentNames = allocationNames;

export function seedDocuments2027(fund, index, year) {
  seedAllocation2027(fund, index, year);
  if (index > 1 || year !== 2027) return;
  const a = fund.annualData;
  a.art33Evidence = { ...a.art33Evidence, staff2027Kind: 'actual', staff2027Source: 'Prospetto sintetico presenze a consuntivo 2027' };
  a.documentMetadata = {
    numeroDetermina: '15', dataDetermina: '2027-12-01', numVerbaleRevisori: '8', dataVerbaleRevisori: '2027-11-29',
    opinionOutcome: 'FAVORABLE', firmaDigitale: 'Responsabile sintetico',
  };
  if (index === 1) return;
  a.aperturaFondo2027.compartment60 = { actAmount: 0, included: 0, actSource: 'Riscontro sintetico R1: assenza di destinatari 2026',
    rosterSource: 'Prospetto sintetico P1 al 1° gennaio 2026', rosterComplete: true, population: [], originalBase: 100000 };
  a.costituzione2027.adoption = 'adopted';
  Object.assign(fund.fondoElevateQualificazioniData, {
    st_art16c2_retribuzionePosizione: 24000, va_art16c3_retribuzioneRisultato: 6000,
  });
  const act = 'Ipotesi di riparto sintetica P1/2027';
  a.riparto2027 = { performanceParticipants: 5, agreement: 'CCI sintetico n. 12/2027 (registrazione parziale)', rows: [
    { id: 'performance-docs', institute: 'organisational', source: 'variable', proposed: 1400, act },
    { id: 'specifiche-docs', institute: 'responsibilities', source: 'variable', proposed: 1200, act },
    { id: 'welfare-docs', institute: 'welfare', source: 'variable', proposed: 2400, act },
    { id: 'performance-stabile-docs', institute: 'individual', source: 'stable', proposed: 70000, agreed: 3000,
      paid: 1200, paymentAct: 'Liquidazione sintetica n. 9/2027', act },
  ] };
}

const normal = text => text.replace(/\s+/gu, ' ').trim();
const amount = (euro, integer) => new RegExp(euro ? '€\\s*' : '', 'u').source + String(integer).replace(/(\d)(?=(\d{3})+$)/g, '$1\\.?') + ',00';
const matchAmount = (text, value) => assert.match(text, new RegExp(amount(true, value), 'u'));
const hasPair = (text, title, value) => assert.match(text, new RegExp(title + '[^€]{0,105}' + amount(true, value), 'u'));

export async function openPdf(path) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.js');
  const require = createRequire(import.meta.url);
  const standardFontDataUrl = join(dirname(require.resolve('pdfjs-dist/package.json')), 'standard_fonts') + sep;
  const doc = await getDocument({ data: new Uint8Array(await readFile(path)), disableFontFace: true, isEvalSupported: false, standardFontDataUrl }).promise;
  try {
    assert.ok(doc.numPages > 0);
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) pages.push((await (await doc.getPage(i)).getTextContent()).items.map(item => item.str ?? '').join(' '));
    return normal(pages.join(' '));
  } finally { await doc.destroy(); }
}

export async function verifyDocuments2027({ entities, openSession, openFund, wizard, readRows, dir, nav, visitOffice, visitReal }) {
  const folder = dir || await mkdtemp(join(tmpdir(), 'fondo15-'));
  await mkdir(folder, { recursive: true });
  const files = [];
  try {
    const before = structuredClone(await readRows());
    const mainKey = entities[0].id + ':2027';
    const page = await openSession();
    const card = page => page.locator('#documenti-fondo-2027');
    const doc = page => page.getByTestId('fund-document-preview');
    const pick = (page, title) => card(page).getByRole('button', { name: new RegExp('^' + title) }).click();
    const openFromContext = page => page.getByRole('button', { name: 'Apri Documenti del Fondo 2027', exact: true }).click();
    async function download(page, label, name) {
      const [download] = await Promise.all([
        page.waitForEvent('download'), card(page).getByRole('button', { name: label, exact: true }).click(),
      ]);
      const path = join(folder, name);
      await download.saveAs(path);
      files.push(path);
      return name.endsWith('.pdf') ? openPdf(path) : name.endsWith('.txt') ? normal(await readFile(path, 'utf8')) : path;
    }
    await openFund(page);
    await wizard(page);
    if (visitOffice) await visitOffice(page, download);
    else await openFromContext(page);
    await expect(doc(page)).toContainText('Costituzione documentata');
    const determina = await download(page, 'Scarica PDF', 'determina-costituzione-2027.pdf');
    hasPair(determina, 'Parte stabile prima delle decurtazioni', 100000);
    hasPair(determina, 'Parte variabile prima delle decurtazioni', 8000);
    hasPair(determina, 'Decurtazioni documentate', 1000);
    hasPair(determina, 'Fondo dopo le decurtazioni', 107000);
    hasPair(determina, 'Comparto rilevante per il limite', 105000);
    assert.match(determina, /Determina sintetica 2027 F1/);
    const determinaTxt = await download(page, 'Scarica TXT', 'determina-costituzione-2027.txt');
    hasPair(determinaTxt, 'Fondo dopo le decurtazioni', 107000);
    await pick(page, 'Relazione tecnico-finanziaria');
    const relazione = await download(page, 'Scarica TXT', 'relazione-tecnico-finanziaria-2027.txt');
    hasPair(relazione, 'Limite applicabile', 220000);
    hasPair(relazione, 'Risorse complessive rilevanti per il limite', 145000);
    hasPair(relazione, 'Margine', 75000);
    assert.match(relazione, /Limite rispettato, con margine/);
    const relazionePdf = await download(page, 'Scarica PDF', 'relazione-tecnico-finanziaria-2027.pdf');
    hasPair(relazionePdf, 'Risorse complessive rilevanti per il limite', 145000);

    const full = await download(page, 'Scarica riepilogo generale PDF', 'prospetti-completi-2027.pdf');
    for (const value of [107000,105000,145000,30000,77000,2000,75000,3000,1200,1800]) matchAmount(full, value);
    assert.match(full, /Accertamento sintetico L1/);
    const xlsx = await download(page, 'Scarica XLS Fondo', 'fondo-e-prospetti-2027.xlsx');
    const book = new ExcelJS.Workbook();
    await book.xlsx.readFile(xlsx);
    function cells(name, label) {
      const sheet = book.getWorksheet(name);
      const row = sheet.getRows(1, sheet.rowCount).find(row => String(row.getCell(1).value).startsWith(label));
      assert.ok(row, name + ' · ' + label);
      return row.values.slice(2);
    }
    assert.equal(cells('Costituzione', 'Fondo dopo le decurtazioni')[0], 107000);
    assert.equal(cells('Costituzione', 'Comparto rilevante per il limite')[0], 105000);
    assert.equal(cells('Limite', 'Risorse complessive rilevanti')[0], 145000);
    assert.equal(cells('Utilizzi', 'Oneri fissi già spettanti')[0], 30000);
    assert.equal(cells('Utilizzi', 'Disponibile per gli utilizzi')[0], 77000);
    assert.equal(cells('Utilizzi', 'Vincoli riservati')[0], 2000);
    assert.equal(cells('Utilizzi', 'Disponibilità da ripartire')[0], 75000);
    assert.deepEqual(cells('Utilizzi', 'Premi per la performance individuale').slice(0, 5), [70000,3000,1200,1800,'Ipotesi di riparto sintetica P1/2027 · Liquidazione sintetica n. 9/2027']);

    await pick(page, 'Prospetto di contrattazione');
    await expect(doc(page)).toContainText('Carenza € 100,00');
    await expect(page.getByTestId('fund-document-status')).toContainText('BOZZA');
    const uncorrected = await download(page, 'Scarica PDF', 'proposta-originaria-2027.pdf');
    hasPair(uncorrected, 'Performance variabile proposta', 1400);
    hasPair(uncorrected, 'Carenza per la performance', 100);
    assert.match(uncorrected, /Proposta · Quota di performance inferiore al 30%/);
    const previewRow = doc(page).getByTestId('fund-document-notices').locator('li').filter({ hasText: 'Proposta · Quota di performance inferiore al 30%' });
    assert.deepEqual((await readRows()).get(mainKey), before.get(mainKey), 'Generare e scaricare modifica la pratica');
    await previewRow.getByRole('button').click();
    const perf = page.locator('#riparto-performance-docs');
    const welfare = page.locator('#riparto-welfare-docs');
    await expect(perf.locator(':scope > summary')).toBeFocused();
    await perf.getByLabel('Importo stanziato / concordato (€)', { exact: true }).fill('1500');
    await welfare.locator(':scope > summary').click();
    await welfare.getByLabel('Importo stanziato / concordato (€)', { exact: true }).fill('2300');
    await page.getByRole('button', { name: 'Salva il riparto 2027' }).click();
    await expect(page.getByText('Riparto salvato nella pratica 2027.')).toBeVisible();
    await page.getByRole('button', { name: 'Torna al documento aggiornato' }).click();
    await expect(doc(page)).toBeFocused();
    await expect(doc(page).getByRole('heading', { name: 'Prospetto di utilizzo per la contrattazione integrativa' })).toBeVisible();
    await expect(doc(page).getByTestId('fund-document-notices')).not.toContainText('Proposta · Quota di performance inferiore al 30%');
    const corrected = await download(page, 'Scarica PDF', 'proposta-corretta-2027.pdf');
    hasPair(corrected, 'Performance variabile proposta', 1500);
    hasPair(corrected, 'Carenza per la performance', 0);
    assert.doesNotMatch(corrected, /Proposta · Quota di performance inferiore al 30%/);
    const txt = await download(page, 'Scarica TXT', 'proposta-corretta-2027.txt');
    hasPair(txt, 'Piani di welfare integrativo.{0,70}Proposto', 2300);
    for (const value of [77000,3000,1200,1800]) matchAmount(corrected, value);
    assert.match(uncorrected, new RegExp(amount(true, 2400), 'u'));
    assert.match(corrected, new RegExp(amount(true, 2300), 'u'));
    const correctedState = structuredClone((await readRows()).get(mainKey));
    await page.close();

    const fresh = await openSession();
    await openFund(fresh);
    await nav(fresh, 'nav-cabina-regia').click();
    await openFromContext(fresh);
    await pick(fresh, 'Prospetto di contrattazione');
    await expect(doc(fresh)).toContainText(/1\.?500,00/);
    await nav(fresh, 'nav-distribuzione').click();
    await openFromContext(fresh);
    await expect(doc(fresh)).toContainText('Costituzione documentata');
    await fresh.close();

    for (const [i, entity] of entities.entries()) {
      if (!i) continue;
      const other = await openSession();
      await openFund(other, entity);
      await nav(other, 'nav-documenti').click();
      if (visitReal) await visitReal(other, entity, download);
      if (i === 1) {
        await pick(other, 'Prospetto di contrattazione');
        await expect(doc(other)).not.toContainText('CCI sintetico n. 12/2027');
      } else {
        await expect(other.getByTestId('fund-document-status')).toContainText('BOZZA');
        if (/Cremona/.test(entity.name)) {
          const draft = await download(other, 'Scarica PDF', 'bozza-cremona-parere-comparto.pdf');
          assert.match(draft, /BOZZA/);
          assert.match(draft, /Verbale n\. 70 del 04\/06\/2026/);
          assert.match(draft, /riguarda il personale dirigente/);
          assert.match(draft, /Acquisisci il parere sul Fondo del personale non dirigente/);
          assert.match(draft, /Costituzione \/ Personale \/ Parte stabile certificata 2026/);
        } else if (/Valchiavenna/.test(entity.name)) {
          await expect(doc(other)).toContainText(/0,01/);
          await expect(doc(other)).toContainText(/1,00/);
          await expect(doc(other)).toContainText(/Allegato C/);
        } else if (/San Colombano/.test(entity.name)) {
          await expect(doc(other)).toContainText('30 del 06/11/2026');
          await expect(doc(other)).toContainText('copertura di bilancio inclusi incentivi, oneri e IRAP');
        }
      }
      await other.close();
    }
    const after = await readRows();
    assert.equal(after.size, before.size);
    for (const [key, row] of before) if (key !== mainKey) assert.deepEqual(after.get(key), row);
    assert.deepEqual(after.get(mainKey), correctedState);
    const old = before.get(mainKey).fund_data.annualData;
    const updated = correctedState.fund_data.annualData;
    assert.deepEqual(updated.costituzione2027, old.costituzione2027);
    assert.deepEqual(updated.documentMetadata, old.documentMetadata);
    assert.deepEqual(updated.riparto2027.rows.find(row => row.id === 'performance-stabile-docs'), old.riparto2027.rows.find(row => row.id === 'performance-stabile-docs'));
    console.log('Aperti 6 PDF, 3 TXT e 1 XLSX scaricati. Riscontri su costituzione, limite e utilizzi al centesimo.');
    console.log('Proposta 1400 → 1500, welfare 2400 → 2300, saldo 77000, concordato 3000, liquidato 1200, residuo 1800. Riapertura, isolamento e 2026 integro.');
  } finally {
    if (!dir) {
      for (const path of files) await unlink(path);
      await rmdir(folder);
    }
  }
}
