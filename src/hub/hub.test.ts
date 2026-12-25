import { describe, it, expect, vi } from 'vitest';
import { details, federations, jobs, version } from '../../supabase/functions/fl-access/fields';
import { recipients } from './Mailbox';
import { validateImages } from './Tickets';
import { sections } from './Privacy';
vi.mock('../services/supabase', () => ({ supabase: {} }));
vi.mock('../contexts/AppContext', () => ({ useAppContext: vi.fn() }));
describe('Accessi regionali e assistenza 2.4', () => {
  const form = { name: 'Mario Verdi', accepted: true, version, federation: federations[0], job: jobs[0] };
  it('ammette le 14 federazioni e le 6 funzioni e ignora ruoli dichiarati dal richiedente', () => {
    expect(federations.length).toBe(14);
    expect(jobs.length).toBe(6);
    for (const federation of federations)
      for (const job of jobs)
        expect(details({ ...form, federation, job, role: 'ADMIN' })).not.toHaveProperty('role');
  });
  it.each([
    { accepted: false },
    { version: '2.4-revisione-1' },
    { name: ' ' },
    { federation: 'Altro' },
    { job: 'amministratore' },
  ])('rifiuta dati incompleti %o', (changes) => expect(() => details({ ...form, ...changes })).toThrow());
  const users = [{ id: 'a', job: 'RSU', federation: 'Milano' }, { id: 'b', job: 'Altro' }, { id: 'c' }];
  it('evita invii globali impliciti', () => {
    expect(recipients(users, 'Selezione', '', [])).toEqual([]);
    expect(recipients(users, 'Federazione', 'Milano', [])).toEqual(['a']);
    expect(recipients(users, 'Qualifica', 'Altro', [])).toEqual(['b']);
    expect(recipients(users, 'Tutti', '', [])).toEqual(['a', 'b', 'c']);
  });
  it('verifica formato e dimensioni delle schermate', () => {
    const f = { type: 'image/png', size: 5242880 };
    expect(() => validateImages([f, f, f])).not.toThrow();
    for (const files of [
      [f, f, f, f],
      Array(6).fill({ ...f, size: 10 }),
      [{ ...f, size: f.size + 1 }],
      [{ ...f, type: 'text/html' }],
    ])
      expect(() => validateImages(files)).toThrow();
  });
  it('usa la versione definitiva e include il contatto fornito per la privacy', () => {
    expect(version).toBe('2.4.0');
    expect(sections[0][1]).toBe(
      'Funzione Pubblica CGIL Lombardia, via Palmanova 22, 20132 Milano. Per informazioni ed esercizio dei diritti scrivere a fplombardia@cgil.lombardia.it.',
    );
    expect(sections[0][1]).toContain('fplombardia@cgil.lombardia.it');
    expect(sections.map(([title]) => title)).toContain('Presa visione');
    expect(sections.map(([title]) => title)).not.toContain('Versione per il collaudo');
  });
});
