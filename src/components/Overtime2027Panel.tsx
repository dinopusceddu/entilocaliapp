import { useEffect, useMemo, useState } from 'react';
import type { AnnualData, FondoAccessorioDipendenteData } from '../domain';
import {
  findOvertimeReduction,
  findOvertimeSource,
  overtimeFadKeys,
  overtimeReductionCatalog,
  overtimeSourceCatalog,
  type Overtime2027Evidence,
  type OvertimeListReductionCode,
  type OvertimeReduction2027,
  type OvertimeReductionCode,
  type OvertimeReductionNature,
  type OvertimeSourceCatalogEntry,
  type OvertimeSourceCode,
  type OvertimeSpecialSourceCode,
} from '../domain/overtime2027';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters';
import { focusArt23Source } from './art23Navigation';
import { DocumentReference2027 } from './DocumentReference2027';
import { MonetaryInput } from './shared/MonetaryInput';

const control = 'mt-1 block w-full rounded border border-slate-300 bg-white p-2 text-sm text-slate-900';
const primary = 'rounded bg-red-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const secondary = 'rounded border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900';
const linkBtn = 'font-semibold text-sm text-red-800 underline';

const money = (value?: number) => (value == null ? 'Da acquisire' : formatCurrency(value));
const sum = FinancialMath.sumAll;

const sourceRegimeBadge: Record<OvertimeSourceCatalogEntry['limitRegime'], { label: string; className: string }> = {
  SUBJECT: { label: 'Incluso nel limite', className: 'bg-rose-100 text-rose-900 border-rose-200' },
  EXCLUDED: { label: 'Escluso ex lege', className: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
  CONDITIONAL: { label: 'Incluso / escluso', className: 'bg-sky-100 text-sky-900 border-sky-200' },
};

const reductionNatureBadge: Record<OvertimeReductionNature, string> = {
  annual: 'bg-sky-100 text-sky-900 border-sky-200',
  permanent: 'bg-rose-100 text-rose-900 border-rose-200',
  temporary: 'bg-amber-100 text-amber-900 border-amber-200',
  transfer: 'bg-indigo-100 text-indigo-900 border-indigo-200',
  historical: 'bg-slate-100 text-slate-800 border-slate-300',
};

export type OvertimeSpecificRow = NonNullable<Overtime2027Evidence['specific']>[number];

export type OvertimeEditingTarget =
  | { kind: 'ordinary' }
  | { kind: 'increment'; code?: 'S.02' | 'S.03' | 'S.04' }
  | { kind: 'specific'; row: OvertimeSpecificRow }
  | { kind: 'stableReduction' }
  | { kind: 'reduction'; row: OvertimeReduction2027 }
  | { kind: 'savings' };

export type OvertimePanelSaveAction =
  | { kind: 'ordinary'; amount: number | undefined }
  | {
      kind: 'increment';
      code: 'S.02' | 'S.03' | 'S.04';
      amount: number | undefined;
      deduction: number | undefined;
      increment: NonNullable<Overtime2027Evidence['increment']>;
    }
  | { kind: 'specific'; editingId?: string; row: Omit<OvertimeSpecificRow, 'id'> }
  | {
      kind: 'stableReduction';
      amount: number | undefined;
      stable: NonNullable<Overtime2027Evidence['stable']>;
    }
  | { kind: 'reduction'; editingId?: string; row: Omit<OvertimeReduction2027, 'id'> }
  | {
      kind: 'savings';
      amount: number | undefined;
      savings: NonNullable<Overtime2027Evidence['savings']>;
    };

export interface Overtime2027PanelProps {
  annual: AnnualData;
  fad: FondoAccessorioDipendenteData;
  editing?: OvertimeEditingTarget;
  onCancelEdit?: () => void;
  onSave: (action: OvertimePanelSaveAction) => void;
}

type PanelTab = 'ordinary' | 'special' | 'reductions' | 'savings';

export function Overtime2027Panel({
  annual,
  fad,
  editing,
  onCancelEdit,
  onSave,
}: Overtime2027PanelProps) {
  const previousYear = annual.annoRiferimento - 1;
  const info = annual.straordinario2027 ?? {};
  const currentStable = info.stable ?? {};
  const currentIncrement = info.increment ?? {};
  const currentSavings = info.savings ?? {};

  const [tab, setTab] = useState<PanelTab>('ordinary');
  const [search, setSearch] = useState('');
  const [selectedSourceCode, setSelectedSourceCode] = useState<OvertimeSourceCode | ''>('');
  const [selectedReductionCode, setSelectedReductionCode] = useState<OvertimeReductionCode | ''>('');

  // Shared numeric / form fields
  const [amount, setAmount] = useState<number>();
  const [absorbed, setAbsorbed] = useState<number>();
  const [showAbsorbedInput, setShowAbsorbedInput] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [endYear, setEndYear] = useState<number>();

  // Ordinary increment / stable transfer fields
  const [ordinaryIncludes, setOrdinaryIncludes] = useState<boolean | undefined>();
  const [agreementVerified, setAgreementVerified] = useState<boolean | undefined>();
  const [agreement, setAgreement] = useState('');
  const [consolidated, setConsolidated] = useState<boolean | undefined>();
  const [ordinaryNet, setOrdinaryNet] = useState<boolean | undefined>();

  // Special source fields
  const [treatment, setTreatment] = useState<'included' | 'excluded' | ''>('');
  const [exclusionVerified, setExclusionVerified] = useState(false);
  const [fundingTitle, setFundingTitle] = useState('');
  const [exclusionTitle, setExclusionTitle] = useState('');

  // Reduction fields
  const [reductionAct, setReductionAct] = useState('');
  const [reductionTreatment, setReductionTreatment] = useState<'included' | 'excluded' | ''>('');

  // Savings + mini-calculator fields
  const [savingsOrigin, setSavingsOrigin] = useState<number | undefined>(previousYear);
  const [savingsUsed, setSavingsUsed] = useState<number | undefined>(0);
  const [savingsAct, setSavingsAct] = useState('');
  const [calcNet, setCalcNet] = useState<number>();
  const [calcPaid, setCalcPaid] = useState<number>();
  const [calcAccrued, setCalcAccrued] = useState<number>();
  const [calcBankHours, setCalcBankHours] = useState<number>();

  const [showDocAct, setShowDocAct] = useState(false);
  const [showAgreementDoc, setShowAgreementDoc] = useState(false);

  const resetLocalState = (keepTab?: PanelTab) => {
    if (keepTab) setTab(keepTab);
    setSearch('');
    setSelectedSourceCode('');
    setSelectedReductionCode('');
    setAmount(undefined);
    setAbsorbed(undefined);
    setShowAbsorbedInput(false);
    setCustomTitle('');
    setEndYear(undefined);
    setOrdinaryIncludes(undefined);
    setAgreementVerified(undefined);
    setAgreement('');
    setConsolidated(undefined);
    setOrdinaryNet(undefined);
    setTreatment('');
    setExclusionVerified(false);
    setFundingTitle('');
    setExclusionTitle('');
    setReductionAct('');
    setReductionTreatment('');
    setSavingsOrigin(previousYear);
    setSavingsUsed(0);
    setSavingsAct('');
    setShowDocAct(false);
    setShowAgreementDoc(false);
  };

  useEffect(() => {
    if (!editing) {
      resetLocalState();
      return;
    }
    setSearch('');
    if (editing.kind === 'ordinary') {
      setTab('ordinary');
      setSelectedSourceCode('S.01');
      setSelectedReductionCode('');
      setAmount(annual.fondoLavoroStraordinario);
      setShowDocAct(false);
      return;
    }
    if (editing.kind === 'increment') {
      const deducedCode: 'S.02' | 'S.03' | 'S.04' =
        editing.code ??
        (annual.hasDirigenza === true
          ? 'S.02'
          : (fad[overtimeFadKeys.deduction] ?? 0) > 0
            ? 'S.04'
            : 'S.03');
      setTab('ordinary');
      setSelectedSourceCode(deducedCode);
      setSelectedReductionCode('');
      setAmount(
        deducedCode === 'S.04'
          ? (fad[overtimeFadKeys.deduction] ?? annual.incrementoFondoStraordinario)
          : annual.incrementoFondoStraordinario,
      );
      setOrdinaryIncludes(currentIncrement.ordinaryIncludes);
      setAgreementVerified(currentIncrement.agreementVerified ?? Boolean(currentIncrement.agreement?.trim()));
      setAgreement(currentIncrement.agreement ?? '');
      setFundingTitle(currentIncrement.act ?? '');
      setShowDocAct(Boolean(currentIncrement.act?.trim()));
      setShowAgreementDoc(Boolean(currentIncrement.agreement?.trim()));
      return;
    }
    if (editing.kind === 'specific') {
      const row = editing.row;
      const spec = findOvertimeSource(row.sourceCode);
      setTab(spec?.section === 'ordinary' ? 'ordinary' : 'special');
      setSelectedSourceCode(spec?.code ?? 'S.24');
      setSelectedReductionCode('');
      setAmount(row.amount);
      setCustomTitle(row.title ?? '');
      setTreatment(spec?.limitRegime === 'EXCLUDED' ? 'excluded' : (row.treatment ?? spec?.defaultTreatment ?? ''));
      setExclusionVerified(row.exclusionVerified ?? Boolean(row.exclusionTitle?.trim()));
      setFundingTitle(row.fundingTitle ?? '');
      setExclusionTitle(row.exclusionTitle ?? '');
      setShowDocAct(Boolean(row.fundingTitle?.trim() || row.exclusionTitle?.trim()));
      return;
    }
    if (editing.kind === 'stableReduction') {
      setTab('reductions');
      setSelectedSourceCode('');
      setSelectedReductionCode('R.02');
      setAmount(fad[overtimeFadKeys.stable]);
      setConsolidated(currentStable.consolidated);
      setOrdinaryNet(currentStable.ordinaryNet);
      setReductionAct(currentStable.act ?? '');
      setShowDocAct(Boolean(currentStable.act?.trim()));
      return;
    }
    if (editing.kind === 'reduction') {
      const row = editing.row;
      const spec = findOvertimeReduction(row.code);
      setTab('reductions');
      setSelectedSourceCode('');
      setSelectedReductionCode(spec?.code ?? 'R.10');
      setAmount(row.amount);
      setAbsorbed(row.absorbed);
      setShowAbsorbedInput(Boolean(spec?.isHistorical || (row.absorbed != null && row.absorbed > 0)));
      setReductionTreatment(spec?.forceTreatment ?? row.treatment ?? spec?.defaultTreatment ?? '');
      setCustomTitle(row.title ?? '');
      setEndYear(row.endYear);
      setReductionAct(row.act ?? '');
      setShowDocAct(Boolean(row.act?.trim()));
      return;
    }
    if (editing.kind === 'savings') {
      setTab('savings');
      setSelectedSourceCode('');
      setSelectedReductionCode('');
      setAmount(fad[overtimeFadKeys.savings]);
      setSavingsOrigin(currentSavings.origin ?? previousYear);
      setSavingsUsed(currentSavings.used ?? 0);
      setSavingsAct(currentSavings.act ?? '');
      setShowDocAct(Boolean(currentSavings.act?.trim()));
    }
  }, [editing, previousYear]); // eslint-disable-line react-hooks/exhaustive-deps

  const ordinarySources = useMemo(
    () =>
      overtimeSourceCatalog.filter(item => {
        if (item.section !== 'ordinary') return false;
        if (annual.hasDirigenza === false && item.dirigenzaRule === 'withDirigenza') return false;
        if (annual.hasDirigenza === true && item.dirigenzaRule === 'withoutDirigenza') return false;
        return true;
      }),
    [annual.hasDirigenza],
  );
  const specialSources = useMemo(
    () => overtimeSourceCatalog.filter(item => item.section === 'special'),
    [],
  );
  const filteredSpecialSources = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return specialSources;
    return specialSources.filter(item =>
      `${item.code} ${item.groupLabel} ${item.label} ${item.normativeSource}`.toLowerCase().includes(q),
    );
  }, [search, specialSources]);

  const activeSourceList = tab === 'ordinary' ? ordinarySources : tab === 'special' ? filteredSpecialSources : [];
  const selectedSource = findOvertimeSource(selectedSourceCode);
  const selectedReduction = findOvertimeReduction(selectedReductionCode);

  useEffect(() => {
    if (
      selectedSource?.section === 'ordinary' &&
      !ordinarySources.some(item => item.code === selectedSource.code) &&
      !editing
    ) {
      setSelectedSourceCode('');
    }
  }, [ordinarySources, selectedSource, editing]);

  const isEditing = Boolean(editing);

  function selectSource(item: OvertimeSourceCatalogEntry) {
    setSelectedSourceCode(item.code);
    setSelectedReductionCode('');
    setShowDocAct(false);
    setShowAgreementDoc(false);

    if (item.code === 'S.01') {
      setAmount(annual.fondoLavoroStraordinario);
    } else if (item.code === 'S.02' || item.code === 'S.03' || item.code === 'S.04') {
      setAmount(
        item.code === 'S.04'
          ? (fad[overtimeFadKeys.deduction] ?? annual.incrementoFondoStraordinario)
          : annual.incrementoFondoStraordinario,
      );
      setOrdinaryIncludes(currentIncrement.ordinaryIncludes);
      setAgreementVerified(currentIncrement.agreementVerified ?? Boolean(currentIncrement.agreement?.trim()));
      setAgreement(currentIncrement.agreement ?? '');
      setFundingTitle(currentIncrement.act ?? '');
      setShowDocAct(Boolean(currentIncrement.act?.trim()));
      setShowAgreementDoc(Boolean(currentIncrement.agreement?.trim()));
    } else {
      setAmount(undefined);
      setCustomTitle('');
      setTreatment(item.limitRegime === 'EXCLUDED' ? 'excluded' : (item.defaultTreatment ?? ''));
      setExclusionVerified(item.limitRegime === 'EXCLUDED');
      setFundingTitle('');
      setExclusionTitle('');
    }
  }

  function selectReduction(code: OvertimeReductionCode) {
    const spec = findOvertimeReduction(code);
    setSelectedReductionCode(code);
    setSelectedSourceCode('');
    setShowDocAct(false);
    if (code === 'R.02') {
      setAmount(fad[overtimeFadKeys.stable]);
      setConsolidated(currentStable.consolidated);
      setOrdinaryNet(currentStable.ordinaryNet);
      setReductionAct(currentStable.act ?? '');
      setShowDocAct(Boolean(currentStable.act?.trim()));
    } else {
      setAmount(undefined);
      setAbsorbed(undefined);
      setShowAbsorbedInput(Boolean(spec?.isHistorical));
      setReductionTreatment(spec?.forceTreatment ?? spec?.defaultTreatment ?? '');
      setCustomTitle('');
      setEndYear(undefined);
      setReductionAct('');
    }
  }

  const calculatedEconomy = useMemo(() => {
    if (calcNet == null && calcPaid == null && calcAccrued == null && calcBankHours == null) return undefined;
    return Math.max(0, sum(calcNet ?? 0, -(calcPaid ?? 0), -(calcAccrued ?? 0), -(calcBankHours ?? 0)));
  }, [calcNet, calcPaid, calcAccrued, calcBankHours]);

  // Validation & confirmability checks
  const sourceDirigenzaBlocked =
    (selectedSource?.dirigenzaRule === 'withDirigenza' && annual.hasDirigenza === false) ||
    (selectedSource?.dirigenzaRule === 'withoutDirigenza' && annual.hasDirigenza === true);

  const canSaveSource = useMemo(() => {
    if (!selectedSource) return false;
    if (selectedSource.code === 'S.01') return amount != null && amount >= 0;
    if (selectedSource.code === 'S.02' || selectedSource.code === 'S.03' || selectedSource.code === 'S.04') {
      if (sourceDirigenzaBlocked) return false;
      return amount != null && amount >= 0;
    }
    if (amount == null || amount < 0) return false;
    if (selectedSource.code === 'S.24' && !customTitle.trim() && !fundingTitle.trim()) return false;
    const effectiveT = selectedSource.limitRegime === 'EXCLUDED' ? 'excluded' : treatment;
    if (!effectiveT) return false;
    return true;
  }, [selectedSource, amount, sourceDirigenzaBlocked, customTitle, fundingTitle, treatment]);

  const reductionDelta =
    selectedReduction && selectedReduction.code !== 'R.02' && amount != null
      ? sum(amount, -(absorbed ?? 0))
      : undefined;

  const canSaveReduction = useMemo(() => {
    if (!selectedReduction) return false;
    if (selectedReduction.code === 'R.02') return amount != null && amount >= 0;
    if (reductionDelta == null || reductionDelta < 0) return false;
    if (selectedReduction.code === 'R.10' && !customTitle.trim()) return false;
    const effectiveT = selectedReduction.forceTreatment ?? reductionTreatment;
    return Boolean(effectiveT);
  }, [selectedReduction, amount, reductionDelta, customTitle, reductionTreatment]);

  const canSaveSavings = amount != null && amount >= 0;

  function handleSaveSource() {
    if (!selectedSource || !canSaveSource) return;
    if (selectedSource.code === 'S.01') {
      onSave({ kind: 'ordinary', amount });
      resetLocalState('ordinary');
      return;
    }
    if (selectedSource.code === 'S.02' || selectedSource.code === 'S.03' || selectedSource.code === 'S.04') {
      const code = selectedSource.code;
      const nextDeduction =
        code === 'S.04'
          ? amount
          : annual.hasDirigenza === false
            ? 0
            : undefined;
      const agreementOk =
        code === 'S.02'
          ? Boolean(agreementVerified)
          : code === 'S.04'
            ? Boolean(agreementVerified || agreement.trim())
            : true;
      const readyToConfirm =
        annual.hasDirigenza != null &&
        ordinaryIncludes != null &&
        (!ordinaryIncludes || (amount ?? 0) <= (annual.fondoLavoroStraordinario ?? 0)) &&
        agreementOk;
      onSave({
        kind: 'increment',
        code,
        amount,
        deduction: nextDeduction,
        increment: {
          ordinaryIncludes,
          act: fundingTitle.trim() || undefined,
          agreementVerified: code === 'S.03' ? undefined : agreementVerified,
          agreement: code === 'S.03' ? undefined : (agreement.trim() || undefined),
          confirmed: readyToConfirm,
        },
      });
      resetLocalState('ordinary');
      return;
    }
    const effectiveT = (selectedSource.limitRegime === 'EXCLUDED' ? 'excluded' : treatment) as 'included' | 'excluded';
    const fixedExcluded = selectedSource.limitRegime === 'EXCLUDED';
    const verifiedExcl = fixedExcluded ? true : (exclusionVerified || Boolean(exclusionTitle.trim()));
    const confirmed = effectiveT === 'included' || verifiedExcl;
    onSave({
      kind: 'specific',
      editingId: editing?.kind === 'specific' ? editing.row.id : undefined,
      row: {
        sourceCode: selectedSource.code as OvertimeSpecialSourceCode,
        kind: selectedSource.legacyKind,
        title: selectedSource.code === 'S.24' ? customTitle.trim() : selectedSource.label,
        amount,
        fundingTitle: fundingTitle.trim() || undefined,
        treatment: effectiveT,
        exclusionVerified: effectiveT === 'excluded' ? verifiedExcl : undefined,
        exclusionTitle: effectiveT === 'excluded' && !fixedExcluded ? (exclusionTitle.trim() || undefined) : undefined,
        confirmed,
      },
    });
    resetLocalState(tab);
  }

  function handleSaveReduction() {
    if (!selectedReduction || !canSaveReduction) return;
    if (selectedReduction.code === 'R.02') {
      const start = annual.fondoLavoroStraordinario;
      const ready =
        consolidated != null &&
        ordinaryNet != null &&
        start != null &&
        (ordinaryNet || (amount ?? 0) <= start);
      onSave({
        kind: 'stableReduction',
        amount,
        stable: {
          consolidated,
          ordinaryNet,
          act: reductionAct.trim() || undefined,
          confirmed: ready,
        },
      });
      resetLocalState('reductions');
      return;
    }
    const effectiveT = (selectedReduction.forceTreatment ?? reductionTreatment) as 'included' | 'excluded';
    onSave({
      kind: 'reduction',
      editingId: editing?.kind === 'reduction' ? editing.row.id : undefined,
      row: {
        code: selectedReduction.code as OvertimeListReductionCode,
        amount,
        absorbed: absorbed ?? 0,
        treatment: effectiveT,
        endYear: selectedReduction.showEndYear ? endYear : undefined,
        title: selectedReduction.code === 'R.10' ? customTitle.trim() : selectedReduction.label,
        act: reductionAct.trim() || undefined,
        confirmed: true,
      },
    });
    resetLocalState('reductions');
  }

  function handleSaveSavings() {
    if (!canSaveSavings) return;
    const validUsed = savingsUsed ?? 0;
    const ready = savingsOrigin === previousYear && validUsed <= (amount ?? 0);
    onSave({
      kind: 'savings',
      amount,
      savings: {
        origin: savingsOrigin,
        used: validUsed,
        act: savingsAct.trim() || undefined,
        confirmed: ready,
      },
    });
    resetLocalState('savings');
  }

  const choiceSelect = (
    label: string,
    value: boolean | undefined,
    onChange: (next?: boolean) => void,
  ) => (
    <label className="block text-sm font-medium">
      {label}
      <select
        className={control}
        value={value == null ? '' : String(value)}
        onChange={event =>
          onChange(event.target.value === '' ? undefined : event.target.value === 'true')
        }
      >
        <option value="">Da verificare</option>
        <option value="false">No</option>
        <option value="true">Sì</option>
      </select>
    </label>
  );

  return (
    <div
      id="straordinario-editor-2027"
      tabIndex={-1}
      data-testid="overtime-panel"
      className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            {isEditing
              ? 'Modifica voce del Fondo straordinario 2027'
              : 'Nuova fonte, incremento, riduzione o economia dello straordinario 2027'}
          </h3>
          <p className="text-xs text-slate-600">
            Ricognizione normativa CCNL 28.10.2026 (artt. 7, 24, 37, 39), D.L. 23/2026 e Tabella 15 RGS
          </p>
        </div>
        {isEditing && onCancelEdit && (
          <button type="button" className={secondary} onClick={onCancelEdit}>
            Annulla modifica
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Sezione Fondo straordinario">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'ordinary'}
          onClick={() => {
            setTab('ordinary');
            setSelectedReductionCode('');
          }}
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            tab === 'ordinary'
              ? 'border-red-800 bg-red-800 text-white'
              : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          Dotazione e incrementi ({ordinarySources.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'special'}
          onClick={() => {
            setTab('special');
            setSelectedReductionCode('');
          }}
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            tab === 'special'
              ? 'border-red-800 bg-red-800 text-white'
              : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          Finanziamenti speciali ({specialSources.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'reductions'}
          onClick={() => {
            setTab('reductions');
            setSelectedSourceCode('');
          }}
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            tab === 'reductions'
              ? 'border-red-800 bg-red-800 text-white'
              : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          Riduzioni e trasferimenti ({overtimeReductionCatalog.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'savings'}
          onClick={() => {
            setTab('savings');
            setSelectedSourceCode('');
            setSelectedReductionCode('');
            setAmount(fad[overtimeFadKeys.savings]);
            setSavingsOrigin(currentSavings.origin ?? previousYear);
            setSavingsUsed(currentSavings.used ?? 0);
            setSavingsAct(currentSavings.act ?? '');
            setShowDocAct(Boolean(currentSavings.act?.trim()));
          }}
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            tab === 'savings'
              ? 'border-red-800 bg-red-800 text-white'
              : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          Economie a consuntivo
        </button>
      </div>

      {(tab === 'ordinary' || tab === 'special') && (
        <>
          {tab === 'special' && (
            <label className="block text-xs font-medium text-slate-700">
              Cerca fonte di finanziamento
              <input
                type="search"
                aria-label="Cerca fonte di finanziamento"
                className={control}
                placeholder="Es. Polizia Locale, elezioni, ISTAT, soggiorno, calamità, PNRR..."
                value={search}
                onChange={event => setSearch(event.target.value)}
              />
            </label>
          )}

          <div
            role="listbox"
            aria-label="Fonte di finanziamento straordinario"
            className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-200 bg-white"
          >
            {activeSourceList.map(item => {
              const active = selectedSourceCode === item.code;
              const badge = sourceRegimeBadge[item.limitRegime];
              return (
                <button
                  key={item.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => selectSource(item)}
                  className={`block w-full whitespace-normal px-3 py-2.5 text-left transition-colors ${
                    active ? 'bg-red-50 ring-1 ring-inset ring-red-700' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {item.code} · {item.label}
                    </span>
                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}>
                        {badge.label}
                      </span>
                      <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        RGS {item.rgsCode}
                      </span>
                    </div>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{item.normativeSource}</p>
                </button>
              );
            })}
            {activeSourceList.length === 0 && (
              <p className="px-3 py-4 text-xs text-slate-500">Nessuna fonte trovata per «{search}».</p>
            )}
          </div>

          {!selectedSource && (
            <p className="text-xs text-slate-600">
              Seleziona una fonte dall’elenco sopra per inserire importo e parametri richiesti.
            </p>
          )}

          {selectedSource && (
            <div className="space-y-4">
              <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">
                  {selectedSource.code} · {selectedSource.label}
                </p>
                <p>
                  <strong>Riferimento normativo:</strong> {selectedSource.normativeSource} ·{' '}
                  <strong>Codice RGS Tabella 15:</strong> {selectedSource.rgsCode}
                </p>
                <p>
                  <strong>Effetto sul limite art. 23, c. 2:</strong> {selectedSource.limitEffect}
                </p>
                {selectedSource.operationalNote && (
                  <p className="font-medium text-amber-900">{selectedSource.operationalNote}</p>
                )}
              </div>

              {selectedSource.dirigenzaRule && annual.hasDirigenza == null && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                  Presenza dirigenza non impostata: indicala nella scheda iniziale{' '}
                  <button type="button" className={linkBtn} onClick={() => focusArt23Source('dati-ente-2027')}>
                    Apri Dati dell’ente
                  </button>
                  .
                </div>
              )}

              {sourceDirigenzaBlocked && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-950 font-medium">
                  {selectedSource.dirigenzaRule === 'withDirigenza'
                    ? 'Voce S.02 non applicabile: l’ente è configurato senza dirigenza (usa S.03 o S.04).'
                    : 'Voce riservata agli enti senza dirigenza: per enti con dirigenza è ammesso solo l’incremento a bilancio ex art. 7, c. 4, lett. al) (S.02).'}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                {selectedSource.code === 'S.01' && (
                  <label className="block text-sm font-medium sm:col-span-2">
                    Dotazione ordinaria di riferimento (€)
                    <MonetaryInput
                      aria-label="Dotazione ordinaria di riferimento (€)"
                      className={control}
                      monetaryPath="annualData.fondoLavoroStraordinario"
                      acceptLocaleDecimal
                      placeholder="0,00"
                      value={amount ?? ''}
                      onChange={event =>
                        setAmount(event.target.value === '' ? undefined : Number(event.target.value))
                      }
                    />
                  </label>
                )}

                {(selectedSource.code === 'S.02' ||
                  selectedSource.code === 'S.03' ||
                  selectedSource.code === 'S.04') && (
                  <>
                    <label className="block text-sm font-medium">
                      {selectedSource.code === 'S.04'
                        ? 'Quota finanziata con riduzione del Fondo risorse decentrate (€)'
                        : 'Incremento ordinario con risorse di bilancio (€)'}
                      <MonetaryInput
                        aria-label={
                          selectedSource.code === 'S.04'
                            ? 'Quota finanziata con riduzione del Fondo risorse decentrate (€)'
                            : 'Incremento ordinario con risorse di bilancio (€)'
                        }
                        className={control}
                        monetaryPath={
                          selectedSource.code === 'S.04'
                            ? 'fondoAccessorioDipendenteData.' + overtimeFadKeys.deduction
                            : 'annualData.incrementoFondoStraordinario'
                        }
                        acceptLocaleDecimal
                        placeholder="0,00"
                        value={amount ?? ''}
                        onChange={event =>
                          setAmount(event.target.value === '' ? undefined : Number(event.target.value))
                        }
                      />
                    </label>
                    {choiceSelect(
                      'Lo stanziamento di partenza comprende già l’incremento?',
                      ordinaryIncludes,
                      setOrdinaryIncludes,
                    )}
                    {selectedSource.code !== 'S.03' && (
                      <div className="sm:col-span-2">
                        <label className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                            checked={agreementVerified ?? Boolean(agreement.trim())}
                            onChange={event => setAgreementVerified(event.target.checked)}
                          />
                          <span>
                            {selectedSource.code === 'S.02'
                              ? 'Contrattazione integrativa verificata (art. 7, c. 4, lett. al))'
                              : 'Previa contrattazione integrativa verificata (art. 24, c. 1, lett. b))'}
                          </span>
                        </label>
                      </div>
                    )}
                  </>
                )}

                {selectedSource.section === 'special' || selectedSource.code === 'S.22' || selectedSource.code === 'S.23' ? (
                  <>
                    <label className="block text-sm font-medium">
                      Importo della risorsa (€)
                      <MonetaryInput
                        aria-label="Importo della risorsa (€)"
                        className={control}
                        monetaryPath="annualData.straordinario2027.specific.0.amount"
                        acceptLocaleDecimal
                        placeholder="0,00"
                        value={amount ?? ''}
                        onChange={event =>
                          setAmount(event.target.value === '' ? undefined : Number(event.target.value))
                        }
                      />
                    </label>

                    {selectedSource.limitRegime === 'EXCLUDED' ? (
                      <div className="flex items-end">
                        <p className="w-full rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
                          Esclusa automaticamente dal limite art. 23, c. 2 per espressa disposizione di legge.
                        </p>
                      </div>
                    ) : (
                      <label className="block text-sm font-medium">
                        Trattamento ai fini del limite
                        <select
                          aria-label="Trattamento ai fini del limite"
                          className={control}
                          value={treatment}
                          onChange={event =>
                            setTreatment((event.target.value || '') as 'included' | 'excluded' | '')
                          }
                        >
                          <option value="">Da qualificare</option>
                          <option value="included">Rilevante (entro limite)</option>
                          <option value="excluded">Esclusa (fuori limite)</option>
                        </select>
                      </label>
                    )}

                    {selectedSource.code === 'S.24' && (
                      <label className="block text-sm font-medium sm:col-span-2">
                        Titolo giuridico / descrizione
                        <input
                          type="text"
                          aria-label="Titolo giuridico / descrizione"
                          className={control}
                          placeholder="Indica legge speciale, ordinanza o titolo di finanziamento"
                          value={customTitle}
                          onChange={event => setCustomTitle(event.target.value)}
                        />
                      </label>
                    )}

                    {selectedSource.limitRegime !== 'EXCLUDED' && treatment === 'excluded' && (
                      <div className="sm:col-span-2">
                        <label className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                            checked={exclusionVerified || Boolean(exclusionTitle.trim())}
                            onChange={event => setExclusionVerified(event.target.checked)}
                          />
                          <span>Titolo di esclusione dal limite verificato</span>
                        </label>
                      </div>
                    )}
                  </>
                ) : null}
              </div>

              {selectedSource.code !== 'S.01' && (
                <div className="space-y-2 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                      checked={showDocAct}
                      onChange={event => {
                        setShowDocAct(event.target.checked);
                        if (!event.target.checked) {
                          setFundingTitle('');
                          setExclusionTitle('');
                        }
                      }}
                    />
                    <span>Vuoi introdurre i riferimenti documentali di questa risorsa?</span>
                    <span className="text-slate-400">(facoltativo)</span>
                  </label>
                  {showDocAct && (
                    <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 md:grid-cols-2">
                      <DocumentReference2027
                        label={
                          selectedSource.code === 'S.02' ||
                          selectedSource.code === 'S.03' ||
                          selectedSource.code === 'S.04'
                            ? 'Atto di finanziamento e copertura'
                            : 'Titolo di finanziamento e atto di assegnazione'
                        }
                        value={fundingTitle}
                        onChange={setFundingTitle}
                      />
                      {selectedSource.limitRegime !== 'EXCLUDED' &&
                        (selectedSource.section === 'special' ||
                          selectedSource.code === 'S.22' ||
                          selectedSource.code === 'S.23') &&
                        treatment === 'excluded' && (
                          <DocumentReference2027
                            label="Titolo di esclusione dal limite"
                            value={exclusionTitle}
                            onChange={setExclusionTitle}
                          />
                        )}
                    </div>
                  )}

                  {(selectedSource.code === 'S.02' || selectedSource.code === 'S.04') && (
                    <div>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                          checked={showAgreementDoc}
                          onChange={event => {
                            setShowAgreementDoc(event.target.checked);
                            if (!event.target.checked) setAgreement('');
                          }}
                        />
                        <span>Vuoi introdurre gli estremi della contrattazione integrativa?</span>
                        <span className="text-slate-400">(facoltativo)</span>
                      </label>
                      {showAgreementDoc && (
                        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                          <DocumentReference2027
                            label="Estremi della previa contrattazione integrativa"
                            value={agreement}
                            onChange={setAgreement}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  className={secondary}
                  onClick={() => {
                    if (isEditing && onCancelEdit) onCancelEdit();
                    else resetLocalState();
                  }}
                >
                  Annulla
                </button>
                <button type="button" className={primary} disabled={!canSaveSource} onClick={handleSaveSource}>
                  {isEditing ? 'Salva modifica' : 'Aggiungi voce'}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'reductions' && (
        <>
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            <strong>Attenzione (riduzioni storiche R.01, R.03, R.05):</strong> la riduzione storica del 3% (R.01) e le
            riduzioni stabili/contenimento degli anni precedenti (R.03, R.05) sono di norma già incorporate nella dotazione
            di riferimento e nella base stabile 2026: evitare doppie sottrazioni.
          </p>

          <div
            role="listbox"
            aria-label="Tipologia di riduzione straordinario"
            className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-200 bg-white"
          >
            {overtimeReductionCatalog.map(item => {
              const active = selectedReductionCode === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => selectReduction(item.code)}
                  className={`block w-full whitespace-normal px-3 py-2.5 text-left transition-colors ${
                    active ? 'bg-red-50 ring-1 ring-inset ring-red-700' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {item.code} · {item.label}
                    </span>
                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${reductionNatureBadge[item.nature]}`}
                      >
                        {item.natureLabel}
                      </span>
                      <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        RGS {item.rgsCode}
                      </span>
                    </div>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{item.normativeSource}</p>
                </button>
              );
            })}
          </div>

          {!selectedReduction && (
            <p className="text-xs text-slate-600">
              Seleziona una tipologia di riduzione (R.01–R.10) dall’elenco sopra.
            </p>
          )}

          {selectedReduction && (
            <div className="space-y-4">
              <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">
                  {selectedReduction.code} · {selectedReduction.label}
                </p>
                <p>
                  <strong>Riferimento normativo:</strong> {selectedReduction.normativeSource} ·{' '}
                  <strong>Codice RGS Tabella 15:</strong> {selectedReduction.rgsCode}
                </p>
                <p>
                  <strong>Effetto sul limite art. 23, c. 2:</strong> {selectedReduction.limitEffect}
                </p>
                {selectedReduction.operationalNote && (
                  <p className="font-medium text-amber-900">{selectedReduction.operationalNote}</p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  {selectedReduction.code === 'R.02'
                    ? 'Importo della riduzione stabile (€)'
                    : 'Importo della riduzione (€)'}
                  <MonetaryInput
                    aria-label={
                      selectedReduction.code === 'R.02'
                        ? 'Importo della riduzione stabile (€)'
                        : 'Importo della riduzione (€)'
                    }
                    className={control}
                    monetaryPath={
                      selectedReduction.code === 'R.02'
                        ? 'fondoAccessorioDipendenteData.' + overtimeFadKeys.stable
                        : 'annualData.straordinario2027.reductions.0.amount'
                    }
                    acceptLocaleDecimal
                    placeholder="0,00"
                    value={amount ?? ''}
                    onChange={event =>
                      setAmount(event.target.value === '' ? undefined : Number(event.target.value))
                    }
                  />
                </label>

                {selectedReduction.code === 'R.02' ? (
                  <>
                    {choiceSelect(
                      'La quota è già nella parte stabile consolidata?',
                      consolidated,
                      setConsolidated,
                    )}
                    {choiceSelect(
                      'Lo stanziamento di partenza è già al netto della riduzione?',
                      ordinaryNet,
                      setOrdinaryNet,
                    )}
                  </>
                ) : selectedReduction.code === 'R.04' ? (
                  <div className="flex items-end">
                    <p className="w-full rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900">
                      Riduce le risorse soggette al tetto art. 23, c. 2 (annuale, non consolidata).
                    </p>
                  </div>
                ) : (
                  <label className="block text-sm font-medium">
                    Risorse incise rispetto al limite
                    <select
                      aria-label="Risorse incise rispetto al limite"
                      className={control}
                      value={reductionTreatment}
                      onChange={event =>
                        setReductionTreatment((event.target.value || '') as 'included' | 'excluded' | '')
                      }
                    >
                      <option value="">Da qualificare</option>
                      <option value="included">Risorse soggette al limite</option>
                      <option value="excluded">Risorse escluse dal limite</option>
                    </select>
                  </label>
                )}

                {selectedReduction.code === 'R.10' && (
                  <label className="block text-sm font-medium sm:col-span-2">
                    Titolo giuridico / descrizione
                    <input
                      type="text"
                      aria-label="Titolo giuridico / descrizione"
                      className={control}
                      placeholder="Indica titolo giuridico e motivazione della riduzione"
                      value={customTitle}
                      onChange={event => setCustomTitle(event.target.value)}
                    />
                  </label>
                )}

                {selectedReduction.showEndYear && (
                  <label className="block text-sm font-medium">
                    Anno di conclusione (facoltativo)
                    <input
                      type="number"
                      min={2026}
                      max={2099}
                      step={1}
                      aria-label="Anno di conclusione"
                      className={control}
                      placeholder="Es. 2028"
                      value={endYear ?? ''}
                      onChange={event => {
                        const val = event.target.valueAsNumber;
                        setEndYear(
                          event.target.value === '' || !Number.isInteger(val) ? undefined : val,
                        );
                      }}
                    />
                  </label>
                )}
              </div>

              {selectedReduction.code !== 'R.02' && !selectedReduction.isHistorical && (
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                    checked={showAbsorbedInput}
                    onChange={event => {
                      setShowAbsorbedInput(event.target.checked);
                      if (!event.target.checked) setAbsorbed(undefined);
                    }}
                  />
                  <span>Una quota è già incorporata nella dotazione di partenza? (facoltativo)</span>
                </label>
              )}

              {selectedReduction.code !== 'R.02' && showAbsorbedInput && (
                <label className="block text-sm font-medium">
                  Quota già incorporata nella dotazione (€)
                  <MonetaryInput
                    aria-label="Quota già incorporata nella dotazione (€)"
                    className={control}
                    monetaryPath="annualData.straordinario2027.reductions.0.absorbed"
                    acceptLocaleDecimal
                    placeholder="0,00"
                    value={absorbed ?? ''}
                    onChange={event =>
                      setAbsorbed(event.target.value === '' ? undefined : Number(event.target.value))
                    }
                  />
                </label>
              )}

              <div className="pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                    checked={showDocAct}
                    onChange={event => {
                      setShowDocAct(event.target.checked);
                      if (!event.target.checked) setReductionAct('');
                    }}
                  />
                  <span>Vuoi introdurre il riferimento documentale di questa riduzione?</span>
                  <span className="text-slate-400">(facoltativo)</span>
                </label>
                {showDocAct && (
                  <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                    <DocumentReference2027
                      label={
                        selectedReduction.code === 'R.02'
                          ? 'Atto della riduzione stabile'
                          : 'Atto della riduzione'
                      }
                      value={reductionAct}
                      onChange={setReductionAct}
                    />
                  </div>
                )}
              </div>

              {selectedReduction.code !== 'R.02' && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  Effetto netto della riduzione: <strong>{money(reductionDelta)}</strong>
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  className={secondary}
                  onClick={() => {
                    if (isEditing && onCancelEdit) onCancelEdit();
                    else resetLocalState();
                  }}
                >
                  Annulla
                </button>
                <button
                  type="button"
                  className={primary}
                  disabled={!canSaveReduction}
                  onClick={handleSaveReduction}
                >
                  {isEditing ? 'Salva modifica' : 'Aggiungi riduzione'}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'savings' && (
        <div className="space-y-4">
          <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <p className="font-semibold text-slate-900">
              Economie annuali dello straordinario (art. 37, c. 4, lett. d) e c. 5, CCNL 28.10.2026)
            </p>
            <p>
              Le economie residue dell’esercizio {previousYear} confluiscono nella <strong>parte variabile</strong> del Fondo
              risorse decentrate {annual.annoRiferimento}, <strong>escluse dal limite art. 23, c. 2</strong>. Non possono
              essere riutilizzate per incrementare nuovamente lo straordinario.
            </p>
          </div>

          <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700">
            <summary className="cursor-pointer font-semibold text-slate-900">
              Calcolatore rapido delle economie disponibili (ARAN RAL_1402 · banca delle ore)
            </summary>
            <div className="mt-3 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block text-xs font-medium">
                  Dotazione ordinaria netta {previousYear} (€)
                  <MonetaryInput
                    aria-label={`Dotazione ordinaria netta ${previousYear} (€)`}
                    className={control}
                    acceptLocaleDecimal
                    placeholder="0,00"
                    value={calcNet ?? ''}
                    onChange={event =>
                      setCalcNet(event.target.value === '' ? undefined : Number(event.target.value))
                    }
                  />
                </label>
                <label className="block text-xs font-medium">
                  Compensi già liquidati (€)
                  <MonetaryInput
                    aria-label="Compensi già liquidati (€)"
                    className={control}
                    acceptLocaleDecimal
                    placeholder="0,00"
                    value={calcPaid ?? ''}
                    onChange={event =>
                      setCalcPaid(event.target.value === '' ? undefined : Number(event.target.value))
                    }
                  />
                </label>
                <label className="block text-xs font-medium">
                  Compensi maturati da liquidare (€)
                  <MonetaryInput
                    aria-label="Compensi maturati da liquidare (€)"
                    className={control}
                    acceptLocaleDecimal
                    placeholder="0,00"
                    value={calcAccrued ?? ''}
                    onChange={event =>
                      setCalcAccrued(event.target.value === '' ? undefined : Number(event.target.value))
                    }
                  />
                </label>
                <label className="block text-xs font-medium">
                  Obbligazioni residue banca delle ore (€)
                  <MonetaryInput
                    aria-label="Obbligazioni residue banca delle ore (€)"
                    className={control}
                    acceptLocaleDecimal
                    placeholder="0,00"
                    value={calcBankHours ?? ''}
                    onChange={event =>
                      setCalcBankHours(event.target.value === '' ? undefined : Number(event.target.value))
                    }
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p>
                  Economia disponibile calcolata:{' '}
                  <strong data-testid="overtime-savings-calculated">{money(calculatedEconomy)}</strong>
                </p>
                <button
                  type="button"
                  className={secondary}
                  disabled={calculatedEconomy == null}
                  onClick={() => setAmount(calculatedEconomy)}
                >
                  Usa importo calcolato
                </button>
              </div>
              <p className="text-slate-600">
                ARAN RAL_1402: le ore accantonate nella banca delle ore non rappresentano automaticamente economie finché
                il dipendente conserva il diritto alla liquidazione.
              </p>
            </div>
          </details>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Economie complessive (€)
              <MonetaryInput
                aria-label="Economie complessive (€)"
                className={control}
                monetaryPath={'fondoAccessorioDipendenteData.' + overtimeFadKeys.savings}
                acceptLocaleDecimal
                placeholder="0,00"
                value={amount ?? ''}
                onChange={event =>
                  setAmount(event.target.value === '' ? undefined : Number(event.target.value))
                }
              />
            </label>
            <label className="block text-sm font-medium">
              Esercizio di provenienza
              <input
                type="number"
                aria-label="Esercizio di provenienza"
                className={control}
                value={savingsOrigin ?? ''}
                placeholder={String(previousYear)}
                onChange={event =>
                  setSavingsOrigin(event.target.value === '' ? undefined : Number(event.target.value))
                }
              />
            </label>
            <label className="block text-sm font-medium">
              Quota già utilizzata (€)
              <MonetaryInput
                aria-label="Quota già utilizzata (€)"
                className={control}
                monetaryPath="annualData.straordinario2027.savings.used"
                acceptLocaleDecimal
                placeholder="0,00"
                value={savingsUsed ?? ''}
                onChange={event =>
                  setSavingsUsed(event.target.value === '' ? undefined : Number(event.target.value))
                }
              />
            </label>
            <div className="flex items-end">
              <p className="w-full rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
                Quota netta al Fondo variabile {annual.annoRiferimento}:{' '}
                <strong>{money(amount == null ? undefined : Math.max(0, sum(amount, -(savingsUsed ?? 0))))}</strong>
              </p>
            </div>
          </div>

          <div className="pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                className="rounded border-slate-300 text-red-800 focus:ring-red-800"
                checked={showDocAct}
                onChange={event => {
                  setShowDocAct(event.target.checked);
                  if (!event.target.checked) setSavingsAct('');
                }}
              />
              <span>Vuoi introdurre il riferimento documentale dell’accertamento a consuntivo?</span>
              <span className="text-slate-400">(facoltativo)</span>
            </label>
            {showDocAct && (
              <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                <DocumentReference2027
                  label="Atto di accertamento a consuntivo"
                  value={savingsAct}
                  onChange={setSavingsAct}
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
            {isEditing && onCancelEdit && (
              <button type="button" className={secondary} onClick={onCancelEdit}>
                Annulla
              </button>
            )}
            <button type="button" className={primary} disabled={!canSaveSavings} onClick={handleSaveSavings}>
              Salva economie a consuntivo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
