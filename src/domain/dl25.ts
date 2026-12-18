/** JSON-compatible business facts. No defaults or interpretation on hydration. */
export interface Dl25CarryForwardState {
  version?: 1;
  priorCumulativeApplied?: number;
  priorStockProvenance?: string;
  currentYearDelta?: number;
  legacyStoredAmount?: number;
  legacyQualification?: 'CUMULATIVE_STOCK' | 'CURRENT_YEAR_DELTA' | 'UNKNOWN';
  legacyAppliedProvenance?: string;
  regimeDate?: string;
}

export interface Dl25Instruction2027 {
  importedBasis?: string[];
  decision?: 'NOT_EXERCISED' | 'ADDITIONAL' | 'TOTAL';
  confirmed?: boolean;
  salarySource?: string;
  stableSource?: string;
  eqSource?: string;
  adjustmentsSource?: string;
  personnelSource?: string;
  spendingLimit?: number;
  spendingAfter?: number;
  budgetVerified?: boolean; budgetReview?: string;
  transferCeiling?: number;
  transferVerified?: boolean; transferActs?: string;
  donorReview?: string;
  receiverReview?: string;
  outgoingPrior?: number;
  outgoingSource?: string;
}

export interface Dl25AnnualState extends Dl25CarryForwardState {
  stipendiTabellari2023NonDirigenti?: number;
  fondoStabile2025Certificato?: number;
  budgetEq2025?: number;
  instruction2027?: Dl25Instruction2027;
  altreRisorse2025DaSottrarre?: number;
}
