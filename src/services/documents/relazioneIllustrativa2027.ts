import JSZip from 'jszip';
import type { CalculationResult, FundData } from '../../domain';
import { allocationInstitutes } from '../../domain/allocation2027';
import { constitutionReport2027 } from '../../logic/calculation/constitutionReport2027';
import { resolveAllocation2027 } from '../../logic/distribution/allocation2027';
import { presentArt23Verification } from '../../domain/art23Verification';
import { current2027Labels } from '../../domain/current2027';
import { formatCurrency } from '../../utils/formatters';
import template from '../templates/relazioneIllustrativa2027.docx?url';

const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const missing = '[DA ACQUISIRE]';
const monetary = (value: number | null | undefined) => value == null ? missing : formatCurrency(value);
type SummaryRow = [string, string];

export async function buildRelazioneIllustrativa2027(fund: FundData, result: CalculationResult | null | undefined, entity: string, templateData?: ArrayBuffer) {
  const report = constitutionReport2027(result);
  const ledger = report.stale ? undefined : report.ledger;
  const rows = ledger ? report.report.rows : [];
  const allocation = resolveAllocation2027(fund, report.stale ? undefined : result);
  const { uses } = allocation;
  const check = report.stale ? undefined : result?.compliance.art23c2;
  const review = check?.review2027;
  const limit = presentArt23Verification(report.stale ? undefined : result);
  const annual = fund.annualData;
  const selectRows = (component: 'STABLE' | 'VARIABLE', treatment?: 'SUBJECT' | 'EXCLUDED') =>
    rows.filter(row => row.component === component && row.operation === 'ADDITION'
      && (treatment == null || row.art23Treatment === treatment));
  const stable = selectRows('STABLE');
  const variableSubject = selectRows('VARIABLE', 'SUBJECT');
  const variableExcluded = selectRows('VARIABLE', 'EXCLUDED');
  const cuts = rows.filter(row => row.operation === 'DEDUCTION');
  const rowValues = (facts: typeof rows): SummaryRow[] => facts
    .filter(row => row.amount !== 0 || row.status !== 'VALID')
    .map(row => [row.description + (row.normativeRef ? ' – ' + row.normativeRef : '') + (row.status !== 'VALID' ? ' [da qualificare]' : ''), monetary(row.status === 'VALID' ? row.amount : undefined)]);
  const total = (facts: typeof rows) => ledger && (facts.length > 0 || ledger.total != null) && facts.every(row => row.status === 'VALID' && row.amount != null)
    ? facts.reduce((sum, row) => sum + row.amount!, 0) : undefined;
  const figurative = ledger?.entries.find(row => row.id === 'ART60_ART23_FIGURATIVE' && row.status === 'VALID')?.amount;
  const economicSubject = ledger && !report.subjectPending && report.total != null
    ? report.knownSubject - (figurative ?? 0) : undefined;
  const docFields: Record<string, string> = {
    ENTE: entity || missing,
    ATTO: annual.costituzione2027?.constitutiveAct || missing,
    STABILE_LORDA: monetary(total(stable)),
    VAR_SUB_LORDA: monetary(rows.some(row => row.component === 'VARIABLE' && row.art23Treatment === 'UNDETERMINED') ? undefined : total(variableSubject)),
    VAR_ESC_LORDA: monetary(rows.some(row => row.component === 'VARIABLE' && row.art23Treatment === 'UNDETERMINED') ? undefined : total(variableExcluded)),
    LIMITE_2016: monetary(review?.initialLimit),
    ADEGUAMENTO: monetary(review?.art33),
    LIMITE_2027: monetary(limit.ready || review?.limitReady ? check?.limite : undefined),
    ECONOMICA_RILEVANTE: monetary(economicSubject),
    FIGURATIVA: monetary(figurative),
    RISORSE_RILEVANTI: monetary(limit.ready ? check?.valoreSoggetto : undefined),
    ESITO_LIMITE: limit.ready && check ? limit.label + ' – ' + monetary(Math.abs(check.delta)) : missing,
    FONDO_2018: monetary(fund.historicalData.fondoPersonaleNonDirEQ2018_Art23),
    EQ_2018: monetary(fund.historicalData.fondoEQ2018_Art23),
    PROCAPITE_2018: annual.isArt23FteManualMode && annual.manualDipendentiEquivalenti2018 && fund.historicalData.fondoPersonaleNonDirEQ2018_Art23 != null && fund.historicalData.fondoEQ2018_Art23 != null ? monetary((fund.historicalData.fondoPersonaleNonDirEQ2018_Art23 + fund.historicalData.fondoEQ2018_Art23) / annual.manualDipendentiEquivalenti2018) : missing,
    FTE_2018: annual.isArt23FteManualMode ? String(annual.manualDipendentiEquivalenti2018 ?? missing) : missing,
    FTE_2027: annual.isArt23FteManualMode ? String(annual.manualDipendentiEquivalentiAnnoRif ?? missing) : missing,
    STABILE_NETTA: monetary(ledger?.stableTotal),
    VAR_NETTA: monetary(ledger?.variableTotal),
    TOTALE: monetary(report.stale ? undefined : report.total),
    DECURTAZIONI: monetary(total(cuts)),
    SALDO_LIBERO: monetary(ledger && allocation.hasAgreement && allocation.agreed.freeBalance != null ? allocation.agreed.freeBalance / 100 : undefined),
    FISSO: ledger && uses.fixedReportAmount != null
      ? monetary(uses.fixedReportAmount) + (uses.fixedComplete ? '' : ' · subtotale provvisorio')
      : missing,
    CONCORDATO: monetary(ledger && allocation.hasAgreement ? allocation.agreed.allocated / 100 : undefined),
  };
  const collections: Record<string, SummaryRow[]> = {
    STABLE: rowValues(stable),
    VARIABLE_SUBJECT: rowValues(variableSubject),
    VARIABLE_EXCLUDED: rowValues(variableExcluded),
    VARIABLE_PENDING: rowValues(selectRows('VARIABLE').filter(row => row.art23Treatment === 'UNDETERMINED')),
    CUTS: rowValues(cuts),
    LIMIT_COMPONENTS: (review?.rows ?? []).filter(row => row.id !== 'dipendente').map(row => [current2027Labels[row.id], row.notApplicable ? 'Inapplicabile' : monetary(row.documented ? row.subject : undefined)]),
    FIXED: ledger ? uses.rows.map(row => [
      [row.title, ...row.issues].join(' · '),
      monetary(row.effective) + (row.amountStatus === 'Provvisorio' ? ' · provvisorio' : ''),
    ]) : [],
    AGREED: ledger ? allocation.rows.filter(row => row.agreed != null).map(row => [(row.institute ? allocationInstitutes[row.institute].title : 'Istituto da indicare') + ' – ' + (allocation.sources.find(source => source.id === row.source)?.name ?? 'Fonte da verificare'), monetary(row.agreed)]) : [],
  };
  const response = templateData ? undefined : await fetch(template);
  if (response && !response.ok) throw new Error('Modello Word della relazione non disponibile.');
  const zip = await JSZip.loadAsync(new Uint8Array(templateData ?? await response!.arrayBuffer()));
  const contents = await zip.file('word/document.xml')?.async('string');
  if (!contents) throw new Error('Il modello Word non contiene il documento.');
  const xml = new DOMParser().parseFromString(contents, 'application/xml');
  if (xml.querySelector('parsererror')) throw new Error('Il modello Word non è leggibile.');
  const nodes = (parent: Document | Element, name: string) => Array.from(parent.getElementsByTagNameNS(wordNamespace, name));
  const replace = (element: Document | Element, replacements: Record<string, string>) => {
    for (const node of nodes(element, 't')) {
      node.textContent = (node.textContent ?? '').replace(/{{([A-Z0-9_]+)}}/g, (original, key) => replacements[key] ?? original);
    }
  };
  for (const row of nodes(xml, 'tr')) {
    const marker = nodes(row, 't').map(node => node.textContent).join('').match(/{{ROWS_([A-Z_]+)}}/);
    if (!marker) continue;
    const values = collections[marker[1]];
    if (!values) throw new Error('Sezione della relazione non riconosciuta.');
    for (const [label, value] of values.length ? values : [['[Indicare le voci pertinenti o motivare l’assenza]',missing]]) {
      const clone = row.cloneNode(true) as Element;
      replace(clone, { ['ROWS_' + marker[1]]: label, ROW_VALUE: value });
      row.parentNode!.insertBefore(clone, row);
    }
    row.remove();
  }
  replace(xml, docFields);
  const output = new XMLSerializer().serializeToString(xml);
  if (/{{[A-Z0-9_]+}}/.test(output)) throw new Error('Il modello Word contiene campi non riconosciuti.');
  zip.file('word/document.xml',output);
  return zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
