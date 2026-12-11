export const variableTitles = {
  a: 'Stanziamento autonomo di bilancio',
  b: 'Incremento fino allo 0,22% · monte salari 2018',
  c: 'Incremento fino allo 0,22% · monte salari 2021',
  d: 'Economie dello straordinario accertate',
  e: 'Trattamenti previsti e finanziati da disposizioni di legge',
  f: 'Personale a tempo determinato finanziato da terzi',
  messi: 'Rimborsi per notifiche destinati ai messi',
  gioco: 'Trattamento accessorio del personale delle case da gioco',
  regione: 'Risorsa pregressa regionale non consolidata',
} as const;

export type VariableKind = Exclude<keyof typeof variableTitles, 'b' | 'c' | 'd'>;
export interface VariableEvidence2027 {
  kind?: VariableKind;
  title?: string;
  act?: string;
  destination?: string;
  duration?: string;
  managementPayroll?: number;
  managementSaving?: number;
  consolidated?: number;
  treatment?: 'SUBJECT' | 'EXCLUDED';
  reason?: string;
  confirmed?: boolean;
  amountStatus?: 'estimated' | 'allocated';
}
export interface VariableResource2027 extends VariableEvidence2027 {
  id: string;
  amount?: number;
}
export interface SplitEvidence2027 {
  salary?: number;
  staffBase?: number;
  eqBase?: number;
  amount?: number;
  source?: string;
  act?: string;
  confirmed?: boolean;
}
export interface FundReduction2027 {
  id: string;
  target?: string;
  amount?: number;
  absorbed?: number;
  title?: string;
  act?: string;
  reason?: string;
  confirmed?: boolean;
}
export interface Constitution2027 {
  resources?: VariableResource2027[];
  existing?: Record<string, VariableEvidence2027>;
  split2018?: SplitEvidence2027;
  split2021?: SplitEvidence2027;
  reductions?: FundReduction2027[];
  perimeterAct?: string;
  constitutiveAct?: string;
  adoption?: 'draft' | 'adopted';
  enactedTotal?: number;
}
