// pages/DistribuzioneRisorsePage.tsx
import React, { useMemo, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useAppContext } from '../contexts/AppContext.tsx';
import { Card } from '../components/shared/Card.tsx';
import { StatusAlert } from '../components/shared/StatusAlert';
import { DistribuzioneRisorseData, RisorsaVariabileDetail, FondoElevateQualificazioniData, NavigationScope } from '../domain';
import { externalNonFundItems2027 } from '../domain/allocation2027';
import { recoverAllocationRows, resolveAllocation2027 } from '../logic/distribution/allocation2027';
import { readFixedAmounts } from '../logic/distribution/uses2027';
import { resolveEq2027Analysis } from '../logic/calculation/eq2027';
import { resolveOvertime2027 } from '../logic/calculation/overtime2027';
import { focusArt23Source, returnToArt23 } from '../components/art23Navigation';
import { fund2027LinkBtn, fund2027Panel, fund2027Surface, fund2027TableHead } from '../components/fund2027Appearance';
import { Button } from '../components/shared/Button.tsx';
import { Input } from '../components/shared/Input.tsx';
import { Checkbox } from '../components/shared/Checkbox.tsx';
import { NormativaPopover } from '../components/shared/NormativaPopover.tsx';
// FIX: import getDistribuzioneFieldDefinitions and getEqFieldDefinitions functions from the correct helper file
import { getDistribuzioneFieldDefinitions, getEqFieldDefinitions } from '../logic/fundFieldDefinitions.ts';
import { useNormativeData } from '../hooks/useNormativeData.ts';
import { FundCalculationPrompt } from '../components/FundCalculationPrompt';
import { formatCurrency } from '../utils/formatters.ts';
import { resolveDistributionFundBudget, resolveDistributionBalances } from '../logic/distribution/resolveDistributionFundBudget';
import { resolveDistributionDraftProposal, resolveDistributionPersonnel } from '../logic/distribution/resolveDistributionDraftProposal';
import { Allocation2027Section } from '../components/Allocation2027Section';
import { Uses2027Section } from '../components/Uses2027Section';
import { resolveChecklist } from '../logic/cabina/resolveChecklist';

const DisplayField: React.FC<{ label: string; value: string | number; info?: string }> = ({ label, value, info }) => (
  <div className="mb-0">
    <label className="block text-xs font-medium text-slate-700 pb-1.5">{label}</label>
    <div className="flex w-full min-w-0 flex-1 items-center rounded-[6px] text-slate-900 border border-slate-200 bg-[#F8F9FA] h-9 px-3 text-[13.5px] font-semibold fp-tabular">
      {value}
    </div>
    {info && <p className="mt-1 text-xs text-slate-600">{info}</p>}
  </div>
);

const VariableFundingItem: React.FC<{
  id: keyof DistribuzioneRisorseData;
  description: string | React.ReactNode;
  value?: RisorsaVariabileDetail;
  onChange: (field: keyof DistribuzioneRisorseData, subField: keyof RisorsaVariabileDetail, value?: number) => void;
  riferimentoNormativo?: string;
  disabled?: boolean;
  /** Stanziate e % impostate dalla proposta; Risparmi e A Bilancio restano editabili a consuntivo. */
  disableStanziateOnly?: boolean;
  inputInfo?: string | React.ReactNode;
  showABilancio?: boolean;
  showPercentage?: boolean;
  budgetBaseForPercentage?: number;
  disableSavingsAndBudgetFields?: boolean;
  otherItemsSum?: number;
  fallbackBase?: number;
  titoloGuida?: string;
  descrizioneFunzionale?: string;
  quandoSiUsa?: string;
  fonteDato?: string;
  effettoLimiti?: string;
  erroriFrequenti?: string;
  tipoDato?: 'manuale' | 'automatico' | 'suggerito';
  livelloAttenzione?: 'info' | 'warning' | 'critical';
}> = ({ id, description, value, onChange, riferimentoNormativo, disabled = false, disableStanziateOnly = false, inputInfo, showABilancio = true, showPercentage = false, budgetBaseForPercentage = 0, disableSavingsAndBudgetFields = false, otherItemsSum, fallbackBase, titoloGuida, descrizioneFunzionale, quandoSiUsa, fonteDato, effettoLimiti, erroriFrequenti, tipoDato, livelloAttenzione }) => {

  const handleInputChange = (subField: keyof RisorsaVariabileDetail) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
    onChange(id, subField, val);
  };

  const handlePercentageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const percValue = e.target.value === '' ? undefined : parseFloat(e.target.value);
    if (percValue === undefined || isNaN(percValue)) {
      onChange(id, 'stanziate', undefined);
      return;
    }

    if (otherItemsSum !== undefined && fallbackBase !== undefined) {
      if (otherItemsSum === 0) {
        const derivedStanz = (percValue / 100) * fallbackBase;
        onChange(id, 'stanziate', Math.round((derivedStanz + Number.EPSILON) * 100) / 100);
      } else {
        if (percValue >= 100) {
          onChange(id, 'stanziate', Math.round(otherItemsSum * 9999));
        } else {
          const derivedStanz = (percValue / (100 - percValue)) * otherItemsSum;
          onChange(id, 'stanziate', Math.round((derivedStanz + Number.EPSILON) * 100) / 100);
        }
      }
    } else {
      if (budgetBaseForPercentage <= 0) return;
      const derivedStanz = (percValue / 100) * budgetBaseForPercentage;
      onChange(id, 'stanziate', Math.round((derivedStanz + Number.EPSILON) * 100) / 100);
    }
  };

  const percentage = (value?.stanziate && budgetBaseForPercentage && budgetBaseForPercentage > 0)
    ? (value.stanziate / budgetBaseForPercentage) * 100
    : 0;

  const gridColsClass = showPercentage ? (showABilancio ? 'grid-cols-4' : 'grid-cols-3') : (showABilancio ? 'grid-cols-3' : 'grid-cols-2');
  const descriptionColSpan = showPercentage ? 'md:col-span-4' : 'md:col-span-6';
  const inputsColSpan = showPercentage ? 'md:col-span-8' : 'md:col-span-6';

  return (
    <div className={`py-3 px-4 border-b border-slate-200 last:border-b-0 transition-colors hover:bg-[#F8F9FA] rounded-[6px] ${disabled ? 'opacity-60 bg-[#F8F9FA]' : ''}`}>
      <div className="grid grid-cols-12 gap-x-6 gap-y-2 items-center">
        <div className={`col-span-12 ${descriptionColSpan} flex flex-col justify-center h-full`}>
          <p className={`block pl-2 text-[13.5px] font-medium text-slate-900 ${disabled ? 'cursor-not-allowed text-slate-400' : ''}`}>
            {description}
            <NormativaPopover 
              titoloGuida={titoloGuida}
              descrizioneFunzionale={descrizioneFunzionale}
              quandoSiUsa={quandoSiUsa}
              fonteDato={fonteDato}
              effettoLimiti={effettoLimiti}
              erroriFrequenti={erroriFrequenti}
              tipoDato={tipoDato}
              livelloAttenzione={livelloAttenzione}
            />
          </p>
          {riferimentoNormativo && <p className="text-[11px] text-slate-500 mt-1 pl-2">{riferimentoNormativo}</p>}
          {disableStanziateOnly && !disabled && (
            <p className="text-[11px] text-slate-600 mt-1 pl-2 italic">Stanziate impostate con la proposta di riparto — inserire i Risparmi a consuntivo</p>
          )}
        </div>
        <div className={`col-span-12 ${inputsColSpan} grid ${gridColsClass} gap-x-3`}>
          <Input monetaryPath="stanziate"
            label="Stanziate"
            type="number"
            id={`${String(id)}_stanziate`}
            value={value?.stanziate ?? ''}
            onChange={handleInputChange('stanziate')}
            disabled={disabled || disableStanziateOnly}
            placeholder="0.00"
            step="0.01"
            containerClassName="mb-0"
            inputClassName="text-right h-9 p-2 text-[13.5px] bg-white border-slate-300 rounded-[6px] fp-tabular focus:ring-2 focus:ring-[#C8102E]/15 focus:border-[#C8102E]"
            labelClassName="text-[11px] text-slate-600 tracking-wide uppercase font-semibold mb-1"
          />
          {showPercentage && (
            <Input
              label="%"
              type="number"
              id={`${String(id)}_percentage`}
              value={percentage === 0 ? '' : percentage.toFixed(2)}
              onChange={handlePercentageChange}
              disabled={disabled || disableStanziateOnly || budgetBaseForPercentage <= 0}
              placeholder="0.00"
              step="0.01"
              min="0"
              containerClassName="mb-0"
              inputClassName="text-right h-9 p-2 text-[13.5px] bg-white border-slate-300 rounded-[6px] fp-tabular focus:ring-2 focus:ring-[#C8102E]/15 focus:border-[#C8102E]"
              labelClassName="text-[11px] text-slate-600 tracking-wide uppercase font-semibold mb-1"
              inputInfo={disableStanziateOnly ? "Impostato applicando la proposta di riparto" : disabled || budgetBaseForPercentage <= 0 ? "Non modificabile" : undefined}
            />
          )}
          <Input monetaryPath="risparmi"
            label="Risparmi"
            type="number"
            id={`${String(id)}_risparmi`}
            value={value?.risparmi ?? ''}
            onChange={handleInputChange('risparmi')}
            disabled={disabled || disableSavingsAndBudgetFields}
            placeholder="0.00"
            step="0.01"
            containerClassName="mb-0"
            inputClassName={`text-right h-9 p-2 text-[13.5px] rounded-[6px] fp-tabular focus:ring-2 focus:ring-emerald-500/20 border-emerald-200 ${disabled || disableSavingsAndBudgetFields ? 'bg-slate-50' : 'bg-emerald-50'}`}
            labelClassName="text-[11px] text-emerald-700 tracking-wide uppercase font-semibold mb-1"
          />
          {showABilancio && (
            <Input monetaryPath="aBilancio"
              label="A Bilancio"
              type="number"
              id={`${String(id)}_aBilancio`}
              value={value?.aBilancio ?? ''}
              onChange={handleInputChange('aBilancio')}
              disabled={disabled || disableSavingsAndBudgetFields}
              placeholder="0.00"
              step="0.01"
              containerClassName="mb-0"
              inputClassName="text-right h-9 p-2 text-[13.5px] bg-white border-slate-300 rounded-[6px] fp-tabular focus:ring-2 focus:ring-[#C8102E]/15 focus:border-[#C8102E] font-medium text-slate-700"
              labelClassName="text-[11px] text-slate-600 tracking-wide uppercase font-semibold mb-1"
            />
          )}
        </div>
      </div>
      {inputInfo && <div className="text-xs text-slate-600 mt-1 pl-4">{inputInfo}</div>}
    </div>
  );
};

const SimpleFundingItem = <T extends Record<string, any>>({
  id,
  description,
  value,
  onChange,
  riferimentoNormativo,
  disabled,
  inputInfo,
  titoloGuida,
  descrizioneFunzionale,
  quandoSiUsa,
  fonteDato,
  effettoLimiti,
  erroriFrequenti,
  tipoDato,
  livelloAttenzione,
}: {
  id: keyof T;
  description: string | React.ReactNode;
  value?: number;
  onChange: (field: keyof T, value?: number) => void;
  riferimentoNormativo?: string;
  disabled?: boolean;
  inputInfo?: string | React.ReactNode;
  titoloGuida?: string;
  descrizioneFunzionale?: string;
  quandoSiUsa?: string;
  fonteDato?: string;
  effettoLimiti?: string;
  erroriFrequenti?: string;
  tipoDato?: 'manuale' | 'automatico' | 'suggerito';
  livelloAttenzione?: 'info' | 'warning' | 'critical';
}) => (
  <div
    className={`py-3 px-4 border-b border-slate-200 last:border-b-0 transition-colors hover:bg-[#F8F9FA] rounded-[6px] ${disabled ? 'opacity-60 bg-[#F8F9FA]' : ''}`}
  >
    <div className="grid grid-cols-12 gap-x-6 gap-y-2 items-center">
      <div className="col-span-12 md:col-span-6 flex flex-col justify-center h-full">
        <label
          htmlFor={id as string}
          className={`block pl-2 text-[13.5px] font-medium text-slate-900 ${disabled ? 'cursor-not-allowed text-slate-400' : ''}`}
        >
          {description}
          <NormativaPopover 
            titoloGuida={titoloGuida}
            descrizioneFunzionale={descrizioneFunzionale}
            quandoSiUsa={quandoSiUsa}
            fonteDato={fonteDato}
            effettoLimiti={effettoLimiti}
            erroriFrequenti={erroriFrequenti}
            tipoDato={tipoDato}
            livelloAttenzione={livelloAttenzione}
          />
        </label>
        {riferimentoNormativo && <p className="text-[11px] text-slate-500 mt-1 pl-2">{riferimentoNormativo}</p>}
      </div>
      <div className="col-span-12 md:col-span-6 grid grid-cols-2 gap-x-3">
        <div className="col-span-1"></div> {/* Spacer for aligning with VariableFundingItem */}
        <div className="col-span-1">
          <Input
            type="number"
            id={id as string}
            value={value ?? ''}
            onChange={(e) => onChange(id, e.target.value === '' ? undefined : parseFloat(e.target.value))}
            label="Valore"
            labelClassName="text-[11px] text-slate-600 tracking-wide uppercase font-semibold mb-1"
            step="0.01"
            inputClassName={`text-right w-full h-9 p-2 text-[13.5px] border-slate-300 rounded-[6px] fp-tabular focus:ring-2 focus:ring-[#C8102E]/15 focus:border-[#C8102E] ${disabled ? 'bg-slate-50' : 'bg-white'}`}
            containerClassName="mb-0"
            disabled={disabled}
          />
        </div>
      </div>
    </div>
    {inputInfo && <div className="text-xs text-slate-600 mt-1 pl-4">{inputInfo}</div>}
  </div>
);

export const DistribuzioneRisorsePage: React.FC = () => {
  const { state, dispatch, saveState, setScopeAndTab } = useAppContext();
  const [activeNav2027, setActiveNav2027] = useState<string>('riepilogo-disponibilita-2027');
  // FIX: Get normativeData from the useNormativeData hook instead of state.
  const { data: normativeData } = useNormativeData();
  const { fundData, calculationResult } = state;
  const { dettagli: employees } = state.fundData.personaleServizio;

  const {
    distribuzioneRisorseData,
    annualData,
    fondoElevateQualificazioniData,
  } = fundData || {
    distribuzioneRisorseData: {},
    annualData: { personaleServizioAttuale: [] },
    fondoElevateQualificazioniData: {}
  };



  const isClosed = fundData?.metadata?.snapshotStatus === 'CLOSED';
  const hasBlockingIssues = resolveChecklist({ complianceChecks: state.complianceChecks })
    .some(issue => issue.severity === 'BLOCKING');

  const is2027 = state.currentYear === 2027;
  const fundBudget = resolveDistributionFundBudget(calculationResult?.canonicalFund);
  const isDraftBudget = fundBudget.basis.mode !== 'AUTHORITATIVE';
  const proposalBlocked = hasBlockingIssues;

  const budgetQualification = isDraftBudget ? ' (bozza)' : '';
  const budgetMoney = (value: number | null) => value === null ? 'Non determinato' : formatCurrency(value);

  const handleChange = (field: keyof DistribuzioneRisorseData, value?: number | boolean) => {
    if (isClosed) return;
    dispatch({ type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA', payload: { [field]: value } });
  };

  const handleEqChange = (field: keyof FondoElevateQualificazioniData, value?: number) => {
    if (isClosed) return;
    dispatch({ type: 'UPDATE_FONDO_ELEVATE_QUALIFICAZIONI_DATA', payload: { [field]: value } });
  };

  const handleVariableChange = (
    field: keyof DistribuzioneRisorseData,
    subField: keyof RisorsaVariabileDetail,
    value?: number
  ) => {
    if (isClosed) return;
    const currentItem = (distribuzioneRisorseData as any)[field] as RisorsaVariabileDetail | undefined;
    const newItem = {
      ...(currentItem || {}),
      [subField]: value
    };
    dispatch({ type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA', payload: { [field]: newItem } });
  };

  const handlePerfPercChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isClosed) return;
    const newPercStr = e.target.value;
    const newPerc = newPercStr === '' ? undefined : parseFloat(newPercStr);

    dispatch({ type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA', payload: { criteri_percPerfIndividuale: newPerc } });
  };

  const utilizziParteStabile = useMemo(() => {
    const data = distribuzioneRisorseData || {};
    return (data.u_diffProgressioniStoriche || 0) +
      (data.u_indennitaComparto || 0) +
      (data.u_incrIndennitaEducatori?.stanziate || 0) +
      (data.u_incrIndennitaScolastico?.stanziate || 0) +
      (data.u_indennitaEx8QF?.stanziate || 0);
  }, [distribuzioneRisorseData]);

  const utilizziParteVariabile = useMemo(() => {
    const data = distribuzioneRisorseData || {};
    return Object.keys(data)
      .filter(key => key.startsWith('p_'))
      .reduce((sum, key) => {
        const value = (data as any)[key] as RisorsaVariabileDetail | undefined;
        return sum + (value?.stanziate || 0);
      }, 0);
  }, [distribuzioneRisorseData]);

  const totaleAllocato = useMemo(() => {
    return utilizziParteStabile + utilizziParteVariabile;
  }, [utilizziParteStabile, utilizziParteVariabile]);

  const balances = resolveDistributionBalances(fundBudget.basis, utilizziParteStabile, totaleAllocato);
  const importoDisponibileContrattazione = balances.availableForNegotiation;

  // La base delle percentuali per la Parte Variabile deve essere la somma degli stanziamenti per garantire che la totalità corrisponda al 100%
  const budgetBaseForVariabilePercentuale = utilizziParteVariabile;

  const otherVariableUtilizations = useMemo(() => {
    const data = distribuzioneRisorseData || {};
    return Object.keys(data)
      .filter(key =>
        key.startsWith('p_') &&
        key !== 'p_performanceOrganizzativa' &&
        key !== 'p_performanceIndividuale' &&
        key !== 'p_maggiorazionePerformanceIndividuale'
      )
      .reduce((sum, key) => {
        const value = (data as any)[key] as RisorsaVariabileDetail | undefined;
        return sum + (value?.stanziate || 0);
      }, 0);
  }, [distribuzioneRisorseData]);

  const distribuzioneFieldDefinitions = useMemo(() => {
    if (!normativeData) return [];
    return getDistribuzioneFieldDefinitions(normativeData);
  }, [normativeData]);

  const sections = useMemo(() =>
    distribuzioneFieldDefinitions.reduce((acc, field) => {
      (acc as any)[field.section] = (acc as any)[field.section] || [];
      (acc as any)[field.section].push(field);
      return acc;
    }, {} as Record<string, typeof distribuzioneFieldDefinitions>)
    , [distribuzioneFieldDefinitions]);

  const personnel = resolveDistributionPersonnel(annualData?.ccnl2024?.personaleInServizio01012026, employees);
  const numeroDipendenti = personnel.count;
  const isArt48Applicable = personnel.art48Applicable;
  const isPersonnelMissing = personnel.status === 'MISSING';

  const percDipendentiBonus = distribuzioneRisorseData?.criteri_percDipendentiBonus || 0;
  const numDipendentiBonus = numeroDipendenti === null ? null : Math.ceil(numeroDipendenti * (percDipendentiBonus / 100));

  const minMaggiorazione = useMemo(() => {
    if (numeroDipendenti === null) return null;
    if (!isArt48Applicable) return 0;
    if (distribuzioneRisorseData?.art48_applicaObiettiviEnte) return 20;
    if (numeroDipendenti <= 10) return 25;
    return 30;
  }, [isArt48Applicable, distribuzioneRisorseData?.art48_applicaObiettiviEnte, numeroDipendenti]);

  const maggiorazioneProCapite = useMemo(() => {
    const percInd = distribuzioneRisorseData?.criteri_percPerfIndividuale || 0;
    const percMagg = distribuzioneRisorseData?.criteri_percMaggiorazionePremio || 0;

    if (importoDisponibileContrattazione === null || numeroDipendenti === null) return null;
    if (numeroDipendenti === 0 || !isArt48Applicable) return 0;

    const budgetIndividualeTeorico = importoDisponibileContrattazione * (percInd / 100);
    const premioMedioTeorico = budgetIndividualeTeorico / numeroDipendenti;
    return premioMedioTeorico * (percMagg / 100);

  }, [importoDisponibileContrattazione, distribuzioneRisorseData?.criteri_percPerfIndividuale, distribuzioneRisorseData?.criteri_percMaggiorazionePremio, numeroDipendenti, isArt48Applicable]);

  const proposal = resolveDistributionDraftProposal({
    basis: fundBudget.basis,
    stableAllocated: utilizziParteStabile,
    otherVariableAllocated: otherVariableUtilizations,
    individualPercentage: distribuzioneRisorseData.criteri_percPerfIndividuale ?? 0,
    allocatedMaggiorazione: distribuzioneRisorseData.p_maggiorazionePerformanceIndividuale?.stanziate ?? 0,
    maggiorazioneProCapite,
    numDipendentiBonus,
  });

  const handleApplyProposal = () => {
    if (isClosed || proposalBlocked || proposal.status !== 'AVAILABLE') return;
    const updates: Partial<DistribuzioneRisorseData> = {
      p_performanceIndividuale: { ...distribuzioneRisorseData.p_performanceIndividuale, stanziate: proposal.individuale },
      p_performanceOrganizzativa: { ...distribuzioneRisorseData.p_performanceOrganizzativa, stanziate: proposal.organizzativa },
    };
    if (proposal.maggiorazione !== null) {
      updates.p_maggiorazionePerformanceIndividuale = {
        ...distribuzioneRisorseData.p_maggiorazionePerformanceIndividuale,
        stanziate: proposal.maggiorazione,
      };
    }
    dispatch({ type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA', payload: updates });
  };

  const criteri_isConsuntivoMode = !!distribuzioneRisorseData?.criteri_isConsuntivoMode;
  const isPreventivoMode = !criteri_isConsuntivoMode;

  const handleConsuntivoChange = (isConsuntivo: boolean) => {
    if (isClosed) return;
    const updates: Partial<DistribuzioneRisorseData> = { criteri_isConsuntivoMode: isConsuntivo };
    if (!isConsuntivo) {
      for (const def of distribuzioneFieldDefinitions) {
        const item = distribuzioneRisorseData[def.key as keyof DistribuzioneRisorseData];
        if (item && typeof item === 'object' && (item.risparmi !== undefined || item.aBilancio !== undefined)) {
          Object.assign(updates, { [def.key]: { ...item, risparmi: undefined, aBilancio: undefined } });
        }
      }
    }
    dispatch({ type: 'UPDATE_DISTRIBUZIONE_RISORSE_DATA', payload: updates });
  };

  const isReadOnly2027 = fundData.metadata?.snapshotStatus !== 'OPEN';
  const awaitingConstitution2027 = is2027 && annualData.costituzione2027 == null;
  const canConsultExistingDistribution = awaitingConstitution2027 && isReadOnly2027 && (
    annualData.riparto2027 != null || annualData.utilizzi2027 != null ||
    recoverAllocationRows(fundData).length > 0 ||
    Object.values(readFixedAmounts(distribuzioneRisorseData)).some(amount => amount != null)
  );

  if (awaitingConstitution2027 && !canConsultExistingDistribution) {
    const stableStarted = annualData.risorseStabili2027 != null;
    return (
      <section className={fund2027Surface + ' space-y-3'} aria-labelledby="distribution-2027-opening-title">
        <h2 id="distribution-2027-opening-title" className="text-lg font-semibold">Distribuzione 2027 da avviare</h2>
        {isReadOnly2027 ? (
          <p>La pratica è in sola lettura e non contiene un riparto 2027 da consultare.</p>
        ) : (
          <>
            <p>
              {!stableStarted && 'Avvia la ricostruzione delle risorse stabili dalla base 2026. '}
              Apri la fase «Variabili e Straordinario» della Costituzione e seleziona «Avvia risorse variabili».
            </p>
            <Button onClick={() => {
              const snapshotKey = state.hydratedSnapshotKey ?? (state.currentEntity && `${state.currentEntity.id}:2027`);
              if (snapshotKey) returnToArt23(snapshotKey, stableStarted ? 'variabili-decurtazioni-2027' : 'risorse-stabili-2027');
              void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
            }}>
              {stableStarted ? 'Apri Variabili e Straordinario' : 'Apri Risorse stabili 2027'}
            </Button>
          </>
        )}
      </section>
    );
  }

  const eqAllocation = (() => {
    const eqDefinitions = getEqFieldDefinitions();
    const posDef = eqDefinitions.find(d => d.key === 'st_art16c2_retribuzionePosizione');
    const risDef = eqDefinitions.find(d => d.key === 'va_art16c3_retribuzioneRisultato');

    return (
      <Card title="Utilizzi Risorse Elevate Qualificazioni (EQ): Riparto Posizione e Risultato" className="mb-6 mt-8" isCollapsible={true}>
        <div className="mb-4 text-sm text-gray-600">Inserire come vengono distribuite le risorse delle EQ tra Posizione e Risultato.</div>

        <h3 className="font-semibold text-gray-800 mb-2 mt-4">Retribuzione di Posizione</h3>
        <SimpleFundingItem<FondoElevateQualificazioniData>
          id="st_art16c2_retribuzionePosizione"
          description={posDef?.description || ''}
          riferimentoNormativo={posDef?.riferimento}
          value={fondoElevateQualificazioniData?.st_art16c2_retribuzionePosizione}
          onChange={(field, val) => handleEqChange(field, val)}
          disabled={isClosed}
          titoloGuida={posDef?.titoloGuida}
          descrizioneFunzionale={posDef?.descrizioneFunzionale}
          quandoSiUsa={posDef?.quandoSiUsa}
          fonteDato={posDef?.fonteDato}
          effettoLimiti={posDef?.effettoLimiti}
          tipoDato={posDef?.tipoDato}
        />

        <h3 className="font-semibold text-gray-800 mb-2 mt-6">Retribuzione di Risultato (Minimo 15%)</h3>
        <SimpleFundingItem<FondoElevateQualificazioniData>
          id="va_art16c3_retribuzioneRisultato"
          description={risDef?.description || ''}
          riferimentoNormativo={risDef?.riferimento}
          value={fondoElevateQualificazioniData?.va_art16c3_retribuzioneRisultato}
          onChange={(field, val) => handleEqChange(field, val)}
          disabled={isClosed}
          titoloGuida={risDef?.titoloGuida}
          descrizioneFunzionale={risDef?.descrizioneFunzionale}
          quandoSiUsa={risDef?.quandoSiUsa}
          fonteDato={risDef?.fonteDato}
          effettoLimiti={risDef?.effettoLimiti}
          tipoDato={risDef?.tipoDato}
        />
      </Card>
    );
  })();
  if (is2027) {
    const allocation2027 = resolveAllocation2027(
      {
        annualData,
        distribuzioneRisorseData,
        personaleServizio: { dettagli: employees },
      },
      calculationResult
    );
    const uses2027 = allocation2027.uses;
    const eqAnalysis2027 = resolveEq2027Analysis(annualData, fondoElevateQualificazioniData || {}, fundData?.fondoAccessorioDipendenteData || {});
    const overtime2027 = resolveOvertime2027(annualData, fundData?.fondoAccessorioDipendenteData || {});
    const freeBalanceEur =
      allocation2027.proposal.freeBalance == null ? undefined : allocation2027.proposal.freeBalance / 100;
    const hasConsuntivoData2027 = Boolean(
      annualData.riparto2027?.closeout?.savings != null ||
      allocation2027.rows.some(r => r.paid != null || r.savings != null)
    );
    const activePhase2027 = annualData.riparto2027?.phase ?? (hasConsuntivoData2027 ? 'distribution' : 'planning');
    const navItems2027 = [
      { id: 'riepilogo-disponibilita-2027', label: 'Disponibilità' },
      { id: 'disponibilita-contrattazione-2027', label: '1 · Oneri fissi' },
      { id: 'destinazioni-riparto-2027', label: '2 · Destinazioni' },
      { id: 'performance-riparto-2027', label: '3 · Performance & Art. 48' },
      { id: 'controlli-riparto-2027', label: '4 · Prevalenza & 30%' },
      ...(activePhase2027 === 'distribution'
        ? [{ id: 'consuntivo-riparto-2027', label: '5 · Consuntivo & 2028' }]
        : []),
      { id: 'voci-esterne-2027', label: 'Voci esterne' },
    ];

    return (
      <div className="space-y-4 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-slate-200 bg-white px-4 py-3">
          <div className="text-xs text-slate-600">
            <strong className="text-slate-900">Artt. 37 e 38, CCNL 28.10.2026</strong> · Utilizzo e riparto del Fondo risorse decentrate 2027 (personale non dirigente).
          </div>

          {/* Switch Fase operativa sempre visibile in cima alla pagina */}
          <div
            className="inline-flex rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-1"
            role="group"
            aria-label="Fase operativa della distribuzione 2027"
            data-testid="phase-switch-2027"
          >
            <button
              type="button"
              disabled={isReadOnly2027}
              onClick={() =>
                dispatch({
                  type: 'UPDATE_ANNUAL_DATA',
                  payload: { riparto2027: { ...annualData.riparto2027, phase: 'planning' } },
                })
              }
              className={`rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                activePhase2027 === 'planning'
                  ? 'bg-[#FDF2F4] text-[#C8102E] border border-[#C8102E]/30'
                  : 'text-slate-700 hover:bg-white border border-transparent'
              }`}
            >
              Fase 1 · Contrattazione (Stanziato)
            </button>
            <button
              type="button"
              disabled={isReadOnly2027}
              onClick={() =>
                dispatch({
                  type: 'UPDATE_ANNUAL_DATA',
                  payload: { riparto2027: { ...annualData.riparto2027, phase: 'distribution' } },
                })
              }
              className={`rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                activePhase2027 === 'distribution'
                  ? 'bg-[#FDF2F4] text-[#C8102E] border border-[#C8102E]/30'
                  : 'text-slate-700 hover:bg-white border border-transparent'
              }`}
            >
              Fase 2 · Distribuzione (Erogato e Risparmi)
            </button>
          </div>
        </div>

        {isReadOnly2027 && (
          <StatusAlert variant="warning" title={isClosed ? 'Annualità chiusa (sola lettura)' : 'Pratica in sola lettura'}>
            {awaitingConstitution2027
              ? 'Puoi consultare il riparto salvato. Il prospetto di costituzione 2027 non è stato avviato.'
              : 'I dati della distribuzione risorse non possono essere modificati.'}
          </StatusAlert>
        )}

        {/* Barra di navigazione rapida */}
        <nav
          aria-label="Navigazione rapida Distribuzione 2027"
          data-fund-sticky-chrome="true"
          className="sticky top-0 z-20 rounded-[8px] border border-slate-200 bg-white px-3 py-2"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
              Sezioni:
            </span>
            {navItems2027.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav2027(item.id);
                  focusArt23Source(item.id);
                }}
                className={`px-2.5 py-1 rounded-[6px] text-xs font-semibold transition-colors border ${
                  activeNav2027 === item.id
                    ? 'bg-[#FDF2F4] text-[#C8102E] border-[#C8102E]/40'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </nav>

        {/* Dashboard KPI superiore 2027 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" data-testid="distribution-2027-kpis">
          <div className="bg-white rounded-[8px] px-4 py-3 border border-slate-200 text-left">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Fondo 2027 utilizzabile</span>
            <span className="block text-xl font-bold text-slate-900 mt-1 fp-tabular">
              {uses2027.total == null ? 'Da acquisire' : formatCurrency(uses2027.total)}
            </span>
          </div>
          <div className="bg-white rounded-[8px] px-4 py-3 border border-slate-200 text-left">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Oneri fissi (F01–F06)</span>
            <span className="block text-xl font-bold text-slate-900 mt-1 fp-tabular">
              {uses2027.fixed == null ? 'Da acquisire' : formatCurrency(uses2027.fixed)}
            </span>
          </div>
          <div className="bg-white rounded-[8px] px-4 py-3 border border-slate-200 text-left">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Disponibile contrattazione</span>
            <span className="block text-xl font-bold text-slate-900 mt-1 fp-tabular">
              {uses2027.available == null ? 'Da acquisire' : formatCurrency(uses2027.available)}
            </span>
          </div>
          <div
            className={`rounded-[8px] px-4 py-3 border text-left ${
              freeBalanceEur != null && freeBalanceEur < 0
                ? 'bg-[#FEF2F2] border-[#FECACA]'
                : 'bg-white border-slate-200'
            }`}
          >
            <span
              className={`block text-[11px] font-semibold uppercase tracking-wider ${
                freeBalanceEur != null && freeBalanceEur < 0 ? 'text-[#991B1B]' : 'text-slate-500'
              }`}
            >
              {freeBalanceEur != null && freeBalanceEur < 0 ? 'Eccedenza proposta' : 'Saldo libero residuo'}
            </span>
            <span
              className={`mt-1 flex items-center gap-1.5 text-xl font-bold fp-tabular ${
                freeBalanceEur != null && freeBalanceEur < 0
                  ? 'text-[#991B1B]'
                  : freeBalanceEur === 0
                    ? 'text-emerald-700'
                    : 'text-slate-900'
              }`}
            >
              {freeBalanceEur != null && freeBalanceEur < 0 && (
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{freeBalanceEur == null ? 'Da acquisire' : formatCurrency(Math.abs(freeBalanceEur))}</span>
            </span>
          </div>
        </div>

        <Uses2027Section key={state.hydratedSnapshotKey + ':uses'} />

        <Allocation2027Section
          key={state.hydratedSnapshotKey + ':allocation'}
          legacyLabels={Object.fromEntries(distribuzioneFieldDefinitions.map(field => [field.key, field.description]))}
        />

        {!awaitingConstitution2027 && (
          <button type="button" className={fund2027LinkBtn} onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'ccdi2027')}>
            {isReadOnly2027 ? 'Consulta la contrattazione integrativa' : 'Prosegui alla contrattazione integrativa'}
          </button>
        )}
        {/* 6 · Voci esterne da NON distribuire nel Fondo ordinario (sostituisce il duplicato EQ) */}
        <section id="voci-esterne-2027" tabIndex={-1} className={fund2027Surface} data-testid="distribution-external-non-fund">
          <details>
            <summary className="cursor-pointer text-[15px] font-semibold text-slate-900">
              6 · Voci esterne da rilevare ma NON distribuire nel Fondo ordinario (Guida § 7 · Natura E)
            </summary>
            <p className="mt-2 text-xs text-slate-600">
              Queste poste gravano su capitoli distinti di bilancio o su fondi separati: sono riportate in sola lettura come raccordo informativo senza entrare nei totali del Fondo dipendenti.
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <div className={fund2027Panel + ' space-y-1.5 text-xs text-slate-800 fp-tabular'} data-testid="external-eq-readonly">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm text-slate-900">Fondo Elevate Qualificazioni (EQ)</strong>
                  <button
                    type="button"
                    className={fund2027LinkBtn}
                    onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'fondoEQ')}
                  >
                    Apri Fondo EQ
                  </button>
                </div>
                <p>
                  Risorse complessive EQ: <strong>{formatCurrency(eqAnalysis2027.netTotal)}</strong> · Posizione:{' '}
                  <strong>{formatCurrency(eqAnalysis2027.posizione)}</strong> · Risultato:{' '}
                  <strong>{formatCurrency(eqAnalysis2027.risultato)}</strong> (quota risultato {(eqAnalysis2027.resultPercentage ?? 0).toFixed(2)}%).
                </p>
              </div>

              <div className={fund2027Panel + ' space-y-1.5 text-xs text-slate-800 fp-tabular'} data-testid="external-overtime-readonly">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm text-slate-900">Fondo Lavoro Straordinario 2027</strong>
                  <button
                    type="button"
                    className={fund2027LinkBtn}
                    onClick={() => {
                      if (state.hydratedSnapshotKey) {
                        returnToArt23(state.hydratedSnapshotKey, 'risorse2027-straordinario');
                      }
                      void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti');
                    }}
                  >
                    Apri Straordinario 2027
                  </button>
                </div>
                <p>
                  Stanziamento complessivo straordinario: <strong>{formatCurrency(overtime2027.total)}</strong> · Rilevante art. 23:{' '}
                  <strong>{formatCurrency(overtime2027.subject)}</strong>.
                </p>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto rounded-[8px] border border-slate-200 bg-white">
              <table className="w-full text-left text-[13px]">
                <thead className={fund2027TableHead}>
                  <tr>
                    <th className="p-2.5 font-semibold">Voce esterna</th>
                    <th className="p-2.5 font-semibold">Fonte</th>
                    <th className="p-2.5 font-semibold">Motivo di separazione</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {externalNonFundItems2027.map(item => (
                    <tr key={item.item}>
                      <td className="p-2.5 font-medium text-slate-900">{item.item}</td>
                      <td className="p-2.5">{item.reference}</td>
                      <td className="p-2.5">{item.rule}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>

        <div className="fixed bottom-0 left-0 lg:left-[240px] right-0 px-4 py-3 bg-white border-t border-slate-200 z-20">
          <div className="max-w-[1160px] mx-auto flex flex-wrap justify-between items-center gap-x-4 text-[13.5px] fp-tabular">
            <span className="font-medium text-slate-700">
              Disponibile contrattazione: <strong className="text-slate-900">{uses2027.available == null ? 'Da acquisire' : formatCurrency(uses2027.available)}</strong>
            </span>
            <span className="font-bold text-[#C8102E] text-sm">
              Proposto su utilizzi: {formatCurrency(allocation2027.proposal.reconciled / 100)}
            </span>
          </div>
        </div>
      </div>
    );
  }
  if (!calculationResult || !normativeData || calculationResult.compliance?.art23c2?.status === 'STALE') {
    return (
      <div className="space-y-6">
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">Distribuzione delle Risorse</h2>
        <Card title="Dati non disponibili">
          <p className="text-sm text-slate-600 mb-4">
            Per poter distribuire le risorse, è necessario prima eseguire il calcolo generale del fondo.
          </p>
          <FundCalculationPrompt normativeReady={!!normativeData} />
        </Card>
      </div>
    );
  }

  const importoRimanente = balances.residual;
  const isOverAllocated = importoRimanente !== null && importoRimanente < 0;
  const isFullyAllocated = importoRimanente === 0;




  return (
    <div className="space-y-6 pb-20">
      <h2 className="text-lg font-bold text-slate-900 tracking-tight">Distribuzione delle Risorse del Fondo</h2>

      {isDraftBudget && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-[8px] text-amber-900 text-[13px]" role="status">
          <strong>{fundBudget.canonicalStatus === 'INVALID' ? 'Rettificare i dati di costituzione del Fondo.' : 'Risorse del Fondo non ancora determinate.'}</strong>{' '}
          {fundBudget.basis.mode === 'VERIFIED_DRAFT'
            ? <>Subtotale verificato: <span className="fp-tabular">{budgetMoney(fundBudget.verifiedFundSubtotal)}</span>. Base di simulazione BOZZA: disponibilità, residui e performance sono provvisori e non attestano la costituzione del Fondo.</>
            : 'Completare la costituzione del Fondo per determinare le disponibilità, le somme residue e le risorse destinate alla performance.'}
        </div>
      )}

      {isClosed && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-[8px] text-amber-900 text-[13px] font-medium">
          Annualità Chiusa (Sola Lettura): I dati della distribuzione risorse non possono essere modificati.
        </div>
      )}

      {/* Sticky KPI Dashboard */}
      <div className="sticky top-0 z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3.5 bg-white border-b border-slate-200 mb-6">
        <div className="flex flex-col gap-3 max-w-7xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">

            {/* Totale da Distribuire */}
            <div className="bg-[#F8F9FA] rounded-[8px] p-3.5 border border-slate-200 flex flex-col">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Totale da Distribuire</span>
              <span className="text-xl font-bold text-slate-900 fp-tabular">{budgetMoney(fundBudget.authoritativeFundTotal)}</span>
              <span className="text-[11px] text-slate-500 mt-auto pt-1.5">Totale del Fondo del personale dipendente</span>
            </div>

            {/* Disponibile Contrattazione */}
            <div className="bg-[#F8F9FA] rounded-[8px] p-3.5 border border-slate-200 flex flex-col">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Disponibile Contrattazione{budgetQualification}</span>
              <span className="text-xl font-bold text-slate-900 fp-tabular">{budgetMoney(importoDisponibileContrattazione)}</span>
              <span className="text-[11px] text-slate-500 mt-auto pt-1.5">{isDraftBudget ? 'Base di simulazione - Utilizzi stabili' : 'Totale - Parte Stabile'}</span>
            </div>

            {/* Totale Allocato */}
            <div className={`rounded-[8px] p-3.5 border flex flex-col ${isOverAllocated ? 'bg-[#FEF2F2] border-[#FECACA]' : 'bg-[#F8F9FA] border-slate-200'}`}>
              <span className={`text-[11px] font-semibold uppercase tracking-wider mb-1 ${isOverAllocated ? 'text-[#991B1B]' : 'text-slate-500'}`}>Totale Allocato{budgetQualification}</span>
              <span className={`text-xl font-bold fp-tabular ${isOverAllocated ? 'text-[#991B1B]' : 'text-slate-900'}`}>{formatCurrency(totaleAllocato)}</span>
              <span className={`text-[11px] mt-auto pt-1.5 ${isOverAllocated ? 'text-[#991B1B]' : 'text-slate-500'}`}>Somma degli utilizzi</span>
            </div>

            {/* Rimanenza */}
            <div className={`rounded-[8px] p-3.5 border flex flex-col ${isOverAllocated ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]' : isFullyAllocated ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-[#F8F9FA] border-slate-200 text-slate-900'}`}>
              <span className={`text-[11px] font-semibold uppercase tracking-wider mb-1 ${isOverAllocated ? 'text-[#991B1B]' : isFullyAllocated ? 'text-emerald-800' : 'text-slate-500'}`}>Rimanenza{budgetQualification}</span>
              <span className={`text-xl font-bold fp-tabular ${isOverAllocated ? 'text-[#991B1B]' : isFullyAllocated ? 'text-emerald-800' : 'text-slate-900'}`}>{budgetMoney(importoRimanente)}</span>
              <span className={`text-[11px] mt-auto pt-1.5 ${isOverAllocated ? 'text-[#991B1B]' : isFullyAllocated ? 'text-emerald-700' : 'text-slate-500'}`}>{isDraftBudget ? 'Margine di simulazione' : 'Margine disponibile'}</span>
            </div>

          </div>

          {/* Progress Bar */}
          {fundBudget.basis.amount !== null && <div className="w-full bg-slate-100 rounded-[6px] h-2 mt-1 overflow-hidden flex">
            <div
              className={`h-2 transition-all duration-300 ease-out ${isOverAllocated ? 'bg-[#991B1B]' : isFullyAllocated ? 'bg-emerald-600' : 'bg-[#C8102E]'}`}
              style={{ width: `${Math.min(100, Math.max(0, (totaleAllocato / (fundBudget.basis.amount || 1)) * 100))}%` }}
            ></div>
            {isOverAllocated && (
              <div
                className="h-2 bg-red-300"
                style={{ width: `${Math.min(100, ((Math.abs(importoRimanente!)) / (fundBudget.basis.amount || 1)) * 100)}%` }}
              ></div>
            )}
          </div>}
          {importoRimanente !== null && importoRimanente < -0.005 && (
            <div className="flex items-center gap-2 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[#991B1B] text-[13px] font-medium mt-1">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#991B1B]" strokeWidth={1.75} />
              {isDraftBudget ? 'Attenzione: l’importo allocato supera la base di simulazione BOZZA!' : 'Attenzione: L\'importo allocato supera le risorse disponibili del Fondo!'}
            </div>
          )}
        </div>
      </div>

      {isPersonnelMissing && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-[8px] text-amber-900 text-[13px]" data-testid="distribution-personnel-missing">
          Personale in servizio mancante. Inserire il dato per determinare l'applicabilità e la maggiorazione Art.48.
          Le allocazioni già inserite restano invariate.
        </div>
      )}

      {!isClosed && (
        <Card title={proposal.mode === 'VERIFIED_DRAFT' ? 'Proposta di riparto performance — simulazione BOZZA' : 'Proposta di riparto performance'}>
          <div data-testid="distribution-proposal">
            <p className="text-sm text-gray-600 mb-4">
              La proposta non modifica gli stanziamenti. Applicarla sostituisce le quote performance con gli importi suggeriti.
              {proposal.mode === 'VERIFIED_DRAFT' && ' È una simulazione: non attesta la costituzione definitiva del Fondo.'}
            </p>
            {proposal.status === 'AVAILABLE' ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  <DisplayField label="Proposta performance individuale" value={formatCurrency(proposal.individuale)} />
                  <DisplayField label="Proposta performance organizzativa" value={formatCurrency(proposal.organizzativa)} />
                  <DisplayField label="Proposta maggiorazione" value={budgetMoney(proposal.maggiorazione)}
                    info={proposal.maggiorazione === null ? 'Personale mancante: la quota già inserita viene conservata.' : undefined} />
                </div>
                <Button onClick={handleApplyProposal} disabled={proposalBlocked}>Applica la proposta di riparto</Button>
                {hasBlockingIssues && <p className="mt-2 text-sm text-amber-900">Risolvere le criticità bloccanti nelle verifiche prima di applicare la proposta.</p>}
              </>
            ) : <p className="text-sm text-gray-600">Proposta non disponibile: {proposal.reason === 'MISSING_BUDGET' ? 'completare la costituzione del Fondo.' : 'verificare gli importi e i criteri inseriti.'}</p>}
          </div>
        </Card>
      )}

      <Card title="Criteri di Distribuzione Performance" isCollapsible defaultCollapsed={false} className="mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
          <Checkbox
            id="isConsuntivoMode"
            label="Modalità consuntivo?"
            checked={!!distribuzioneRisorseData.criteri_isConsuntivoMode}
            onChange={(e) => {
              handleConsuntivoChange(e.target.checked);
            }}
            disabled={isClosed}
            containerClassName="md:col-span-2"
            data-testid="consuntivo-toggle"
          />
          <Input
            label="% Performance Individuale"
            type="number"
            id="criteri_percPerfIndividuale"
            value={distribuzioneRisorseData.criteri_percPerfIndividuale ?? ''}
            onChange={handlePerfPercChange}
            disabled={isClosed}
            inputInfo={`% Performance Organizzativa: ${100 - (distribuzioneRisorseData.criteri_percPerfIndividuale || 0)}% `}
            min="0" max="100" step="1"
          />
          <DisplayField
            label={`Budget Base Performance (calcolato)${budgetQualification}`}
            value={budgetMoney(importoDisponibileContrattazione === null ? null : Math.max(0, importoDisponibileContrattazione - otherVariableUtilizations))}
            info="Disponibile per Contrattazione - Altri utilizzi variabili"
          />
          <Input
            label="% Maggiorazione Premio"
            type="number"
            id="criteri_percMaggiorazionePremio"
            value={isPersonnelMissing ? (distribuzioneRisorseData.criteri_percMaggiorazionePremio ?? '') : !isArt48Applicable ? 0 : (distribuzioneRisorseData.criteri_percMaggiorazionePremio ?? '')}
            onChange={(e) => {
              handleChange('criteri_percMaggiorazionePremio', e.target.value === '' ? undefined : parseFloat(e.target.value));
            }}
            min="0"
            max="100"
            step="1"
            disabled={isClosed || !isArt48Applicable}
            inputInfo={isPersonnelMissing ? "Personale mancante: applicabilità Art.48 non determinabile" : !isArt48Applicable ? "Non applicabile per enti con dipendenti ≤ 5" : `Il valore non può essere inferiore al ${minMaggiorazione}% del valore medio pro capite.`}
            warning={isArt48Applicable && minMaggiorazione !== null && (distribuzioneRisorseData.criteri_percMaggiorazionePremio ?? 0) < minMaggiorazione ? `Valore inferiore al minimo contrattuale del ${minMaggiorazione}%.` : undefined}
          />
          <Input
            label="% Dipendenti con Bonus Maggiorazione"
            type="number"
            id="criteri_percDipendentiBonus"
            value={isPersonnelMissing ? (distribuzioneRisorseData.criteri_percDipendentiBonus ?? '') : !isArt48Applicable ? 0 : (distribuzioneRisorseData.criteri_percDipendentiBonus ?? '')}
            onChange={(e) => {
              handleChange('criteri_percDipendentiBonus', e.target.value === '' ? undefined : parseFloat(e.target.value));
            }}
            disabled={isClosed || !isArt48Applicable}
            min="0" max="100" step="1"
            inputInfo={isPersonnelMissing ? "Personale mancante: numero beneficiari non determinabile" : !isArt48Applicable ? "Non applicabile" : `${numDipendentiBonus} su ${numeroDipendenti} dipendenti`}
          />
          <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-gray-100">
            <Checkbox
              id="art48_applicaObiettiviEnte"
              label="Obiettivi di ente collegati alla performance (Art. 48 c.4)"
              checked={distribuzioneRisorseData.art48_applicaObiettiviEnte || false}
              onChange={(e) => handleChange('art48_applicaObiettiviEnte', e.target.checked)}
              disabled={isClosed || !isArt48Applicable}
            />
          </div>
          <div className="md:col-span-2 mt-2">
            <DisplayField
              label={`Maggiorazione pro-capite premio individuale (calcolato)${budgetQualification}`}
              value={budgetMoney(maggiorazioneProCapite)}
              info={isPersonnelMissing ? "Personale mancante: maggiorazione non determinabile" : !isArt48Applicable ? "Non applicabile" : "((Disponibile contrattazione * % Perf. Ind.) / N° Dipendenti) * % Maggiorazione"}
            />
          </div>
        </div>
      </Card>

      {Object.entries(sections).map(([sectionKey, fields]) => {
        const sectionName = sectionKey === 'stabili' ? 'Utilizzi Parte Stabile' : 
                           sectionKey === 'variabili' ? 'Utilizzi Parte Variabile' : 
                           sectionKey;
        return (
          <Card key={sectionKey} title={sectionName + budgetQualification} isCollapsible defaultCollapsed={sectionKey === 'variabili'}>
          {(fields as any[]).map((def: any) => {
            const value = (distribuzioneRisorseData as any)[def.key];

            const isAutoCalculated = def.key === 'u_diffProgressioniStoriche' || def.key === 'u_indennitaComparto';

            if (def.key.startsWith('u_')) {
              if (['u_incrIndennitaEducatori', 'u_incrIndennitaScolastico', 'u_indennitaEx8QF'].includes(def.key)) {
                return (
                  <VariableFundingItem
                    key={String(def.key)}
                    id={def.key}
                    description={def.description}
                    value={value as RisorsaVariabileDetail | undefined}
                    onChange={handleVariableChange}
                    fallbackBase={importoDisponibileContrattazione === null ? undefined : importoDisponibileContrattazione > 0 ? importoDisponibileContrattazione : 1}
                    disableSavingsAndBudgetFields={isPreventivoMode}
                    disabled={isClosed}
                    titoloGuida={def.titoloGuida}
                    descrizioneFunzionale={def.descrizioneFunzionale}
                    quandoSiUsa={def.quandoSiUsa}
                    fonteDato={def.fonteDato}
                    effettoLimiti={def.effettoLimiti}
                    erroriFrequenti={def.erroriFrequenti}
                    tipoDato={def.tipoDato}
                    livelloAttenzione={def.livelloAttenzione}
                  />
                );
              } else {
                return (
                  <SimpleFundingItem<DistribuzioneRisorseData>
                    key={String(def.key)}
                    id={def.key}
                    description={def.description}
                    value={value as number | undefined}
                    onChange={(field, val) => handleChange(field as keyof DistribuzioneRisorseData, val as number)}
                    riferimentoNormativo={def.riferimento}
                    disabled={isClosed || isAutoCalculated}
                    inputInfo={isAutoCalculated ? "Valore calcolato automaticamente dalla pagina Personale in Servizio" : undefined}
                    titoloGuida={def.titoloGuida}
                    descrizioneFunzionale={def.descrizioneFunzionale}
                    quandoSiUsa={def.quandoSiUsa}
                    fonteDato={def.fonteDato}
                    effettoLimiti={def.effettoLimiti}
                    erroriFrequenti={def.erroriFrequenti}
                    tipoDato={def.tipoDato}
                    livelloAttenzione={def.livelloAttenzione}
                  />
                );
              }
            } else if (def.key.startsWith('p_')) {
              const isPerformanceField = def.key === 'p_performanceIndividuale' || def.key === 'p_performanceOrganizzativa' || def.key === 'p_maggiorazionePerformanceIndividuale';

              const itemStanziate = (value as RisorsaVariabileDetail | undefined)?.stanziate || 0;
              const otherItemsSum = Math.max(0, utilizziParteVariabile - itemStanziate);

              return (
                <VariableFundingItem
                  key={String(def.key)}
                  id={def.key}
                  description={def.description}
                  value={value as RisorsaVariabileDetail | undefined}
                  onChange={handleVariableChange}
                  riferimentoNormativo={def.riferimento}
                  showPercentage={true}
                  disabled={isClosed}
                  disableStanziateOnly={isPerformanceField}
                  budgetBaseForPercentage={fundBudget.basis.amount === null ? undefined : budgetBaseForVariabilePercentuale}
                  otherItemsSum={otherItemsSum}
                  fallbackBase={importoDisponibileContrattazione === null ? undefined : importoDisponibileContrattazione > 0 ? importoDisponibileContrattazione : 1}
                  disableSavingsAndBudgetFields={isPreventivoMode}
                  titoloGuida={def.titoloGuida}
                  descrizioneFunzionale={def.descrizioneFunzionale}
                  quandoSiUsa={def.quandoSiUsa}
                  fonteDato={def.fonteDato}
                  effettoLimiti={def.effettoLimiti}
                  erroriFrequenti={def.erroriFrequenti}
                  tipoDato={isPerformanceField ? 'suggerito' : def.tipoDato}
                  livelloAttenzione={def.livelloAttenzione}
                />
              );
            }
            return null;
          })}
        </Card>
        );
      })}

      {eqAllocation}


      <div className="mt-10 flex justify-end">
        <Button
          variant="primary"
          size="lg"
          disabled={isClosed}
          onClick={async () => {
            if (isClosed) return;
            const res = await saveState();
            if (res && !res.success) {
              alert(res.error || 'Errore durante il salvataggio.');
              return;
            }
            alert('Distribuzione salvata correttamente nel database.');
          }}
        >
          {isClosed ? 'Annualità Chiusa' : 'Salva Distribuzione'}
        </Button>
      </div>
    </div>
  );
};
