import { fund2027Surface } from './fund2027Appearance';
import { useEffect, useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope } from '../domain';
import { presentArt23Verification } from '../domain/art23Verification';
import { current2027Labels, type Current2027Component } from '../domain/current2027';
import { formatCurrency } from '../utils/formatters';
import { current2027Routes } from './Current2027Section';
import { focusArt23Source, takeArt23Return, trackArt23Correction } from './art23Navigation';

const money = (value?: number) => value == null ? 'Da determinare' : formatCurrency(value);
const linkStyle = 'text-sm font-semibold text-red-800 underline';

export function Art23Verification2027({ snapshotKey }: { snapshotKey: string }) {
  const { state, setScopeAndTab } = useAppContext();
  const result = state.calculationResult;
  const check = result?.compliance.art23c2;
  const view = presentArt23Verification(result);
  const review = view.status !== 'STALE' ? check?.review2027 : undefined;
  const historical = state.fundData.historicalData.quadroStorico2016;
  const staffEvidence = state.fundData.annualData.art33Evidence;
  const [origin, setOrigin] = useState<ReturnType<typeof takeArt23Return>>();
  useEffect(() => {
    const target = takeArt23Return(snapshotKey);
    if (target) {
      setOrigin(target);
      focusArt23Source(target.sourceId ?? 'verifica-art23-2027');
    }
  }, [snapshotKey]);
  function openSource(id: Current2027Component, previous?: number) {
    if (id === 'eq' || id === 'segretario' ||
      (id === 'dirigenza' && state.fundData.annualData.hasDirigenza === true)) {
      trackArt23Correction({ key: snapshotKey, component: id, previous });
      void setScopeAndTab(NavigationScope.FONDO, current2027Routes[id]);
    } else {
      focusArt23Source(id === 'dirigenza' ? 'quadro-risorse-2027' : 'risorse2027-' + id);
    }
  }
  const changedRow = review?.rows.find(row => row.id === origin?.component);
  return <details id="verifica-art23-2027" className={fund2027Surface}>
    <summary className="cursor-pointer text-lg font-semibold">Verifica complessiva del limite al trattamento accessorio</summary>
    <div className="mt-4 space-y-4">
      <div role="status" data-testid="art23-2027-verdict" className={`rounded-lg border p-4 ${view.isOverLimit ? 'border-red-300 bg-red-50' : view.ready ? 'border-emerald-300 bg-emerald-50' : 'border-amber-300 bg-amber-50'}`}>
        <h3 className="font-bold">{view.outcome}</h3>
        {view.forecast && <p>Esito previsionale da verificare a consuntivo.</p>}
        {view.ready && <p>{view.isOverLimit ? 'Eccedenza' : 'Margine'} <strong>{money(Math.abs(check!.delta))}</strong>.
          {view.isOverLimit && ' Riesamina le quote rilevanti e i rispettivi atti nelle righe sotto.'}</p>}
        {!view.ready && <p>{view.status === 'STALE' ? view.guidance : review?.limitReady
          ? 'Il limite è determinato. Completa le risorse correnti indicate sotto per determinare il margine.'
          : 'Completa i riscontri sul limite applicabile e sulle risorse correnti per determinare il margine.'}</p>}
      </div>
      <dl className="grid gap-3 md:grid-cols-2">
        <div><dt>Limite iniziale 2016</dt><dd className="font-semibold">{money(review?.initialLimit)}</dd>
          {historical?.source && <p className="text-sm">{historical.source} · {historical.perimeter}</p>}
          <button type="button" className={linkStyle} onClick={() => focusArt23Source('quadro-storico-2016')}>Apri Quadro storico 2016</button>
        </div>
        <div><dt>Adeguamento per variazione del personale</dt><dd className="font-semibold">{money(review?.art33)}</dd>
          {staffEvidence?.staff2027Source && <p className="text-sm">{staffEvidence.staff2027Source} · {staffEvidence.perimeter}</p>}
          <button type="button" className={linkStyle} onClick={() => focusArt23Source('istruttoria-art33-2027')}>Apri istruttoria art. 33</button>
        </div>
        {review?.secretaryNeutralization != null && <div><dt>Neutralizzazione della quota storica del segretario · D.L. 19/2026</dt>
          <dd className="font-semibold">{money(review.secretaryNeutralization)}{!review.limitReady && ' · Da verificare'}</dd>
          <p className="text-sm">{review.secretaryHistoricalSource}</p>
        </div>}
        <div><dt>Limite applicabile</dt><dd data-testid="art23-2027-limit" className="font-semibold">{view.formattedLimit}</dd></div>
        <div><dt>{view.ready ? 'Risorse correnti rilevanti' : 'Subtotale delle risorse documentate'}</dt>
          <dd data-testid="art23-2027-current" className="font-semibold">{money(view.ready ? check?.valoreSoggetto : review?.documentedSubtotal)}</dd>
        </div>
      </dl>
      {review?.issues.map(issue => <p key={issue.message} className="text-sm">
        {issue.message}{' '}
        <button type="button" className={linkStyle} onClick={() => {
          if (issue.source === 'segretario') openSource('segretario');
          else focusArt23Source(issue.source === 'historical' ? 'quadro-storico-2016' : 'istruttoria-art33-2027');
        }}>Apri {issue.source === 'historical' ? 'Quadro storico 2016' : issue.source === 'art33' ? 'istruttoria art. 33' : 'pagina Segretario'}</button>
      </p>)}
      {changedRow?.subject != null && origin?.previous != null && changedRow.subject !== origin.previous &&
        <p data-testid="art23-2027-change" className="rounded border bg-slate-50 p-3 text-sm">
          {current2027Labels[changedRow.id]}. La quota rilevante è passata da {money(origin.previous)} a {money(changedRow.subject)} dopo la modifica nella pagina sorgente.
        </p>}
      {review && <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b">
            {['Componente', 'Quota rilevante', 'Quota esclusa', 'Riscontro e azione'].map(label => <th className="p-2" key={label} scope="col">{label}</th>)}
          </tr></thead>
          <tbody>{review.rows.map(row => <tr key={row.id} className="border-b align-top">
            <th className="p-2" scope="row">{current2027Labels[row.id]}</th>
            <td className="whitespace-nowrap p-2">{row.notApplicable ? '—' : money(row.hasInput ? row.subject : undefined)}</td>
            <td className="whitespace-nowrap p-2">{row.notApplicable ? '—' : money(row.hasInput ? row.excluded : undefined)}</td>
            <td className="p-2">
              <strong>{row.status}{row.evidence?.forecast && !row.notApplicable ? ' · Previsionale' : ''}</strong>
              {row.evidence?.source && <p>{row.evidence.source}</p>}
              {row.evidence?.reason && <p>{row.evidence.reason}</p>}
              {row.issues.map(issue => <p key={issue}>{issue}.</p>)}
              {(!row.notApplicable || row.issues.length > 0) &&
                <button type="button" className={linkStyle} onClick={() => openSource(row.id, row.subject)}>Verifica {current2027Labels[row.id]}</button>}
              {row.id === 'dipendente' && <p><button type="button" className={linkStyle} onClick={() => focusArt23Source('risorse-stabili-2027')}>Apri Risorse stabili 2027</button></p>}
            </td>
          </tr>)}</tbody>
        </table>
      </div>}
      {!!result?.compliance.art23Compliance?.computoFigurativoArt60 && review &&
        <p className="text-sm">La quota figurativa per l’art. 60, pari a {money(result.compliance.art23Compliance.computoFigurativoArt60)}, è già compresa nella riga Fondo dipendenti ai soli fini del limite.</p>}
      <p className="text-sm">Il margine misura lo spazio entro il limite. Per destinare risorse alla contrattazione occorrono un titolo e uno stanziamento.</p>
    </div>
  </details>;
}
