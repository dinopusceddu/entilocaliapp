// components/shared/Select.tsx
import React from 'react';
import { AlertCircle, ChevronDown } from 'lucide-react';

interface SelectOption {
  value: string | number;
  label: string;
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: SelectOption[];
  containerClassName?: string;
  labelClassName?: string;
  selectClassName?: string;
  placeholder?: string;
}

const CustomChevronIcon = () => (
  <div
    className="text-slate-400 flex items-center justify-center pr-3 pointer-events-none"
    aria-hidden="true"
  >
    <ChevronDown className="w-4 h-4" />
  </div>
);


export const Select: React.FC<SelectProps> = React.memo(({
  label,
  id,
  error,
  options,
  containerClassName = '',
  labelClassName = '',
  selectClassName = '',
  placeholder,
  style,
  ...props
}) => {
  const baseSelectClass = `block w-full min-w-0 flex-1 appearance-none [background-image:none] overflow-hidden rounded-[6px] text-slate-900 border border-slate-300 bg-white h-10 placeholder:text-slate-400 pl-3 pr-9 py-2 text-sm font-normal leading-normal transition-colors focus:border-[#C8102E] focus:ring-2 focus:ring-[#C8102E]/15 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed`;

  return (
    <div className={`mb-4 ${containerClassName}`}>
      {label && (
        <label htmlFor={id} className={`block text-xs font-medium text-slate-700 pb-1.5 ${labelClassName}`}>
          {label}
        </label>
      )}
      <div className="relative flex w-full flex-1 items-stretch rounded-[6px] bg-white">
        <select
          id={id}
          className={`${baseSelectClass} ${error ? 'border-[#FECACA] ring-2 ring-[#991B1B]/20 bg-[#FEF2F2] text-[#991B1B] focus:border-[#991B1B]' : ''} ${selectClassName}`}
          style={{
            WebkitAppearance: 'none',
            MozAppearance: 'none',
            appearance: 'none',
            backgroundImage: 'none',
            ...style,
          }}
          {...props}
        >
          {placeholder && <option value="" disabled={props.value !== ""} hidden={props.value !== ""}>{placeholder}</option>}
          {options.map(option => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <div className="absolute inset-y-0 right-0 flex items-center pointer-events-none">
          <CustomChevronIcon />
        </div>
      </div>
      {error && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#991B1B]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
});