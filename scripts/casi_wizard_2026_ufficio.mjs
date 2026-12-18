import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { openPdf } from './casi_documenti_2027.mjs';

export async function verifyOfficeLegacy({ server, openSession, nav, entity, user, readRows }) {
  const {createEmptyWizard2026DraftState} = await server.ssrLoadModule('/src/features/wizard2026/initialState.ts');
  const draft = createEmptyWizard2026DraftState();
  Object.assign(draft.meta,{currentStep:8,completedSteps:[1,2,3,4,5,6,7]});
  Object.assign(draft.ente, { entityType:'COMUNE', denominazioneEnte:entity.name, hasDirigenza:false, isDissesto:false,
    isStrutturalmenteDeficitario:false, isPianoRiequilibrio:false });
  Object.assign(draft.art23,{limite2016CertificatoEnte:220000, fondoDipendenti2018Soggetto:100000,
    risorsePoEq2018Soggette:25000, personaleServizio31122018:10, personalePrevisto2026Piao:10 });
  Object.assign(draft.ccnl2026,{ monteSalari2021:1000000, fondoRisorseDecentrate2024:80000, risorseEQ2024:20000,
    applicaIncremento022:true, percentualeApplicata022:0.22, incremento022Anno:2200 });
  draft.conglobamentoArt60.personaleInteroArea.ISTRUTTORE = 1;
  Object.assign(draft.straordinario,{fondoStraordinarioOrdinario2016:10000,
    fondoStraordinarioOrdinarioAnnoCorrente:10000, fonteDatoStraordinarioOrdinario:'Prova sintetica 2026' });
  draft.pnrr.soggettoAttuatorePnrr = false;
  const page = await openSession();
  await page.evaluate(({key,value}) => localStorage.setItem(key,JSON.stringify(value)),
    {key:'fl_wizard2026_draft_' + user.id + '_' + entity.id + '_2026',value:draft});
  await page.getByTestId('cta-open-fondo-tool').click();
  const open = page.getByTestId('btn-open-fondo-' + entity.id + '-2026');
  await expect(async () => {
    if (await open.isVisible()) await open.click({timeout:2500});
    await nav(page,'nav-raccolta-dati').waitFor({timeout:4000});
  }).toPass({timeout:20000});
  await nav(page,'nav-raccolta-dati').click();
  if (await page.getByTestId('go-to-wizard-btn').isVisible()) await page.getByTestId('go-to-wizard-btn').click();
  await expect(page.getByRole('heading',{name:/Riepilogo e trasferimento/})).toBeVisible();
  await page.getByRole('button',{name:'Lettera Richiesta Dati Completa'}).click();
  const letter = page.getByRole('dialog',{name:'Lettera di richiesta dati'});
  await expect(letter).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'),letter.getByRole('button',{name:'Scarica Lettera PDF'}).click()]);
  if (process.env.FONDO04_SCREENSHOTS) {
    await mkdir(process.env.FONDO04_SCREENSHOTS,{recursive:true});
    await file.saveAs(join(process.env.FONDO04_SCREENSHOTS,'richiesta-dati-2026.pdf'));
  }
  assert.match(await openPdf(await file.path()), /richiesta.+dati|costituzione del fondo/is);
  console.log('Wizard storico: bozza browser riaperta al passo 8 e lettera PDF scaricata/aperta');
  await page.keyboard.press('Escape');
  await expect(letter).toHaveCount(0);
  await page.context().grantPermissions(['clipboard-read','clipboard-write']);
  await page.getByRole('button',{name:'Lettera Solo Dati Mancanti'}).click();
  await letter.getByRole('button',{name:'Copia testo lettera'}).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const [missingFile] = await Promise.all([page.waitForEvent('download'),letter.getByRole('button',{name:'Scarica Lettera PDF'}).click()]);
  const missingPdf = await openPdf(await missingFile.path());
  for (const content of [copied,missingPdf]) {
    assert.match(content,/2026/);
    assert(content.includes(entity.name));
    assert.match(content,/informazioni mancanti|richiesta dati e informazioni/i);
  }
  if (process.env.FONDO04_SCREENSHOTS) await missingFile.saveAs(join(process.env.FONDO04_SCREENSHOTS,'richiesta-soli-dati-mancanti-2026.pdf'));
  await page.keyboard.press('Escape');
  await expect(letter).toHaveCount(0);
  console.log('Richiesta dei soli dati mancanti: copiati il testo, aperto il PDF, verificato lo stesso ente ed esercizio.');
  const transfer = page.getByTestId('transfer-action-step8').getByRole('button',{name:/Trasferisci i dati alla costituzione/});
  await expect(transfer).toBeVisible();
  await transfer.click();
  await expect(page.getByText('Conferma trasferimento alla Costituzione Fondo',{exact:true})).toBeVisible();
  const confirm = page.getByRole('button',{name:/Conferma e compila Costituzione Fondo/});
  const consent = page.getByRole('checkbox', {name:/Confermo di aver verificato/});
  if (!await consent.isVisible())
    throw new Error('Prerequisiti di trasferimento: ' + (await page.locator('body').innerText()).slice(-4000));
  await consent.check();
  await confirm.click();
  const headings = page.getByRole('heading', {name:'Conferma trasferimento alla Costituzione Fondo'});
  await expect(headings).toHaveCount(0, {timeout:12000}).catch(async error => {
    console.log((await page.locator('body').innerText()).slice(-2100));
    throw error;
  });
  await expect(async () => {
    const row = (await readRows()).get(entity.id + ':2026');
    assert.equal(row.fund_data.fondoAccessorioDipendenteData.vn_art58c2_CCNL2026_incremento022_MS2021, 1760);
    assert.equal(row.fund_data.fondoElevateQualificazioniData.va_incremento022_ms2021_eq, 440);
    assert.equal(row.fund_data.fondoAccessorioDipendenteData.st_art58c1_CCNL2026_incremento014_MS2021, 1400);
    assert.equal(row.fund_data.fondoAccessorioDipendenteData.st_art60c2_CCNL2026_decurtazioneIndennitaComparto, 112.8);
  }).toPass({timeout:15000});
  const {validateFundData} = await server.ssrLoadModule('/src/logic/validation.ts');
  const persisted = (await readRows()).get(entity.id + ':2026');
  assert.deepEqual(validateFundData(persisted.fund_data), {});
  const fundTotal = /103[.\s]?047,20/;
  await expect(page.getByText(fundTotal).filter({visible:true}).first()).toBeVisible({timeout:6000}).catch(async error => {
    console.log('Totali esposti dopo il trasferimento:', (await page.locator('body').innerText()).split('\n').filter(line => /total|€|trasferim/i.test(line)).slice(0,40).join(' · '));
    throw error;
  });
  const fresh = await openSession();
  await fresh.getByTestId('cta-open-fondo-tool').click();
  const openFresh = fresh.getByTestId('btn-open-fondo-' + entity.id + '-2026');
  await expect(async () => {
    if (await openFresh.isVisible()) await openFresh.click({timeout:2500});
    await nav(fresh,'nav-costituzione-personale').waitFor({timeout:4000});
  }).toPass({timeout:20000});
  await nav(fresh,'nav-costituzione-personale').click();
  await expect(fresh.getByText(fundTotal).filter({visible:true}).first()).toBeVisible({timeout:12000});
  if (process.env.FONDO04_SCREENSHOTS) await fresh.screenshot({path:join(process.env.FONDO04_SCREENSHOTS,'totale-post-trasferimento.png')});
  console.log('Wizard storico: EUR 103047,20 comparto dopo trasferimento e nuova autenticazione; EUR 440 quota EQ in archivio');
}
