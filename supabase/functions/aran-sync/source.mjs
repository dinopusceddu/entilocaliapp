// Pass in the same Cheerio parser in Node tests and Deno.
const origin = 'https://www.aranagenzia.it';
const comparto = 'comparto funzioni locali';
const clean = s => s.replace(/\s+/g,' ').trim();
const months = 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ');
export function dateValue(s) {
  const [d,m,y] = clean(s).toLowerCase().split(' ');
  const month = months.indexOf(m);
  const date = new Date(Date.UTC(+y,month,+d));
  if (month<0 || !/^\d{4}$/.test(y) || date.getUTCDate()!==+d || date.getUTCMonth()!==month)
    throw Error('Data ARAN non riconosciuta: ' + s);
  return date.valueOf();
}

export function list($) {
  const cards = $('#load-more .cmp-card-latest-messages');
  if (!cards.length) throw Error('Elenco ARAN non riconosciuto');
  const results = [];
  let skipped = 0;
  cards.each((_,el) => {
    const card = $(el);
    const sections = card.find('.fw-bold').toArray().map(e => clean($(e).text()).toLowerCase()).filter(Boolean);
    const href = card.find('a[data-element="service-link"]').attr('href');
    try {
      if (!sections.length || !href?.trim()) throw Error('Scheda elenco incompleta');
      const u = new URL(href, origin);
      if (u.origin!==origin || !u.pathname.startsWith('/orient-applicativi/')) throw Error('Destinazione inattesa');
      results.push({ url:u.href, relevant:sections.includes(comparto), date:dateValue(card.find('p.data').text()) });
    } catch {
      skipped++;
    }
  });
  if (!results.length) throw Error('Elenco ARAN senza schede valide');
  return {results, skipped, more:!!$('a.next, a[rel="next"]').length || $('a').toArray().some(a=>$(a).text().includes('Successivo'))};
}

export function detail($,url) {
  const id = clean($('.identificativo').text()).match(/^Id:\s*(\d+)$/i)?.[1];
  const quesito = clean($('.title_orientamento').text());
  const body = $('#descrizione .richtext-wrapper');
  body.find('script,style').remove();
  body.find('br').replaceWith('\n');
  body.find('p,li,tr').after('\n');
  body.find('td,th').after(' ');
  const risposta = body.text().split('\n').map(clean).filter(Boolean).join('\n');
  const dataPubblicazione = clean($('p.data').first().text());
  const argomenti = [...new Set($('.tag-list .tagcontratto').toArray()
    .map(t=>clean(clean($(t).text()).replace(/^#+/, ''))).filter(Boolean))];
  const sections = $('.chip-label').toArray().map(e=>clean($(e).text()).toLowerCase());
  if (!id || !quesito || !risposta || quesito===risposta || !sections.includes(comparto) || !argomenti.length)
    throw Error('Dettaglio incompleto o comparto diverso');
  dateValue(dataPubblicazione);
  const codiciSecondari = [...new Set([...(quesito+' '+risposta).matchAll(/precedente\s+id\s*:\s*((?:CFL|RAL)\s*\d+)/gi)]
    .map(m => m[1].replace(/\s/g, '').toUpperCase()))];
  return {id,quesito,risposta,dataPubblicazione,argomenti,codiciSecondari,urlFonte:url,flags:[]};
}
