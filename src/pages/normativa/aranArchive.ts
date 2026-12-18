import { useEffect, useState } from 'react';
import type { NormativaParereAran as Opinion } from '../../types';
import local from '../../data/normativa/aran.pareri.json';
import guide from '../../data/normativa/guida.schede.json';
import toc from '../../data/normativa/raccolta.toc.json';
import { mesi } from '../../utils/rinviiCcnl.mjs';

export const articles = new Map(toc.voci.map((a) => [a.id, a]));
export const guides = new Map(guide.map((s) => [s.id, s.titolo]));
const cacheKey = 'aran-public-v1:' + import.meta.env.VITE_SUPABASE_URL;
export function mergePublished(rows: Opinion[]) {
  const all = new Map<string, Opinion>(local.map((p) => [p.id, p]));
  for (const p of rows) {
    if (!p.id || !p.quesito || !p.risposta || !Array.isArray(p.argomenti)) throw Error('Archivio incompleto');
    all.set(p.id, {
      ...p,
      articoliCollegati: p.articoliCollegati.filter((id) => articles.has(id)),
      schedeCollegate: p.schedeCollegate.filter((id) => guides.has(id)),
    });
  }
  return [...all.values()];
}
function cached() {
  try {
    return mergePublished(JSON.parse(localStorage.getItem(cacheKey) || '[]'));
  } catch {
    return mergePublished([]);
  }
}
export function useOpinions() {
  const [values, set] = useState(cached);
  useEffect(() => {
    if (import.meta.env.MODE === 'test' || !import.meta.env.VITE_SUPABASE_URL) return;
    let active = true,
      busy = false;
    const refresh = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const { supabase } = await import('../../services/supabase');
        const rows: Opinion[] = [];
        for (let i = 0; ; i += 250) {
          const { data, error } = await supabase
            .from('aran_public')
            .select('document')
            .order('aran_id')
            .range(i, i + 249);
          if (error || !data) return;
          rows.push(...data.map((x) => x.document));
          if (data.length < 250) break;
        }
        if (!active) return;
        set(mergePublished(rows));
        localStorage.setItem(cacheKey, JSON.stringify(rows));
      } catch {
        /* conserva l'ultimo archivio completo */
      } finally {
        busy = false;
      }
    };
    void refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    window.addEventListener('aran-published', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('aran-published', refresh);
    };
  }, []);
  return values;
}
export function dateKey(s = '') {
  const [day, month, year] = s.toLowerCase().split(' ');
  return Number(year) * 10000 + (mesi.indexOf(month) + 1) * 100 + Number(day) || 0;
}
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\b(ral|cfl)\s+(\d+)/g, '$1$2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const groups = [
  ['progressioni economiche', 'peo', 'differenziali stipendiali'],
  ['elevata qualificazione', 'eq', 'incarichi di eq'],
  ['fondo risorse decentrate', 'frd', 'fondo decentrato'],
  ['buono pasto', 'buoni pasto', 'mensa', 'ticket restaurant'],
  ['tempo parziale', 'part time', 'parttime'],
  ['specifiche responsabilità', 'indennità di specifiche responsabilità', 'indennità per responsabilità'],
  ['ferie', 'riposo annuale'],
  ['lavoro agile', 'smart working'],
].map((group) => group.map(norm));
export function concepts(text: string) {
  const t = ' ' + norm(text) + ' ';
  return groups.filter((group) => group.some((term) => t.includes(' ' + term + ' '))).map((g) => g[0]);
}
export function suggestions(text: string, tags: string[]) {
  const topics = concepts(text + ' ' + tags.join(' '));
  const source = ' ' + norm(text) + ' ';
  return [...guides]
    .filter(([, label]) => {
      const title = norm(label.replace(/\s*\(.*?\)/g, ''));
      return (
        tags.some((t) => norm(t) === norm(label)) ||
        concepts(title).some((c) => topics.includes(c)) ||
        (title.length >= 5 && source.includes(' ' + title + ' '))
      );
    })
    .map(([id]) => id);
}
export function opinionText(p: Opinion) {
  return [
    p.id,
    ...(p.codiciSecondari || []),
    p.titolo,
    p.dataPubblicazione,
    ...p.argomenti,
    p.quesito,
    p.risposta,
    ...p.articoliCollegati.map((id) => articles.get(id)?.label),
    ...p.schedeCollegate.map((id) => guides.get(id)),
  ].join(' ');
}
export function relevance(query: string, title: string, text: string) {
  const q = norm(query),
    t = norm(title),
    full = t + ' ' + norm(text);
  if (!q) return text.toLowerCase().includes(query.toLowerCase()) ? 1 : 0;
  if (/^(?:(?:cfl|ral)\d+|\d{5,})$/.test(q) && t.startsWith('parere aran '))
    return t.split(' ').includes(q) ? 100 : 0;
  if (t === q || t.split(' ').includes(q)) return 100;
  const phrases = [...query.matchAll(/"([^"]+)"/g)].map((m) => norm(m[1]));
  if (!phrases.every((x) => full.includes(x))) return 0;
  if (t.includes(q)) return 80;
  if (full.includes(q)) return 60;
  if (q.split(' ').every((word) => full.includes(word))) return 40;
  if (phrases.length) return 0;
  // Vettori binari degli istituti, con parole residue obbligatorie.
  const topics = concepts(q);
  if (!topics.length) return 0;
  let rest = ' ' + q + ' ';
  for (const g of groups)
    for (const term of [...g].sort((a, b) => b.length - a.length)) rest = rest.replace(' ' + term + ' ', ' ');
  if (
    !rest
      .trim()
      .split(' ')
      .every((w) => full.includes(w))
  )
    return 0;
  const target = concepts(full);
  if (!topics.every((c) => target.includes(c))) return 0;
  return (20 * topics.length) / Math.sqrt(topics.length * target.length);
}
export function safeSource(url?: string) {
  return url && /^https:\/\/www\.aranagenzia\.it\//i.test(url) ? url : undefined;
}
