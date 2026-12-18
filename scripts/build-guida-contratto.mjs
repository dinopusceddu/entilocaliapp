import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const MD_PATH = path.join(ROOT, 'docs', 'normativa', 'guida-contratto-2026-11.md');
const DATA_DIR = path.join(ROOT, 'src', 'data', 'normativa');
const RACCOLTA_PATH = path.join(DATA_DIR, 'raccolta.articles.json');
const ARAN_PATH = path.join(DATA_DIR, 'aran.pareri.json');
const SEARCH_INDEX_PATH = path.join(DATA_DIR, 'normativa.searchIndex.json');
const INDICE_ANALITICO_PATH = path.join(DATA_DIR, 'normativa.indiceAnalitico.json');
const OUT_SCHEDE_PATH = path.join(DATA_DIR, 'guida.schede.json');
const OUT_SEZIONI_PATH = path.join(DATA_DIR, 'guida.sezioni.json');
const OUT_META_PATH = path.join(DATA_DIR, 'guida.meta.json');

const LEGACY_TITLE_TO_ID = {
  'Introduzione': 'scheda-introduzione-0',
  'Periodo di prova': 'scheda-periodo-di-prova-1',
  'Il contratto di lavoro individuale': 'scheda-il-contratto-di-lavoro-individuale-2',
  'Preavviso in caso di cessazione': 'scheda-preavviso-in-caso-di-cessazione-3',
  'Orario di lavoro': 'scheda-orario-di-lavoro-4',
  'Part time': 'scheda-part-time-5',
  'Lavoro straordinario': 'scheda-lavoro-straordinario-6',
  'Lavoro supplementare (part time)': 'scheda-lavoro-supplementare-part-time-7',
  'Lavoro agile': 'scheda-lavoro-agile-8',
  'Lavoro da remoto': 'scheda-lavoro-da-remoto-9',
  'Buono pasto': 'scheda-buono-pasto-10',
  'Assenze per malattia': 'scheda-assenze-per-malattia-11',
  'Ferie': 'scheda-ferie-12',
  'Permessi per partecipazione a concorsi o esami': 'scheda-permessi-per-partecipazione-a-concorsi-o-esami-13',
  'Permessi brevi': 'scheda-permessi-brevi-14',
  'Permessi in occasione delle consultazioni elettorali': 'scheda-permessi-in-occasione-delle-consultazioni-elettorali-15',
  'Permessi per attività di Protezione civile': 'scheda-permessi-per-attivit-a-di-protezione-civile-16',
  'Permessi per controlli prenatali': 'scheda-permessi-per-controlli-prenatali-17',
  'Permessi per donazione di sangue e midollo osseo': 'scheda-permessi-per-donazione-di-sangue-e-midollo-osseo-18',
  'Congedo matrimoniale': 'scheda-congedo-matrimoniale-19',
  'Permessi per persone con disabilità (Legge 104/1992)': 'scheda-permessi-per-portatori-di-handicap-20',
  'Permessi per lutto': 'scheda-permessi-per-lutto-21',
  'Permessi per particolari motivi personali o familiari': 'scheda-permessi-per-particolari-motivi-personali-o-familiari-22',
  'Permessi per visite mediche e specialistiche': 'scheda-permessi-per-visite-specialistiche-23',
  'Permessi per diritto allo studio': 'scheda-permessi-per-diritto-allo-studio-24',
  'Congedo obbligatorio di maternità/paternità': 'scheda-congedo-obbligatorio-di-maternit-a-paternit-a-25',
  'Congedo parentale': 'scheda-congedo-parentale-26',
  'Congedo di paternità obbligatorio': 'scheda-congedo-di-paternit-a-obbligatorio-27',
  'Permessi orari per i genitori': 'scheda-permessi-orari-per-i-genitori-28',
  'Congedo per la malattia del figlio': 'scheda-congedo-per-la-malattia-del-figlio-29',
  'Indennità condizioni di lavoro': 'scheda-indennit-a-condizioni-di-lavoro-30',
  'Indennità di specifiche responsabilità': 'scheda-indennit-a-di-specifiche-responsabilit-a-31',
  'Indennità di servizio esterno per la Polizia Locale': 'scheda-indennit-a-di-servizio-esterno-per-la-polizia-locale-32',
  'Indennità funzione per la Polizia Locale': 'scheda-indennit-a-funzione-per-la-polizia-locale-33',
  'Indennità di reperibilità': 'scheda-indennit-a-di-reperibilit-a-34',
  'Indennità di comparto': 'scheda-indennit-a-di-comparto-35',
  'Indennità di qualifica A e B': 'scheda-indennit-a-di-qualifica-a-e-b-36',
  'Indennità di vigilanza': 'scheda-indennit-a-di-vigilanza-37',
  'Indennità al personale educativo degli asili nido': 'scheda-indennit-a-al-personale-educativo-degli-asili-nido-38',
  'Indennità tempo potenziato': 'scheda-indennit-a-tempo-potenziato-39',
  'Indennità di turno': 'scheda-indennit-a-di-turno-40',
  'Tabellari nuove aree': 'scheda-tabellari-nuove-aree-41',
  'Tabellari ex categorie e differenziale acquisito': 'scheda-tabellari-ex-categorie-e-differenziale-acquisito-42',
  'Differenziali stipendiali (ex PEO)': 'scheda-differenziali-stipendiali-ex-peo-43',
  'Assegno unico e Universale per i figli a carico': 'scheda-assegno-unico-e-universale-per-i-figli-a-carico-44',
  'Fondo Perseo Sirio': 'scheda-fondo-perseo-sirio-45',
  // Nuove schede 2ª edizione
  'Incarichi di Elevata Qualificazione': 'scheda-incarichi-di-elevata-qualificazione',
  'Retribuzione di posizione degli incarichi di Elevata Qualificazione': 'scheda-retribuzione-di-posizione-eq',
  'Retribuzione di risultato degli incarichi di Elevata Qualificazione': 'scheda-retribuzione-di-risultato-eq',
  'Banca delle ore': 'scheda-banca-delle-ore',
  'Trattamento di trasferta': 'scheda-trattamento-di-trasferta',
  'Congedo non retribuito per gravi patologie': 'scheda-congedo-non-retribuito-per-gravi-patologie',
  'Permessi retribuiti per visite e cure in caso di gravi patologie': 'scheda-permessi-retribuiti-gravi-patologie',
  'Congedo straordinario per l’assistenza a persone con disabilità grave': 'scheda-congedo-straordinario-disabilita-grave',
  'Aspettative per motivi personali, familiari e di studio': 'scheda-aspettative-motivi-personali-familiari-studio',
  'Congedo per le donne vittime di violenza': 'scheda-congedo-donne-vittime-di-violenza',
  'Indennità durante le ferie': 'scheda-indennita-durante-le-ferie',
  'Prestazioni lavorative rese nel giorno del riposo settimanale': 'scheda-prestazioni-giorno-riposo-settimanale',
  'Diritto di assemblea sindacale': 'scheda-diritto-di-assemblea-sindacale',
};

const SCHEDA_ALIASES = {
  'lavoro supplementare': 'scheda-lavoro-supplementare-part-time-7',
  'ferie': 'scheda-ferie-12',
  'orario di lavoro': 'scheda-orario-di-lavoro-4',
  'lavoro straordinario': 'scheda-lavoro-straordinario-6',
  'buono pasto': 'scheda-buono-pasto-10',
  'assenze per malattia': 'scheda-assenze-per-malattia-11',
  'congedo per le donne vittime di violenza': 'scheda-congedo-donne-vittime-di-violenza',
  'congedo non retribuito per gravi patologie': 'scheda-congedo-non-retribuito-per-gravi-patologie',
  'permessi retribuiti per visite e cure in caso di gravi patologie': 'scheda-permessi-retribuiti-gravi-patologie',
  'indennità durante le ferie': 'scheda-indennita-durante-le-ferie',
  'permessi per lutto': 'scheda-permessi-per-lutto-21',
  'permessi per controlli prenatali': 'scheda-permessi-per-controlli-prenatali-17',
  'permessi per partecipazione a concorsi o esami': 'scheda-permessi-per-partecipazione-a-concorsi-o-esami-13',
  'prestazioni lavorative rese nel giorno del riposo settimanale': 'scheda-prestazioni-giorno-riposo-settimanale',
  'indennità di turno': 'scheda-indennit-a-di-turno-40',
  'indennità di reperibilità': 'scheda-indennit-a-di-reperibilit-a-34',
  'congedo di paternità obbligatorio': 'scheda-congedo-di-paternit-a-obbligatorio-27',
  'retribuzione di risultato degli incarichi di elevata qualificazione': 'scheda-retribuzione-di-risultato-eq',
  'part time': 'scheda-part-time-5',
};

const PLAIN_HEADINGS_PERSEO = new Set([
  'Cos’è?',
  'Quanto si versa?',
  'Adesione contrattuale del personale della Polizia Locale',
  'Vantaggi fiscali',
  'Costi',
  'Il controllo',
  'Come si aderisce?',
  'Prestazioni prima del pensionamento',
  'Rendita integrativa temporanea anticipata (RITA)',
  'Prestazioni dopo il pensionamento',
]);

function unescapePandoc(str) {
  return str
    .replace(/\\>/g, '>')
    .replace(/\\</g, '<')
    .replace(/\\\)/g, ')')
    .replace(/\\\(/g, '(')
    .replace(/\\\*/g, '*')
    .replace(/\\\[/g, '[')
    .replace(/\\\]/g, ']');
}

function normalizeSectionTitle(raw) {
  return raw.replace(/^#\s*/, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
}

function mapChiaveStandard(heading) {
  const norm = heading.toLowerCase().replace(/[’']/g, "'").replace(/[?:]/g, '').trim();
  if (norm === "cos'è" || norm === 'cosa sono') return 'cosE';
  if (norm === 'quanto dura') return 'quantoDura';
  if (norm === 'per quanto tempo') return 'perQuantoTempo';
  if (norm === 'quando' || norm === 'quando vanno fruite') return 'quando';
  if (norm === 'a chi spetta' || norm === 'a chi spettano' || norm === 'a chi si applica' || norm === 'personale interessato' || norm === 'a chi non si applica') return 'aChi';
  if (norm === 'dipendenti a tempo determinato' || norm === 'tempo determinato') return 'tempoDeterminato';
  if (norm === 'dipendenti a tempo parziale') return 'tempoParziale';
  if (norm === 'in che misura' || norm === 'quanto spetta' || norm === 'quante ore/giorni' || norm === 'quante ore' || norm === 'quanti giorni' || norm === "misura dell'indennità" || norm === 'quanto si versa') return 'inCheMisura';
  if (norm === 'trattamento economico') return 'trattamentoEconomico';
  if (norm === 'pagamento') return 'pagamento';
  if (norm === 'finanziamento') return 'finanziamento';
  if (norm === 'incompatibilità' || norm === 'incompatibilità e cumulabilità' || norm === 'cumulabilità e incompatibilità') return 'incompatibilita';
  if (norm === 'chi lo dispone' || norm === 'chi lo sottoscrive' || norm === 'come si attiva' || norm === 'come si aderisce') return 'chiDispone';
  if (norm === 'può essere negato' || norm === 'possono essere negate') return 'puoEssereNegato';
  if (norm === 'requisiti' || norm === 'con quali limiti' || norm === 'chi può accedere alla graduatoria' || norm === 'cosa deve contenere') return 'requisiti';
  if (norm === 'note') return 'note';
  if (norm === 'pareri aran') return 'pareriAran';
  return null;
}

function splitNormativeReferences(line) {
  const clean = unescapePandoc(line).trim();
  if (!clean) return [];
  // Split only at commas followed by a known legal/contractual citation starter
  const regex = /,\s+(?=(?:Art\.|Artt\.|D\.Lgs\.|D\.lgs\.|D\.L\.|D\.P\.R\.|D\.P\.C\.M\.|D\.M\.|D\.I\.|L\.|Legge\b|CCNL\b|CCNQ\b|ACNQ\b|Accordo\b|Circolare\b|Direttiva\b|Sentenza\b|Decreto\b|Nota\b|Tabella\b))/g;
  return clean.split(regex).map(s => s.trim()).filter(Boolean);
}

function looksLikeNormativeRefLine(line) {
  if (!line || line.startsWith('-') || line.startsWith('*')) return false;
  return /^(Art\.|Artt\.|D\.Lgs\.|D\.lgs\.|D\.L\.|D\.P\.R\.|D\.P\.C\.M\.|D\.M\.|L\.|Legge|CCNL|CCNQ|ACNQ|Accordo)/i.test(line.trim());
}

function parseKeyValueLine(line) {
  const t = line.trim();
  // Pattern 1: **Key:** Value
  let m = t.match(/^\*\*([^*:]+):\*\*\s*(.+)$/);
  if (m) {
    return { key: m[1].trim(), value: unescapePandoc(m[2].trim()) };
  }
  // Pattern 2: **Key: Value** (whole line bold)
  m = t.match(/^\*\*([^*:]+):\s*([^*]+)\*\*$/);
  if (m) {
    return { key: m[1].trim(), value: unescapePandoc(m[2].trim()) };
  }
  return null;
}

function buildMarkdownTable(headers, rows) {
  const escapeCell = (c) => String(c ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
  const headerLine = '| ' + headers.map(escapeCell).join(' | ') + ' |';
  const sepLine = '| ' + headers.map(() => '---').join(' | ') + ' |';
  const bodyLines = rows.map(r => '| ' + headers.map((_, i) => escapeCell(r[i] ?? '')).join(' | ') + ' |');
  return [headerLine, sepLine, ...bodyLines].join('\n');
}

function tryConvertKeyValueRunToTable(kvItems) {
  if (kvItems.length < 4) return null;
  const firstKey = kvItems[0].key;
  // Find period length P >= 2 where key[P] === firstKey (except maybe partial first row? all tables in our md start with col 0)
  let period = -1;
  for (let i = 1; i < kvItems.length; i++) {
    if (kvItems[i].key === firstKey) {
      period = i;
      break;
    }
  }
  if (period < 2) return null;
  const headers = kvItems.slice(0, period).map(x => x.key);
  if (new Set(headers).size !== headers.length) return null;
  if (kvItems.length % period !== 0) return null;
  const rows = [];
  for (let i = 0; i < kvItems.length; i += period) {
    const slice = kvItems.slice(i, i + period);
    if (slice.some((item, idx) => item.key !== headers[idx])) return null;
    rows.push(slice.map(x => x.value));
  }
  if (rows.length < 2) return null;
  return buildMarkdownTable(headers, rows);
}

function parseMeta(frontmatterLines) {
  const cleaned = frontmatterLines
    .map(l => unescapePandoc(l.trim()))
    .filter(l => l && !l.startsWith('<a '));

  const avvIdx = cleaned.indexOf('**Avvertenza per la consultazione dei pareri ARAN**');
  const fontiIdx = cleaned.indexOf('**Fonti documentali**');

  const fontiDocumentali = fontiIdx >= 0 && avvIdx > fontiIdx + 1 ? cleaned[fontiIdx + 1] : '';
  const notaFinalita =
    fontiIdx >= 0 && avvIdx > fontiIdx + 2
      ? cleaned.slice(fontiIdx + 2, avvIdx).join(' ')
      : '';
  const avvertenzaAranParagrafi =
    avvIdx >= 0
      ? cleaned.slice(avvIdx + 1).map(p => p.replace(/^\*|\*$/g, '').trim())
      : [];

  return {
    titolo: 'Guida al contratto Funzioni Locali',
    sottotitolo: 'Schede sintetiche sui principali istituti contrattuali',
    edizione: 'Seconda edizione – Novembre 2026',
    dataChiusuraRedazione: '27 novembre 2026',
    aggiornamentoCcnl: 'Aggiornata al CCNL del 28 ottobre 2026 (Triennio 2025–2027)',
    autore: 'Dino Pusceddu',
    ruoloAutore: 'Segretario regionale FP CGIL Lombardia',
    progettoEditoriale: '© Funzione Pubblica CGIL Lombardia',
    fontiDocumentali,
    notaFinalita,
    avvertenzaAranTitolo: 'Avvertenza per la consultazione dei pareri ARAN',
    avvertenzaAranParagrafi,
  };
}

function parsePareriAranLines(lines) {
  const pareri = [];
  let current = null;
  let expectingQuesitoLine = false;

  const isParereHeader = (line) =>
    /^\*\*(?:RAL|CFL|Id|ID)\s*[:\-]?\s*[A-Za-z0-9]+.*\*\*$/.test(line.trim());

  const flush = () => {
    if (!current) return;
    current.quesito = current.quesito.trim();
    current.risposta = current.rispostaParts.join('\n\n').trim();
    if (current.notaParts.length) {
      current.nota = current.notaParts.join('\n\n').trim();
    }
    delete current.rispostaParts;
    delete current.notaParts;
    pareri.push(current);
    current = null;
  };

  for (const rawLine of lines) {
    const line = unescapePandoc(rawLine.trim());
    if (!line || line.startsWith('<a ')) continue;

    if (isParereHeader(line)) {
      flush();
      const inner = line.slice(2, -2).trim();
      // Extract code (RAL 123, RAL431, CFL 72, Id 31672, ID 37607)
      const codeMatch = inner.match(/^((?:RAL|CFL|Id|ID)\s*[A-Za-z0-9]+)/i);
      const codice = codeMatch ? codeMatch[1].replace(/\s+/g, ' ').trim() : inner;

      // Check if quesito is inline after dash (– or -) or on next bold line
      const dashMatch = inner.match(/^([^–-]+(?:\([^)]+\))?(?:\s*–\s*\d{1,2}\s+[a-z]+\s+\d{4})?(?:\s*–\s*CCNL\s+[0-9-]+)?)\s*[–-]\s+(.+)$/i);
      if (dashMatch && dashMatch[2].includes('?')) {
        // Better heuristic: find where the actual question starts or use first dash separating metadata from question
        const splitIdx = inner.search(/\s+[–-]\s+(?=[A-ZÈÉÀÒÙÌ"“])/);
        if (splitIdx > 0) {
          const headMeta = inner.slice(0, splitIdx).trim();
          const after = inner.slice(splitIdx).replace(/^\s*[–-]\s*/, '').trim();
          // Avoid splitting just date/CCNL prefix like "ID 32478 (CFL217) – 31 marzo 2023"
          if (!/^\d{1,2}\s+[a-z]+\s+\d{4}$/i.test(after) && !/^CCNL\s+/i.test(after) && after.length > 25) {
            current = { codice: headMeta, quesito: after, rispostaParts: [], notaParts: [] };
            expectingQuesitoLine = false;
            continue;
          }
        }
      }

      // Check simpler pattern: "**Id 31672 – È possibile...?** Body..." or "**ID 32478 (CFL217) – 31 marzo 2023**"
      const metaOnly = /^((?:RAL|CFL|Id|ID)\s*[A-Za-z0-9]+(?:\s*\([^)]+\))?(?:\s*[–-]\s*(?:CFL\d+|\d{1,2}\s+[a-z]+\s+\d{4}))?)$/i.test(inner);
      if (metaOnly) {
        current = { codice: inner, quesito: '', rispostaParts: [], notaParts: [] };
        expectingQuesitoLine = true;
      } else {
        // Split at first " – " or " - " before non-date text
        const parts = inner.split(/\s+[–-]\s+/);
        if (parts.length >= 2) {
          const metaParts = [parts[0]];
          let qStartIdx = 1;
          while (
            qStartIdx < parts.length - 1 &&
            (/^\d{1,2}\s+[a-z]+\s+\d{4}$/i.test(parts[qStartIdx].trim()) ||
              /^CCNL\s+/i.test(parts[qStartIdx].trim()) ||
              /^CFL\s*\d+$/i.test(parts[qStartIdx].trim()))
          ) {
            metaParts.push(parts[qStartIdx]);
            qStartIdx++;
          }
          current = {
            codice: metaParts.join(' · ').trim(),
            quesito: parts.slice(qStartIdx).join(' – ').trim(),
            rispostaParts: [],
            notaParts: [],
          };
          expectingQuesitoLine = false;
        } else {
          current = { codice, quesito: inner, rispostaParts: [], notaParts: [] };
          expectingQuesitoLine = false;
        }
      }
      continue;
    }

    if (!current) continue;

    if (expectingQuesitoLine && line.startsWith('**') && line.endsWith('**')) {
      current.quesito = line.slice(2, -2).trim();
      expectingQuesitoLine = false;
      continue;
    }

    // Check inline header+body case like "**RAL431 - ...?** Il recesso..."
    // Already handled? Let's check if line starts with "**Nota:" or "Nota:"
    if (/^(?:\*\*)?Nota:/i.test(line)) {
      current.notaParts.push(line.replace(/^\*\*|\*\*$/g, '').trim());
    } else if (/^[-•]\s+/.test(line)) {
      current.rispostaParts.push('• ' + line.replace(/^[-•]\s+/, '').trim());
    } else {
      current.rispostaParts.push(line);
    }
  }
  flush();

  // Also check if some inline bold headers had response on the SAME line right after "**" (e.g. "**RAL431 - ...?** Il recesso...")
  // Re-scan lines cleanly when bold stops mid-line!
  return pareri;
}

// Improved Pareri parser handling same-line "**Header? ** Answer" as well as multi-line
function parsePareriAranImproved(lines) {
  const pareri = [];
  let current = null;
  let expectingQuesitoLine = false;

  const flush = () => {
    if (!current) return;
    current.quesito = current.quesito.trim();
    current.risposta = current.rispostaParts.join('\n\n').trim();
    if (current.notaParts.length) {
      current.nota = current.notaParts.join('\n\n').trim();
    }
    delete current.rispostaParts;
    delete current.notaParts;
    pareri.push(current);
    current = null;
  };

  for (const rawLine of lines) {
    const line = unescapePandoc(rawLine.trim());
    if (!line || line.startsWith('<a ')) continue;

    const inlineMatch = line.match(/^\*\*((?:RAL|CFL|Id|ID)\s*[:\-]?\s*[A-Za-z0-9]+.*?)\*\*(?:\s+(.*))?$/);
    if (inlineMatch) {
      flush();
      const inner = inlineMatch[1].trim();
      const rest = (inlineMatch[2] || '').trim();

      const parts = inner.split(/\s+[–-]\s+/);
      const metaParts = [parts[0]];
      let qStartIdx = 1;
      while (
        qStartIdx < parts.length - 1 &&
        (/^\d{1,2}\s+[a-z]+\s+\d{4}$/i.test(parts[qStartIdx].trim()) ||
          /^CCNL\s+[\d.-]+$/i.test(parts[qStartIdx].trim()) ||
          /^CFL\s*\d+$/i.test(parts[qStartIdx].trim()))
      ) {
        metaParts.push(parts[qStartIdx]);
        qStartIdx++;
      }

      let quesito = qStartIdx < parts.length ? parts.slice(qStartIdx).join(' – ').trim() : '';
      // Handle "Id 37049 – CCNL 2022-2024. Question..." (dot instead of dash after CCNL tag)
      if (!quesito && metaParts.length === 1 && parts.length === 1) {
        const dotSplit = inner.match(/^((?:RAL|CFL|Id|ID)\s*[:\-]?\s*[A-Za-z0-9]+)\s*[–-]?\s*(CCNL\s+[\d-]+)?\.\s+(.+)$/i);
        if (dotSplit) {
          metaParts[0] = [dotSplit[1], dotSplit[2]].filter(Boolean).join(' · ').trim();
          quesito = dotSplit[3].trim();
        }
      }
      if (quesito && /^CCNL\s+[\d-]+\.\s+/i.test(quesito)) {
        const m = quesito.match(/^(CCNL\s+[\d-]+)\.\s+(.+)$/i);
        if (m) {
          metaParts.push(m[1]);
          quesito = m[2].trim();
        }
      }
      current = {
        codice: metaParts.join(' · ').trim(),
        quesito,
        rispostaParts: rest ? [rest] : [],
        notaParts: [],
      };
      expectingQuesitoLine = !quesito && !rest;
      continue;
    }

    if (!current) continue;

    if (expectingQuesitoLine && line.startsWith('**') && line.endsWith('**')) {
      current.quesito = line.slice(2, -2).trim();
      expectingQuesitoLine = false;
      continue;
    }
    expectingQuesitoLine = false;

    if (/^(?:\*\*)?Nota:/i.test(line)) {
      current.notaParts.push(line.replace(/^\*\*|\*\*$/g, '').trim());
    } else if (/^[-•]\s+/.test(line)) {
      current.rispostaParts.push('• ' + line.replace(/^[-•]\s+/, '').trim());
    } else {
      current.rispostaParts.push(line);
    }
  }
  flush();
  return pareri;
}

function parseBodyBlocks(bodyLines, { titolo, isPerseo, isIntro }) {
  // Split at Pareri ARAN heading if present
  const aranIdx = bodyLines.findIndex(l => {
    const t = l.trim();
    return t === '**Pareri ARAN**' || t === 'Pareri ARAN';
  });

  const mainLines = aranIdx >= 0 ? bodyLines.slice(0, aranIdx) : bodyLines;
  const aranLines = aranIdx >= 0 ? bodyLines.slice(aranIdx + 1) : [];
  const pareriInterni = parsePareriAranImproved(aranLines);

  // Extract normative references from top lines (before first heading/empty gap or multi-sentence prose)
  let riferimentiNormativi = [];
  let contentStartIdx = 0;

  if (!isIntro) {
    // Skip leading blank lines and "**Riferimenti normativi e contrattuali**"
    let idx = 0;
    while (idx < mainLines.length) {
      const t = mainLines[idx].trim();
      if (!t || t === '**Riferimenti normativi e contrattuali**') {
        idx++;
        continue;
      }
      if (looksLikeNormativeRefLine(t)) {
        riferimentiNormativi.push(...splitNormativeReferences(t));
        idx++;
        contentStartIdx = idx;
      }
      break;
    }
  }

  const workLines = mainLines.slice(contentStartIdx);

  // Preprocess special table in Ferie
  let processedLines = [];
  if (titolo === 'Ferie') {
    for (let i = 0; i < workLines.length; i++) {
      const t = workLines[i].trim();
      if (t === 'Fino al 31 dicembre 2026') {
        // Consume until "**Articolazione oraria su sei giorni:** 36 giorni\*"
        const endOffset = workLines.slice(i).findIndex(l => l.includes('36 giorni\\*') && i + workLines.slice(i).indexOf(l) > i);
        // More exact: find second occurrence of 36 giorni
        let j = i;
        const collected = [];
        while (j < workLines.length && !(j > i + 12 && workLines[j].trim().startsWith('\\*'))) {
          const lt = workLines[j].trim();
          if (lt) collected.push(unescapePandoc(lt));
          j++;
        }
        if (collected.length >= 10) {
          const tableMd = buildMarkdownTable(
            ['Decorrenza', 'Anzianità di servizio nella PA', 'Orario su 5 giorni', 'Orario su 6 giorni'],
            [
              ['Fino al 31.12.2026', 'Fino a 3 anni', '30 giorni*', '34 giorni*'],
              ['Fino al 31.12.2026', 'Dal 4° anno', '32 giorni*', '36 giorni*'],
              ['Dal 1° gennaio 2027', 'Indipendente dall’anzianità', '32 giorni*', '36 giorni*'],
            ]
          );
          processedLines.push('TABLE_BLOCK::' + tableMd);
          i = j - 1;
          continue;
        }
      }
      processedLines.push(workLines[i]);
    }
  } else if (titolo === 'Prestazioni lavorative rese nel giorno del riposo settimanale') {
    for (let i = 0; i < workLines.length; i++) {
      const t = workLines[i].trim();
      if (t === 'Retribuzione base mensile' && workLines[i + 2]?.includes('**Importo:** € 2.000,00')) {
        // 4 items * 4 lines = 16 lines
        let j = i;
        const rows = [];
        while (j < workLines.length) {
          const label = workLines[j]?.trim();
          const imp = workLines[j + 2]?.trim();
          if (label && imp && imp.startsWith('**Importo:')) {
            rows.push([label, unescapePandoc(imp.replace(/^\*\*Importo:\*?\*?\s*/, '').replace(/\*\*/g, '').trim())]);
            j += 4;
          } else break;
        }
        if (rows.length >= 2) {
          processedLines.push('TABLE_BLOCK::' + buildMarkdownTable(['Voce', 'Importo'], rows));
          i = j - 1;
          continue;
        }
      }
      processedLines.push(workLines[i]);
    }
  } else {
    processedLines = workLines;
  }

  // Convert lines into logical tokens: heading, list, table, kv-candidate, paragraph
  const blocchi = [];
  let listBuffer = [];
  let kvBuffer = [];

  const flushList = () => {
    if (!listBuffer.length) return;
    blocchi.push({ tipo: 'lista', contenuto: listBuffer });
    listBuffer = [];
  };

  const flushKv = () => {
    if (!kvBuffer.length) return;
    const maybeTable = tryConvertKeyValueRunToTable(kvBuffer);
    if (maybeTable) {
      blocchi.push({ tipo: 'testo', contenuto: maybeTable });
    } else {
      for (const item of kvBuffer) {
        blocchi.push({ tipo: 'testo', contenuto: `${item.key}: ${item.value}` });
      }
    }
    kvBuffer = [];
  };

  for (let i = 0; i < processedLines.length; i++) {
    const raw = processedLines[i];
    const line = raw.trim();
    if (!line || line.startsWith('<a ')) {
      continue;
    }

    if (line.startsWith('TABLE_BLOCK::')) {
      flushList();
      flushKv();
      blocchi.push({ tipo: 'testo', contenuto: line.slice('TABLE_BLOCK::'.length) });
      continue;
    }

    // List item?
    if (/^[-•]\s+/.test(line)) {
      flushKv();
      listBuffer.push(unescapePandoc(line.replace(/^[-•]\s+/, '').trim()).replace(/\*\*/g, ''));
      continue;
    }

    flushList();

    // Key-Value line?
    const kv = parseKeyValueLine(line);
    if (kv) {
      kvBuffer.push(kv);
      continue;
    }

    flushKv();

    // Heading?
    let headingText = null;
    if (/^\*\*[^*]+\*\*$/.test(line)) {
      const inner = unescapePandoc(line.slice(2, -2).trim());
      if (isIntro && (inner === 'di Dino Pusceddu')) {
        // keep as text
      } else {
        headingText = inner;
      }
    } else if (isPerseo && PLAIN_HEADINGS_PERSEO.has(line)) {
      headingText = line;
    }

    if (headingText) {
      const chiaveStandard = mapChiaveStandard(headingText);
      blocchi.push({
        tipo: 'intestazione',
        chiaveStandard,
        contenuto: headingText,
      });
      continue;
    }

    // Normal paragraph
    const cleanText = unescapePandoc(line)
      .replace(/^\*([^*]+)\*$/, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .trim();
    if (cleanText) {
      blocchi.push({ tipo: 'testo', contenuto: cleanText });
    }
  }

  flushList();
  flushKv();

  // Build testoCompleto (includes Pareri ARAN text for full-text search)
  const fullParts = [titolo];
  if (riferimentiNormativi.length) {
    fullParts.push(riferimentiNormativi.join(', '));
  }
  for (const b of blocchi) {
    if (b.tipo === 'lista' && Array.isArray(b.contenuto)) {
      fullParts.push(b.contenuto.map(x => `• ${x}`).join('\n'));
    } else if (typeof b.contenuto === 'string') {
      fullParts.push(b.contenuto);
    }
  }
  if (pareriInterni.length > 0) {
    fullParts.push('Pareri ARAN');
    for (const p of pareriInterni) {
      fullParts.push([p.codice, p.quesito, p.risposta, p.nota].filter(Boolean).join('\n'));
    }
  }
  const testoCompleto = fullParts.join('\n');

  // Compute puoEssereNegatoSintesi
  let puoEssereNegatoSintesi;
  const negIdx = blocchi.findIndex(b => b.tipo === 'intestazione' && b.chiaveStandard === 'puoEssereNegato');
  if (negIdx >= 0) {
    const nextBlocks = [];
    for (let k = negIdx + 1; k < blocchi.length && blocchi[k].tipo !== 'intestazione'; k++) {
      if (typeof blocchi[k].contenuto === 'string') nextBlocks.push(blocchi[k].contenuto);
    }
    const firstSentence = (nextBlocks[0] || '').trim();
    if (/^no(?=[.,;\s]|$)/i.test(firstSentence)) puoEssereNegatoSintesi = 'no';
    else if (/^s[ìi](?=[.,;\s]|$)/i.test(firstSentence)) puoEssereNegatoSintesi = 'si';
    else if (firstSentence) puoEssereNegatoSintesi = 'condizionato';
  }

  return {
    riferimentiNormativi,
    blocchi,
    pareriInterni,
    testoCompleto,
    puoEssereNegatoSintesi,
  };
}

function normalizeFonte(raw) {
  const m = raw.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (!m) return '';
  return `${Number(m[1])}.${Number(m[2])}.${m[3]}`;
}

function matchRaccoltaArticles(refs, raccolta) {
  const matched = new Set();
  for (const ref of refs) {
    const fonteMatch = ref.match(/CCNL\s+(\d{1,2}\.\d{1,2}\.\d{4})/i);
    if (!fonteMatch) continue;
    const normFonte = normalizeFonte(fonteMatch[1]);
    // Extract art numbers (e.g. "Art. 21" or "Artt. 18 e 53" or "Art. 55, cc. 9-ter")
    const beforeCcnl = ref.slice(0, fonteMatch.index);
    const cleaned = beforeCcnl.replace(/comm[ai]\s+[^,;]+/gi, '').replace(/cc\.\s+[^,;]+/gi, '');
    const nums = [...cleaned.matchAll(/\b(\d+(?:-(?:bis|ter|quater|quinquies|sexies|septies))?)\b/gi)].map(m => m[1].toLowerCase());
    for (const artNum of nums) {
      const found = raccolta.find(a => {
        if (normalizeFonte(a.fonte || '') !== normFonte) return false;
        const idNumMatch = a.id.match(/-art-([a-z0-9-]+)$/i);
        return idNumMatch && idNumMatch[1].toLowerCase() === artNum;
      });
      if (found) matched.add(found.id);
    }
  }
  return [...matched];
}

function matchAranPareri(pareriInterni, aranPareri) {
  const matched = new Set();
  const byExact = new Map();
  const byDigits = new Map();

  for (const p of aranPareri) {
    const keys = [p.id, p.aranId, ...(p.codiciSecondari || [])].filter(Boolean);
    for (const k of keys) {
      const norm = k.toUpperCase().replace(/[^A-Z0-9]/g, '');
      byExact.set(norm, p.id);
      const digits = k.match(/\d{4,}/)?.[0];
      if (digits && !byDigits.has(digits)) byDigits.set(digits, p.id);
    }
  }

  for (const p of pareriInterni) {
    const head = p.codice.toUpperCase();
    // Try tokens like RAL431, CFL72, 31672
    const tokens = head.match(/(?:RAL|CFL)\s*\d+|\b\d{4,6}\b/g) || [];
    for (const tok of tokens) {
      const norm = tok.replace(/[^A-Z0-9]/g, '');
      if (byExact.has(norm)) {
        matched.add(byExact.get(norm));
        continue;
      }
      const digits = tok.match(/\d+/)?.[0];
      if (digits && byDigits.has(digits)) {
        matched.add(byDigits.get(digits));
      }
    }
  }
  return [...matched];
}

function resolveCrossLinks(text, titleToIdMap, selfId) {
  const found = new Set();
  const regex = /vedi sched[ae]\s+([^)\n.]+)/gi;
  for (const m of text.matchAll(regex)) {
    const chunk = m[1];
    // Extract quoted names «...» or “...” or "..."
    const quoted = [...chunk.matchAll(/[«“"]([^»”"]+)[»”"]/g)].map(q => q[1].trim());
    const candidates = quoted.length ? quoted : [chunk.trim()];
    for (const cand of candidates) {
      const key = cand.toLowerCase();
      const target = titleToIdMap.get(key) ?? SCHEDA_ALIASES[key];
      if (target && target !== selfId) found.add(target);
    }
  }
  return [...found];
}

function computeTags(scheda) {
  const tags = new Set();
  const text = `${scheda.titolo} ${scheda.sezione} ${scheda.riferimentiNormativi.join(' ')} ${scheda.testoCompleto}`.toLowerCase();

  if (
    /ccnl\s*28\.10\.2026|1[°º]?\s*gennaio\s*2027|1\.1\.2027|1[°º]?\s*luglio\s*2027|l\.\s*n?\.\s*106\/2025|legge\s*n\.\s*106\/2025|d\.l\.\s*n?\.\s*144\/2026|l\.\s*n?\.\s*199\/2025|legge di bilancio 2026|novità/.test(text) ||
    scheda.titolo === 'Indennità durante le ferie'
  ) {
    tags.add('novita-2026-2027');
  }
  if (
    scheda.blocchi.some(b => b.chiaveStandard === 'tempoDeterminato') ||
    /tempo determinato/.test(scheda.titolo.toLowerCase())
  ) {
    tags.add('tempo-determinato');
  }
  if (
    scheda.blocchi.some(b => b.chiaveStandard === 'tempoParziale') ||
    /part time|part-time|tempo parziale/.test(scheda.titolo.toLowerCase())
  ) {
    tags.add('part-time');
  }
  if (
    /elevata qualificazione|\beq\b|posizione organizzativa/.test(scheda.titolo.toLowerCase()) ||
    /incarichi di elevata qualificazione|\btitolari di incaric[oi] di eq\b/.test(text)
  ) {
    tags.add('eq');
  }
  if (/polizia locale|vigilanza/.test(text)) {
    tags.add('polizia-locale');
  }
  return [...tags];
}

function run() {
  const md = fs.readFileSync(MD_PATH, 'utf8').replace(/\r\n/g, '\n');
  const lines = md.split('\n');

  const raccolta = JSON.parse(fs.readFileSync(RACCOLTA_PATH, 'utf8'));
  const aranPareri = JSON.parse(fs.readFileSync(ARAN_PATH, 'utf8'));
  const existingSearchIndex = JSON.parse(fs.readFileSync(SEARCH_INDEX_PATH, 'utf8'));
  const indiceAnalitico = JSON.parse(fs.readFileSync(INDICE_ANALITICO_PATH, 'utf8'));

  const sommarioIdx = lines.findIndex(l => l.trim() === '# Sommario');
  const introIdx = lines.findIndex(l => l.trim() === '# Introduzione');
  if (sommarioIdx < 0 || introIdx < 0) {
    throw new Error('Could not find # Sommario or # Introduzione markers.');
  }

  const meta = parseMeta(lines.slice(0, sommarioIdx));

  // Parse all schede from # Introduzione onwards
  const rawSchede = [];
  let currentSezione = 'Introduzione';
  let active = null;

  const pushActive = () => {
    if (active) {
      rawSchede.push(active);
      active = null;
    }
  };

  for (let i = introIdx; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t === '# Introduzione') {
      pushActive();
      currentSezione = 'Introduzione';
      active = { titolo: 'Introduzione', sezione: 'Introduzione', isIntro: true, isPerseo: false, lines: [] };
      continue;
    }
    if (/^#\s+\*\*Sezione\s+\d+/.test(t)) {
      pushActive();
      const sezName = normalizeSectionTitle(t);
      currentSezione = sezName;
      if (sezName.includes('Fondo Perseo Sirio')) {
        active = { titolo: 'Fondo Perseo Sirio', sezione: sezName, isIntro: false, isPerseo: true, lines: [] };
      }
      continue;
    }
    if (/^##\s+/.test(t)) {
      pushActive();
      const titolo = t.replace(/^##\s+/, '').trim();
      active = { titolo, sezione: currentSezione, isIntro: false, isPerseo: false, lines: [] };
      continue;
    }
    if (active) {
      active.lines.push(lines[i]);
    }
  }
  pushActive();

  const schede = rawSchede.map(raw => {
    const id = LEGACY_TITLE_TO_ID[raw.titolo];
    if (!id) {
      throw new Error(`Missing ID mapping for scheda: "${raw.titolo}"`);
    }
    const parsed = parseBodyBlocks(raw.lines, {
      titolo: raw.titolo,
      isPerseo: raw.isPerseo,
      isIntro: raw.isIntro,
    });
    const articoliCollegati = matchRaccoltaArticles(parsed.riferimentiNormativi, raccolta);
    const pareriCorrelati = matchAranPareri(parsed.pareriInterni, aranPareri);

    const schedaObj = {
      id,
      titolo: raw.titolo,
      sezione: raw.sezione,
      riferimentiNormativi: parsed.riferimentiNormativi,
      blocchi: parsed.blocchi,
      testoCompleto: parsed.testoCompleto,
      pareriCorrelati,
      articoliCollegati,
      ...(parsed.pareriInterni.length ? { pareriInterni: parsed.pareriInterni } : {}),
      ...(parsed.puoEssereNegatoSintesi ? { puoEssereNegatoSintesi: parsed.puoEssereNegatoSintesi } : {}),
    };
    return schedaObj;
  });

  // Resolve cross-links and compute tags
  const titleToIdMap = new Map(schede.map(s => [s.titolo.toLowerCase(), s.id]));
  for (const s of schede) {
    const cross = resolveCrossLinks(s.testoCompleto, titleToIdMap, s.id);
    if (cross.length) s.schedeCorrelate = cross;
    const tags = computeTags(s);
    if (tags.length) s.tags = tags;
  }

  // Unique section list
  const sezioni = [...new Set(schede.map(s => s.sezione))];

  // Update searchIndex keeping non-guida intact
  const nonGuidaSearch = existingSearchIndex.filter(e => e.type !== 'guida');
  const guidaSearch = schede.map(s => ({
    id: s.id,
    type: 'guida',
    title: s.titolo,
    subtitle: s.sezione,
    content: s.testoCompleto,
    meta: {
      sezione: s.sezione,
      riferimentiNormativi: s.riferimentiNormativi,
      ...(s.tags?.length ? { hashTags: s.tags } : {}),
    },
  }));
  const updatedSearchIndex = [...nonGuidaSearch, ...guidaSearch];

  // Update indiceAnalitico relatedSchedaIds safely
  const validSchedaIds = new Set(schede.map(s => s.id));
  const INDEX_ENRICHMENT = [
    { match: /aspettativ/i, add: ['scheda-aspettative-motivi-personali-familiari-studio'], remove: ['scheda-permessi-per-diritto-allo-studio-24'] },
    { match: /banca delle ore/i, add: ['scheda-banca-delle-ore'] },
    { match: /trasferta/i, add: ['scheda-trattamento-di-trasferta'] },
    { match: /assemblea/i, add: ['scheda-diritto-di-assemblea-sindacale'] },
    { match: /elevata qualificazione|\beq\b|posizioni organizzative/i, add: ['scheda-incarichi-di-elevata-qualificazione', 'scheda-retribuzione-di-posizione-eq', 'scheda-retribuzione-di-risultato-eq'] },
    { match: /violenza di genere/i, add: ['scheda-congedo-donne-vittime-di-violenza'] },
    { match: /riposo settimanale/i, add: ['scheda-prestazioni-giorno-riposo-settimanale'] },
    { match: /terapie salvavita|gravi patologie/i, add: ['scheda-congedo-non-retribuito-per-gravi-patologie', 'scheda-permessi-retribuiti-gravi-patologie'] },
    { match: /congedo straordinario/i, add: ['scheda-congedo-straordinario-disabilita-grave'] },
    { match: /indennit[àa].*ferie|ferie.*indennit/i, add: ['scheda-indennita-durante-le-ferie'] },
    { match: /perseo|previdenza complementare/i, add: ['scheda-fondo-perseo-sirio-45'] },
  ];

  const updatedIndiceAnalitico = indiceAnalitico.map(entry => {
    let ids = (entry.relatedSchedaIds || []).filter(id => validSchedaIds.has(id));
    const labelStr = `${entry.label} ${entry.subLabel || ''}`;
    for (const rule of INDEX_ENRICHMENT) {
      if (rule.match.test(labelStr)) {
        if (rule.remove) ids = ids.filter(id => !rule.remove.includes(id));
        for (const a of rule.add) {
          if (validSchedaIds.has(a) && !ids.includes(a)) ids.push(a);
        }
      }
    }
    return { ...entry, relatedSchedaIds: ids };
  });

  fs.writeFileSync(OUT_META_PATH, JSON.stringify(meta, null, 2) + '\n', 'utf8');
  fs.writeFileSync(OUT_SEZIONI_PATH, JSON.stringify(sezioni, null, 2) + '\n', 'utf8');
  fs.writeFileSync(OUT_SCHEDE_PATH, JSON.stringify(schede, null, 2) + '\n', 'utf8');
  fs.writeFileSync(SEARCH_INDEX_PATH, JSON.stringify(updatedSearchIndex, null, 2) + '\n', 'utf8');
  fs.writeFileSync(INDICE_ANALITICO_PATH, JSON.stringify(updatedIndiceAnalitico, null, 2) + '\n', 'utf8');

  // Summary diagnostics
  const tablesCount = schede.reduce(
    (acc, s) => acc + s.blocchi.filter(b => b.tipo === 'testo' && typeof b.contenuto === 'string' && b.contenuto.includes('| --- |')).length,
    0
  );
  const internalPareriCount = schede.reduce((acc, s) => acc + (s.pareriInterni?.length || 0), 0);
  const crossLinksCount = schede.reduce((acc, s) => acc + (s.schedeCorrelate?.length || 0), 0);
  const articoliCount = schede.reduce((acc, s) => acc + s.articoliCollegati.length, 0);

  console.log(JSON.stringify({
    schedeCount: schede.length,
    sezioniCount: sezioni.length,
    tablesRebuilt: tablesCount,
    internalPareriCount,
    crossLinksCount,
    articoliCollegatiCount: articoliCount,
    searchIndexByType: updatedSearchIndex.reduce((acc, x) => { acc[x.type] = (acc[x.type] || 0) + 1; return acc; }, {}),
    indiceEntriesWithSchede: updatedIndiceAnalitico.filter(e => e.relatedSchedaIds.length > 0).length,
  }, null, 2));
}

run();
