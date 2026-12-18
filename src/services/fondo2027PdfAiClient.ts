import type { NormativeData } from '../domain';
import {
  PdfExtractionResponseSchema,
  type PdfExtractionModel,
  type PdfExtractionResponse,
  type PdfScalarProposal,
  type PdfTableRowProposal,
} from '../schemas/fondo2027PdfExtractionSchemas';
import { buildFieldIndex, buildPdfExtractionCatalog } from './fondo2027PdfCatalog';
import type { ExtractedPdfDocument } from './pdfTextTableExtractor';
import { supabase } from './supabase';

export interface ExtractFondo2027Params {
  entityName: string;
  normativeData: NormativeData;
  documents: ExtractedPdfDocument[];
  model: PdfExtractionModel;
  includeAdvancedSheets?: boolean;
  allowVisualFallback: boolean;
  userNotes?: string;
}

export interface ExtractFondo2027EntityContext {
  tipologiaEnte?: string;
  isEnteConDirigenza?: boolean;
  numeroAbitanti?: number;
}

export interface ExtractFondo2027FromDescriptionParams {
  entityName: string;
  entityContext?: ExtractFondo2027EntityContext;
  normativeData: NormativeData;
  descriptionText: string;
  model: PdfExtractionModel;
  includeAdvancedSheets?: boolean;
  userNotes?: string;
}

export interface ExtractFondo2027Result extends PdfExtractionResponse {
  modelUsed: string;
  visualModeUsed: boolean;
}

const FORBIDDEN_EMPTY_MARKER = '#SVUOTA';

export function sanitizeAndFilterExtractionResponse(
  raw: unknown,
  normativeData: NormativeData
): PdfExtractionResponse {
  const parsed = PdfExtractionResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      'La risposta del modello AI non rispetta il formato JSON strutturato atteso.'
    );
  }

  const index = buildFieldIndex(normativeData);
  const ambiguities = [...parsed.data.ambiguities];

  const scalars: PdfScalarProposal[] = [];
  parsed.data.scalars.forEach((item, idx) => {
    const valStr = String(item.value).trim();
    if (!valStr || valStr.toUpperCase() === FORBIDDEN_EMPTY_MARKER) {
      ambiguities.push(
        `Proposta scartata per «${item.path}»: valore non ammesso (${valStr || 'vuoto'}).`
      );
      return;
    }

    const match = index.scalarByPath.get(item.path);
    if (!match) {
      ambiguities.push(
        `Campo «${item.path}» proposto dall’AI non presente nel catalogo Excel 2027 ed è stato ignorato.`
      );
      return;
    }

    scalars.push({
      ...item,
      id: item.id || `scalar-${idx}`,
      sheet: match.sheet,
    });
  });

  const tableRows: PdfTableRowProposal[] = [];
  parsed.data.tableRows.forEach((row, idx) => {
    const tableMatch = index.tableByPath.get(row.tablePath);
    if (!tableMatch) {
      ambiguities.push(
        `Tabella «${row.tablePath}» proposta dall’AI non presente nel catalogo Excel 2027 ed è stata ignorata.`
      );
      return;
    }

    const filteredValues: Record<string, string | number | boolean> = {};
    for (const [colPath, cellValue] of Object.entries(row.valuesByPath)) {
      const colStr = String(cellValue).trim();
      if (!colStr || colStr.toUpperCase() === FORBIDDEN_EMPTY_MARKER) continue;
      const colMatch = tableMatch.columnByPath.get(colPath);
      if (!colMatch) continue;
      filteredValues[colMatch.path] = cellValue;
    }

    if (Object.keys(filteredValues).length === 0) return;

    tableRows.push({
      ...row,
      id: row.id || `row-${idx}`,
      sheet: tableMatch.sheet,
      valuesByPath: filteredValues,
    });
  });

  return {
    summary: parsed.data.summary,
    scalars,
    tableRows,
    ambiguities: [...new Set(ambiguities)],
  };
}

export async function extractEdgeFunctionErrorMessage(
  error: { message?: string; context?: unknown } | null | undefined,
  fallback = 'Servizio di estrazione PDF non disponibile. Riprova.'
): Promise<string> {
  if (!error) return fallback;
  const ctx = error.context;
  if (ctx && typeof ctx === 'object' && 'status' in ctx) {
    const res = ctx as Response;
    const status = typeof res.status === 'number' ? res.status : undefined;
    try {
      const cloned = typeof res.clone === 'function' ? res.clone() : res;
      const bodyText = await cloned.text();
      if (bodyText) {
        try {
          const parsed = JSON.parse(bodyText) as { error?: unknown; message?: unknown };
          const msg =
            typeof parsed.error === 'string' && parsed.error.trim()
              ? parsed.error.trim()
              : typeof parsed.message === 'string' && parsed.message.trim()
                ? parsed.message.trim()
                : undefined;
          if (msg) return status ? `${msg} (HTTP ${status})` : msg;
        } catch {
          const snippet = bodyText.trim().slice(0, 200);
          if (snippet) return status ? `${snippet} (HTTP ${status})` : snippet;
        }
      }
    } catch {
      // ignore body read error and fall back below
    }
    if (status) {
      return `${error.message || fallback} (HTTP ${status})`;
    }
  }
  return error.message || fallback;
}

export async function extractFondo2027FromPdfs(
  params: ExtractFondo2027Params
): Promise<ExtractFondo2027Result> {
  const catalog = buildPdfExtractionCatalog(params.normativeData, {
    includeAdvancedSheets: params.includeAdvancedSheets,
  });

  const docsPayload = params.documents.map((d) => ({
    fileName: d.fileName,
    pages: d.pages,
    isLikelyScanned: d.isLikelyScanned,
    ...(params.allowVisualFallback && d.base64Data
      ? { base64Data: d.base64Data }
      : {}),
  }));

  const { data, error } = await supabase.functions.invoke('extract-fondo-2027', {
    body: {
      entityName: params.entityName,
      model: params.model,
      userNotes: params.userNotes,
      allowVisualFallback: params.allowVisualFallback,
      catalog,
      documents: docsPayload,
    },
  });

  if (error) {
    throw new Error(await extractEdgeFunctionErrorMessage(error));
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String((data as { error: unknown }).error));
  }

  const clean = sanitizeAndFilterExtractionResponse(data, params.normativeData);

  return {
    ...clean,
    modelUsed:
      typeof (data as { modelUsed?: unknown })?.modelUsed === 'string'
        ? (data as { modelUsed: string }).modelUsed
        : params.model,
    visualModeUsed: Boolean((data as { visualModeUsed?: unknown })?.visualModeUsed),
  };
}

export async function extractFondo2027FromDescription(
  params: ExtractFondo2027FromDescriptionParams
): Promise<ExtractFondo2027Result> {
  const catalog = buildPdfExtractionCatalog(params.normativeData, {
    includeAdvancedSheets: params.includeAdvancedSheets,
  });

  const { data, error } = await supabase.functions.invoke('extract-fondo-2027', {
    body: {
      inputMode: 'description',
      entityName: params.entityName,
      entityContext: params.entityContext,
      descriptionText: params.descriptionText,
      model: params.model,
      userNotes: params.userNotes,
      catalog,
    },
  });

  if (error) {
    throw new Error(
      await extractEdgeFunctionErrorMessage(
        error,
        'Servizio di interpretazione AI non disponibile. Riprova.'
      )
    );
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String((data as { error: unknown }).error));
  }

  const clean = sanitizeAndFilterExtractionResponse(data, params.normativeData);

  return {
    ...clean,
    modelUsed:
      typeof (data as { modelUsed?: unknown })?.modelUsed === 'string'
        ? (data as { modelUsed: string }).modelUsed
        : params.model,
    visualModeUsed: false,
  };
}
