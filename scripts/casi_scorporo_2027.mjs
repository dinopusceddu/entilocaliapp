import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import { createRequire } from 'node:module';
import { expect } from '@playwright/test';
import { documentNames, seedDocuments2027 } from './casi_documenti_2027.mjs';

export const scorporoNames = ['Comune prova scorporo esterno', 'Comune prova archivio scorporo', ...documentNames.slice(2)];
const proof = {
  Valchiavenna: { actAmount: 3625.59, net: 100448.60, gross: 104074.19, deductions: 3625.59,
    source: 'Allegato A alla G.E. n. 149, p. 1 · Riduzione per indennità di comparto' },
  Cremona: { actAmount: 70839, net: 1888675, gross: 2110930, deductions: 222255,
    source: 'Relazione tecnico-finanziaria 2026, pp. 1–2 Modulo I, sezione I e p. 5 sezione IV' },
  'San Colombano': { actAmount: 3442.25, net: 105773.36, gross: 136563.13, deductions: 30789.77,
    source: 'Determina n. 618 · Allegato A, p. 1 riga 27 e p. 3 righe A–D' },
};

export function seedScorporo2027(fund, index, year) {
  seedDocuments2027(fund, index, year);
  const a = fund.annualData;
  if (index === 1 && year === 2026) {
    Object.assign(fund.fondoAccessorioDipendenteData, {
      st_art79c1_art67c1_unicoImporto2017: 100282, st_art60c2_CCNL2026_decurtazioneIndennitaComparto: 282,
    });
    a.documentMetadata = { numeroDetermina: '8', dataDetermina: '2026-03-26', numVerbaleRevisori: '6', dataVerbaleRevisori: '2026-03-24', opinionOutcome: 'FAVORABLE' };
    fund.wizard2026TransferSnapshot = { input: { datiArt60: { mode: 'guided', annoRiferimento: 2026,
      personaleInteroArea: { ISTRUTTORE: 2 },
      partTimeNativi: [{ id: 'pt', area: 'ISTRUTTORE', numeroDipendenti: 1, percentualePartTime: 50 }],
    } } };
  }
  if (year === 2027 && index < 2) {
    a.dl25 = { stipendiTabellari2023NonDirigenti: 500000, fondoStabile2025Certificato: 198000, budgetEq2025: 30000,
      priorCumulativeApplied: 0, priorStockProvenance: 'Prospetto 2026 sintetico',
      instruction2027: { salarySource: 'Paghe 2023', stableSource: 'Prospetto 2025', eqSource: 'Bilancio EQ 2025' } };
    a.utilizzi2027.fixed.allowance = { mode: 'aggregate', source: 'Prospetto sintetico paghe I1', period: '2027',
      cohorts: [{ id: 'i', area: 'instructors', units: 1, percent: 100, firstMonths: 6, secondMonths: 6 }] };
    a.utilizzi2027.decree = 'Riparto sintetico';
  }
}

function currency(value) {
  const [whole, cents] = value.toFixed(2).split('.');
  return new RegExp('€\\s*' + whole.replace(/(\d)(?=(\d{3})+$)/g, '$1\\.?') + ',' + cents, 'u');
}

export async function verifyScorporo2027({ entities, openSession, openFund, personnel, wizard, save, readRows, dir, nav }) {
  const before = structuredClone(await readRows());
  const opening = page => page.locator('#apertura-stabile-2026');
  const scorporo = page => page.locator('#conglobamento-apertura-2027');
  const exact = (locator, label) => locator.getByLabel(label, { exact: true });
  const doc = page => page.getByTestId('fund-document-preview');
  async function expand(details) {
    if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
  }
  async function open(page, entity, fromWizard) {
    await openFund(page, entity);
    if (fromWizard) {
      await wizard(page);
      await page.getByRole('button', { name: 'Riprendi la costituzione del Fondo 2027' }).click();
    } else await personnel(page);
    await expand(scorporo(page));
  }
  async function persist(page) {
    await expect(page.getByTestId('save-draft-btn')).toBeEnabled();
    try { await save(page); }
    catch (error) {
      console.error((await page.locator('body').innerText()).split('\n').filter(line => /salvat|remot|modific|conflitto|non dispon|bozza locale/i.test(line)).slice(0, 25).join('\n'));
      throw error;
    }
  }
  async function read(page, key, value) { await expect(page.getByTestId('art60-opening-' + key)).toHaveText(typeof value === 'number' ? currency(value) : value); }
  async function documentary(page, data) {
    const section = scorporo(page);
    await exact(section, 'Atto 2026 · allegato, pagina e riga').fill(data.source);
    await exact(section, 'Riduzione art. 60 riportata nell’atto (€)').fill(String(data.actAmount));
    await exact(section, 'Quota già recepita nella stabile netta (€)').fill(String(data.actAmount));
    if (data.gross != null) {
      await section.getByText('Lordo e decurtazioni documentate nel 2026', { exact: true }).click();
      await exact(section, 'Fonte della quadratura della stabile 2026').fill(data.source);
      await exact(section, 'Parte stabile lorda prima di tutte le decurtazioni (€)').fill(String(data.gross));
      await exact(section, 'Decurtazioni complessive compreso lo scorporo (€)').fill(String(data.deductions));
    }
  }
  async function record(page, { term, eligibility, hours, percentage }) {
    const section = scorporo(page);
    await section.getByRole('button', { name: 'Aggiungi gruppo del personale' }).click();
    const row = section.getByTestId('art60-opening-cohort').last();
    await exact(row, 'Area').selectOption('ISTRUTTORE');
    await exact(row, 'Unità').fill('1');
    await exact(row, 'Tipo di rapporto').selectOption(term);
    await exact(row, 'Presenza tra i destinatari').selectOption(eligibility);
    if (percentage) await exact(row, 'Percentuale part-time').fill(String(percentage));
    if (hours) await exact(row, 'Origine dell’orario').selectOption(hours);
    return row;
  }
  async function screenshot(page, name) {
    if (dir) {
      await scorporo(page).evaluate(node => node.scrollIntoView({ block: 'start' }));
      await page.evaluate(() => window.scrollBy(0, -138));
      await page.screenshot({path: join(dir, name)});
    }
  }
  async function downloadPdf(page, basename, expected) {
    await nav(page, 'nav-documenti').click();
    await page.getByRole('button', { name: /^Relazione tecnico-finanziaria/ }).click();
    await expect(doc(page)).toContainText('Raccordo art. 60');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', {name:'Scarica PDF', exact: true}).click()]);
    if (dir) await download.saveAs(join(dir, basename));
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.js');
    const require = createRequire(import.meta.url);
    const standardFontDataUrl = join(dirname(require.resolve('pdfjs-dist/package.json')), 'standard_fonts') + sep;
    const pdf = await getDocument({ data: new Uint8Array(await readFile(await download.path())), standardFontDataUrl, isEvalSupported: false, disableFontFace: true }).promise;
    try {
      const pages = [];
      for (let i=1;i<=pdf.numPages;i++) pages.push((await (await pdf.getPage(i)).getTextContent()).items.map(item => item.str || '').join(' '));
      const text = pages.join(' ').replace(/\s+/gu, ' ');
      for (const expression of expected) assert.match(text, expression);
    } finally { await pdf.destroy(); }
  }

  const page = await openSession();
  await open(page, entities[0], true);
  await read(page, 'status', 'Documento da acquisire');
  await documentary(page, { actAmount: 282, gross: 100282, deductions: 282, source: 'Determina sintetica del 2026 · Allegato A, riga art. 60' });
  await scorporo(page).getByText('Prospetto del personale al 1° gennaio 2026', { exact: true }).click();
  await exact(scorporo(page), 'Fonte del prospetto del personale').fill('Prospetto sintetico P1 al 1° gennaio 2026');
  await record(page, { term: 'permanent', eligibility: 'inScope', hours: 'native', percentage: 50 });
  const converted = await record(page, { term: 'permanent', eligibility: 'inScope', percentage: 50 });
  await expect(converted).toContainText('Verifica percentuale e origine del part-time');
  await exact(converted, 'Origine dell’orario').selectOption('converted');
  await expect(scorporo(page).getByRole('row', {name: /Istruttori/})).toContainText('1,5');
  await record(page, { term: 'fixed', eligibility: 'inScope', hours: 'full' });
  await record(page, { term: 'fixed', eligibility: 'afterDate' });
  await scorporo(page).getByLabel('Il prospetto documenta l’intera platea').check();
  await expect(scorporo(page).getByRole('row', {name: /Istruttori/})).toContainText('2,5');
  await read(page, 'analytic', 282);
  await read(page, 'act', 282);
  await read(page, 'additional', 0);
  await read(page, 'before', 100282);
  await read(page, 'status', 'Calcolo riconciliato con il prospetto del personale');
  if (await opening(page).getByRole('button', {name:'Conferma la parte stabile'}).isEnabled())
    await opening(page).getByRole('button', {name:'Conferma la parte stabile'}).click();
  await persist(page);
  await screenshot(page, 'raccordo-2026-2027.png');
  await downloadPdf(page, 'relazione-raccordo-completo.pdf', [/Calcolo riconciliato con il prospetto del personale/,currency(282),currency(100000),
    /Quota residua · colonna 4/, /Incremento dal 1° luglio 2027/, currency(384.72),currency(82.62)]);

  await personnel(page);
  await expand(scorporo(page));
  await exact(scorporo(page), 'Riduzione art. 60 riportata nell’atto (€)').fill('182');
  await read(page, 'difference', 100);
  await read(page, 'status', 'Scostamento da chiarire');
  await read(page, 'base', 100000);
  await expect(opening(page).getByRole('button', {name:'Conferma la parte stabile'})).toBeDisabled();
  await persist(page);
  await screenshot(page, 'rilievo-scorporo-100.png');
  await downloadPdf(page, 'relazione-scorporo-da-chiarire.pdf', [/BOZZA/, /Scostamento/, currency(100), /Base riportata conservata/]);
  await page.close();

  const archive = await openSession();
  await open(archive, entities[1], false);
  await opening(archive).getByLabel('Provenienza').selectOption('internal');
  await opening(archive).getByRole('button', {name:'Recupera dati 2026 mancanti'}).click();
  await expect(scorporo(archive)).toContainText(/Pratica 2026 · importo registrato €\s*282,00/);
  await scorporo(archive).getByText('Prospetto del personale al 1° gennaio 2026', {exact:true}).click();
  await expect(scorporo(archive).getByTestId('art60-opening-cohort')).toHaveCount(2);
  await documentary(archive, { actAmount: 282, source: 'Archivio 2026 · riscontro sintetico dell’Allegato alla n. 8' });
  await scorporo(archive).getByLabel('Il prospetto documenta l’intera platea').check();
  await read(archive, 'status', 'Calcolo riconciliato con il prospetto del personale');
  await persist(archive);
  await archive.close();

  for (const entity of entities.slice(2)) {
    const person = await openSession();
    await open(person, entity, false);
    const data = Object.entries(proof).find(([name]) => entity.name.includes(name))[1];
    await documentary(person, data);
    await read(person, 'act', data.actAmount);
    await read(person, 'base', data.net);
    await read(person, 'status', 'Importo riscontrato nell’atto');
    await read(person, 'analytic', 'Da acquisire');
    await read(person, 'additional', 0);
    if (data.net === 105773.36) {
      await expect(opening(person).getByLabel('Condizioni del revisore')).toHaveValue(/adeguamento/i);
      await expect(opening(person).getByLabel('Verbale del revisore')).toHaveValue(/30 del 06\/11\/2026/);
    }
    if (data.net === 1888675) await expect(opening(person)).toContainText('Questo verbale riguarda il personale dirigente');
    await persist(person);
    const key = entity.id + ':2027';
    const saved = structuredClone((await readRows()).get(key).fund_data);
    await persist(person);
    assert.deepEqual((await readRows()).get(key).fund_data, saved);
    await person.close();
    const reloaded = await openSession();
    await open(reloaded, entity, true);
    await read(reloaded, 'base', data.net);
    await read(reloaded, 'additional', 0);
    await reloaded.close();
  }
  const fresh = await openSession();
  await open(fresh, entities[0], false);
  await read(fresh, 'difference', 100);
  await read(fresh, 'base', 100000);
  await fresh.close();
  const after = await readRows();
  assert.equal(after.size, before.size);
  for (const entity of entities) assert.deepEqual(after.get(entity.id + ':2026'), before.get(entity.id + ':2026'));
  console.log('€282 da 2,5 unità a €112,80 annui. Conglobamento riconciliato, scostamento €100, base €100.000 intatta.');
  console.log('Verificati riscontro da archivio e da atti esterni, riapertura, doppio salvataggio, storico 2026 e due relazioni PDF.');
}
