import assert from 'node:assert/strict';
import { join } from 'node:path';
import { expect } from '@playwright/test';

export async function verifyAdvancedYears({ openSession, entity, nav, readRows, dir }) {
  const page = await openSession();
  const closedBefore = structuredClone((await readRows()).get(entity.id + ':2026'));
  async function manage() {
    await page.getByRole('button',{name:'Torna al Toolbox'}).click();
    await page.getByTestId('cta-open-fondo-tool').click();
    const card = page.getByText(entity.name,{exact:true}).filter({visible:true}).last().locator('xpath=ancestor::div[.//*[@data-testid="menu-actions-btn"]][1]');
    await card.getByTestId('menu-actions-btn').click();
    await card.getByText('Gestione avanzata',{exact:true}).click();
    await page.getByTestId('entity-select-' + entity.name).click();
  }
  await manage();
  await page.getByRole('spinbutton').fill('2028');
  await page.getByRole('button',{name:'Crea Anno'}).click();
  await expect(page.getByTestId('year-title-2028')).toBeVisible();
  await page.getByTestId('activate-year-2027').click();
  await expect(page.getByRole('heading',{name:'Dettagli fondo calcolato'}).first()).toBeVisible();
  await expect(page.getByText(/107[.\s]000,00/).first()).toBeVisible({timeout:15000});
  if (dir) await page.screenshot({path:join(dir,'dettagli-2027.png')});
  await manage();
  await page.getByTestId('activate-year-2026').click();
  await expect(page.getByRole('heading',{name:'Dettagli fondo calcolato'}).first()).toBeVisible();
  await expect(page.getByText(/100[.\s]000,00/).first()).toBeVisible({timeout:15000});
  if (dir) await page.screenshot({path:join(dir,'dettagli-2026.png')});
  await expect(nav(page,'nav-costituzione-personale')).toBeVisible();
  const after = await readRows();
  assert(after.has(entity.id + ':2028'));
  assert.deepEqual(after.get(entity.id + ':2026'),closedBefore);
  console.log('Gestione avanzata staging: creato 2028; dettagli €107.000 sul 2027, €100.000 sullo storico 2026 conservato.');
}

export async function verifyRemoteWizard({ openSession, entity, nav, user, admin, server, dir }) {
  assert(admin, 'La prova usa Supabase di staging');
  const {createEmptyWizard2026DraftState} = await server.ssrLoadModule('/src/features/wizard2026/initialState.ts');
  const draft = createEmptyWizard2026DraftState();
  draft.meta.currentStep = 4;
  draft.meta.completedSteps = [1,2,3];
  draft.ente.entityType = 'COMUNE';
  draft.ente.denominazioneEnte = entity.name;
  draft.ccnl2026.monteSalari2021 = 123456;
  const key = 'fl_wizard2026_draft_' + user.id + '_' + entity.id + '_2026';
  async function wizard(page) {
    await page.getByTestId('cta-open-fondo-tool').click();
    const open = page.getByTestId('btn-open-fondo-' + entity.id + '-2026');
    await expect(async () => {
      if (await open.isVisible()) await open.click({timeout:2500});
      await nav(page,'nav-raccolta-dati').waitFor({timeout:4000});
    }).toPass({timeout:25000});
    await nav(page,'nav-raccolta-dati').click();
  }
  const first = await openSession();
  await first.evaluate(({key,draft}) => localStorage.setItem(key,JSON.stringify(draft)), {key,draft});
  await wizard(first);
  const upload = first.getByRole('button',{name:'Salva bozza nel cloud'});
  if (await upload.isVisible()) await upload.click();
  const remote = () => admin.from('wizard2026_drafts').select('draft_state,checksum').eq('user_id',user.id)
    .eq('entity_id',entity.id).eq('year',2026).maybeSingle();
  await expect(async () => {
    const {data,error} = await remote();
    assert(!error,error?.message);
    assert.equal(data?.draft_state?.ccnl2026?.monteSalari2021,123456);
    assert(data.checksum);
  }).toPass({timeout:20000});
  const fresh = await openSession();
  assert.equal(await fresh.evaluate(key => localStorage.getItem(key),key),null);
  await wizard(fresh);
  await expect(fresh.getByText('Bozza cloud caricata e sincronizzata.',{exact:true})).toBeVisible({timeout:18000});
  await expect(async () => {
    const local = await fresh.evaluate(key => JSON.parse(localStorage.getItem(key)||'null'),key);
    assert.equal(local?.ccnl2026.monteSalari2021,123456);
    assert.equal(local?.meta.currentStep,4);
  }).toPass({timeout:10000});
  if (dir) await fresh.screenshot({path:join(dir,'wizard-2026-bozza-remota.png')});
  console.log('Bozza remota wizard 2026: passo 4 e monte salari €123.456 riaperti in un profilo pulito con account autorizzato.');
}
