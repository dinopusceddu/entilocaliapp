export const PDF_MAX_FILES = 5;
export const PDF_MAX_TOTAL_BYTES = 12 * 1024 * 1024;
export const PDF_MAX_VISUAL_BYTES = 4 * 1024 * 1024;
export const PDF_MAX_TOTAL_PAGES = 80;
export const PDF_MAX_TOTAL_CHARS = 150_000;
export const SCANNED_AVG_CHARS_PER_PAGE = 80;
export const SPARSE_IMAGE_PAGE_MAX_CHARS = 280;

export function detectVisualPage(params: {
  pageNumber: number;
  textLength: number;
  hasImage: boolean;
}): boolean {
  const { pageNumber, textLength, hasImage } = params;
  if (textLength < SCANNED_AVG_CHARS_PER_PAGE) return true;
  if (hasImage && textLength < SPARSE_IMAGE_PAGE_MAX_CHARS && (pageNumber > 1 || textLength < 140)) {
    return true;
  }
  return false;
}

export interface PdfTextItemLike {
  str: string;
  transform?: number[];
  width?: number;
}

export interface ExtractedPdfPage {
  pageNumber: number;
  text: string;
}

export interface ExtractedPdfDocument {
  fileName: string;
  sizeBytes: number;
  pageCount: number;
  extractedChars: number;
  avgCharsPerPage: number;
  isLikelyScanned: boolean;
  visualPages?: number[];
  pages: ExtractedPdfPage[];
  base64Data?: string;
  visualTooLarge?: boolean;
}

export interface ExtractedPdfBatch {
  documents: ExtractedPdfDocument[];
  totalPages: number;
  totalChars: number;
  scannedFiles: string[];
  requiresVisualConfirmation: boolean;
  visualBytesTotal: number;
  warnings: string[];
}

/**
 * Ricostruisce le righe di una pagina PDF preservando la struttura tabellare:
 * raggruppa gli elementi testuali con coordinata Y entro 3 pt e li ordina per X crescente,
 * inserendo un separatore di colonna ` | ` quando la distanza orizzontale è ampia.
 */
export function reconstructPageLines(items: PdfTextItemLike[]): string {
  type PositionedItem = { x: number; y: number; width: number; str: string };

  const clean: PositionedItem[] = [];
  for (const item of items) {
    const str = item.str ?? '';
    if (!str || !str.trim()) continue;
    const x = Array.isArray(item.transform) && typeof item.transform[4] === 'number' ? item.transform[4] : 0;
    const y = Array.isArray(item.transform) && typeof item.transform[5] === 'number' ? item.transform[5] : 0;
    const width = typeof item.width === 'number' ? item.width : 0;
    clean.push({ x, y, width, str: str.replace(/\s+/g, ' ').trim() });
  }

  if (clean.length === 0) return '';

  // Ordine dall'alto verso il basso (Y decrescente in PDF) e poi da sinistra a destra (X crescente)
  clean.sort((a, b) => {
    if (Math.abs(a.y - b.y) > 3) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: PositionedItem[][] = [];
  for (const item of clean) {
    const lastRow = rows[rows.length - 1];
    if (!lastRow || Math.abs(lastRow[0].y - item.y) > 3) {
      rows.push([item]);
    } else {
      lastRow.push(item);
    }
  }

  const lines: string[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let line = row[0].str;
    for (let i = 1; i < row.length; i++) {
      const prev = row[i - 1];
      const curr = row[i];
      const prevRight = prev.x + (prev.width > 0 ? prev.width : prev.str.length * 4.5);
      const gap = curr.x - prevRight;
      line += gap > 14 ? ` | ${curr.str}` : ` ${curr.str}`;
    }
    lines.push(line.trim());
  }

  return lines.join('\n');
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

export async function extractPdfDocuments(
  files: File[],
  options?: { forceVisual?: boolean }
): Promise<ExtractedPdfBatch> {
  if (files.length === 0) {
    throw new Error('Seleziona almeno un file PDF da analizzare.');
  }
  if (files.length > PDF_MAX_FILES) {
    throw new Error(`Puoi caricare al massimo ${PDF_MAX_FILES} file PDF per volta.`);
  }

  let totalBytes = 0;
  for (const file of files) {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      throw new Error(`Il file «${file.name}» non è un PDF valido.`);
    }
    totalBytes += file.size;
  }
  if (totalBytes > PDF_MAX_TOTAL_BYTES) {
    throw new Error('La dimensione complessiva dei PDF supera il limite di 12 MB.');
  }

  const pdfjs = await import('pdfjs-dist');
  const workerMod = await import('pdfjs-dist/build/pdf.worker.min.js?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;

  const documents: ExtractedPdfDocument[] = [];
  const scannedFiles: string[] = [];
  const warnings: string[] = [];
  let totalPages = 0;
  let totalChars = 0;
  let visualBytesTotal = 0;

  for (const file of files) {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const loadingTask = pdfjs.getDocument({ data: bytes.slice() });
    const pdfDoc = await loadingTask.promise;

    const pageCount = pdfDoc.numPages;
    totalPages += pageCount;
    if (totalPages > PDF_MAX_TOTAL_PAGES) {
      throw new Error(
        `I PDF selezionati superano complessivamente le ${PDF_MAX_TOTAL_PAGES} pagine massime consentite.`
      );
    }

    const pages: ExtractedPdfPage[] = [];
    const visualPages: number[] = [];
    let docChars = 0;

    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
      const page = await pdfDoc.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = reconstructPageLines(content.items as PdfTextItemLike[]);
      docChars += text.length;
      pages.push({ pageNumber, text });

      let hasImage = false;
      try {
        const opList = await page.getOperatorList();
        const ops = pdfjs.OPS as Record<string, number>;
        const imageOps = new Set(
          [ops.paintImageXObject, ops.paintInlineImageXObject, ops.paintJpegXObject].filter(
            (v): v is number => typeof v === 'number'
          )
        );
        hasImage = Array.isArray(opList?.fnArray) && opList.fnArray.some((fn: number) => imageOps.has(fn));
      } catch {
        hasImage = false;
      }

      if (detectVisualPage({ pageNumber, textLength: text.length, hasImage })) {
        visualPages.push(pageNumber);
      }
    }

    totalChars += docChars;
    const avgCharsPerPage = pageCount > 0 ? Math.round(docChars / pageCount) : 0;
    const isLikelyScanned = pageCount > 0 && avgCharsPerPage < SCANNED_AVG_CHARS_PER_PAGE;
    const hasVisualContent = isLikelyScanned || visualPages.length > 0;

    if (hasVisualContent) {
      scannedFiles.push(file.name);
    }

    const needsVisual = hasVisualContent || Boolean(options?.forceVisual);
    let base64Data: string | undefined;
    let visualTooLarge = false;

    if (needsVisual) {
      if (visualBytesTotal + file.size <= PDF_MAX_VISUAL_BYTES) {
        base64Data = uint8ArrayToBase64(bytes);
        visualBytesTotal += file.size;
      } else {
        visualTooLarge = true;
        warnings.push(
          `Il file «${file.name}» supera il limite di 4 MB per l'invio visivo multimodale; verrà inviato solo il testo eventualmente estratto.`
        );
      }
    }

    documents.push({
      fileName: file.name,
      sizeBytes: file.size,
      pageCount,
      extractedChars: docChars,
      avgCharsPerPage,
      isLikelyScanned,
      ...(visualPages.length > 0 ? { visualPages } : {}),
      pages,
      base64Data,
      visualTooLarge,
    });
  }

  if (totalChars > PDF_MAX_TOTAL_CHARS) {
    warnings.push(
      `Testo estratto molto lungo (${totalChars.toLocaleString('it-IT')} caratteri): verrà troncato ai primi ${PDF_MAX_TOTAL_CHARS.toLocaleString('it-IT')} caratteri.`
    );
    let remaining = PDF_MAX_TOTAL_CHARS;
    for (const doc of documents) {
      for (const page of doc.pages) {
        if (remaining <= 0) {
          page.text = '';
        } else if (page.text.length > remaining) {
          page.text = page.text.slice(0, remaining);
          remaining = 0;
        } else {
          remaining -= page.text.length;
        }
      }
    }
    totalChars = PDF_MAX_TOTAL_CHARS;
  }

  const requiresVisualConfirmation = scannedFiles.length > 0;

  return {
    documents,
    totalPages,
    totalChars,
    scannedFiles,
    requiresVisualConfirmation,
    visualBytesTotal,
    warnings,
  };
}
