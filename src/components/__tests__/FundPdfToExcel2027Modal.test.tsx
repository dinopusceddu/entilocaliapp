import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import normative from '../../../public/normativa.json';
import type { NormativeData } from '../../domain';
import { createEmptyFundData } from '../../domain/emptyFund';
import { FundPdfToExcel2027Modal } from '../FundPdfToExcel2027Modal';

const norme = normative as NormativeData;

beforeEach(() => {
  cleanup();
});

describe('FundPdfToExcel2027Modal — flusso multi-PDF, scansioni e importazione', () => {
  it('richiede conferma esplicita quando rileva un PDF scansionato prima di chiamare l’AI', async () => {
    const mockParsePdf = vi.fn().mockResolvedValue({
      documents: [
        {
          fileName: 'scansione_determina.pdf',
          sizeBytes: 450_000,
          pageCount: 3,
          extractedChars: 12,
          avgCharsPerPage: 4,
          isLikelyScanned: true,
          pages: [{ pageNumber: 1, text: '' }],
          base64Data: 'AAAA',
        },
      ],
      totalPages: 3,
      totalChars: 12,
      scannedFiles: ['scansione_determina.pdf'],
      requiresVisualConfirmation: true,
      visualBytesTotal: 450_000,
      warnings: [],
    });
    const mockExtract = vi.fn();

    render(
      <FundPdfToExcel2027Modal
        isOpen
        onClose={vi.fn()}
        fundData={createEmptyFundData(2027)}
        normativeData={norme}
        entityName="Comune Test"
        onApplyDirectImport={vi.fn()}
        parsePdfFn={mockParsePdf}
        extractFn={mockExtract}
      />
    );

    const fileInput = screen.getByLabelText(/Seleziona uno o più file PDF/i);
    const pdfFile = new File(['%PDF-1.4'], 'scansione_determina.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    await waitFor(() => {
      expect(
        screen.getByText(/Rilevati PDF scansionati o privi di testo selezionabile/i)
      ).toBeInTheDocument();
    });

    const analyzeBtn = screen.getByRole('button', { name: /Analizza PDF con AI/i });
    expect(analyzeBtn).toBeDisabled();

    // L'utente conferma esplicitamente il fallback multimodale
    const confirmCheckbox = screen.getByRole('checkbox', {
      name: /Confermo l’invio dei PDF scansionati in modalità visiva AI/i,
    });
    fireEvent.click(confirmCheckbox);
    expect(analyzeBtn).not.toBeDisabled();
    expect(mockExtract).not.toHaveBeenCalled();
  });

  it('permette revisione, modifica inline e importazione diretta nella pratica 2027', async () => {
    const baseData = createEmptyFundData(2027);
    baseData.annualData.denominazioneEnte = 'Comune Test';

    const mockParsePdf = vi.fn().mockResolvedValue({
      documents: [
        {
          fileName: 'determina_2027.pdf',
          sizeBytes: 120_000,
          pageCount: 2,
          extractedChars: 3500,
          avgCharsPerPage: 1750,
          isLikelyScanned: false,
          pages: [{ pageNumber: 1, text: 'Parte stabile 2026 € 100.000,00' }],
        },
      ],
      totalPages: 2,
      totalChars: 3500,
      scannedFiles: [],
      requiresVisualConfirmation: false,
      visualBytesTotal: 0,
      warnings: [],
    });

    const mockExtract = vi.fn().mockResolvedValue({
      summary: 'Determina n. 42/2027 · Comune Test',
      scalars: [
        {
          id: 'scalar-0',
          sheet: 'Parte stabile 2026',
          path: 'annualData.aperturaFondo2027.stableAmount',
          value: '100000',
          confidence: 'alta',
          sourceFile: 'determina_2027.pdf',
          page: 1,
          quote: 'Parte stabile certificata 2026 pari a € 100.000,00',
          rationale: 'Importo consolidato 2026',
        },
      ],
      tableRows: [],
      ambiguities: ['Verificare se esiste scorporo art. 60'],
      modelUsed: 'gemini-3.8-flash',
      visualModeUsed: false,
    });

    const onApplyDirectImport = vi.fn();

    render(
      <FundPdfToExcel2027Modal
        isOpen
        onClose={vi.fn()}
        fundData={baseData}
        normativeData={norme}
        entityName="Comune Test"
        onApplyDirectImport={onApplyDirectImport}
        parsePdfFn={mockParsePdf}
        extractFn={mockExtract}
      />
    );

    const fileInput = screen.getByLabelText(/Seleziona uno o più file PDF/i);
    const pdfFile = new File(['%PDF-1.4'], 'determina_2027.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    await waitFor(() => {
      expect(screen.getByText('Testo digitale')).toBeInTheDocument();
    });

    const mode = screen.getByLabelText(/Analisi AI · Gemini 3.8 Flash/i);
    expect(mode).toHaveValue('flash');
    fireEvent.change(mode, { target: { value: 'pro' } });
    fireEvent.click(screen.getByRole('button', { name: /Analizza PDF con AI/i }));

    await waitFor(() => {
      expect(screen.getByText(/Determina n\. 42\/2027/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Verificare se esiste scorporo art\. 60/i)).toBeInTheDocument();

    expect(mockExtract.mock.calls[0][0].model).toBe('pro');
    // Modifica inline dell'importo prima di importare
    const valueInput = screen.getByLabelText(/^Valore .*Parte stabile netta del Fondo 2026/i);
    fireEvent.change(valueInput, { target: { value: '105000' } });

    fireEvent.click(screen.getByRole('button', { name: /Importa nella pratica/i }));

    await waitFor(() => {
      expect(onApplyDirectImport).toHaveBeenCalledTimes(1);
    });

    const [importResult, sourceLabel] = onApplyDirectImport.mock.calls[0];
    expect(sourceLabel).toContain('determina_2027.pdf');
    expect(importResult.data.annualData.aperturaFondo2027.stableAmount).toBe(105000);
  });

  it('mostra nella schermata di caricamento il consiglio sulla Relazione tecnico-finanziaria RGS n. 25/2012 e sugli atti comunali da allegare', () => {
    render(
      <FundPdfToExcel2027Modal
        isOpen
        onClose={vi.fn()}
        fundData={createEmptyFundData(2027)}
        normativeData={norme}
        entityName="Comune Test"
        onApplyDirectImport={vi.fn()}
      />
    );

    const hint = screen.getByTestId('pdf-recommended-acts');
    expect(hint).toHaveTextContent(/Relazione tecnico-finanziaria \(schema Circolare RGS n\. 25\/2012\)/i);
    expect(hint).toHaveTextContent(/Amministrazione Trasparente → Personale → Contrattazione integrativa/i);
  });

  it('segnala le pagine con tabelle-immagine nei PDF ibridi e supporta il toggle Forza lettura visiva AI', async () => {
    const mockParsePdf = vi.fn().mockResolvedValue({
      documents: [
        {
          fileName: 'relazione_tf_2026.pdf',
          sizeBytes: 320_000,
          pageCount: 5,
          extractedChars: 2400,
          avgCharsPerPage: 480,
          isLikelyScanned: false,
          visualPages: [2],
          pages: [{ pageNumber: 1, text: 'Relazione' }, { pageNumber: 2, text: 'Modulo 1' }],
          base64Data: 'BBBB',
        },
      ],
      totalPages: 5,
      totalChars: 2400,
      scannedFiles: ['relazione_tf_2026.pdf'],
      requiresVisualConfirmation: true,
      visualBytesTotal: 320_000,
      warnings: [],
    });
    const mockExtract = vi.fn().mockResolvedValue({
      summary: 'Estratto completo',
      scalars: [],
      tableRows: [],
      ambiguities: [],
      modelUsed: 'gemini-3.8-flash',
      visualModeUsed: true,
    });

    render(
      <FundPdfToExcel2027Modal
        isOpen
        onClose={vi.fn()}
        fundData={createEmptyFundData(2027)}
        normativeData={norme}
        entityName="Comune di Cantello"
        onApplyDirectImport={vi.fn()}
        parsePdfFn={mockParsePdf}
        extractFn={mockExtract}
      />
    );

    const fileInput = screen.getByLabelText(/Seleziona uno o più file PDF/i);
    const pdfFile = new File(['%PDF-1.4'], 'relazione_tf_2026.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    await waitFor(() => {
      expect(screen.getByText('Tabelle/immagini (pag. 2)')).toBeInTheDocument();
    });

    // Attiva Forza lettura visiva AI -> riparsa con { forceVisual: true } e sblocca subito l'analisi
    const forceToggle = screen.getByRole('checkbox', {
      name: /Forza lettura visiva AI su tutti i PDF/i,
    });
    fireEvent.click(forceToggle);

    await waitFor(() => {
      expect(mockParsePdf).toHaveBeenLastCalledWith([pdfFile], { forceVisual: true });
    });

    fireEvent.click(screen.getByRole('button', { name: /Analizza PDF con AI/i }));

    await waitFor(() => {
      expect(mockExtract).toHaveBeenCalledWith(
        expect.objectContaining({ allowVisualFallback: true })
      );
    });
  });

  it('supporta la modalità descrizione libera con guida, esempi rapidi, contesto ente e importazione nella pratica', async () => {
    const baseData = createEmptyFundData(2027);
    baseData.annualData.denominazioneEnte = 'Comune di Bergamo';
    baseData.annualData.hasDirigenza = false;
    baseData.annualData.numeroAbitanti = 4800;

    const mockExtractDesc = vi.fn().mockResolvedValue({
      summary: 'Riconosciute 2 voci dalla descrizione per Comune di Bergamo.',
      scalars: [
        {
          id: 'scalar-0',
          sheet: 'Parte stabile 2026',
          path: 'annualData.aperturaFondo2027.stableAmount',
          value: '145000',
          confidence: 'alta',
          sourceFile: 'Descrizione inserita',
          quote: 'stabile 2026 pari a 145 mila euro',
          rationale: 'Parte stabile netta 2026 consolidata',
        },
      ],
      tableRows: [],
      ambiguities: [],
      modelUsed: 'gemini-3.8-flash',
      visualModeUsed: false,
    });
    const onApplyDirectImport = vi.fn();

    render(
      <FundPdfToExcel2027Modal
        isOpen
        initialMode="description"
        onClose={vi.fn()}
        fundData={baseData}
        normativeData={norme}
        entityName="Comune di Bergamo"
        onApplyDirectImport={onApplyDirectImport}
        extractDescriptionFn={mockExtractDesc}
      />
    );

    expect(screen.getByTestId('description-usage-guide')).toHaveTextContent(
      /Come compilare i dati descrivendo le voci a parole tue/i
    );

    const textarea = screen.getByLabelText(/Descrizione delle voci del Fondo da inserire/i);
    fireEvent.change(textarea, {
      target: { value: 'stabile 2026 pari a 145 mila euro' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Riconosci voci con AI/i }));

    await waitFor(() => {
      expect(mockExtractDesc).toHaveBeenCalledWith(
        expect.objectContaining({
          entityName: 'Comune di Bergamo',
          descriptionText: 'stabile 2026 pari a 145 mila euro',
          entityContext: expect.objectContaining({
            isEnteConDirigenza: false,
            numeroAbitanti: 4800,
          }),
        })
      );
    });

    await waitFor(() => {
      expect(screen.getByText(/Riconosciute 2 voci dalla descrizione/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Riscontro dalla descrizione')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Importa nella pratica/i }));

    await waitFor(() => {
      expect(onApplyDirectImport).toHaveBeenCalledTimes(1);
    });

    const [importResult, sourceLabel] = onApplyDirectImport.mock.calls[0];
    expect(sourceLabel).toBe('Da descrizione testuale (AI)');
    expect(importResult.data.annualData.aperturaFondo2027.stableAmount).toBe(145000);
  });

  it('consente di passare dalla modalità PDF alla modalità descrizione e inserire un esempio rapido', () => {
    render(
      <FundPdfToExcel2027Modal
        isOpen
        onClose={vi.fn()}
        fundData={createEmptyFundData(2027)}
        normativeData={norme}
        entityName="Comune Test"
        onApplyDirectImport={vi.fn()}
      />
    );

    expect(screen.getByTestId('pdf-recommended-acts')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Da descrizione testuale \(AI\)/i }));

    expect(screen.getByTestId('description-usage-guide')).toBeInTheDocument();
    const exampleBtn = screen.getByRole('button', { name: /\+ Base 2026 e limite 2016/i });
    fireEvent.click(exampleBtn);

    const textarea = screen.getByLabelText(
      /Descrizione delle voci del Fondo da inserire/i
    ) as HTMLTextAreaElement;
    expect(textarea.value).toContain('Parte stabile certificata 2026');
  });
});
