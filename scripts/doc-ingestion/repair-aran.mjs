// Migrazione ripetibile del solo archivio distribuito in origine. Mai leggere bozze.
import fs from 'node:fs';
import { parseTxt } from '../../src/utils/aranTxt.mjs';
const read = (file) => fs.readFileSync(file, 'utf8');
const dir = 'src/data/normativa/';
const records = JSON.parse(read('scripts/doc-ingestion/reports/aran-pre-bonifica.json'));
const rows = new Map(parseTxt(read('fileprogetto/pareri_aran_funzioni_locali.txt')).map((r) => [r.id, r]));
const report = { ripristinati: 0, storici: [], conflitti: {} };
const compact = (s) => s.replace(/\s/g, '');
const aliases = new Map();
for (const p of records) {
  const row = rows.get(p.id);
  if (row) {
    if (row.flags.length || compact(row.quesito + row.risposta) !== compact(p.quesito + p.risposta))
      throw Error('Revisione necessaria: ' + p.id);
    p.quesito = row.quesito;
    p.risposta = row.risposta;
    p.codiciSecondari = row.codiciSecondari;
    p.urlFonte = 'https://www.aranagenzia.it/?p=' + p.id;
    report.ripristinati++;
  } else {
    const duplicate = compact(p.quesito).replace(/\?$/, '') === compact(p.risposta).replace(/\?$/, '');
    // RAL 1053 ripete il primo quesito e aggiunge una seconda domanda.
    if (p.id === 'RAL 1053' && p.risposta.startsWith(p.quesito) && p.risposta.endsWith('?'))
      p.quesito = p.risposta;
    if (duplicate || p.risposta === p.quesito) p.risposta = '';
    report.storici.push({ id: p.id, rispostaDuplicata: duplicate, verificaFonte: true });
  }
  for (const code of new Set([p.id, ...p.codiciSecondari].map(compact))) {
    if (!aliases.has(code)) aliases.set(code, []);
    aliases.get(code).push(p.id);
  }
  p.schedeCollegate = [];
}
if (report.ripristinati !== 362 || report.storici.length !== 17) throw Error('Archivio iniziale inatteso');
report.conflitti = Object.fromEntries([...aliases].filter(([, ids]) => ids.length > 1));
fs.writeFileSync('scripts/doc-ingestion/reports/aran-reconciliation.json', JSON.stringify(report, null, 2));
fs.writeFileSync(dir + 'aran.pareri.json', JSON.stringify(records, null, 2));
console.log(
  report.ripristinati,
  'testi verificati,',
  report.storici.length,
  'storici,',
  Object.keys(report.conflitti).length,
  'alias ambigui',
);
