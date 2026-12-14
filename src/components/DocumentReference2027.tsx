import { createContext, useContext, useMemo } from 'react';
import { collectReferences, documentSeparator as separator } from '../domain/documentReferences2027';
import type { FundData } from '../domain';
import type { ReactNode } from 'react';

const fields = ['Numero', 'Data', 'Protocollo', 'Allegato'] as const;
const SavedReferences = createContext<string[]>([]);

export function PracticeReferences({ data, children }: { data: FundData; children: ReactNode }) {
  const references = useMemo(() => data?.annualData?.annoRiferimento === 2027 ? collectReferences(data) : [], [data]);
  return <SavedReferences.Provider value={references}>{children}</SavedReferences.Provider>;
}
const input = 'mt-1 block w-full rounded border p-2 text-sm text-slate-900';

export function DocumentReference2027({ label, value, onChange, savedReferences, children }: {
  label: string;
  value?: string;
  savedReferences?: string[];
  onChange: (value: string) => void;
  children?: ReactNode;
}) {
  const practice = useContext(SavedReferences);
  const options = (savedReferences ?? practice).filter(item => item.trim() && item !== value);
  const [reference, details = ''] = (value ?? '').split(separator, 2);
  const values = fields.map(field => details.split('\n').find(line => line.startsWith(field + ': '))?.slice(field.length + 2) ?? '');
  function update(text: string, parts: string[]) {
    const formatted = parts.flatMap((part, i) => part ? [fields[i] + ': ' + part] : []);
    onChange(formatted.length ? text + separator + formatted.join('\n') : text);
  }
  return <details className="group rounded border border-[#f3e7e8] p-3">
    <summary className="cursor-pointer font-semibold">
      Aggiungi riferimento documentale (facoltativo) · {label}
      {value?.trim() && <span className="ml-1 block truncate text-sm font-normal text-[#5f5252] group-open:hidden">
        {[reference.trim(), ...values.flatMap((part, i) => part ? [fields[i] + ' ' + part] : [])].filter(Boolean).join(' · ')}
      </span>}
    </summary>
    <div className="mt-3 space-y-3">
      {options.length > 0 && <label>Usa atto già registrato
        <select className={input} value="" onChange={event => {
          if (event.target.value) onChange(options[Number(event.target.value)]);
        }}>
          <option value="">Seleziona un atto della pratica</option>
          {options.map((item, index) => <option key={index} value={index}>{item.replace(separator, ' · ').replace(/\n/g, ' · ')}</option>)}
        </select>
      </label>}
      <label>{label}<input className={input} value={reference} onChange={event => update(event.target.value, values)} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((field, i) => <label key={field}>{field}<input className={input} value={values[i]}
          onChange={event => update(reference, values.map((value, j) => i === j ? event.target.value : value))} /></label>)}
      </div>
      {children}
    </div>
  </details>;
}
