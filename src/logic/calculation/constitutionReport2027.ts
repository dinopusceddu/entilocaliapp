import type { CalculationResult, FundLedgerEntry } from '../../domain';
import { presentArt23Verification } from '../../domain/art23Verification';
import { projectFadReport } from '../../domain/documentProjection';
import FinancialMath from '../../utils/financialMath';
import { affectsArt23, savingsId } from './constitution2027';

export function constitutionReport2027(result?: CalculationResult | null) {
  const ledger = result?.canonicalFund;
  const report = projectFadReport(ledger);
  const verified = report.rows.filter(row => row.status === 'VALID' && row.amount != null);
  const positive = verified.filter(row => row.operation === 'ADDITION');
  const sum = FinancialMath.sumAll;
  const complete = ledger?.total != null;
  const draftRows = report.rows.filter(row => row.status !== 'INVALID' && row.amount != null && !row.id.includes(':check:'));
  const draftTotal = draftRows.length ? sum(...draftRows.map(row => row.operation === 'DEDUCTION' ? -row.amount! : row.amount!)) : undefined;
  const subtotal = (rows: typeof verified, completeGroup = complete) =>
    completeGroup || rows.some(row => row.amount !== 0) ? sum(...rows.map(row => row.amount)) : undefined;
  const stable = subtotal(positive.filter(row => row.component === 'STABLE'), ledger?.stableTotal != null);
  const variable = subtotal(positive.filter(row => row.component === 'VARIABLE'), ledger?.variableTotal != null);
  const reductionAmount = subtotal(verified.filter(row => row.operation === 'DEDUCTION'));
  const knownSubject = sum(...verified.filter(row => row.art23Treatment === 'SUBJECT').map(row => row.signedAmount),
    ...(ledger?.entries.filter(row => row.id === 'ART60_ART23_FIGURATIVE' && row.status === 'VALID').map(row => row.amount) ?? []));
  return { ledger, report, stable, variable, reductionAmount, expenses: subtotal(positive), knownSubject, draftTotal,
    verifiedEconomicTotal: verified.some(row => row.amount !== 0) ? report.verifiedTotal ?? undefined : undefined,
    total: ledger?.total ?? undefined,
    stale: presentArt23Verification(result).status === 'STALE',
    subjectPending: ledger?.entries.some(row => row.id !== 'OVERTIME_ART23_CURRENT' && affectsArt23(row) && row.status !== 'VALID') };
}

export function compareConstitution2027(report: ReturnType<typeof constitutionReport2027>, enactedTotal?: number) {
  const pending = report.report.unresolvedItems.filter(row => row.economicEffect !== false);
  const provisional = report.total == null || pending.length > 0;
  const fund = provisional ? report.draftTotal : report.total;
  const difference = fund != null && enactedTotal != null ? FinancialMath.sumAll(fund, -enactedTotal) : undefined;
  const direction = difference == null ? undefined : difference === 0 ? 'Importi coincidenti'
    : difference > 0 ? 'Fondo superiore alla determina' : 'Fondo inferiore alla determina';
  return { pending, provisional, fund, difference, direction };
}

export function constitutionSource2027(id: string, component: FundLedgerEntry['component'], operation: FundLedgerEntry['operation']): string {
  if (id.startsWith('ART37_CUT:')) return 'decurtazioni-2027';
  if (id === savingsId || /OVERTIME|riduzioneFondoStraordinario/.test(id)) return 'risorse2027-straordinario';
  if (id === 'CCNL_022_2018_2027') return 'riparto-2018';
  if (id === 'CCNL_022_CURRENT') return 'riparto-2021';
  if (id === 'DL25_CURRENT') return 'istruttoria-dl25-2027';
  if (id.startsWith('ART37_BASE')) return 'apertura-stabile-2026';
  if (/^ART37_[A-G]$/.test(id)) return 'stabile-lettera-' + id.slice(-1).toLowerCase();
  if (id.includes('riduzionePerIncrementoEQ') || id.includes('decurtazionePO_AP_EntiDirigenza')) return 'eq-riduzione';
  if (id === 'PNRR_APPLIED') return 'fad-campo-vn_dl13_art8c3_incrementoPNRR_max5stabile2016';
  if (id.startsWith('ART37_VAR:')) return 'risorsa-' + id.split(':')[1];
  if (id.startsWith('LEGACY_FAD_RESOURCE:') && (component === 'VARIABLE' || operation === 'DEDUCTION')) return 'variabile-' + id.split(':')[1];
  return component === 'STABLE' ? 'risorse-stabili-2027' : 'variabili-decurtazioni-2027';
}
