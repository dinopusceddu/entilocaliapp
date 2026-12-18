export const mesi =
  'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ');

export function citazioniCcnl(text, ids) {
  // Numero, eventuali qualificatori e data devono appartenere alla stessa citazione.
  const pattern =
    /\bart(?:icolo)?\.?\s*(\d+)(?:[- ]?(bis|ter|quater|quinquies|sexies|septies))?(?:,?\s+(?:comma|co\.|c\.)\s*\d+(?:-bis)?)?(?:,?\s+(?:lett(?:era)?\.?)\s*[a-z]\)?)?,?\s+(?:del\s+)?c\.?c\.?n\.?l\.?\s+(?:funzioni locali\s+)?(?:del\s+)?(\d{1,2})[./\s-]+(\d{1,2}|[a-z]+)[./\s-]+(\d{4})\b/gi;
  const found = new Map();
  for (const match of text.matchAll(pattern)) {
    const [, number, suffix, day, month, year] = match;
    const m = Number(month) || mesi.indexOf(month.toLowerCase()) + 1;
    const date = day.padStart(2, '0') + String(m).padStart(2, '0') + year;
    const id = 'ccnl-' + date + '-art-' + number + (suffix ? '-' + suffix.toLowerCase() : '');
    if (ids.has(id) && !found.has(id)) found.set(id, match.index);
  }
  return found;
}

export function rinviiCcnl(text, ids) {
  return [...citazioniCcnl(text, ids).keys()];
}
