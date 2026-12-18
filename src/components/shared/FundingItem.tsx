import React from 'react';
import { Input } from './Input';
import { NormativaPopover } from './NormativaPopover';

interface FundingItemProps<T> {
  id: keyof T;
  description: string | React.ReactNode;
  value?: number;
  isSubtractor?: boolean;
  onChange: (field: keyof T, value?: number) => void;
  riferimentoNormativo?: string;
  disabled?: boolean;
  inputInfo?: string | React.ReactNode;
  isPercentage?: boolean;
  applicability?: string;
  titoloGuida?: string;
  descrizioneFunzionale?: string;
  quandoSiUsa?: string;
  fonteDato?: string;
  effettoLimiti?: string;
  erroriFrequenti?: string;
  normativeReferenceShort?: string;
  normativeReferenceFull?: string;
  helpText?: string;
  operationalWarning?: string;
  tipoDato?: 'manuale' | 'automatico' | 'suggerito';
  livelloAttenzione?: 'info' | 'warning' | 'critical';
}

const FundingItemComponent = <T extends Record<string, any>>(props: FundingItemProps<T>) => {
  const instanceId = React.useId();
  const {
    id,
    description,
    value,
    isSubtractor = false,
    onChange,
    riferimentoNormativo,
    disabled = false,
    inputInfo,
    isPercentage = false,
    applicability,
    titoloGuida,
    descrizioneFunzionale,
    quandoSiUsa,
    fonteDato,
    effettoLimiti,
    erroriFrequenti,
    normativeReferenceShort,
    normativeReferenceFull,
    helpText,
    operationalWarning,
    tipoDato,
    livelloAttenzione,
  } = props;

  const handleChangeEvent = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
    onChange(id, val);
  };

  return (
    <div className={`grid grid-cols-12 gap-x-4 gap-y-2 py-3.5 border-b border-slate-200 last:border-b-0 items-start transition-colors hover:bg-[#F8F9FA] ${disabled ? 'opacity-60 bg-slate-50' : ''}`}>
      <div className="col-span-12 md:col-span-8 flex flex-col justify-center h-full">
        <label id={`${instanceId}-label`} htmlFor={`${instanceId}-input`} className={`block text-sm text-slate-900 ${disabled ? 'cursor-not-allowed' : ''}`}>
          {description}
          {isSubtractor && <span className="text-xs text-[#991B1B] font-medium ml-1">(da sottrarre)</span>}
        </label>
          <NormativaPopover 
            contextLabelId={`${instanceId}-label`}
            applicability={applicability}
            titoloGuida={titoloGuida}
            descrizioneFunzionale={descrizioneFunzionale}
            quandoSiUsa={quandoSiUsa}
            fonteDato={fonteDato}
            effettoLimiti={effettoLimiti}
            erroriFrequenti={erroriFrequenti}
            normativeReferenceShort={normativeReferenceShort}
            normativeReferenceFull={normativeReferenceFull}
            helpText={helpText}
            operationalWarning={operationalWarning}
            tipoDato={tipoDato}
            livelloAttenzione={livelloAttenzione}
          />
        {riferimentoNormativo && <p id={`${instanceId}-norma`} className="text-xs text-slate-500 mt-0.5">{riferimentoNormativo}</p>}
      </div>
      <div className="col-span-12 md:col-span-4">
        <div className="relative">
          <Input
            type="number"
            id={`${instanceId}-input`}
            name={id as string}
            value={value ?? ''}
            onChange={handleChangeEvent}
            placeholder="0.00"
            step={isPercentage ? "0.01" : "0.01"}
            inputClassName={`text-right w-full h-10 p-2.5 fp-tabular ${isPercentage ? 'pr-8' : ''} ${disabled ? 'bg-slate-100' : 'bg-white'}`}
            containerClassName="mb-0"
            aria-labelledby={`${instanceId}-label`}
            aria-describedby={[isPercentage ? `${instanceId}-unit` : undefined, inputInfo ? `${instanceId}-info` : undefined, riferimentoNormativo ? `${instanceId}-norma` : undefined].filter(Boolean).join(' ') || undefined}
            disabled={disabled}
          />
          {isPercentage && <><span aria-hidden="true" className="absolute inset-y-0 right-0 pr-3 flex items-center text-sm text-slate-500 pointer-events-none">%</span><span id={`${instanceId}-unit`} className="sr-only">Valore in percentuale.</span></>}
        </div>
        {inputInfo && <div id={`${instanceId}-info`} className="text-xs text-slate-500 mt-1">{inputInfo}</div>}
      </div>
    </div>
  );
}

export const FundingItem = React.memo(FundingItemComponent) as typeof FundingItemComponent;
