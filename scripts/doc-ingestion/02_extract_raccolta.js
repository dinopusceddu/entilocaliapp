// Il Markdown validato è l'unica fonte della raccolta. Non usare il vecchio DOCX.
import { citazioniCcnl } from '../../src/utils/rinviiCcnl.mjs';
import fs from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';
import gfm from 'remark-gfm';
import { load } from 'cheerio';


const dir = new URL('../../src/data/normativa/', import.meta.url);
const source = fs.readFileSync(new URL('RACCOLTA_SISTEMATICA_CCNL_FL_2025_2027.md', dir), 'utf8')
  .replace(/\r\n/g, '\n').replace(/^<a id="[\w-]+"><\/a>$/gm, '');
const [intro, ...sections] = source.split(/^(?=#{1,3} )/m);
const [titolo, avvertenza, autore] = intro.trim().replace(/^# /, '').replaceAll('**', '').split('\n\n');

function render(body) {
  // GFM non supporta celle unite. Conservare la tabella HTML e gli a capo,
  // verificando ogni elemento e attributo prima di produrre il frammento statico.
  const html = body.split(/(<table>[\s\S]*?<\/table>)/).map((part, i) =>
    i % 2 ? part : renderToStaticMarkup(createElement(Markdown, {
      remarkPlugins: [gfm], children: part.replaceAll('<br>', 'RACCOLTA_LINE_BREAK')
    })).replaceAll('RACCOLTA_LINE_BREAK', '<br>')
  ).join('');
  const $ = load(html, null, false);
  $('*').each((_, node) => {
    if (!/^(h[4-6]|a|p|em|strong|del|ul|ol|li|blockquote|br|table|thead|tbody|tr|th|td|hr|code|pre)$/.test(node.name))
      throw Error('Elemento imprevisto: ' + node.name);
    for (const [key, value] of Object.entries(node.attribs)) {
      if (node.name === 'a' && key === 'href' && value.startsWith('https://')) continue;
      if (!(/^(colspan|rowspan|start)$/.test(key) && /^\d+$/.test(value) ||
             key === 'style' && /^text-align:(left|center|right)$/.test(value)))
        throw Error('Attributo imprevisto: ' + key + '=' + value);
    }
  });
  const htmlValidato = $.html();
  $('br, td, th, p, li').after(' ');
  return { htmlValidato, testoIntegrale: $.root().text().replace(/\s+/g, ' ').trim() };
}

const articles = [];
let titoloSezione, capo, disciplina;
for (const section of sections) {
  const [line, ...lines] = section.split('\n');
  const [, level, heading] = line.match(/^(#+) (.*)$/);
  const title = heading.replace(/^\*+|\*+$/g, '').trim();
  const body = lines.join('\n').trim();
  if (title === 'Indice generale') continue; // ricostruito dalle intestazioni
  if (level === '#') {
    titoloSezione = title;
    capo = disciplina = '';
  } else if (level === '##') {
    capo = body ? '' : title;
    disciplina = '';
  } else if (title.startsWith('Disciplina ')) {
    disciplina = title;
  }
  if (!body) {
    if (level === '###' && !title.startsWith('Disciplina ')) throw Error('Scheda vuota: ' + title);
    continue;
  }

  const match = title.match(/^(Art\. (.+?)) ((?:del )?CCNL .*?)(\d{1,2}\.\d{1,2}\.\d{4})(.*?) [—–] (.+)$/);
  if (!match && title.startsWith('Art.')) throw Error(title);
  const date = match?.[4] ?? title.match(/\d+\.\d+\.\d{4}/)?.[0] ?? '28.10.2026';
  const dateKey = date.split('.').map(n => n.padStart(2, '0')).join('');
  const id = match ? 'ccnl-' + dateKey + '-art-' + match[2].replace(' ', '-')
    : 'extra-' + dateKey + '-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
  articles.push({
    id, label: match?.[1] ?? (level === '#' ? 'Nota introduttiva' : title),
    titolo: match?.[6] ?? '', titoloSezione, capo: [capo, disciplina].filter(Boolean).join(' · ') || null,
    fonte: match ? match[3] + date + match[5] : 'CCNL ' + date,
    ...render(body), strutturaNormativa: [], rinviiInterni: [], riferimentiEsterni: [], pareriCollegati: []
  });
}
if (new Set(articles.map(a => a.id)).size !== articles.length) throw Error('Identificativi duplicati');
const byId = new Map(articles.map(a => [a.id, a]));
const refs = JSON.parse(fs.readFileSync(new URL('riferimenti.esterni.json', dir), 'utf8'));
for (const article of articles) {
  const text = article.testoIntegrale;
  for (const [targetId, posizione] of citazioniCcnl(text, byId)) {
    if (targetId === article.id) continue;
    const target = byId.get(targetId);
    article.rinviiInterni.push({
      targetId, posizione, label: target.label + ' · ' + target.fonte,
      fontePrevista: target.fonte, ambiguita: false
    });
  }
  article.riferimentiEsterni = refs.filter(ref =>
    ref.pattern.some(term => text.toLowerCase().includes(term.toLowerCase()))
  ).map(ref => ref.id);
}
const toc = { titolo, avvertenza, autore, voci: articles.map(({id, label, titolo, fonte, titoloSezione, capo}) =>
  ({id, label, titolo, fonte, titoloSezione, capo})) };
for (const [file, data] of Object.entries({'raccolta.articles': articles, 'raccolta.toc': toc}))
  fs.writeFileSync(new URL(file + '.json', dir), JSON.stringify(data, null, 2));
console.log(articles.length + ' schede, di cui ' + articles.filter(a => a.id.startsWith('ccnl-')).length + ' articoli');
