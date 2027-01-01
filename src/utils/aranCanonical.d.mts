export function canonicalAranText(value?: string | null): string;
export function canonicalAranLayout(value?: string | null): string;
export function canonicalAranAnswer(value?: string | null): string;
export function canonicalAranDate(value?: string | null): string;
export function canonicalAranTags(values?: string[] | null): string[];
export function canonicalAranCodes(values?: string[] | null): string[];
export function sameAranText(a: { quesito: string; risposta: string }, b: { quesito: string; risposta: string }): boolean;
