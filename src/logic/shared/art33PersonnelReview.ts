import type { AnnualData, Art23EmployeeDetail, Art33PersonnelChoice, Art33PersonnelReviewRow, PersonaleServizioDettaglio } from '../../domain';
import { calculateServiceRatio } from '../personaleCalculations';
import { calculateArt23Fte, hasCurrentPayslipConfirmation } from './art23Fte';

type Annual = Pick<AnnualData, 'personaleAnnoRifPerArt23' | 'art33PersonnelReview'>;

function signature(employee: PersonaleServizioDettaglio) {
  return JSON.stringify([employee.areaQualifica ?? null, employee.partTimePercentage ?? 100, employee.fullYearService,
    employee.fullYearService ? null : employee.assunzioneDate ?? null, employee.fullYearService ? null : employee.cessazioneDate ?? null]);
}

export function canConfirmArt33Payslips(row?: Art23EmployeeDetail): boolean {
  return row?.cedoliniEmessi != null && row.partTimePercentage != null
    && !calculateArt23Fte([{ ...row, cedoliniConfermati: undefined, cedoliniNumeroConfermato: undefined }], 'CURRENT_YEAR').issues.length;
}

export function art33PersonnelReviewOutdated(annual: Annual, employees: readonly PersonaleServizioDettaglio[]) {
  if (!annual.art33PersonnelReview) return false;
  const review = new Map(annual.art33PersonnelReview.map(row => [row.id, row]));
  const active = new Map(annual.personaleAnnoRifPerArt23?.map(row => [row.id, row]));
  const ids = new Set(employees.map(row => row.id));
  return employees.some(employee => {
    const row = review.get(employee.id);
    if (!row || row.signature !== signature(employee)) return true;
    if (row.exclusionReason) return false;
    const detail = row.detailId ? active.get(row.detailId) : undefined;
    return !detail || detail.partTimePercentage !== (employee.partTimePercentage ?? 100);
  }) || annual.art33PersonnelReview.some(row => row.signature != null && !ids.has(row.id));
}

export function buildArt33PersonnelPreview(annual: Annual, employees: readonly PersonaleServizioDettaglio[]) {
  const existing = annual.personaleAnnoRifPerArt23 ?? [];
  const review = annual.art33PersonnelReview ?? [];
  const tracked = new Map(review.map(row => [row.id, row]));
  const details = new Map(existing.map(row => [row.id, row]));
  const linked = new Set(review.flatMap(row => row.detailId ? [row.detailId] : []));
  const manual = existing.filter(row => !linked.has(row.id));
  const manualIds = new Set(manual.map(row => row.id));
  const usedInverseLinks = new Set<string>();
  const rows = employees.map((employee, index) => {
    const previous = tracked.get(employee.id);
    const label = employee.sigla?.trim() || 'Dipendente ' + (index + 1);
    const currentSignature = signature(employee);
    const detail = (previous?.detailId ? details.get(previous.detailId) : undefined) ?? previous?.archived;
    const partTime = employee.partTimePercentage ?? 100;
    const days = Math.round(calculateServiceRatio(employee, 2027) * 365);
    const valid = days > 0 && !!employee.areaQualifica && Number.isFinite(partTime) && partTime > 0 && partTime <= 100;
    const changed = previous?.signature !== currentSignature || (!!detail && detail.partTimePercentage !== partTime);
    const inverseId = employee.art33DetailId;
    const fromArt33 = !previous?.detailId && inverseId && manualIds.has(inverseId) && !usedInverseLinks.has(inverseId) ? inverseId : undefined;
    if (fromArt33) usedInverseLinks.add(fromArt33);
    const status = previous?.exclusionReason && previous.signature === currentSignature ? 'Esclusa'
      : !previous || previous.signature == null ? 'Da aggiungere'
        : changed || (!!previous.detailId && !details.has(previous.detailId)) || previous.exclusionReason ? 'Da rivedere' : 'Invariata';
    const analyticFte = !changed && !previous?.exclusionReason && detail && hasCurrentPayslipConfirmation(detail) && canConfirmArt33Payslips(detail)
      ? calculateArt23Fte([detail], 'CURRENT_YEAR').totalFte : undefined;
    return { employee, label, previous, detail, partTime, days, valid, changed, status, fromArt33, currentSignature,
      dailyFte: valid ? days / 365 * partTime / 100 : undefined, analyticFte };
  });
  const ids = new Set(employees.map(employee => employee.id));
  return { rows, manual, manualIndexes: new Map(existing.map((row, index) => [row.id, index + 1])),
    removed: review.filter(row => row.signature != null && !ids.has(row.id)),
    archived: review.filter(row => row.archived),
    basis: JSON.stringify([rows.map(row => [row.employee.id, row.currentSignature, row.fromArt33]), existing, review]) };
}

export function reconcileArt33Personnel(annual: Annual, employees: readonly PersonaleServizioDettaglio[],
  choices: readonly Art33PersonnelChoice[], basis: string, newIds: Readonly<Record<string, string>>) {
  const preview = buildArt33PersonnelPreview(annual, employees);
  if (preview.basis !== basis || choices.length !== preview.rows.length) return undefined;
  const bySource = new Map(choices.map(choice => [choice.sourceId, choice]));
  const manual = new Map(preview.manual.map(row => [row.id, row]));
  const existing = new Map((annual.personaleAnnoRifPerArt23 ?? []).map(row => [row.id, row]));
  const nextDetails = new Map(existing);
  const review: Art33PersonnelReviewRow[] = [];

  for (const row of preview.rows) {
    const { id } = row.employee;
    const choice = bySource.get(id);
    if (!choice) return undefined;
    const linkedManual = choice.manualDetailId ? manual.get(choice.manualDetailId) : undefined;
    if (choice.manualDetailId && (!linkedManual || row.detail)) return undefined;
    if (linkedManual) manual.delete(linkedManual.id);
    const reason = choice.exclusionReason?.trim();
    const base = { id, label: row.label, signature: row.currentSignature };
    if (reason) {
      if (row.previous?.detailId) nextDetails.delete(row.previous.detailId);
      if (linkedManual) nextDetails.delete(linkedManual.id);
      const archived = row.detail ?? linkedManual;
      review.push({ ...base, exclusionReason: reason, ...(archived ? { archived } : {}) });
      continue;
    }
    if (!row.valid) return undefined;
    const prior = row.detail ?? linkedManual;
    const chosenId = prior?.id ?? newIds[id];
    if (!chosenId || (nextDetails.has(chosenId) && chosenId !== row.previous?.detailId && !linkedManual)) return undefined;
    const keepConfirmation = !row.changed && !row.previous?.exclusionReason && !linkedManual
      && !!prior && hasCurrentPayslipConfirmation(prior);
    const detail = { ...prior, id: chosenId, partTimePercentage: row.partTime, cedoliniConfermati: keepConfirmation,
      cedoliniNumeroConfermato: keepConfirmation ? prior?.cedoliniNumeroConfermato : undefined };
    nextDetails.set(chosenId, detail);
    review.push({ ...base, detailId: chosenId });
  }
  const retainedSources = new Set(review.map(row => row.id));
  for (const old of annual.art33PersonnelReview ?? []) {
    if (retainedSources.has(old.id)) continue;
    const archived = (old.detailId ? existing.get(old.detailId) : undefined) ?? old.archived;
    if (old.detailId) nextDetails.delete(old.detailId);
    review.push({ id: old.id, label: old.label, exclusionReason: old.exclusionReason || 'Posizione non più presente',
      ...(archived ? { archived } : {}) });
  }
  return { personaleAnnoRifPerArt23: [...nextDetails.values()], art33PersonnelReview: review };
}

export function unlinkedArt33Personnel(annual: Annual, employees: readonly PersonaleServizioDettaglio[]) {
  const linked = new Set([
    ...employees.map(row => row.art33DetailId),
    ...(annual.art33PersonnelReview ?? []).flatMap(row => [row.detailId, row.archived?.id]),
  ]);
  return (annual.personaleAnnoRifPerArt23 ?? []).filter(row => !linked.has(row.id));
}
