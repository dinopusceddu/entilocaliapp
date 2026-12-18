export function aliases(text) {
  return [
    ...new Set(
      [...text.matchAll(/precedente\s+id\s*:\s*((?:CFL|RAL)\s*\d+)/gi)].map((m) =>
        m[1].replace(/\s/g, '').toUpperCase(),
      ),
    ),
  ];
}

export function parseTxt(source) {
  const seen = new Set();
  return source
    .replace(/^\uFEFF/, '')
    .split(/^[ \t]*={3,}[ \t]*\r?$/m)
    .filter((b) => b.trim())
    .map((block, i) => {
      const lines = block
        .trim()
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean);
      const id = lines[0]?.match(/^Id:\s*(\d+|(?:CFL|RAL)\s*\d+)$/i)?.[1];
      const date = lines[1]?.match(/^Data pubblicazione:?\s+(.+)$/i)?.[1];
      const end = lines.indexOf('Argomento');
      if (!id || !date || end < 3 || lines.slice(end + 1).some((l) => !l.startsWith('#')))
        throw Error('Formato non riconosciuto nel blocco ' + (i + 1));
      if (seen.has(id)) throw Error('ID ripetuto nel file: ' + id);
      seen.add(id);
      return {
        id,
        dataPubblicazione: date,
        quesito: lines[2],
        risposta: lines.slice(3, end).join('\n'),
        argomenti: lines.slice(end + 1).map((l) => l.slice(1).trim()),
        codiciSecondari: aliases(block),
        flags: end === 4 && lines[2] !== lines[3] ? [] : ['Verificare separazione quesito e risposta'],
      };
    });
}
