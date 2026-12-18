// src/components/shared/Fallback.tsx
import React from 'react';
import { Card } from './Card.tsx';
import { Button } from './Button.tsx';

interface FallbackProps {
  error: Error | null;
  title?: string;
  message?: string;
  actionText?: string;
  onAction?: () => void;
}

export const Fallback: React.FC<FallbackProps> = ({ 
  error, 
  title = "Errore Critico",
  message = "Si è verificato un errore imprevisto che impedisce il corretto funzionamento dell'applicazione.",
  actionText = "Ricarica la pagina",
  onAction = () => window.location.reload()
}) => (
  <div className="flex h-full min-h-[400px] items-center justify-center p-4 bg-[#F8F9FA]">
    <Card title={title} className="max-w-lg w-full border-[#FECACA]">
      <p className="text-slate-700 text-sm mb-4">{message}</p>
      {error && (
        <details className="bg-[#FEF2F2] border border-[#FECACA] p-2.5 rounded-[6px] text-sm text-[#991B1B] overflow-auto mb-4 cursor-pointer">
          <summary className="font-medium">Dettagli tecnici</summary>
          <pre className="mt-2 text-xs whitespace-pre-wrap">
            {error.toString()}
          </pre>
        </details>
      )}
      <Button onClick={onAction} variant="primary">
        {actionText}
      </Button>
    </Card>
  </div>
);
