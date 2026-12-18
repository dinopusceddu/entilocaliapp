import { useEffect, useRef, useState, type ReactNode } from 'react';

export function ScrollableTable({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const region = ref.current;
    if (!region) return;
    const measure = () => setOverflow(region.scrollWidth > region.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(region);
    if (region.firstElementChild) observer.observe(region.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return <>
    {overflow && <p className="text-sm text-slate-600">Scorri la tabella in orizzontale per leggere tutte le colonne.</p>}
    <div ref={ref} className="overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-700"
      role={overflow ? 'region' : undefined} aria-label={overflow ? label : undefined} tabIndex={overflow ? 0 : undefined}>
      {children}
    </div>
  </>;
}
