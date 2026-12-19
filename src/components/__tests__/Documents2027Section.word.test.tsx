import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { createEmptyFundData } from '../../domain/emptyFund';
import { presentFundDossier2027 } from '../../presenters/fundDocuments2027';
import { buildRelazioneIllustrativa2027 } from '../../services/documents/relazioneIllustrativa2027';
import { Documents2027Section } from '../Documents2027Section';

vi.mock('../../contexts/AppContext', () => ({
  useAppContext: () => ({ state: { hydratedSnapshotKey: 'demo:2027' }, setScopeAndTab: vi.fn() }),
}));

describe('Bozza Word RGS', () => {
  it('avvia la generazione della relazione Word dalla sezione Documenti con una pratica incompleta', async () => {
    const fund = createEmptyFundData(2027, 'Comune di Test');
    const template = readFileSync('src/services/templates/relazioneIllustrativa2027.docx');
    const data = template.buffer.slice(template.byteOffset, template.byteOffset + template.byteLength) as ArrayBuffer;
    let xml: string | undefined;
    const download = vi.fn(async () => {
      const blob = await buildRelazioneIllustrativa2027(fund, null, 'Comune di Test', data);
      const bytes = typeof blob.arrayBuffer === 'function' ? await blob.arrayBuffer() : await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = reject;
        reader.readAsArrayBuffer(blob);
      });
      const zip = await JSZip.loadAsync(new Uint8Array(bytes));
      xml = await zip.file('word/document.xml')!.async('string');
    });
    render(<Documents2027Section dossier={presentFundDossier2027(fund, null, 'Comune di Test')} download={download} />);
    fireEvent.click(screen.getByRole('button', { name: 'Scarica bozza di relazione illustrativa e tecnico-finanziaria (Word)' }));
    expect(download).toHaveBeenCalledWith('RELAZIONE_BOZZA', 'docx');
    await waitFor(() => expect(xml).toContain('BOZZA DA COMPLETARE'));
    expect(xml).toContain('Modulo IV');
    expect(xml).toContain('Comune di Test');
    expect(xml).toContain('[DA ACQUISIRE]');
    expect(xml).not.toMatch(/{{[A-Z0-9_]+}}/);
  });
});
