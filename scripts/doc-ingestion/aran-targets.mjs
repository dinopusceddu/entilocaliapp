import fs from 'node:fs';
import { createHash } from 'node:crypto';
const read = (f) => JSON.parse(fs.readFileSync('src/data/normativa/' + f + '.json', 'utf8'));
const quote = (s) => "'" + s.replaceAll("'", "''") + "'";
const targets = ['guida.schede', 'raccolta.articles'].flatMap((f, i) =>
  read(f).map((a) => '(' + quote(a.id) + ",'" + (i ? 'article' : 'guide') + "')"),
);
const hashes = read('aran.pareri').map((p) => {
  const value = [
    p.quesito,
    p.risposta,
    p.dataPubblicazione,
    ...(p.argomenti || []),
    ...(p.codiciSecondari || []),
  ]
    .join('|')
    .toLowerCase()
    .replace(/\s/g, '');
  return '(' + quote(p.id) + ',' + quote(createHash('md5').update(value).digest('hex')) + ')';
});
console.log(
  'insert into public.aran_targets(id,kind) values ' + targets.join(',') + ' on conflict do nothing;',
);
console.log(
  'insert into public.aran_baseline(aran_id,fingerprint) values ' +
    hashes.join(',') +
    ' on conflict(aran_id) do update set fingerprint=excluded.fingerprint;',
);
