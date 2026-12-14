import { fund2027Surface } from './fund2027Appearance';
import { DocumentReference2027 } from './DocumentReference2027';
import { MonetaryInput } from './shared/MonetaryInput';
import { historical2016Components, readHistorical2016, type Historical2016Evidence, type Historical2016Treatment } from '../domain/historical2016';
import type { HistoricalData } from '../domain';
import { calculateHistoricalLimit2016Core } from '../logic/shared/historicalLimit2016Core';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters';
import { focusArt23Source } from './art23Navigation';

const fieldClass = 'mt-1 block w-full rounded-lg border p-2 text-sm text-slate-900 bg-white';
const treatments: Record<Historical2016Treatment, string> = {
  included: 'Inclusa nel dettaglio',
  excluded: 'Esclusa dal limite',
  includedElsewhere: 'Già compresa in un’altra voce',
  notApplicable: 'Inapplicabile nel 2016',
};

export function Historical2016Section({ history, currentAmount, currentNotes, disabled, update }: {
  history: HistoricalData;
  currentAmount?: number;
  currentNotes?: string;
  disabled: boolean;
  update: (patch: Partial<HistoricalData>) => void;
}) {
  const evidence = history.quadroStorico2016 ?? {};
  const inputs = readHistorical2016(history, 2027);
  const result = calculateHistoricalLimit2016Core(inputs);
  const documented = history.manualPersonalFundLimit2016;
  const reconstructed = FinancialMath.sumAll(...historical2016Components.map(([, key]) => inputs[key] ?? 0));
  const hasDetail = historical2016Components.some(([, key]) => inputs[key] != null);
  const partial = historical2016Components.some(([, key]) => inputs[key] == null);
  const money = (label: string, value: number | undefined, path: string, onChange: (value?: number) => void, unavailable = false) =>
    <label>{label}<MonetaryInput acceptLocaleDecimal className={fieldClass} value={value ?? ''} disabled={unavailable}
      placeholder="Da acquisire" monetaryPath={path}
      onChange={event => onChange(event.target.value === '' ? undefined : Number(event.target.value))} /></label>;
  const edit = (patch: Partial<Historical2016Evidence>) => update({ quadroStorico2016: { ...evidence, ...patch } });
  const note = (label: string, value: string | undefined, onChange: (value: string) => void) =>
    <label>{label}<textarea className={fieldClass} value={value ?? ''} placeholder="Da acquisire"
      onChange={event => onChange(event.target.value)} /></label>;
  return <details id="quadro-storico-2016" className={fund2027Surface}>
    <summary className="cursor-pointer text-lg font-semibold">Quadro storico 2016</summary>
    <fieldset disabled={disabled} className="mt-4 space-y-4">
      <legend className="sr-only">Dati storici del trattamento accessorio</legend>
      <p>Indica l’ambito del totale. Le fonti sono facoltative. Per una somma già compresa, specifica nella motivazione la voce in cui è conteggiata.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {money('Importo documentato 2016 (€)', documented, 'historicalData.manualPersonalFundLimit2016',
          value => update({ manualPersonalFundLimit2016: value, quadroStorico2016: evidence }))}
        <label>Ambito dell’importo documentato<select className={fieldClass} value={evidence.scope ?? ''}
          onChange={event => edit({ scope: (event.target.value || undefined) as Historical2016Evidence['scope'] })}>
          <option value="">Da acquisire</option><option value="entity">Trattamento accessorio complessivo dell’ente</option>
          <option value="partial">Perimetro parziale</option>
        </select></label>
        {note('Perimetro documentato 2016', evidence.perimeter, perimeter => edit({ perimeter }))}
      </div>
      <h3 className="font-semibold">Componenti 2016</h3>
      {historical2016Components.map(([key, target, label]) => {
        const row = evidence.components?.[key] ?? {};
        const change = (patch: typeof row) => edit({ components: { ...evidence.components, [key]: { ...row, ...patch } } });
        const status = inputs[target] == null ? 'Da acquisire o qualificare'
          : row.treatment === 'notApplicable' ? 'Inapplicabile'
          : row.treatment === 'includedElsewhere' ? 'Compresa in altra voce'
          : row.treatment === 'excluded' ? 'Esclusa'
          : history[key] === 0 ? 'Zero attestato' : 'Nel dettaglio';
        return <details key={key} className="rounded border px-3 py-2">
          <summary className="cursor-pointer">{label} · {history[key] == null ? '' : formatCurrency(history[key]) + ' · '}{status}</summary>
          <div className="mt-2 grid gap-3 md:grid-cols-2">
            {money(label + ' 2016 (€)', history[key], 'historicalData.' + key,
              value => update({ [key]: value, quadroStorico2016: evidence }), row.treatment === 'notApplicable')}
            <label>Trattamento · {label}<select className={fieldClass} value={row.treatment ?? ''} onChange={event =>
              change({ treatment: (event.target.value || undefined) as Historical2016Treatment | undefined })}>
              <option value="">Da acquisire</option>
              {Object.entries(treatments).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            {note('Motivazione · ' + label, row.reason, reason => change({ reason }))}
          </div>
        </details>;
      })}
      <details className="space-y-2"><summary className="cursor-pointer">Fonti del quadro 2016 (facoltative)</summary>
        <DocumentReference2027 label="Fonte del totale 2016" value={evidence.source} onChange={source => edit({ source })} />
        {historical2016Components.map(([key, , label]) =>
          <DocumentReference2027 key={key} label={'Fonte · ' + label} value={evidence.components?.[key]?.source}
            onChange={source => edit({ components: { ...evidence.components, [key]: { ...evidence.components?.[key], source } } })} />)}
        {note('Documenti e dati 2016 da acquisire', evidence.missingEvidence, missingEvidence => edit({ missingEvidence }))}
        {note('Fonti e rilievi sul tetto adeguato', evidence.adjustedNotes, adjustedNotes => edit({ adjustedNotes }))}
      </details>
      <dl className="grid gap-2 rounded bg-slate-50 p-3 md:grid-cols-3">
        <div><dt>Importo documentato</dt><dd>{documented == null ? 'Da acquisire' : formatCurrency(documented)}</dd></div>
        <div><dt>{partial ? 'Dettaglio disponibile (parziale)' : 'Dettaglio ricostruito'}</dt><dd>{hasDetail ? formatCurrency(reconstructed) : 'Da acquisire'}</dd></div>
        <div><dt>Differenza sul dettaglio disponibile</dt><dd>{(evidence.scope === 'partial' || !hasDetail || documented == null)
          ? 'Da verificare su perimetro omogeneo' : formatCurrency(FinancialMath.subtractExact(documented, reconstructed))}</dd></div>
      </dl>
      <p>{result.status === 'VALID'
        ? 'Base per il confronto storico · ' + formatCurrency(result.limite2016Base)
        : 'Base complessiva per il confronto · da acquisire'}</p>
      <details>
        <summary className="cursor-pointer font-semibold">Riferimenti al prospetto 2026</summary>
        <p>Trattamento accessorio soggetto a verifica 2026 · {currentAmount == null ? 'Da acquisire dagli atti di apertura' : formatCurrency(currentAmount)}</p>
        {currentNotes && <p>{currentNotes}</p>}
        <div className="mt-2 grid gap-3 md:grid-cols-2">
          {money('Tetto adeguato da prospetto 2026 (€)', evidence.adjustedReported, 'historicalData.quadroStorico2016.adjustedReported', adjustedReported => edit({ adjustedReported }))}
          {money('Tetto adeguato da altro atto (€)', evidence.adjustedOther, 'historicalData.quadroStorico2016.adjustedOther', adjustedOther => edit({ adjustedOther }))}
        </div>
        {evidence.adjustedReported != null && evidence.adjustedOther != null && <p>Differenza tra i due tetti · {formatCurrency(Math.abs(FinancialMath.subtractExact(evidence.adjustedOther, evidence.adjustedReported)))}</p>}
      </details>
    </fieldset>
    <button type="button" className="mt-3 text-sm font-semibold text-red-800 underline" onClick={() => focusArt23Source('verifica-art23-2027')}>Torna alla verifica complessiva</button>
  </details>;
}
