import React, { useId } from 'react';
import { X } from 'lucide-react';
import { ModalSurface } from './Modal';

interface SlideOverDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  width?: 'md' | 'lg' | 'xl';
  closeDisabled?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
  'data-testid'?: string;
}

const WIDTH_CLASS: Record<NonNullable<SlideOverDrawerProps['width']>, string> = {
  md: 'max-w-[540px]',
  lg: 'max-w-[680px]',
  xl: 'max-w-[820px]',
};

export const SlideOverDrawer: React.FC<SlideOverDrawerProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  width = 'lg',
  closeDisabled = false,
  footer,
  children,
  'data-testid': testId,
}) => {
  const titleId = useId();
  if (!isOpen) return null;

  return (
    <ModalSurface
      onClose={onClose}
      closeDisabled={closeDisabled}
      aria-labelledby={titleId}
      className="z-50 overflow-hidden"
    >
      <div className="fixed inset-0 flex justify-end">
        <div
          className="fixed inset-0 bg-slate-900/35 transition-opacity"
          aria-hidden="true"
          onClick={() => {
            if (!closeDisabled) onClose();
          }}
        />
        <section
          data-testid={testId}
          aria-labelledby={titleId}
          className={`relative z-10 flex h-full w-full ${WIDTH_CLASS[width]} flex-col border-l border-slate-200 bg-white text-slate-900 rounded-l-[8px]`}
        >
          <header className="flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4">
            <div className="min-w-0">
              <h2 id={titleId} className="text-base font-semibold text-slate-900 leading-snug">
                {title}
              </h2>
              {subtitle && (
                <p className="mt-0.5 text-[12.5px] text-slate-600 truncate">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              disabled={closeDisabled}
              onClick={onClose}
              aria-label="Chiudi pannello"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800 disabled:opacity-50"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </header>

          <div className="flex-1 overflow-y-auto p-5 text-[13.5px]">
            {children}
          </div>

          {footer && (
            <footer className="border-t border-slate-200 bg-[#F8F9FA] px-5 py-3 flex flex-wrap items-center justify-end gap-2">
              {footer}
            </footer>
          )}
        </section>
      </div>
    </ModalSurface>
  );
};
