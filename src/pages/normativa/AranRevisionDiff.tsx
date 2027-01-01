import type { NormativaParereAran } from '../../types';
import type { Version } from '../../utils/pareriIngestion';
import {
  canonicalAranAnswer, canonicalAranCodes, canonicalAranDate, canonicalAranLayout, canonicalAranTags, canonicalAranText, sameAranText,
} from '../../utils/aranCanonical.mjs';

type Change = { kind: 'equal' | 'added' | 'removed'; text: string };

export function diffWords(before: string, after: string): Change[] {
  const tokenize = (text: string) => text.match(/\s+|[\p{L}\p{M}\p{N}]+|[^\s]/gu) ?? [];
  const a = tokenize(canonicalAranText(before));
  const b = tokenize(canonicalAranText(after));
  let start = 0;
  let endA = a.length;
  let endB = b.length;
  while (start < endA && start < endB && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const result: Change[] = [];
  function append(kind: Change['kind'], text: string) {
    if (!text) return;
    const last = result[result.length - 1];
    if (last?.kind === kind) last.text += text;
    else result.push({ kind, text });
  }
  append('equal', a.slice(0, start).join(''));
  const width = endB - start + 1;
  const height = endA - start + 1;
  // Bound memory for long answers rewritten from scratch.
  if (width * height > 2_000_000) {
    append('removed', a.slice(start, endA).join(''));
    append('added', b.slice(start, endB).join(''));
  } else {
    const lengths = new Uint32Array(width * height);
    const get = (i: number, j: number) => lengths[(i - start) * width + j - start];
    for (let i = endA - 1; i >= start; i--)
      for (let j = endB - 1; j >= start; j--)
        lengths[(i - start) * width + j - start] =
          a[i] === b[j] ? get(i + 1, j + 1) + 1 : Math.max(get(i + 1, j), get(i, j + 1));

    let i = start;
    let j = start;
    while (i < endA || j < endB) {
      if (i < endA && j < endB && a[i] === b[j]) {
        append('equal', a[i++]);
        j++;
      } else if (i < endA && (j === endB || get(i + 1, j) >= get(i, j + 1))) {
        append('removed', a[i++]);
      } else {
        append('added', b[j++]);
      }
    }
  }
  append('equal', a.slice(endA).join(''));
  return result;
}

export function AranRevisionDiff({ old, row }: { old: NormativaParereAran; row: Version }) {
  const source = row.source_data ?? {
    quesito: row.quesito, risposta: row.risposta, dataPubblicazione: row.data_pubblicazione,
    argomenti: row.argomenti, codiciSecondari: row.codici_secondari,
  };
  const sameText = sameAranText(old, source);
  const fields = [
    ['Quesito', canonicalAranLayout(old.quesito) !== canonicalAranLayout(source.quesito)],
    ['Risposta', canonicalAranLayout(canonicalAranAnswer(old.risposta)) !== canonicalAranLayout(canonicalAranAnswer(source.risposta))],
    ['Argomenti', JSON.stringify(canonicalAranTags(old.argomenti)) !== JSON.stringify(canonicalAranTags(source.argomenti))],
    ['Data', canonicalAranDate(old.dataPubblicazione) !== canonicalAranDate(source.dataPubblicazione)],
    ['Codici', JSON.stringify(canonicalAranCodes(old.codiciSecondari)) !== JSON.stringify(canonicalAranCodes(source.codiciSecondari))],
  ];
  const changedFields = fields.filter(([, changed]) => changed).map(([field]) => field);
  return (
    <details open>
      <summary>
        Confronto con il testo pubblicato · {sameText
          ? changedFields.length ? 'Solo metadati' : 'Testo e metadati invariati'
          : 'Testo modificato'}
      </summary>
      {!!changedFields.length && <p>Campi modificati · {changedFields.join(', ')}</p>}
      {!sameText && (
        <div className="space-y-2 max-h-80 overflow-auto">
          <p className="text-sm"><del>Testo pubblicato rimosso</del> · <ins>Testo acquisito aggiunto</ins></p>
          {(['quesito', 'risposta'] as const).map((field) => (
            <p key={field}>
              <strong className="capitalize">{field}</strong>{' '}
              {diffWords(field === 'risposta' ? canonicalAranAnswer(old[field]) : old[field],
                field === 'risposta' ? canonicalAranAnswer(source[field]) : source[field]).map(({kind, text}, index) =>
                kind === 'removed' ? <del key={index} className="bg-red-100 text-red-900">{text}</del>
                  : kind === 'added' ? <ins key={index} className="bg-green-100 text-green-900">{text}</ins>
                  : <span key={index}>{text}</span>)}
            </p>
          ))}
        </div>
      )}
    </details>
  );
}
