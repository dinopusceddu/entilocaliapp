import { confirmationAfterEdit } from '../domain/documentReferences2027';
import { DocumentReference2027 } from './DocumentReference2027';
import { useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope, type FundData } from '../domain';
import type { Dl25AnnualState, Dl25Instruction2027 } from '../domain/dl25';
import { resolveDl25Instruction2027 } from '../logic/calculation/dl25Instruction2027';
import { resolve022LegacyValue } from '../logic/calculation/canonicalFundLedger';
import { resolveAnnualDl25 } from '../logic/shared/dl25CarryForward';
import { formatCurrency } from '../utils/formatters';
import { focusArt23Source, trackArt23Correction } from './art23Navigation';
import { MonetaryInput } from './shared/MonetaryInput';

const input = 'mt-1 block w-full rounded border p-2 text-sm text-slate-900 bg-white';
const link = 'text-sm font-semibold text-red-800 underline';
const btn = 'rounded bg-red-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const money = (value?: number) => value == null ? 'Da acquisire' : formatCurrency(value);
const path = 'annualData.dl25.';
const amountKey = 'st_incrementoDL25_2025';
const historicalBasis = {
  stipendiTabellari2023NonDirigenti: 'Stipendi tabellari 2023',
  fondoStabile2025Certificato: 'Stabile certificata 2025',
  budgetEq2025: 'Posizione e risultato EQ 2025',
  altreRisorse2025DaSottrarre: 'Altre quote 2025',
} as const;

export function Dl25Instruction2027Panel({ read2026, legacyQualified }: {
  read2026: () => Promise<FundData | undefined>; legacyQualified: boolean;
}) {
  const { state, dispatch, setScopeAndTab, saveState } = useAppContext();
  const [history, setHistory] = useState<FundData>();
  const [historyNotice, setHistoryNotice] = useState('');
  const [saved, setSaved] = useState('');
  const [loading, setLoading] = useState(false);
  const fund = state.fundData;
  const annual = fund.annualData;
  const facts = annual.dl25 ?? {};
  const instruction = facts.instruction2027 ?? {};
  const stable = annual.risorseStabili2027 ?? {};
  const priorEvidence = stable.rows?.d;
  const view = resolveDl25Instruction2027(annual, fund.fondoAccessorioDipendenteData);
  const historical = history?.annualData?.dl25;
  const historicalAmount = history ? resolveAnnualDl25(history) : undefined;
  const oldFad = history?.fondoAccessorioDipendenteData;
  const oldEq = history?.fondoElevateQualificazioniData;
  const old022 = oldFad ? resolve022LegacyValue(oldFad) : undefined;
  const old022Amount = oldFad?.vn_art58c2_CCNL2026_incremento022_MS2021 ?? (old022?.legacyKey ? old022.amount : undefined);
  const old022Year = old022?.legacyKey?.endsWith('_anno2025') ? 2025 : 2026;
  const opening = annual.aperturaFondo2027;
  const eq = fund.fondoElevateQualificazioniData;
  const legacyNone = !facts.instruction2027 && legacyQualified && priorEvidence?.absent;
  const change = (patch: Partial<Dl25AnnualState>, detail: Partial<Dl25Instruction2027> = {}, source?: string) =>
    dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: {
      dl25: { ...facts, ...patch, instruction2027: { ...instruction, confirmed: confirmationAfterEdit({ ...patch, ...detail, ...(source !== undefined ? { source } : {}) }, instruction.confirmed), ...detail } },
      ...(source !== undefined ? { risorseStabili2027: { ...stable, rows: { ...stable.rows, d: { ...priorEvidence, source } } } } : {}),
    } });

  const text = (label: string, value: string | undefined, edit: (value: string) => void) =>
    <DocumentReference2027 label={label} value={value} onChange={edit} />;
  const amount = (label: string, value: number | undefined, control: string, edit: (value?: number) => void) =>
    <label>{label}<MonetaryInput className={input} acceptLocaleDecimal monetaryPath={control} placeholder="Da acquisire" value={value ?? ''}
      onChange={event => edit(event.target.value === '' ? undefined : Number(event.target.value))} /></label>;
  function importHistoricalBasis() {
    if (!historical) return;
    const patch: Partial<Dl25AnnualState> = {};
    for (const key of Object.keys(historicalBasis) as (keyof typeof historicalBasis)[]) {
      if (facts[key] == null && historical[key] != null) patch[key] = historical[key];
    }
    change(patch, { importedBasis: [...new Set([...(instruction.importedBasis ?? []), ...Object.keys(patch)])] });
    setHistoryNotice('Importi storici riportati nei campi vuoti. Verifica e cita i prospetti originali 2023 e 2025.');
  }
  function changeBasis(key: keyof typeof historicalBasis, value?: number) {
    change({ [key]: value }, { importedBasis: instruction.importedBasis?.filter(field => field !== key) });
  }
  async function loadHistory() {
    setLoading(true);
    try {
      const previous = await read2026();
      setHistory(previous);
      setHistoryNotice(previous ? 'Pratica 2026 consultata in sola lettura.' : 'Pratica 2026 assente. Consulta gli atti e trascrivi i dati documentati.');
    } catch { setHistoryNotice('Lettura della pratica 2026 non riuscita. Puoi riprovare o trascrivere gli atti.'); }
    finally { setLoading(false); }
  }
  const transfer = view.scope === 'TRANSFER_ONLY';
  const direct = view.scope === 'DIRECTLY_APPLICABLE';
  return <details id="istruttoria-dl25-2027" data-testid="stable-letter-d" className="scroll-mt-36 rounded border p-3">
    <summary className="cursor-pointer font-semibold">d) Stanziamento D.L. 25/2025 · {legacyNone ? 'Facoltà non esercitata' : view.status}</summary>
    <div className="mt-3 space-y-4">
      <h3 className="text-lg font-semibold">Istruttoria della facoltà di incremento</h3>
      <p>Art. 14, comma 1-bis, D.L. 25/2025 e art. 37, commi 3, lett. d), e 5 del CCNL.</p>
      {direct && <p>Facoltà diretta. La soglia del 48% comprende il Fondo stabile e la posizione e il risultato delle EQ del 2025.</p>}
      {transfer && <p>L’ente può ricevere quote dei Comuni aderenti ai sensi dell’art. 1, comma 238, della legge 199/2025. Acquisisci gli atti di cessione e la certificazione della riduzione permanente dei Fondi cedenti.</p>}
      {view.inapplicable && <p>La tipologia registrata non rientra tra gli enti destinatari della facoltà o del trasferimento.</p>}
      {!view.inapplicable && <>
        <div className="grid gap-3 rounded bg-slate-50 p-3 sm:grid-cols-3" aria-live="polite">
          {direct && <><p>Soglia del 48% <strong>{money(view.threshold)}</strong></p><p>Stabile + EQ e altre quote di base 2025 <strong>{money(view.baseline)}</strong></p></>}
          <p>Massimo {transfer ? 'da atti di cessione' : 'teorico'} <strong>{money(view.maximum)}</strong></p>
          <p>Spazio già utilizzato <strong>{money(view.used)}</strong></p>
          <p>Capacità residua prima dell’atto 2027 <strong data-testid="dl25-residual">{money(view.remaining)}</strong></p>
          <p>Importo disposto <strong>{money(instruction.decision === 'NOT_EXERCISED' && view.amount === 0 ? 0 : view.gross)}</strong></p>
          <p>Già compreso nella base 2026 <strong>{money(view.included)}</strong></p>
          <p>Nuova quota nella stabile <strong data-testid="dl25-new">{money(legacyNone ? 0 : view.amount)}</strong></p>
          <p>Quota nuova soggetta al limite art. 23 <strong>{money(view.amount != null || legacyNone ? 0 : undefined)}</strong></p>
        </div>
        <p>Base 2026 {money(opening?.stableAmount)}{opening?.review ? ' · ' + opening.review : ''}{opening?.conditions ? ' · ' + opening.conditions : ''}.</p>
        <button type="button" className={link} onClick={() => focusArt23Source('apertura-stabile-2026')}>Consulta la base certificata 2026</button>
        {legacyNone && <p>Riscontro già registrato nel passo 10 · {priorEvidence?.source}.</p>}
        <details className="rounded border p-3">
          <summary className="cursor-pointer font-medium">Riscontri della pratica 2026 e provenienza</summary>
          <button type="button" className={link} disabled={loading} onClick={loadHistory}>Leggi la pratica 2026</button>
          {historyNotice && <p role="status">{historyNotice}</p>}
          {history && <>
            <p>Fonte · costituzione della pratica 2026. Stipendi 2023 {money(historical?.stipendiTabellari2023NonDirigenti)} · stabile 2025 {money(historical?.fondoStabile2025Certificato)} · posizione e risultato EQ 2025 {money(historical?.budgetEq2025)}.</p>
            <p>0,14% Fondo 2026 {money(oldFad?.st_art58c1_CCNL2026_incremento014_MS2021)} · 0,22% Fondo {old022Year} {money(old022Amount)} · 0,22% EQ 2026 {money(oldEq?.va_incremento022_ms2021_eq)} · conglobamento 2026 {money(oldFad?.st_art60c2_CCNL2026_decurtazioneIndennitaComparto ?? history.annualData?.ccnl2024?.ivcConglobation?.totalReduction)}.</p>
            {historical && direct && <button type="button" className={link} onClick={importHistoricalBasis}>Riprendi gli importi di base mancanti</button>}
            {historicalAmount?.state === 'VALID' && <p>Quota D.L. 25 nella ricostruzione informatica 2026 {money(historicalAmount.currentCumulativeApplied)}. Verifica che il prospetto 2026 la comprenda prima di indicarla come consolidata.</p>}
          </>}
          <p>Le quote contrattuali riportate spiegano la provenienza degli importi. Il calcolo usa i totali qualificati dei rispettivi prospetti.</p>
        </details>
        {direct && <details className="rounded border p-3">
          <summary className="cursor-pointer font-medium">Dati per il 48% e fonti</summary>
          {!!instruction.importedBasis?.length && <p>Fonte di recupero · pratica 2026 dello stesso ente. {instruction.importedBasis
            .flatMap(key => historicalBasis[key as keyof typeof historicalBasis] ?? []).join(' · ')}.</p>}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {amount('Stipendi tabellari 2023 (€)', facts.stipendiTabellari2023NonDirigenti, path + 'stipendiTabellari2023NonDirigenti', value => changeBasis('stipendiTabellari2023NonDirigenti', value))}
            {text('Prospetto tabellari 2023', instruction.salarySource, salarySource => change({}, { salarySource }))}
            {amount('Stabile certificata 2025 prima del D.L. 25 (€)', facts.fondoStabile2025Certificato, path + 'fondoStabile2025Certificato', value => changeBasis('fondoStabile2025Certificato', value))}
            {text('Prospetto e certificazione della stabile 2025', instruction.stableSource, stableSource => change({}, { stableSource }))}
            {amount('Posizione e risultato EQ 2025 (€)', facts.budgetEq2025, path + 'budgetEq2025', value => changeBasis('budgetEq2025', value))}
            {text('Atto di bilancio EQ 2025', instruction.eqSource, eqSource => change({}, { eqSource }))}
            {(facts.altreRisorse2025DaSottrarre ?? 0) > 0 && <>
              {amount('Altre risorse già computate nella base 2025 (€)', facts.altreRisorse2025DaSottrarre, path + 'altreRisorse2025DaSottrarre', value => changeBasis('altreRisorse2025DaSottrarre', value))}
              {text('Fonte delle altre quote 2025', instruction.adjustmentsSource, adjustmentsSource => change({}, { adjustmentsSource }))}
            </>}
            {annual.entityClassification?.entityType === 'COMUNE' && <>
              {amount('Quote 2025–2026 già cedute dal Comune (€)', instruction.outgoingPrior, path + 'instruction2027.outgoingPrior', outgoingPrior => change({}, { outgoingPrior }))}
              {text('Atti delle cessioni pregresse', instruction.outgoingSource, outgoingSource => change({}, { outgoingSource }))}
            </>}
          </div>
        </details>}
        {transfer && <div className="grid gap-2 sm:grid-cols-2">
          {amount('Totale cumulativo trasferibile documentato (€)', instruction.transferCeiling, path + 'instruction2027.transferCeiling', transferCeiling => change({}, { transferCeiling }))}
          <label><input type="checkbox" checked={instruction.transferVerified ?? !!(instruction.transferActs?.trim() && instruction.donorReview?.trim() && instruction.receiverReview?.trim())} onChange={e => change({}, { transferVerified: e.target.checked })} /> Cessione, riduzione permanente e riscontro del ricevente verificati</label>
          {text('Atti di cessione dei Comuni aderenti e importi', instruction.transferActs, transferActs => change({}, { transferActs }))}
          {text('Certificazioni dei Comuni sulla riduzione permanente', instruction.donorReview, donorReview => change({}, { donorReview }))}
          {text('Riscontro dell’ente ricevente', instruction.receiverReview, receiverReview => change({}, { receiverReview }))}
        </div>}
        <div className="grid gap-2 sm:grid-cols-2">
          {amount('Quota D.L. 25 già compresa nella stabile 2026 (€)', facts.priorCumulativeApplied, path + 'priorCumulativeApplied', value => change({ priorCumulativeApplied: value }))}
          {text('Fonte della quota già consolidata o dello zero', facts.priorStockProvenance, priorStockProvenance => change({ priorStockProvenance }))}
          <label>Decisione dell’ente per il 2027<select className={input} value={instruction.decision ?? ''} onChange={event =>
            change({}, { decision: (event.target.value || undefined) as Dl25Instruction2027['decision'] })}>
            <option value="">Da acquisire</option><option value="NOT_EXERCISED">Facoltà non esercitata</option>
            <option value="ADDITIONAL">Nuovo incremento aggiuntivo</option><option value="TOTAL">Importo complessivo che comprende la quota pregressa</option>
          </select></label>
          {text('Atto o riscontro della decisione 2027', priorEvidence?.source, value => change({}, {}, value))}
          {(instruction.decision !== 'NOT_EXERCISED' || (view.gross ?? 0) > 0) && amount('Importo dell’atto destinato al Fondo dipendenti (€)', view.gross,
            'fondoAccessorioDipendenteData.' + amountKey, value => {
              dispatch({ type: 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA', payload: { [amountKey]: value, st_incrementoDecretoPA: undefined } });
              change({});
            })}
        </div>
        <details className="rounded border p-3">
          <summary className="cursor-pointer font-medium">Sostenibilità finanziaria 2027</summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {direct && <>
              {amount('Valore soglia della spesa di personale (€)', instruction.spendingLimit, path + 'instruction2027.spendingLimit', spendingLimit => change({}, { spendingLimit }))}
              {amount('Spesa di personale dopo l’incremento (€)', instruction.spendingAfter, path + 'instruction2027.spendingAfter', spendingAfter => change({}, { spendingAfter }))}
              {text('Prospetto e verifica dei vincoli di spesa di personale', instruction.personnelSource, personnelSource => change({}, { personnelSource }))}
            </>}
            <label><input type="checkbox" checked={instruction.budgetVerified ?? !!instruction.budgetReview?.trim()} onChange={e => change({}, { budgetVerified: e.target.checked })} /> Equilibrio pluriennale asseverato dal revisore</label>
          {text('Asseverazione dell’equilibrio pluriennale', instruction.budgetReview, budgetReview => change({}, { budgetReview }))}
          </div>
        </details>
        <div className="space-y-2">
          <p>Il D.L. 25/2025 finanzia la stabile del Fondo dipendenti. Posizione e risultato 2027 sono iscritti nel bilancio EQ. La variazione con contestuale riduzione del Fondo registrata lì è {money(eq.ris_incrementoConRiduzioneFondoDipendenti)}. L’eventuale accordo integrativo va documentato con la corrispondente riduzione.</p>
          <button type="button" className={link} onClick={() => {
            trackArt23Correction({ key: state.hydratedSnapshotKey!, sourceId: 'istruttoria-dl25-2027' });
            void setScopeAndTab(NavigationScope.FONDO, 'fondoEQ');
          }}>Apri la scheda EQ 2027</button>
        </div>
        {view.issues.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-amber-900">{view.issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
        <div className="flex flex-wrap gap-3">
          <button type="button" className={btn} disabled={!view.ready || instruction.confirmed}
            onClick={() => change({}, { confirmed: true })}>Conferma istruttoria</button>
          <button type="button" className={link} onClick={async () => {
            const result = await saveState();
            setSaved(result.success ? 'Istruttoria salvata nella pratica 2027.' : result.error ?? 'Salvataggio da verificare.');
          }}>Salva istruttoria</button>
          <button type="button" className={link} onClick={() => focusArt23Source('totale-stabile-2027')}>Torna al totale stabile</button>
        </div>
        {saved && <p role="status">{saved}</p>}
      </>}
    </div>
  </details>;
}
