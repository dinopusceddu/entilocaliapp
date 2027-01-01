// @vitest-environment node
import { load } from 'cheerio/slim';
import { expect, it } from 'vitest';
import { detail, list } from './source.mjs';

it('salta le card incomplete conservando le schede valide e la paginazione', () => {
  const page = load(`
    <div id="load-more">
      <article class="cmp-card-latest-messages"><b class="fw-bold">Comparto Funzioni Locali</b></article>
      <article class="cmp-card-latest-messages"><a data-element="service-link" href="/orient-applicativi/senza-sezione/">Vai</a></article>
      <article class="cmp-card-latest-messages">
        <b class="fw-bold">Comparto Funzioni Locali</b>
        <a data-element="service-link" href="/orient-applicativi/valido/">Vai</a>
        <p class="data">03 Novembre 2020</p>
      </article>
    </div>
    <a rel="next">Successivo</a>
  `);
  const result = list(page);
  expect(result).toMatchObject({ more: true, skipped: 2, results: [{ relevant: true }] });
  expect(result.results[0].url).toBe('https://www.aranagenzia.it/orient-applicativi/valido/');
  page('article').last().remove();
  expect(() => list(page)).toThrow('senza schede valide');
});

it('rimuove il cancelletto e gli spazi dai tag e scarta i duplicati', () => {
  const page = load(`
    <p class="identificativo">Id: 123</p>
    <h1 class="title_orientamento">Quesito</h1>
    <p class="data">03 Novembre 2020</p>
    <span class="chip-label">Comparto Funzioni Locali</span>
    <div id="descrizione"><div class="richtext-wrapper">Risposta</div></div>
    <div class="tag-list">
      <a class="tagcontratto"> #  Orario   di lavoro </a>
      <a class="tagcontratto">Orario di lavoro</a>
      <a class="tagcontratto"> # </a>
    </div>
  `);
  expect(detail(page, 'https://www.aranagenzia.it/orient-applicativi/123/').argomenti).toEqual(['Orario di lavoro']);
});
