// Parser comune e stessa transazione del pannello. Anteprima senza scritture per default.
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { parseTxt } from '../../src/utils/aranTxt.mjs';
const file =
  process.argv.slice(2).find((a) => !a.startsWith('--')) || 'fileprogetto/pareri_aran_funzioni_locali.txt';
const rows = parseTxt(fs.readFileSync(file, 'utf8'));
console.log(rows.length, 'pareri,', rows.filter((r) => r.flags.length).length, 'da controllare');
if (process.argv.includes('--stage')) {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key, ARAN_ADMIN_TOKEN: token } = process.env;
  if (!url || !key || !token)
    throw Error('Configurare URL, chiave pubblica e ARAN_ADMIN_TOKEN della sessione amministrativa.');
  const db = createClient(url, key, {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { persistSession: false },
  });
  const totals = {};
  for (const item of rows) {
    if (/^\d+$/.test(item.id)) item.urlFonte = 'https://www.aranagenzia.it/?p=' + item.id;
    const { data, error } = await db.rpc('aran_stage', { item });
    if (error) throw Error(item.id + ' · ' + error.message);
    totals[data] = (totals[data] || 0) + 1;
  }
  console.log(totals);
} else console.log('Anteprima. Per importare in revisione aggiungere --stage.');
