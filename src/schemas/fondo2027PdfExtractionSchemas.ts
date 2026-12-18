import { z } from 'zod';

export const PdfConfidenceSchema = z.enum(['alta', 'media', 'bassa']);
export const PdfExtractionModelSchema = z.enum(['flash', 'pro']);

export const PdfScalarProposalSchema = z.object({
  id: z.string().optional(),
  sheet: z.string().min(1),
  path: z.string().min(1),
  value: z.union([z.string(), z.number(), z.boolean()]),
  confidence: PdfConfidenceSchema,
  sourceFile: z.string().min(1),
  page: z.number().int().positive().optional(),
  quote: z.string().min(1),
  rationale: z.string().min(1),
});

export const PdfTableRowProposalSchema = z.object({
  id: z.string().optional(),
  sheet: z.string().min(1),
  tablePath: z.string().min(1),
  valuesByPath: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  confidence: PdfConfidenceSchema,
  sourceFile: z.string().min(1),
  page: z.number().int().positive().optional(),
  quote: z.string().min(1),
  rationale: z.string().min(1),
});

export const PdfExtractionResponseSchema = z.object({
  summary: z.string(),
  scalars: z.array(PdfScalarProposalSchema).default([]),
  tableRows: z.array(PdfTableRowProposalSchema).default([]),
  ambiguities: z.array(z.string()).default([]),
});

export type PdfConfidence = z.infer<typeof PdfConfidenceSchema>;
export type PdfExtractionModel = z.infer<typeof PdfExtractionModelSchema>;
export type PdfScalarProposal = z.infer<typeof PdfScalarProposalSchema>;
export type PdfTableRowProposal = z.infer<typeof PdfTableRowProposalSchema>;
export type PdfExtractionResponse = z.infer<typeof PdfExtractionResponseSchema>;
