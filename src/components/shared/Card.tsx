// components/shared/Card.tsx
import React, { useState } from 'react';

interface CardProps {
  title?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  titleClassName?: string;
  footer?: React.ReactNode;
  isCollapsible?: boolean;
  defaultCollapsed?: boolean;
  style?: React.CSSProperties;
}

export const Card: React.FC<CardProps> = React.memo(({
  title,
  children,
  className = '',
  titleClassName = '',
  footer,
  isCollapsible = false,
  defaultCollapsed = false,
  style
}) => {
  const [isCollapsed, setIsCollapsed] = useState(isCollapsible ? defaultCollapsed : false);
  const contentId = React.useId();
  const triggerId = React.useId();

  const toggleCollapse = () => {
    if (isCollapsible) {
      setIsCollapsed(!isCollapsed);
    }
  };

  return (
    <div className={`bg-white rounded-[8px] border border-slate-200 ${className}`} style={style}>
      {title && (
        <div
          className={`px-5 py-3.5 border-b border-slate-200 flex justify-between items-center ${isCollapsible ? 'cursor-pointer hover:bg-[#F8F9FA]' : ''} ${titleClassName}`}
        >
          <h3 className="text-[15px] font-semibold text-slate-900 leading-tight w-full">
          {isCollapsible ? (
            <button id={triggerId} onClick={toggleCollapse} aria-expanded={!isCollapsed} aria-controls={contentId}
              type="button"
              className="w-full flex items-center justify-between gap-3 text-left hover:text-[#C8102E] rounded-[6px] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
            >
              <span>{title}</span><span aria-hidden="true">{isCollapsed ? '▼' : '▲'}</span>
            </button>
          ) : title}</h3>
        </div>
      )}
        <div id={isCollapsible ? contentId : undefined} hidden={isCollapsed} role={isCollapsible ? 'region' : undefined} aria-labelledby={isCollapsible ? triggerId : undefined}>
          <div className="p-5">
            {children}
          </div>
          {footer && (
            <div className="px-5 py-3.5 bg-[#F8F9FA] border-t border-slate-200 rounded-b-[8px]">
              {footer}
            </div>
          )}
        </div>
    </div>
  );
});
