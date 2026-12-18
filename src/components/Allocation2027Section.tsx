import { useState } from 'react';
import { DocumentReference2027 } from './DocumentReference2027';
import { fund2027Input, fund2027LinkBtn, fund2027PrimaryBtn, fund2027Surface } from './fund2027Appearance';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope } from '../domain';
import {
  allocationInstitutes,
  allocationKeys,
  performanceInstitutes,
  type Allocation2027,
  type AllocationInstitute,
  type AllocationInstituteSpec,
  type AllocationNatureCode,
  type AllocationRow2027,
  type OrganisationalProject2027,
  type PerformanceConsuntivo2027,
} from '../domain/allocation2027';
import {
  NEW_DIFFERENTIALS_RULES,
  CONTRACTUAL_ALLOWANCE_CONSTANTS,
  type ContractualArea,
  type SpecialSectionKey,
} from '../data/ccnl2025_2027Tables';
import {
  AUTO_PERFORMANCE_ROW_PREFIX,
  projectVacationAllowance2027,
  resolveAllocation2027,
  type AllocationSource,
} from '../logic/distribution/allocation2027';
import { focusArt23Source, returnToArt23 } from './art23Navigation';
import { MonetaryInput } from './shared/MonetaryInput';
import { formatCurrency } from '../utils/formatters';
import Big from 'big.js';

const block = 'space-y-3 rounded-[8px] border border-slate-200 bg-white p-4';
const control = fund2027Input;
const link = fund2027LinkBtn;
const primary = fund2027PrimaryBtn;
const money = (cents?: number) => formatCurrency(cents == null ? undefined : cents / 100, 'Da acquisire');
const target = (id: string) => 'riparto-' + id;
const titleOf = (kind?: AllocationInstitute) => (kind ? allocationInstitutes[kind].title : 'Istituto da indicare');
const jump = (id: string, label: string) => (
  <button type="button" className={link} onClick={() => focusArt23Source(id)}>
    {label}
  </button>
);

const natureBadgeCls: Record<AllocationNatureCode, string> = {
  O: 'inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-950',
  N: 'inline-block rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-bold text-sky-950',
  V: 'inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-950',
  'O/N': 'inline-block rounded bg-orange-100 px-1.5 py-0.5 text-[11px] font-bold text-orange-950',
  'O/C': 'inline-block rounded bg-purple-100 px-1.5 py-0.5 text-[11px] font-bold text-purple-950',
  'V/C': 'inline-block rounded bg-teal-100 px-1.5 py-0.5 text-[11px] font-bold text-teal-950',
};

const groupedInstituteKeys: { label: string; keys: AllocationInstitute[] }[] = [
  {
    label: 'Art. 38, c. 2, lett. c)–f) · Altre indennità rilevanti per prevalenza art. 38, c. 3',
    keys: [
      'conditions',
      'shifts',
      'onCall',
      'holidays',
      'ordinaryNightHoliday',
      'responsibilities',
      'function',
      'external',
    ],
  },
  {
    label: 'Art. 38, c. 2, lett. g)–l) e comma 5',
    keys: ['statutory', 'newProgressions', 'welfare', 'personal', 'leave', 'union', 'notices', 'gaming'],
  },
  {
    label: 'Ulteriori istituti contrattuali (Sez. 5 Guida · fuori prevalenza a)–f))',
    keys: [
      'educationalExtra',
      'internalTeaching',
      'cdsPrevidenza',
      'cdsWelfare',
      'cdsProjects',
      'blindSwitchboard',
      'sharedStaff',
      'bilingualism',
      'legacy',
    ],
  },
];

// Calcolatori rapidi opzionali locali per riga
function NewProgressionsCalculator({ onApply, disabled }: { onApply: (amount: number) => void; disabled: boolean }) {
  const [area, setArea] = useState<ContractualArea>('ISTRUTTORI');
  const [special, setSpecial] = useState<SpecialSectionKey>('NONE');
  const [units, setUnits] = useState<number>(1);
  const [months, setMonths] = useState<number>(12);

  const rule = NEW_DIFFERENTIALS_RULES[area];
  const addon = rule.specialAddonsAnnual13m[special] ?? 0;
  const annualUnit = new Big(rule.baseAnnualAmount13m).plus(addon);
  const total = Number(annualUnit.times(Math.max(0, units || 0)).times(Math.min(12, Math.max(0, months || 0))).div(12).toFixed(2));

  return (
    <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <summary className="cursor-pointer font-semibold text-slate-900">
        Calcolatore rapido nuovi differenziali 2027 (facoltativo · art. 18 CCNL 28.10.2026)
      </summary>
      <div className="grid gap-2 sm:grid-cols-4 pt-2">
        <label>
          Area
          <select className={control} disabled={disabled} value={area} onChange={e => { setArea(e.target.value as ContractualArea); setSpecial('NONE'); }}>
            <option value="FUNZIONARI_EQ">Funzionari/EQ (€ 1.600)</option>
            <option value="ISTRUTTORI">Istruttori (€ 750)</option>
            <option value="OPERATORI_ESPERTI">Op. Esperti (€ 650)</option>
            <option value="OPERATORI">Operatori (€ 550)</option>
          </select>
        </label>
        <label>
          Sezione speciale
          <select className={control} disabled={disabled} value={special} onChange={e => setSpecial(e.target.value as SpecialSectionKey)}>
            <option value="NONE">Ordinaria (nessuna maggiorazione)</option>
            {area === 'ISTRUTTORI' && <option value="EDUCATORI_INSEGNANTI_ART92">Educativo/docente (+€ 350)</option>}
            {area === 'ISTRUTTORI' && <option value="POLIZIA_LOCALE_COORDINAMENTO_ART96">PL coordinamento (+€ 350)</option>}
            {(area === 'ISTRUTTORI' || area === 'FUNZIONARI_EQ') && (
              <option value="ALBI_ORDINI_SANITARI_ART102_106">
                Iscrizione albi / sanitari (+€ {area === 'FUNZIONARI_EQ' ? '200' : '150'})
              </option>
            )}
          </select>
        </label>
        <label>
          Unità stimate
          <input type="number" min="0" step="1" className={control} disabled={disabled} value={units} onChange={e => setUnits(Number(e.target.value || 0))} />
        </label>
        <label>
          Mesi spettanza (su 12)
          <input type="number" min="1" max="12" step="1" className={control} disabled={disabled} value={months} onChange={e => setMonths(Number(e.target.value || 0))} />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span>Totale calcolato su 13 mensilità: <strong>{formatCurrency(total)}</strong></span>
        <button type="button" className={link} disabled={disabled || total <= 0} onClick={() => onApply(total)}>
          Applica allo stanziato
        </button>
      </div>
    </details>
  );
}

function DailyRateCalculator({
  title,
  onApply,
  disabled,
}: {
  title: string;
  onApply: (amount: number) => void;
  disabled: boolean;
}) {
  const [days, setDays] = useState<number>(200);
  const [rate, setRate] = useState<number>(2.0);
  const total = Number(new Big(Math.max(0, days || 0)).times(Math.max(0, rate || 0)).toFixed(2));
  const outOfRange = rate > 0 && (rate < 2 || rate > 15);

  return (
    <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <summary className="cursor-pointer font-semibold text-slate-900">{title}</summary>
      <div className="grid gap-2 sm:grid-cols-2 pt-2">
        <label>
          Giornate complessive stimate (personale × giorni)
          <input type="number" min="0" step="1" className={control} disabled={disabled} value={days} onChange={e => setDays(Number(e.target.value || 0))} />
        </label>
        <label>
          Tariffa giornaliera contrattata (€ 2,00 – € 15,00)
          <input type="number" min="0" max="50" step="0.1" className={control} disabled={disabled} value={rate} onChange={e => setRate(Number(e.target.value || 0))} />
        </label>
      </div>
      {outOfRange && (
        <p className="text-amber-900 font-semibold">
          Attenzione: la forbice contrattuale dal 2027 è compresa tra € 2,00 e € 15,00/giorno (art. 38, c. 4).
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span>Budget stimato: <strong>{formatCurrency(total)}</strong></span>
        <button type="button" className={link} disabled={disabled || total <= 0} onClick={() => onApply(total)}>
          Applica allo stanziato
        </button>
      </div>
    </details>
  );
}

function OnCallCalculator({ onApply, disabled }: { onApply: (amount: number) => void; disabled: boolean }) {
  const [rate12h, setRate12h] = useState<number>(CONTRACTUAL_ALLOWANCE_CONSTANTS.REPERIBILITA_12H_BASE);
  const [weekdayShifts, setWeekdayShifts] = useState<number>(0);
  const [holidayShifts, setHolidayShifts] = useState<number>(0);
  const total = Number(
    new Big(Math.max(0, weekdayShifts || 0))
      .times(Math.max(0, rate12h || 0))
      .plus(new Big(Math.max(0, holidayShifts || 0)).times(Math.max(0, rate12h || 0)).times(2))
      .toFixed(2)
  );

  return (
    <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <summary className="cursor-pointer font-semibold text-slate-900">
        Calcolatore rapido reperibilità (facoltativo · art. 24 CCNL 21.05.2018)
      </summary>
      <div className="grid gap-2 sm:grid-cols-3 pt-2">
        <label>
          Tariffa 12h feriale (€ 10,33 – € 13,00)
          <input type="number" min="10.33" max="13" step="0.01" className={control} disabled={disabled} value={rate12h} onChange={e => setRate12h(Number(e.target.value || 0))} />
        </label>
        <label>
          Turni 12h feriali stimati
          <input type="number" min="0" step="1" className={control} disabled={disabled} value={weekdayShifts} onChange={e => setWeekdayShifts(Number(e.target.value || 0))} />
        </label>
        <label>
          Turni 12h festivi / riposo (× 2)
          <input type="number" min="0" step="1" className={control} disabled={disabled} value={holidayShifts} onChange={e => setHolidayShifts(Number(e.target.value || 0))} />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span>Budget stimato: <strong>{formatCurrency(total)}</strong></span>
        <button type="button" className={link} disabled={disabled || total <= 0} onClick={() => onApply(total)}>
          Applica allo stanziato
        </button>
      </div>
    </details>
  );
}

function UnionGuaranteeCalculator({ onApply, disabled }: { onApply: (amount: number) => void; disabled: boolean }) {
  const [baseAmount, setBaseAmount] = useState<number>(0);
  const [guaranteePct, setGuaranteePct] = useState<number>(80);
  const [releasePct, setReleasePct] = useState<number>(100);
  const total = Number(
    new Big(Math.max(0, baseAmount || 0))
      .times(Math.min(90, Math.max(60, guaranteePct || 60)))
      .div(100)
      .times(Math.min(100, Math.max(0, releasePct || 0)))
      .div(100)
      .toFixed(2)
  );

  return (
    <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
      <summary className="cursor-pointer font-semibold text-slate-900">
        Calcolatore rapido elemento garanzia distacco sindacale (facoltativo · art. 12 CCNL 28.10.2026)
      </summary>
      <div className="grid gap-2 sm:grid-cols-3 pt-2">
        <label>
          Base accessoria eleggibile anno precedente (€)
          <input type="number" min="0" step="0.01" className={control} disabled={disabled} value={baseAmount || ''} onChange={e => setBaseAmount(Number(e.target.value || 0))} />
        </label>
        <label>
          Percentuale CCI (60% – 90%)
          <input type="number" min="60" max="90" step="1" className={control} disabled={disabled} value={guaranteePct} onChange={e => setGuaranteePct(Number(e.target.value || 60))} />
        </label>
        <label>
          Percentuale distacco (%)
          <input type="number" min="0" max="100" step="1" className={control} disabled={disabled} value={releasePct} onChange={e => setReleasePct(Number(e.target.value || 0))} />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span>Quota calcolata: <strong>{formatCurrency(total)}</strong></span>
        <button type="button" className={link} disabled={disabled || total <= 0} onClick={() => onApply(total)}>
          Applica allo stanziato
        </button>
      </div>
    </details>
  );
}

export function Allocation2027Section({ legacyLabels }: { legacyLabels: Record<string, string> }) {
  const { state, dispatch, saveState, setScopeAndTab } = useAppContext();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [agreementDocOpen, setAgreementDocOpen] = useState(false);
  const [closeoutCheckOpen, setCloseoutCheckOpen] = useState(false);
  const [rowDocOpen, setRowDocOpen] = useState<Record<string, boolean>>({});
  const [agreedOpenMap, setAgreedOpenMap] = useState<Record<string, boolean>>({});

  const fund = state.fundData;
  const draft = fund.annualData.riparto2027 ?? {};
  const view = resolveAllocation2027(fund, state.calculationResult);
  const { uses, proposal, agreed, closeout, performancePlan: performance, autoPerformanceActive, personnelCount, art48Applicable } = view;
  const canEdit = fund.metadata?.snapshotStatus === 'OPEN' && !saving;

  const hasConsuntivoData = Boolean(
    draft.closeout?.savings != null || view.rows.some(r => r.paid != null || r.savings != null)
  );
  const activePhase: 'planning' | 'distribution' = draft.phase ?? (hasConsuntivoData ? 'distribution' : 'planning');

  const destinationRows = view.rows.filter(row => !row.id.startsWith(AUTO_PERFORMANCE_ROW_PREFIX));
  const hasDifferentiatedAgreement = destinationRows.some(row => row.agreed != null && row.agreed !== row.proposed);
  const rowCount = view.rows.filter(row => row.proposed != null || row.agreed != null).length;
  const issues = new Map<string, string[]>();
  for (const issue of view.issues) issues.set(issue.target, [...(issues.get(issue.target) ?? []), issue.message]);

  const persistedRows = () => draft.rows ?? view.rows.filter(row => !row.id.startsWith('vincolo:'));
  const update = (patch: Partial<Allocation2027>) =>
    dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { riparto2027: { ...draft, ...patch } } });
  const edit = (row: AllocationRow2027, patch: Partial<AllocationRow2027>) =>
    update({
      rows: [...persistedRows().filter(item => item.id !== row.id), { ...row, ...patch }].sort(
        (left, right) => view.rows.findIndex(item => item.id === left.id) - view.rows.findIndex(item => item.id === right.id)
      ),
    });

  const doc = (label: string, value: string | undefined, apply: (next: string) => void) => (
    <DocumentReference2027 label={label} value={value} onChange={apply} />
  );
  const numeric = (label: string, value: number | undefined, path: string, apply: (next?: number) => void) => (
    <label className="block text-sm font-medium text-slate-900">
      {label}
      <MonetaryInput
        aria-label={label}
        className={control}
        monetaryPath={'annualData.riparto2027.' + path}
        acceptLocaleDecimal
        value={value ?? ''}
        placeholder="0,00"
        onChange={event => apply(event.target.value === '' ? undefined : Number(event.target.value))}
      />
    </label>
  );

  const sourceLink = (source?: AllocationSource) => {
    if (!source) return null;
    if (source.id.startsWith('residue:')) return jump('uses-residue-' + source.id.slice(8), 'Apri il residuo');
    return (
      <button type="button" className={link} onClick={() => openOrigin(source.id)}>
        Apri la fonte
      </button>
    );
  };

  function openOrigin(id: string) {
    const source =
      id === 'stable' || id === 'priority'
        ? 'risorse-stabili-2027'
        : id === 'variabile-tipo-e'
          ? 'variabile-tipo-e'
          : id.startsWith('ART37_VAR:')
            ? 'risorsa-' + id.slice(10)
            : 'variabili-decurtazioni-2027';
    returnToArt23(state.hydratedSnapshotKey!, source);
    void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
  }

  async function save() {
    setSaving(true);
    setNotice('');
    try {
      const result = await saveState();
      setNotice(result.success ? 'Riparto salvato nella pratica 2027.' : result.error ?? 'Salvataggio da verificare.');
    } finally {
      setSaving(false);
    }
  }

  const complete = proposal.freeBalance === 0 && proposal.restrictions.every(item => !item.unassigned);
  const irregular = !!(proposal.performanceGap || proposal.majorityGap || view.issues.length);
  const proposedStatus = view.simulation
    ? 'Simulazione · fonti da completare'
    : irregular
      ? complete
        ? 'Riparto quadrato con rilievi'
        : 'Proposta con rilievi'
      : complete
        ? 'Proposta quadrata e verificata'
        : 'Proposta parziale';

  const variablePerformance = view.rows.find(row => row.institute && row.id.startsWith(AUTO_PERFORMANCE_ROW_PREFIX) && row.source === 'variable');
  const criteria = fund.distribuzioneRisorseData;
  const availableTotal =
    view.performanceBudget.availableTotal == null ? undefined : view.performanceBudget.availableTotal / 100;
  const availableVariable =
    view.performanceBudget.availableVariable == null ? undefined : view.performanceBudget.availableVariable / 100;
  const availableStable =
    view.performanceBudget.availableStable == null ? undefined : view.performanceBudget.availableStable / 100;
  const projects = draft.organisationalProjects ?? [];

  const updateProject = (id: string, patch: Partial<OrganisationalProject2027>) => {
    const next = projects.map(item => (item.id === id ? { ...item, ...patch } : item));
    update({ organisationalProjects: next });
  };

  const updatePerfConsuntivo = (patch: Partial<PerformanceConsuntivo2027>) => {
    update({ performanceConsuntivo: { ...draft.performanceConsuntivo, ...patch } });
  };

  const review = (phase: typeof proposal, id: string) => (
    <div className="grid gap-3 md:grid-cols-2" data-testid={id}>
      {[
        {
          key: 'majority',
          title: 'Parte prevalente alle lettere a)–f) (> 50% di Vnet)',
          value: phase.group,
          minimum: phase.majorityMinimum,
          gap: phase.majorityGap,
          jump: 'lettere',
        },
        {
          key: 'performance',
          title: 'Almeno il 30% di Vnet alla performance (lett. a + b)',
          value: phase.performance,
          minimum: phase.performanceMinimum,
          gap: phase.performanceGap,
          jump: 'performance',
        },
      ].map(check => (
        <div
          key={check.key}
          className={'rounded-lg p-3 border text-sm ' + (check.gap ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-emerald-200 bg-emerald-50/70 text-emerald-950')}
          data-testid={id + '-' + check.key}
        >
          <h4 className="font-semibold">{check.title}</h4>
          <p>
            Base Vnet {money(view.basis)} · destinati {money(check.value)} · minimo {money(check.minimum)}.
          </p>
          <p className="font-medium">
            {view.basis == null
              ? 'Verifica da completare'
              : view.basis === 0
                ? 'Base zero documentata'
                : check.gap
                  ? 'Mancano ' + money(check.gap)
                  : 'Rispettato'}
          </p>
          {!!check.gap &&
            jump(
              phase === proposal && check.jump === 'performance' && variablePerformance
                ? target(variablePerformance.id)
                : 'destinazioni-riparto-2027',
              check.jump === 'performance' ? 'Correggi le destinazioni alla performance' : 'Rivedi le destinazioni da a) a f)'
            )}
        </div>
      ))}
    </div>
  );

  return (
    <section id="prospetto-utilizzo-2027" tabIndex={-1} className={'space-y-4 ' + fund2027Surface}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-bold text-[#1b0e0e]">2 · Prospetto di utilizzo e distribuzione 2027 (Art. 38)</h3>
          <p className="text-xs text-slate-600">
            Ripartizione contrattata (lett. c–l, comma 5, istituti Sez. 5 e performance in Sezione 3) con verifica dei vincoli di prevalenza/performance{activePhase === 'distribution' ? ', liquidato ed economie riportabili al 2028' : ''}.
          </p>
        </div>
        <span className="inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
          {activePhase === 'planning' ? 'Fase 1 · Contrattazione' : 'Fase 2 · Distribuzione'}
        </span>
      </div>

      <div className="flex flex-wrap gap-3">
        {jump('riepilogo-disponibilita-2027', 'Torna alle risorse disponibili per la contrattazione')}
        <button type="button" className={link} onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'reports')}>
          Apri Documenti del Fondo 2027
        </button>
      </div>

      <div id="riepilogo-riparto-2027" tabIndex={-1} className={block}>
        <strong data-testid="allocation-status" className="text-slate-900">
          {proposedStatus}
        </strong>
        <dl className="grid gap-2 text-sm sm:grid-cols-2 xl:grid-cols-3">
          <div>
            <dt className="text-slate-500">Disponibile per gli utilizzi</dt>
            <dd className="font-semibold" data-testid="allocation-available">
              {money(uses.available == null ? undefined : Math.round(uses.available * 100))}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Vincoli riservati</dt>
            <dd className="font-semibold">{money(Math.round(uses.restricted * 100))}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Libero da ripartire</dt>
            <dd className="font-semibold">{money(uses.free == null ? undefined : Math.round(uses.free * 100))}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Proposto sulle risorse libere</dt>
            <dd className="font-semibold" data-testid="allocation-proposed">
              {money(proposal.unrestricted)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Proposta e vincoli riservati</dt>
            <dd className="font-semibold" data-testid="allocation-reconciled">
              {money(proposal.reconciled)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">{(proposal.freeBalance ?? 0) < 0 ? 'Eccedenza della proposta' : 'Saldo libero ancora da destinare'}</dt>
            <dd className="font-semibold" data-testid="allocation-balance">
              {money(proposal.freeBalance == null ? undefined : Math.abs(proposal.freeBalance))}
            </dd>
          </div>
          {hasDifferentiatedAgreement && (
            <div>
              <dt className="text-slate-500">Concordato in CCI (se diverso)</dt>
              <dd className="font-semibold" data-testid="allocation-agreed">
                {money(agreed.allocated)}
              </dd>
            </div>
          )}
          {activePhase === 'distribution' && (
            <>
              <div>
                <dt className="text-slate-500">Effettivamente erogato (liquidato)</dt>
                <dd className="font-semibold" data-testid="allocation-paid">
                  {money(view.rows.some(row => row.paid != null) ? view.paid : undefined)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Ancora da liquidare</dt>
                <dd className="font-semibold" data-testid="allocation-outstanding">
                  {money(view.rows.some(row => row.proposed != null || row.agreed != null) ? view.outstanding : undefined)}
                </dd>
              </div>
            </>
          )}
        </dl>
        <p className="text-xs text-slate-700">
          Disponibile libero per fonte · stabile {money(uses.stableFree == null ? undefined : Math.round(uses.stableFree * 100))} · variabile{' '}
          {money(uses.variableFree == null ? undefined : Math.round(uses.variableFree * 100))}.
        </p>
        {view.simulation && (
          <p className="text-xs text-amber-900">
            Completa la costituzione e i riscontri sulle disponibilità prima di qualificare il riparto.{' '}
            {jump('riepilogo-disponibilita-2027', 'Verifica le disponibilità')}
          </p>
        )}
        {proposal.restrictions.some(item => item.unassigned) && (
          <p className="text-xs font-medium text-amber-900">
            Quote vincolate ancora da attribuire {money(proposal.restrictions.reduce((sum, item) => sum + item.unassigned, 0))}.
          </p>
        )}
        {view.hasAgreement && (
          <p className="text-xs text-slate-600">
            {draft.agreement && 'Estremi dell’accordo · ' + draft.agreement + '.'} Le modifiche alla proposta lasciano visibili gli importi concordati e liquidati.
          </p>
        )}
      </div>

      <div id="controlli-riparto-2027" className={block}>
        <h4 className="font-semibold text-slate-900">4 · Art. 38, comma 3 · Base Vnet, prevalenza e quota performance 30%</h4>
        <p className="text-xs text-slate-700">
          Variabile corrente libera {money(uses.variableFree == null ? undefined : Math.round(uses.variableFree * 100))} · Variabile corrente vincolata{' '}
          {money(Math.round(uses.restrictedVariable * 100))} · Esclusioni dal denominatore Vnet (lett. e / messi / case da gioco) {money(view.excluded)}.
        </p>
        <p className="text-xs text-slate-800">
          Denominatore <strong>Vnet = {money(view.basis)}</strong>
          {view.basis == null && ' · Subtotale noto ' + money(view.knownBase)}.
        </p>
        {view.basis == null && (
          <p className="text-xs text-amber-900">
            Completa il perimetro delle variabili e collega le decurtazioni alle voci interessate.{' '}
            <button type="button" className={link} onClick={() => openOrigin('variable')}>
              Apri risorse variabili e decurtazioni
            </button>
          </p>
        )}
        {review(proposal, 'allocation-check')}
        <details className="text-xs">
          <summary className="cursor-pointer font-medium text-slate-700">Voci comprese ed escluse dalla base variabile Vnet</summary>
          <ul className="mt-2 space-y-1.5 text-slate-700">
            {view.basisRows.map(row => (
              <li key={row.id}>
                <strong>{row.title}</strong> · {money(row.net)} al netto delle riduzioni · {row.exclusion ?? 'Compresa in Vnet'}. {row.act}{' '}
                <button type="button" className={link} onClick={() => openOrigin(row.id)}>
                  Apri la fonte
                </button>
              </li>
            ))}
            {!!view.unidentifiedCuts.length && (
              <li>Decurtazioni generali senza collegamento alla singola risorsa: verificare l’imputazione in presenza di risorse escluse.</li>
            )}
          </ul>
        </details>
        {view.hasAgreement && (
          <details className="text-xs">
            <summary className="cursor-pointer font-medium text-slate-700">Controlli sul riparto concordato</summary>
            <div className="mt-2">{review(agreed, 'allocation-agreed-check')}</div>
          </details>
        )}
      </div>

      {view.advisories.length > 0 && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-950 space-y-1" role="status">
          <strong>Promemoria normativi di verifica:</strong>
          <ul className="list-disc pl-5">
            {view.advisories.map((adv, idx) => (
              <li key={adv.target + idx}>{adv.message}</li>
            ))}
          </ul>
        </div>
      )}

      <fieldset disabled={!canEdit} className="space-y-4">
        <legend className="sr-only">Istituti, performance, art. 48 e progetti</legend>

        <div id="destinazioni-riparto-2027" tabIndex={-1} className={block}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-semibold text-slate-900">Destinazioni per istituto (indennità e altre voci · competenza 2027)</h4>
              <p className="text-xs text-slate-600">
                Inserisci qui le indennità, i compensi e le altre destinazioni diverse dalla performance; il budget residuo alimenta automaticamente la Sezione 3.
              </p>
            </div>
            <span className="text-xs text-slate-500">
              {activePhase === 'planning' ? 'Vista Stanziato' : 'Vista Erogato e Risparmi'}
            </span>
          </div>
          {view.hasRecovered && (
            <p className="text-xs text-amber-900">
              La pratica contiene stanziamenti già salvati. Verifica fonte, titolo e atti prima di qualificarli nel riparto 2027.
            </p>
          )}

          {/* Estremi CCI opt-in */}
          <div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                checked={agreementDocOpen || Boolean(draft.agreement?.trim())}
                onChange={e => setAgreementDocOpen(e.target.checked)}
              />
              <span>Vuoi introdurre gli estremi del contratto integrativo sottoscritto (CCI)?</span>
              <span className="text-slate-400">(facoltativo)</span>
            </label>
            {(agreementDocOpen || Boolean(draft.agreement?.trim())) && (
              <div className="mt-2">{doc('Estremi del contratto integrativo sottoscritto', draft.agreement, agreement => update({ agreement }))}</div>
            )}
          </div>

          {destinationRows.map((row) => {
            const persistedIdx = persistedRows().findIndex(item => item.id === row.id);
            const pathIndex = persistedIdx >= 0 ? persistedIdx : 0;
            const source = view.sources.find(item => item.id === row.source);
            const locked = row.agreed != null || row.paid != null;
            const reserved = row.id.startsWith('vincolo:');
            const isLegacyPerfRow = row.institute != null && performanceInstitutes.has(row.institute);
            const spec: AllocationInstituteSpec | undefined = row.institute
              ? allocationInstitutes[row.institute]
              : undefined;
            const isStatutory = source?.allowed === 'statutory';
            const proposedCents = Math.round((row.proposed ?? 0) * 100);
            const agreedCents = Math.round((row.agreed ?? 0) * 100);
            const hasDiffAgreed = row.agreed != null && row.agreed !== row.proposed;
            const showAgreedInput = agreedOpenMap[row.id] ?? hasDiffAgreed;
            const statutoryAligned = Boolean(
              isStatutory &&
                source?.capacity != null &&
                proposedCents === source.capacity &&
                (!view.hasAgreement || agreedCents === source.capacity)
            );
            const vacation = projectVacationAllowance2027(row.vacation);
            const hasRowDocs = Boolean(row.act?.trim() || row.paymentAct?.trim());
            const showRowDocs = rowDocOpen[row.id] ?? hasRowDocs;
            const baseForSavings = row.agreed ?? row.proposed ?? 0;
            const residualSavingsSuggested = Number(Math.max(0, baseForSavings - (row.paid ?? 0)).toFixed(2));

            return (
              <details key={row.id} id={target(row.id)} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/40 p-3" data-testid="allocation-row">
                <summary className="cursor-pointer">
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {spec && <span className={natureBadgeCls[spec.nature]}>{spec.code} · {spec.nature}</span>}
                    <strong>
                      {isStatutory && source
                        ? `V12 · ${source.name}`
                        : row.institute === 'legacy' && row.recovered
                          ? legacyLabels[row.recovered] ?? titleOf(row.institute)
                          : titleOf(row.institute)}
                    </strong>
                    {!isStatutory && source?.destination ? <span className="text-slate-600">· {source.destination}</span> : null}
                    <span className="text-slate-700">· Stanziato / Concordato {money(row.proposed == null ? undefined : Math.round(row.proposed * 100))}</span>
                    {hasDiffAgreed && <span className="text-slate-700">· Concordato CCI {money(Math.round(row.agreed! * 100))}</span>}
                    {activePhase === 'distribution' && row.paid != null && (
                      <span className="text-emerald-800 font-medium">· Erogato {money(Math.round(row.paid * 100))}</span>
                    )}
                    {activePhase === 'distribution' && row.savings != null && row.savings > 0 && (
                      <span className="text-sky-800 font-medium">· Risparmio {money(Math.round(row.savings * 100))}</span>
                    )}
                    {isStatutory && source?.capacity != null && (
                      <span
                        className={
                          'inline-block rounded px-2 py-0.5 text-xs font-semibold ' +
                          (statutoryAligned ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900')
                        }
                      >
                        {statutoryAligned ? `Allineato a costituzione (${money(source.capacity)})` : `Scostamento da costituzione (${money(source.capacity)})`}
                      </span>
                    )}
                  </span>
                </summary>

                {isLegacyPerfRow && (
                  <p className="text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded p-2">
                    Voce performance inserita manualmente in una versione precedente: rimuovila per attivare il calcolo automatico integrato nella Sezione 3.
                  </p>
                )}

                {spec && (
                  <p className="text-xs text-slate-600">
                    <strong>Norma Guida:</strong> {spec.normativeRef}
                    {spec.guidance ? ` · ${spec.guidance}` : ''}
                    {!spec.countsForMajority && row.institute !== 'organisational' && row.institute !== 'individual' && ' · Non computata tra a)–f).'}
                  </p>
                )}

                {source && (
                  <p className="text-xs text-slate-700">
                    Fonte <strong>{source.name}</strong> · {source.component === 'STABLE' ? 'Stabile' : 'Variabile'} {source.year ?? 2027}.
                    {isStatutory && source.normativeSource ? ' Disposizione: ' + source.normativeSource + '.' : ''}
                    {source.act && ' ' + source.act + '.'} {source.destination && ' Quota in costituzione ' + money(source.capacity) + '.'} {sourceLink(source)}
                  </p>
                )}

                {isStatutory && source?.capacity != null && !statutoryAligned && (
                  <p>
                    <button
                      type="button"
                      className={link}
                      onClick={() => {
                        const targetAmount = source.capacity! / 100;
                        edit(row, {
                          proposed: targetAmount,
                          ...(view.hasAgreement ? { agreed: targetAmount } : {}),
                        });
                      }}
                    >
                      {locked
                        ? `Allinea proposto e concordato all’importo in costituzione (${money(source.capacity)})`
                        : `Allinea all’importo in costituzione (${money(source.capacity)})`}
                    </button>
                  </p>
                )}

                {row.recovered && (
                  <p className="text-xs text-slate-600">
                    Ripreso dalla Distribuzione già salvata{legacyLabels[row.recovered] ? ' · ' + legacyLabels[row.recovered] : ''}.
                  </p>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-medium text-slate-900">
                    Istituto
                    <select
                      aria-label="Istituto"
                      className={control}
                      value={row.institute ?? ''}
                      disabled={locked || (reserved && isStatutory)}
                      onChange={e => edit(row, { institute: (e.target.value || undefined) as AllocationInstitute | undefined, restrictionVerified: undefined })}
                    >
                      <option value="">Da indicare</option>
                      {isLegacyPerfRow && row.institute && (
                        <option value={row.institute}>{allocationInstitutes[row.institute].code} · {titleOf(row.institute)}</option>
                      )}
                      {groupedInstituteKeys.map(group => (
                        <optgroup key={group.label} label={group.label}>
                          {group.keys
                            .filter(key => allocationKeys.includes(key))
                            .map(key => (
                              <option key={key} value={key}>
                                {allocationInstitutes[key].code} · {titleOf(key)}
                              </option>
                            ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>

                  <label className="block text-sm font-medium text-slate-900">
                    Fonte di finanziamento
                    <select
                      aria-label="Fonte di finanziamento"
                      className={control}
                      value={row.source ?? ''}
                      disabled={locked || reserved}
                      onChange={e => edit(row, { source: e.target.value || undefined, restrictionVerified: undefined })}
                    >
                      <option value="">Da indicare</option>
                      {view.sources.map(item => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                          {item.allowed === 'statutory' && item.normativeSource ? ' · ' + item.normativeSource : ''}
                          {item.reserved ? ' · Vincolata' + (item.capacity != null ? ' (' + money(item.capacity) + ')' : '') + ': ' + item.destination : ''}
                        </option>
                      ))}
                      {row.source && !source && <option value={row.source}>Fonte da riesaminare</option>}
                    </select>
                  </label>

                  {row.institute === 'statutory' && !view.sources.some(item => item.allowed === 'statutory') && (
                    <p className="sm:col-span-2 text-xs text-amber-900">
                      Nessuna disposizione di legge registrata in costituzione.{' '}
                      <button type="button" className={link} onClick={() => openOrigin('variabile-tipo-e')}>
                        Apri Costituzione → Trattamenti previsti da disposizioni di legge
                      </button>
                    </p>
                  )}

                  {source?.reserved && !source.allowed && (
                    <label className="sm:col-span-2 flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!row.restrictionVerified}
                        onChange={event => edit(row, { restrictionVerified: event.target.checked })}
                      />
                      Questo istituto rispetta la destinazione indicata nell’atto
                    </label>
                  )}

                  {numeric('Importo stanziato / concordato (€)', row.proposed, 'rows.' + pathIndex + '.proposed', proposed => edit(row, { proposed }))}

                  <div className="sm:col-span-2">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                        checked={showAgreedInput}
                        onChange={e => {
                          const checked = e.target.checked;
                          setAgreedOpenMap(prev => ({ ...prev, [row.id]: checked }));
                          if (!checked && row.agreed != null) edit(row, { agreed: undefined });
                        }}
                      />
                      <span>L’importo definitivo concordato in CCI differisce dallo stanziato iniziale?</span>
                      <span className="text-slate-400">(facoltativo)</span>
                    </label>
                    {showAgreedInput && (
                      <div className="mt-2 sm:w-1/2">
                        {numeric('Importo definitivo concordato in CCI (€)', row.agreed, 'rows.' + pathIndex + '.agreed', agreed => edit(row, { agreed }))}
                      </div>
                    )}
                  </div>

                  {activePhase === 'distribution' && (
                    <>
                      {numeric('Effettivamente erogato / liquidato (€)', row.paid, 'rows.' + pathIndex + '.paid', paid => edit(row, { paid }))}
                      <div>
                        {numeric('Risparmi per il bilancio / economie (€)', row.savings, 'rows.' + pathIndex + '.savings', savings =>
                          edit(row, { savings })
                        )}
                        {residualSavingsSuggested > 0 && (
                          <button
                            type="button"
                            className="mt-1 text-xs font-semibold text-red-800 underline"
                            onClick={() => edit(row, { savings: residualSavingsSuggested })}
                          >
                            Calcola risparmio residuo ({formatCurrency(residualSavingsSuggested)})
                          </button>
                        )}
                      </div>
                    </>
                  )}

                  {activePhase === 'distribution' && (row.agreed != null || row.proposed != null) && (
                    <p className="text-xs text-slate-700 self-end pb-2">
                      Da liquidare su questa destinazione: <strong data-testid="allocation-row-outstanding">{money(view.outstandingFor(row))}</strong>
                    </p>
                  )}
                </div>

                {/* Calcolatori opzionali per istituto */}
                {row.institute === 'newProgressions' && (
                  <NewProgressionsCalculator disabled={canEdit === false || locked} onApply={proposed => edit(row, { proposed })} />
                )}
                {row.institute === 'conditions' && (
                  <DailyRateCalculator
                    title="Calcolatore rapido condizioni di lavoro (facoltativo · € 2–15/giorno)"
                    disabled={canEdit === false || locked}
                    onApply={proposed => edit(row, { proposed })}
                  />
                )}
                {row.institute === 'external' && (
                  <DailyRateCalculator
                    title="Calcolatore rapido servizio esterno PL (facoltativo · € 2–15/giorno)"
                    disabled={canEdit === false || locked}
                    onApply={proposed => edit(row, { proposed })}
                  />
                )}
                {row.institute === 'onCall' && (
                  <OnCallCalculator disabled={canEdit === false || locked} onApply={proposed => edit(row, { proposed })} />
                )}
                {row.institute === 'union' && (
                  <UnionGuaranteeCalculator disabled={canEdit === false || locked} onApply={proposed => edit(row, { proposed })} />
                )}

                {row.institute === 'leave' && (
                  <fieldset className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
                    <legend className="px-1 text-xs font-semibold text-slate-900">
                      Calcolatore indennità ferie · art. 30, c. 1-bis (O16 · facoltativo)
                    </legend>
                    <div className="rounded border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        Calcolo automatico dall’elenco Personale in servizio:{' '}
                        <strong>{formatCurrency(uses.personnelVacation.total)}</strong> ({uses.personnelVacation.eligibleCount} su{' '}
                        {uses.personnelVacation.evaluatedCount} dipendenti sopra soglia € 3,00/giorno).
                      </div>
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          className={link}
                          disabled={!canEdit || locked || uses.personnelVacation.evaluatedCount === 0}
                          onClick={() => edit(row, { proposed: uses.personnelVacation.total })}
                        >
                          Applica calcolo automatico da Personale
                        </button>
                        <button type="button" className={link} onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'personale')}>
                          Compila in Personale in servizio
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600">
                      Oppure calcola rapidamente su un singolo dipendente inserendo direttamente la somma 2026 delle tre indennità e le giornate di ferie 2027:
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {numeric(
                        'Somma 2026 delle 3 indennità (turno + esterno + condizioni lavoro) (€)',
                        row.vacation?.previousYearCombinedTotal,
                        'rows.' + pathIndex + '.vacation.previousYearCombinedTotal',
                        previousYearCombinedTotal =>
                          edit(row, { vacation: { ...row.vacation, previousYearCombinedTotal } })
                      )}
                      <label className="block text-sm font-medium text-slate-900">
                        Giornate di ferie 2027
                        <input
                          type="number"
                          min="0"
                          step="1"
                          className={control}
                          value={row.vacation?.vacationDays ?? ''}
                          onChange={event => {
                            const days = event.target.valueAsNumber;
                            if (event.target.value === '' || (Number.isSafeInteger(days) && days >= 0))
                              edit(row, {
                                vacation: { ...row.vacation, vacationDays: event.target.value === '' ? undefined : days },
                              });
                          }}
                        />
                      </label>
                    </div>

                    <details className="text-xs text-slate-600">
                      <summary className="cursor-pointer">Inserisci separatamente le 3 voci 2026 (turno / servizio esterno / condizioni lavoro)</summary>
                      <div className="grid gap-2 sm:grid-cols-3 pt-2">
                        {([
                          ['previousYearShift', 'Indennità di turno 2026'],
                          ['previousYearExternalService', 'Servizio esterno 2026'],
                          ['previousYearWorkingConditions', 'Condizioni di lavoro 2026'],
                        ] as const).map(([field, label]) => (
                          <div key={field}>
                            {numeric(label, row.vacation?.[field], 'rows.' + pathIndex + '.vacation.' + field, value =>
                              edit(row, { vacation: { ...row.vacation, previousYearCombinedTotal: undefined, [field]: value } })
                            )}
                          </div>
                        ))}
                      </div>
                    </details>

                    <p aria-live="polite" className="text-xs text-slate-800">
                      {vacation
                        ? 'Valore giornaliero ' +
                          money(Math.round(vacation.dailyAmount * 100)) +
                          ' · ' +
                          (vacation.eligible ? 'Soglia raggiunta' : 'Soglia da € 3,00 non raggiunta') +
                          ' · Totale ' +
                          money(Math.round(vacation.amount * 100))
                        : 'Completa gli importi 2026 e le giornate 2027 per stimare il singolo dipendente.'}
                    </p>
                    <button
                      type="button"
                      className={link}
                      disabled={!vacation}
                      onClick={() => {
                        if (vacation) edit(row, { proposed: vacation.amount });
                      }}
                    >
                      Usa il calcolo nella proposta
                    </button>
                  </fieldset>
                )}

                {/* Riferimenti documentali di riga opt-in */}
                <div>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                      checked={showRowDocs}
                      onChange={e => setRowDocOpen(prev => ({ ...prev, [row.id]: e.target.checked }))}
                    />
                    <span>Vuoi introdurre i riferimenti agli atti della destinazione o liquidazione?</span>
                    <span className="text-slate-400">(facoltativo)</span>
                  </label>
                  {showRowDocs && (
                    <div className="mt-2 grid gap-3 sm:grid-cols-2 rounded-lg border border-slate-200 bg-white p-3">
                      {doc('Riferimento della destinazione', row.act, act => edit(row, { act }))}
                      {doc('Atto di liquidazione', row.paymentAct, paymentAct => edit(row, { paymentAct }))}
                    </div>
                  )}
                </div>

                {issues.get(row.id)?.map((message, i) => (
                  <p key={i} className="text-xs font-medium text-amber-900">
                    {message}
                  </p>
                ))}
                <div className="flex flex-wrap gap-3">
                  {!locked && !reserved && (
                    <button
                      type="button"
                      className={link}
                      onClick={() => update({ rows: persistedRows().filter(item => item.id !== row.id) })}
                    >
                      Rimuovi destinazione
                    </button>
                  )}
                  {jump('riepilogo-riparto-2027', 'Torna al riepilogo del riparto')}
                </div>
              </details>
            );
          })}

          <div>
            <button
              type="button"
              className={link}
              onClick={() => {
                const id = crypto.randomUUID();
                update({ rows: [...persistedRows(), { id }] });
                requestAnimationFrame(() => focusArt23Source(target(id)));
              }}
            >
              Aggiungi destinazione
            </button>
          </div>
        </div>

        {/* 3 · Performance automatica, Modulo Art. 48 e Progetti */}
        <div id="performance-riparto-2027" tabIndex={-1} className="space-y-4">
          {/* Riquadro A · Budget automatico Performance & riparto Individuale / Organizzativa */}
          <section className={block} data-testid="performance-auto-2027">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-semibold text-slate-900">3 · Performance individuale, organizzativa, Art. 48 e Progetti</h4>
                <p className="text-xs text-slate-600">
                  Il residuo libero del Fondo dopo oneri fissi, vincoli e destinazioni della Sezione 2 alimenta automaticamente la Performance (nessuna duplicazione nelle destinazioni).
                </p>
              </div>
              <span
                className={
                  'inline-block rounded px-2.5 py-0.5 text-xs font-bold ' +
                  (autoPerformanceActive ? 'bg-emerald-100 text-emerald-900' : 'bg-sky-100 text-sky-950')
                }
              >
                {autoPerformanceActive ? 'Inclusa automaticamente nel riparto' : 'Imposta % per includere nel riparto'}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <div>
                <span className="text-xs text-slate-500 block">Budget automatico Performance</span>
                <strong className="text-lg text-slate-900" data-testid="performance-auto-budget">
                  {availableTotal == null ? 'Da acquisire' : formatCurrency(availableTotal)}
                </strong>
                {availableTotal != null && (
                  <span className="text-[11px] text-slate-600 block">
                    Variabile libera {formatCurrency(availableVariable ?? 0)} · Stabile libera {formatCurrency(availableStable ?? 0)}
                  </span>
                )}
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Performance individuale totale (N02 + N03)</span>
                <strong className="text-base text-slate-900" data-testid="performance-individual-total">
                  {performance.status === 'AVAILABLE' ? formatCurrency(performance.individualTotal) : '—'}
                </strong>
                {performance.status === 'AVAILABLE' && (
                  <span className="text-[11px] text-slate-600 block">
                    Ordinaria N02: {formatCurrency(performance.individualOrdinary)} · Magg. N03: {formatCurrency(performance.premiumTotal)}
                  </span>
                )}
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Performance organizzativa (collettiva N01)</span>
                <strong className="text-base text-slate-900" data-testid="performance-organisational-total">
                  {performance.status === 'AVAILABLE' ? formatCurrency(performance.organisationalTotal) : '—'}
                </strong>
                {performance.status === 'AVAILABLE' && (
                  <span className="text-[11px] text-slate-600 block">
                    Netta: {formatCurrency(performance.organisationalNet)} · Progetti: {formatCurrency(performance.projectsTotal)}
                  </span>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-900">
                % Performance individuale
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  className={control}
                  value={criteria.criteri_percPerfIndividuale ?? ''}
                  placeholder="Es. 50"
                  onChange={event => {
                    const value = event.target.valueAsNumber;
                    if (event.target.value === '' || (Number.isFinite(value) && value >= 0 && value <= 100)) {
                      dispatch({
                        type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA',
                        payload: { criteri_percPerfIndividuale: event.target.value === '' ? undefined : value },
                      });
                    }
                  }}
                />
              </label>
              <label className="block text-sm font-medium text-slate-900">
                % Performance organizzativa (collettiva)
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  className={control}
                  value={performance.organisationalPercent}
                  onChange={event => {
                    const value = event.target.valueAsNumber;
                    if (event.target.value === '') {
                      dispatch({
                        type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA',
                        payload: { criteri_percPerfIndividuale: 100 },
                      });
                    } else if (Number.isFinite(value) && value >= 0 && value <= 100) {
                      dispatch({
                        type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA',
                        payload: { criteri_percPerfIndividuale: Number((100 - value).toFixed(2)) },
                      });
                    }
                  }}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500">Scelte rapide Ind./Org.:</span>
              {([50, 60, 70] as const).map(pct => (
                <button
                  key={pct}
                  type="button"
                  className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 font-semibold text-slate-700 hover:border-[#cc4331] hover:text-[#cc4331]"
                  onClick={() =>
                    dispatch({
                      type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA',
                      payload: { criteri_percPerfIndividuale: pct },
                    })
                  }
                >
                  {pct}% / {100 - pct}%
                </button>
              ))}
              <button type="button" className={link + ' ml-auto'} onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'personale')}>
                Apri Personale in servizio
              </button>
            </div>

            {activePhase === 'distribution' && performance.status === 'AVAILABLE' && performance.individualOrdinary > 0 && (
              <div className="grid gap-3 sm:grid-cols-2 rounded-lg border border-sky-200 bg-sky-50/60 p-3">
                {numeric(
                  'Effettivamente erogato · Perf. individuale ordinaria N02 (€)',
                  draft.performanceConsuntivo?.individualPaid,
                  'performanceConsuntivo.individualPaid',
                  individualPaid => updatePerfConsuntivo({ individualPaid })
                )}
                <div>
                  {numeric(
                    'Risparmi · Perf. individuale ordinaria N02 (€)',
                    draft.performanceConsuntivo?.individualSavings,
                    'performanceConsuntivo.individualSavings',
                    individualSavings => updatePerfConsuntivo({ individualSavings })
                  )}
                  {performance.individualOrdinary - (draft.performanceConsuntivo?.individualPaid ?? 0) > 0 && (
                    <button
                      type="button"
                      className="mt-1 text-xs font-semibold text-red-800 underline"
                      onClick={() =>
                        updatePerfConsuntivo({
                          individualSavings: Number(
                            Math.max(0, performance.individualOrdinary - (draft.performanceConsuntivo?.individualPaid ?? 0)).toFixed(2)
                          ),
                        })
                      }
                    >
                      Calcola risparmio residuo ({formatCurrency(Math.max(0, performance.individualOrdinary - (draft.performanceConsuntivo?.individualPaid ?? 0)))})
                    </button>
                  )}
                </div>
              </div>
            )}

            {performance.status === 'UNAVAILABLE' && (
              <p className="text-xs text-amber-900 font-medium">{performance.issue}</p>
            )}
          </section>

          {/* Riquadro B · Maggiorazione premio individuale (Art. 48) */}
          <section className={block} data-testid="art48-module-2027">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-semibold text-slate-900">Maggiorazione del premio individuale (Art. 48 CCNL 23.02.2026)</h4>
                <p className="text-xs text-slate-600">
                  Regole contrattuali: non applicabile fino a 5 dipendenti; minimo 25% con 6–10 dipendenti; minimo 30% oltre 10 dipendenti; riducibile fino al 20% con obiettivi di ente (art. 48, c. 4).
                </p>
              </div>
              <span
                className={
                  'inline-block rounded px-2 py-0.5 text-xs font-bold ' +
                  (art48Applicable === false
                    ? 'bg-slate-200 text-slate-800'
                    : art48Applicable === true
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-amber-100 text-amber-900')
                }
              >
                {personnelCount == null
                  ? 'Organico da acquisire'
                  : art48Applicable === false
                    ? `Disattivato (${personnelCount} dip. ≤ 5)`
                    : `Attivo (${personnelCount} dip. · min ${performance.minPremiumPercent}%)`}
              </span>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1">
              <label className="block text-sm font-medium text-slate-900">
                Numero di dipendenti che partecipano alla distribuzione del Fondo
                <input
                  type="number"
                  min="0"
                  step="1"
                  className={control}
                  value={draft.performanceParticipants ?? ''}
                  placeholder="Es. 25"
                  onChange={event => {
                    const raw = event.target.value;
                    if (raw === '') {
                      update({ performanceParticipants: undefined, zeroParticipantsReason: undefined });
                      return;
                    }
                    const parsed = Number(raw);
                    if (Number.isSafeInteger(parsed) && parsed >= 0) {
                      update({ performanceParticipants: parsed, zeroParticipantsReason: parsed === 0 ? draft.zeroParticipantsReason : undefined });
                    }
                  }}
                />
              </label>
              <p className="text-[11px] text-slate-600">
                Obbligatorio per il riparto definitivo. Puoi salvare la bozza senza indicare il numero.
              </p>
              {draft.performanceParticipants === 0 && (
                <label className="block text-sm font-medium">
                  Motivazione dell’assenza di partecipanti
                  <textarea className={control} value={draft.zeroParticipantsReason ?? ''}
                    onChange={event => update({ zeroParticipantsReason: event.target.value })} />
                </label>
              )}
            </div>

            {art48Applicable === false ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                L’ente ha {personnelCount} {personnelCount === 1 ? 'dipendente' : 'dipendenti'} in servizio (≤ 5): ai sensi dell’art. 48 del CCNL 23.02.2026 la maggiorazione del premio individuale <strong>non si applica</strong> (accantonamento N03 = € 0,00).
              </div>
            ) : (
              <>
                <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!criteria.art48_applicaObiettiviEnte}
                    onChange={event =>
                      dispatch({
                        type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA',
                        payload: { art48_applicaObiettiviEnte: event.target.checked },
                      })
                    }
                  />
                  Riduzione percentuale con obiettivi misurabili dell’ente (art. 48, c. 4 · soglia minima 20%)
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-medium text-slate-900">
                    % Maggiorazione premio individuale (min {performance.minPremiumPercent}%)
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      className={control}
                      value={criteria.criteri_percMaggiorazionePremio ?? ''}
                      placeholder={String(performance.minPremiumPercent)}
                      onChange={event => {
                        const value = event.target.valueAsNumber;
                        if (event.target.value === '' || (Number.isFinite(value) && value >= 0 && value <= 100)) {
                          dispatch({
                            type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA',
                            payload: { criteri_percMaggiorazionePremio: event.target.value === '' ? undefined : value },
                          });
                        }
                      }}
                    />
                  </label>
                  <label className="block text-sm font-medium text-slate-900">
                    % Beneficiari della maggiorazione (&lt; 100%)
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      className={control}
                      value={criteria.criteri_percDipendentiBonus ?? ''}
                      placeholder="0"
                      onChange={event => {
                        const value = event.target.valueAsNumber;
                        if (event.target.value === '' || (Number.isFinite(value) && value >= 0 && value <= 100)) {
                          dispatch({
                            type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA',
                            payload: { criteri_percDipendentiBonus: event.target.value === '' ? undefined : value },
                          });
                        }
                      }}
                    />
                  </label>
                </div>

                {performance.status === 'AVAILABLE' && (
                  <div className="grid gap-3 sm:grid-cols-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div>
                      <span className="text-slate-500 block">Premio medio pro capite</span>
                      <strong className="text-slate-900 text-sm">{formatCurrency(performance.averageIndividualAward)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Maggiorazione pro capite</span>
                      <strong className="text-slate-900 text-sm">{formatCurrency(performance.premiumPerBeneficiary)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Beneficiari stimati</span>
                      <strong className="text-slate-900 text-sm">
                        {performance.beneficiaryCount} {personnelCount != null ? `su ${personnelCount}` : ''}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Accantonamento N03 (in Individuale)</span>
                      <strong className="text-red-800 text-sm" data-testid="art48-total-amount">
                        {formatCurrency(performance.premiumTotal)}
                      </strong>
                    </div>
                  </div>
                )}

                {activePhase === 'distribution' && performance.status === 'AVAILABLE' && performance.premiumTotal > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2 rounded-lg border border-sky-200 bg-sky-50/60 p-3">
                    {numeric(
                      'Effettivamente erogato · Maggiorazione N03 (€)',
                      draft.performanceConsuntivo?.premiumPaid,
                      'performanceConsuntivo.premiumPaid',
                      premiumPaid => updatePerfConsuntivo({ premiumPaid })
                    )}
                    <div>
                      {numeric(
                        'Risparmi · Maggiorazione N03 (€)',
                        draft.performanceConsuntivo?.premiumSavings,
                        'performanceConsuntivo.premiumSavings',
                        premiumSavings => updatePerfConsuntivo({ premiumSavings })
                      )}
                      {performance.premiumTotal - (draft.performanceConsuntivo?.premiumPaid ?? 0) > 0 && (
                        <button
                          type="button"
                          className="mt-1 text-xs font-semibold text-red-800 underline"
                          onClick={() =>
                            updatePerfConsuntivo({
                              premiumSavings: Number(
                                Math.max(0, performance.premiumTotal - (draft.performanceConsuntivo?.premiumPaid ?? 0)).toFixed(2)
                              ),
                            })
                          }
                        >
                          Calcola risparmio residuo ({formatCurrency(Math.max(0, performance.premiumTotal - (draft.performanceConsuntivo?.premiumPaid ?? 0)))})
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {performance.art48Issues.map((msg, idx) => (
                  <p key={idx} className="text-xs font-medium text-amber-900">
                    {msg}
                  </p>
                ))}
              </>
            )}
          </section>

          {/* Riquadro C · Performance organizzativa e scorporo Progetti */}
          <section className={block} data-testid="org-projects-2027">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-semibold text-slate-900">Performance organizzativa · Scorporo Progetti</h4>
                <p className="text-xs text-slate-600">
                  Scorpora dal totale della Performance organizzativa eventuali progetti specifici per ottenere la quota netta da destinare alla performance collettiva ordinaria.
                </p>
              </div>
              <button
                type="button"
                className={link}
                onClick={() => update({ organisationalProjects: [...projects, { id: crypto.randomUUID(), title: '', amount: undefined }] })}
              >
                + Aggiungi progetto
              </button>
            </div>

            {projects.length > 0 && (
              <div className="space-y-2">
                {projects.map((proj, idx) => {
                  const projResidual = Number(Math.max(0, (proj.amount ?? 0) - (proj.paid ?? 0)).toFixed(2));
                  return (
                    <div key={proj.id} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                      <div className="grid gap-3 sm:grid-cols-12 items-end">
                        <label className="sm:col-span-7 block text-xs font-medium text-slate-900">
                          Titolo o descrizione del progetto
                          <input
                            type="text"
                            className={control}
                            placeholder="Es. Progetto digitalizzazione / servizi estivi"
                            value={proj.title ?? ''}
                            onChange={e => updateProject(proj.id, { title: e.target.value })}
                          />
                        </label>
                        <div className="sm:col-span-4">
                          {numeric('Importo progetto (€)', proj.amount, 'organisationalProjects.' + idx + '.amount', amount =>
                            updateProject(proj.id, { amount })
                          )}
                        </div>
                        <div className="sm:col-span-1 pb-2">
                          <button
                            type="button"
                            className={link}
                            onClick={() => update({ organisationalProjects: projects.filter(item => item.id !== proj.id) })}
                          >
                            Rimuovi
                          </button>
                        </div>
                      </div>
                      {activePhase === 'distribution' && (
                        <div className="grid gap-3 sm:grid-cols-2 border-t border-slate-200 pt-2">
                          {numeric('Erogato progetto (€)', proj.paid, 'organisationalProjects.' + idx + '.paid', paid =>
                            updateProject(proj.id, { paid })
                          )}
                          <div>
                            {numeric('Risparmi progetto (€)', proj.savings, 'organisationalProjects.' + idx + '.savings', savings =>
                              updateProject(proj.id, { savings })
                            )}
                            {projResidual > 0 && (
                              <button
                                type="button"
                                className="mt-1 text-xs font-semibold text-red-800 underline"
                                onClick={() => updateProject(proj.id, { savings: projResidual })}
                              >
                                Calcola risparmio residuo ({formatCurrency(projResidual)})
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <div>
                <span className="text-slate-500 block">Totale Performance organizzativa</span>
                <strong className="text-sm text-slate-900" data-testid="org-gross-total">
                  {performance.status === 'AVAILABLE' ? formatCurrency(performance.organisationalTotal) : '—'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Totale Progetti scorporati</span>
                <strong className="text-sm text-slate-900" data-testid="org-projects-total">
                  {formatCurrency(performance.projectsTotal)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Performance organizzativa tolti i progetti</span>
                <strong className="text-sm text-emerald-900" data-testid="org-net-total">
                  {performance.status === 'AVAILABLE' ? formatCurrency(performance.organisationalNet) : '—'}
                </strong>
              </div>
            </div>

            {activePhase === 'distribution' && performance.status === 'AVAILABLE' && performance.organisationalNet > 0 && (
              <div className="grid gap-3 sm:grid-cols-2 rounded-lg border border-sky-200 bg-sky-50/60 p-3">
                {numeric(
                  'Effettivamente erogato · Perf. organizzativa netta (€)',
                  draft.performanceConsuntivo?.organisationalPaid,
                  'performanceConsuntivo.organisationalPaid',
                  organisationalPaid => updatePerfConsuntivo({ organisationalPaid })
                )}
                <div>
                  {numeric(
                    'Risparmi · Perf. organizzativa netta (€)',
                    draft.performanceConsuntivo?.organisationalSavings,
                    'performanceConsuntivo.organisationalSavings',
                    organisationalSavings => updatePerfConsuntivo({ organisationalSavings })
                  )}
                  {performance.organisationalNet - (draft.performanceConsuntivo?.organisationalPaid ?? 0) > 0 && (
                    <button
                      type="button"
                      className="mt-1 text-xs font-semibold text-red-800 underline"
                      onClick={() =>
                        updatePerfConsuntivo({
                          organisationalSavings: Number(
                            Math.max(0, performance.organisationalNet - (draft.performanceConsuntivo?.organisationalPaid ?? 0)).toFixed(2)
                          ),
                        })
                      }
                    >
                      Calcola risparmio residuo ({formatCurrency(Math.max(0, performance.organisationalNet - (draft.performanceConsuntivo?.organisationalPaid ?? 0)))})
                    </button>
                  )}
                </div>
              </div>
            )}

            {performance.status === 'AVAILABLE' && performance.projectsOverflow > 0 && (
              <p className="text-xs font-semibold text-red-800">
                Attenzione: i progetti inseriti ({formatCurrency(performance.projectsTotal)}) superano il totale della Performance organizzativa ({formatCurrency(performance.organisationalTotal)}) di {formatCurrency(performance.projectsOverflow)}.
              </p>
            )}
          </section>
        </div>

        {/* 5 · Consuntivo & Economie per il 2028 (visibile solo in Fase 2 · Distribuzione) */}
        {activePhase === 'distribution' && (
          <div id="consuntivo-riparto-2027" className={block}>
            <h4 className="font-semibold text-slate-900">5 · Economie e consuntivo 2027 riportabili al 2028</h4>
            <p className="text-xs text-slate-600">
              Le economie complessive sono calcolate automaticamente dai risparmi registrati sulle singole indennità e destinazioni più l’eventuale residuo non assegnato (D.Lgs. 118/2011, all. 4/2, p. 5.2).
            </p>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs text-slate-500 block">Economie complessive calcolate automaticamente</span>
                <strong className="text-lg text-slate-900" data-testid="closeout-auto-savings">
                  {money(closeout.expectedSavings)}
                </strong>
              </div>
              <div className="text-xs text-slate-700">
                Risparmi su voci/indennità: <strong>{money(closeout.savingsOnAgreed)}</strong> · Non assegnato: <strong>{money(closeout.unallocated)}</strong>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 text-xs" data-testid="closeout-savings-split">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <span className="text-emerald-800 font-semibold block">Economie stabili → riportabili al 2028</span>
                <strong className="text-base text-emerald-950" data-testid="closeout-stable-carryover">
                  {money(closeout.stableCarryoverSavings)}
                </strong>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <span className="text-slate-700 font-semibold block">Economie variabili libere (bilancio)</span>
                <strong className="text-base text-slate-900" data-testid="closeout-variable-budget">
                  {money(closeout.variableBudgetSavings)}
                </strong>
              </div>
              <div className="rounded-lg border border-sky-200 bg-sky-50 p-3">
                <span className="text-sky-800 font-semibold block">Economie vincolate ex lege</span>
                <strong className="text-base text-sky-950" data-testid="closeout-restricted-savings">
                  {money(closeout.restrictedSavings)}
                </strong>
              </div>
            </div>

            <div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                  checked={closeoutCheckOpen || draft.closeout?.savings != null || Boolean(draft.closeout?.act?.trim())}
                  onChange={e => setCloseoutCheckOpen(e.target.checked)}
                />
                <span>Vuoi confrontare con il prospetto contabile della ragioneria?</span>
                <span className="text-slate-400">(facoltativo)</span>
              </label>
              {(closeoutCheckOpen || draft.closeout?.savings != null || Boolean(draft.closeout?.act?.trim())) && (
                <div className="mt-2 grid gap-3 sm:grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  {numeric('Economie da prospetto contabile (€)', draft.closeout?.savings, 'closeout.savings', savings =>
                    update({ closeout: { ...draft.closeout, savings } })
                  )}
                  {doc('Estremi prospetto contabile di consuntivo', draft.closeout?.act, act => update({ closeout: { ...draft.closeout, act } }))}
                  {closeout.difference != null && (
                    <p className="sm:col-span-2 text-xs font-medium text-slate-800">
                      Differenza tra economie calcolate e prospetto contabile: <strong>{money(closeout.difference)}</strong>
                    </p>
                  )}
                </div>
              )}
            </div>

            <p data-testid="allocation-closeout-status" className="text-sm font-semibold text-slate-900">
              {closeout.status === 'AUTOMATICO'
                ? 'Economie calcolate automaticamente dalle voci inserite'
                : closeout.status === 'QUADRATO'
                  ? 'Consuntivo quadrato con il prospetto contabile'
                  : closeout.status === 'SCOSTAMENTO'
                    ? 'Consuntivo da riconciliare · economie dichiarate diverse da quelle calcolate'
                    : 'Consuntivo da verificare · completa disponibilità, vincoli o anomalie'}
            </p>
          </div>
        )}

        {view.issues.length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            <h4 className="font-semibold text-sm">Destinazioni e documenti da riesaminare</h4>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {view.issues.map((item, index) => {
                const isAutoPerf = item.target.startsWith(AUTO_PERFORMANCE_ROW_PREFIX);
                const row = view.rows.find(candidate => candidate.id === item.target);
                const id = isAutoPerf
                  ? item.target.includes('individualPremium')
                    ? 'art48-module-2027'
                    : 'performance-riparto-2027'
                  : row || item.target.startsWith('adeg-')
                    ? target(item.target)
                    : item.target;
                return (
                  <li key={index}>
                    {jump(id, isAutoPerf ? 'Sezione Performance / Art. 48' : row ? titleOf(row.institute) : 'Apri il riscontro')}. {item.message}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div>
          <button type="button" className={primary} onClick={save}>
            Salva il riparto 2027
          </button>
          {rowCount > 0 && !view.hasAgreement && (
            <p className="mt-2 text-xs text-slate-600">
              Proposta salvabile anche in parte. Per registrare il concordato indica gli importi per istituto (gli estremi del contratto sono facoltativi).
            </p>
          )}
          {notice && (
            <p className="mt-2 text-xs font-medium text-slate-800" role="status">
              {notice}
            </p>
          )}
        </div>
      </fieldset>
    </section>
  );
}
