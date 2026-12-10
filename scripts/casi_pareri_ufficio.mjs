import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { expect } from '@playwright/test';

export async function verifyOfficePareri({ page, login, admin, api, administrator, reader, tag }) {
  const dir = process.env.FONDO04_SCREENSHOTS;
  assert(dir, 'Indicare una directory di collaudo per il dataset temporaneo');
  await mkdir(dir,{recursive:true});
  const aranId = 'COLLAUDO16-' + tag;
  const title = 'Parere sintetico di collaudo ' + tag;
  const answer = 'Risposta sintetica: il riferimento del collaudo è il prospetto P16.';
  const edit = await admin.from('pareri_aran_staging').insert([
    {aran_id:aranId,version_no:1,quesito:'Qual è il riferimento di collaudo?',titolo:title,risposta:answer,
      codici_secondari:['CFL-TEST-' + tag],hash_contenuto:tag,stato:'draft',is_current:false},
  ]).select('record_id').single();
  assert(!edit.error,edit.error?.message);
  const recordId = edit.data.record_id;
  await page.getByTestId('card-gestione-utenti').click();
  await page.getByTestId('nav-adminPareri').filter({visible:true}).first().click();
  const record = page.getByText('ARAN #' + aranId,{exact:true})
    .locator('xpath=ancestor::div[.//button[contains(., "Rimanda in Review") or contains(., "Approva revisione") or contains(., "Promuovi a Current")]][1]');
  async function check(expected, isCurrent) {
    await expect(async () => {
      const row = await admin.from('pareri_aran_staging').select('stato,is_current').eq('record_id',recordId).single();
      assert(!row.error,row.error?.message);
      assert.deepEqual(row.data,{stato:expected,is_current:isCurrent});
    }).toPass({timeout:10000});
  }
  await record.getByRole('button',{name:'Rimanda in Review'}).click();
  await check('review',false);
  await record.getByRole('button',{name:'Approva revisione'}).click();
  await check('published',false);
  await record.getByRole('button',{name:'Promuovi a Current'}).click();
  await check('published',true);
  await page.screenshot({path:join(dir,'parere-editoriale.png')});
  const auth = createClient(api,process.env.VITE_SUPABASE_ANON_KEY,{auth:{persistSession:false}});
  const signed = await auth.auth.signInWithPassword({email:administrator.email,password:administrator.password});
  assert(!signed.error,signed.error?.message);
  const workspaceData = 'src/data/normativa';
  for (const name of ['raccolta.articles.json','guida.schede.json','aran.pareri.json'])
    await copyFile(join(workspaceData,name),join(dir,name));
  const result = execFileSync(process.execPath,['scripts/doc-ingestion/08_publish_approved.js'],{
    env:{...process.env,NORMATIVA_DATA_DIR:dir,NORMATIVA_REPORTS_DIR:dir,NORMATIVA_ONLY_ARAN_ID:aranId,
      NORMATIVA_ACCESS_TOKEN:signed.data.session.access_token},
    stdio:['ignore','pipe','pipe'],encoding:'utf8',timeout:30000,
  });
  assert.match(result,/Aggiunti:\s+1/);
  const notices = JSON.parse(await readFile(join(dir,'aran.pareri.json'),'utf8'));
  const search = JSON.parse(await readFile(join(dir,'normativa.searchIndex.json'),'utf8'));
  assert.equal(notices.filter(row => row.aranId === aranId).length,1);
  assert(search.some(item => item.id === aranId && item.content.includes(answer)));
  const ordinary = await login(reader, page => page.route(/\/src\/data\/normativa\/(aran\.pareri|normativa\.searchIndex)\.json/, route => {
    const dataset = route.request().url().includes('aran.pareri') ? notices : search;
    return route.fulfill({ contentType:'application/javascript',body:'export default ' + JSON.stringify(dataset) + ';' });
  }));
  const switchTo = async name => {
    await ordinary.getByRole('button',{name:'Torna al Toolbox'}).click();
    await ordinary.getByTestId('card-normativa').click();
    await ordinary.getByText(name,{exact:true}).filter({visible:true}).last().click();
  };
  await switchTo('Pareri ARAN');
  await ordinary.getByPlaceholder('Cerca per codice, testo o argomento...').fill('CFL-TEST-' + tag);
  await expect(ordinary.getByText('#' + aranId,{exact:true})).toBeVisible();
  await ordinary.getByRole('button',{name:'Leggi risposta / orientamento ARAN'}).click();
  await expect(ordinary.getByText(answer,{exact:true})).toBeVisible();
  await ordinary.screenshot({path:join(dir,'parere-ricercato.png')});
  console.log('Pareri staging: review → approvazione → current; pubblicazione e indice in cartella di collaudo; ricerca del codice con punteggiatura riuscita',aranId);
}
