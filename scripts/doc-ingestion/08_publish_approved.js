// La pubblicazione è esclusivamente editoriale. Esporta i soli documenti pubblicati.
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = process.env;
if (!url || !key) throw Error('Specificare VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.');
const db = createClient(url, key);
const rows = [];
for (let i = 0; ; i += 250) {
  const { data, error } = await db
    .from('aran_public')
    .select('document')
    .order('aran_id')
    .range(i, i + 249);
  if (error) throw error;
  rows.push(...data.map((x) => x.document));
  if (data.length < 250) break;
}
fs.writeFileSync(
  'scripts/doc-ingestion/reports/aran-export-' + Date.now() + '.json',
  JSON.stringify(rows, null, 2),
  { flag: 'wx' },
);
console.log(rows.length, 'versioni esportate. La pubblicazione avviene dal pannello Admin Pareri.');
