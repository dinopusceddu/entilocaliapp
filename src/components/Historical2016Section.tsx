import { useState } from 'react';
import { fund2027Input, fund2027LinkBtn, fund2027Panel, fund2027Surface } from './fund2027Appearance';
import { DocumentReference2027 } from './DocumentReference2027';
import { MonetaryInput } from './shared/MonetaryInput';
import { historical2016Components, readHistorical2016, type Historical2016Evidence, type Historical2016Treatment } from '../domain/historical2016';
import type { HistoricalData } from '../domain';
import { calculateHistoricalLimit2016Core } from '../logic/shared/historicalLimit2016Core';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters';
import { focusArt23Source } from './art23Navigation';

const fieldClass = fund2027Input;
const treatments: Record<Historical2016Treatment, string> = {
  included: 'Inclusa nel dettaglio',
  excluded: 'Esclusa dal limite',
  includedElsewhere: 'Già compresa in un’altra voce',
  notApplicable: 'Inapplicabile nel 2016',
};

export function Historical2016Section({ history, currentAmount, currentNotes, disabled, update, defaultOpen = false }: {
  history: HistoricalData;
  currentAmount?: number;
  currentNotes?: string;
  disabled: boolean;
  update: (patch: Partial<HistoricalData>) => void;
  defaultOpen?: boolean;
}) {
  const evidence = history.quadroStorico2016 ?? {};
  const hasAnySource = Boolean(
    evidence.source?.trim() ||
    evidence.missingEvidence?.trim() ||
    evidence.adjustedNotes?.trim() ||
    historical2016Components.some(([key]) => evidence.components?.[key]?.source?.trim())
  );
  const [userToggledSources, setUserToggledSources] = useState<boolean | null>(null);
  const sourcesVisible = userToggledSources ?? hasAnySource;
  const hasAny2026CapRef =
    evidence.adjustedReported != null || evidence.adjustedOther != null;
  const [userToggled2026Refs, setUserToggled2026Refs] = useState<boolean | null>(null);
  const refs2026Visible = userToggled2026Refs ?? hasAny2026CapRef;
  const inputs = readHistorical2016(history, 2027);
  const result = calculateHistoricalLimit2016Core(inputs);
  const documented = history.manualPersonalFundLimit2016;
  const wholeEntity = evidence.scope === 'entity';
  const certified = wholeEntity && result.status === 'VALID' && result.fonte === 'CERTIFICATO';
  const [showDetail, setShowDetail] = useState(false);
  const reconstructed = FinancialMath.sumAll(...historical2016Components.map(([, key]) => inputs[key] ?? 0));
  const hasDetail = historical2016Components.some(([, key]) => inputs[key] != null);
  const partial = historical2016Components.some(([, key]) => inputs[key] == null);
  const money = (label: string, value: number | undefined, path: string, onChange: (value?: number) => void, unavailable = false) =>
    <label>{label}<MonetaryInput acceptLocaleDecimal className={fieldClass} value={value ?? ''} disabled={unavailable}
      placeholder="Da acquisire" monetaryPath={path}
      onChange={event => onChange(event.target.value === '' ? undefined : Number(event.target.value))} /></label>;
  const edit = (patch: Partial<Historical2016Evidence>) => update({ quadroStorico2016: { ...evidence, ...patch } });
  const note = (label: string, value: string | undefined, onChange: (value: string) => void, placeholder = 'Da acquisire') =>
    <label>{label}<textarea className={fieldClass} value={value ?? ''} placeholder={placeholder}
      onChange={event => onChange(event.target.value)} /></label>;
  const scopeHint = evidence.scope === 'entity'
    ? (documented == null || !Number.isFinite(documented) || documented < 0
        ? { text: 'Inserisci un importo complessivo valido per il 2016.', cls: 'text-amber-700' }
        : !evidence.perimeter?.trim()
        ? { text: 'Compila anche «Perimetro documentato 2016» per validare questo totale come base storica.', cls: 'text-amber-700' }
        : { text: 'Il totale comprende tutte le voci del 2016. Non occorre ripartirlo.', cls: 'text-emerald-700' })
    : evidence.scope === 'partial'
    ? { text: 'Non usato come tetto unico: compila o qualifica le 5 Componenti 2016 qui sotto.', cls: 'text-slate-600' }
    : { text: '«Tutto l’ente» usa questo totale come tetto 2016; «Solo una parte» richiede le componenti sotto.', cls: 'text-slate-500' };
  return <details id="quadro-storico-2016" open={defaultOpen || undefined} className={fund2027Surface}>
    <summary className="cursor-pointer text-[15px] font-semibold flex flex-wrap items-center justify-between gap-2">
      <span>Quadro storico 2016</span>
      <span className="text-[12.5px] font-normal text-slate-600 fp-tabular">
        {result.status === 'VALID' ? `Base 2016: ${formatCurrency(result.limite2016Base)}` : 'Da completare'}
      </span>
    </summary>
    <fieldset disabled={disabled} className="mt-4 space-y-4">
      <legend className="sr-only">Dati storici del trattamento accessorio</legend>
      <p className="text-xs text-slate-600">Specifica se l’importo 2016 copre l’intero limite dell’ente (art. 23, c. 2) o solo una parte. Le fonti sono facoltative; per una somma già compresa, indica nella motivazione dove è conteggiata.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {money('Importo documentato 2016 (€)', documented, 'historicalData.manualPersonalFundLimit2016',
          value => update({ manualPersonalFundLimit2016: value, quadroStorico2016: evidence }))}
        <label>Ambito dell’importo documentato<select className={fieldClass} value={evidence.scope ?? ''}
          onChange={event => edit({ scope: (event.target.value || undefined) as Historical2016Evidence['scope'] })}>
          <option value="">Da acquisire</option><option value="entity">Tutto l’ente (limite complessivo 2016)</option>
          <option value="partial">Solo una parte (es. solo Fondo dipendenti)</option>
        </select><span className={'mt-1 block text-xs ' + scopeHint.cls}>{scopeHint.text}</span></label>
        {note('Perimetro documentato 2016', evidence.perimeter, perimeter => edit({ perimeter }), 'Es. Fondo dipendenti, PO/EQ, Segretario e Straordinario')}
      </div>
      {certified && <p className="rounded-[8px] bg-emerald-50 p-3 text-sm text-emerald-900">
        <strong>Limite storico 2016 acquisito · {formatCurrency(result.limite2016Base)}</strong>
        <span className="block">L’adeguamento per il personale si applica al limite 2027. Il totale storico resta invariato.</span>
      </p>}
      {wholeEntity && <button type="button" className={fund2027LinkBtn} aria-expanded={showDetail}
        onClick={() => setShowDetail(value => !value)}>
        {showDetail ? 'Nascondi' : 'Mostra'} componenti 2016 (facoltative)
      </button>}
      {(!wholeEntity || showDetail) && <>
      <h3 className="font-semibold">Componenti 2016</h3>
      <p className="text-xs text-slate-600">Per ricostruire il tetto 2016 per dettaglio, indica per ciascuna voce sia il «Trattamento» (se concorre alla somma o vale € 0) sia una breve «Motivazione». La Dirigenza 2016 resta indipendente dalla dirigenza 2027.</p>
      {historical2016Components.map(([key, target, label]) => {
        const row = evidence.components?.[key] ?? {};
        const change = (patch: typeof row) => edit({ components: { ...evidence.components, [key]: { ...row, ...patch } } });
        const hasReason = Boolean(row.reason?.trim());
        const treatmentHint = !row.treatment
          ? { text: 'Scegli se la voce entra nel totale 2016 oppure concorre per € 0.', cls: 'text-slate-500' }
          : row.treatment === 'included'
          ? (hasReason
              ? { text: 'L’importo inserito (anche 0) viene sommato nel dettaglio 2016.', cls: 'text-emerald-700' }
              : { text: 'Sommato nel dettaglio 2016: compila anche la motivazione per validare la riga.', cls: 'text-amber-700' })
          : row.treatment === 'excluded'
          ? (hasReason
              ? { text: 'Voce esclusa dal limite art. 23, c. 2: concorre per € 0.', cls: 'text-slate-600' }
              : { text: 'Voce esclusa dal limite art. 23, c. 2 (concorre per € 0): compila la motivazione.', cls: 'text-amber-700' })
          : row.treatment === 'includedElsewhere'
          ? (hasReason
              ? { text: 'Concorre per € 0 (già conteggiata in un’altra componente).', cls: 'text-slate-600' }
              : { text: 'Concorre per € 0 per evitare doppi conteggi: indica nella motivazione dove è compresa.', cls: 'text-amber-700' })
          : (hasReason
              ? { text: 'Voce assente nel 2016: campo importo disabilitato, concorre per € 0.', cls: 'text-slate-600' }
              : { text: 'Voce assente nel 2016 (concorre per € 0): compila una breve motivazione.', cls: 'text-amber-700' });
        const reasonPlaceholder =
          row.treatment === 'includedElsewhere'
            ? 'Es. Già compresa nella voce Fondo dipendenti 2016'
            : row.treatment === 'notApplicable'
            ? 'Es. Ente privo di questa componente nel 2016'
            : row.treatment === 'excluded'
            ? 'Es. Voce esclusa dal tetto ex art. 23, c. 2'
            : 'Es. Come da determina di costituzione 2016';
        const status = inputs[target] == null ? (wholeEntity ? 'Dettaglio facoltativo' : 'Da acquisire o qualificare')
          : row.treatment === 'notApplicable' ? 'Inapplicabile'
          : row.treatment === 'includedElsewhere' ? 'Compresa in altra voce'
          : row.treatment === 'excluded' ? 'Esclusa'
          : history[key] === 0 ? 'Zero attestato' : 'Nel dettaglio';
        return <details key={key} className="rounded-[6px] border border-slate-200 px-3 py-2 bg-white">
          <summary className="cursor-pointer text-[13px] font-medium fp-tabular">{label} · {history[key] == null ? '' : formatCurrency(history[key]) + ' · '}{status}</summary>
          <div className="mt-2 grid gap-3 md:grid-cols-2">
            {money(label + ' 2016 (€)', history[key], 'historicalData.' + key,
              value => update({ [key]: value, quadroStorico2016: evidence }), row.treatment === 'notApplicable')}
            <label>Trattamento · {label}<select className={fieldClass} value={row.treatment ?? ''} onChange={event =>
              change({ treatment: (event.target.value || undefined) as Historical2016Treatment | undefined })}>
              <option value="">Da acquisire</option>
              {Object.entries(treatments).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select><span className={'mt-1 block text-xs ' + treatmentHint.cls}>{treatmentHint.text}</span></label>
            {note('Motivazione · ' + label, row.reason, reason => change({ reason }), reasonPlaceholder)}
          </div>
        </details>;
      })}
      </>}
      <div className="pt-1">
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-slate-300 text-[#C8102E] focus:ring-[#C8102E]"
            checked={sourcesVisible}
            onChange={event => setUserToggledSources(event.target.checked)}
          />
          <span>Vuoi introdurre le fonti del quadro documentale?</span>
          <span className="text-slate-400">(facoltativo)</span>
        </label>
        {sourcesVisible && (
          <div className="mt-3 space-y-2 rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-3">
            <DocumentReference2027 label="Fonte del totale 2016" value={evidence.source} onChange={source => edit({ source })} />
            {historical2016Components.map(([key, , label]) =>
              <DocumentReference2027 key={key} label={'Fonte · ' + label} value={evidence.components?.[key]?.source}
                onChange={source => edit({ components: { ...evidence.components, [key]: { ...evidence.components?.[key], source } } })} />)}
            {note('Documenti e dati 2016 da acquisire', evidence.missingEvidence, missingEvidence => edit({ missingEvidence }))}
            {note('Fonti e rilievi sul tetto adeguato', evidence.adjustedNotes, adjustedNotes => edit({ adjustedNotes }))}
          </div>
        )}
      </div>
      {(!certified || showDetail) && <div className={fund2027Panel}>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Riepilogo calcolato automaticamente
        </p>
        <dl className="grid gap-3 md:grid-cols-3 fp-tabular">
          <div>
            <dt className="text-xs text-slate-500">Importo documentato 2016</dt>
            <dd className="text-sm font-semibold text-slate-900 fp-tabular">
              {documented == null ? 'Da acquisire' : formatCurrency(documented)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">
              {partial ? 'Somma componenti inserite (parziale)' : 'Somma componenti 2016'}
            </dt>
            <dd className="text-sm font-semibold text-slate-900 fp-tabular">
              {hasDetail ? formatCurrency(reconstructed) : 'Da acquisire'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Scostamento (totale − componenti)</dt>
            <dd className="text-sm font-semibold text-slate-900 fp-tabular">
              {(evidence.scope === 'partial' || partial || documented == null)
                ? 'Non confrontabile (perimetro incompleto)'
                : formatCurrency(FinancialMath.subtractExact(documented, reconstructed))}
            </dd>
          </div>
        </dl>
        {result.status === 'VALID' ? (
          <p className="text-sm text-emerald-800 pt-1 border-t border-slate-200 fp-tabular">
            Base storica 2016 usata per la verifica Art. 23:{' '}
            <strong>{formatCurrency(result.limite2016Base)}</strong>
          </p>
        ) : (
          <p className="text-xs text-amber-800 pt-1 border-t border-slate-200">
            Base storica 2016: da acquisire — inserisci l’Importo documentato come «Tutto l’ente» con Perimetro, oppure qualifica tutte le 5 Componenti 2016.
          </p>
        )}
      </div>}
      <div className="pt-1">
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-slate-300 text-[#C8102E] focus:ring-[#C8102E]"
            checked={refs2026Visible}
            onChange={event => setUserToggled2026Refs(event.target.checked)}
          />
          <span>Vuoi confrontare il tetto adeguato indicato in atti 2026 diversi?</span>
          <span className="text-slate-400">(facoltativo · non modifica il calcolo)</span>
        </label>
        {refs2026Visible && (
          <div className="mt-3 space-y-2 rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-3 text-sm">
            <p className="text-xs text-slate-600">
              Compila questi campi solo se in atti 2026 diversi (es. prospetto di costituzione e altro atto dell’ente) compaiono due importi differenti del tetto adeguato: l’app ne evidenzia lo scarto nei promemoria, senza alterare il limite 2027.
            </p>
            <p className="text-xs text-slate-700">
              Trattamento accessorio soggetto a verifica 2026 (da atti di apertura):{' '}
              <strong>{currentAmount == null ? 'Non inserito' : formatCurrency(currentAmount)}</strong>
            </p>
            {currentNotes && <p className="text-xs text-slate-600">{currentNotes}</p>}
            <div className="mt-2 grid gap-3 md:grid-cols-2">
              {money('Tetto adeguato da prospetto 2026 (€)', evidence.adjustedReported, 'historicalData.quadroStorico2016.adjustedReported', adjustedReported => edit({ adjustedReported }))}
              {money('Tetto adeguato da altro atto (€)', evidence.adjustedOther, 'historicalData.quadroStorico2016.adjustedOther', adjustedOther => edit({ adjustedOther }))}
            </div>
            {evidence.adjustedReported != null && evidence.adjustedOther != null && (
              <p className="text-xs font-semibold text-amber-800">
                Differenza tra i due tetti: {formatCurrency(Math.abs(FinancialMath.subtractExact(evidence.adjustedOther, evidence.adjustedReported)))}
              </p>
            )}
          </div>
        )}
      </div>
    </fieldset>
    <button type="button" className={`mt-3 ${fund2027LinkBtn}`} onClick={() => focusArt23Source('verifica-art23-2027')}>Torna alla verifica complessiva</button>
  </details>;
}
