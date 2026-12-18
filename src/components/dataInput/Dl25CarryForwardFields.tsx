import { MonetaryInput } from '../shared/MonetaryInput';
import type { Dl25AnnualState } from '../../domain/dl25';
import { resolveDl25CarryForward, resolveDl25TotalCeiling } from '../../logic/shared/dl25CarryForward';
import { formatCurrency } from '../../utils/formatters';
import { fundMessage } from '../../domain/fundMessages';
const display = (v?: number) => v === undefined ? 'Da determinare' : formatCurrency(v);
export function Dl25CarryForwardSummary({ facts, referenceYear }: { facts: Dl25AnnualState; referenceYear?: number }) {
  const r = resolveDl25CarryForward({ ...facts, referenceYear, totalCeiling: resolveDl25TotalCeiling(facts) });
  return <div data-testid="dl25-carry-summary" className="space-y-2 text-sm">
    <p>Limite massimo complessivo D.L. 25/2025: <strong>{display(r.totalCeiling)}</strong></p>
    <p>Incrementi già stabilmente applicati nelle annualità precedenti: <strong>{display(r.priorCumulativeApplied)}</strong></p>
    <p>Margine ancora utilizzabile: <strong>{display(r.remainingCapacity)}</strong></p>
    <p>Nuovo incremento dell’anno: <strong>{display(r.currentYearDelta)}</strong></p>
    <p>Totale degli incrementi ai sensi del D.L. 25/2025: <strong>{display(r.currentCumulativeApplied)}</strong></p>
    <p>Residuo dopo la scelta: <strong>{display(r.remainingAfterApplication)}</strong></p>
    {r.remainingCapacity === 0 && <p>Limite massimo di incremento già raggiunto.</p>}
    {r.issues.map(i => <p key={i} role="status">{fundMessage(i)}</p>)}
    <p className="text-xs text-slate-500">La facoltà resta subordinata alla sostenibilità Art.33 e all’equilibrio pluriennale asseverato. Le rettifiche figurative Art.60 servono alla comparabilità e non costituiscono nuove risorse o nuovo margine DL25.</p>
    {facts.regimeDate && <p>Data di riferimento dell’istruttoria: {facts.regimeDate}</p>}
  </div>;
}
export function Dl25CarryForwardFields({ facts, referenceYear, onChange }: {
  facts: Dl25AnnualState; referenceYear?: number; onChange: (v: Partial<Dl25AnnualState>) => void;
}) {
  const parse = (s: string) => s === '' ? undefined : Number(s);
  const resolved = resolveDl25CarryForward({ ...facts, referenceYear, totalCeiling: resolveDl25TotalCeiling(facts) });
  return <div className="space-y-3">
    {referenceYear !== 2025 && <>
      <label className="block">Incremento DL25 stabilmente già incorporato fino al 31/12/{referenceYear === undefined ? 'anno precedente' : referenceYear - 1}
        <MonetaryInput monetaryPath="priorCumulativeApplied" aria-label="Incrementi già consolidati ai sensi del D.L. 25/2025" type="number" min="0" step="0.01" value={facts.priorCumulativeApplied ?? ''} onChange={e => onChange({ priorCumulativeApplied: parse(e.target.value) })} className="block border rounded p-2" />
      </label>
      <label className="block">Atto di riferimento degli incrementi già consolidati
        <input aria-label="Atto di riferimento degli incrementi già consolidati" value={facts.priorStockProvenance ?? ''} onChange={e => onChange({ priorStockProvenance: e.target.value })} className="block border rounded p-2 w-full" />
      </label>
    </>}
    {facts.legacyStoredAmount !== undefined && <>
      <p>Importo riportato dalla precedente versione: {display(facts.legacyStoredAmount)}. La scelta seguente non modifica automaticamente il Fondo.</p>
      {referenceYear === 2025 && <label className="block">Fonte che attesta l’effettiva applicazione DL25 nel Fondo 2025<input aria-label="Fonte applicazione DL25 2025" value={facts.legacyAppliedProvenance ?? ''} onChange={e => onChange({ legacyAppliedProvenance: e.target.value })} className="block border rounded p-2" /></label>}
      <label>Natura dell’importo riportato ai sensi del D.L. 25/2025
        <select aria-label="Natura dell’importo riportato ai sensi del D.L. 25/2025" value={facts.legacyQualification ?? 'UNKNOWN'} onChange={e => onChange({ legacyQualification: e.target.value as Dl25AnnualState['legacyQualification'] })} className="block border rounded p-2">
          <option value="UNKNOWN">Significato non noto</option><option value="CUMULATIVE_STOCK">Totale degli incrementi compreso quello dell’anno</option><option value="CURRENT_YEAR_DELTA">Nuovo incremento dell’anno</option>
        </select>
      </label>
    </>}
    <label className="block" htmlFor="incrementoApplicatoDL25">Nuovo incremento che l’ente intende applicare nel {referenceYear ?? 'proprio esercizio'}
      <MonetaryInput monetaryPath="currentYearDelta" id="incrementoApplicatoDL25" data-testid="incrementoApplicatoDL25" aria-label="Nuovo incremento DL25 dell’anno" type="number" min="0" step="0.01" value={facts.currentYearDelta ?? resolved.currentYearDelta ?? ''} onChange={e => onChange({ currentYearDelta: parse(e.target.value) })} className="block border rounded p-2" />
    </label>
    <label className="block">Data di riferimento dell’istruttoria DL25
      <input aria-label="Data di riferimento del D.L. 25/2025" type="date" value={facts.regimeDate ?? ''} onChange={e => onChange({ regimeDate: e.target.value || undefined })} className="block border rounded p-2" />
    </label>
    <Dl25CarryForwardSummary facts={facts} referenceYear={referenceYear} />
  </div>;
}
