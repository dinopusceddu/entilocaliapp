import type { HistoricalData } from './types';

export const historical2016Components = [
  ['fondoSalarioAccessorioPersonaleNonDirEQ2016', 'fondoDipendenti', 'Fondo dipendenti'],
  ['fondoElevateQualificazioni2016', 'fondoEqPo', 'Posizioni organizzative e risultato'],
  ['fondoDirigenza2016', 'fondoDirigenza', 'Dirigenza'],
  ['risorseSegretarioComunale2016', 'risorseSegretario', 'Segretario'],
  ['fondoStraordinario2016', 'fondoStraordinario', 'Straordinario ordinario'],
] as const;

export type Historical2016Component = typeof historical2016Components[number][0];
type Historical2016InputKey = typeof historical2016Components[number][1];
export type Historical2016Treatment = 'included' | 'excluded' | 'includedElsewhere' | 'notApplicable';
export interface Historical2016Evidence {
  scope?: 'entity' | 'partial';
  source?: string;
  perimeter?: string;
  missingEvidence?: string;
  components?: Partial<Record<Historical2016Component, {
    treatment?: Historical2016Treatment;
    source?: string;
    reason?: string;
  }>>;
  adjustedReported?: number;
  adjustedOther?: number;
  adjustedNotes?: string;
}

export function readHistorical2016(data: HistoricalData, year: number):
  Partial<Record<Historical2016InputKey | 'certificato', number>> {
  const evidence = year === 2027 ? data.quadroStorico2016 : undefined;
  const components = Object.fromEntries(historical2016Components.map(([key, target]) => {
    const row = evidence?.components?.[key];
    const treatment = row?.treatment;
    // Explicit, documented exclusions and already-counted items contribute no second amount.
    const zeroContribution = treatment && treatment !== 'included' && row.source?.trim() && row.reason?.trim();
    const requiresEvidence = evidence && (!row?.source?.trim() || !row.reason?.trim() || !treatment);
    return [target, zeroContribution ? 0 : requiresEvidence ? undefined : data[key]];
  }));
  return {
    ...components,
    certificato: evidence?.scope === 'partial' || (evidence && (evidence.scope !== 'entity' || !evidence.source?.trim() || !evidence.perimeter?.trim()))
      ? undefined : data.manualPersonalFundLimit2016,
  };
}
