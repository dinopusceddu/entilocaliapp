// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';

const { upsert, readPdf, connect, db } = vi.hoisted(() => {
  const upsert = vi.fn(async () => ({}));
  const readPdf = vi.fn(async () => ({ response: new Response('PDF'), target: 'application/pdf' }));
  const connect = vi.fn(async () => null);
  const db = { auth: { getUser: vi.fn() }, from: vi.fn() };
  return { upsert, readPdf, connect, db };
});
vi.mock('npm:@supabase/supabase-js@2.49.8', () => ({ createClient: () => db }));
vi.mock('./drive.ts', () => ({
  binary: readPdf, connect, env: () => '', configure: vi.fn(),
  archive: vi.fn(), principal: vi.fn(),
}));

afterEach(() => vi.unstubAllGlobals());

it('pubblica direttamente solo come amministratore e riserva l’anteprima PDF da autorizzare', async () => {
  let serve;
  vi.stubGlobal('Deno', { serve: (handler) => { serve = handler; } });
  await import('./index.ts');
  const doc = { id: 'doc-1', main: true, description: '' };
  const pdf = { id: 'KB-1', main: false, description: 'Pubblico', file: 'file', version: 'a'.repeat(64) };
  db.auth.getUser.mockResolvedValue({ data: { user: { id: 'admin' } } });
  let role = 'ADMIN';
  db.from.mockImplementation((table) => ({
    select: () => {
      if (table === 'library_catalog') return Promise.resolve({ data: [{ items: [doc, pdf] }] });
      if (table === 'profiles') return { eq: () => ({ single: async () => ({ data: { role } }) }) };
      if (table === 'library_runtime') return { maybeSingle: async () => ({ data: null }) };
      return { order: () => ({ range: async () => ({ data: [] }) }) };
    },
    upsert,
  }));
  const post = (body) => serve(new Request('https://library.invalid', {
    method: 'POST', headers: { authorization: 'Bearer test' }, body: JSON.stringify(body),
  }));
  const publish = { action: 'edit', id: doc.id, edit: { description: 'Descrizione' }, publish: true };
  expect((await post({ ...publish, edit: { description: ' ' } })).status).toBe(400);
  expect(upsert).not.toHaveBeenCalled();
  expect((await post(publish)).status).toBe(200);
  expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
    id: doc.id, actor: 'admin', value: expect.objectContaining({ published: true, description: 'Descrizione' }),
  }));
  expect(db.from).not.toHaveBeenCalledWith('library_events');
  expect(connect).not.toHaveBeenCalled();

  const preview = { action: 'file', manage: true, preview: true, id: pdf.id };
  expect((await post({ ...preview, preview: false })).status).toBe(403);
  expect((await post(preview)).status).toBe(200);
  expect(readPdf).toHaveBeenCalledTimes(1);

  role = 'USER';
  expect((await post(preview)).status).toBe(403);
  expect((await post(publish)).status).toBe(403);
  expect(upsert).toHaveBeenCalledTimes(1);
  expect(readPdf).toHaveBeenCalledTimes(1);
});
