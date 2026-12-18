// src/components/shared/Alert.tsx
import React from 'react';
import { Info, CheckCircle2, AlertTriangle, AlertCircle } from 'lucide-react';

interface AlertProps {
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string | React.ReactNode;
  className?: string;
}

const typeStyles = {
  info: {
    container: 'bg-slate-50 border-slate-300',
    title: 'text-slate-900',
    message: 'text-slate-700',
    icon: Info,
    iconColor: 'text-slate-600',
  },
  success: {
    container: 'bg-emerald-50 border-emerald-200',
    title: 'text-emerald-900',
    message: 'text-emerald-800',
    icon: CheckCircle2,
    iconColor: 'text-emerald-700',
  },
  warning: {
    container: 'bg-amber-50 border-amber-200',
    title: 'text-amber-900',
    message: 'text-amber-800',
    icon: AlertTriangle,
    iconColor: 'text-amber-700',
  },
  error: {
    container: 'bg-[#FEF2F2] border-[#FECACA]',
    title: 'text-[#991B1B]',
    message: 'text-[#991B1B]',
    icon: AlertCircle,
    iconColor: 'text-[#991B1B]',
  },
};

export const Alert: React.FC<AlertProps> = ({ type, title, message, className = '' }) => {
  const styles = typeStyles[type];
  const Icon = styles.icon;

  return (
    <div className={`p-4 border rounded-[8px] ${styles.container} ${className}`} role="alert">
      <div className="flex items-start gap-3">
        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${styles.iconColor}`} aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-semibold ${styles.title}`}>{title}</p>
          <div className={`text-sm mt-0.5 ${styles.message}`}>{message}</div>
        </div>
      </div>
    </div>
  );
};
