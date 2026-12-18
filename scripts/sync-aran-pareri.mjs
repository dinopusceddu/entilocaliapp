import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const PARERI_PATH = path.join(ROOT, 'src/data/normativa/aran.pareri.json');
const SCHEDE_PATH = path.join(ROOT, 'src/data/normativa/guida.schede.json');
const SEARCH_INDEX_PATH = path.join(ROOT, 'src/data/normativa/normativa.searchIndex.json');

/**
 * Normalizza un codice ARAN (da scheda o parere) nella chiave canonica.
 * Es.: "RAL 1922" -> "RAL1922", "Id 37481 — 8 giugno 2026" -> "37481"
 */
function normalizeCodeKey(raw) {
  if (!raw) return '';
  const cleaned = String(raw).replace(/^#/, '').trim();
  const alphaMatch = cleaned.match(/\b(RAL|CFL|CFC|CIRS|CSAN|CD)\s*[-_]?\s*(\d+[a-z]?)\b/i);
  if (alphaMatch) {
    return `${alphaMatch[1].toUpperCase()}${alphaMatch[2].toUpperCase()}`;
  }
  const numMatch = cleaned.match(/\b(\d{4,6})\b/);
  if (numMatch) {
    return numMatch[1];
  }
  return cleaned.replace(/^ARAN\s+/i, '').replace(/\s+/g, '').toUpperCase();
}

function extractAllKeysFromParere(parere) {
  const keys = new Set();
  for (const cand of [parere.aranId, parere.id, ...(parere.codiciSecondari || [])]) {
    const k = normalizeCodeKey(cand);
    if (k) keys.add(k);
  }
  return [...keys];
}

function inferDataPubblicazione(codiceRaw, codeKey, textContext) {
  const raw = String(codiceRaw || '');
  const fullDateMatch = raw.match(
    /\b(\d{1,2}\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+\d{4})\b/i
  );
  if (fullDateMatch) {
    // Capitalize month name consistently with existing JSON entries ("08 Giugno 2026")
    const parts = fullDateMatch[1].trim().split(/\s+/);
    const day = parts[0].padStart(2, '0');
    const month = parts[1].charAt(0).toUpperCase() + parts[1].slice(1).toLowerCase();
    const year = parts[2];
    return `${day} ${month} ${year}`;
  }
  const numericKey = /^\d+$/.test(codeKey) ? Number(codeKey) : 0;
  if (/^(RAL|CFL|CFC|CIRS|CSAN|CD)/i.test(codeKey) || (numericKey > 0 && numericKey < 30000)) {
    return 'Storico';
  }
  if (/2026/.test(raw) || /2026/.test(textContext || '') || numericKey >= 37000) {
    return '2026 (Guida CCNL)';
  }
  return 'Guida CCNL';
}

function main() {
  const pareri = JSON.parse(fs.readFileSync(PARERI_PATH, 'utf8'));
  const schede = JSON.parse(fs.readFileSync(SCHEDE_PATH, 'utf8'));
  const searchIndex = JSON.parse(fs.readFileSync(SEARCH_INDEX_PATH, 'utf8'));

  const validSchedaIds = new Set(schede.map((s) => s.id));

  // Mappa codeKey -> Set<schedaId> da pareriCorrelati + pareriInterni
  const schedeByCodeKey = new Map();
  // Raccolta candidati per pareri interni mancanti da aran.pareri.json
  const internalCandidatesByKey = new Map();

  const registerSchedaLink = (codeKey, schedaId) => {
    if (!codeKey || !validSchedaIds.has(schedaId)) return;
    if (!schedeByCodeKey.has(codeKey)) schedeByCodeKey.set(codeKey, new Set());
    schedeByCodeKey.get(codeKey).add(schedaId);
  };

  for (const scheda of schede) {
    for (const corr of scheda.pareriCorrelati || []) {
      registerSchedaLink(normalizeCodeKey(corr), scheda.id);
    }
    for (const pi of scheda.pareriInterni || []) {
      const codeKey = normalizeCodeKey(pi.codice);
      if (!codeKey) continue;
      registerSchedaLink(codeKey, scheda.id);

      if (!internalCandidatesByKey.has(codeKey)) {
        internalCandidatesByKey.set(codeKey, {
          codeKey,
          codiciRaw: [pi.codice],
          quesito: pi.quesito || '',
          risposta: pi.risposta || '',
          nota: pi.nota || '',
          titolo: scheda.titolo,
          schedaIds: new Set([scheda.id]),
          articoliCollegati: new Set(scheda.articoliCollegati || []),
          tags: new Set([...(scheda.tags || []), scheda.titolo]),
        });
      } else {
        const entry = internalCandidatesByKey.get(codeKey);
        entry.codiciRaw.push(pi.codice);
        entry.schedaIds.add(scheda.id);
        for (const artId of scheda.articoliCollegati || []) entry.articoliCollegati.add(artId);
        for (const t of scheda.tags || []) entry.tags.add(t);
        entry.tags.add(scheda.titolo);
        // Scegli quesito/risposta più completi
        if ((pi.quesito || '').length > entry.quesito.length) entry.quesito = pi.quesito;
        if ((pi.risposta || '').length > entry.risposta.length) entry.risposta = pi.risposta;
        if (pi.nota && !entry.nota) entry.nota = pi.nota;
      }
    }
  }

  // Indice dei pareri esistenti per chiave
  const existingKeys = new Set();
  let cleanedInvalidLinks = 0;
  let addedSchedeLinks = 0;

  const updatedPareri = pareri.map((p) => {
    const keys = extractAllKeysFromParere(p);
    keys.forEach((k) => existingKeys.add(k));

    const prevLinks = Array.isArray(p.schedeCollegate) ? p.schedeCollegate : [];
    const validPrevLinks = prevLinks.filter((id) => validSchedaIds.has(id));
    cleanedInvalidLinks += prevLinks.length - validPrevLinks.length;

    const mergedSchede = new Set(validPrevLinks);
    for (const k of keys) {
      const fromGuida = schedeByCodeKey.get(k);
      if (fromGuida) {
        for (const sid of fromGuida) {
          if (!mergedSchede.has(sid)) addedSchedeLinks++;
          mergedSchede.add(sid);
        }
      }
    }

    return {
      ...p,
      schedeCollegate: [...mergedSchede],
    };
  });

  // Aggiungi pareri mancanti estratti dalle schede della Guida
  const addedPareri = [];
  for (const [codeKey, cand] of internalCandidatesByKey.entries()) {
    if (existingKeys.has(codeKey)) continue;

    const bestRawCode =
      cand.codiciRaw.find((c) => /\d{4}\b/.test(c)) || cand.codiciRaw[0] || codeKey;
    const dataPubblicazione = inferDataPubblicazione(
      bestRawCode,
      codeKey,
      `${cand.quesito} ${cand.risposta}`
    );

    const rispostaFinale = cand.nota
      ? `${cand.risposta.trim()}\n\nNota redazionale: ${cand.nota.trim()}`
      : cand.risposta.trim();

    const argomenti = [...cand.tags].filter(Boolean).slice(0, 4);
    const hashTagsArgomento = argomenti.map(
      (a) => `#${a.replace(/[^\p{L}\p{N}]+/gu, '')}`
    );

    const nuovoParere = {
      aranId: codeKey,
      id: codeKey,
      codiciSecondari: [codeKey],
      dataPubblicazione,
      data: dataPubblicazione,
      titolo: cand.titolo,
      quesito: cand.quesito.trim(),
      risposta: rispostaFinale,
      argomenti,
      hashTagsArgomento,
      riferimentiNormativiEstratti: [],
      articoliCollegati: [...cand.articoliCollegati],
      schedeCollegate: [...cand.schedaIds],
    };

    updatedPareri.push(nuovoParere);
    addedPareri.push(codeKey);
    existingKeys.add(codeKey);
  }

  // Rigenera entry type === 'aran' in normativa.searchIndex.json mantenendo intatte articolo e guida
  const nonAranEntries = searchIndex.filter((entry) => entry.type !== 'aran');
  const aranSearchEntries = updatedPareri.map((p) => {
    const code = p.aranId || p.id;
    const title = p.titolo ? `Parere ARAN #${code} — ${p.titolo}` : `Parere ARAN #${code}`;
    const subtitle = p.dataPubblicazione || p.data || '';
    const content = [p.quesito || p.domanda || '', p.risposta || '']
      .filter(Boolean)
      .join('\n\n');
    const argomenti = p.argomenti || p.tags || [];
    const hashTags = p.hashTagsArgomento || [];

    return {
      id: p.id,
      type: 'aran',
      title,
      subtitle,
      content,
      meta: {
        argomenti,
        hashTags,
      },
    };
  });

  const nextSearchIndex = [...nonAranEntries, ...aranSearchEntries];

  fs.writeFileSync(PARERI_PATH, JSON.stringify(updatedPareri, null, 2) + '\n', 'utf8');
  fs.writeFileSync(SEARCH_INDEX_PATH, JSON.stringify(nextSearchIndex, null, 2) + '\n', 'utf8');

  const withValidSchede = updatedPareri.filter((p) => (p.schedeCollegate || []).length > 0).length;
  console.log(
    JSON.stringify(
      {
        pareriBefore: pareri.length,
        pareriAddedCount: addedPareri.length,
        pareriAddedCodes: addedPareri,
        pareriTotal: updatedPareri.length,
        cleanedInvalidSchedeLinks: cleanedInvalidLinks,
        addedSchedeLinks,
        pareriWithValidSchedeLinks: withValidSchede,
        searchIndexTotal: nextSearchIndex.length,
        searchIndexAranCount: aranSearchEntries.length,
      },
      null,
      2
    )
  );
}

main();
