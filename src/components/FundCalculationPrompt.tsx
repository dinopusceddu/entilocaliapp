import { useAppContext } from '../contexts/AppContext';
import { NavigationScope } from '../domain';
import { Button } from './shared/Button';

export function FundCalculationPrompt({ normativeReady }: { normativeReady: boolean }) {
  const { state, performLocalCalculation, setScopeAndTab } = useAppContext();
  const issues = Object.entries(state.validationErrors ?? {});

  return <>
    <div className="flex flex-wrap gap-3">
      <Button disabled={!normativeReady || state.isLoading} onClick={() => void performLocalCalculation()}>
        {state.isLoading ? 'Calcolo in corso…' : 'Calcola il Fondo'}
      </Button>
      <Button variant="secondary" onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'fondoDipendenti')}>
        Apri Costituzione → Personale
      </Button>
      {state.currentYear === 2026 && <Button variant="secondary" onClick={() => void setScopeAndTab(NavigationScope.FONDO, 'wizard2026Preview')}>
        Apri Raccolta dati 2026
      </Button>}
    </div>
    {!normativeReady && <p className="mt-3 text-sm">In attesa dei dati normativi necessari al calcolo.</p>}
    {(state.error || issues.length > 0) && <div role="alert" className="mt-3 text-sm text-red-700">
      <p>{state.error ?? 'Completa i dati richiesti e ripeti il calcolo.'}</p>
      {issues.length > 0 && <ul className="ml-5 list-disc">
        {issues.map(([field, error]) => <li key={field}>{error}</li>)}
      </ul>}
    </div>}
  </>;
}
