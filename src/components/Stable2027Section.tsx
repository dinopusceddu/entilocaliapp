import { confirmationAfterEdit } from '../domain/documentReferences2027';
import { fund2027Surface, fund2027Panel } from './fund2027Appearance';
import { DocumentReference2027 } from './DocumentReference2027';
import { useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import type { FundLedgerEntry } from '../domain';
import { presentArt23Verification } from '../domain/art23Verification';
import { reconcileCompartmentOpening } from '../domain/compartmentOpening2027';
import { openingRequirements } from '../domain/fundOpening2027';
import { overtimeFadKeys } from '../domain/overtime2027';
import { stable2027Catalog, stable2027FadKeys, type Stable2027Cessation, type Stable2027Evidence, type Stable2027RowEvidence } from '../domain/stable2027';
import { resolveOvertime2027 } from '../logic/calculation/overtime2027';
import { resolveStable2027 } from '../logic/calculation/stable2027';
import FinancialMath from '../utils/financialMath';
import { formatCurrency } from '../utils/formatters';
import { focusArt23Source } from './art23Navigation';
import { MonetaryInput } from './shared/MonetaryInput';
import { Dl25Instruction2027Panel } from './Dl25Instruction2027Panel';
import type { FundData } from '../domain';

const field = 'mt-1 block w-full rounded border p-2 text-sm text-slate-900 bg-white';
const action = 'rounded bg-red-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const linkStyle = 'text-sm font-semibold text-red-800 underline';
const money = (amount?: number | null) => amount == null ? 'Da acquisire' : formatCurrency(amount);
const root = 'annualData.risorseStabili2027.';
const fadPath = (key: string) => 'fondoAccessorioDipendenteData.' + key;
const art60Key = 'st_art60c2_CCNL2026_decurtazioneIndennitaComparto';
const ripartoLabels = { pending: 'Da verificare', recipient: 'Destinatario', nonRecipient: 'Non destinatario' } as const;

export function Stable2027Section({ read2026 }: { read2026: () => Promise<FundData | undefined> }) {
  const { state, dispatch, saveState } = useAppContext();
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const { annualData: annual, fondoAccessorioDipendenteData: fad } = state.fundData;
  const opening = annual.aperturaFondo2027 ?? {};
  const active = annual.risorseStabili2027 != null;
  const info = annual.risorseStabili2027 ?? {};
  const result = state.calculationResult;
  const ledger = result?.compliance.art23c2.status === 'STALE' ? undefined : result?.canonicalFund;
  const dl25 = ledger?.entries.find(entry => entry.id === 'DL25_CURRENT');
  const legacyDl25Status = active
    ? (dl25?.provenance as { priorQualification?: FundLedgerEntry['status'] } | undefined)?.priorQualification : dl25?.status;
  const model = resolveStable2027(annual, fad, legacyDl25Status);
  const overtime = resolveOvertime2027(annual, fad);
  const view = presentArt23Verification(result);
  const cessations = info.cessations ?? [];
  const closure = state.fundData.metadata?.snapshotStatus !== 'OPEN';
  const additions = model.rows.filter(row => row.qualified && !model.overlapIssue);
  const newTotal = FinancialMath.sumAll(...additions.map(row => row.newAmount), overtime.stableAddition);
  const newSubject = FinancialMath.sumAll(...additions.filter(row => !row.excluded).map(row => row.newAmount), overtime.stableAddition);
  const provisional = active && model.base != null && ledger
    ? FinancialMath.sumAll(ledger.verifiedStableTotal, model.certified ? 0 : model.base) : undefined;
  const definitive = active && ledger?.stableTotal != null && model.baseQualified && !model.overlapIssue && !overtime.stablePending && !overtime.deductionPending;
  const start = () => dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { risorseStabili2027: info } });
  const edit = (patch: Partial<Stable2027Evidence>) =>
    dispatch({ type: 'UPDATE_ANNUAL_DATA', payload: { risorseStabili2027: { ...info, ...patch } } });
  function editRow(letter: keyof NonNullable<Stable2027Evidence['rows']>, patch: Stable2027RowEvidence) {
    edit({ rows: { ...info.rows, [letter]: { ...info.rows?.[letter], confirmed: confirmationAfterEdit(patch, info.rows?.[letter]?.confirmed), ...patch } } });
  }
  function writeFad(key: keyof typeof fad, value?: number) {
    dispatch({ type: 'UPDATE_FONDO_ACCESSORIO_DIPENDENTE_DATA', payload: { [key]: value } });
  }
  function editCessations(rows: Stable2027Cessation[], confirmed = false) {
    edit({ cessations: rows, rows: { ...info.rows, e: { ...info.rows?.e, confirmed } } });
  }
  const changeCessation = (id: string, patch: Partial<Stable2027Cessation>) =>
    editCessations(cessations.map(row => row.id === id ? { ...row, ...patch } : row), confirmationAfterEdit(patch, info.rows?.e?.confirmed));
  const amount = (label: string, value: number | undefined, path: string, change: (value?: number) => void) =>
    <label>{label}<MonetaryInput acceptLocaleDecimal className={field} monetaryPath={path} value={value ?? ''}
      placeholder="Da acquisire" onChange={event => change(event.target.value === '' ? undefined : Number(event.target.value))} /></label>;
  const act = (label: string, value: string | undefined, change: (value: string) => void) =>
    <DocumentReference2027 label={label} value={value} onChange={change} />;

  return <details id="risorse-stabili-2027" className={fund2027Surface}>
    <summary className="cursor-pointer text-lg font-semibold">Risorse stabili 2027</summary>
    <div className="mt-4 space-y-4">
      <section className="space-y-2 rounded border p-3">
        <h3 className="font-semibold">Base consolidata · art. 37, comma 2</h3>
        <p>Parte stabile 2026 <strong data-testid="stable-2027-base">{money(model.base)}</strong>
          {' · '}{model.certified ? 'Stabile certificata' : model.base != null ? 'Base provvisoria' : 'Da acquisire'}</p>
        {[opening.determination, opening.schedule, opening.review, opening.conditions].filter(Boolean).map((text, index) => <p key={index}>{text}</p>)}
        {!model.certified && <p>Verifica la base nella scheda di apertura. {opening.area === 'management'
          ? 'Acquisisci il parere sul Fondo del personale non dirigente. '
          : ''}{openingRequirements(opening).join(' · ') || 'Conferma gli atti della base 2026.'}</p>}
        <button type="button" className={linkStyle} onClick={() => focusArt23Source('apertura-stabile-2026')}>Apri Parte stabile certificata 2026</button>
      </section>
      {!active ? <div className="space-y-3">
        <p>Avvia la ricostruzione dalla base 2026. Le voci storiche della stabile confluiscono nell’importo consolidato. Le nuove quote si registrano qui per differenza.</p>
        <button type="button" className={action} disabled={closure} onClick={start}>Avvia la ricostruzione della stabile</button>
      </div> : <fieldset disabled={closure || saving} className="space-y-4">
        <legend className="sr-only">Istruttoria risorse stabili 2027</legend>
        <div className="grid gap-3 md:grid-cols-2">
          {amount('Quota rilevante della base 2026 prima dei computi figurativi (€)', info.baseSubject, root + 'baseSubject', baseSubject => edit({ baseSubject }))}
          <DocumentReference2027 label="Fonte del perimetro della base 2026" value={info.baseSource} onChange={baseSource => edit({ baseSource })} />
          <p>Computo figurativo per conglobamento art. 60 <strong>{money(opening.compartment60
            ? reconcileCompartmentOpening(opening).figurative : fad[art60Key])}</strong>.
            {' '}<button type="button" className={linkStyle} onClick={() => focusArt23Source('conglobamento-apertura-2027')}>Apri il raccordo 2026–2027</button></p>
          <p>Lo scorporo già recepito concorre figurativamente alle verifiche. La base economica è quella netta riportata dal 2026.</p>
          <label>Unità destinatarie presenti al 31 dicembre 2023
            <input className={field} type="number" step="1" min="0" placeholder="Da acquisire" value={info.census ?? ''}
              onChange={event => {
                const raw = event.target.value;
                edit({ census: raw === '' ? undefined : Number(raw), rows: {
                  ...info.rows, a: { ...info.rows?.a, confirmed: false }, c: { ...info.rows?.c, confirmed: false },
                } });
              }} />
          </label>
          {act('Fonte della consistenza al 31 dicembre 2023', info.censusSource, censusSource => edit({ censusSource }))}
          {annual.entityClassification?.entityType !== 'ASP' && <label className="flex items-start gap-2">
            <input type="checkbox" checked={info.assimilated === true} onChange={event => edit({
              assimilated: event.target.checked, rows: { ...info.rows, a: { ...info.rows?.a, confirmed: false } },
            })} /> Ente assimilato alle ASP ai sensi del CCNQ
          </label>}
          {info.assimilated && act('Riscontro dell’assimilazione ad ASP', info.assimilationSource, assimilationSource => edit({ assimilationSource }))}
        </div>
        <section className="space-y-2 rounded border p-3" aria-label="Applicabilità delle lettere b) e c)">
          <h3 className="font-semibold">Riparto ex art. 43 · lettere b) e c)</h3>
          <p>Esito del riscontro <strong>{ripartoLabels[model.ripartoStatus]}</strong>{model.ripartoSource && ` · ${model.ripartoSource}`}</p>
          {model.entity === 'COMUNE' && <>
            <label>Destinazione nel riparto<select className={field} value={info.ripartoStatus ?? ''}
              onChange={event => edit({ ripartoStatus: event.target.value as Stable2027Evidence['ripartoStatus'],
                rows: { ...info.rows, b: { ...info.rows?.b, confirmed: false }, c: { ...info.rows?.c, confirmed: false } } })}>
              <option value="" disabled>Seleziona un esito</option>
              {Object.entries(ripartoLabels).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select></label>
            {act('Fonte del riscontro sul riparto', info.ripartoSource, ripartoSource => edit({ ripartoSource }))}
            <p>Se il provvedimento o l’elenco non è disponibile, lascia «Da verificare». Registra «Non destinatario» quando il riscontro documenta l’esclusione.</p>
          </>}
        </section>
        <div id="totale-stabile-2027" tabIndex={-1} className={"scroll-mt-36 " + fund2027Panel} aria-live="polite">
          <p>Nuove quote stabili documentate <strong data-testid="stable-2027-additions">{money(newTotal)}</strong>
            {' · '}quota rilevante <strong data-testid="stable-2027-new-subject">{money(newSubject)}</strong></p>
          <p>{definitive ? 'Totale stabile risultante' : 'Totale stabile provvisorio con le quote disponibili'}{' '}
            <strong data-testid="stable-2027-total">{money(definitive ? ledger?.stableTotal : provisional)}</strong></p>
          <p data-testid="stable-2027-limit">Verifica complessiva · {view.outcome}{view.forecast && ' · Previsionale'} · {view.isOverLimit ? 'Eccedenza' : 'Margine'} {view.formattedGap}</p>
          {model.certified && !model.baseQualified && <p>Completa la fonte e la quota rilevante della base prima di verificare il limite.</p>}
          {model.overlapIssue && <p role="alert">{model.overlapIssue}</p>}
          <button type="button" className={linkStyle} onClick={() => focusArt23Source('verifica-art23-2027')}>Apri la verifica complessiva del limite</button>
        </div>
        {model.rows.map(row => {
          const letter = row.letter;
          const e = info.rows?.[letter] ?? {};
          if (letter === 'd') return <Dl25Instruction2027Panel key={letter} read2026={read2026} legacyQualified={row.qualified} />;
          const config = stable2027Catalog[letter];
          const basePath = root + 'rows.' + letter + '.';
          const operative = row.qualified && !model.overlapIssue;
          const label = row.inapplicable || operative && row.absent ? 'Inapplicabile'
            : operative ? (row.gross === 0 ? 'Zero documentato' : 'Documentato') : row.gross == null ? 'Da acquisire' : 'In bozza';
          return <details id={'stabile-lettera-' + letter} className="scroll-mt-36 rounded border p-3" key={letter} data-testid={'stable-letter-' + letter}>
            <summary className="cursor-pointer font-semibold">{letter}) {config.name} · {label}{operative && !row.absent ? ' · ' + money(row.newAmount) : ''}</summary>
            <div className="mt-2 space-y-3">
              <p>{config.basis}</p>
              <p>Ai fini del limite · {letter === 'f' && !e.treatment ? 'Da qualificare' : row.excluded ? 'Esclusa' : 'Rilevante'}.</p>
              {!row.inapplicable && <>
                {letter === 'c' && <p>Valore annuo {money(model.cAnnual)} · competenza luglio–dicembre 2027 {money(row.gross)}.</p>}
                {['e', 'f', 'g'].includes(letter) && <label className="flex items-center gap-2"><input type="checkbox" checked={e.absent === true}
                  onChange={event => editRow(letter, { absent: event.target.checked })} /> Presupposto assente o facoltà non esercitata, come da riscontro</label>}
                {!e.absent && letter === 'e' && <div className="space-y-2">
                  {model.cessationRows.map((person, index) => <fieldset className="grid gap-2 rounded border p-2 md:grid-cols-2" key={person.id}>
                    <legend>Cessazione {index + 1}</legend>
                    {act('Riferimento univoco della riga del prospetto', person.reference, reference => changeCessation(person.id, { reference }))}
                    <label>Anno di cessazione<input className={field} type="number" value={person.year ?? ''} placeholder="Da acquisire"
                      onChange={event => changeCessation(person.id, { year: event.target.value === '' ? undefined : Number(event.target.value) })} /></label>
                    {(['ria', 'personal', 'thirteenth'] as const).map((key, idx) =>
                      <div key={key}>{amount(['RIA mensile (€)', 'Assegno ad personam mensile (€)', 'Quota annua di tredicesima (€)'][idx],
                        person[key], root + 'cessations.' + index + '.' + key, value => changeCessation(person.id, { [key]: value }))}</div>)}
                    <p>Valore annuo {money(person.amount)} · confluenza {person.year === 2026 ? '2027' : 'da verificare'}</p>
                    <button className={linkStyle} type="button" onClick={() => editCessations(cessations.filter(row => row.id !== person.id))}>Rimuovi cessazione {index + 1}</button>
                  </fieldset>)}
                  <button type="button" className={linkStyle} onClick={() => editCessations([...cessations, { id: crypto.randomUUID(), year: 2026 }])}>Aggiungi cessazione</button>
                  {!cessations.length && fad[stable2027FadKeys.e] != null && <p>Voce RIA del catalogo precedente {money(fad[stable2027FadKeys.e])}. Riconciliala con il prospetto delle cessazioni e il consolidato.</p>}
                </div>}
                {!e.absent && ['b', 'f', 'g'].includes(letter) && amount(
                  letter === 'b' ? 'Risorse trasferite al netto di oneri riflessi e IRAP (€)' : 'Importo stanziato per il 2027 (€)',
                  row.gross, letter === 'g' ? fadPath(stable2027FadKeys[letter]) : basePath + 'amount',
                  value => {
                    if (letter === 'g') {
                      writeFad(stable2027FadKeys[letter], value);
                      editRow(letter, {});
                    } else editRow(letter, { amount: value });
                  })}
                {letter !== 'a' && letter !== 'c' && <DocumentReference2027 label="Atto, fonte e presupposto" value={e.source} onChange={source => editRow(letter, { source })} />}
                {letter === 'g' && <button type="button" className={linkStyle}
                  onClick={() => focusArt23Source('istruttoria-art33-2027')}>Consulta l’adeguamento del limite art. 33</button>}
                {!e.absent && letter === 'f' && <div className="space-y-2">
                  <label>Trattamento ai fini del limite<select className={field} value={e.treatment ?? ''}
                    onChange={event => editRow(letter, { treatment: (event.target.value || undefined) as Stable2027RowEvidence['treatment'] })}>
                    <option value="">Da verificare</option><option value="subject">Rilevante</option><option value="excluded">Esclusa per legge</option>
                  </select></label>
                  {e.treatment === 'excluded' && <label><input type="checkbox" checked={e.exclusionVerified ?? !!e.exclusionSource?.trim()}
                    onChange={event => editRow(letter, { exclusionVerified: event.target.checked })} /> Titolo di esclusione dal limite verificato</label>}
                  {e.treatment === 'excluded' && act('Titolo di esclusione dal limite', e.exclusionSource, exclusionSource => editRow(letter, { exclusionSource }))}
                </div>}
                {!e.absent && amount('Quota già compresa nella base 2026 (€)', row.included, basePath + 'included', included => editRow(letter, { included }))}
                <p>Competenza 2027 {money(row.gross)} · già compresa {money(row.included)} · nuova iscrizione {money(operative ? row.newAmount : null)}
                  {' · '}quota rilevante {money(operative ? row.excluded ? 0 : row.newAmount : null)}.</p>
                {row.issue && <p className="text-sm text-amber-900">{row.issue}</p>}
                <button type="button" className={action} disabled={!!row.issue || operative}
                  onClick={() => editRow(letter, { confirmed: true })}>Conferma voce {letter}</button>
              </>}
            </div>
          </details>;
        })}
        <section data-testid="stable-letter-h" className="space-y-2 rounded border p-3">
          <h3 className="font-semibold">h) {stable2027Catalog.h.name}</h3>
          <p>{stable2027Catalog.h.basis} Rilevante ai fini del limite.</p>
          <p>Già compresa {annual.straordinario2027?.stable?.confirmed && annual.straordinario2027.stable.consolidated
            ? money(fad[overtimeFadKeys.stable]) : annual.straordinario2027?.stable?.confirmed ? money(0) : 'Da verificare nella scheda straordinario'}
            {' · '}Nuova quota confermata {overtime.stableAddition > 0 ? money(overtime.stableAddition) : 'Nessuna nuova quota confermata'}.</p>
          {annual.straordinario2027?.stable?.act && <p>{annual.straordinario2027.stable.act}</p>}
          <button type="button" className={linkStyle} onClick={() => focusArt23Source('risorse2027-straordinario')}>Apri la scheda straordinario</button>
        </section>
        <button type="button" className={linkStyle} onClick={() => focusArt23Source('variabili-decurtazioni-2027')}>Prosegui a Risorse variabili e decurtazioni</button>
        <button type="button" className={linkStyle} onClick={() => focusArt23Source('prospetto-costituzione-2027')}>Apri il prospetto di costituzione 2027</button>
        <button type="button" className={action} onClick={async () => {
          setNotice('');
          setSaving(true);
          try {
            const saved = await saveState();
            setNotice(saved.success ? 'Risorse stabili salvate nella pratica 2027.' : saved.error ?? 'Salvataggio da verificare.');
          } finally { setSaving(false); }
        }}>Salva risorse stabili</button>
        {notice && <p role="status">{notice}</p>}
      </fieldset>}
    </div>
  </details>;
}
