import { fundLabel, fundMessage } from '../../domain/fundMessages';
import { useMemo } from 'react';
import type { CalculationResult } from '../../domain/calculationResult';
import type { FundData } from '../../domain/types';
import { projectProvenance, type ProvenanceContext } from '../../domain/provenance';
import { formatCurrency } from '../../utils/formatters';

const labels: Record<string, string> = {
  VALID: 'Determinato', MISSING: 'Dato mancante', UNDETERMINED: 'Non determinabile', INVALID: 'Dato invalido',
  MANUAL: 'Inserito dall’operatore', CALCULATED: 'Calcolato', FACULTATIVE: 'Scelta facoltativa',
  AVAILABLE: 'Riferimento disponibile', NOT_REQUIRED: 'Non richiesto',
  SUBJECT: 'Soggetto al limite', EXCLUDED: 'Escluso dal limite', FIGURATIVE: 'Solo computo del limite',
};
const references: Record<number, string> = {
  1: 'Determinazione di costituzione del Fondo e prospetto riepilogativo delle risorse.',
  2: 'Prospetto delle risorse stabili e atti di consolidamento degli incrementi.',
  3: 'Prospetto delle risorse variabili, atti di stanziamento e somme recuperate per annualità.',
  4: 'Prospetto di verifica del limite complessivo del trattamento accessorio dell’ente.',
  5: 'Prospetto delle risorse escluse e disposizione che giustifica ciascuna esclusione.',
  6: 'Atti relativi al limite 2016, dati retributivi del 2018 e prospetti del personale in unità equivalenti.',
  7: 'Verifica del limite e confronto con le risorse dell’anno di riferimento.',
  8: 'Disposizioni che disciplinano le esclusioni e le somme considerate ai soli fini della verifica.',
  9: 'Rilievi da riscontrare prima della definizione del Fondo.',
  10: 'Atti e prospetti a sostegno delle singole risorse, riportati nel dettaglio delle voci.',
  11: 'Criteri di determinazione e riferimenti contrattuali riportati nel dettaglio delle voci.',
  12: 'Provvedimenti con cui l’ente ha disposto gli incrementi facoltativi.',
  13: 'Atto di indirizzo dell’ente e contratto collettivo integrativo.',
  14: 'Prospetto delle destinazioni, impieghi già vincolati ed economie.',
  15: 'Elenco degli atti e dei documenti da acquisire riportato in fondo alla sezione.',
};

const inputLabels: Record<string, string> = {
  'annualData.ccnl2024.monteSalari2021': 'Monte salari 2021',
  'annualData.fondoStabile2016PNRR': 'Parte stabile del Fondo 2016',
  'annualData.pnrrExerciseDecision': 'Decisione sull’incremento PNRR',
  'fondoAccessorioDipendenteData.vn_art58c2_CCNL2026_incremento022_MS2021': 'Quota dello 0,22% destinata al Fondo',
  'fondoAccessorioDipendenteData.vn_dl13_art8c3_incrementoPNRR_max5stabile2016': 'Importo destinato al Fondo per il PNRR',
  'fondoAccessorioDipendenteData.st_incrementoDL25_2025': 'Incremento previsto dal D.L. 25/2025',
};
const amounts: Record<string, string> = {
  alreadyRecognizedAmount: 'Somme già riconosciute', requestedRecoveryAmount: 'Recupero richiesto',
  alreadyRecognizedEqAmount: 'Somme già riconosciute per le EQ', requestedEqRecoveryAmount: 'Recupero richiesto per le EQ',
  maximumAvailable: 'Importo massimo disponibile', amountApplied: 'Importo applicato',
  recoveryAmount: 'Recupero riconosciuto', remainingResidual: 'Residuo dopo il recupero',
  included: 'Importo già compreso nella base', monteSalari2021: 'Monte salari 2021',
};
function AdministrativeDetails({ value }: { value: unknown }) {
  if (!value || typeof value !== 'object') return null;
  const facts = value as Record<string, unknown>;
  return <>{Object.entries(amounts).map(([field, label]) => {
    const amount = facts[field];
    return typeof amount === 'number' && Number.isFinite(amount)
      ? <p key={field}>{label} · {formatCurrency(amount)}</p> : null;
  })}
  {typeof facts.act === 'string' && <p>Atto di riferimento · {facts.act}</p>}
  {typeof facts.determination === 'string' && <p>Determinazione · {facts.determination}</p>}
  {typeof facts.legalExclusion === 'string' && <p>Presupposto dell’esclusione · {facts.legalExclusion}</p>}
  {typeof facts.qualifiedResidualReference === 'string' && <p>Atto relativo al residuo · {facts.qualifiedResidualReference}</p>}
  {typeof facts.eqPerformanceClauseSource === 'string' && <p>Clausola sulla performance delle EQ · {facts.eqPerformanceClauseSource}</p>}
  {typeof facts.source === 'string' && <p>Fonte · {facts.source}</p>}
  {typeof facts.reason === 'string' && <p>{fundMessage(facts.reason)}</p>}
  {typeof facts.instructionStatus === 'string' && <p>Decisione sul recupero · {fundLabel(facts.instructionStatus)}</p>}
  </>;
}

/** Consultation only, including CLOSED. No mutation callback or local calculation. */
export function ProvenancePanel({ result, data, context }: {
  result?: CalculationResult; data: FundData; context: ProvenanceContext;
}) {
  const model = useMemo(() => projectProvenance(result, data, context), [result, data, context]);
  const components = new Map(result?.canonicalFund?.entries.map(entry => [entry.id, entry.component]));
  return <section aria-labelledby="provenance-title" className="space-y-4 border border-slate-200 rounded-[8px] p-4 bg-white text-[13.5px] text-slate-800">
    <h3 id="provenance-title" className="text-base font-semibold text-slate-900">Origine degli importi e verifiche RSU</h3>
    <p>Competenza del calcolo: {model.year ?? 'Dato mancante'}. Stato: {labels[model.status]}.
      Per le voci da completare, acquisire i dati e gli atti indicati.</p>
    <details><summary>Proprietà, autore e dati di supporto</summary>
      <dl><dt>Proprietario dell’ente</dt><dd>{model.identity.ownerId ?? 'Dato mancante'}</dd>
        <dt>Autore registrato</dt><dd>{model.identity.actor ? `${model.identity.actor.action === 'CLOSURE' ? 'Chiusura' : 'Trasferimento'}: ${model.identity.actor.reference}` : 'Non disponibile; non dedotto dal proprietario'}</dd>
        <dt>Ruolo dell’utente corrente</dt><dd>{model.identity.currentRole ? fundLabel(model.identity.currentRole) : 'Non disponibile'} — dal profilo corrente</dd>
        <dt>Annualità 0,22% considerate</dt><dd>{model.metadata.annualita022Considerate ?? 'Non determinabile'} — dato descrittivo ricavato dall’istruttoria</dd>
        <dt>Margine Art. 23</dt><dd>{model.metadata.art23Margin === null ? 'Non determinabile' : formatCurrency(model.metadata.art23Margin)}</dd></dl>
      {model.metadata.stale.length > 0 && <p>Dati di supporto storici incoerenti ignorati: {model.metadata.stale.length}. Gli importi mostrati derivano dal calcolo corrente.</p>}
    </details>
    <ol className="space-y-3">{model.questions.map(q => <li key={q.number} data-rsu-question={q.number}>
      <h4 className="font-semibold">{q.number}. {q.subject}</h4>
      <p>{labels[q.status]}{q.value !== null ? ` — ${formatCurrency(q.value)}` : ''}</p><p>{q.explanation}</p>
      <details><summary>Atti e dati da consultare</summary>
        <p>{references[q.number]}</p>
        {q.number === 4 && result?.compliance.art23c2?.comparisonReady && Object.entries({
          comparto: 'Personale dipendente', eq: 'Elevate qualificazioni', segretario: 'Segretario',
          dirigenza: 'Dirigenza', straordinario: 'Lavoro straordinario', altreVoci: 'Altre risorse',
        }).map(([field, label]) => {
          const amount = (q.details[0]?.value as Record<string, unknown> | undefined)?.[field];
          return typeof amount === 'number' && Number.isFinite(amount) && <p key={field}>{label} · {formatCurrency(amount)}</p>;
        })}
        {q.number === 6 && result?.compliance.art23c2?.status !== 'STALE' && <>
          {result?.compliance.art23c2?.review2027?.initialLimit != null && <p>Limite storico 2016 · {formatCurrency(result.compliance.art23c2.review2027.initialLimit)}</p>}
          {result?.compliance.art23c2?.review2027?.art33 != null && <p>Adeguamento per variazione del personale · {formatCurrency(result.compliance.art23c2.review2027.art33)}</p>}
        </>}
        {q.number === 7 && result?.compliance.checks?.map(check => <p key={check.id}>{fundMessage(check.messaggio)}</p>)}
        {[2, 3, 5, 8, 12].includes(q.number) && model.rows.filter(row =>
          q.number === 5 ? row.inclusion === 'EXCLUDED' : q.number === 8 ? row.inclusion === 'FIGURATIVE'
          : q.number === 12 ? row.mode === 'FACULTATIVE'
          : components.get(row.entryId) === (q.number === 2 ? 'STABLE' : 'VARIABLE')
        ).map(row => <p key={row.entryId}>{row.description} · {row.status === 'VALID' && row.amount != null
          ? formatCurrency(row.amount) : labels[row.status]} {row.normativeReference}</p>)}
      </details>
    </li>)}</ol>
    <details><summary>Dettaglio delle voci e dei dati utilizzati</summary>
      {model.rows.length === 0 && <p>Dati del Fondo non disponibili.</p>}
      {model.rows.map(row => <article key={row.entryId} data-provenance-entry={row.entryId} className="border-t py-3">
        <h4 className="font-semibold">{row.description}</h4>
        <p>{labels[row.mode]}; {labels[row.status]}; {labels[row.inclusion]}.
          {row.status === 'VALID' && row.amount !== null ? ` Importo: ${formatCurrency(row.amount)}.` : ' Importo definitivo non disponibile.'}</p>
        <p>Competenza: {row.competenceYear ?? 'Mancante'}; origine: {row.originYear ?? 'Non registrata'}; riconoscimento: {row.recognitionYear ?? 'Mancante'}.</p>
        <p>Criterio di calcolo · {row.calculation ?? 'Da documentare'}. Riferimento · {row.normativeReference ?? 'Mancante'}.</p>
        {row.documentation.map((d, i) => <p key={i}>{d.label}: {labels[d.status]}{d.reference ? ` — ${d.reference}` : ''}.</p>)}
        <details><summary>Dati e atti di riferimento</summary>
          <p>Origine della voce · {fundLabel(row.source)}</p>
          {row.input.map(({path, value}) => value && typeof value === 'object'
            ? <AdministrativeDetails key={path} value={value} />
            : <p key={path}>{inputLabels[path] ?? row.description} · {typeof value === 'number'
              ? formatCurrency(value) : typeof value === 'string' ? fundLabel(value) : 'Dato non indicato'}</p>)}
          <AdministrativeDetails value={row.lineage} />
        </details>
      </article>)}
    </details>
    <h4 className="font-semibold">Atti e documenti da acquisire</h4>
    <ul>{model.support.map(d => <li key={d.dataPath}>{d.label}: {labels[d.status]}{d.reference ? ` — ${d.reference}` : ''}.</li>)}</ul>
    <p>Un riferimento registrato o un importo inserito non attesta la verifica del documento.</p>
  </section>;
}
