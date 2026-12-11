import type { ReactNode } from 'react';

const fields = ['Numero', 'Data', 'Protocollo', 'Allegato'] as const;
const separator = '\n— Riferimento documentale —\n';
const input = 'mt-1 block w-full rounded border p-2 text-sm text-slate-900';

export function DocumentReference2027({ label, value, onChange, children }: {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  children?: ReactNode;
}) {
  const [reference, details = ''] = (value ?? '').split(separator, 2);
  const values = fields.map(field => details.split('\n').find(line => line.startsWith(field + ': '))?.slice(field.length + 2) ?? '');
  function update(text: string, parts: string[]) {
    const formatted = parts.flatMap((part, i) => part ? [fields[i] + ': ' + part] : []);
    onChange(formatted.length ? text + separator + formatted.join('\n') : text);
  }
  return <details className="group rounded border border-[#f3e7e8] p-3">
    <summary className="cursor-pointer font-semibold">
      Aggiungi riferimento documentale (facoltativo) · {label}
      {value?.trim() && <span className="ml-1 block whitespace-pre-line break-words text-sm font-normal text-[#5f5252] group-open:hidden">
        {[reference.trim(), ...values.flatMap((part, i) => part ? [fields[i] + ' ' + part] : [])].filter(Boolean).join(' · ')}
      </span>}
    </summary>
    <div className="mt-3 space-y-3">
      <label>{label}<input className={input} value={reference} onChange={event => update(event.target.value, values)} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((field, i) => <label key={field}>{field}<input className={input} value={values[i]}
          onChange={event => update(reference, values.map((value, j) => i === j ? event.target.value : value))} /></label>)}
      </div>
      {children}
    </div>
  </details>;
}
