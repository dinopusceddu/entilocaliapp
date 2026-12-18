// components/shared/Button.tsx
import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'ghost' | 'link';
  size?: 'sm' | 'md' | 'lg';
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = React.memo(({
  children,
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  className = '',
  isLoading = false,
  disabled,
  ...props
}) => {
  const baseStyle = 'font-semibold rounded-[6px] focus:outline-none focus:ring-2 focus:ring-offset-1 transition-colors duration-150 inline-flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed';

  const variantStyles = {
    primary: 'bg-[#C8102E] hover:bg-[#9E0B22] text-white focus:ring-[#C8102E]/40',
    secondary: 'bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 focus:ring-slate-300',
    danger: 'bg-[#991B1B] hover:bg-[#7F1D1D] text-white focus:ring-[#991B1B]/40',
    success: 'bg-emerald-700 hover:bg-emerald-800 text-white focus:ring-emerald-600/40',
    ghost: 'bg-transparent hover:bg-[#FDF2F4] text-[#C8102E] focus:ring-[#C8102E]/30',
    link: 'bg-transparent hover:underline text-[#C8102E] hover:text-[#9E0B22] p-0 h-auto focus:ring-0',
  };

  const sizeStyles = {
    sm: 'px-3 py-1.5 text-xs h-8',
    md: 'px-4 py-2 text-sm h-9',
    lg: 'px-5 py-2.5 text-sm h-11',
  };

  return (
    <button
      type="button"
      className={`${baseStyle} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && (
        <svg 
            className={`animate-spin h-4 w-4 ${variant === 'primary' || variant === 'danger' || variant === 'success' ? 'text-white' : 'text-slate-700'}`} 
            xmlns="http://www.w3.org/2000/svg" 
            fill="none" 
            viewBox="0 0 24 24"
        >
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      )}
      {leftIcon && !isLoading && <span className="mr-2">{leftIcon}</span>}
      {!isLoading && children}
      {rightIcon && !isLoading && <span className="ml-2">{rightIcon}</span>}
    </button>
  );
});