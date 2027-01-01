import { fund2027Input, fund2027LinkBtn, fund2027Panel, fund2027PrimaryBtn, fund2027Surface } from './fund2027Appearance';
import { DocumentReference2027 } from './DocumentReference2027';
import { useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import type { AnnualData, NormativeData } from '../domain';
import { normalizeInput } from '../application/input/inputNormalizer';
import { hasArt33Evidence, resolveFundArt33Instruction } from '../logic/shared/art33FundInstruction';
import { calculateArt23Fte, requiresPayslipConfirmation } from '../logic/shared/art23Fte';
import { Art23EmployeeEntryPage } from '../pages/Art23EmployeeEntryPage';
import { formatCurrency } from '../utils/formatters';
import { MonetaryInput } from './shared/MonetaryInput';
import { focusArt23Source } from './art23Navigation';
import { Art33PersonnelPrefill2027 } from './Art33PersonnelPrefill2027';
import { art33PersonnelReviewOutdated, buildArt33PersonnelPreview, reconcileArt33Personnel } from '../logic/shared/art33PersonnelReview';

const field = fund2027Input;
const fte = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 4 });
const missing: Record<string, string> = {
  ART33_FRD2018_MISSING: 'Acquisisci dal prospetto dell’ente le risorse pertinenti del Fondo 2018.',
  ART33_EQ2018_MISSING: 'Acquisisci dal prospetto dell’ente le risorse per le posizioni organizzative 2018 oppure documenta che erano pari a zero.',
  ART33_MANUAL_FTE2018_MISSING: 'Inserisci la consistenza equivalente al 31 dicembre 2018.',
  ART33_MANUAL_FTE_CURRENT_MISSING: 'Inserisci la consistenza equivalente del 2027. Usa zero solo se attestato.',
  ART33_PERSONALE_CURRENT_MISSING: 'Completa il dettaglio del personale 2027 o registra una consistenza aggregata documentata.',
  ART33_PERSONALE2018_MISSING_OR_ZERO: 'Verifica il personale di riferimento 2018. Una consistenza assente o pari a zero non consente di calcolare il valore medio pro capite.',
  ART33_ANALYTICAL_FIELDS_MISSING: 'Completa le percentuali di servizio e verifica i cedolini utili 2027 nel dettaglio.',
  ART33_PERSONNEL_REVIEW_OUTDATED: 'L’elenco del personale è cambiato. Rivedi la platea e riconferma i cedolini interessati.',
  ART33_ANALYTICAL_FTE_INVALID: 'Verifica le percentuali di servizio e i cedolini utili nel dettaglio analitico.',
  ART33_MANUAL_FTE_INVALID: 'Verifica che le consistenze aggregate siano numeri non negativi.',
};

export function Art33Instruction2027({ normative, defaultOpen = false }: { normative: NormativeData; defaultOpen?: boolean }) {
  const { state, dispatch, persistence, saveState } = useAppContext();
  const [detailOpen, setDetailOpen] = useState(false);
  const [preview, setPreview] = useState<{ scope: string; userId: string; data: ReturnType<typeof buildArt33PersonnelPreview> }>();
  const [userToggledSources, setUserToggledSources] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [countDraft, setCountDraft] = useState<{ key: string; value: string }>();
  const [message, setMessage] = useState('');
  const fund = state.fundData;
  const { annualData: annual, historicalData: history } = fund;
  const evidence = annual.art33Evidence ?? {};
  const hasAnyArt33Source = Boolean(
    evidence.eligibilityNote?.trim() ||
    evidence.fundSource?.trim() ||
    evidence.poSource?.trim() ||
    evidence.staff2018Source?.trim() ||
    evidence.staff2027Source?.trim()
  );
  const sourcesVisible = userToggledSources ?? hasAnyArt33Source;
  const input = normalizeInput(fund);
  const { policy, manual, adjustment } = resolveFundArt33Instruction(input, normative.riferimenti_normativi);
  const manualCurrent = input.calculatedInputs.manualDipendentiEquivalentiAnnoRif;
  const details = 'details' in adjustment ? adjustment.details : undefined;
  const closed = fund.metadata?.snapshotStatus !== 'OPEN';
  const scope = state.currentEntity?.id + ':2027';
  const canPrefill = !closed && annual.annoRiferimento === 2027 && state.hydratedSnapshotKey === scope && !persistence?.blocked;
  const personnel = fund.personaleServizio?.dettagli ?? [];
  const reviewOutdated = art33PersonnelReviewOutdated(annual, personnel);
  const previewInScope = preview?.scope === scope && preview.userId === state.currentUser.id && canPrefill;
  const town = policy.effectiveEntityType === 'COMUNE';
  const mountain = policy.effectiveEntityType === 'COMUNITA_MONTANA';
  const changeAnnual = (patch: Partial<AnnualData>) => dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: patch });
  const edit = (patch: NonNullable<AnnualData['art33Evidence']>) =>
    changeAnnual({ art33Evidence: { ...evidence, ...patch } });
  const note = (label: string, value: string | undefined, change: (value: string) => void) =>
    <label>{label}<input className={field} value={value ?? ''} placeholder="Da acquisire" onChange={event => change(event.target.value)} /></label>;
  const amount = (label: string, key: 'fondoPersonaleNonDirEQ2018_Art23' | 'fondoEQ2018_Art23') =>
    <label>{label}<MonetaryInput acceptLocaleDecimal className={field} monetaryPath={'historicalData.' + key}
      value={history[key] ?? ''} placeholder="Da acquisire" onChange={event => dispatch({ type: 'UPDATE_HISTORICAL_DATA',
        payload: { [key]: event.target.value === '' ? undefined : Number(event.target.value) } })} /></label>;
  const count = (label: string, key: 'manualDipendentiEquivalenti2018' | 'manualDipendentiEquivalentiAnnoRif', value?: number) =>
    <label>{label}<input className={field} type="number" min="0" step="any"
      value={countDraft?.key === key ? countDraft.value : value == null ? '' : Number(value.toFixed(4))}
      onBlur={() => setCountDraft(undefined)}
      placeholder="Da acquisire" onChange={event => {
      const raw = event.target.value;
      if (raw === '' || (Number.isFinite(Number(raw)) && Number(raw) >= 0)) {
        setCountDraft({ key, value: raw });
        changeAnnual({ [key]: raw !== '' ? Number(raw) : key === 'manualDipendentiEquivalentiAnnoRif' ? null : undefined });
      }
    }} /></label>;
  const analytic2018 = calculateArt23Fte(annual.personale2018PerArt23, 'REFERENCE_2018');
  const analyticCurrent = calculateArt23Fte(annual.personaleAnnoRifPerArt23, 'CURRENT_YEAR');
  const analyticCurrentReady = !reviewOutdated && !!annual.personaleAnnoRifPerArt23?.length && !analyticCurrent.issues.length
    && annual.personaleAnnoRifPerArt23.every(row => row.partTimePercentage != null && row.cedoliniEmessi != null && !requiresPayslipConfirmation(row));
  const documented = hasArt33Evidence(evidence);
  const difference = (value: number | undefined, analytic: number, hasDetail: boolean) =>
    value != null && hasDetail && Math.abs(value - analytic) > 0.000001 ? fte.format(value - analytic) : undefined;
  const diff2018 = difference(annual.manualDipendentiEquivalenti2018, analytic2018.totalFte, !!annual.personale2018PerArt23?.length && !analytic2018.issues.length);
  const diffCurrent = difference(manualCurrent, analyticCurrent.totalFte, analyticCurrentReady);
  return <details id="istruttoria-art33-2027" open={defaultOpen || undefined} className={fund2027Surface}>
    <summary className="cursor-pointer text-[15px] font-semibold flex flex-wrap items-center justify-between gap-2">
      <span>Adeguamento del limite per variazione del personale (Art. 33 D.L. 34/2019)</span>
      <span className="text-[12.5px] font-normal text-slate-600 fp-tabular">
        {details ? formatCurrency(adjustment.importo) : policy.action === 'SKIP' ? 'Non applicato' : 'Da determinare'}
      </span>
    </summary>
    <fieldset disabled={closed || saving} className="mt-4 space-y-4">
      <legend className="sr-only">Istruttoria art. 33 per il 2027</legend>
      <p>{policy.applicability.reason}</p>
      {mountain && <p role="status">Questione da istruire. Acquisisci la base giuridica specifica dell’ente, il prospetto di calcolo e il riscontro del revisore prima di utilizzare un adeguamento.</p>}
      {policy.applicability.status === 'NEEDS_MANUAL_REVIEW' && <label>Esito della verifica di applicabilità<select className={field}
        value={annual.art33ManualDecision ?? ''} onChange={event => changeAnnual({ art33ManualDecision: (event.target.value || undefined) as AnnualData['art33ManualDecision'] })}>
        <option value="">Da istruire</option><option value="APPLY">Applicare secondo la verifica dell’ente</option><option value="DO_NOT_APPLY">Non applicare secondo la verifica dell’ente</option>
      </select></label>}
      {annual.art33ManualDecision && <p>Decisione manuale registrata · {annual.art33ManualDecision === 'APPLY' ? 'Applicare' : 'Non applicare'}. {policy.reason}</p>}
      {policy.action === 'APPLY' && <>
        <h3 className="font-semibold">Risorse 2018 pertinenti</h3>
        <p>Indica le risorse pertinenti del Fondo del comparto e le quote per posizione e risultato delle PO, escludendo le poste estranee al limite. Usa la stessa platea nel Fondo e nelle consistenze.</p>
        {annual.hasDirigenza === true && <p>Per il Fondo dirigenza acquisisci la verifica separata della base e della platea. Questa istruttoria calcola il comparto.</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {amount('Fondo 2018 pertinente (€)', 'fondoPersonaleNonDirEQ2018_Art23')}
          {amount('Posizioni organizzative 2018 (€)', 'fondoEQ2018_Art23')}
          {note('Perimetro delle risorse e del personale', evidence.perimeter, perimeter => edit({ perimeter }))}
        </div>
        <h3 className="font-semibold">Personale di riferimento</h3>
        <p>Per il 2018 considera il personale in servizio al 31 dicembre, con l’orario di ciascuno. Per il 2027 usa i cedolini utili su dodici, ponderati per l’orario. Per assunzioni e cessazioni conta il periodo di servizio. Verifica la platea destinataria delle risorse e documenta i casi con contratti o periodi diversi. Se i cedolini sono frazionati o l’orario varia, usa la consistenza equivalente di un prospetto ponderato.</p>
        <label><input type="checkbox" checked={manual} onChange={event => changeAnnual({ isArt23FteManualMode: event.target.checked })} /> Usa consistenze equivalenti da un prospetto dell’ente</label>
        <div className="grid gap-3 md:grid-cols-2">
          {manual ? <>
            {count('Personale equivalente al 31 dicembre 2018', 'manualDipendentiEquivalenti2018', annual.manualDipendentiEquivalenti2018)}
            {count('Personale equivalente 2027', 'manualDipendentiEquivalentiAnnoRif',
              manualCurrent)}
          </> : <>
            <p>Personale al 31 dicembre 2018 · {annual.personale2018PerArt23?.length && !analytic2018.issues.length && annual.personale2018PerArt23.every(row => row.partTimePercentage != null) ? fte.format(analytic2018.totalFte) : 'Da acquisire o verificare'}</p>
            <p>Personale equivalente 2027 · {analyticCurrentReady ? fte.format(analyticCurrent.totalFte) : 'Da acquisire o verificare'}</p>
          </>}
          {note('Periodo e criterio del prospetto 2027', evidence.staff2027Period, staff2027Period => edit({ staff2027Period }))}
          <label>Natura dei dati 2027<select className={field} value={evidence.staff2027Kind ?? ''} onChange={event =>
            edit({ staff2027Kind: (event.target.value || undefined) as NonNullable<AnnualData['art33Evidence']>['staff2027Kind'] })}>
            <option value="">Da acquisire</option><option value="forecast">Previsione</option><option value="actual">Consuntivo</option>
          </select></label>
        </div>
        <button type="button" className="underline" onClick={() => setDetailOpen(true)}>Apri il dettaglio del personale</button>
        <div className="space-y-2">
          <button type="button" className={fund2027PrimaryBtn}
            disabled={!canPrefill || (!personnel.length && !annual.art33PersonnelReview?.length)}
            onClick={() => setPreview({ scope, userId: state.currentUser.id, data: buildArt33PersonnelPreview(annual, personnel) })}>
            Precompila da Personale in servizio
          </button>
          {reviewOutdated && <p role="status" className="text-sm font-semibold text-amber-900">{missing.ART33_PERSONNEL_REVIEW_OUTDATED}</p>}
          {manual && (personnel.length > 0 || !!annual.art33PersonnelReview?.length) &&
            <p className="text-sm text-slate-700">La precompilazione aggiorna il dettaglio 2027. La modalità aggregata resta selezionata.</p>}
        </div>
        {(diff2018 || diffCurrent) && <p>Scostamento del prospetto aggregato dal dettaglio · {diff2018 && '2018 ' + diff2018 + ' unità. '}{diffCurrent && '2027 ' + diffCurrent + ' unità.'} Verifica quale consistenza è documentata.</p>}
        {annual.manualDipendentiEquivalenti2018 != null && !manual && <p>Il dato aggregato 2018 resta disponibile passando alla modalità da prospetto.</p>}
      </>}
      <div className="pt-1">
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
            checked={sourcesVisible}
            onChange={event => setUserToggledSources(event.target.checked)}
          />
          <span>Vuoi introdurre le fonti del quadro documentale?</span>
          <span className="text-slate-400">(facoltativo)</span>
        </label>
        {sourcesVisible && (
          <div className="mt-3 space-y-2 rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-3">
            {note('Riferimento o verifica del regime', evidence.eligibilityNote, eligibilityNote => edit({ eligibilityNote }))}
            <DocumentReference2027 label="Fonte Fondo 2018" value={evidence.fundSource} onChange={fundSource => edit({ fundSource })} />
            <DocumentReference2027 label="Fonte posizioni organizzative 2018" value={evidence.poSource} onChange={poSource => edit({ poSource })} />
            <DocumentReference2027 label="Fonte personale 2018" value={evidence.staff2018Source} onChange={staff2018Source => edit({ staff2018Source })} />
            <DocumentReference2027 label="Fonte personale 2027" value={evidence.staff2027Source} onChange={staff2027Source => edit({ staff2027Source })} />
          </div>
        )}
      </div>
      <div className={`${fund2027Panel} fp-tabular`} aria-live="polite">
        {evidence.staff2027Kind === 'forecast' && policy.action === 'APPLY' && <p className="font-semibold">Stima 2027 da verificare a consuntivo</p>}
        {evidence.staff2027Kind === 'actual' && details && <p className="font-semibold">{documented ? 'Consuntivo 2027' : 'Consuntivo 2027 · Dati da completare'}</p>}
        {details && <>
          <p>Base 2018 {formatCurrency(details.base)} ÷ {fte.format(details.fte2018)} unità = {formatCurrency(details.mean)} pro capite.</p>
          <p>Consistenza 2027 {fte.format(details.fteCurrent)} unità. Variazione {fte.format(details.variation)} unità.</p>
          <p data-testid="art33-2027-outcome">Adeguamento massimo del limite · <strong>{formatCurrency(adjustment.importo)}</strong></p>
          {town && details.variation < 0 && <p>Il personale è diminuito. Per il Comune opera la salvaguardia del limite iniziale.</p>}
          {details.variation === 0 && <p>La consistenza è invariata. L’adeguamento è pari a zero.</p>}
          {(!documented || !evidence.staff2027Kind) && <p>Completa periodo, perimetro e natura dei dati prima di utilizzare l’esito.</p>}
        </>}
        {!details && <p data-testid="art33-2027-outcome">{policy.action === 'SKIP' ? 'Adeguamento ordinario non applicato' : 'Adeguamento non determinabile'}</p>}
        {adjustment.missingPrerequisites.length > 0 && <ul className="list-disc pl-5">{adjustment.missingPrerequisites.map(code => <li key={code}>{missing[code] ?? policy.reason}</li>)}</ul>}
      </div>
      <p className="text-xs text-slate-600">Per iscrivere una risorsa occorrono il relativo titolo e lo stanziamento. L’incremento facoltativo del D.L. 25/2025 ha una propria istruttoria.</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={fund2027PrimaryBtn} onClick={async () => {
          setSaving(true);
          try {
            const saved = await saveState();
            setMessage(saved.success ? 'Istruttoria salvata nella pratica 2027.' : saved.error ?? 'Salvataggio da verificare.');
          } finally { setSaving(false); }
        }}>Salva istruttoria</button>
        <button type="button" className={fund2027LinkBtn} onClick={() => focusArt23Source('verifica-art23-2027')}>Torna alla verifica complessiva</button>
      </div>
      {message && <p role="status">{message}</p>}
    </fieldset>
    {preview && previewInScope && <Art33PersonnelPrefill2027 preview={preview.data}
      outdated={buildArt33PersonnelPreview(annual, personnel).basis !== preview.data.basis}
      onClose={() => setPreview(undefined)} onApply={choices => {
        const newIds = Object.fromEntries(preview.data.rows.map(row => [row.employee.id, crypto.randomUUID()]));
        if (!reconcileArt33Personnel(annual, personnel, choices, preview.data.basis, newIds)) return false;
        dispatch({ type: 'RECONCILE_ART33_PERSONNEL_2027', payload: { scope, userId: state.currentUser.id,
          basis: preview.data.basis, choices, newIds } });
        setPreview(undefined);
        setDetailOpen(true);
        return true;
      }} />}
    {detailOpen && !closed && <Art23EmployeeEntryPage onClose={() => setDetailOpen(false)} />}
  </details>;
}
