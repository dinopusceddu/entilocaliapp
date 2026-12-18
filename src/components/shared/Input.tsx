// components/shared/Input.tsx
import React from 'react';
import { AlertCircle } from 'lucide-react';
import { MonetaryInput } from './MonetaryInput';
import { monetaryPolicyForControl } from '../../domain/monetaryBoundary';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  monetaryPath?: string;
  label?: string;
  error?: string;
  warning?: string;
  containerClassName?: string;
  labelClassName?: string;
  inputClassName?: string;
  inputContainerClassName?: string; // For wrapper around input and potential icons
  inputInfo?: string | React.ReactNode;
}

export const Input: React.FC<InputProps> = React.memo(({
  label,
  id: suppliedId,
  error,
  warning,
  type = 'text',
  containerClassName = '',
  labelClassName = '',
  inputClassName = '',
  inputContainerClassName = '',
  inputInfo,
  monetaryPath,
  ...props
}) => {
  const generatedId = React.useId();
  const id = suppliedId ?? generatedId;
  const Control = type === 'number' && (monetaryPath || monetaryPolicyForControl(props.name ?? id)) ? MonetaryInput : 'input';
  const baseInputClass = `form-input flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-[6px] text-slate-900 border border-slate-300 bg-white h-10 placeholder:text-slate-400 px-3 py-2 text-sm font-normal leading-normal transition-colors focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 focus:outline-none read-only:bg-slate-100 read-only:text-slate-600 read-only:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed ${type === 'number' ? 'fp-tabular' : ''}`;

  const errorClass = 'border-[#FECACA] ring-2 ring-[#991B1B]/20 bg-[#FEF2F2] text-[#991B1B] focus:border-[#991B1B] focus:ring-[#991B1B]/25';
  const warningClass = 'border-amber-300 ring-1 ring-amber-400 bg-amber-50/40 focus:border-amber-500 focus:ring-amber-400/25';

  const validationClass = error ? errorClass : warning ? warningClass : '';

  const describedByIds = [
    props['aria-describedby'],
    inputInfo && id ? `${id}-info` : undefined,
    error && id ? `${id}-error` : undefined,
    !error && warning && id ? `${id}-warning` : undefined,
  ].filter(Boolean).join(' ');


  return (
    <div className={`mb-4 ${containerClassName}`}>
      {label && (
        <label htmlFor={id} className={`block text-xs font-medium text-slate-700 pb-1.5 ${labelClassName}`}>
          {label}
        </label>
      )}
      <div className={`relative ${inputContainerClassName}`}>
        <Control
          {...(Control === MonetaryInput ? { monetaryPath } : {})}
          type={type}
          id={id}
          className={`${baseInputClass} ${validationClass} ${inputClassName}`}
          {...props}
          aria-invalid={!!error || (props['aria-invalid'] ?? false)}
          aria-describedby={describedByIds || undefined}
        />
      </div>
      {inputInfo && id && <p id={`${id}-info`} className="mt-1 text-xs text-slate-500">{inputInfo}</p>}
      {error && id && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#991B1B]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      {!error && warning && id && <p id={`${id}-warning`} className="mt-1 text-xs text-amber-800">{warning}</p>}
    </div>
  );
});
