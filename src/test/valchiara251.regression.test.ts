import { describe, expect, it } from 'vitest';
import { appReducer, createEmptyAppState } from '../contexts/AppContext';
import { createEmptyFundData } from '../domain/emptyFund';
import { confirmationAfterEdit } from '../domain/documentReferences2027';
import { normalizeInput } from '../application/input/inputNormalizer';
import { hydrateFundData } from '../application/input/hydrateFundData';
import { applyConstitution2027, variablePrerequisiteIssue } from '../logic/calculation/constitution2027';
import { deriveCanonicalFundResult } from '../logic/calculation/canonicalFundLedger';
import { calculateFundCompletely } from '../logic/calculation/fundEngine';
import { resolveAllocation2027 } from '../logic/distribution/allocation2027';
import { runAllComplianceChecks } from '../logic/verification/complianceChecks';
import { absentBaseline } from '../application/snapshots/versionedSnapshotContract';
import type { CalculationResult, FundLedgerEntry, FundData, NormativeData } from '../domain';
import normative from '../../public/normativa.json';

const data = normative as NormativeData;
const variable = { id: 'a-test', kind: 'a', title: 'Risorsa sintetica A', amount: 2500,
  amountStatus: 'allocated', confirmed: true, reason: 'Scenario Valchiara', treatment: 'SUBJECT' } as const;

function fixture() {
  const fund = createEmptyFundData(2027, 'Valchiara verifica');
  fund.annualData.entityClassification = { entityType: 'COMUNE' };
  fund.annualData.costituzione2027 = { resources: [{ ...variable }] };
  return fund;
}

function totals(fund: FundData) {
  const stable: FundLedgerEntry = {
    id: 'stable', amount: 102528.38, component: 'STABLE', operation: 'ADDITION',
    status: 'VALID', source: 'MANUAL', competenceYear: 2027, art23Treatment: 'SUBJECT',
  };
  return deriveCanonicalFundResult(applyConstitution2027(fund.annualData, {}, [stable]));
}

describe('Valchiara da capo, regressioni 2.5.1', () => {
  it('conserva il vincolo storico e lascia libero il testo descrittivo', () => {
    const fund = fixture();
    const before = resolveAllocation2027(fund, { canonicalFund: totals(fund) } as CalculationResult);
    fund.annualData.costituzione2027!.resources![0].destination = 'Personale dipendente - performance';
    const after = resolveAllocation2027(fund, { canonicalFund: totals(fund) } as CalculationResult);
    expect(before.uses.restrictedVariable).toBe(0);
    expect(after.uses.restrictedVariable).toBe(2500);
    expect(after.uses.free).toBe(before.uses.free! - 2500);
    expect(after.performanceBudget.availableVariable).toBe(before.performanceBudget.availableVariable! - 250000);
    expect(totals(fund).verifiedTotal).toBe(105028.38);
    const row = fund.annualData.costituzione2027!.resources![0];
    row.destinationRestricted = false;
    const descriptive = resolveAllocation2027(fund, { canonicalFund: totals(fund) } as CalculationResult);
    expect(descriptive.uses.restrictedVariable).toBe(0);
    expect(descriptive.performanceBudget.availableVariable).toBe(before.performanceBudget.availableVariable);
    row.destinationRestricted = true;
    expect(resolveAllocation2027(fund, { canonicalFund: totals(fund) } as CalculationResult).uses.restrictedVariable).toBe(2500);
    row.destination = ' ';
    expect(variablePrerequisiteIssue(row.amount!, row)).toMatch(/Descrivi il vincolo/);
  });
  it('una modifica economica o di destinazione riapre la voce valida fino alla riconferma', () => {
    const fund = fixture();
    const original = fund.annualData.costituzione2027!.resources![0];
    const patch = { destination: 'Personale dipendente - performance' };
    const edited = { ...original, ...patch, confirmed: confirmationAfterEdit(patch, original.confirmed) };
    expect(variablePrerequisiteIssue(edited.amount ?? null, edited)).toBe('');
    expect(totals(fund).verifiedTotal).toBe(105028.38);
    fund.annualData.costituzione2027!.resources![0] = edited;
    expect(totals(fund).verifiedTotal).toBe(102528.38);
    expect(confirmationAfterEdit({ amount: 2600 }, true)).toBe(false);
    expect(confirmationAfterEdit({ act: 'Atto di prova' }, true)).toBe(true);
    edited.confirmed = true;
    expect(totals(fund).verifiedTotal).toBe(105028.38);
  });
  it('il salvataggio dei 14 partecipanti conserva i controlli aggiornati', () => {
    const fund = fixture();
    const input = normalizeInput(fund);
    const result = calculateFundCompletely(input, data);
    const cachedChecks = runAllComplianceChecks(result, input, data);
    const participants = /Indicare il numero intero dei partecipanti/;
    const match = cachedChecks.find(check => participants.test(check.messaggio));
    expect(match).toBeDefined();
    expect(match?.valoreAttuale).toBeUndefined();
    const state = { ...createEmptyAppState(), currentYear: 2027, fundData: fund,
      currentEntity: { id: 'valchiara', name: 'Valchiara verifica', user_id: 'qa' }, calculationResult: result, complianceChecks: cachedChecks };
    const updated = appReducer(state, { type: 'UPDATE_ANNUAL_DATA', payload: { riparto2027: { performanceParticipants: 14 } } });
    expect(updated.fundData.annualData.riparto2027?.performanceParticipants).toBe(14);
    const saved = appReducer(updated, { type: 'SNAPSHOT_WRITE_CONFIRMED', payload: {
      baseline: { ...absentBaseline(updated.currentUser.id, 'valchiara', 2027), exists: true,
        version: 'qa-saved', rawStatus: 'OPEN', fundData: updated.fundData },
      clearSources: true,
    }});
    expect(saved.snapshotBaseline?.version).toBe('qa-saved');
    expect(saved.complianceChecks.some(check => participants.test(check.messaggio))).toBe(false);
    expect(saved.calculationResult?.compliance.checks).toEqual(saved.complianceChecks);
    expect(saved.calculationResult?.compliance.art23c2).toEqual(result.compliance.art23c2);
    expect(resolveAllocation2027(updated.fundData, result).personnelCount).toBe(14);
    const reopened = hydrateFundData(JSON.parse(JSON.stringify(updated.fundData)), 2027, 'Valchiara verifica');
    const freshInput = normalizeInput(reopened);
    expect(freshInput.annualData.riparto2027?.performanceParticipants).toBe(14);
    expect(runAllComplianceChecks(calculateFundCompletely(freshInput, data), freshInput, data)
      .some(check => participants.test(check.messaggio))).toBe(false);
  });
});
