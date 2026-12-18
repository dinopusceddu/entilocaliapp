import { describe, expect, it } from 'vitest';
import schedeRaw from '../guida.schede.json';
import sezioniRaw from '../guida.sezioni.json';
import metaRaw from '../guida.meta.json';
import searchIndexRaw from '../normativa.searchIndex.json';
import indiceAnaliticoRaw from '../normativa.indiceAnalitico.json';
import aranPareriRaw from '../aran.pareri.json';
import type {
  NormativaSchedaGuida,
  NormativaGuidaMeta,
  NormativaIndexEntry,
  IndiceAnaliticoEntry,
} from '../../../domain/normative';

const schede = schedeRaw as NormativaSchedaGuida[];
const sezioni = sezioniRaw as string[];
const meta = metaRaw as NormativaGuidaMeta;
const searchIndex = searchIndexRaw as NormativaIndexEntry[];
const indiceAnalitico = indiceAnaliticoRaw as IndiceAnaliticoEntry[];

describe('Guida al Contratto Funzioni Locali (2ª edizione – Novembre 2026)', () => {
  it('contiene tutte le 59 schede e le 11 intestazioni di sezione coerenti', () => {
    expect(schede).toHaveLength(59);
    expect(sezioni).toHaveLength(11);
    expect(sezioni[0]).toBe('Introduzione');
    expect(sezioni[sezioni.length - 1]).toContain('Sezione 10');
    expect(meta.edizione).toContain('Novembre 2026');
    expect(meta.avvertenzaAranParagrafi.length).toBeGreaterThanOrEqual(4);
  });

  it('ha ID univoci e conserva gli ID storici per i collegamenti preesistenti', () => {
    const ids = schede.map(s => s.id);
    expect(new Set(ids).size).toBe(schede.length);
    expect(ids).toContain('scheda-introduzione-0');
    expect(ids).toContain('scheda-permessi-per-portatori-di-handicap-20');
    expect(ids).toContain('scheda-permessi-per-visite-specialistiche-23');
    expect(ids).toContain('scheda-indennita-durante-le-ferie');
    expect(ids).toContain('scheda-fondo-perseo-sirio-45');
  });

  it('non presenta mojibake né i 6 micro-refusi editoriali corretti', () => {
    const forbidden = [
      /Ãˆ/,
      /Ã /,
      /Ôé¼/,
      /â€/,
      /\{=html\}/,
      /\binariamente\b/,
      /ordordinariamente/i,
      /origordinariamente/i,
      /Fine del testo approvato/,
      /statali::/,
      /lavoratrici\.L’art\./,
      /lavoratore\.È/,
    ];
    for (const scheda of schede) {
      for (const pattern of forbidden) {
        expect(scheda.testoCompleto, `Trovato pattern vietato ${pattern} in ${scheda.titolo}`).not.toMatch(pattern);
      }
    }
  });

  it('mantiene sincronizzati normativa.searchIndex.json e normativa.indiceAnalitico.json senza link rotti', () => {
    const validIds = new Set(schede.map(s => s.id));
    const guidaIndexEntries = searchIndex.filter(e => e.type === 'guida');
    expect(guidaIndexEntries).toHaveLength(schede.length);
    for (const entry of guidaIndexEntries) {
      expect(validIds.has(entry.id)).toBe(true);
    }

    const articoliEntries = searchIndex.filter(e => e.type === 'articolo');
    const aranEntries = searchIndex.filter(e => e.type === 'aran');
    expect(articoliEntries).toHaveLength(268);
    expect(aranEntries).toHaveLength((aranPareriRaw as unknown[]).length);
    expect(aranEntries.length).toBeGreaterThanOrEqual(397);

    let totalSchedaLinks = 0;
    for (const item of indiceAnalitico) {
      for (const id of item.relatedSchedaIds) {
        totalSchedaLinks++;
        expect(validIds.has(id), `ID inesistente ${id} nell'Indice Analitico (${item.label})`).toBe(true);
      }
    }
    expect(totalSchedaLinks).toBeGreaterThan(70);

    for (const scheda of schede) {
      for (const relId of scheda.schedeCorrelate || []) {
        expect(validIds.has(relId), `Rinvio rotto ${relId} nella scheda ${scheda.titolo}`).toBe(true);
      }
    }
  });

  it('ricostruisce tabelle Markdown valide nelle schede tabellari chiave', () => {
    const titlesWithTables = [
      'Retribuzione di posizione degli incarichi di Elevata Qualificazione',
      'Trattamento di trasferta',
      'Ferie',
      'Congedo parentale',
      'Indennità durante le ferie',
      'Tabellari nuove aree',
      'Tabellari ex categorie e differenziale acquisito',
      'Differenziali stipendiali (ex PEO)',
      'Prestazioni lavorative rese nel giorno del riposo settimanale',
      'Fondo Perseo Sirio',
    ];
    for (const title of titlesWithTables) {
      const s = schede.find(x => x.titolo === title);
      expect(s, `Scheda mancante: ${title}`).toBeDefined();
      const tables = s!.blocchi.filter(
        b => b.tipo === 'testo' && typeof b.contenuto === 'string' && b.contenuto.includes('| --- |')
      );
      expect(tables.length, `Tabella non ricostruita in ${title}`).toBeGreaterThanOrEqual(1);
    }

    const riposo = schede.find(x => x.titolo === 'Prestazioni lavorative rese nel giorno del riposo settimanale')!;
    const exampleTable = String(riposo.blocchi.find(b => b.tipo === 'testo' && String(b.contenuto).includes('| Voce | Importo |'))?.contenuto);
    expect(exampleTable).toContain('Compenso aggiuntivo per 3 ore | € 19,23');
  });

  it('estrae i pareri ARAN interni con codice, quesito e risposta completi', () => {
    const totalPareri = schede.reduce((sum, s) => sum + (s.pareriInterni?.length || 0), 0);
    expect(totalPareri).toBeGreaterThanOrEqual(100);
    for (const s of schede) {
      for (const p of s.pareriInterni || []) {
        expect(p.codice.trim().length, `Codice vuoto in ${s.titolo}`).toBeGreaterThan(0);
        expect(p.quesito.trim().length, `Quesito vuoto in ${s.titolo} (${p.codice})`).toBeGreaterThan(0);
        expect(p.risposta.trim().length, `Risposta vuota in ${s.titolo} (${p.codice})`).toBeGreaterThan(0);
      }
    }
  });
});
