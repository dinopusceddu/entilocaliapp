import type { AnnualData, FondoAccessorioDipendenteData } from '../../domain';
import { openingRequirements } from '../../domain/fundOpening2027';
import FinancialMath from '../../utils/financialMath';
import { mapLegacyTipologiaEnteToArt33EntityType } from '../shared/art33ApplicationPolicy';
import { DL25_THRESHOLD, resolveDl25CarryForward, resolveDl25TotalCeiling } from '../shared/dl25CarryForward';
import { getDl25ApplicabilityStatus } from '../wizard2026/dl25Increment';

const sum = FinancialMath.sumAll;
const labels = {
  draft: 'Istruttoria da completare',
  none: 'Facoltà non esercitata',
  exhausted: 'Nessuna capacità residua',
  applied: 'Incremento disposto',
  inapplicable: 'Inapplicabile',
} as const;

export function resolveDl25Instruction2027(annual: AnnualData, fad: FondoAccessorioDipendenteData) {
  const facts = annual.dl25 ?? {};
  const instruction = facts.instruction2027 ?? {};
  const evidence = annual.risorseStabili2027?.rows?.d;
  const opening = annual.aperturaFondo2027 ?? {};
  const entity = annual.entityClassification?.entityType ?? mapLegacyTipologiaEnteToArt33EntityType(annual.tipologiaEnte);
  const scope = entity ? getDl25ApplicabilityStatus(entity) : 'NEEDS_MANUAL_REVIEW';
  const direct = scope === 'DIRECTLY_APPLICABLE';
  const transfer = scope === 'TRANSFER_ONLY';
  const inapplicable = scope === 'NOT_APPLICABLE';
  const threshold = direct && facts.stipendiTabellari2023NonDirigenti != null
    ? FinancialMath.multiplyExact(facts.stipendiTabellari2023NonDirigenti, DL25_THRESHOLD) : undefined;
  const baseline = direct && facts.fondoStabile2025Certificato != null && facts.budgetEq2025 != null
    ? sum(facts.fondoStabile2025Certificato, facts.budgetEq2025, facts.altreRisorse2025DaSottrarre) : undefined;
  const maximum = direct ? resolveDl25TotalCeiling(facts) : transfer ? instruction.transferCeiling : undefined;
  // The fund stock is already in the 2026 base. Donated capacity of a Comune is separate.
  const included = facts.priorCumulativeApplied;
  const outgoing = direct && entity === 'COMUNE' ? instruction.outgoingPrior ?? 0 : 0;
  const used = included == null ? undefined : sum(included, outgoing);
  const source = evidence?.source;
  const gross = fad.st_incrementoDL25_2025 ?? fad.st_incrementoDecretoPA;
  const decision = instruction.decision;
  const delta = decision === 'NOT_EXERCISED' ? 0
    : decision && gross != null && (decision === 'ADDITIONAL' || included != null)
      ? sum(gross, decision === 'TOTAL' ? -included! : 0) : undefined;
  const carry = resolveDl25CarryForward({ referenceYear: 2027, totalCeiling: maximum,
    priorCumulativeApplied: used, priorStockProvenance: facts.priorStockProvenance, currentYearDelta: delta });
  const historicalIssue = included == null || !facts.priorStockProvenance?.trim()
    ? 'Acquisisci dal prospetto 2026 la quota D.L. 25 già compresa nella stabile o il riscontro che attesta zero.'
    : included > (opening.stableAmount ?? 0)
      ? 'Riconcilia la quota già compresa con la parte stabile 2026.' : '';
  const basisIssue = direct
    ? threshold == null || threshold <= 0 || !instruction.salarySource?.trim()
      ? 'Acquisisci il prospetto degli stipendi tabellari 2023, inclusa la tredicesima prevista.'
      : facts.fondoStabile2025Certificato == null || !instruction.stableSource?.trim()
        ? 'Acquisisci il prospetto certificato della stabile 2025 prima dell’incremento D.L. 25.'
        : facts.budgetEq2025 == null || !instruction.eqSource?.trim()
          ? 'Acquisisci lo stanziamento 2025 per posizione e risultato EQ, con il riferimento di bilancio.'
          : ((facts.altreRisorse2025DaSottrarre ?? 0) > 0 && !instruction.adjustmentsSource?.trim())
            ? 'Documenta le altre risorse già computate nella base 2025.' : ''
    : transfer && (maximum == null || !instruction.transferActs?.trim() || !instruction.donorReview?.trim() || !instruction.receiverReview?.trim())
      ? 'Acquisisci gli atti dei Comuni aderenti, la certificazione della riduzione permanente di pari importo e il riscontro dell’ente ricevente.'
      : '';
  const financialIssue = direct && (instruction.spendingLimit == null || instruction.spendingAfter == null || !instruction.personnelSource?.trim())
    ? 'Acquisisci la verifica 2027 della spesa di personale, con soglia applicabile e spesa dopo l’incremento, inclusi oneri riflessi e al netto dell’IRAP.'
    : direct && instruction.spendingAfter! > instruction.spendingLimit!
      ? 'La spesa di personale dopo l’incremento supera il valore soglia documentato. Rivedi lo stanziamento.'
      : !instruction.budgetReview?.trim()
        ? 'Acquisisci l’asseverazione dell’organo di revisione sull’equilibrio pluriennale per lo stanziamento.' : '';
  const exhausted = carry.remainingCapacity === 0;
  const issues = inapplicable ? [] : [
    !direct && !transfer && 'Verifica la tipologia dell’ente e il titolo per esercitare la facoltà.',
    (opening.confirmed !== true || openingRequirements(opening).length > 0) && 'Completa il riscontro sulla base certificata 2026 nella scheda di apertura.',
    historicalIssue,
    outgoing > 0 && !instruction.outgoingSource?.trim() && 'Indica gli atti delle quote già cedute, che consumano capacità del Comune.',
    decision !== 'NOT_EXERCISED' && basisIssue,
    carry.issues.includes('PRIOR_DL25_STOCK_EXCEEDS_CEILING') && 'Lo spazio già utilizzato supera il massimo. Riconcilia i prospetti e gli atti pregressi.',
    !decision && !exhausted && 'Indica se l’ente esercita la facoltà e come è espresso lo stanziamento nell’atto.',
    !!decision && !source?.trim() && 'Indica l’atto 2027 che dispone l’incremento o il riscontro della scelta di non esercitare la facoltà.',
    decision === 'NOT_EXERCISED' && (gross ?? 0) > 0 && 'Riconcilia l’importo presente con la decisione di non esercitare nuove quote.',
    !!decision && decision !== 'NOT_EXERCISED' && gross == null && 'Indica l’importo disposto per la parte stabile del Fondo dipendenti.',
    delta != null && delta < 0 && 'L’importo complessivo è inferiore alla quota già consolidata. Verifica gli atti prima di procedere.',
    carry.issues.includes('DL25_DELTA_EXCEEDS_RESIDUAL') && 'L’importo aggiuntivo supera la capacità residua. Correggi l’importo o verifica la base di calcolo.',
    delta != null && delta > 0 && financialIssue,
  ].filter((issue): issue is string => typeof issue === 'string' && issue.length > 0);
  const ready = !inapplicable && issues.length === 0;
  const confirmed = ready && instruction.confirmed === true;
  const status = inapplicable ? labels.inapplicable
    : confirmed && decision === 'NOT_EXERCISED' ? labels.none
    : exhausted && !issues.length && !(delta && delta > 0) ? labels.exhausted
    : confirmed ? labels.applied : labels.draft;
  return { scope, inapplicable, threshold, baseline, maximum, used, included, gross, delta, status, ready,
    remaining: carry.remainingCapacity, after: carry.remainingAfterApplication,
    amount: confirmed ? delta ?? 0 : undefined, source, issues };
}
