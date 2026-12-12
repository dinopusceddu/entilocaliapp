import { resolveDistributionDraftProposal } from './resolveDistributionDraftProposal';

export function projectPerformancePlan2027(input: {
  available: number | undefined; total: number | undefined; individual: number; premium: number; beneficiaries: number;
  personnel: number | undefined; entityObjectives: boolean; simulation: boolean;
}) {
  const { available, total, individual, premium, beneficiaries, personnel, entityObjectives, simulation } = input;
  const limit = personnel == null || personnel <= 5 ? 0 : entityObjectives ? 20 : personnel <= 10 ? 25 : 30;
  if (available == null || total == null || total <= 0 || total > available) return { issue: 'Indica un importo positivo entro la capienza variabile libera.' };
  if (![individual, premium, beneficiaries].every(percent => Number.isFinite(percent) && percent >= 0 && percent <= 100))
    return { issue: 'Indica percentuali comprese tra 0 e 100.' };
  if (personnel == null && (premium > 0 || beneficiaries > 0)) return { issue: 'Indica il numero dei dipendenti per calcolare la maggiorazione.' };
  if (beneficiaries > 0 && (!limit || premium < limit || individual === 0))
    return { issue: limit ? 'Per la maggiorazione rispetta la misura prevista (' + limit + '%) e finanzia la performance individuale.'
      : 'La maggiorazione automatica richiede più di cinque dipendenti.' };
  const count = personnel == null ? 0 : Math.ceil(personnel * beneficiaries / 100);
  const proposal = resolveDistributionDraftProposal({
    basis: { mode: simulation ? 'VERIFIED_DRAFT' : 'AUTHORITATIVE', amount: total },
    stableAllocated: 0, otherVariableAllocated: 0, individualPercentage: individual,
    maggiorazioneProCapite: !personnel ? 0 : total * individual / 100 / personnel * premium / 100,
    numDipendentiBonus: count,
  });
  return proposal.status === 'AVAILABLE' ? { proposal, count } : { issue: 'Verifica i dati della proposta.' };
}
