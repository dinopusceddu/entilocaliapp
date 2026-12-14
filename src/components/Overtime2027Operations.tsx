import { confirmationAfterEdit } from '../domain/documentReferences2027';
import { DocumentReference2027 } from './DocumentReference2027';
import { useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import type { AnnualData } from '../domain';
import { overtimeFadKeys, type Overtime2027Evidence } from '../domain/overtime2027';
import { resolveOvertime2027 } from '../logic/calculation/overtime2027';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters';
import { MonetaryInput } from './shared/MonetaryInput';

const field = 'mt-1 block w-full rounded border p-2 text-sm text-slate-900 bg-white';
const action = 'rounded bg-red-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const money = (amount?: number) => amount == null ? 'Da acquisire' : formatCurrency(amount);
const sum = FinancialMath.sumAll;
type Specific = NonNullable<Overtime2027Evidence['specific']>[number];

export function Overtime2027Operations() {
  const { state, dispatch, saveState } = useAppContext();
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const { annualData: annual, fondoAccessorioDipendenteData: fad } = state.fundData;
  const info = annual.straordinario2027 ?? {};
  const result = resolveOvertime2027(annual, fad);
  const preview = resolveOvertime2027(annual, fad, true);
  const current = state.calculationResult?.compliance.art23c2;
  const currentKnown = current?.status !== 'STALE' && current?.review2027?.rows
    .every(row => row.id === 'straordinario' ? result.start != null
      : row.documented || (row.notApplicable && !row.issues.length));
  const stable = info.stable ?? {};
  const increment = info.increment ?? {};
  const savings = info.savings ?? {};
  const specific = info.specific ?? [];
  const delta = sum(preview.subject, -(result.subject ?? 0), preview.stableAddition, -result.stableAddition,
    -preview.fundDeduction, result.fundDeduction);
  const projectedTotal = current && currentKnown ? sum(current.valoreSoggetto, delta) : undefined;
  const positiveIncrement = sum(annual.incrementoFondoStraordinario, -preview.fundDeduction) > 0;
  const withIncrement = resolveOvertime2027({
    ...annual, straordinario2027: { ...info, increment: { ...increment, confirmed: true } },
  }, fad);
  const totalWithIncrement = current && currentKnown ? sum(current.valoreSoggetto,
    withIncrement.subject, -(result.subject ?? 0), -withIncrement.fundDeduction, result.fundDeduction) : undefined;
  const ordinaryEvidence = annual.quadroRisorse2027?.evidence?.straordinario;
  const incrementCapIssue = positiveIncrement && !increment.confirmed
    ? !ordinaryEvidence?.confirmed
      ? 'Confermare la quota ordinaria di partenza prima di confermare l’incremento.'
      : !current?.review2027?.limitReady || totalWithIncrement == null
      ? 'Completare il limite e le altre componenti per verificare la copertura prima di confermare l’incremento.'
      : totalWithIncrement > current.limite
        ? 'L’incremento proposto supera il limite. Verificare la copertura e correggere l’importo o la quota finanziata.' : '' : '';
  const editAnnual = (patch: Partial<AnnualData>) => dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: patch });
  const edit = (patch: Partial<Overtime2027Evidence>) => editAnnual({ straordinario2027: { ...info, ...patch } });
  const editStable = (patch: typeof stable) => edit({ stable: { ...stable, confirmed: confirmationAfterEdit(patch, stable?.confirmed), ...patch } });
  const editIncrement = (patch: typeof increment) => edit({ increment: { ...increment, confirmed: confirmationAfterEdit(patch, increment?.confirmed), ...patch } });
  const editSavings = (patch: typeof savings) => edit({ savings: { ...savings, confirmed: confirmationAfterEdit(patch, savings?.confirmed), ...patch } });
  function writeFad(key: typeof overtimeFadKeys[keyof typeof overtimeFadKeys], value?: number) {
    dispatch({ type: 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA', payload: { [key]: value } });
  }
  const amount = (label: string, value: number | undefined, path: string, change: (value?: number) => void) =>
    <label>{label}<MonetaryInput acceptLocaleDecimal className={field} monetaryPath={path} value={value ?? ''}
      placeholder="Da acquisire" onChange={event => change(event.target.value === '' ? undefined : Number(event.target.value))} /></label>;
  const act = (label: string, value: string | undefined, change: (value: string) => void) =>
    <DocumentReference2027 label={label} value={value} onChange={change} />;
  const choice = (label: string, value: boolean | undefined, change: (value?: boolean) => void) =>
    <label>{label}<select className={field} value={value == null ? '' : String(value)}
      onChange={event => change(event.target.value === '' ? undefined : event.target.value === 'true')}>
      <option value="">Da verificare</option><option value="false">No</option><option value="true">Sì</option>
    </select></label>;
  const keyPath = (key: string) => 'fondoAccessorioDipendenteData.' + key;
  const confirmation = (label: string, issue: string, confirmed: boolean | undefined, apply: () => void, reopen: () => void) => <>
    {issue && <p className="text-sm text-amber-900">{issue}</p>}
    {confirmed ? <p className="text-sm"><strong>Confermata secondo gli atti.</strong>{' '}
      <button type="button" className="underline" onClick={reopen}>Rimetti in bozza</button></p>
      : <button type="button" className={action} disabled={!!issue} onClick={apply}>{label}</button>}
  </>;
  const editRow = (id: string, patch: Partial<Specific>) => edit({ specific: specific.map(row =>
    row.id === id ? { ...row, confirmed: confirmationAfterEdit(patch, row?.confirmed), ...patch } : row) });
  function addSpecific() {
    const row = { id: crypto.randomUUID(), amount: specific.length === 0 && result.legacyExcluded ? result.legacyExcluded : undefined };
    editAnnual({
      straordinario2027: { ...info, specificNone: false, specific: [...specific, row] },
      quadroRisorse2027: { ...annual.quadroRisorse2027, overtimeExcluded: undefined },
    });
  }

  return <div className="space-y-3">
    <div className="grid gap-3 md:grid-cols-2" aria-live="polite">
      <p>Stanziamento ordinario risultante <strong data-testid="overtime-ordinary">{money(result.ordinary)}</strong></p>
      <p>Stanziamento risultante con risorse specifiche <strong data-testid="overtime-total">{money(result.total)}</strong></p>
      <p>Quota rilevante per il limite <strong data-testid="overtime-subject">{money(result.subject)}</strong></p>
      <p>Quote specifiche escluse documentate <strong data-testid="overtime-excluded">{money(result.excluded)}</strong></p>
    </div>
    <details className="rounded border p-3">
      <summary className="cursor-pointer font-semibold">Riduzione stabile dello straordinario</summary>
      <div className="mt-2 space-y-3">
        <p>Art. 37, comma 3, lettera h). Verifica lo stanziamento di partenza e la parte stabile già consolidata.</p>
        <div className="grid gap-3 md:grid-cols-2">
          {amount('Importo della riduzione stabile (€)', fad[overtimeFadKeys.stable], keyPath(overtimeFadKeys.stable),
            value => { writeFad(overtimeFadKeys.stable, value); editStable({}); })}
          <DocumentReference2027 label="Atto della riduzione stabile" value={stable.act} onChange={value => editStable({ act: value })} />
          {choice('La quota è già nella parte stabile consolidata?', stable.consolidated, value => editStable({ consolidated: value }))}
          {choice('Lo stanziamento di partenza è già al netto della riduzione?', stable.ordinaryNet, value => editStable({ ordinaryNet: value }))}
        </div>
        {confirmation('Conferma riduzione stabile', result.stableIssue, stable.confirmed,
          () => editStable({ confirmed: true }), () => editStable({}))}
      </div>
    </details>
    <details className="rounded border p-3">
      <summary className="cursor-pointer font-semibold">Incremento ordinario delle risorse</summary>
      <div className="mt-2 space-y-3">
        <p>{annual.hasDirigenza === true ? 'Con dirigenza · art. 7, comma 4, lett. al). La copertura è a bilancio nel rispetto del limite.'
          : annual.hasDirigenza === false ? 'Senza dirigenza · art. 24, comma 1, lett. b). Se si riduce il Fondo, occorre la previa contrattazione integrativa.'
            : 'Indicare la presenza di dirigenza nel Quadro delle risorse 2027.'}</p>
        <div className="grid gap-3 md:grid-cols-2">
          {amount('Incremento ordinario (€)', annual.incrementoFondoStraordinario, 'annualData.incrementoFondoStraordinario',
            value => editAnnual({ incrementoFondoStraordinario: value, straordinario2027: { ...info, increment: { ...increment, confirmed: false } } }))}
          <DocumentReference2027 label="Atto di finanziamento e copertura" value={increment.act} onChange={value => editIncrement({ act: value })} />
          {choice('Lo stanziamento di partenza comprende già l’incremento?', increment.ordinaryIncludes, value => editIncrement({ ordinaryIncludes: value }))}
          {(annual.hasDirigenza === false || !!result.deduction) &&
            amount('Quota finanziata con riduzione del Fondo (€)', result.deduction, keyPath(overtimeFadKeys.deduction),
              value => {
                writeFad(overtimeFadKeys.deduction, value);
                editAnnual({ riduzioneFondoParteStabile: undefined, straordinario2027: { ...info, increment: { ...increment, confirmed: false } } });
              })}
          {annual.hasDirigenza === false && !!result.deduction &&
            <><label><input type="checkbox" checked={increment.agreementVerified ?? !!increment.agreement?.trim()}
              onChange={e => editIncrement({ agreementVerified: e.target.checked })} /> Previa contrattazione integrativa verificata</label>
            {act('Estremi della previa contrattazione integrativa', increment.agreement, value => editIncrement({ agreement: value }))}</>}
        </div>
        {confirmation('Conferma incremento ordinario', result.incrementIssue || incrementCapIssue, increment.confirmed,
          () => editIncrement({ confirmed: true }), () => editIncrement({}))}
      </div>
    </details>
    <details className="rounded border p-3">
      <summary className="cursor-pointer font-semibold">Economie accertate a consuntivo</summary>
      <div className="mt-2 space-y-3">
        <p>Art. 37, comma 4, lettera d). Destinazione alla parte variabile del Fondo {annual.annoRiferimento}. Una previsione può essere salvata in bozza.</p>
        <div className="grid gap-3 md:grid-cols-2">
          {amount('Economie complessive (€)', fad[overtimeFadKeys.savings], keyPath(overtimeFadKeys.savings),
            value => { writeFad(overtimeFadKeys.savings, value); editSavings({}); })}
          <label>Esercizio di provenienza<input type="number" className={field} value={savings.origin ?? ''}
            placeholder="Da acquisire" onChange={event => editSavings({ origin: event.target.value === '' ? undefined : Number(event.target.value) })} /></label>
          <DocumentReference2027 label="Atto di accertamento a consuntivo" value={savings.act} onChange={value => editSavings({ act: value })} />
          {amount('Quota già utilizzata (€)', savings.used, 'annualData.straordinario2027.savings.used', value => editSavings({ used: value }))}
        </div>
        {confirmation('Conferma economie a consuntivo', result.savingsIssue, savings.confirmed,
          () => editSavings({ confirmed: true }), () => editSavings({}))}
      </div>
    </details>
    <details className="rounded border p-3">
      <summary className="cursor-pointer font-semibold">Risorse da specifiche disposizioni di legge</summary>
      <div className="mt-2 space-y-3">
        <p>Art. 39, comma 1. Indicare il titolo di finanziamento. Ogni esclusione dal limite richiede un riscontro specifico.</p>
        {!specific.length && !result.legacyExcluded && <label className="flex items-center gap-2"><input type="checkbox"
          checked={info.specificNone ?? result.excluded === 0} onChange={event => editAnnual({
            straordinario2027: { ...info, specificNone: event.target.checked },
            quadroRisorse2027: { ...annual.quadroRisorse2027, overtimeExcluded: undefined },
          })} /> Assenza di finanziamenti specifici attestata</label>}
        {result.legacyExcluded ? <p>Totale delle esclusioni già registrato {money(result.legacyExcluded)}. Qualificare gli importi per titolo.</p> : null}
        {result.specificRows.map((row, index) => <fieldset className="space-y-3 rounded border p-3" key={row.id}>
          <legend>Risorsa specifica {index + 1}</legend>
          <div className="grid gap-3 md:grid-cols-2">
            <label>Fattispecie<select className={field} value={row.kind ?? ''}
              onChange={event => editRow(row.id, { kind: (event.target.value || undefined) as Specific['kind'] })}>
              <option value="">Da acquisire</option><option value="elezioni">Elettorale o referendaria</option>
              <option value="calamita">Calamità o evento straordinario</option><option value="altro">Altra disposizione</option>
            </select></label>
            {amount('Importo della risorsa specifica (€)', row.amount, 'annualData.straordinario2027.specific.' + index + '.amount',
              value => editRow(row.id, { amount: value }))}
            {act('Titolo di finanziamento e atto di assegnazione', row.fundingTitle, value => editRow(row.id, { fundingTitle: value }))}
            <label>Trattamento ai fini del limite<select className={field} value={row.treatment ?? ''}
              onChange={event => editRow(row.id, { treatment: (event.target.value || undefined) as Specific['treatment'] })}>
              <option value="">Da istruire</option><option value="included">Rilevante</option><option value="excluded">Esclusa</option>
            </select></label>
            {row.treatment === 'excluded' && <label><input type="checkbox" checked={row.exclusionVerified ?? !!row.exclusionTitle?.trim()}
                    onChange={event => editRow(row.id, { exclusionVerified: event.target.checked })} /> Titolo di esclusione dal limite verificato</label>}
                  {row.treatment === 'excluded' && act('Titolo di esclusione dal limite', row.exclusionTitle, value => editRow(row.id, { exclusionTitle: value }))}
          </div>
          {confirmation('Conferma risorsa specifica', row.issue, row.confirmed,
            () => editRow(row.id, { confirmed: true }), () => editRow(row.id, {}))}
          {!row.confirmed && <button type="button" className="ml-2 underline"
            onClick={() => edit({ specific: specific.filter(item => item.id !== row.id) })}>Rimuovi bozza di risorsa specifica</button>}
        </fieldset>)}
        <button type="button" className="text-sm font-semibold text-red-800 underline" onClick={addSpecific}>
          {result.legacyExcluded ? 'Qualifica l’importo già registrato' : 'Aggiungi risorsa specifica'}
        </button>
      </div>
    </details>
    <div className="space-y-1 rounded bg-slate-50 p-3" data-testid="overtime-preview">
      <h3 className="font-semibold">Effetto delle operazioni documentate e delle proposte prima della conferma</h3>
      <p>Ordinario risultante {money(preview.ordinary)} · Quota rilevante {money(preview.subject)}</p>
      <p>Fondo dipendenti, parte stabile {money(sum(preview.stableAddition, -preview.fundDeduction))} · Parte variabile {money(preview.variableAddition)}</p>
      <p>Variazione del totale soggetto rispetto all’assetto registrato {money(delta)} · Totale soggetto dopo la proposta {money(projectedTotal)}</p>
    </div>
    <p className="text-sm">Quando correggi una variazione confermata, torna in bozza. Per applicare il nuovo importo verifica gli atti e confermala di nuovo.</p>
    <button type="button" className={action} disabled={saving} onClick={async () => {
      setNotice('');
      setSaving(true);
      try {
        const saved = await saveState();
        setNotice(saved.success ? 'Scheda straordinario salvata nella pratica 2027.' : saved.error ?? 'Salvataggio da verificare.');
      } finally { setSaving(false); }
    }}>Salva scheda straordinario</button>
    {notice && <p role="status">{notice}</p>}
  </div>;
}
