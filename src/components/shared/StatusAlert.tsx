import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, type LucideIcon } from 'lucide-react';

export type StatusAlertVariant = 'error' | 'warning' | 'success' | 'info';

interface StatusAlertProps {
  variant: StatusAlertVariant;
  title?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  role?: 'alert' | 'status';
  'data-testid'?: string;
}

const VARIANT_STYLES: Record<
  StatusAlertVariant,
  { container: string; iconClass: string; Icon: LucideIcon }
> = {
  error: {
    container: 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]',
    iconClass: 'text-[#991B1B]',
    Icon: AlertCircle,
  },
  warning: {
    container: 'border-amber-200 bg-amber-50 text-amber-900',
    iconClass: 'text-amber-700',
    Icon: AlertTriangle,
  },
  success: {
    container: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    iconClass: 'text-emerald-700',
    Icon: CheckCircle2,
  },
  info: {
    container: 'border-slate-200 bg-[#F8F9FA] text-slate-800',
    iconClass: 'text-slate-600',
    Icon: Info,
  },
};

export const StatusAlert: React.FC<StatusAlertProps> = ({
  variant,
  title,
  children,
  className = '',
  role,
  'data-testid': testId,
}) => {
  const spec = VARIANT_STYLES[variant];
  const Icon = spec.Icon;
  const resolvedRole = role ?? (variant === 'error' ? 'alert' : 'status');

  return (
    <div
      role={resolvedRole}
      data-testid={testId}
      className={`rounded-[8px] border p-3.5 text-[13px] leading-relaxed flex items-start gap-2.5 ${spec.container} ${className}`}
    >
      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${spec.iconClass}`} aria-hidden={true} />
      <div className="min-w-0 flex-1 space-y-1">
        {title && <div className="font-semibold">{title}</div>}
        <div>{children}</div>
      </div>
    </div>
  );
};
