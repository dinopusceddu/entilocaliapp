import type { FundData } from '../../domain/types';
import type { SnapshotBaseline } from '../../domain/snapshot';
import { validateMonetaryProcessing } from '../input/monetaryProcessingSafety';

type RecoveryScope = Pick<SnapshotBaseline, 'principalId' | 'entityId' | 'year' | 'exists' | 'version'>;

export interface SnapshotRecoveryCopy {
  id: string;
  scope: RecoveryScope;
  updatedAt: number;
  values: FundData;
  sources?: Record<string, 'manual' | 'wizard2026' | 'system'>;
}

function prefix(scope: RecoveryScope) {
  return 'fl_snapshot_recovery_v1:' + JSON.stringify([scope.principalId, scope.entityId, scope.year]) + ':';
}

export function checkpointSnapshotRecovery(baseline: SnapshotBaseline, id: string, values: FundData,
  sources?: SnapshotRecoveryCopy['sources']): boolean {
  if (baseline.year !== 2027 || baseline.rawStatus === 'CLOSED' || values.metadata?.snapshotStatus === 'CLOSED'
    || values.annualData?.annoRiferimento !== baseline.year || validateMonetaryProcessing(values).length) return false;
  const { principalId, entityId, year, exists, version } = baseline;
  const scope = { principalId, entityId, year, exists, version };
  const copy: SnapshotRecoveryCopy = { id, scope, updatedAt: Date.now(), values, sources };
  try {
    localStorage.setItem(prefix(scope) + id, JSON.stringify(copy));
    return true;
  } catch {
    return false;
  }
}

export function readSnapshotRecovery(scope: RecoveryScope): SnapshotRecoveryCopy[] {
  if (scope.year !== 2027) return [];
  const keyPrefix = prefix(scope);
  try {
    const copies: SnapshotRecoveryCopy[] = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(keyPrefix)) continue;
      try {
        const copy: SnapshotRecoveryCopy = JSON.parse(localStorage.getItem(key) ?? 'null');
        if (copy && copy.scope && prefix(copy.scope) === keyPrefix && key === keyPrefix + copy.id
          && Number.isFinite(copy.updatedAt) && typeof copy.scope.exists === 'boolean'
          && (copy.scope.version === null || typeof copy.scope.version === 'string')
          && copy.values?.annualData?.annoRiferimento === scope.year
          && copy.values.metadata?.snapshotStatus !== 'CLOSED') copies.push(copy);
      } catch {
        // An unreadable entry must not hide other recovery copies.
      }
    }
    return copies.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function removeSnapshotRecovery(scope: RecoveryScope, id: string, expected?: SnapshotRecoveryCopy): boolean {
  try {
    const key = prefix(scope) + id;
    if (expected && localStorage.getItem(key) !== JSON.stringify(expected)) return false;
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
