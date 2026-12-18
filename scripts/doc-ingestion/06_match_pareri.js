/**
 * 06_match_pareri.js — Matching Molti-a-Molti: Pareri ARAN ↔ Articoli ↔ Schede ↔ Indice
 * 
 * Input:
 *   - aran.pareri.json (dataset master)
 *   - raccolta.articles.json
 *   - guida.schede.json
 *   - normativa.indiceAnalitico.json
 * 
 * Output: aggiorna in place i JSON con le relazioni complete.
 * 
 * Dimensioni del matching:
 *   1. Riferimenti normativi espliciti (es. "Art. 71" nel testo del parere)
 *   2. Hashtag argomento (confronto con tag presenti nelle schede)
 *   3. Overlap parole chiave Jaccard (soglia 25%)
 *   4. Lista istituti canonici con sinonimi
 */
import { rinviiCcnl } from '../../src/utils/rinviiCcnl.mjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '../../');
const OUT_DIR = path.join(ROOT_DIR, 'src/data/normativa');
const REPORTS_DIR = path.join(ROOT_DIR, 'scripts/doc-ingestion/reports');

// === CARICAMENTO DATI ===
function loadJSON(filename) {
    const p = path.join(OUT_DIR, filename);
    if (!fs.existsSync(p)) {
        console.error(`File non trovato: ${p}`);
        return [];
    }
    return JSON.parse(fs.readFileSync(p, 'utf8'));
}

const soloRaccolta = process.argv.includes('--solo-raccolta');
const pareri = loadJSON('aran.pareri.json');
const articoli = loadJSON('raccolta.articles.json');
const schede = loadJSON('guida.schede.json');
const indice = loadJSON('normativa.indiceAnalitico.json');

// Collegamenti diretti, mai inferiti dalla sola posizione della scheda.
const ids = new Set(articoli.map(a => a.id));
const matchingStats = { totaleLink:0, pareriConArticoli:0, pareriConSchede:0 };
const normalize = s => s.replace(/\s/g,'').toUpperCase();
const extractCitedCodes = (scheda) => {
    const source = [scheda.testoCompleto || '', ...(scheda.pareriInterni || []).map(pi => pi.codice || '')].join('\n');
    const alphaCodes = (source.match(/\b(?:RAL|CFL)\s*\d+\b/gi) || []).map(normalize);
    const idCodes = [...source.matchAll(/\bId[:\s]+(\d{4,6})\b/gi)].map(m => m[1]);
    return new Set([...alphaCodes, ...idCodes]);
};
const codes = schede.map(extractCitedCodes);
const owners = new Map();
for (const p of pareri) {
    for (const code of new Set([p.id, ...(p.codiciSecondari || [])].map(normalize)))
        owners.set(code, (owners.get(code) || 0) + 1);
}
for (const s of schede) s.articoliCollegati = rinviiCcnl(s.testoCompleto, ids);
for (const p of pareri) {
    p.articoliCollegati = rinviiCcnl(p.quesito + ' ' + p.risposta, ids);
    const valid = [p.id, ...(p.codiciSecondari || [])].map(normalize).filter(c => owners.get(c) === 1);
    p.schedeCollegate = schede.filter((_, i) => valid.some(c => codes[i].has(c))).map(s => s.id);
    if (p.articoliCollegati.length) matchingStats.pareriConArticoli++;
    if (p.schedeCollegate.length) matchingStats.pareriConSchede++;
    matchingStats.totaleLink += p.articoliCollegati.length + p.schedeCollegate.length;
}

// === REVERSE MATCHING: Articoli e Schede prendono i pareri che li citano ===
articoli.forEach(art => {
    art.pareriCollegati = pareri
        .filter(p => p.articoliCollegati.includes(art.id))
        .map(p => p.id);
});

schede.forEach(scheda => {
    scheda.pareriCorrelati = pareri
        .filter(p => p.schedeCollegate.includes(scheda.id))
        .map(p => p.id);
});

// === INDICE ANALITICO: Matching con articoli, schede e pareri ===
const csvPath = path.join(ROOT_DIR, 'fileprogetto/tabella_concordanza_word_ccnl_funzioni_locali.csv');
let indiceToSearchStrings = {};
if (fs.existsSync(csvPath)) {
    const csvContent = fs.readFileSync(csvPath, 'utf8');
    csvContent.split('\n').forEach(line => {
        if(!line.trim() || line.toLowerCase().startsWith('stringa')) return;
        const parts = line.split(';');
        if(parts.length >= 2) {
            const searchStr = parts[0].trim().toLowerCase();
            const voce = parts[1].trim().toLowerCase();
            if(!indiceToSearchStrings[voce]) {
                indiceToSearchStrings[voce] = [];
            }
            indiceToSearchStrings[voce].push(searchStr);
        }
    });
}

indice.forEach(voce => {
    const label = voce.label.toLowerCase();
    const subLabel = (voce.subLabel || '').toLowerCase();
    
    const fullLabel = subLabel ? `${label}, ${subLabel}` : label;
    
    let termini = [];
    if (indiceToSearchStrings[fullLabel]) {
        termini = indiceToSearchStrings[fullLabel];
    } else if (indiceToSearchStrings[label]) {
        termini = indiceToSearchStrings[label];
    } else {
        termini = [label, subLabel].filter(Boolean);
    }

    voce.relatedArticleIds = [];
    // Cerca negli articoli
    articoli.forEach(art => {
        if (termini.some(t => (art.label + ' ' + art.testoIntegrale).toLowerCase().includes(t) || art.titolo.toLowerCase().includes(t))) {
            if (!voce.relatedArticleIds.includes(art.id)) voce.relatedArticleIds.push(art.id);
        }
    });

    if (soloRaccolta) return;
    voce.relatedSchedaIds = [];
    voce.relatedParereIds = [];
    // Cerca nelle schede
    schede.forEach(s => {
        if (termini.some(t => s.testoCompleto.toLowerCase().includes(t) || s.titolo.toLowerCase().includes(t))) {
            if (!voce.relatedSchedaIds.includes(s.id)) voce.relatedSchedaIds.push(s.id);
        }
    });

    // Cerca nei pareri
    pareri.forEach(p => {
        const testoParere = (p.quesito + ' ' + p.risposta + ' ' + p.argomenti.join(' ')).toLowerCase();
        if (termini.some(t => testoParere.includes(t))) {
            if (!voce.relatedParereIds.includes(p.id)) voce.relatedParereIds.push(p.id);
        }
    });
});

// === SALVATAGGIO ===
if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });
if (!fs.existsSync(REPORTS_DIR)) fs.mkdirSync(REPORTS_DIR, { recursive: true });

fs.writeFileSync(path.join(OUT_DIR, 'aran.pareri.json'), JSON.stringify(pareri, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'raccolta.articles.json'), JSON.stringify(articoli, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'guida.schede.json'), JSON.stringify(schede, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'normativa.indiceAnalitico.json'), JSON.stringify(indice, null, 2));

const matchReport = {
    timestamp: new Date().toISOString(),
    totalePareri: pareri.length,
    pareriConArticoli: matchingStats.pareriConArticoli,
    pareriConSchede: matchingStats.pareriConSchede,
    totaleLink: matchingStats.totaleLink,
    articoliConPareri: articoli.filter(a => a.pareriCollegati.length > 0).length,
    schedeConPareri: schede.filter(s => s.pareriCorrelati.length > 0).length,
    vociIndiceConLink: indice.filter(v => v.relatedArticleIds.length + v.relatedSchedaIds.length + v.relatedParereIds.length > 0).length
};
fs.writeFileSync(path.join(REPORTS_DIR, 'matching_report.json'), JSON.stringify(matchReport, null, 2));

console.log(`✅ Matching completato:`);
console.log(`   Pareri con articoli: ${matchReport.pareriConArticoli}/${matchReport.totalePareri}`);
console.log(`   Pareri con schede: ${matchReport.pareriConSchede}/${matchReport.totalePareri}`);
console.log(`   Articoli con pareri: ${matchReport.articoliConPareri}/${articoli.length}`);
console.log(`   Schede con pareri: ${matchReport.schedeConPareri}/${schede.length}`);
console.log(`   Voci indice con link: ${matchReport.vociIndiceConLink}/${indice.length}`);
