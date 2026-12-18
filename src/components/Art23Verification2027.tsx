import { fundMessage } from '../domain/fundMessages';
import { fund2027LinkBtn, fund2027Panel, fund2027Surface, fund2027TableHead } from './fund2027Appearance';
import { StatusAlert } from './shared/StatusAlert';
import { ScrollableTable } from './shared/ScrollableTable';
import { useEffect, useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope } from '../domain';
import { presentArt23Verification } from '../domain/art23Verification';
import { current2027Labels, type Current2027Component } from '../domain/current2027';
import { formatCurrency } from '../utils/formatters';
import { current2027Routes } from './Current2027Section';
import { focusArt23Source, takeArt23Return, trackArt23Correction } from './art23Navigation';

const money = (value?: number) => value == null ? 'Da determinare' : formatCurrency(value);
const linkStyle = fund2027LinkBtn;

const componentSources: Record<Current2027Component, string> = {
  dipendente: 'Costituzione del Fondo dipendenti',
  eq: 'Scheda Elevate Qualificazioni',
  dirigenza: 'Scheda Dirigenza',
  segretario: 'Scheda Segretario comunale',
  straordinario: 'Scheda Straordinario 2027',
};

export function Art23Verification2027({
  snapshotKey,
  defaultOpen = false,
  unifiedMode = false,
}: {
  snapshotKey: string;
  defaultOpen?: boolean;
  unifiedMode?: boolean;
}) {
  const { state, setScopeAndTab } = useAppContext();
  const result = state.calculationResult;
  const check = result?.compliance.art23c2;
  const view = presentArt23Verification(result);
  const review = view.status !== 'STALE' ? check?.review2027 : undefined;
  const historical = state.fundData.historicalData.quadroStorico2016;
  const staffEvidence = state.fundData.annualData.art33Evidence;
  const entityType = state.fundData.annualData.entityClassification?.entityType;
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
      focusArt23Source(id === 'dirigenza' ? 'verifica-art23-2027' : 'risorse2027-' + id);
    }
  }
  const changedRow = review?.rows.find(row => row.id === origin?.component);
  const verdictVariant = view.isOverLimit ? 'error' : view.ready ? 'success' : 'warning';
  const pendingSteps: { id: string; label: string; onClick: () => void }[] =
    !view.ready && review
      ? [
          ...(review.initialLimit == null
            ? [{ id: 'historical', label: 'Quadro storico 2016', onClick: () => focusArt23Source('quadro-storico-2016') }]
            : []),
          ...(review.art33 == null
            ? [{ id: 'art33', label: 'Istruttoria Art. 33', onClick: () => focusArt23Source('istruttoria-art33-2027') }]
            : []),
          ...review.rows
            .filter(row => !row.documented && !row.notApplicable)
            .map(row => ({
              id: row.id,
              label: current2027Labels[row.id],
              onClick: () => openSource(row.id, row.subject),
            })),
        ]
      : [];
  return <details id="verifica-art23-2027" open={defaultOpen || undefined} className={fund2027Surface}>
    <summary className="cursor-pointer text-[15px] font-semibold flex flex-wrap items-center justify-between gap-2">
      <span>{unifiedMode ? 'Quadro unico delle risorse e verifica limite Art. 23, c. 2' : 'Verifica complessiva del limite al trattamento accessorio'}</span>
      <span className="text-[12.5px] font-normal text-slate-600 fp-tabular">
        {view.outcome}{view.ready ? ` · ${view.isOverLimit ? 'Eccedenza' : 'Margine'} ${money(Math.abs(check!.delta))}` : ''}
      </span>
    </summary>
    <div className="mt-4 space-y-4">
      <StatusAlert variant={verdictVariant} data-testid="art23-2027-verdict" title={view.outcome}>
        {view.forecast && <p>Esito previsionale da verificare a consuntivo.</p>}
        {view.ready && <p className="fp-tabular">{view.isOverLimit ? 'Eccedenza rispetto al limite:' : 'Margine residuo disponibile:'}{' '}<strong>{money(Math.abs(check!.delta))}</strong>.
          {view.isOverLimit && ' Riesamina le quote rilevanti e i rispettivi atti nelle righe sotto.'}</p>}
        {!view.ready && <p>{view.status === 'STALE' ? view.guidance : review?.limitReady
          ? 'Il limite è determinato. Completa le risorse correnti indicate sotto per determinare il margine.'
          : 'Completa i riscontri sul limite applicabile e sulle risorse correnti per determinare il margine.'}</p>}
        {!view.ready && pendingSteps.length > 0 && (
          <div data-testid="art23-pending-checklist" className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold mr-1">
              Elementi da completare ({pendingSteps.length}):
            </span>
            {pendingSteps.map(step => (
              <button
                key={step.id}
                type="button"
                onClick={step.onClick}
                className="rounded-[6px] border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-950 transition-colors hover:border-[#C8102E] hover:text-[#C8102E]"
              >
                {step.label} →
              </button>
            ))}
          </div>
        )}
      </StatusAlert>
      <dl className={`grid gap-3 md:grid-cols-2 lg:grid-cols-4 fp-tabular ${fund2027Panel}`}>
        <div><dt className="text-xs text-slate-500">Limite iniziale 2016</dt><dd className="font-semibold text-slate-900">{money(review?.initialLimit)}</dd>
          {historical?.source && <p className="text-xs text-slate-600">{historical.source} · {historical.perimeter}</p>}
          <button type="button" className={linkStyle} onClick={() => focusArt23Source('quadro-storico-2016')}>Apri Quadro storico 2016</button>
        </div>
        <div><dt className="text-xs text-slate-500">Adeguamento Art. 33 (personale)</dt><dd className="font-semibold text-slate-900">{money(review?.art33)}</dd>
          {staffEvidence?.staff2027Source && <p className="text-xs text-slate-600">{staffEvidence.staff2027Source} · {staffEvidence.perimeter}</p>}
          <button type="button" className={linkStyle} onClick={() => focusArt23Source('istruttoria-art33-2027')}>Apri istruttoria art. 33</button>
        </div>
        {review?.secretaryNeutralization != null && <div><dt className="text-xs text-slate-500">Neutralizzazione segretario · D.L. 19/2026</dt>
          <dd className="font-semibold text-slate-900">{money(review.secretaryNeutralization)}{!review.limitReady && ' · Da verificare'}</dd>
          <p className="text-xs text-slate-600">{review.secretaryHistoricalSource}</p>
        </div>}
        <div><dt className="text-xs text-slate-500">Limite applicabile</dt><dd data-testid="art23-2027-limit" className="font-semibold text-slate-900">{view.formattedLimit}</dd></div>
        <div><dt className="text-xs text-slate-500">{view.ready ? 'Risorse correnti rilevanti' : 'Subtotale documentato'}</dt>
          <dd data-testid="art23-2027-current" className="font-semibold text-slate-900">{money(view.ready ? check?.valoreSoggetto : review?.documentedSubtotal)}</dd>
        </div>
      </dl>
      {review?.issues.map((issue, idx) => <p key={`${issue.source}-${issue.message}-${idx}`} className="text-[13px] text-slate-700">
        {issue.message}{' '}
        <button type="button" className={linkStyle} onClick={() => {
          if (issue.source === 'segretario') openSource('segretario');
          else focusArt23Source(issue.source === 'historical' ? 'quadro-storico-2016' : 'istruttoria-art33-2027');
        }}>Apri {issue.source === 'historical' ? 'Quadro storico 2016' : issue.source === 'art33' ? 'istruttoria art. 33' : 'pagina Segretario'}</button>
      </p>)}
      {changedRow?.subject != null && origin?.previous != null && changedRow.subject !== origin.previous &&
        <StatusAlert variant="info" data-testid="art23-2027-change">
          {current2027Labels[changedRow.id]}. La quota rilevante è passata da {money(origin.previous)} a {money(changedRow.subject)} dopo la modifica nella pagina sorgente.
        </StatusAlert>}
      {review && <ScrollableTable label={unifiedMode ? 'Quadro delle risorse 2027' : 'Riepilogo componenti limite Art. 23'}>
        <table className="w-full min-w-[44rem] text-left text-[13px] border border-slate-200 rounded-[8px]">
          <thead className={fund2027TableHead}><tr>
            <th className="px-3 py-2" scope="col">Componente</th>
            {unifiedMode && <th className="px-3 py-2 text-right" scope="col">Importo corrente</th>}
            <th className="px-3 py-2 text-right" scope="col">Quota rilevante</th>
            <th className="px-3 py-2 text-right" scope="col">Quota esclusa</th>
            <th className="px-3 py-2" scope="col">Riscontro e azione</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-200 bg-white">{review.rows.map(row => (
            <tr key={row.id} className="align-top hover:bg-slate-50">
              <th className="px-3 py-2.5 font-semibold text-slate-900" scope="row">
                <div>{current2027Labels[row.id]}</div>
                {unifiedMode && (
                  <p className="mt-0.5 text-xs font-normal text-slate-500 fp-tabular">
                    {row.sharedSecretary
                      ? `${money(row.sharedSecretary.gross)} complessivi · ${row.sharedSecretary.percent.toLocaleString('it-IT')}% · ${money(row.sharedSecretary.share)} a carico ${entityType === 'COMUNE' ? 'del Comune' : 'dell’ente'}`
                      : componentSources[row.id]}
                  </p>
                )}
              </th>
              {unifiedMode && (
                <td className="whitespace-nowrap px-3 py-2.5 text-right fp-tabular font-medium text-slate-900">
                  {row.notApplicable ? '—' : money(row.hasInput ? row.total : undefined)}
                </td>
              )}
              <td className="whitespace-nowrap px-3 py-2.5 text-right fp-tabular font-medium text-slate-900">
                {row.notApplicable ? '—' : money(row.hasInput ? row.subject : undefined)}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right fp-tabular text-slate-700">
                {row.notApplicable ? '—' : money(row.hasInput ? row.excluded : undefined)}
              </td>
              <td className="px-3 py-2.5 space-y-1">
                <strong className="text-slate-900">{row.status}{row.evidence?.forecast && !row.notApplicable ? ' · Previsionale' : ''}</strong>
                {row.evidence?.source && <p className="text-xs text-slate-600">{row.evidence.source}</p>}
                {row.evidence?.reason && <p className="text-xs text-slate-600">{row.evidence.reason}</p>}
                {row.issues.map((issue, idx) => <p key={`${row.id}-${issue}-${idx}`} className="text-xs text-amber-800">{fundMessage(issue)}</p>)}
                <div className="flex flex-wrap gap-3 pt-0.5">
                  {(!row.notApplicable || row.issues.length > 0) &&
                    <button type="button" className={linkStyle} onClick={() => openSource(row.id, row.subject)}>Verifica {current2027Labels[row.id]}</button>}
                  {row.id === 'dipendente' && <button type="button" className={linkStyle} onClick={() => focusArt23Source('risorse-stabili-2027')}>Apri Risorse stabili 2027</button>}
                </div>
              </td>
            </tr>
          ))}</tbody>
        </table>
      </ScrollableTable>}
      {!!result?.compliance.art23Compliance?.computoFigurativoArt60 && review &&
        <p className="text-[13px] text-slate-700 fp-tabular">La quota figurativa per l’art. 60, pari a <strong>{money(result.compliance.art23Compliance.computoFigurativoArt60)}</strong>, è già compresa nella riga Fondo dipendenti ai soli fini del limite.</p>}
      <p className="text-xs text-slate-500">Il margine misura lo spazio entro il limite. Per destinare risorse alla contrattazione occorrono un titolo e uno stanziamento.</p>
    </div>
  </details>;
}
