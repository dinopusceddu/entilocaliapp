import { fundMessage } from '../domain/fundMessages';
import { documentReminder } from '../domain/documentReferences2027';
import type { CalculationResult, FundData } from '../domain';
import { allocationInstitutes } from '../domain/allocation2027';
import { presentArt23Verification } from '../domain/art23Verification';
import { current2027Labels } from '../domain/current2027';
import { reconcileCompartmentOpening } from '../domain/compartmentOpening2027';
import { openingRequirements } from '../domain/fundOpening2027';
import { compareConstitution2027, constitutionReport2027, constitutionSource2027 } from '../logic/calculation/constitutionReport2027';
import { resolveAllocation2027 } from '../logic/distribution/allocation2027';
import { constitutionAdoptionLabel, isAdoptedConstitution } from '../logic/distribution/uses2027';
import { buildDeterminaCostituzione2027, type Determina2027Document } from '../services/templates/determinaCostituzione2027';
import { formatCurrency } from '../utils/formatters';

export type Document2027Kind = 'DETERMINA' | 'RELAZIONE' | 'PROSPETTO';
export type DocumentCell = string | number | undefined;
export type DocumentSection2027 = { title: string; headers: string[]; rows: DocumentCell[][] };
export type DocumentTarget2027 = { tab: string; id: string; path: string };
export type DocumentNotice2027 = { fact: string; effect: string; action: string; target: DocumentTarget2027 };
export type FundDocument2027 = {
  title: string; entity: string; year: 2027; status: string; draft: boolean;
  introduction: string; sections: DocumentSection2027[]; notices: DocumentNotice2027[];
  determina2027?: Determina2027Document;
};
export type FundDossier2027 = Record<Document2027Kind, FundDocument2027>;
export const displayDocumentCell = (value: DocumentCell) => value == null || value === '' ? 'Da acquisire'
  : typeof value === 'number' ? formatCurrency(value) : value;
const metrics = (title: string, rows: DocumentCell[][]): DocumentSection2027 => ({ title, headers: ['Voce', 'Importo o riscontro'], rows });
const personnel = (id: string, section: string): DocumentTarget2027 => ({ tab: 'fondoDipendenti', id, path: 'Costituzione → Personale → ' + section });
const distribution = (id: string, section: string): DocumentTarget2027 => ({ tab: 'distribuzioneRisorse', id, path: 'Distribuzione → ' + section });
const openingTarget = personnel('apertura-stabile-2026', 'Parte stabile certificata 2026');
const constitutionTarget = personnel('prospetto-costituzione-2027', 'Prospetto di costituzione 2027');
const limitTarget = personnel('verifica-art23-2027', 'Verifica complessiva del limite');
const allocationPath = 'Prospetto di utilizzo 2027';
const allocationTarget = distribution('prospetto-utilizzo-2027', allocationPath);
const cents = (n?: number) => n == null ? undefined : n / 100;
const joined = (...rows: (string | undefined)[]) => rows.filter(item => item?.trim()).join(' · ');
const refs = (row: unknown) => (row ?? {}) as { act?: string; source?: string; title?: string };
const needs = (fact: string, effect: string, action: string, target: DocumentTarget2027): DocumentNotice2027 => ({ fact, effect, action, target });

export function presentFundDossier2027(fund: FundData, result?: CalculationResult | null, entity?: string): FundDossier2027 {
  const annual = fund.annualData;
  const opening = annual.aperturaFondo2027 ?? {};
  const history = fund.historicalData.quadroStorico2016;
  const scorporo = reconcileCompartmentOpening(opening);
  const metadata = annual.documentMetadata;
  const constitu = constitutionReport2027(result);
  const allocation = resolveAllocation2027(fund, result);
  const { uses, proposal, agreed } = allocation;
  const art23 = presentArt23Verification(result);
  const check = result?.compliance?.art23c2;
  const review = constitu.stale ? undefined : check?.review2027;
  const partitions = result && !constitu.stale ? constitu : undefined;
  const comparison = partitions && compareConstitution2027(partitions, annual.costituzione2027?.enactedTotal);
  const openingIssues: DocumentNotice2027[] = [];
  if (opening.area === 'management') openingIssues.push(needs(
    (opening.review ? 'Il documento «' + opening.review + '»' : 'Il verbale allegato') + ' riguarda il personale dirigente.', 'Riscontro sulla parte stabile del comparto da completare.',
    'Acquisisci il parere sul Fondo del personale non dirigente.', openingTarget));
  if (opening.conditions) openingIssues.push(needs('Condizioni del verbale ' + (opening.review ?? 'dell’organo di revisione'),
    'La base 2026 resta condizionata finché i riscontri sono aperti.', opening.conditions, openingTarget));
  for (const action of openingRequirements(opening)) if (!(opening.area === 'management' && /Riscontro per il personale|parere sul Fondo del personale/i.test(action)))
    openingIssues.push(needs('Riscontro sull’apertura del Fondo', 'Parte stabile 2026 da qualificare.', action, openingTarget));
  if (opening.missingEvidence?.trim()) openingIssues.push(needs('Promemoria per la firma', 'Riscontro documentale 2026.', opening.missingEvidence, openingTarget));
  if (opening.fundNotes) openingIssues.push(needs('Prospetto del Fondo 2026', 'Il rilievo resta riferito al Fondo 2026.', opening.fundNotes, openingTarget));
  if (opening.limitNotes) openingIssues.push(needs('Prospetto del limite 2026', 'Il rilievo resta riferito al tetto adeguato.', opening.limitNotes, openingTarget));
  if (history?.missingEvidence) openingIssues.push(needs('Quadro storico 2016', 'Dato storico da riconciliare.',
    history.missingEvidence, personnel('quadro-storico-2016', 'Quadro storico 2016')));
  if (history?.adjustedNotes || (history?.adjustedOther != null && history.adjustedReported != null && history.adjustedOther !== history.adjustedReported)) {
    const difference = history.adjustedOther != null && history.adjustedReported != null
      ? Math.abs(Math.round(history.adjustedReported * 100) - Math.round(history.adjustedOther * 100)) / 100 : undefined;
    openingIssues.push(needs('Tetto adeguato nel quadro storico', difference == null ? 'Tetto adeguato da verificare.' : 'Scarto sul tetto adeguato ' + formatCurrency(difference) + '.',
      history.adjustedNotes || 'Riconcilia i prospetti e acquisisci il documento di calcolo.', personnel('quadro-storico-2016', 'Quadro storico 2016')));
  }

  const scorporoTarget = personnel('conglobamento-apertura-2027', 'Parte stabile certificata 2026 → Conglobamento Indennità di Comparto');
  const constitutionNotices = [...openingIssues, ...(opening.source ? [...scorporo.blocking, ...scorporo.open].map(action =>
    needs('Scorporo indennità di comparto 2026', scorporo.difference
      ? 'Scostamento calcolo meno atto ' + formatCurrency(scorporo.difference) + '. Base riportata conservata.'
      : scorporo.status + '.', action, scorporoTarget)) : [])];
  if (!uses.constituted) constitutionNotices.push(needs('Atto di costituzione 2027', 'Il totale resta istruttorio.',
    constitu.stale ? 'Ricalcola il Fondo dopo le modifiche.'
      : !isAdoptedConstitution(annual) ? 'Verifica l’atto e registra lo stato di adozione nel prospetto.'
      : 'Riconcilia il totale netto dell’atto con il prospetto di costituzione.', constitutionTarget));
  for (const row of constitu.report.rows.filter(row => row.status !== 'VALID'))
    constitutionNotices.push(needs(row.description, 'Importo da qualificare prima dell’uso del prospetto.',
      row.reason ? fundMessage(row.reason) : 'Acquisire l’importo e il titolo della voce.', personnel(constitutionSource2027(row.id, row.component, row.operation), row.description)));

  const reminder = documentReminder(fund);
  if (reminder) constitutionNotices.push(needs('Promemoria per la firma', 'Estremi facoltativi in bozza.', reminder, openingTarget));
  const limitNotices: DocumentNotice2027[] = [];
  if (!art23.ready || art23.forecast || art23.isOverLimit) limitNotices.push(needs(art23.label,
    art23.isOverLimit ? 'Eccedenza ' + art23.formattedGap + '.' : 'Riscontro sul limite ancora da completare.',
    art23.guidance || (art23.forecast ? 'Verifica i dati a consuntivo.' : 'Riesamina le quote rilevanti e i rispettivi atti.'), limitTarget));
  for (const issue of review?.issues ?? []) limitNotices.push(needs('Determinazione del limite applicabile',
    'Limite o margine da verificare.', issue.message,
    issue.source === 'historical' ? personnel('quadro-storico-2016', 'Quadro storico 2016')
      : issue.source === 'art33' ? personnel('istruttoria-art33-2027', 'Adeguamento per variazione del personale')
        : { tab: 'fondoSegretario', id: 'risorse2027-segretario', path: 'Costituzione → Segretario' }));
  for (const component of review?.rows ?? []) for (const action of component.issues)
    limitNotices.push(needs(current2027Labels[component.id], 'Quota rilevante o esclusione da verificare.', fundMessage(action),
      (component.id === 'eq' || component.id === 'segretario' || component.id === 'dirigenza') && !component.notApplicable
        ? { tab: { eq: 'fondoEQ', dirigenza: 'fondoDirigenza', segretario: 'fondoSegretario' }[component.id],
          id: 'risorse2027-' + component.id, path: 'Costituzione → ' + current2027Labels[component.id] }
        : personnel(
          'risorse2027-' + component.id,
          component.id === 'dipendente'
            ? 'Prospetto di costituzione 2027 → Conferma Fondo dipendenti'
            : current2027Labels[component.id]
        )));

  const utilizationNotices = uses.issues.map(issue => needs(issue.title, 'Disponibilità in simulazione.', issue.message,
    issue.source === 'prospetto-costituzione-2027' ? constitutionTarget : distribution(issue.source, 'Risorse disponibili per la contrattazione → ' + issue.title)));
  for (const issue of allocation.issues) {
    const row = allocation.rows.find(item => item.id === issue.target);
    const title = row?.institute ? allocationInstitutes[row.institute].title : 'Riparto 2027';
    utilizationNotices.push(needs(title, 'Destinazione da riesaminare.', issue.message,
      distribution(row ? 'riparto-' + issue.target : issue.target, allocationPath + ' → ' + title)));
  }
  for (const [phase, control] of [['Proposta', proposal], ['Accordo', agreed]] as const) {
    if (phase === 'Accordo' && !allocation.hasAgreement) continue;
    if (control.performanceGap) {
      const row = allocation.rows.find(item => item.source === 'variable' && (item.institute === 'organisational' || item.institute === 'individual'));
      utilizationNotices.push(needs(phase + ' · Quota di performance inferiore al 30%',
        'Carenza ' + formatCurrency(control.performanceGap / 100) + '.', 'Correggi la quota variabile destinata alla performance.',
        distribution(row ? 'riparto-' + row.id : 'destinazioni-riparto-2027', allocationPath + ' → Premi per la performance')));
    }
    if (control.majorityGap) utilizationNotices.push(needs(phase + ' · Parte prevalente alle lettere a)–f)',
      'Carenza ' + formatCurrency(control.majorityGap / 100) + '.', 'Rivedi le destinazioni della variabile alle lettere a)–f).',
      distribution('destinazioni-riparto-2027', allocationPath + ' → Destinazioni per istituto')));
  }
  const accordComplete = allocation.hasAgreement && agreed.freeBalance === 0 && agreed.restrictions.every(item => !item.unassigned);
  if (!accordComplete) utilizationNotices.push(needs(allocation.hasAgreement ? 'Riparto concordato parziale' : 'Riparto da concordare',
    'Il prospetto conserva gli importi proposti e quelli già registrati per accordo e liquidazione.',
    allocation.hasAgreement ? 'Completa gli importi concordati sulla base del contratto integrativo sottoscritto.'
      : 'Acquisisci il contratto integrativo sottoscritto e registra le destinazioni concordate.', allocationTarget));

  const usageDraft = allocation.simulation || !accordComplete || !!(agreed.performanceGap || agreed.majorityGap || allocation.issues.length);
  const usageStatus = allocation.simulation ? 'BOZZA · Simulazione della disponibilità'
    : usageDraft ? 'BOZZA · Proposta e riscontri di utilizzo' : 'Riparto concordato documentato';

  const metadataSection = metrics('Estremi degli atti e dei riscontri', [
    ['Nota generale', metadata?.notaGenerale],
    ['Determinazione 2027', joined(metadata?.numeroDetermina, metadata?.dataDetermina)],
    ['Riferimento all’atto di costituzione 2027', annual.costituzione2027?.constitutiveAct],
    ['Stato di adozione', constitutionAdoptionLabel(annual)],
    ...(annual.costituzione2027?.revisionHistory ?? []).map(row => ['Atto precedente e motivazione della rettifica', joined(row.act, row.numeroDetermina && 'Determina n. ' + row.numeroDetermina, row.dataDetermina && 'del ' + row.dataDetermina, formatCurrency(row.total), row.reason, 'Rettifica avviata il ' + new Date(row.openedAt).toLocaleDateString('it-IT'))]),
    ['Delibera Giunta 2027', joined(metadata?.numDeliberaGc, metadata?.dataDeliberaGc)],
    ['Verbale revisori 2027', joined(metadata?.numVerbaleRevisori, metadata?.dataVerbaleRevisori)],
    ['Esito del parere 2027', metadata?.opinionOutcome === 'FAVORABLE' ? 'Favorevole documentato'
      : metadata?.opinionOutcome === 'UNFAVORABLE' ? 'Sfavorevole documentato' : metadata?.opinionOutcome === 'OTHER' ? 'Altro esito registrato' : undefined],
    ['Trasmissione', metadata?.transmissionStatus === 'DOCUMENTED_SENT' ? 'Trasmissione documentata' : undefined],
    ['Firma o ufficio responsabile', metadata?.firmaDigitale],
    ['Stabile 2026 proposta all’apertura', opening.stableAmount],
    ['Atto 2026 e prospetto della stabile', joined(opening.determination, opening.schedule)],
    ['Verbale revisore 2026', joined(opening.review, opening.area === 'management' ? 'Area dirigenza' : opening.area === 'employees' ? 'Comparto non dirigente' : undefined)],
    ...(opening.previousAct ? [['Prima costituzione 2026', opening.previousAct]] : []),
  ]);
  const constitutionSection = metrics('Prospetto A · Costituzione del Fondo', [
    ['Parte stabile prima delle decurtazioni', partitions?.stable],
    ['Parte variabile prima delle decurtazioni', partitions?.variable],
    ['Totale prima delle decurtazioni', partitions?.expenses],
    ['Decurtazioni documentate', partitions?.reductionAmount],
    [partitions?.total != null ? 'Fondo dopo le decurtazioni' : 'Subtotale delle sole voci verificate', partitions?.total ?? partitions?.verifiedEconomicTotal],
    ...(!annual.costituzione2027 && opening.stableAmount != null
      ? [['Base 2026 riportata per la simulazione', opening.stableAmount]]
      : comparison?.provisional && comparison.fund != null
        ? [['Simulazione con gli importi disponibili', comparison.fund]] : []),
    ['Totale netto indicato nell’atto', annual.costituzione2027?.enactedTotal],
    [comparison?.provisional ? 'Scostamento provvisorio rispetto all’atto' : 'Scostamento rispetto all’atto',
      comparison?.difference != null ? `${formatCurrency(Math.abs(comparison.difference))} · ${comparison.direction}`
        : annual.costituzione2027?.enactedTotal == null ? 'Totale dell’atto da acquisire' : 'Fondo da calcolare'],
    ['Parte stabile netta', partitions?.ledger?.stableTotal ?? undefined], ['Parte variabile netta', partitions?.ledger?.variableTotal ?? undefined],
    [partitions?.subjectPending ? 'Subtotale rilevante del comparto' : 'Comparto rilevante per il limite', partitions?.knownSubject],
    ['Stato della costituzione', uses.constituted ? 'Fondo costituito' : 'BOZZA · Costituzione da completare'],
  ]);
  const scorporoSection = metrics('Raccordo art. 60 · Scorporo 2026 e base 2027', [
    ['Esito del riscontro', scorporo.status], ['Riduzione calcolata sui destinatari al 1° gennaio 2026', scorporo.analytic],
    ['Fonte del prospetto del personale', scorporo.evidence?.rosterSource], ['Riduzione riportata nell’atto 2026', scorporo.act],
    ['Fonte dell’atto 2026', scorporo.evidence?.actSource], ['Quota già recepita nella stabile 2026', scorporo.included],
    ['Scostamento calcolo meno atto', scorporo.difference], ['Parte stabile lorda prima di tutte le decurtazioni', scorporo.gross],
    ['Altre decurtazioni', scorporo.otherDeductions], ['Stabile prima del solo scorporo', scorporo.beforeScorporo],
    ['Fonte della quadratura della stabile 2026', scorporo.evidence?.stockSource], ['Stabile netta riportata al 2027', opening.stableAmount],
    ['Ulteriore decurtazione nel 2027', scorporo.additional], ['Computo figurativo per art. 23 e D.L. 25/2025', scorporo.figurative],
    ...(scorporo.evidence?.corrections ?? []).map(row => ['Rettifica documentata', joined(formatCurrency(row.from), formatCurrency(row.to), row.act, row.reason)]),
  ]);
  const entries: DocumentSection2027 = { title: 'Voci di costituzione e relative fonti',
    headers: ['Voce', 'Importo con segno', 'Trattamento', 'Fonte e atto'],
    rows: (partitions?.report.rows ?? []).filter(row => row.amount !== 0 || row.status !== 'VALID').map(row => [
      refs(row.provenance).title || row.description, row.signedAmount ?? undefined,
      row.art23Treatment === 'SUBJECT' ? 'Rilevante' : row.art23Treatment === 'EXCLUDED' ? 'Esclusa' : 'Da qualificare',
      joined(refs(row.provenance).act ?? refs(row.provenance).source, row.normativeRef, row.reason && fundMessage(row.reason)),
    ]) };
  const limit = metrics('Prospetto B · Verifica complessiva del limite', [
    ['Limite iniziale 2016', review?.initialLimit], ['Fonte del limite storico e perimetro', joined(history?.source, history?.perimeter)],
    ['Adeguamento per variazione del personale', review?.art33], ['Fonte dell’adeguamento', annual.art33Evidence?.staff2027Source],
    ...(review?.secretaryNeutralization != null ? [['Neutralizzazione del segretario', review.secretaryNeutralization],
      ['Fonte neutralizzazione', review.secretaryHistoricalSource]] : []),
    ['Limite applicabile', (art23.ready || review?.limitReady) ? check?.limite : undefined],
    ['Risorse complessive rilevanti per il limite', art23.ready ? check?.valoreSoggetto : review?.documentedSubtotal ?? undefined],
    ['Esito', art23.label], [art23.isOverLimit ? 'Eccedenza' : 'Margine', art23.ready ? Math.abs(check!.delta) : undefined],
  ]);
  const components: DocumentSection2027 = { title: 'Componenti dell’ente e quote escluse',
    headers: ['Componente', 'Quota rilevante', 'Quota esclusa', 'Riscontro'],
    rows: (review?.rows ?? []).map(row => [current2027Labels[row.id], row.notApplicable ? 'Inapplicabile' : row.hasInput ? row.subject : undefined,
      row.notApplicable ? 'Inapplicabile' : row.hasInput ? row.excluded : undefined, joined(row.evidence?.source, row.evidence?.reason, row.status)]) };
  const utilization = metrics('Prospetto C · Utilizzi e disponibilità per la contrattazione', [
    ['Stato del riparto', usageStatus],
    ['Fondo dopo le decurtazioni', constitu.stale ? undefined : uses.total],
    [constitu.stale ? 'Oneri fissi · da ricalcolare' : uses.fixedReportLabel, constitu.stale ? undefined : uses.fixedReportAmount],
    ...(uses.released > 0 ? [['Somme liberate già riconciliate', constitu.stale ? undefined : uses.released]] as DocumentCell[][] : []),
    ...(uses.residueTotal > 0 ? [['Residui riutilizzabili', constitu.stale ? undefined : uses.residueTotal]] as DocumentCell[][] : []),
    ['Disponibile per gli utilizzi', constitu.stale ? undefined : uses.available], ['Vincoli riservati', uses.restricted],
    ['Disponibilità da ripartire', constitu.stale ? undefined : uses.free], ['Stabile libera', constitu.stale ? undefined : uses.stableFree],
    ['Variabile libera', constitu.stale ? undefined : uses.variableFree],
    ['Contratto integrativo', annual.riparto2027?.agreement],
    ['Proposta sulle risorse libere', cents(proposal.unrestricted)], ['Proposta e vincoli riservati', cents(proposal.reconciled)],
    ['Concordato registrato', allocation.hasAgreement ? cents(agreed.allocated) : undefined],
    ...(annual.riparto2027?.phase === 'distribution' || annual.riparto2027?.closeout || allocation.rows.some(row => row.paid != null) ? [
      ['Liquidato registrato', allocation.rows.some(row => row.paid != null) ? cents(allocation.paid) : undefined],
      ['Ancora da liquidare', allocation.hasAgreement ? cents(allocation.outstanding) : undefined],
      ['Prospetto contabile di consuntivo', allocation.closeout.act],
      ['Quadratura a consuntivo', allocation.closeout.status === 'AUTOMATICO' ? 'Economie calcolate automaticamente'
        : allocation.closeout.status === 'QUADRATO' ? 'Quadrato'
        : allocation.closeout.status === 'SCOSTAMENTO' ? 'Scostamento da riconciliare' : 'Da verificare'],
      ['Economie sul concordato', cents(allocation.closeout.savingsOnAgreed)],
      ['Economie calcolate', cents(allocation.closeout.expectedSavings)],
      ...(allocation.closeout.declaredSavings != null ? [
        ['Economie dichiarate', cents(allocation.closeout.declaredSavings)],
        ['Differenza rispetto al prospetto contabile', cents(allocation.closeout.difference)],
      ] as DocumentCell[][] : []),
      ...(allocation.closeout.budget > 0 ? [['Quote finanziate fuori dal Fondo', cents(allocation.closeout.budget)]] as DocumentCell[][] : []),
    ] as DocumentCell[][] : []),
  ]);
  const allowance = metrics('Indennità di comparto ancora a carico del Fondo', [
    ['Quota residua · colonna 4 tabella C del CCNL 23 febbraio 2026', uses.allowance.complete ? uses.allowance.ordinaryFirst + uses.allowance.ordinarySecond : undefined],
    ['Incremento dal 1° luglio 2027 · art. 36-bis CCNL 28 ottobre 2026', uses.allowance.complete ? uses.allowance.increment : undefined],
    ['Fonte e periodo', joined(annual.utilizzi2027?.fixed?.allowance?.source, annual.utilizzi2027?.fixed?.allowance?.period)],
    ...(uses.allowance.incrementEstimated ? [['Stato dell’incremento', 'Stima · verifica il riparto e il relativo decreto per il Comune']] : []),
  ]);
  const fixed: DocumentSection2027 = { title: 'Oneri già spettanti e vincoli',
    headers: ['Voce e destinazione', 'Importo', 'Fonte, atto o verifica'],
    rows: [
      ...uses.rows.map(row => [row.title, constitu.stale ? undefined : row.effective,
        joined(constitu.stale ? 'Da ricalcolare' : row.amountStatus,
          annual.utilizzi2027?.fixed?.[row.kind]?.source, annual.utilizzi2027?.fixed?.[row.kind]?.period,
          ...(!constitu.stale ? row.issues : []))]),
      ...uses.restrictions.map(row => [row.destination, row.amount, row.act]),
      ...uses.residues.filter(row => !row.issue).map(row => ['Residuo ' + row.year + (row.restriction ? ' · ' + row.restriction : ''), row.amount, joined(row.reference, row.act)]),
    ] };
  const destinations: DocumentSection2027 = { title: 'Destinazioni per istituto',
    headers: ['Istituto e fonte di finanziamento', 'Proposto', 'Concordato', 'Liquidato', 'Da liquidare', 'Atti e vincolo'],
    rows: allocation.rows.map(row => {
      const source = allocation.sources.find(item => item.id === row.source);
      return [joined(row.institute ? allocationInstitutes[row.institute].title : 'Istituto da indicare', source?.name,
        source?.allowed === 'statutory' ? source.normativeSource : undefined,
        source?.component === 'STABLE' ? 'Stabile' : source ? 'Variabile' : undefined, source ? String(source.year ?? 2027) : undefined),
      row.proposed, row.agreed, row.paid, row.agreed == null ? undefined : cents(allocation.outstandingFor(row)),
      joined(source?.destination, source?.allowed === 'statutory' ? source.normativeSource : undefined, row.act, source?.act, row.paymentAct)];
    }) };
  const art38 = metrics('Controlli del riparto · Art. 38 CCNL 28.10.2026', [
    ['Base variabile pertinente', cents(allocation.basis)], ['Esclusioni dell’art. 38, comma 3', cents(allocation.excluded)],
    ['Performance variabile proposta', cents(proposal.performance)], ['Minimo per la performance', cents(proposal.performanceMinimum)],
    ['Carenza per la performance', cents(proposal.performanceGap)], ['Lettere a)–f) · quota variabile proposta', cents(proposal.group)],
    ['Minimo per la prevalenza', cents(proposal.majorityMinimum)], ['Carenza per la prevalenza', cents(proposal.majorityGap)],
    ...((annual.riparto2027?.organisationalProjects?.filter(p => p.amount && p.amount > 0) ?? []).map(p => [
      `Progetto scorporato da performance organizzativa · ${p.title?.trim() || 'Senza titolo'}`,
      p.amount,
    ]) as DocumentCell[][]),
  ]);
  const common = { entity: entity || annual.denominazioneEnte || 'Ente', year: 2027 as const };
  const limitReady = art23.ready && !art23.forecast && !art23.isOverLimit;
  const determinationDraft = !(annual.costituzione2027?.constitutiveAct?.trim() || (metadata?.numeroDetermina?.trim() && metadata.dataDetermina)) || !uses.constituted || !limitReady;
  const determina2027 = buildDeterminaCostituzione2027(fund, result, entity);
  return {
    DETERMINA: { ...common, title: 'Determina di costituzione del Fondo del comparto', draft: determinationDraft,
      status: determinationDraft ? 'BOZZA · Istruttoria di costituzione' : 'Costituzione documentata',
      introduction: determinationDraft ? 'Schema istruttorio per la costituzione del Fondo ai sensi dell’art. 37 del CCNL 28 ottobre 2026.'
        : 'Si dà atto della costituzione del Fondo ai sensi dell’art. 37 del CCNL 28 ottobre 2026, come risulta dal provvedimento registrato.',
      sections: [metadataSection, constitutionSection, scorporoSection, limit], notices: [...constitutionNotices, ...limitNotices],
      determina2027 },
    RELAZIONE: { ...common, title: 'Relazione tecnico-finanziaria sul Fondo del comparto', draft: determinationDraft,
      status: determinationDraft ? 'BOZZA · Riscontri tecnico-finanziari da completare' : 'Quadro tecnico-finanziario documentato',
      introduction: 'Relazione sulla costituzione, sul limite complessivo e sulle disponibilità. Il prospetto di utilizzo riporta il proprio stato.',
      sections: [metadataSection, constitutionSection, scorporoSection, entries, limit, components, utilization, allowance, destinations, art38],
      notices: [...constitutionNotices, ...limitNotices, ...utilizationNotices] },
    PROSPETTO: { ...common, title: 'Prospetto di utilizzo per la contrattazione integrativa', draft: usageDraft,
      status: usageStatus,
      introduction: 'Disponibilità e destinazioni del Fondo del comparto ai sensi dell’art. 38 del CCNL 28 ottobre 2026.',
      sections: [utilization, fixed, allowance, destinations, art38], notices: [...openingIssues, ...utilizationNotices] },
  };
}
