import type { CanonicalFundResult, ComplianceCheck } from '../../domain';

export interface CabinaIssue {
  severity: 'BLOCKING' | 'MISSING_PREREQUISITE' | 'WARNING';
  code?: string;
  message: string;
  userMessage: string;
  target?: string;
}

export interface ResolveChecklistInput {
  complianceChecks?: readonly ComplianceCheck[];
  canonicalFund?: Pick<CanonicalFundResult, 'missingPrerequisites' | 'warnings'>;
}

const GENERAL_CONSTITUTION_TARGET = 'fondoDipendenti';
const prerequisiteLabels: Record<string, string> = {
  CCNL_014_MS2021_MISSING: 'Acquisire il monte salari 2021 per verificare la quota dello 0,14%.',
  ART60_BASE_2026_UNDETERMINED: 'Verificare come la base 2026 recepisce lo scorporo dell’indennità di comparto.',
  DIRIGENZA_APPLICABILITY_MISSING: 'Indicare se nell’ente è presente personale dirigente nel 2027.',
};

/** Proietta controlli e segnalazioni canoniche senza deduzione testuale o deduplicazione. */
export function resolveChecklist({
  complianceChecks = [],
  canonicalFund,
}: ResolveChecklistInput): CabinaIssue[] {
  const complianceIssues: CabinaIssue[] = complianceChecks.flatMap(check => {
    if (check.gravita !== 'error' && check.gravita !== 'warning') {
      return [];
    }

    return [{
      severity: check.gravita === 'error' ? 'BLOCKING' : 'WARNING',
      code: check.id,
      message: check.descrizione,
      userMessage: check.messaggio,
      ...(check.relatedPage === undefined ? {} : { target: check.relatedPage }),
    }];
  });

  const missingPrerequisiteIssues: CabinaIssue[] = (canonicalFund?.missingPrerequisites ?? []).map(
    prerequisite => ({
      severity: 'MISSING_PREREQUISITE',
      code: prerequisite,
      message: prerequisiteLabels[prerequisite] ?? prerequisite,
      userMessage: prerequisiteLabels[prerequisite] ?? prerequisite,
      target: prerequisite.startsWith('CCNL_RECOVERY_') || prerequisite.startsWith('CCNL_022_ACTIVATION_')
        || prerequisite.startsWith('CCNL_FIRST_QUALIFICATION_') ? 'wizard2026Preview' : GENERAL_CONSTITUTION_TARGET,
    })
  );

  const warningIssues: CabinaIssue[] = (canonicalFund?.warnings ?? []).map(warning => ({
    severity: 'WARNING',
    message: warning,
    userMessage: warning,
  }));

  return [...complianceIssues, ...missingPrerequisiteIssues, ...warningIssues];
}
