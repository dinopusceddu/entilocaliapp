import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import {
  canonicalAranLayout, canonicalAranAnswer, canonicalAranDate, canonicalAranTags, canonicalAranCodes,
} from '../../src/utils/aranCanonical.mjs';

const read = (file) => JSON.parse(fs.readFileSync('src/data/normativa/' + file + '.json', 'utf8'));
const quote = (value) => "'" + value.replaceAll("'", "''") + "'";

// Match the SQL array_to_json encoding, including the two nested arrays stored as text.
function fingerprint(quesito, risposta, date, tags, codes) {
  return createHash('md5').update(JSON.stringify([
    canonicalAranLayout(quesito), canonicalAranLayout(canonicalAranAnswer(risposta)), canonicalAranDate(date),
    JSON.stringify(canonicalAranTags(tags)), JSON.stringify(canonicalAranCodes(codes)),
  ])).digest('hex');
}

export function baselineSql() {
  const values = read('aran.pareri').map((p) => '(' + [
    p.id,
    fingerprint(p.quesito, p.risposta, p.dataPubblicazione, p.argomenti, p.codiciSecondari),
    fingerprint(p.quesito, p.risposta),
  ].map(quote).join(',') + ')');
  return 'insert into public.aran_baseline(aran_id,fingerprint,content_fingerprint) values\n' +
    values.join(',\n') +
    '\non conflict(aran_id) do update set fingerprint=excluded.fingerprint,content_fingerprint=excluded.content_fingerprint;';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv.includes('--baseline-only')) {
    const targets = ['guida.schede', 'raccolta.articles'].flatMap((file, i) =>
      read(file).map(({ id }) => '(' + quote(id) + ",'" + (i ? 'article' : 'guide') + "')"),
    );
    console.log('insert into public.aran_targets(id,kind) values ' + targets.join(',') + ' on conflict do nothing;');
  }
  console.log(baselineSql());
}
