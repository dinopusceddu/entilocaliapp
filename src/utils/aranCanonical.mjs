const punctuation = { '’': "'", '‘': "'", '“': '"', '”': '"', '«': '"', '»': '"', '–': '-', '—': '-' };
export const canonicalAranText = (value) =>
  (value ?? '').normalize('NFKC').replace(/[’‘“”«»–—]/g, (char) => punctuation[char])
    .replace(/[\s\u0085]+/g, ' ').trim();

export const canonicalAranLayout = (value) =>
  canonicalAranText(value).replace(/ *(['"]) */g, '$1').replace(/ +([,.;:!?)\]])/g, '$1')
    .replace(/([(\[.,]|[0-9]-) +/g, '$1')
    // Split words recorded in the historical export.
    .replace(/\bCCN L\b/g, 'CCNL').replace(/\bappartenenz a\b/g, 'appartenenza')
    .replace(/"L a /g, '"La ').replace(/\b([0-9]{1,2}\/[0-9]{1,2}\/[12][0-9]{2}) ([0-9])\b/g, '$1$2');

// The historical export sometimes prepends the former ARAN code to the answer.
export const canonicalAranAnswer = (value) =>
  canonicalAranText(value).replace(/^precedente id: *(?:CFL|RAL|AFL|CQRS|CQTF) *[0-9]+(?:bis|[a-z])?(?: |$)/i, '');

export const canonicalAranDate = (value) =>
  canonicalAranText(value).toLowerCase().replace(/^0(?=[1-9] )/, '');

export const canonicalAranTags = (values) =>
  [...new Set((values ?? []).map((value) => canonicalAranText(value).replace(/^#+ */, '').toLowerCase()).filter(Boolean))].sort();

export const canonicalAranCodes = (values) =>
  [...new Set((values ?? []).map((value) => canonicalAranText(value).replaceAll(' ', '').toUpperCase()).filter(Boolean))].sort();

export const sameAranText = (a, b) =>
  canonicalAranLayout(a.quesito) === canonicalAranLayout(b.quesito) &&
  canonicalAranLayout(canonicalAranAnswer(a.risposta)) === canonicalAranLayout(canonicalAranAnswer(b.risposta));
