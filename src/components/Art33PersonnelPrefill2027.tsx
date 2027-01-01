import { useState } from 'react';
import type { Art33PersonnelChoice } from '../domain';
import type { buildArt33PersonnelPreview } from '../logic/shared/art33PersonnelReview';
import { Button } from './shared/Button';
import { ModalSurface } from './shared/Modal';
import { fund2027Input } from './fund2027Appearance';

type Preview = ReturnType<typeof buildArt33PersonnelPreview>;
type Choice = Art33PersonnelChoice & { excluded: boolean };
const fte = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 4 });

export function Art33PersonnelPrefill2027({ preview, outdated, onClose, onApply }: {
  preview: Preview; outdated: boolean; onClose: () => void; onApply: (choices: Art33PersonnelChoice[]) => boolean;
}) {
  const [choices, setChoices] = useState(() => new Map<string, Choice>(preview.rows.map(row => {
    const reason = row.previous?.signature != null ? row.previous.exclusionReason : undefined;
    return [row.employee.id, { sourceId: row.employee.id, excluded: !!reason, exclusionReason: reason, manualDetailId: row.fromArt33 }];
  })));
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [changesOnly, setChangesOnly] = useState(() => preview.rows.some(row => row.previous)
    && (preview.removed.length > 0 || preview.rows.some(row => row.status === 'Da aggiungere' || row.status === 'Da rivedere')));
  const included = preview.rows.filter(row => !choices.get(row.employee.id)?.excluded);
  const incomplete = preview.rows.some(row => {
    const choice = choices.get(row.employee.id);
    return choice?.excluded ? !choice.exclusionReason?.trim() : !row.valid;
  });
  const claimed = new Set([...choices.values()].map(choice => choice.manualDetailId).filter(Boolean));
  const compared = included.filter(row => row.analyticFte != null);
  const dailyTotal = included.reduce((sum, row) => sum + (row.dailyFte ?? 0), 0);
  const analyticTotal = compared.reduce((sum, row) => sum + (row.analyticFte ?? 0), 0);
  const canCompare = compared.length > 0 && compared.length === included.length;
  const changedRows = preview.rows.filter(row => {
    const choice = choices.get(row.employee.id);
    return row.status === 'Da aggiungere' || row.status === 'Da rivedere' || !!choice?.manualDetailId
      || (choice?.excluded ? choice.exclusionReason?.trim() !== row.previous?.exclusionReason : !!row.previous?.exclusionReason);
  });
  const hasChanges = changedRows.length > 0 || preview.removed.length > 0;
  const applyDisabled = outdated || !confirmed || incomplete || !hasChanges;
  const change = (id: string, patch: Partial<Choice>) => {
    setChoices(current => new Map(current).set(id, { ...current.get(id)!, ...patch }));
    setConfirmed(false);
  };
  const apply = () => {
    if (applyDisabled) return;
    if (!onApply([...choices.values()].map(({ excluded, ...choice }) =>
      ({ ...choice, exclusionReason: excluded ? choice.exclusionReason : undefined })))) {
      setError('Impossibile applicare la precompilazione. Controlla i collegamenti e riapri l’anteprima.');
    }
  };

  return <ModalSurface onClose={onClose} aria-labelledby="art33-preview-title"
    className="z-50 grid place-items-center bg-slate-900/50 p-3 sm:p-5">
    <div className="flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
      <header className="border-b border-slate-200 p-4">
        <h2 id="art33-preview-title" className="text-base font-bold text-slate-900">Precompila da Personale in servizio</h2>
        <p className="mt-1 text-sm text-slate-700">Controlla la platea 2027. I giorni servono al confronto. Conferma i cedolini utili sul prospetto paghe nel dettaglio dell’istruttoria.</p>
      </header>
      <div className="space-y-3 overflow-y-auto p-4">
        <p className="text-sm text-slate-800">
          {included.length} da includere · {preview.rows.length - included.length} escluse · {preview.removed.length} non più presenti.
          {' '}{preview.manual.length - claimed.size} righe manuali restano separate. Collega quelle che si riferiscono alla stessa posizione.
        </p>
        {preview.removed.length > 0 && <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">
          Saranno escluse dal calcolo le posizioni non più presenti. I cedolini registrati rimarranno in archivio.
          {' '}{preview.removed.map(row => row.label).join(', ')}.
        </p>}
        {preview.archived.length > 0 && <details className="rounded-md border border-slate-200 p-2 text-sm">
          <summary className="cursor-pointer font-medium">Posizioni escluse con cedolini archiviati</summary>
          <ul className="mt-2 list-disc pl-5">{preview.archived.map(row => <li key={row.id}>
            {row.label} · {row.archived?.cedoliniEmessi ?? 'Da acquisire'} · {row.exclusionReason}
          </li>)}</ul>
        </details>}
        <div className="rounded-md bg-slate-50 p-2 text-sm text-slate-800">
          <strong>FTE per giorni · {fte.format(dailyTotal)}</strong>{included.some(row => !row.valid) ? ' · dati da completare' : ''}
          {' · '}FTE per cedolini · {canCompare ? fte.format(analyticTotal) : compared.length + ' di ' + included.length + ' righe confrontabili'}
          {canCompare && ' · Differenza (cedolini meno giorni) ' + fte.format(analyticTotal - dailyTotal)}
        </div>
        {preview.rows.some(row => row.previous) && <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={changesOnly} onChange={event => setChangesOnly(event.target.checked)} />
          Mostra solo le variazioni proposte
        </label>}
        {!hasChanges && <p className="text-sm text-slate-700">Nessuna variazione da applicare alla platea.</p>}
        <div className="overflow-x-auto rounded-md border border-slate-200" role="region" aria-label="Anteprima riconciliazione" tabIndex={0}>
          <table className="w-full min-w-[52rem] text-left text-xs">
            <thead className="bg-slate-100">
              <tr>{['Posizione', 'Periodo e orario', 'Giorni / FTE', 'Cedolini / FTE', 'Differenza', 'Decisione'].map(label =>
                <th scope="col" key={label} className="p-2">{label}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(changesOnly ? changedRows : preview.rows).map(row => {
                const { id, fullYearService, assunzioneDate, cessazioneDate } = row.employee;
                const choice = choices.get(id)!;
                return <tr key={id} data-testid={'art33-preview-' + id} className="align-top">
                  <th scope="row" className="p-2">{row.label}<span className="block font-normal text-slate-600">{row.status}</span></th>
                  <td className="p-2">{fullYearService ? 'Anno intero' : [assunzioneDate ?? 'Inizio anno', cessazioneDate ?? 'Fine anno'].join(' – ')}
                    <span className="block">{percent.format(row.partTime)}%</span>
                    {row.detail?.partTimePercentage != null && row.detail.partTimePercentage !== row.partTime &&
                      <span className="block font-semibold text-amber-900">Orario nel dettaglio · {percent.format(row.detail.partTimePercentage)}%</span>}
                  </td>
                  <td className="p-2">{row.dailyFte != null ? row.days + ' gg / ' + fte.format(row.dailyFte) : 'Dati da completare'}</td>
                  <td className="p-2">{row.detail?.cedoliniEmessi ?? '—'} / {row.analyticFte != null ? fte.format(row.analyticFte) : 'Da verificare'}</td>
                  <td className="p-2">{row.dailyFte != null && row.analyticFte != null ? fte.format(row.analyticFte - row.dailyFte) : '—'}</td>
                  <td className="space-y-1 p-2">
                    <label className="flex items-center gap-1">
                      <input type="checkbox" checked={!choice.excluded} aria-label={'Includi · ' + row.label}
                        onChange={event => change(id, { excluded: !event.target.checked })} /> Includi
                    </label>
                    {choice.excluded && <input className={fund2027Input} value={choice.exclusionReason ?? ''}
                      aria-label={'Motivo esclusione · ' + row.label} placeholder="Motivo dell’esclusione"
                      onChange={event => change(id, { exclusionReason: event.target.value })} />}
                    {!row.detail && preview.manual.length > 0 && <select className={fund2027Input} value={choice.manualDetailId ?? ''}
                      aria-label={'Collega riga manuale · ' + row.label} onChange={event => change(id, { manualDetailId: event.target.value || undefined })}>
                      <option value="">Collega una riga manuale</option>
                      {preview.manual.map(detail => <option key={detail.id} value={detail.id}
                        disabled={claimed.has(detail.id) && choice.manualDetailId !== detail.id}>
                        Dipendente {preview.manualIndexes.get(detail.id)} · {detail.partTimePercentage ?? '—'}% · {detail.cedoliniEmessi ?? '—'} cedolini
                      </option>)}
                    </select>}
                    {!row.valid && !choice.excluded && <p className="text-amber-900">Correggi area, orario e periodo in Personale o indica un’esclusione.</p>}
                  </td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        {outdated && <p role="alert" className="text-sm text-red-900">La pratica è cambiata. Chiudi e riapri l’anteprima.</p>}
        {error && <p role="alert" className="text-sm text-red-900">{error}</p>}
        <label className="flex items-start gap-2 text-sm font-medium text-slate-800">
          <input type="checkbox" className="mt-1" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
          Confermo di aver verificato la platea, le righe manuali separate e le esclusioni.
        </label>
      </div>
      <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50 p-3">
        <Button type="button" variant="secondary" onClick={onClose}>Annulla</Button>
        <Button type="button" disabled={applyDisabled} onClick={apply}>Applica precompilazione</Button>
      </footer>
    </div>
  </ModalSurface>;
}
