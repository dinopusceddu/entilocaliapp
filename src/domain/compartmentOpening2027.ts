import type { FundOpening2027 } from './fundOpening2027';
import { calculateConglobamentoArt60, type AreaConglobamentoArt60 } from '../logic/wizard2026/conglobamentoArt60';
import FinancialMath from '../utils/financialMath';

export const art60RosterRequest = 'Acquisisci dall’ufficio personale il prospetto dei destinatari dell’indennità in servizio al 1° gennaio 2026, con area, date di servizio, tempo determinato o indeterminato, percentuale e origine del part-time (contratto iniziale e atto di trasformazione).';

export interface Art60OpeningCohort {
  id: string;
  area?: AreaConglobamentoArt60;
  units?: number;
  eligibility?: 'inScope' | 'afterDate' | 'notEligible';
  term?: 'permanent' | 'fixed' | 'archived';
  hours?: 'full' | 'native' | 'converted' | 'archivedWhole';
  percentage?: number;
}
export interface Art60BaseCorrection {
  from: number;
  to: number;
  act: string;
  reason: string;
}
export interface CompartmentOpening2027 {
  actAmount?: number;
  actSource?: string;
  included?: number;
  gross?: number;
  deductions?: number;
  stockSource?: string;
  population?: Art60OpeningCohort[];
  rosterSource?: string;
  rosterComplete?: boolean;
  archivedAmount?: number;
  originalBase?: number;
  corrections?: Art60BaseCorrection[];
}

export function reconcileCompartmentOpening(opening: FundOpening2027) {
  const evidence = opening.compartment60;
  const rows = evidence?.population ?? [];
  const whole: Partial<Record<AreaConglobamentoArt60, number>> = {};
  const native: NonNullable<Parameters<typeof calculateConglobamentoArt60>[0]['partTimeNativi']> = [];
  const rowIssues = rows.flatMap(row => {
    if (!row.area || row.units == null || !Number.isSafeInteger(row.units) || row.units <= 0 || !row.eligibility || !row.term)
      return [{ id: row.id, message: 'Indica area, unità, tipo di rapporto e presenza tra i destinatari alla data richiesta.' }];
    if (row.eligibility !== 'inScope') return [];
    if (!row.hours || ((row.hours === 'native' || row.hours === 'converted')
      && (row.percentage == null || row.percentage <= 0 || row.percentage >= 100)))
      return [{ id: row.id, message: 'Verifica percentuale e origine del part-time nel contratto iniziale e nell’eventuale atto di trasformazione.' }];
    if (row.hours === 'native') native.push({ id: row.id, area: row.area, numeroDipendenti: row.units, percentualePartTime: row.percentage! });
    else whole[row.area] = (whole[row.area] ?? 0) + row.units;
    return [];
  });
  const result = calculateConglobamentoArt60({ annoRiferimento: 2026, personaleInteroArea: whole, partTimeNativi: native });
  const analytic = evidence?.rosterComplete && evidence.rosterSource?.trim() && !rowIssues.length
    ? FinancialMath.roundTo2DP(result.riduzioneTotale ?? 0) : undefined;
  const act = evidence?.actSource?.trim() ? evidence.actAmount : undefined;
  const included = evidence?.included;
  const difference = analytic != null && act != null ? FinancialMath.subtractExact(analytic, act) : undefined;
  const gross = evidence?.stockSource?.trim() ? evidence.gross : undefined;
  const deductions = evidence?.stockSource?.trim() ? evidence.deductions : undefined;
  const reconstructed = gross != null && deductions != null ? FinancialMath.subtractExact(gross, deductions) : undefined;
  const beforeScorporo = reconstructed != null && included != null && deductions! >= included ? FinancialMath.addExact(reconstructed, included) : undefined;
  const netDifference = reconstructed != null && opening.stableAmount != null
    ? FinancialMath.subtractExact(reconstructed, opening.stableAmount) : undefined;
  const blocking: string[] = [];
  if (difference) blocking.push('Riconcilia lo scostamento tra il prospetto del personale e l’atto 2026.');
  if (act != null && included != null && included !== act) blocking.push('Verifica la quota di riduzione effettivamente recepita nella stabile 2026.');
  if (netDifference || (deductions != null && included != null && deductions < included))
    blocking.push('Verifica la quadratura del lordo, delle altre decurtazioni e della stabile risultante nell’allegato 2026.');
  const corrections = evidence?.corrections ?? [];
  if (corrections.some((row, i) => !row.act.trim() || !row.reason.trim()
    || row.from !== (i === 0 ? evidence?.originalBase : corrections[i - 1].to))
    || (corrections.length > 0 && corrections[corrections.length - 1].to !== opening.stableAmount))
    blocking.push('Riconcilia le rettifiche della base con gli atti e gli importi registrati.');
  const open: string[] = [];
  if (act == null) open.push('Acquisisci la riga della decurtazione art. 60, comma 2, nell’Allegato A o nella relazione di costituzione del Fondo 2026.');
  if (act != null && included == null) open.push('Acquisisci il prospetto di costituzione che indica la quota già compresa nella stabile netta 2026.');
  if (analytic == null) open.push(art60RosterRequest);
  const absorbed = act != null && included === act;
  return { evidence, rows, rowIssues, result, analytic, act, included, difference, gross, deductions, reconstructed, beforeScorporo, netDifference,
    otherDeductions: beforeScorporo == null ? undefined : FinancialMath.subtractExact(deductions!, included!),
    figurative: absorbed ? act : undefined, additional: absorbed ? 0 : undefined,
    blocking, open,
    status: blocking.length ? 'Scostamento da chiarire' : absorbed && analytic != null ? 'Calcolo riconciliato con il prospetto del personale'
      : act != null ? 'Importo riscontrato nell’atto' : 'Documento da acquisire' };
}
