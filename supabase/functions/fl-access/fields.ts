export const federations = [
  'Bergamo',
  'Brescia',
  'Como',
  'Cremona',
  'Lecco',
  'Lodi',
  'Mantova',
  'Milano',
  'Monza e Brianza',
  'Pavia',
  'Sondrio',
  'Ticino Olona',
  'Valcamonica-Sebino',
  'Varese',
].map((n) => 'FP CGIL ' + n);
export const jobs = ['Funzionario sindacale', 'Delegato', 'RSU', 'Ragioneria', 'Ufficio personale', 'Altro'];
export const version = '2.4-revisione-1';
export function details(p: Record<string, unknown>) {
  const read = (k: string, n: number) => (typeof p[k] === 'string' ? String(p[k]).trim().slice(0, n) : '');
  const name = read('name', 120),
    federation = read('federation', 80),
    job = read('job', 60);
  if (
    !name ||
    !federations.includes(federation) ||
    !jobs.includes(job) ||
    p.version !== version ||
    p.accepted !== true
  )
    throw Error('Dati incompleti');
  return {
    name,
    federation,
    job,
    entity: read('entity', 120),
    motivation: read('motivation', 1200),
    other: job === 'Altro' ? read('other', 80) : '',
  };
}
