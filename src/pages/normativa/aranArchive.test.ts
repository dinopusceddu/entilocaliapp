import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { aliasConflicts, parsePareriTxt, preview, suggestCorrelations } from '../../utils/pareriIngestion';
import { mergePublished, relevance, guides, safeSource } from './aranArchive';
import opinions from '../../data/normativa/aran.pareri.json';
import guide from '../../data/normativa/guida.schede.json';
import search from '../../data/normativa/normativa.searchIndex.json';

it('legge 362 coppie inalterate e segnala i blocchi irregolari', () => {
  const text = readFileSync('fileprogetto/pareri_aran_funzioni_locali.txt', 'utf8');
  const data = parsePareriTxt(text);
  expect(data).toHaveLength(362);
  for (const item of data) {
    const p = opinions.find((p) => p.id === item.id)!;
    expect([p.quesito, p.risposta]).toEqual([item.quesito, item.risposta]);
    expect(preview(item, [], p)).toBe('Invariato');
    expect(search.find((x) => x.type === 'aran' && x.id === p.id)?.content).toContain(p.risposta);
  }
  expect(() => parsePareriTxt('Id: 99\nTesto incompleto')).toThrow();
  expect(() => parsePareriTxt(text + '\n===\n' + text)).toThrow();
});
it('propone i tre contratti e le schede del caso 39695', () => {
  const p = suggestCorrelations(
    'Part-time, specifiche responsabilità: art. 84 del CCNL 16.11.2022 e art. 55 del CCNL del 23.02.2026. Art. 7, comma 4, lett. f), del CCNL del 28 ottobre 2026',
    [],
  );
  expect([...p.cited.keys()]).toEqual([
    'ccnl-16112022-art-84',
    'ccnl-23022026-art-55',
    'ccnl-28102026-art-7',
  ]);
  expect(p.guide.map((id) => guides.get(id))).toEqual([
    'Part time',
    'Indennità di specifiche responsabilità',
  ]);
  expect(suggestCorrelations('art. 7', []).cited.size).toBe(0);
});
it('preserva reciprocità e conflitti storici senza accorpare i codici', () => {
  for (const g of guide)
    expect(g.pareriCorrelati).toEqual(
      opinions.filter((p) => (p.schedeCollegate as string[]).includes(g.id)).map((x) => x.id),
    );
  expect(opinions.flatMap((p) => p.schedeCollegate).every((id) => guides.has(id))).toBe(true);
  expect(aliasConflicts('29824', ['CFL 72'], opinions)).toContain('CFL72');
  expect(aliasConflicts('29983', ['CFL123'], opinions)).toContain('31506');
});
it('aggiorna una sola versione nella copia locale e filtra gli URL', () => {
  const current = { ...opinions[0], risposta: 'Rettifica', schedeCollegate: ['inesistente'] };
  const merged = mergePublished([current]);
  expect(merged).toHaveLength(opinions.length);
  expect(merged.find((p) => p.id === current.id)).toMatchObject({
    risposta: 'Rettifica',
    schedeCollegate: [],
  });
  expect(safeSource('https://www.aranagenzia.it.example.org')).toBeUndefined();
});
it('cerca alias, parole in ordine libero, frasi esatte e sinonimi', () => {
  expect(relevance('CFL 72', 'Parere ARAN #29824 · CFL72', '')).toBe(100);
  expect(relevance('ferie indennità', '', 'indennità e ferie')).toBeGreaterThan(0);
  expect(relevance('"ferie indennità"', '', 'indennità e ferie')).toBe(0);
  expect(relevance('peo', '', 'Progressioni economiche')).toBeGreaterThan(0);
});
