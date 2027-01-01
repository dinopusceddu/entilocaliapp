import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent, within } from '@testing-library/react';
import {
  articles,
  rows,
  allowed,
  isValidCover,
  mainPublication,
  visible,
  summaries,
  type Entry,
} from '../../supabase/functions/library/catalog';
import { pageNumber, score, type Card } from './library';
import { LibraryPage, LibraryLinks } from './LibraryPage';
import { archive, configure, principal } from '../../supabase/functions/library/drive';
const mocks = vi.hoisted(() => ({ role: 'USER', dispatch: vi.fn(), invoke: vi.fn() }));
vi.mock('../services/supabase', () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
vi.mock('../contexts/AppContext', () => ({
  useAppContext: () => ({ state: { currentUser: { role: mocks.role } }, dispatch: mocks.dispatch }),
}));
const file = 'documento_di_esempio_2027';
const version = 'a'.repeat(64);
const log = [
  { SOURCE_ID: 'raccolta', DRIVE_FILE_ID: file, STATO_INGESTIONE: 'ACQUIRED', SHA256_ORIGINALE: version },
];
const units = ['ACQUIRED', 'ACQUIRED', 'REJECTED', 'DUPLICATE', 'REVIEW_REQUIRED', 'FAILED', 'NEW'].map(
  (state, i) => ({
    KB_ID: 'KB-000' + i,
    UNIT_SOURCE_ID: 's' + i,
    UNIT_STATUS: state,
    SEGMENT_LOCATION: 'pp. ' + (i + 2) + '–12',
    CONTAINER_DRIVE_FILE_ID: file,
  }),
);
const index = units.map((u) => ({
  KB_ID: u.KB_ID,
  SOURCE_ID: u.UNIT_SOURCE_ID,
  TITOLO: 'Indennità di turno ' + u.KB_ID,
  MACROAREA: '06 — Orario',
  AUTORE_ENTE: 'Ente',
  TIPO_FONTE: 'ARAN',
  DATA_DOCUMENTO: '2026-03-01',
  DATA_ACQUISIZIONE: '2026-03-01',
}));
const desc = 'Criteri di attribuzione del compenso per le prestazioni rese in turno.';
const list = articles(index, log, units, { 'KB-0000': desc, 'KB-0001': desc });
const item = list[0];
describe('Biblioteca documentale', () => {
  beforeEach(() => {
    sessionStorage.clear();
    mocks.role = 'USER';
    mocks.invoke.mockReset();
    mocks.invoke.mockResolvedValue({ data: { items: list.map((x) => ({ ...x, available: false })) } });
  });
  afterEach(() => cleanup());
  it('accetta copertine da 500 KB e rifiuta quelle di un byte più grandi', () => {
    const cover = (bytes: number) => 'data:image/jpeg;base64,' + Buffer.alloc(bytes).toString('base64');
    expect(isValidCover(cover(500_000))).toBe(true);
    expect(isValidCover(cover(500_001))).toBe(false);
    expect(isValidCover('data:image/png;base64,abc==')).toBe(false);
  });
  it('separa gli articoli acquisiti senza promuovere gli scarti del fascicolo', () => {
    expect(list.map((a) => a.id)).toEqual(['KB-0000', 'KB-0001']);
    expect(list.map((a) => a.file)).toEqual([file, file]);
    expect(list.map((a) => pageNumber(a.location))).toEqual([2, 3]);
    expect(pageNumber('pagine 33')).toBe(33);
    expect(pageNumber('Sezione lavoro')).toBe(1);
  });
  it('un duplicato nel fascicolo non nasconde la fonte autonoma già acquisita', () => {
    const existing = { ...log[0], DRIVE_FILE_ID: 'documento_autonomo_2027' };
    const duplicate = { ...units[0], UNIT_STATUS: 'DUPLICATE' };
    expect(articles([{ ...index[0], SOURCE_ID: 'raccolta' }], [existing], [duplicate], {})).toHaveLength(1);
  });
  it('rifiuta duplicati e colonne mancanti', () => {
    expect(() => articles([...index, index[0]], log, units, {})).toThrow();
    expect(() => rows([['id']], ['KB_ID'])).toThrow();
  });
  it('riconosce una fonte singola acquisita tramite il registro', () => {
    expect(articles([{ ...index[0], SOURCE_ID: 'raccolta' }], log, [], {})[0].file).toBe(file);
    expect(articles(index, [], [], {})).toEqual([]);
  });
  it('esclude sintesi non distinte e note riservate', () => {
    const text =
      'KB-0001 — Titolo\nB. SINTESI AUTOMATICA — NON È FONTE\n' +
      desc +
      '\nNOTE: segreto\nKB_ID: KB-0002\nTESTO ORIGINALE\n' +
      desc;
    expect(summaries(text)).toEqual({ 'KB-0001': desc });
  });
  it('pubblica con descrizione su richiesta esplicita e rispetta le sospensioni', () => {
    const doc = { ...item, main: true, description: '' };
    expect(visible(doc, { description: desc })).toBe(false);
    expect(visible(doc, { published: true, description: desc })).toBe(true);
    expect(visible(doc, { published: true, description: ' ' })).toBe(false);
    expect(visible(item, { hidden: true })).toBe(false);
    expect(mainPublication({ description: desc }, undefined, false)).toBe(false);
    expect(mainPublication({ description: desc }, undefined, true)).toBe(true);
    expect(mainPublication({ description: desc }, { published: true }, undefined)).toBe(true);
    expect(mainPublication({ description: ' ' }, undefined, true)).toBeNull();
    expect(mainPublication({ description: desc, hidden: true }, undefined, true)).toBeNull();
  });
  it('richiede una decisione sul documento misto e la invalida se cambia il contenuto', () => {
    const permit = { allowed: true, reason: 'Licenza', version };
    const policy = { 'source:Ente': permit };
    expect(allowed(item, list, policy)).toBe(false);
    const individual = { ...policy, ['file:' + file]: permit };
    expect(allowed(item, list, individual)).toBe(true);
    expect(allowed({ ...item, version: 'b'.repeat(64) }, list, individual)).toBe(false);
    expect(allowed({ ...item, version: '' }, list, individual)).toBe(false);
  });
  it('applica la regola per fonte e la revoca per singolo PDF', () => {
    const entries: Entry[] = list.map((e) => ({ ...e, individualOnly: false }));
    const rule = { allowed: true, reason: 'Autorizzazione', version };
    expect(allowed(entries[0], entries, { 'source:Ente': rule })).toBe(true);
    expect(
      allowed(entries[0], entries, { 'source:Ente': rule, ['file:' + file]: { ...rule, allowed: false } }),
    ).toBe(false);
  });
  it('ricerca tutte le parole, indipendentemente dagli accenti', () => {
    expect(score(item as Card, 'INDENNITA turno')).toBeGreaterThan(0);
    expect(score(item as Card, 'turno assenze')).toBe(0);
  });
  it('seleziona tutti i PDF filtrati oltre la prima pagina e richiede una motivazione', async () => {
    mocks.role = 'ADMIN';
    const extra = Array.from({ length: 17 }, (_, n) => ({
      ...item, id: 'extra' + n, file: file + n, title: 'Altro ' + n,
    }));
    mocks.invoke.mockResolvedValue({ data: { items: [...list, ...extra, { ...item, id: 'bad', version: '' }] } });
    render(<LibraryPage />);
    fireEvent.click(screen.getByText('Archivio approfondimenti'));
    await screen.findByText('Altro 1');
    fireEvent.click(screen.getByText('Gestione biblioteca e fonti'));
    fireEvent.click(screen.getByText('Autorizzazioni'));
    fireEvent.click(await screen.findByText('Seleziona tutti i PDF filtrati (18)'));
    const button = screen.getByText('Autorizza PDF (18)') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Motivazione'), { target: { value: 'Prova' } });
    expect(button.disabled).toBe(false);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    try {
      const count = mocks.invoke.mock.calls.length;
      fireEvent.click(button);
      expect(mocks.invoke.mock.calls.length).toBe(count);
      fireEvent.change(screen.getByPlaceholderText(/Titolo, autore/), { target: { value: 'KB-0000' } });
      expect((screen.getByText('Autorizza PDF (0)') as HTMLButtonElement).disabled).toBe(true);
      fireEvent.click(screen.getByText('Seleziona tutti i PDF filtrati (1)'));
      fireEvent.click(screen.getByText('Autorizza PDF (1)'));
      await screen.findByText("Operazione registrata.");
      expect(mocks.invoke).toHaveBeenCalledWith('library', { body: expect.objectContaining({
        action: 'permission', allowed: true, reason: 'Prova', ids: [expect.any(String)],
      }) });
    } finally { confirm.mockRestore(); }
  });
  it('autorizza i PDF filtrati senza selezione manuale, una sola volta per fascicolo', async () => {
    mocks.role = 'ADMIN';
    mocks.invoke.mockResolvedValue({data:{items:[
      ...list, {...item, id:'other', file:'other', available:true}, {...item,id:'bad',version:''}
    ]}});
    render(<LibraryPage />);
    fireEvent.click(screen.getByText('Archivio approfondimenti'));
    await screen.findByText(list[1].title);
    fireEvent.click(screen.getByText('Gestione biblioteca e fonti'));
    fireEvent.click(screen.getByText('Autorizzazioni'));
    const dialog = screen.getByText('Autorizzazione massiva').closest('dialog')!;
    dialog.showModal = () => dialog.setAttribute('open','');
    dialog.close = () => dialog.removeAttribute('open');
    fireEvent.click(await screen.findByText('Autorizzazione massiva (1 PDF)'));
    const submit = screen.getByText('Conferma autorizzazione (1 PDF)') as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Motivazione della diffusione/),{target:{value:'Prova massiva'}});
    fireEvent.click(submit);
    await screen.findByText('Operazione registrata.');
    expect(mocks.invoke).toHaveBeenCalledWith('library',{body:expect.objectContaining({
      action:'permission', allowed:true, reason:'Prova massiva', ids:[item.id], source:false
    })});
  });
  it('salva e pubblica il documento principale direttamente dalla coda', async () => {
    mocks.role = 'ADMIN';
    sessionStorage.setItem('library.open', '{"mode":3}');
    const doc = { ...item, id: 'doc-1', title: 'Documento nuovo', main: true, description: '' };
    let edit = {};
    let published = false;
    mocks.invoke.mockImplementation(async (_name, { body }) => {
      if (body.action === 'edit') {
        published = body.publish === true;
        edit = body.edit;
        return { data: { ok: true } };
      }
      return { data: { items: [{ ...doc, original: doc, edit, visible: published, available: true }] } };
    });
    render(<LibraryPage />);
    const publish = await screen.findByRole('button', { name: 'Salva e pubblica' }) as HTMLButtonElement;
    expect(publish.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Descrizione obbligatoria'), { target: { value: desc } });
    fireEvent.click(publish);
    await screen.findByText('Documento pubblicato.');
    await screen.findByText('Nessun documento disponibile con questa selezione.');
    expect(mocks.invoke).toHaveBeenCalledWith('library', { body: {
      action: 'edit', id: doc.id, edit: { description: desc }, publish: true,
    } });
    expect(mocks.invoke.mock.calls.some(([, { body }]) => body.action === 'sync')).toBe(false);
  });

  it('autorizza un PDF dalla card o in blocco con una motivazione predefinita', async () => {
    mocks.role = 'ADMIN';
    sessionStorage.setItem('library.open', '{"mode":3}');
    const candidates = [
      { ...item, visible: true, available: false },
      { ...item, id: 'separate', file: 'second', title: 'Secondo PDF', visible: true, available: false },
      { ...item, id: 'missing', version: '', title: 'Versione assente', visible: true, available: false },
    ];
    mocks.invoke.mockImplementation(async (_name, { body }) => {
      if (body.action === 'permission') {
        for (const candidate of candidates) if (body.ids.includes(candidate.id)) candidate.available = true;
        return { data: { ok: true } };
      }
      return { data: { items: candidates.map((candidate) => ({ ...candidate })) } };
    });
    render(<LibraryPage />);
    const card = within((await screen.findByText(item.title)).closest('article')!);
    const authorize = card.getByRole('button', { name: 'Autorizza PDF' }) as HTMLButtonElement;
    expect(authorize.disabled).toBe(true);
    expect(card.getByRole('button', { name: 'Anteprima PDF' })).toBeTruthy();
    fireEvent.click(card.getByRole('button', { name: 'Documento pubblico / istituzionale' }));
    fireEvent.click(authorize);
    await screen.findByText('Operazione registrata.');
    expect(mocks.invoke).toHaveBeenCalledWith('library', { body: expect.objectContaining({
      action: 'permission', allowed: true, reason: 'Documento pubblico / istituzionale',
      versions: { [item.id]: version }, ids: [item.id],
    }) });
    const dialog = screen.getByText('Autorizzazione massiva').closest('dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    fireEvent.click(await screen.findByText('Autorizza tutti i filtrati (1 PDF)'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Materiale sindacale FP CGIL' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Conferma autorizzazione (1 PDF)' }));
    await screen.findByText('Operazione registrata.');
    expect(mocks.invoke).toHaveBeenCalledWith('library', { body: expect.objectContaining({
      action: 'permission', allowed: true, reason: 'Materiale sindacale FP CGIL', ids: ['separate'],
    }) });
    expect(screen.queryByText('Versione assente')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Diagnostica fonti' }));
    expect(screen.getByText(/Versione assente/)).toBeTruthy();
  });
  it('blocca la navigazione forzata verso la wiki e le azioni sui PDF', async () => {
    sessionStorage.setItem('library.open', '{"mode":4}');
    render(<LibraryPage />);
    expect(screen.queryByText(/Wiki/)).toBeNull();
    fireEvent.click(screen.getByText('Archivio approfondimenti'));
    await screen.findByText(item.title);
    expect(screen.queryByText('Scarica PDF completo')).toBeNull();
    expect(screen.queryByText('Gestione biblioteca e fonti')).toBeNull();
    expect(screen.queryByText(/Autorizzazione massiva/)).toBeNull();
  });
  it('offre cinque voci dimostrative solo agli amministratori', async () => {
    mocks.role = 'ADMIN';
    render(<LibraryPage />);
    fireEvent.click(screen.getByText('Wiki · Anteprima'));
    fireEvent.click(screen.getByText('Indennità di turno'));
    await screen.findByText(item.title);
    expect(screen.getByText(/Prototipo riservato/)).toBeTruthy();
  });
  it('collega i risultati della ricerca unificata alle schede', async () => {
    render(<LibraryLinks query="turno" />);
    fireEvent.click(await screen.findByText(item.title));
    expect(mocks.dispatch).toHaveBeenCalledWith({ type: 'SET_ACTIVE_TAB', payload: 'biblioteca' });
  });
});
describe('Integrazione Drive in sola lettura', () => {
  it('ricostruisce una scheda e riusa i corpus invariati senza rileggere il testo', async () => {
    configure({
      folder: 'folder_test_demo_001',
      sheet_index: 'index',
      register_id: 'register',
      corpus: 'corpus_di_prova_2027',
    });
    const sheet = (data: Record<string, string>[]) => ({
      values: [Object.keys(data[0]), ...data.map((r) => Object.values(r))],
    });
    let exports = 0;
    const read = async (url: string) => {
      let data: unknown;
      if (url.includes('INGESTION_LOG')) data = sheet(log);
      else if (url.includes('SOURCE_UNITS')) data = sheet(units);
      else if (url.includes('spreadsheets')) data = sheet(index);
      else if (url.includes('/export?')) {
        exports++;
        return new Response(
          url.includes('/6/export') ? 'KB_ID: KB-0000\nSintesi automatica — non è fonte\n' + desc : '',
        );
      } else
        data = {
          files: Array.from({ length: 17 }, (_, i) => ({
            id: String(i + 1),
            mimeType: 'application/vnd.google-apps.document',
            modifiedTime: '2026',
            name: 'KB_' + String(i + 1).padStart(2, '0') + '_demo',
          })),
        };
      return Response.json(data);
    };
    const first = await archive(read);
    expect(first.items[0].description).toBe(desc);
    expect(first.unmatched.length).toBe(5);
    expect((await archive(read, first.cache)).items).toEqual(first.items);
    expect(exports).toBe(17);
  });
  it('interrompe la pubblicazione su elenco Drive parziale', async () => {
    await expect(
      principal(async (url) =>
        Response.json(
          url.includes('fields=id,')
            ? { mimeType: 'application/vnd.google-apps.folder' }
            : { incompleteSearch: true, files: [] },
        ),
      ),
    ).rejects.toThrow('incompleto');
  });
});
