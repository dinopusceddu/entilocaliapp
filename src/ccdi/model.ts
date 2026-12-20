import { z } from 'zod';

const answers = z.record(z.string(), z.string());
export const documentSchema = z.object({
  title: z.string(), entity: z.string(), period: z.string(), edition: z.enum(['breve','lunga']),
  stage: z.enum(['Bozza','Ipotesi','Definitivo']), annual: z.boolean(),
  opening: z.array(z.string()), articles: z.array(z.object({title:z.string(), lines:z.array(z.string()), source:z.number().optional(), positions:z.array(z.number()).optional()})),
  annex: z.array(z.object({title:z.string(), rows:z.array(z.array(z.string()))})),
  original:z.object({
    paragraphs:z.array(z.string()), tables:z.array(z.array(z.array(z.string()))),
    names:z.array(z.array(z.string())), place:z.string(), day:z.string(), hour:z.string(),
    authorization:z.string(), authorized:z.string(), silent:z.boolean()
  }).optional(),
  signatures: z.array(z.string()), filename: z.string()
});
const draft = z.object({
  answers,
  history:z.array(z.object({date:z.string(), version:z.string(), answers, document:documentSchema}))
});
export const ccdiSchema = z.object({
  active:z.enum(['triennale','annuale']),
  triennale:draft.optional(), annuale:draft.optional()
});
export type Contract = z.infer<typeof documentSchema>;
// Supabase JSONB can reorder object keys. Preserve the order of articles and rows.
export function sameContract(a:Contract,b:Contract){
  return JSON.stringify(documentSchema.parse(a))===JSON.stringify(documentSchema.parse(b));
}
export type Phase = Contract['stage'];
export type Archive = z.infer<typeof ccdiSchema>;
export type Answers = Record<string,string>;
export interface Question {
  inline?:string; article?:number; position?:number; choices?:string[]; key:string; label:string; options?:string[]; type?:string; hint?:string; optional?:boolean
}
