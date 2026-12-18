// components/shared/Checkbox.tsx
import React from 'react';

interface CheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string | React.ReactNode;
  containerClassName?: string;
  labelClassName?: string;
  inputClassName?: string;
}

export const Checkbox: React.FC<CheckboxProps> = ({
  label,
  id,
  containerClassName = '',
  labelClassName = '',
  inputClassName = '',
  ...props
}) => {
  return (
    <div className={`flex items-center ${containerClassName}`}>
      <input
        type="checkbox"
        id={id}
        className={`form-checkbox h-4 w-4 rounded-[4px] border-slate-300 text-[#C8102E] focus:ring-[#C8102E]/30 disabled:opacity-50 disabled:cursor-not-allowed ${inputClassName}`}
        {...props}
      />
      <label htmlFor={id} className={`ml-2.5 block text-sm font-medium text-slate-800 ${labelClassName}`}>
        {label}
      </label>
    </div>
  );
};
