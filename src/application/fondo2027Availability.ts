export const fondo2027SuspensionMessage = 'Il percorso Fondo 2027 è temporaneamente sospeso. Gli esercizi precedenti restano disponibili.';

export function isFondo2027Suspended(year: number): boolean {
  return year === 2027 && import.meta.env.VITE_FONDO_2027_SOSPESO === 'true';
}
