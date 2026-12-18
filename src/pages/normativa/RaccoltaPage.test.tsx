import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RaccoltaPage } from './RaccoltaPage';
import { RicercaNormativaPage } from './RicercaNormativaPage';
import articles from '../../data/normativa/raccolta.articles.json';
import toc from '../../data/normativa/raccolta.toc.json';
import search from '../../data/normativa/normativa.searchIndex.json';
import index from '../../data/normativa/normativa.indiceAnalitico.json';
import pareri from '../../data/normativa/aran.pareri.json';
import { rinviiCcnl } from '../../utils/rinviiCcnl.mjs';

const dispatch = vi.fn();
vi.mock('../../contexts/AppContext', () => ({ useAppContext: () => ({ state: {}, dispatch }) }));
afterEach(cleanup);

const ids = new Set(articles.map(a => a.id));
it('conserva le intestazioni del testo validato, le sezioni, le tabelle e tutti i corpi indicizzati', () => {
  const source = readFileSync('src/data/normativa/RACCOLTA_SISTEMATICA_CCNL_FL_2025_2027.md', 'utf8');
  const headings = [...source.matchAll(/^### \*\*(Art\..+?)\*\*$/gm)].map(m => m[1].replace(' – ', ' — '));
  expect(headings).toHaveLength(205);
  expect(articles.filter(a => a.id.startsWith('ccnl-')).map(a =>
    a.label + ' ' + a.fonte + ' — ' + a.titolo)).toEqual(headings);
  // Confronto indipendente dal rendering, esclusi marcatori e indirizzi dei link.
  const normalize = (s: string) => s.replace(/[^\p{L}\d]/gu, '');
  const bodies = source.replace(/\r\n/g, '\n').replace(/^<a id="[\w-]+"><\/a>$/gm, '')
    .split(/^(?=#{1,3} )/m).slice(2)
    .map(section => section.split('\n').slice(1).join('\n').trim()).filter(Boolean);
  expect(articles.map(a => normalize(a.testoIntegrale))).toEqual(bodies.map(body =>
    normalize(body.replace(/<[^>]+>/g, '').replace(/\]\(https?:\/\/[^)]+\)/g, ']'))));
  expect(ids.size).toBe(268);
  expect(new Set(articles.map(a => a.titoloSezione)).size).toBe(11);
  expect(toc.voci.map(a => a.id)).toEqual([...ids]);
  const html = articles.map(a => a.htmlValidato).join('');
  expect(html.match(/<tr>/g)).toHaveLength(301);
  expect(html.match(/<br>/g)).toHaveLength(82);
  expect(search.filter(a => a.type === 'articolo').map(a => [a.id, a.content]))
    .toEqual(articles.map(a => [a.id, a.testoIntegrale]));
});

it('risolve i rinvii espliciti e non reindirizza un riferimento storico assente', () => {
  expect(rinviiCcnl('art. 1 CCNL 23.2.2026 e art. 1', ids)).toEqual([]);
  expect(rinviiCcnl('art. 1 del CCNL 31/07/2009, art. 94 bis CCNL 16.11.2022', ids))
    .toEqual(['ccnl-31072009-art-1', 'ccnl-16112022-art-94-bis']);
  const links = [...index.flatMap(v => v.relatedArticleIds), ...pareri.flatMap(p => p.articoliCollegati),
    ...articles.flatMap(a => a.rinviiInterni.map(r => r.targetId))];
  expect(links.filter(id => !ids.has(id))).toEqual([]);
  for (const p of pareri) {
    expect(p.articoliCollegati).toEqual(rinviiCcnl(p.quesito + ' ' + p.risposta, ids));
  }
});

it('distingue due articoli 1 e apre una tabella con intestazioni unite dalla ricerca locale', () => {
  const {container} = render(<RaccoltaPage />);
  expect(screen.getByText(toc.autore)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: /Art\. 1 CCNL 31\.7\.2009/}));
  expect(container.querySelector('h2')?.parentElement?.textContent).toContain('31.7.2009');
  fireEvent.change(screen.getByRole('searchbox'), {target: {value: 'Quota derivante dalle risorse decentrate stabili'}});
  fireEvent.click(screen.getByRole('button', {name: /Tabella D CCNL 22/}));
  expect(container.querySelector('th[colspan="2"]')?.textContent).toContain('Quota derivante');
  expect(screen.getByText('51,90')).toBeTruthy();
});

it('trova la parte finale dell’art. 37 oltre i 2.000 caratteri con il filtro Solo Raccolta', () => {
  render(<RicercaNormativaPage />);
  const id = 'ccnl-28102026-art-37';
  const query = articles.find(a => a.id === id)!.testoIntegrale.slice(-83);
  fireEvent.change(screen.getByPlaceholderText(/Cerca articoli/), {target: {value: query}});
  fireEvent.change(screen.getByRole('combobox',{name:'Tipo di documento'}), {target: {value: 'articolo'}});
  fireEvent.click(screen.getByText(/Art\. 37 — Fondo Risorse/));
  expect(dispatch).toHaveBeenCalledWith({type: 'SET_SELECTED_ARTICLE', payload: id});
});
