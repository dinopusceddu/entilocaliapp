import type { FundData, NormativeData } from '../domain';
import type { FundOpening2027 } from '../domain/fundOpening2027';
import { CONGLOBAMENTO_ART60_2026, type AreaConglobamentoArt60, type ConglobamentoArt60Input } from '../logic/wizard2026/conglobamentoArt60';
import type { Art60OpeningCohort } from '../domain/compartmentOpening2027';
import { normalizeInput } from './input/inputNormalizer';
import { calculateFundCompletely } from '../logic/calculation/fundEngine';

export function proposeFrom2026(fund: FundData, normative: NormativeData): FundOpening2027 {
  const annual = fund.annualData;
  const meta = annual?.documentMetadata;
  const ref = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ') || undefined;
  const proposal: FundOpening2027 = {
    source: 'internal',
    determination: ref(meta?.numeroDetermina, meta?.dataDetermina),
    review: ref(meta?.numVerbaleRevisori, meta?.dataVerbaleRevisori),
    outcome: meta?.opinionOutcome === 'FAVORABLE' ? 'favorable'
      : meta?.opinionOutcome === 'UNFAVORABLE' ? 'unfavorable' : undefined,
  };
  if (annual?.annoRiferimento !== 2026) throw new Error('Esercizio della pratica da verificare.');
  // A calculated subtotal, a missing resource and an attested zero have different meanings.
  const fad = fund.fondoAccessorioDipendenteData ?? {};
  const historic = fund.wizard2026TransferSnapshot?.input?.datiArt60 as ConglobamentoArt60Input | undefined;
  const population: Art60OpeningCohort[] = [];
  if (historic?.mode !== 'manual') {
    for (const area of Object.keys(CONGLOBAMENTO_ART60_2026) as AreaConglobamentoArt60[]) {
      const units = historic?.personaleInteroArea?.[area] ?? historic?.ftePerArea?.[area];
      if (units && Number.isSafeInteger(units)) population.push({ id: 'storico-intero-' + area, area, units,
        eligibility: 'inScope', term: 'archived', hours: 'archivedWhole' });
    }
    for (const [index, row] of (historic?.partTimeNativi ?? []).entries())
      population.push({ id: 'storico-pt-' + index, area: row.area, units: row.numeroDipendenti,
        eligibility: 'inScope', term: 'archived', hours: 'native', percentage: row.percentualePartTime });
  }
  const archivedAmount = fad.st_art60c2_CCNL2026_decurtazioneIndennitaComparto ?? annual.ccnl2024?.ivcConglobation?.totalReduction;
  if (archivedAmount != null || population.length) proposal.compartment60 = { archivedAmount, population: population.length ? population : undefined,
    rosterSource: population.length ? 'Pratica 2026 · Conglobamento Indennità di Comparto · dati del wizard trasferiti nel Fondo' : undefined };
  const hasStableInputs = Object.entries(fad).some(([key, value]) => key.startsWith('st_') && value != null);
  try {
    const input = normalizeInput(fund);
    if (!input.monetaryIssues?.length) {
      const ledger = calculateFundCompletely(input, normative).canonicalFund;
      if (ledger?.stableTotal != null && (ledger.stableTotal > 0 || (hasStableInputs && ledger.stableTotal === 0))) {
        proposal.stableAmount = ledger.stableTotal;
      }
      if (ledger?.total != null && (ledger.total > 0 || (hasStableInputs && ledger.total === 0))) proposal.fundTotal = ledger.total;
    }
  } catch {
    // Historical records can lack prerequisites for the engine. Their act references remain usable.
    return proposal;
  }
  return proposal;
}
