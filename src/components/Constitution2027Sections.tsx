import { fundMessage } from '../domain/fundMessages';
import { confirmationAfterEdit } from '../domain/documentReferences2027';
import { useEffect, useState } from 'react';
import { type Current2027Evidence } from '../domain/current2027';
import { reconcileCompartmentOpening } from '../domain/compartmentOpening2027';
import { constitutionAdoptionLabel, isAdoptedConstitution, isDocumentedConstitution } from '../logic/distribution/uses2027';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope } from '../domain';
import { compareConstitution2027, constitutionReport2027, constitutionSource2027 as route } from '../logic/calculation/constitutionReport2027';
import { presentArt23Verification } from '../domain/art23Verification';
import {
  findStatutoryLaw,
  heterofinancingRequirements,
  nonReductionItems,
  resolveFixedLimitTreatment,
  STATUTORY_LAW_OTHER_LABEL,
  variableCatalog,
  variableTitles,
  type Constitution2027,
  type FundReduction2027,
  type SplitEvidence2027,
  type VariableCatalogEntry,
  type VariableEvidence2027,
  type VariableKind,
  type VariableResource2027,
} from '../domain/constitution2027';
import { FundReductionPanel } from './FundReductionPanel';
import { StatutoryLawResourceModal } from './StatutoryLawResourceModal';
import { affectsArt23, legacyVariableKinds, resolveReduction2027, resolveSplit2027, savingsId, split2018Fad, variablePrerequisiteIssue, variableResourceChecks } from '../logic/calculation/constitution2027';
import { resolveOvertime2027 } from '../logic/calculation/overtime2027';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters';
import { focusArt23Source, trackArt23Correction } from './art23Navigation';
import { MonetaryInput } from './shared/MonetaryInput';
import { DocumentReference2027 } from './DocumentReference2027';
import {
  fund2027Input,
  fund2027LinkBtn,
  fund2027Panel,
  fund2027PrimaryBtn,
  fund2027SecondaryBtn,
  fund2027Surface,
  fund2027TableHead,
} from './fund2027Appearance';
import { ScrollableTable } from './shared/ScrollableTable';
import { SlideOverDrawer } from './shared/SlideOverDrawer';
import { StatusAlert } from './shared/StatusAlert';

const input = fund2027Input;
const link = fund2027LinkBtn;
const btn = fund2027PrimaryBtn;
const block = 'space-y-3 rounded-[8px] border border-slate-200 bg-white p-3.5';
const path = 'annualData.costituzione2027.';
const money = (value?: number | null) => value == null ? 'Da acquisire' : formatCurrency(value);
const sum = FinancialMath.sumAll;
function editVariable<T extends VariableEvidence2027>(
  row: T, patch: Partial<T>, qualified: boolean, previousAmount?: number | null,
): T {
  const confirmed = patch.confirmed ?? confirmationAfterEdit(patch, row.confirmed && qualified);
  return {
    ...row, ...patch, confirmed,
    reconfirmationAmount: confirmed ? undefined : row.reconfirmationAmount
      ?? (row.confirmed && qualified ? previousAmount ?? undefined : undefined),
  };
}
const reconfirmationLabel = (row: VariableEvidence2027) =>
  !row.confirmed && row.reconfirmationAmount != null
    ? 'Modificata · da riconfermare · ' + money(row.reconfirmationAmount) + ' temporaneamente esclusi'
    : undefined;
const sourceButton = (title: string, id: string) => <button type="button" className={link} onClick={() => focusArt23Source(id)}>{title}</button>;
const statutoryKinds = ['a', 'e', 'f', 'messi', 'gioco', 'regione'] as const;
const variableRegimeBadge: Record<VariableCatalogEntry['limitRegime'], string> = {
  EXCLUDED: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  SUBJECT: 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]',
  CONDITIONAL: 'bg-sky-50 text-sky-900 border border-sky-200',
  BY_LAW: 'bg-slate-100 text-slate-800 border border-slate-200',
};

export function Constitution2027Sections({
  sectionMode = 'all',
  searchQuery = '',
  defaultOpen = false,
}: {
  sectionMode?: 'all' | 'variables' | 'reductions' | 'prospectus';
  searchQuery?: string;
  defaultOpen?: boolean;
} = {}) {
  const { state, dispatch, saveState, setScopeAndTab } = useAppContext();
  const [notice, setNotice] = useState('');
  const [revisionReason, setRevisionReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [userToggledPerimeterSource, setUserToggledPerimeterSource] = useState<boolean | null>(null);
  const [docSourcesOpen, setDocSourcesOpen] = useState<Record<string, boolean>>({});
  const [statutoryModalOpen, setStatutoryModalOpen] = useState(false);
  const [editingStatutoryRow, setEditingStatutoryRow] = useState<VariableResource2027 | undefined>(undefined);
  const [editingReductionRow, setEditingReductionRow] = useState<FundReduction2027 | undefined>(undefined);
  const [reductionDrawerOpen, setReductionDrawerOpen] = useState(false);
  const [variableFilter, setVariableFilter] = useState<'all' | 'subject' | 'excluded' | 'pending'>('all');
  const [prospectusFilter, setProspectusFilter] = useState<'all' | 'stable' | 'variable' | 'reduction' | 'subject'>('all');
  const showVariables = sectionMode === 'all' || sectionMode === 'variables';
  const showReductions = sectionMode === 'all' || sectionMode === 'reductions';
  const showProspectus = sectionMode === 'all' || sectionMode === 'prospectus';
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const fund = state.fundData;
  const annual = fund.annualData;
  const active = annual.costituzione2027 != null;
  const data = annual.costituzione2027 ?? {};
  const perimeterSourceVisible = userToggledPerimeterSource ?? Boolean(data.perimeterAct?.trim());
  const isDocSourceOpen = (key: string, hasValue: boolean) => docSourcesOpen[key] ?? hasValue;
  const renderOptionalDocSource = (
    key: string,
    hasValue: boolean,
    toggleLabel: string,
    content: JSX.Element
  ) => {
    const visible = isDocSourceOpen(key, hasValue);
    return (
      <div className="pt-1">
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
            checked={visible}
            onChange={event => setDocSourcesOpen(prev => ({ ...prev, [key]: event.target.checked }))}
          />
          <span>{toggleLabel}</span>
          <span className="text-slate-400">(facoltativo)</span>
        </label>
        {visible && (
          <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            {content}
          </div>
        )}
      </div>
    );
  };
  const overtime = resolveOvertime2027(annual, fund.fondoAccessorioDipendenteData);
  const constitution = constitutionReport2027(state.calculationResult);
  const { report, ledger, reductionAmount, stable, variable, expenses, verifiedEconomicTotal, knownSubject, subjectPending } = constitution;
  const verdict = presentArt23Verification(state.calculationResult);
  const opening = annual.aperturaFondo2027;
  const history = fund.historicalData.quadroStorico2016;
  const scorporo = opening && reconcileCompartmentOpening(opening);
  const { pending: pendingEconomicItems, provisional, fund: comparisonFund, difference, direction } =
    compareConstitution2027(constitution, data.enactedTotal);
  const constituted = isDocumentedConstitution(annual, ledger);
  const adopted = isAdoptedConstitution(annual);
  const actComplete = adopted && Boolean(data.constitutiveAct?.trim()) && data.enactedTotal != null;
  const [recordedActLocked, setRecordedActLocked] = useState(actComplete);
  // Reopening another practice resets the guard against overwriting a recorded act.
  useEffect(() => { setRecordedActLocked(actComplete); setRevisionReason(''); }, [state.hydratedSnapshotKey]);
  const adoptedActRecorded = recordedActLocked && actComplete;
  const comparison = data.enactedTotal == null ? 'Inserisci il totale della determina per calcolare lo scarto.'
    : direction ?? 'Inserisci gli importi del Fondo per calcolare lo scarto in bozza.';
  const calculation = state.calculationResult?.compliance.art23c2;
  const verifyingReduction = ledger?.entries.every(row => row.status === 'VALID' || !affectsArt23(row) || row.id.startsWith('ART37_CUT:'));
  const relevantMargin = calculation && !constitution.stale
    && (verdict.ready || calculation.review2027?.limitReady && verifyingReduction)
    ? calculation.delta : undefined;
  const targets = report.rows.filter(row => row.operation === 'ADDITION' && ((row.amount ?? 0) > 0 || data.reductions?.some(cut => cut.target === row.id)));
  const validSubjectTargets = targets.filter(row => row.status === 'VALID' && row.art23Treatment === 'SUBJECT');
  const subjectCapAvailable = validSubjectTargets.length > 0
    ? sum(...validSubjectTargets.map(row => row.amount ?? 0))
    : undefined;
  const editable = fund.metadata?.snapshotStatus === 'OPEN' && !saving;
  const autoEqReduction = Math.max(0, fund.fondoElevateQualificazioniData?.ris_incrementoConRiduzioneFondoDipendenti ?? 0);
  const hasManualD08 = (data.reductions ?? []).some(item => item.code === 'D.08');
  const update = (patch: Partial<Constitution2027>) => dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { costituzione2027: { ...data, ...patch } } });
  const dipendenteReview = annual.quadroRisorse2027 ?? {};
  const dipendenteEvidence: Current2027Evidence = dipendenteReview.evidence?.dipendente ?? {};
  const editDipendenteEvidence = (patch: Partial<Current2027Evidence>) =>
    dispatch({
      type: 'UPDATE_ANNUAL_DATA',
      payload: {
        quadroRisorse2027: {
          ...dipendenteReview,
          evidence: {
            ...dipendenteReview.evidence,
            dipendente: { ...dipendenteEvidence, ...patch },
          },
        },
      },
    });
  const updateWithStatutorySync = (
    patch: Partial<Constitution2027>,
    syncRow?: { id: string; prevAmount?: number; nextAmount?: number; removed?: boolean }
  ) => {
    const existingRows = annual.riparto2027?.rows;
    if (!syncRow || !existingRows?.length) {
      update(patch);
      return;
    }
    const targetId = 'vincolo:ART37_VAR:' + syncRow.id;
    let changed = false;
    const nextAllocationRows = existingRows.flatMap(item => {
      if (item.id !== targetId) return [item];
      if (syncRow.removed) {
        if (item.agreed == null && item.paid == null) {
          changed = true;
          return [];
        }
        return [item];
      }
      if (item.paid != null || syncRow.nextAmount === syncRow.prevAmount) return [item];
      changed = true;
      return [{
        ...item,
        proposed: syncRow.nextAmount,
        ...(item.agreed != null && item.agreed === syncRow.prevAmount ? { agreed: syncRow.nextAmount } : {}),
      }];
    });
    if (!changed) {
      update(patch);
      return;
    }
    dispatch({
      type: 'UPDATE_ANNUAL_DATA',
      payload: {
        costituzione2027: { ...data, ...patch },
        riparto2027: { ...annual.riparto2027, rows: nextAllocationRows },
      },
    });
  };
  const text = (label: string, value: string | undefined, edit: (value: string) => void) =>
    <label>{label}<input className={input} placeholder="Da acquisire" value={value ?? ''} onChange={event => edit(event.target.value)} /></label>;
  const amount = (label: string, value: number | undefined, policy: string, edit: (value?: number) => void) =>
    <label>{label}<MonetaryInput className={input} monetaryPath={policy} acceptLocaleDecimal placeholder="Da acquisire"
      value={value ?? ''} onChange={event => edit(event.target.value === '' ? undefined : Number(event.target.value))} /></label>;
  async function save() {
    setSaving(true);
    setNotice('');
    try {
      const result = await saveState();
      if (result.success) setRecordedActLocked(actComplete);
      setNotice(result.success ? 'Prospetto salvato nella pratica 2027.' : result.error ?? 'Salvataggio da verificare.');
    } finally { setSaving(false); }
  }
  function split(year: 2018 | 2021) {
    const prior = year === 2018;
    const letter = prior ? 'b' : 'c';
    const name = prior ? 'split2018' : 'split2021';
    const current = resolveSplit2027(annual, year);
    const edit = (value: Partial<SplitEvidence2027>, patch?: Partial<typeof annual>) => dispatch({
      type: 'UPDATE_ANNUAL_DATA', payload: { ...patch, costituzione2027: { ...data, [name]: { ...current.evidence, confirmed: confirmationAfterEdit(value, current.evidence?.confirmed), ...value } } },
    });
    const fad = fund.fondoAccessorioDipendenteData;
    const previousEq = prior ? fund.fondoElevateQualificazioniData.ris_incremento022MonteSalari2018
      : fund.fondoElevateQualificazioniData.va_incremento022_ms2021_eq;
    const previous = prior ? fad[split2018Fad]
      : fad.vn_art58c2_CCNL2026_incremento022_MS2021 ?? fad.vn_art58c2_incremento_max022_ms2021 ?? fad.vn_art58c2_incremento_max022_ms2021_anno2025;
    const splitMeta = variableCatalog[letter];
    const splitRef = splitMeta.reference;
    const noDirigenza = annual.hasDirigenza === false;
    const canConfigureDerogation = noDirigenza || current.evidence.derogationArt23c8 === true;
    const derogationChecked = current.evidence.derogationArt23c8 === true;
    return <details id={'riparto-' + year} className={block} data-testid={'split-' + year}>
      <summary className="cursor-pointer font-semibold">
        {letter}) {variableTitles[letter]}
        <span className="ml-1.5 text-xs font-normal text-slate-500">({splitMeta.shortRef})</span>
        <span className={`ml-2 inline-block rounded px-2 py-0.5 text-xs font-semibold ${variableRegimeBadge[splitMeta.limitRegime]}`}>
          {splitMeta.limitLabel}
        </span>
      </summary>
      <p className="text-xs text-slate-700">
        <strong>Riferimento contrattuale:</strong> {splitRef}.{' '}
        <strong>Limite art. 23, c. 2:</strong> {splitMeta.limitReference}
      </p>
      <p className="text-xs text-slate-700">
        Riparto proporzionale ordinario tra Fondo dipendenti ed EQ sui prospetti{' '}
        {prior ? '2021' : '2024'}. La quota EQ resta nel bilancio EQ. Nei soli <strong>enti privi di dirigenza</strong> è ammessa dal
        2027 la deroga alla proporzione ex art. 23, commi 8 e 9, CCNL 28.10.2026.
      </p>
      {((previous ?? 0) > 0 || (previousEq ?? 0) > 0) && !current.qualified && <div>
        <p>Quote del catalogo 2027 da riconciliare · Fondo {money(previous)} · EQ {money(previousEq)}.</p>
        {current.amount == null && previous != null && previousEq != null && <button type="button" className={link}
          onClick={() => edit({ amount: sum(previous, previousEq) })}>Riprendi lo stanziamento dalle quote esistenti</button>}
      </div>}
      <div className="grid gap-2 sm:grid-cols-2">
        {amount('Monte salari ' + year, current.salary, prior ? path + name + '.salary' : 'annualData.ccnl2024.monteSalari2021',
          value => prior ? edit({ salary: value }) : edit({}, { ccnl2024: { ...annual.ccnl2024, monteSalari2021: value } }))}
        {amount('Base di riparto Fondo ' + (prior ? 2021 : 2024), current.staffBase, prior ? path + name + '.staffBase' : 'annualData.ccnlRecovery.fondoRisorseDecentrate2024',
          value => prior ? edit({ staffBase: value }) : edit({}, { ccnlRecovery: { ...annual.ccnlRecovery, fondoRisorseDecentrate2024: value } }))}
        {amount('Base di riparto EQ ' + (prior ? 2021 : 2024), current.eqBase, prior ? path + name + '.eqBase' : 'annualData.ccnlRecovery.risorseEQ2024',
          value => prior ? edit({ eqBase: value }) : edit({}, { ccnlRecovery: { ...annual.ccnlRecovery, risorseEQ2024: value } }))}
        {amount('Stanziamento effettivo 2027', current.amount, path + name + '.amount', value => edit({ amount: value }))}
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5 text-xs">
        <p className="font-semibold text-slate-900">
          Deroga alla ripartizione proporzionale (art. 23, commi 8 e 9, CCNL 28.10.2026)
        </p>
        {annual.hasDirigenza === true && (
          <p className="text-slate-700">
            Ente con dirigenza: si applica il riparto proporzionale ordinario (le deroghe ex art. 23,
            commi 8 e 9, CCNL 28.10.2026 riguardano esclusivamente gli enti privi di dirigenza).
          </p>
        )}
        {annual.hasDirigenza == null && (
          <p className="text-slate-700">
            Per attivare l’eventuale deroga alla proporzione ex art. 23, c. 8, seleziona{' '}
            «Senza dirigenza» in{' '}
            <button
              type="button"
              className="font-semibold text-red-800 underline"
              onClick={() => focusArt23Source('dati-ente-2027')}
            >
              Dati dell’ente
            </button>
            .
          </p>
        )}
        {canConfigureDerogation && (
          <>
            <label className="flex items-start gap-2 cursor-pointer text-slate-900">
              <input
                type="checkbox"
                className="mt-0.5 rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
                checked={derogationChecked}
                onChange={event =>
                  edit(
                    event.target.checked
                      ? { derogationArt23c8: true }
                      : { derogationArt23c8: false, derogationArt23c9: false }
                  )
                }
              />
              <span className="font-medium">
                Applica deroga alla ripartizione proporzionale per le EQ (art. 23, c. 8, CCNL 28.10.2026)
              </span>
            </label>

            {derogationChecked && (
              <div className="space-y-3 border-l-2 border-slate-300 pl-3">
                <div className="grid gap-2 sm:grid-cols-2 items-end">
                  {amount(
                    'Quota destinata alle EQ in deroga (€)',
                    current.evidence.derogationEqAmount,
                    path + name + '.derogationEqAmount',
                    derogationEqAmount => edit({ derogationEqAmount })
                  )}
                  <div className="rounded border border-slate-200 bg-white p-2 text-xs text-slate-700 space-y-0.5">
                    {current.proportionalEq != null && (
                      <p>
                        Quota EQ proporzionale ordinaria:{' '}
                        <strong>{money(current.proportionalEq)}</strong>
                      </p>
                    )}
                    <p>
                      Quota Fondo risultante: <strong>{money(current.fund)}</strong>
                    </p>
                  </div>
                </div>

                <label className="flex items-start gap-2 cursor-pointer text-slate-800">
                  <input
                    type="checkbox"
                    className="mt-0.5 rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
                    checked={current.evidence.derogationAboveMinimaVerified === true}
                    onChange={event =>
                      edit({ derogationAboveMinimaVerified: event.target.checked })
                    }
                  />
                  <span>
                    Esigenza di riconoscere valori di posizione EQ superiori ai minimi contrattuali
                    ex art. 20 (€ 5.000 c. 2 / € 3.000 c. 3) in ragione delle responsabilità assegnate
                  </span>
                </label>

                {current.fullFundZeroWarning && (
                  <p role="alert" className="rounded border border-amber-300 bg-amber-50 p-2 text-amber-950">
                    Attenzione: la deroga ex art. 23, c. 8 ha finalità vincolata e non autorizza a
                    presumere la sottrazione unilaterale dell’intera quota 0,22% al Fondo risorse
                    decentrate; verifica l’eventuale obbligo di contrattazione integrativa ex art. 7,
                    c. 4, lett. u).
                  </p>
                )}

                <div className="rounded border border-sky-200 bg-sky-50/70 p-2.5 text-[11px] text-sky-950 space-y-1">
                  <p>
                    • Le eventuali ulteriori risorse a carico del bilancio per le EQ restano soggette
                    al tetto dell’art. 23, c. 2, D.Lgs. 75/2017 e non determinano il superamento
                    automatico dei massimali individuali EQ.
                  </p>
                  <p>
                    • La deroga alla proporzione (art. 23, c. 8) <strong>non deroga</strong> alla
                    contrattazione integrativa ex art. 7, c. 4, lett. u) se l’incremento delle
                    disponibilità EQ comporta una riduzione del Fondo risorse decentrate.
                  </p>
                </div>

                <label className="flex items-start gap-2 cursor-pointer text-slate-900">
                  <input
                    type="checkbox"
                    className="mt-0.5 rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
                    checked={current.evidence.derogationArt23c9 === true}
                    onChange={event => edit({ derogationArt23c9: event.target.checked })}
                  />
                  <span className="font-medium">
                    Applica anche la deroga alla contrattazione integrativa ex art. 7, c. 4, lett. u)
                    (art. 23, c. 9, CCNL 28.10.2026)
                  </span>
                </label>

                {current.evidence.derogationArt23c9 === true && (
                  <div className="space-y-2 rounded border border-slate-200 bg-white p-2.5">
                    <p className="text-[11px] font-semibold text-slate-700">
                      Presupposti cumulativi obbligatori (art. 23, c. 9):
                    </p>
                    <label className="flex items-start gap-2 cursor-pointer text-slate-800">
                      <input
                        type="checkbox"
                        className="mt-0.5 rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
                        checked={current.evidence.derogationNeverFundedEq === true}
                        onChange={event => edit({ derogationNeverFundedEq: event.target.checked })}
                      />
                      <span>
                        L’ente non ha mai stanziato in precedenza risorse per remunerare incarichi di EQ
                      </span>
                    </label>
                    <label className="flex items-start gap-2 cursor-pointer text-slate-800">
                      <input
                        type="checkbox"
                        className="mt-0.5 rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
                        checked={current.evidence.derogationFirstArt23c1 === true}
                        onChange={event => edit({ derogationFirstArt23c1: event.target.checked })}
                      />
                      <span>
                        È necessario dare attuazione per la prima volta all’art. 23, comma 1
                        (conferimento obbligatorio EQ ai responsabili apicali)
                      </span>
                    </label>
                  </div>
                )}

                {text(
                  'Motivazione sintetica della deroga (facoltativo)',
                  current.evidence.derogationReason,
                  derogationReason => edit({ derogationReason })
                )}
              </div>
            )}
          </>
        )}
      </div>

      {renderOptionalDocSource(
        'split-' + year,
        Boolean(current.evidence.source?.trim() || current.evidence.act?.trim()),
        'Vuoi introdurre i riferimenti documentali del riparto?',
        <>
          <DocumentReference2027 label="Fonti dei prospetti di riparto e monte salari" value={current.evidence.source} onChange={source => edit({ source })} />
          <DocumentReference2027 label="Atto di stanziamento o riscontro di zero" value={current.evidence.act} onChange={act => edit({ act })} />
        </>
      )}
      <p data-testid={'split-values-' + year}>
        Massimo {money(current.maximum)} · Fondo {money(current.fund)} · EQ {money(current.eq)}
        {current.derogationActive
          ? current.derogationArt23c9Active
            ? ' · In deroga art. 23, cc. 8 e 9'
            : ' · In deroga art. 23, c. 8'
          : ''}
        {current.qualified ? ' · Confermato' : ' · Bozza'}.
      </p>
      {current.issue && <p className="text-sm text-amber-900">{current.issue} Puoi salvare e proseguire in bozza.</p>}
      <button type="button" className={btn} disabled={!!current.issue || current.qualified} onClick={() => edit({ confirmed: true })}>Conferma riparto {year}</button>
    </details>;
  }
  function evidence(
    row: VariableEvidence2027,
    edit: (patch: VariableEvidence2027) => void,
    legacy = false,
    docKey = 'resource',
    modalRow?: VariableResource2027,
  ) {
    const selectedLaw = row.kind === 'e' ? findStatutoryLaw(row.statutoryCode) : undefined;
    const fixedTreatment = resolveFixedLimitTreatment(row);
    const restricted = row.destinationRestricted ?? Boolean(row.destination?.trim());
    return <>
      <div className="grid gap-2 sm:grid-cols-2">
        {legacy && <label>Inquadramento contrattuale<select className={input} value={row.kind ?? ''} onChange={event => edit({ kind: (event.target.value || undefined) as VariableKind })}>
          <option value="">Da verificare</option>{statutoryKinds.map(kind => <option key={kind} value={kind}>{variableTitles[kind]}</option>)}
        </select></label>}
        {row.kind === 'e' && (
          <div className="sm:col-span-2 rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-slate-900">
                  {selectedLaw
                    ? `${selectedLaw.number}. ${selectedLaw.label}`
                    : row.statutoryCode === 'other'
                      ? `${STATUTORY_LAW_OTHER_LABEL}${row.title ? ' · ' + row.title : ''}`
                      : row.title || 'Disposizione di legge da selezionare'}
                </p>
                {selectedLaw && (
                  <p>
                    <strong>Fonte normativa:</strong> {selectedLaw.normativeSource}
                  </p>
                )}
              </div>
              {modalRow && (
                <button
                  type="button"
                  className={link}
                  onClick={() => {
                    setEditingStatutoryRow(modalRow);
                    setStatutoryModalOpen(true);
                  }}
                >
                  Cambia disposizione di legge
                </button>
              )}
            </div>
            {selectedLaw && (
              <p>
                <strong>Riferimento al limite art. 23, c. 2:</strong> {selectedLaw.limitReference}
              </p>
            )}
          </div>
        )}
        {text('Titolo giuridico o descrizione del presupposto', row.title, title => edit({ title }))}
        <label>Stato dell’importo<select className={input} value={row.amountStatus ?? (row.confirmed ? 'allocated' : '')}
          onChange={event => edit({ amountStatus: (event.target.value || undefined) as VariableEvidence2027['amountStatus'] })}>
          <option value="">Da verificare</option><option value="estimated">Stimato</option><option value="allocated">Effettivamente stanziato</option>
        </select></label>
        {row.kind === 'a' ? <>
            <label>
              Destinatari o descrizione della destinazione
              <input className={input} placeholder="Da acquisire" value={row.destination ?? ''}
                onInput={event => edit({ destination: event.currentTarget.value, destinationRestricted: restricted })} />
            </label>
            <div className="space-y-1">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={restricted}
                  onChange={event => edit({ destinationRestricted: event.target.checked })} />
                Applica un vincolo di destinazione
              </label>
              <p className="text-xs text-slate-600">{restricted
                ? 'La voce confermata entra nei vincoli riservati e riduce il budget libero del riparto.'
                : 'La descrizione lascia la voce confermata nel budget libero, disponibile anche per la performance.'}</p>
            </div>
          </> : text('Destinatari e vincolo di destinazione', row.destination, destination => edit({ destination }))}
        {text('Periodo finanziato', row.duration, duration => edit({ duration }))}
        {fixedTreatment ? (
          <div className="sm:col-span-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 space-y-0.5">
            <p className="font-semibold text-slate-900">
              {fixedTreatment === 'EXCLUDED'
                ? 'Esclusa automaticamente dal limite art. 23, c. 2, D.Lgs. 75/2017'
                : 'Inclusa automaticamente nel limite art. 23, c. 2, D.Lgs. 75/2017'}
            </p>
            <p>{selectedLaw?.limitReference ?? (row.kind ? variableCatalog[row.kind].limitReference : '')}</p>
          </div>
        ) : (
          <>
            <label>Trattamento ai fini del limite<select className={input} value={row.treatment ?? ''} onChange={event =>
              edit({ treatment: (event.target.value || undefined) as VariableEvidence2027['treatment'] })}>
              <option value="">Da verificare</option><option value="SUBJECT">Rilevante</option><option value="EXCLUDED">Esclusa</option>
            </select></label>
            {text('Motivo o titolo normativo di esclusione', row.reason, reason => edit({ reason }))}
            {(selectedLaw?.requiresHeterofinancingChecklist || row.kind === 'f') && (
              <details className="sm:col-span-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <summary className="cursor-pointer font-semibold text-slate-800">
                  Condizioni generali della Corte dei conti per l’esclusione (eterofinanziamento)
                </summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {heterofinancingRequirements.map(req => <li key={req}>{req}</li>)}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
      {renderOptionalDocSource(
        docKey,
        Boolean(row.act?.trim()),
        'Vuoi introdurre i riferimenti documentali della voce?',
        <DocumentReference2027 label="Atto 2027 e riferimento contabile" value={row.act} onChange={act => edit({ act })} />
      )}
    </>;
  }
  const legacyRows = report.rows.filter(row => row.id.startsWith('LEGACY_FAD_RESOURCE:') && row.component === 'VARIABLE' && !!row.amount && row.id !== savingsId);
  const resourceChecks = variableResourceChecks(annual);
  const pendingVariables = [...(data.resources ?? []), ...Object.values(data.existing ?? {})]
    .filter(row => !row.confirmed && row.reconfirmationAmount != null);
  const matchesSearch = (text: string) => !normalizedSearch || text.toLowerCase().includes(normalizedSearch);
  const matchesVariablePill = (regime: VariableCatalogEntry['limitRegime'], kind?: VariableKind) => {
    if (variableFilter === 'all') return true;
    if (variableFilter === 'subject') {
      return regime === 'SUBJECT' || regime === 'CONDITIONAL' || (kind ? (data.resources ?? []).some(r => r.kind === kind && r.treatment === 'SUBJECT') : false);
    }
    if (variableFilter === 'excluded') {
      return regime === 'EXCLUDED' || regime === 'CONDITIONAL' || (kind ? (data.resources ?? []).some(r => r.kind === kind && (r.treatment === 'EXCLUDED' || resolveFixedLimitTreatment(r) === 'EXCLUDED')) : false);
    }
    if (variableFilter === 'pending') {
      if (!kind) return true;
      return (data.resources ?? []).some((r, index) => r.kind === kind && (!r.confirmed || resourceChecks[index].issue));
    }
    return true;
  };
  return <>
    {showVariables && <details id="variabili-decurtazioni-2027" open={defaultOpen || undefined} className={fund2027Surface}>
      <summary className="cursor-pointer text-[15px] font-semibold flex flex-wrap items-center justify-between gap-2">
        <span>Risorse variabili 2027</span>
        <span className="text-[12.5px] font-normal text-slate-600 fp-tabular">
          {active ? `Totale variabili: ${money(variable)}` : 'Da avviare'}
          {pendingVariables.length > 0 && <span role="status" className="ml-2 font-semibold text-amber-900">
            {money(sum(...pendingVariables.map(row => row.reconfirmationAmount ?? 0)))} temporaneamente esclusi · da riconfermare
          </span>}
        </span>
      </summary>
      <div className="mt-4 space-y-3">
        {!active ? <div className="space-y-2">
          <p className="text-[13px] text-slate-700">Riconcilia le risorse variabili dell’esercizio 2027 con i relativi atti. Gli importi 2026 restano riferimenti storici.</p>
          {!annual.risorseStabili2027 && <p>{sourceButton('Avvia la parte stabile', 'risorse-stabili-2027')}</p>}
          <button type="button" className={btn} disabled={!editable || !annual.risorseStabili2027} onClick={() => update({})}>Avvia risorse variabili</button>
        </div> : <fieldset disabled={!editable} className="space-y-3">
          <legend className="sr-only">Istruttoria risorse variabili 2027</legend>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-slate-200 bg-[#F8F9FA] px-3 py-2">
            <span className="text-[12px] font-semibold uppercase tracking-wider text-slate-500">Filtra voci variabili</span>
            <div className="flex flex-wrap gap-1.5">
              {([
                ['all', 'Tutte'],
                ['subject', 'Soggette al limite'],
                ['excluded', 'Escluse dal limite'],
                ['pending', 'Da completare'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setVariableFilter(key)}
                  className={`px-2.5 py-1 rounded-[6px] text-xs font-medium border transition-colors ${
                    variableFilter === key
                      ? 'bg-[#FDF2F4] text-[#C8102E] border-[#C8102E]/40 font-semibold'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {(variableFilter === 'all' || variableFilter === 'excluded') && matchesSearch('0,22% MS 2018 2021 art. 37 c. 4 riparto EQ') && split(2018)}
          {(variableFilter === 'all' || variableFilter === 'excluded') && matchesSearch('0,22% MS 2021 art. 37 c. 4 riparto EQ') && split(2021)}
          {(variableFilter === 'all' || variableFilter === 'excluded') && matchesSearch(`${variableTitles.d} ${variableCatalog.d.reference} straordinario`) && <section className={block}>
            <h3 className="font-semibold">
              d) {variableTitles.d}
              <span className="ml-1.5 text-xs font-normal text-slate-500">({variableCatalog.d.shortRef})</span>
              <span className={`ml-2 inline-block rounded-[6px] px-2 py-0.5 text-xs font-semibold ${variableRegimeBadge[variableCatalog.d.limitRegime]}`}>
                {variableCatalog.d.limitLabel}
              </span>
            </h3>
            <p className="text-xs text-slate-700">
              <strong>Riferimento contrattuale:</strong> {variableCatalog.d.reference}.{' '}
              <strong>Limite art. 23, c. 2:</strong> {variableCatalog.d.limitReference}
            </p>
            <p>Esercizio di provenienza {annual.straordinario2027?.savings?.origin ?? 'Da acquisire'} · destinazione 2027{annual.straordinario2027?.savings?.act && ' · ' + annual.straordinario2027.savings.act}.</p>
            <p>Quota iscritta ed esclusa dal limite {money(annual.straordinario2027?.savings?.confirmed && !overtime.savingsIssue ? overtime.variableAddition : undefined)}.</p>
            {sourceButton('Correggi nella scheda straordinario', 'risorse2027-straordinario')}
            <p>I residui dei Fondi precedenti e le somme che tornano disponibili si trattano all’utilizzo ai sensi dell’art. 38.</p>
          </section>}
          {legacyRows.map(row => {
            const key = row.id.split(':')[1];
            const current = { kind: legacyVariableKinds[key], ...data.existing?.[row.id] };
            const issue = row.operation === 'DEDUCTION'
              ? (!current.title?.trim() || !current.reason?.trim() ? 'Indica il titolo e la motivazione della decurtazione.' : '')
              : variablePrerequisiteIssue(row.amount, current);
            const edit = (patch: VariableEvidence2027) => update({ existing: { ...data.existing, [row.id]:
              editVariable(current, patch, !issue, row.operation === 'ADDITION' ? row.amount : undefined) } });
            return <details key={row.id} id={'variabile-' + key} className={block}>
              <summary className="cursor-pointer font-semibold">{row.description} · {money(row.amount)}
                {reconfirmationLabel(current) && <span className="ml-2 text-sm text-amber-900">{reconfirmationLabel(current)}</span>}
              </summary>
              <p>Importo dalla voce esistente 2027.</p>
              {amount('Importo del catalogo 2027', row.amount ?? undefined, 'fondoAccessorioDipendenteData.' + key, value => {
                dispatch({ type: 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA', payload: { [key]: value } });
                edit({});
              })}
              {evidence(current, edit, true, 'legacy-' + row.id)}
              {issue && <p className="text-sm text-amber-900">Incompleta · esclusa dal totale. {issue}</p>}
              {row.status === 'VALID' ? <p className="text-sm font-semibold">Confermata · inclusa nel totale</p>
                : <button type="button" className={btn} disabled={!!issue} onClick={() => edit({ confirmed: true })}>Conferma riscontro</button>}
              {' '}{sourceButton('Torna al prospetto', 'prospetto-costituzione-2027')}
            </details>;
          })}
          {statutoryKinds.filter(kind => {
            if (kind === 'regione' && annual.entityClassification?.entityType !== 'REGIONE') return false;
            const meta = variableCatalog[kind];
            if (!matchesVariablePill(meta.limitRegime, kind)) return false;
            const rowTitles = (data.resources ?? []).filter(r => r.kind === kind).map(r => `${r.title ?? ''} ${r.reason ?? ''}`).join(' ');
            return matchesSearch(`${variableTitles[kind]} ${meta.reference} ${meta.shortRef} ${rowTitles}`);
          }).map(kind => {
            const meta = variableCatalog[kind];
            return <section key={kind} id={'variabile-tipo-' + kind} className={block}>
            <h3 className="font-semibold">
              {kind.length === 1 ? kind + ') ' : ''}{variableTitles[kind]}
              <span className="ml-1.5 text-xs font-normal text-slate-500">({meta.shortRef})</span>
              <span className={`ml-2 inline-block rounded px-2 py-0.5 text-xs font-semibold ${variableRegimeBadge[meta.limitRegime]}`}>
                {meta.limitLabel}
              </span>
            </h3>
            <p className="text-xs text-slate-700">
              <strong>Riferimento contrattuale:</strong> {meta.reference}.{' '}
              <strong>Limite art. 23, c. 2:</strong> {meta.limitReference}
            </p>
            {kind === 'f' && <>
              <p>Usa questa voce per il tempo determinato. Per il tempo indeterminato apri la lettera f) della parte stabile.</p>
              <details className="text-xs text-slate-700">
                <summary className="cursor-pointer font-semibold text-slate-800">
                  Condizioni generali della Corte dei conti per l’esclusione (eterofinanziamento)
                </summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {heterofinancingRequirements.map(req => <li key={req}>{req}</li>)}
                </ul>
              </details>
            </>}
            {kind === 'messi' && <p>Quota del rimborso delle notificazioni di atti dell’amministrazione finanziaria, destinata ai messi notificatori.</p>}
            {kind === 'regione' && <p>Indica la quota ancora ammissibile e mai confluita nel consolidato regionale.</p>}
            {data.resources?.map((row, index) => {
              if (row.kind !== kind) return null;
              const { issue } = resourceChecks[index];
              const edit = (patch: Partial<typeof row>) => {
                  const nextResources = data.resources?.map((item, position) => position === index
                    ? editVariable(item, patch, !issue, item.amount) : item);
                if (kind === 'e' && 'amount' in patch) {
                  updateWithStatutorySync({ resources: nextResources }, { id: row.id, prevAmount: row.amount, nextAmount: patch.amount });
                } else {
                  update({ resources: nextResources });
                }
              };
              return <details key={row.id} id={'risorsa-' + row.id} className={block} data-testid={'variable-resource-' + kind}>
                <summary className="cursor-pointer font-semibold">{row.title || 'Nuova voce'} · 2027 · {money(row.amount)}
                  {reconfirmationLabel(row) && <span className="ml-2 text-sm text-amber-900">{reconfirmationLabel(row)}</span>}
                </summary>
                {amount('Importo 2027', row.amount, path + 'resources.' + index + '.amount', value => edit({ amount: value }))}
                {evidence(row, edit, false, 'resource-' + row.id, kind === 'e' ? row : undefined)}
                {kind === 'regione' && <div className="grid gap-2 sm:grid-cols-3">
                  {amount('Monte salari della dirigenza', row.managementPayroll, path + 'resources.' + index + '.managementPayroll', managementPayroll => edit({ managementPayroll }))}
                  {amount('Minori oneri documentati', row.managementSaving, path + 'resources.' + index + '.managementSaving', managementSaving => edit({ managementSaving }))}
                  {amount('Quota già consolidata', row.consolidated, path + 'resources.' + index + '.consolidated', consolidated => edit({ consolidated }))}
                </div>}
                {issue && <p className="text-sm text-amber-900">
                  {row.amountStatus === 'estimated' ? 'Stima · solo in simulazione.' : 'Incompleta · esclusa dal totale.'} {issue}
                </p>}
                <div className="flex flex-wrap gap-3">
                  {!issue && row.confirmed ? <span className="self-center text-sm font-semibold">Confermata · inclusa nel totale</span>
                    : <button type="button" className={btn} disabled={!!issue} onClick={() => edit({ confirmed: true })}>Conferma risorsa</button>}
                  <button type="button" className={link} onClick={() => {
                    const nextResources = data.resources?.filter(item => item.id !== row.id);
                    if (kind === 'e') {
                      updateWithStatutorySync({ resources: nextResources }, { id: row.id, removed: true });
                    } else {
                      update({ resources: nextResources });
                    }
                  }}>Rimuovi dalla bozza</button>
                  {sourceButton('Torna al prospetto', 'prospetto-costituzione-2027')}
                </div>
              </details>;
            })}
            <button type="button" className={link} onClick={() => {
              if (kind === 'e') {
                setEditingStatutoryRow(undefined);
                setStatutoryModalOpen(true);
              } else {
                update({ resources: [...data.resources ?? [], { id: crypto.randomUUID(), kind,
                  ...(kind === 'a' ? { destinationRestricted: false } : {}) }] });
              }
            }}>Aggiungi · {variableTitles[kind]}</button>
          </section>;
          })}
          <div className="pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                className="rounded border-slate-300 text-[#cc4331] focus:ring-[#cc4331]"
                checked={perimeterSourceVisible}
                onChange={event => setUserToggledPerimeterSource(event.target.checked)}
              />
              <span>Vuoi introdurre i riferimenti documentali del perimetro 2027?</span>
              <span className="text-slate-400">(facoltativo)</span>
            </label>
            {perimeterSourceVisible && (
              <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                <DocumentReference2027 label="Ricognizione del perimetro 2027 e delle voci assenti" value={data.perimeterAct} onChange={perimeterAct => update({ perimeterAct })} />
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={btn} onClick={save}>Salva risorse variabili</button>
            {sourceButton('Prosegui a Decurtazioni 2027', 'decurtazioni-2027')}
            {sourceButton('Apri il prospetto di costituzione 2027', 'prospetto-costituzione-2027')}
          </div>
          {notice && <p role="status">{notice}</p>}
        </fieldset>}
      </div>
    </details>}
    {showReductions && <details id="decurtazioni-2027" open={defaultOpen || undefined} className={fund2027Surface}>
      <summary className="cursor-pointer text-[15px] font-semibold flex flex-wrap items-center justify-between gap-2">
        <span>Decurtazioni 2027</span>
        <span className="text-[12.5px] font-normal text-slate-600 fp-tabular">
          {active ? `Decurtazioni applicate: ${money(reductionAmount)}` : 'Da avviare'}
        </span>
      </summary>
      <div className="mt-4 space-y-3">
        {autoEqReduction > 0 && (
          <article
            data-testid="auto-eq-reduction-card"
            className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <h4 className="text-sm font-semibold text-slate-900">
                  D.08 · Decurtazione per incremento delle risorse destinate alle EQ
                </h4>
                <p className="text-xs text-slate-600">Art. 7, comma 4, lett. u), CCNL 28.10.2026</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="rounded border border-indigo-300 bg-white px-2 py-0.5 font-semibold text-indigo-900">
                  Automatica da Fondo EQ
                </span>
                <span className="rounded border border-slate-300 bg-white px-2 py-0.5 font-medium text-slate-700">
                  RGS F26J
                </span>
                <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-900">
                  Parte stabile · Rilevante art. 23, c. 2
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
              <span><strong>Effetto sul Fondo:</strong> {money(-autoEqReduction)}</span>
              <span><strong>Sul limite art. 23:</strong> {money(-autoEqReduction)}</span>
            </div>
            <p className="text-xs text-slate-700">
              Compensata da +{money(autoEqReduction)} sul Fondo EQ (effetto netto € 0,00 sul tetto complessivo).
            </p>
            {hasManualD08 && (
              <p role="alert" className="rounded border border-amber-300 bg-amber-50 p-2 text-xs font-semibold text-amber-950">
                Attenzione: è presente anche una decurtazione manuale D.08 qui sotto. Rimuovila per evitare una doppia sottrazione dal Fondo dipendenti.
              </p>
            )}
            <div>
              <button
                type="button"
                className={link}
                onClick={() => {
                  if (state.hydratedSnapshotKey) {
                    trackArt23Correction({ key: state.hydratedSnapshotKey, sourceId: 'decurtazioni-2027' });
                  }
                  void setScopeAndTab(NavigationScope.FONDO, 'fondoEQ');
                }}
              >
                Modifica in Fondo EQ
              </button>
            </div>
          </article>
        )}
        {!active ? <div className="space-y-2">
          <p>Registra eventuali riduzioni, decurtazioni o trasferimenti documentati sul Fondo 2027 (Sezione III RGS n. 25/2012).</p>
          {!annual.risorseStabili2027 && <p>{sourceButton('Avvia la parte stabile', 'risorse-stabili-2027')}</p>}
          <button type="button" className={btn} disabled={!editable || !annual.risorseStabili2027} onClick={() => update({})}>Avvia decurtazioni</button>
        </div> : <fieldset disabled={!editable} className="space-y-3">
          <legend className="sr-only">Decurtazioni documentate 2027</legend>
          <p>Registra la riduzione scegliendo la fattispecie prevista (D.01–D.15). La decurtazione ex art. 23, c. 2 (D.03) agisce sull’aggregato delle risorse soggette al tetto senza imputazione a una singola voce.</p>
          <details className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <summary className="cursor-pointer font-semibold text-slate-800">
              Cosa non va inserito tra le decurtazioni (guida rapida)
            </summary>
            <ul className="mt-2 space-y-1">
              {nonReductionItems.map(entry => (
                <li key={entry.item}>
                  <strong>{entry.item}:</strong> {entry.treatment}.
                </li>
              ))}
            </ul>
          </details>
          {((data.reductions?.length ?? 0) > 0 || autoEqReduction > 0) && (() => {
            let stableReductionSum = autoEqReduction > 0 ? -autoEqReduction : 0;
            let variableReductionSum = 0;
            let capAdjustmentSum = 0;
            for (const item of data.reductions ?? []) {
              const target = targets.find(t => t.id === item.target);
              const prev = resolveReduction2027(item, target, subjectCapAvailable);
              if (prev.delta == null) continue;
              if (prev.spec?.isCapAdjustment) {
                capAdjustmentSum = sum(capAdjustmentSum, prev.delta);
              } else if (target?.component === 'STABLE') {
                stableReductionSum = sum(stableReductionSum, prev.delta);
              } else {
                variableReductionSum = sum(variableReductionSum, prev.delta);
              }
            }
            const totalReductions = sum(stableReductionSum, variableReductionSum, capAdjustmentSum);
            return (
              <div className="grid gap-2 rounded border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div><span className="text-slate-600">Parte stabile:</span> <strong className="text-slate-900">{money(stableReductionSum)}</strong></div>
                <div><span className="text-slate-600">Parte variabile:</span> <strong className="text-slate-900">{money(variableReductionSum)}</strong></div>
                <div><span className="text-slate-600">Adeguamento tetto Art. 23:</span> <strong className="text-slate-900">{money(capAdjustmentSum)}</strong></div>
                <div><span className="text-slate-600">Totale decurtazioni:</span> <strong className="text-slate-900">{money(totalReductions)}</strong></div>
              </div>
            );
          })()}
          {data.reductions?.map((row, index) => {
            const target = targets.find(item => item.id === row.target);
            const preview = resolveReduction2027(row, target, subjectCapAvailable);
            const spec = preview.spec;
            const limitDelta = preview.effectiveTreatment === 'SUBJECT'
              ? preview.delta
              : preview.effectiveTreatment === 'EXCLUDED'
                ? 0
                : undefined;
            const edit = (patch: Partial<typeof row>) => update({ reductions: data.reductions?.map(item => item.id === row.id ? { ...item, confirmed: confirmationAfterEdit(patch, item?.confirmed), ...patch } : item) });
            const isBeingEdited = editingReductionRow?.id === row.id;

            if (spec) {
              const displayTitle = spec.code === 'D.15' && row.title?.trim() ? row.title.trim() : spec.label;
              const scopeText = spec.isCapAdjustment
                ? 'Risorse soggette al tetto art. 23, c. 2 (RGS F00P)'
                : target
                  ? `${target.description} · ${target.component === 'STABLE' ? 'Stabile' : 'Variabile'}`
                  : 'Da individuare';
              return (
                <article
                  key={row.id}
                  id={'costituzione-riduzione-' + index}
                  tabIndex={-1}
                  data-testid="fund-reduction"
                  className={`space-y-2 rounded-[8px] border p-3 ${isBeingEdited ? 'border-[#C8102E] bg-[#FDF2F4]/60' : 'border-slate-200 bg-white'}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <h4 className="text-[13.5px] font-semibold text-slate-900">
                        {spec.code} · {displayTitle}
                      </h4>
                      <p className="text-xs text-slate-600">{spec.normativeSource}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded-[6px] border border-slate-200 bg-[#F8F9FA] px-2 py-0.5 font-semibold text-slate-800">{spec.natureLabel}</span>
                      <span className="rounded-[6px] border border-slate-200 bg-[#F8F9FA] px-2 py-0.5 font-medium text-slate-700 fp-tabular">RGS {spec.rgsCode}</span>
                      <span className={`rounded-[6px] px-2 py-0.5 font-semibold ${row.confirmed && !preview.issue ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-50 text-amber-900 border border-amber-200'}`}>
                        {row.confirmed && !preview.issue ? 'Confermata' : 'Da confermare'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700 fp-tabular">
                    <span><strong>{spec.isCapAdjustment ? 'Ambito' : 'Risorsa'}:</strong> {scopeText}</span>
                    <span><strong>Effetto sul Fondo:</strong> {money(preview.delta)}</span>
                    <span><strong>Sul limite art. 23:</strong> {money(limitDelta)}</span>
                    {row.absorbed != null && row.absorbed > 0 && <span><strong>Già assorbita:</strong> {money(row.absorbed)}</span>}
                    {spec.showEndYear && row.endYear != null && <span><strong>Conclusione:</strong> {row.endYear}</span>}
                    {row.act?.trim() && <span><strong>Atto:</strong> {row.act}</span>}
                  </div>
                  {spec.isHistoricalOrManagedElsewhere && (
                    <StatusAlert variant="warning">
                      Attenzione: verifica la quota già assorbita nel consolidato 2026 per evitare doppie sottrazioni.
                    </StatusAlert>
                  )}
                  {!preview.issue && !row.confirmed && relevantMargin != null && (
                    <p className="text-xs text-slate-700 fp-tabular">Margine dopo la proposta {money(sum(relevantMargin, limitDelta ?? 0))}.</p>
                  )}
                  {preview.issue && <StatusAlert variant="warning">{preview.issue}</StatusAlert>}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      className={link}
                      onClick={() => {
                        setEditingReductionRow(row);
                        if (sectionMode === 'reductions') setReductionDrawerOpen(true);
                        else document.getElementById('decurtazioni-editor-2027')?.scrollIntoView?.({ block: 'nearest' });
                      }}
                    >
                      Modifica
                    </button>
                    {!(row.confirmed && !preview.issue) && (
                      <button type="button" className={btn} disabled={!!preview.issue} onClick={() => edit({ confirmed: true })}>
                        Conferma riduzione
                      </button>
                    )}
                    <button
                      type="button"
                      className={link}
                      onClick={() => {
                        if (isBeingEdited) {
                          setEditingReductionRow(undefined);
                          if (sectionMode === 'reductions') setReductionDrawerOpen(false);
                        }
                        update({ reductions: data.reductions?.filter(item => item.id !== row.id) });
                      }}
                    >
                      Rimuovi riduzione
                    </button>
                  </div>
                </article>
              );
            }

            return <fieldset key={row.id} id={'costituzione-riduzione-' + index} tabIndex={-1} className={block} data-testid="fund-reduction">
              <legend>{`Riduzione ${index + 1}`}</legend>
              <div className="flex justify-end">
                <button
                  type="button"
                  className={link}
                  onClick={() => {
                    setEditingReductionRow(row);
                    if (sectionMode === 'reductions') setReductionDrawerOpen(true);
                    else document.getElementById('decurtazioni-editor-2027')?.scrollIntoView?.({ block: 'nearest' });
                  }}
                >
                  Classifica con fattispecie (D.01–D.15)
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <label>Risorsa interessata<select className={input} value={row.target ?? ''} onChange={event => edit({ target: event.target.value })}>
                  <option value="">Da individuare</option>{targets.map(item => <option key={item.id} value={item.id}>{item.description} · {item.component === 'STABLE' ? 'Stabile' : 'Variabile'}</option>)}
                </select></label>
                {text('Titolo della riduzione', row.title, title => edit({ title }))}
                {text('Motivazione della riduzione', row.reason, reason => edit({ reason }))}
                {amount('Importo della riduzione', row.amount, path + 'reductions.' + index + '.amount', value => edit({ amount: value }))}
                {amount('Quota già assorbita nella base o nella voce', row.absorbed, path + 'reductions.' + index + '.absorbed', absorbed => edit({ absorbed }))}
              </div>
              {renderOptionalDocSource(
                'reduction-' + row.id,
                Boolean(row.act?.trim()),
                'Vuoi introdurre il riferimento documentale della riduzione?',
                <DocumentReference2027 label="Atto della riduzione" value={row.act} onChange={act => edit({ act })} />
              )}
              <p className="fp-tabular">Effetto aggiuntivo sul Fondo {money(preview.delta)} · effetto sul soggetto al limite {money(limitDelta)}.</p>
              {!preview.issue && !row.confirmed && relevantMargin != null && <p className="fp-tabular">Margine dopo la proposta {money(sum(relevantMargin, limitDelta ?? 0))}.</p>}
              {preview.issue && <p className="text-sm text-amber-900">{preview.issue}</p>}
              {row.confirmed && !preview.issue ? <span className="text-sm font-semibold">Riscontro registrato</span>
                : <button type="button" className={btn} disabled={!!preview.issue} onClick={() => edit({ confirmed: true })}>Conferma riduzione</button>}
              {' '}<button type="button" className={link} onClick={() => {
                if (isBeingEdited) {
                  setEditingReductionRow(undefined);
                  if (sectionMode === 'reductions') setReductionDrawerOpen(false);
                }
                update({ reductions: data.reductions?.filter(item => item.id !== row.id) });
              }}>Rimuovi riduzione</button>
            </fieldset>;
          })}
          {sectionMode === 'reductions' ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-dashed border-slate-300 bg-[#F8F9FA] px-4 py-3">
              <p className="text-[13px] text-slate-600">
                Inserisci o modifica una decurtazione (D.01–D.15) nel pannello guidato con anteprima live su Fondo e Art. 23.
              </p>
              <button
                type="button"
                className={fund2027SecondaryBtn}
                onClick={() => {
                  setEditingReductionRow(undefined);
                  setReductionDrawerOpen(true);
                }}
              >
                + Nuova decurtazione (D.01–D.15)
              </button>
            </div>
          ) : (
            <FundReductionPanel
              editing={editingReductionRow}
              targets={targets}
              subjectCapAvailable={subjectCapAvailable}
              relevantMargin={relevantMargin}
              autoEqReduction={autoEqReduction}
              onCancelEdit={() => setEditingReductionRow(undefined)}
              onConfirm={reduction => {
                if (editingReductionRow) {
                  const nextReductions = (data.reductions ?? []).map(item =>
                    item.id === editingReductionRow.id ? { ...item, ...reduction, id: editingReductionRow.id } : item
                  );
                  update({ reductions: nextReductions });
                  setEditingReductionRow(undefined);
                } else {
                  update({ reductions: [...(data.reductions ?? []), { id: crypto.randomUUID(), ...reduction }] });
                }
              }}
            />
          )}
          <div className="flex flex-wrap gap-3">
            <button type="button" className={btn} onClick={save}>Salva decurtazioni</button>
            {sourceButton('Apri il prospetto di costituzione 2027', 'prospetto-costituzione-2027')}
          </div>
          {notice && <p role="status">{notice}</p>}
        </fieldset>}
      </div>
      {sectionMode === 'reductions' && (
        <SlideOverDrawer
          isOpen={reductionDrawerOpen}
          onClose={() => {
            setEditingReductionRow(undefined);
            setReductionDrawerOpen(false);
          }}
          title={editingReductionRow ? 'Modifica decurtazione 2027' : 'Nuova decurtazione 2027 (D.01–D.15)'}
          subtitle="Scegli la fattispecie e verifica l’impatto su Fondo e tetto Art. 23"
          width="lg"
          data-testid="reduction-drawer"
        >
          <FundReductionPanel
            editing={editingReductionRow}
            targets={targets}
            subjectCapAvailable={subjectCapAvailable}
            relevantMargin={relevantMargin}
            autoEqReduction={autoEqReduction}
            onCancelEdit={() => {
              setEditingReductionRow(undefined);
              setReductionDrawerOpen(false);
            }}
            onConfirm={reduction => {
              if (editingReductionRow) {
                const nextReductions = (data.reductions ?? []).map(item =>
                  item.id === editingReductionRow.id ? { ...item, ...reduction, id: editingReductionRow.id } : item
                );
                update({ reductions: nextReductions });
                setEditingReductionRow(undefined);
              } else {
                update({ reductions: [...(data.reductions ?? []), { id: crypto.randomUUID(), ...reduction }] });
              }
              setReductionDrawerOpen(false);
            }}
          />
        </SlideOverDrawer>
      )}
    </details>}
    {showProspectus && <details id="prospetto-costituzione-2027" open={defaultOpen || undefined} className={fund2027Surface}>
      <summary className="cursor-pointer text-[15px] font-semibold flex flex-wrap items-center justify-between gap-2">
        <span>Prospetto di costituzione 2027</span>
        <span className="text-[12.5px] font-normal text-slate-600 fp-tabular">
          {active ? `Fondo calcolato: ${money(comparisonFund)}` : 'In attesa di avvio'}
        </span>
      </summary>
      <div className="mt-4 space-y-3">
        {!active && <><div className="flex flex-wrap gap-4">{sourceButton('Apri risorse variabili', 'variabili-decurtazioni-2027')}{sourceButton('Apri decurtazioni', 'decurtazioni-2027')}</div>
          <p>Avvia l’istruttoria delle risorse variabili per ricostruire il prospetto.</p></>}
        {!active && opening?.stableAmount != null && <p>Base 2026 riportata per la simulazione · <strong>{money(opening.stableAmount)}</strong>. Completa le risorse e le decurtazioni per il totale 2027.</p>}
        {active && <>
        <section className={fund2027Panel} aria-label="Confronto con la determina" data-testid="constitution-comparison">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-slate-900">Confronto con la determina</h3>
            <p className="text-[12.5px] text-slate-600" data-testid="constitution-status">
              {constituted ? 'Fondo costituito' : provisional ? `Costituzione in bozza · Adozione dell’atto: ${constitutionAdoptionLabel(annual)}`
                : adopted ? 'Atto adottato · da riconciliare' : `Adozione dell’atto · ${constitutionAdoptionLabel(annual)}`}
            </p>
          </div>
          <dl className="grid gap-3 md:grid-cols-3" aria-live="polite">
            <div className="rounded-[6px] border border-slate-200 bg-white p-3">
              <dt className="text-xs text-slate-500">{provisional ? 'Fondo in simulazione' : 'Fondo calcolato dopo le decurtazioni'}</dt>
              <dd className="text-lg font-semibold text-slate-900 fp-tabular" data-testid="constitution-total">{money(comparisonFund)}</dd>
              {provisional && comparisonFund != null && <dd className="text-xs text-slate-500">Con gli importi disponibili</dd>}
            </div>
            <div className="rounded-[6px] border border-slate-200 bg-white p-3">
              <dt className="text-xs text-slate-500">Totale netto della determina</dt>
              <dd className="text-lg font-semibold text-slate-900 fp-tabular">{money(data.enactedTotal)}</dd>
            </div>
            <div className="rounded-[6px] border border-slate-200 bg-white p-3">
              <dt className="text-xs text-slate-500">{provisional ? 'Scostamento provvisorio' : 'Scostamento'}</dt>
              <dd className="text-lg font-semibold text-slate-900 fp-tabular">{difference == null ? 'Da calcolare' : money(Math.abs(difference))}</dd>
              <dd className="text-xs text-slate-600">{comparison}</dd>
            </div>
          </dl>
          {provisional && verifiedEconomicTotal != null && verifiedEconomicTotal !== comparisonFund &&
            <p className="text-xs text-slate-600 fp-tabular">Subtotale delle sole voci verificate <strong>{money(verifiedEconomicTotal)}</strong></p>}
          {pendingEconomicItems.length > 0 && <div className="rounded-[6px] border border-slate-200 bg-white p-3" data-testid="constitution-next-actions">
            <h4 className="font-semibold text-[13px] text-slate-900">Per completare il confronto ({pendingEconomicItems.length})</h4>
            <p className="mt-1 text-xs text-slate-600">Apri le voci qui sotto, completa i riscontri indicati e salva nella scheda della voce. Poi torna al prospetto.</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px]">
              {pendingEconomicItems.map(row => {
                const reductionIndex = data.reductions?.findIndex((cut, index) =>
                  row.id === 'ART37_CUT:' + cut.id || row.id === 'ART37_CUT:' + cut.id + ':' + index) ?? -1;
                const target = reductionIndex >= 0 ? 'costituzione-riduzione-' + reductionIndex : route(row.id, row.component, row.operation);
                return <li key={row.id}>
                  {sourceButton('Apri: ' + row.description, target)}
                  {row.reason && <p className="text-xs text-slate-600">{fundMessage(row.reason)}</p>}
                </li>;
              })}
            </ul>
          </div>}
          <div className="flex flex-wrap gap-4">
            {sourceButton('Rivedi le risorse variabili', 'variabili-decurtazioni-2027')}
            {sourceButton('Rivedi le decurtazioni', 'decurtazioni-2027')}
            {sourceButton('Controlla i dati dell’atto', 'atto-costituzione-2027')}
          </div>
        </section>
        <details className={block}>
          <summary className="cursor-pointer font-semibold">Come si forma il totale del Fondo</summary>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div><dt>Parte stabile prima delle riduzioni</dt><dd className="font-semibold">{money(stable)}</dd></div>
            <div><dt>Risorse variabili prima delle riduzioni</dt><dd className="font-semibold" data-testid="constitution-variable">{money(variable)}</dd></div>
            <div><dt>Totale prima delle decurtazioni</dt><dd className="font-semibold" data-testid="constitution-gross">{money(expenses)}</dd></div>
            <div><dt>Decurtazioni applicate</dt><dd className="font-semibold" data-testid="constitution-cut">{money(reductionAmount)}</dd></div>
          </dl>
        </details>
        <section className={fund2027Panel} aria-label="Limite e contrattazione">
          <h3 className="font-semibold">Limite e contrattazione</h3>
          <p>Fondo dipendenti soggetto al limite <strong data-testid="constitution-subject">{money(knownSubject)}</strong>{subjectPending ? ' · subtotale verificato' : ''}</p>
          <p data-testid="constitution-limit">{verdict.outcome}{verdict.ready ? ' · ' + (verdict.isOverLimit ? 'Eccedenza ' : 'Margine sul limite ') + verdict.formattedGap : ''}.</p>
          {provisional && verdict.ready && <p>Il limite è verificabile con le quote rilevanti. Completare le voci escluse per il totale del Fondo.</p>}
          {verdict.isOverLimit && <p>Riesamina le quote rilevanti nella verifica complessiva e registra le eventuali riduzioni nella scheda di origine.</p>}
          <div className="flex flex-wrap items-center gap-4">
            {sourceButton('Apri la verifica complessiva', 'verifica-art23-2027')}
            <button type="button" className={link} onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'distribuzioneRisorse')}>Calcola le risorse disponibili per la contrattazione</button>
          </div>
        </section>
        {scorporo && <p data-testid="constitution-art60-opening">Scorporo 2026 · {scorporo.status} · riduzione da atto {money(scorporo.act)} · ulteriore decurtazione 2027 {money(scorporo.additional)}. {scorporo.evidence?.actSource} {sourceButton('Consulta il raccordo e i riscontri', 'conglobamento-apertura-2027')}</p>}
        {(opening?.conditions || opening?.missingEvidence) && <p>Base 2026 · {opening.conditions} {opening.missingEvidence} {sourceButton('Consulta gli atti 2026', 'apertura-stabile-2026')}</p>}
        {(opening?.fundNotes || history?.adjustedNotes) && <details className={block}>
          <summary className="cursor-pointer font-semibold">Riscontri storici degli atti</summary>
          {opening?.fundNotes && <p>Prospetto del Fondo 2026 · {opening.fundNotes} {sourceButton('Consulta il prospetto 2026', 'apertura-stabile-2026')}</p>}
          {history?.adjustedNotes && <p>Prospetto del limite · {history.adjustedNotes}</p>}
        </details>}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Registro di costituzione</span>
          <div className="flex flex-wrap gap-1.5">
            {([
              ['all', 'Tutte le voci'],
              ['stable', 'Stabili'],
              ['variable', 'Variabili'],
              ['reduction', 'Decurtazioni'],
              ['subject', 'Solo soggette Art. 23'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setProspectusFilter(key)}
                className={`px-2.5 py-1 rounded-[6px] text-xs font-medium border transition-colors ${
                  prospectusFilter === key
                    ? 'bg-[#FDF2F4] text-[#C8102E] border-[#C8102E]/40 font-semibold'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <ScrollableTable label="Registro di costituzione">
          <table className="w-full min-w-[44rem] text-left text-[13px] border border-slate-200 rounded-[8px]">
            <caption className="sr-only">Registro di costituzione</caption>
            <thead className={fund2027TableHead}><tr>
              <th className="px-3 py-2">Voce e fonte</th>
              <th className="px-3 py-2 text-right">Competenza</th>
              <th className="px-3 py-2 text-right">Importo</th>
              <th className="px-3 py-2">Limite</th>
              <th className="px-3 py-2">Origine</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-200 bg-white">{report.rows.filter(row => {
              if (!(row.amount !== 0 || row.status !== 'VALID' || row.id.startsWith('ART37_CUT:'))) return false;
              if (prospectusFilter === 'stable' && !(row.component === 'STABLE' && row.operation !== 'DEDUCTION')) return false;
              if (prospectusFilter === 'variable' && !(row.component === 'VARIABLE' && row.operation !== 'DEDUCTION')) return false;
              if (prospectusFilter === 'reduction' && row.operation !== 'DEDUCTION') return false;
              if (prospectusFilter === 'subject' && row.art23Treatment !== 'SUBJECT') return false;
              return matchesSearch(`${row.description} ${row.normativeRef ?? ''} ${row.reason ?? ''}`);
            }).map(row => {
              const ref = row.provenance as { act?: string; source?: string } | undefined;
              return <tr key={row.id} className="hover:bg-slate-50 align-top">
                <td className="px-3 py-2.5"><strong>{row.description}</strong>
                  {row.normativeRef && <div className="text-xs text-slate-600">{row.normativeRef}</div>}
                  {(ref?.act || ref?.source || row.reason) && <div className="text-xs text-slate-500">{ref?.act || ref?.source} {row.reason && fundMessage(row.reason)}</div>}
                </td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap fp-tabular">{row.competenceYear}{row.id === savingsId && row.originYear != null ? ' da ' + row.originYear : ''}</td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap font-medium fp-tabular">{money(row.signedAmount ?? row.amount)}{row.status !== 'VALID' && row.amount != null ? ' · in bozza' : ''}</td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <span className={`inline-block rounded-[6px] px-2 py-0.5 text-[11px] font-semibold ${
                    row.art23Treatment === 'SUBJECT'
                      ? 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]'
                      : row.art23Treatment === 'EXCLUDED'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-50 text-amber-900 border border-amber-200'
                  }`}>
                    {row.art23Treatment === 'SUBJECT' ? 'Rilevante' : row.art23Treatment === 'EXCLUDED' ? 'Esclusa' : 'Da qualificare'}
                  </span>
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">{route(row.id, row.component, row.operation) === 'eq-riduzione'
                  ? <button type="button" className={link} onClick={() => {
                    trackArt23Correction({ key: state.hydratedSnapshotKey!, sourceId: 'prospetto-costituzione-2027' });
                    void setScopeAndTab(NavigationScope.FONDO, 'fondoEQ');
                  }}>Apri la fonte</button> : sourceButton('Apri la fonte', route(row.id, row.component, row.operation))}</td>
              </tr>;
            })}</tbody>
          </table>
        </ScrollableTable>
        <details id="atto-costituzione-2027" className={'scroll-mt-36 ' + block}>
        <summary className="cursor-pointer font-semibold">Modifica i dati della determina</summary>
        <fieldset className="grid gap-2 sm:grid-cols-2" disabled={!editable}>
          <legend className="sr-only">Atto di costituzione 2027</legend>
          <label>Stato dell’atto<select className={input} disabled={adoptedActRecorded} value={data.adoption ?? ''}
            onChange={event => update({ adoption: event.target.value === 'adopted' ? 'adopted' : event.target.value === 'draft' ? 'draft' : undefined })}>
            <option value="">Da verificare</option><option value="draft">In preparazione</option><option value="adopted">Adottato</option>
          </select></label>
          {adoptedActRecorded ? <p className="text-sm">Atto registrato: {data.constitutiveAct} · {money(data.enactedTotal)}. Per una rettifica usa il comando sottostante.</p> : <>
            <DocumentReference2027 label="Estremi dell’atto di costituzione" value={data.constitutiveAct}
            onChange={constitutiveAct => update({ constitutiveAct })} />
          {amount('Totale netto indicato nell’atto', data.enactedTotal, path + 'enactedTotal', enactedTotal => update({ enactedTotal }))}
          </>}
          {adopted && <div className="sm:col-span-2 space-y-2 rounded-[6px] border border-amber-200 bg-amber-50 p-3">
            <p className="text-sm font-medium">Rettifica di un atto adottato</p>
            <p className="text-xs">Registra la motivazione prima di avviare la nuova bozza. Gli estremi e il totale dell’atto precedente resteranno consultabili. Verifica nuovamente costituzione, riparto, coperture e documenti.</p>
            <label className="block text-sm">Motivazione della rettifica
              <textarea className={input + ' w-full'} value={revisionReason} onChange={event => setRevisionReason(event.target.value)} />
            </label>
            <button type="button" className={btn} disabled={!adoptedActRecorded || !revisionReason.trim()}
              onClick={() => {
                if (!adoptedActRecorded || !revisionReason.trim() || !data.constitutiveAct || data.enactedTotal == null) return;
                dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { documentMetadata: { ...annual.documentMetadata, numeroDetermina: undefined, dataDetermina: undefined, numVerbaleRevisori: undefined, dataVerbaleRevisori: undefined, opinionOutcome: undefined, adoptionStatus: undefined, transmissionStatus: undefined }, costituzione2027: { ...data, adoption: 'draft', constitutiveAct: undefined, enactedTotal: undefined,
                  revisionHistory: [...(data.revisionHistory ?? []), { act: data.constitutiveAct, total: data.enactedTotal, reason: revisionReason.trim(), openedAt: new Date().toISOString(), numeroDetermina: annual.documentMetadata?.numeroDetermina, dataDetermina: annual.documentMetadata?.dataDetermina }] } } });
                setRecordedActLocked(false);
                setRevisionReason('');
              }}>Avvia rettifica</button>
            {!adoptedActRecorded && <p className="text-xs">Prima registra e salva gli estremi e il totale dell’atto originario.</p>}
          </div>}
          {!!data.revisionHistory?.length && <div className="sm:col-span-2 space-y-2">
            <h4 className="text-sm font-semibold">Atti precedenti e motivazioni delle rettifiche</h4>
            {data.revisionHistory.map((revision, index) => <div key={index} className="rounded border border-slate-200 p-2 text-sm">
              <p>{revision.act} · {money(revision.total)}</p>
              {(revision.numeroDetermina || revision.dataDetermina) && <p>Determina {revision.numeroDetermina || 'numero da acquisire'}{revision.dataDetermina ? ' del ' + revision.dataDetermina : ''}</p>}
              <p>Rettifica avviata il {new Date(revision.openedAt).toLocaleDateString('it-IT')}</p>
              <p>{revision.reason}</p>
              {index === data.revisionHistory!.length - 1 && <p>Variazione rispetto al precedente atto: {money(constitution.total == null || constitution.stale ? undefined : sum(constitution.total, -revision.total))}</p>}
            </div>)}
          </div>}
          <button type="button" className={btn} onClick={save}>Salva prospetto di costituzione</button>
        </fieldset>
        </details>
        {notice && <p role="status">{notice}</p>}</>}
        <section
          id="risorse2027-dipendente"
          tabIndex={-1}
          className={'scroll-mt-36 space-y-3 ' + fund2027Panel}
          aria-label="Conferma del Fondo dipendenti per la verifica del limite art. 23, c. 2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-slate-900">
              Conferma del Fondo dipendenti per la verifica del limite art. 23, c. 2
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={
                  'inline-block rounded px-2 py-0.5 text-xs font-semibold ' +
                  (dipendenteEvidence.confirmed === true
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-amber-100 text-amber-900')
                }
              >
                {dipendenteEvidence.confirmed === true ? 'Confermato' : 'Da confermare'}
              </span>
              {dipendenteEvidence.forecast === true && (
                <span className="inline-block rounded bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-900">
                  Previsionale
                </span>
              )}
            </div>
          </div>
          <p className="text-xs text-slate-700">
            Questa conferma non modifica gli importi del Fondo: attesta che hai verificato sugli atti tutte le quote indicate (compresi gli eventuali zeri) e sblocca lo stato «Documentato» della riga Fondo dipendenti nel Quadro delle risorse 2027 e nella Verifica complessiva del limite ex art. 23, c. 2.
          </p>
          <fieldset disabled={!editable} className="space-y-3">
            <div className="space-y-2 text-sm text-slate-800">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1 rounded border-slate-300 text-red-800 focus:ring-red-800"
                  checked={dipendenteEvidence.confirmed === true}
                  onChange={event => editDipendenteEvidence({ confirmed: event.target.checked })}
                />
                <span>Ho verificato sugli atti le quote indicate, compresi gli eventuali zeri</span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1 rounded border-slate-300 text-red-800 focus:ring-red-800"
                  checked={dipendenteEvidence.forecast === true}
                  onChange={event => editDipendenteEvidence({ forecast: event.target.checked })}
                />
                <span>Importi previsionali, da verificare a consuntivo</span>
              </label>
            </div>
            {renderOptionalDocSource(
              'dipendente-evidence-2027',
              Boolean(dipendenteEvidence.source?.trim() || dipendenteEvidence.reason?.trim()),
              'Vuoi introdurre i riferimenti documentali e note del Fondo dipendenti?',
              <div className="grid gap-3 md:grid-cols-2">
                <DocumentReference2027
                  label="Atto e riferimento · Fondo dipendenti"
                  value={dipendenteEvidence.source}
                  onChange={source => editDipendenteEvidence({ source })}
                />
                <label className="block text-sm font-medium">
                  Note, quote già comprese o precisazioni · Fondo dipendenti
                  <textarea
                    className={input}
                    value={dipendenteEvidence.reason ?? ''}
                    placeholder="Facoltativo"
                    onChange={event => editDipendenteEvidence({ reason: event.target.value })}
                  />
                </label>
              </div>
            )}
          </fieldset>
          <div className="flex flex-wrap gap-3">
            {sourceButton('Torna alla verifica complessiva', 'verifica-art23-2027')}
            {sourceButton('Apri Quadro delle risorse 2027', 'quadro-risorse-2027')}
          </div>
        </section>
      </div>
    </details>}
    {showVariables && <StatutoryLawResourceModal
      open={statutoryModalOpen}
      initial={editingStatutoryRow}
      onClose={() => {
        setEditingStatutoryRow(undefined);
        setStatutoryModalOpen(false);
      }}
      onConfirm={resource => {
        if (editingStatutoryRow) {
          const nextResources = (data.resources ?? []).map(item =>
            item.id === editingStatutoryRow.id ? editVariable(item, resource,
              !variablePrerequisiteIssue(item.amount ?? null, item), item.amount) : item
          );
          updateWithStatutorySync(
            { resources: nextResources },
            { id: editingStatutoryRow.id, prevAmount: editingStatutoryRow.amount, nextAmount: resource.amount }
          );
        } else {
          update({ resources: [...(data.resources ?? []), { id: crypto.randomUUID(), ...resource }] });
        }
        setEditingStatutoryRow(undefined);
        setStatutoryModalOpen(false);
      }}
    />}
  </>;
}
