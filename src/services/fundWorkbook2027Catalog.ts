import { isDocumentPath } from '../domain/documentReferences2027';
import { z } from 'zod';
import type { NormativeData } from '../domain';
import { allocationInstitutes } from '../domain/allocation2027';
import { current2027Labels } from '../domain/current2027';
import { findReductionType, findStatutoryLaw, STATUTORY_LAW_OTHER_LABEL, variableTitles } from '../domain/constitution2027';
import { dirigenzaConditionalByCode } from '../domain/dirigenza2027';
import { segretarioConditionalByCode } from '../domain/segretario2027';
import { findOvertimeReduction, findOvertimeSource } from '../domain/overtime2027';
import { historical2016Components } from '../domain/historical2016';
import { monetaryPolicies } from '../domain/monetaryPolicies';
import { defaultMonetaryPolicy, type MonetaryPolicy } from '../domain/monetaryBoundary';
import { stable2027Catalog, stableLetters } from '../domain/stable2027';
import { allowanceTable, fixedUses } from '../domain/uses2027';
import { getDistribuzioneFieldDefinitions, getEqFieldDefinitions, getFadFieldDefinitions } from '../logic/fundFieldDefinitions';
import {
  AnnualDataSchema, DistribuzioneRisorseDataSchema, FondoDataBaseSchema,
  FondoDirigenzaDataSchema, FondoElevateQualificazioniDataSchema, FondoSegretarioComunaleDataSchema,
  HistoricalDataSchema, MonetarySchema, PersonaleServizioDettaglioSchema,
} from '../schemas/fundDataSchemas';
import { workbookLabels, workbookOptions, workbookReferences } from './fundWorkbook2027Labels';

export type WorkbookField = {
  path: string;
  label: string;
  schema: z.ZodType;
  options?: Record<string, string>;
  reference?: string;
} & ({ kind: 'money'; monetaryPolicy: Pick<MonetaryPolicy, 'scale' | 'sign'> }
  | { kind: 'text' | 'number' | 'boolean' | 'choice' });
export type WorkbookSection = { name: string; fields: WorkbookField[] };
export type WorkbookTable = WorkbookSection & { path: string; hasId: boolean };
export type WorkbookCatalog = { sections: WorkbookSection[]; tables: WorkbookTable[] };

const excluded = new Set([
  'annualData.annoRiferimento', 'annualData.denominazioneEnte', 'annualData.simulatoreRisultati',
  'annualData.calcolatoIncrementoPNRR3', 'annualData.dl25.version', 'annualData.dl25.instruction2027.importedBasis',
  'annualData.aperturaFondo2027.compartment60.originalBase', 'annualData.aperturaFondo2027.compartment60.archivedAmount',
  'annualData.aperturaFondo2027.compartment60.corrections', 'annualData.ccnl2024.ivcConglobation.totalReduction',
  'annualData.ccnl2024.ivcConglobation',
  'fondoAccessorioDipendenteData.st_incrementoDecretoPA', 'fondoAccessorioDipendenteData.cl_totaleParzialeRisorsePerConfrontoTetto2016',
  'fondoDirigenzaData.lim_totaleParzialeRisorseConfrontoTetto2016', 'fondoSegretarioComunaleData.fin_totaleRisorseRilevantiLimite',
]);

const tableNames: Record<string, string> = {
  'annualData.aperturaFondo2027.compartment60.population': 'Personale art. 60',
  'annualData.risorseStabili2027.cessations': 'Cessazioni',
  'annualData.costituzione2027.resources': 'Dettaglio risorse variabili',
  'annualData.costituzione2027.reductions': 'Dettaglio decurtazioni',
  'annualData.straordinario2027.specific': 'Straordinario specifico',
  'annualData.straordinario2027.reductions': 'Riduzioni straordinario',
  'annualData.dirigenza2027.conditionalItems': 'Fonti condizionali dirigenza',
  'annualData.segretario2027.conditionalItems': 'Fonti condizionali segretario',
  'annualData.ccnlRecovery.instructions': 'Recuperi CCNL',
  'annualData.personale2018PerArt23': 'Personale limite 2018',
  'annualData.personaleAnnoRifPerArt23': 'Personale limite 2027',
  'annualData.art33PersonnelReview': 'Riconciliazione art. 33',
  'annualData.personaleServizioAttuale': 'Consistenza per categoria',
  'annualData.proventiSpecifici': 'Proventi specifici di legge',
  'annualData.utilizzi2027.residues': 'Residui riutilizzabili',
  'annualData.riparto2027.rows': 'Destinazioni per istituto',
  'personaleServizio.dettagli': 'Personale in servizio',
};

const recordLabels: Record<string, Record<string, string>> = {
  'historicalData.quadroStorico2016.components': Object.fromEntries(historical2016Components.map(([key, , label]) => [key, label])),
  'annualData.quadroRisorse2027.evidence': current2027Labels,
  'annualData.risorseStabili2027.rows': Object.fromEntries(stableLetters.filter(letter => letter !== 'h')
    .map(letter => [letter, `Art. 37, c. 3, lett. ${letter}) · ${stable2027Catalog[letter].name}`])),
  'annualData.utilizzi2027.fixed': fixedUses,
};

const historicalReview = z.object({
  scope: z.enum(['entity', 'partial']).optional(), source: z.string().optional(), perimeter: z.string().optional(),
  missingEvidence: z.string().optional(), adjustedReported: z.number().optional(), adjustedOther: z.number().optional(),
  adjustedNotes: z.string().optional(),
  components: z.record(z.string(), z.object({
    treatment: z.enum(['included', 'excluded', 'includedElsewhere', 'notApplicable']).optional(),
    source: z.string().optional(), reason: z.string().optional(),
  })).optional(),
});

export function workbookCaption(key: string) {
  const words = key.replace(/([a-zà-ö0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
}

function unwrap(schema: z.ZodType): z.ZodType {
  return schema instanceof z.ZodOptional || schema instanceof z.ZodNullable
    ? unwrap(schema.unwrap() as z.ZodType)
    : schema;
}

const fundPolicies = monetaryPolicies.filter(policy => policy.root === 'fund');
const exactPolicies = new Map(fundPolicies.map(policy => [policy.path, policy]));
const wildcardPolicies = fundPolicies.filter(policy => policy.path.includes('*'))
  .map(policy => ({ policy, parts: policy.path.split('.') }));

function findWorkbookMonetaryPolicy(path: string, parts: string[], schema: z.ZodType) {
  return exactPolicies.get(path) ?? wildcardPolicies.find(entry => entry.parts.length === parts.length
    && entry.parts.every((part, index) => part === '*' || part === parts[index]))?.policy
    ?? (schema === MonetarySchema ? defaultMonetaryPolicy : undefined);
}

export function buildFundWorkbook2027Catalog(normativeData: NormativeData): WorkbookCatalog {
  const fad = getFadFieldDefinitions(normativeData);
  const references = {
    ...recordLabels,
    'annualData.costituzione2027.existing': Object.fromEntries(fad.filter(row => row.section === 'vs_soggette' || row.section === 'vn_non_soggette')
      .map(row => [`LEGACY_FAD_RESOURCE:${row.key}`, row.description])),
  };
  const definitions = new Map<string, string>([
    ...fad.map(row => [`fondoAccessorioDipendenteData.${row.key}`, row.description] as const),
    ...getEqFieldDefinitions().map(row => [`fondoElevateQualificazioniData.${row.key}`, row.description] as const),
    ...getDistribuzioneFieldDefinitions(normativeData).map(row => [`distribuzioneRisorseData.${row.key}`, row.description] as const),
  ]);
  const legalReferences = new Map<string, string>([
    ...fad.map(row => [`fondoAccessorioDipendenteData.${row.key}`, row.riferimento] as const),
    ...getEqFieldDefinitions().map(row => [`fondoElevateQualificazioniData.${row.key}`, row.riferimento] as const),
  ]);
  const tables: WorkbookTable[] = [];

  function collect(path: string, schema: z.ZodType, parents: string[] = []): WorkbookField[] {
    if (excluded.has(path)) return [];
    const node = unwrap(schema);
    const parts = path.split('.');
    const key = parts[parts.length - 1];
    const caption = workbookLabels[path] ?? definitions.get(path) ?? workbookLabels[key] ?? workbookCaption(key);
    if (node instanceof z.ZodObject) {
      return Object.entries(node.shape).flatMap(([name, child]) =>
        collect(`${path}.${name}`, child as z.ZodType, [...parents, caption]));
    }
    if (node instanceof z.ZodRecord) {
      const labels = (references as Record<string, Record<string, string>>)[path] ?? {};
      return Object.entries(labels).flatMap(([name, label]) => {
        const child = unwrap(node.valueType as z.ZodType);
        return child instanceof z.ZodObject
          ? Object.entries(child.shape).flatMap(([field, spec]) => collect(`${path}.${name}.${field}`, spec as z.ZodType, [label]))
          : collect(`${path}.${name}`, child, [caption]);
      });
    }
    if (node instanceof z.ZodArray) {
      const item = unwrap(node.element as z.ZodType);
      if (!(item instanceof z.ZodObject)) return [];
      const name = tableNames[path] ?? ({
        progression: 'Gruppi differenziali', allowance: 'Gruppi indennità di comparto',
        nursery: 'Gruppi educatori', formerVIII: 'Gruppi ex VIII qualifica', school: 'Gruppi personale scolastico',
      }[parts[parts.length - 2]] ?? key);
      const fields = Object.entries(item.shape).flatMap(([key, spec]) => key === 'id' ? [] : collect(`${path}.*.${key}`, spec as z.ZodType));
      tables.push({ name, path, hasId: 'id' in item.shape, fields });
      return [];
    }
    if (node instanceof z.ZodUnknown || node instanceof z.ZodAny || node instanceof z.ZodLiteral) return [];
    const policy = findWorkbookMonetaryPolicy(path, parts, schema);
    if (policy?.sign === 'DERIVED_ONLY') return [];
    const options = node instanceof z.ZodEnum
      ? Object.fromEntries(node.options.map(option => {
        const value = String(option);
        const label = path.endsWith('riparto2027.rows.*.institute')
          ? allocationInstitutes[value as keyof typeof allocationInstitutes]?.title : undefined;
        const area = allowanceTable[value as keyof typeof allowanceTable]?.label;
        const resource = path.startsWith('annualData.costituzione2027.') && key === 'kind'
          ? variableTitles[value as keyof typeof variableTitles] : undefined;
        const statutoryLaw = key === 'statutoryCode'
          ? value === 'other'
            ? STATUTORY_LAW_OTHER_LABEL
            : (() => {
                const entry = findStatutoryLaw(value);
                return entry ? `${entry.number}. ${entry.label} (${entry.normativeSource})` : undefined;
              })()
          : undefined;
        const reductionType = path.endsWith('costituzione2027.reductions.*.code')
          ? (() => {
              const entry = findReductionType(value);
              return entry ? `${entry.code} · ${entry.label}` : undefined;
            })()
          : undefined;
        const overtimeSource = path.endsWith('straordinario2027.specific.*.sourceCode')
          ? (() => {
              const entry = findOvertimeSource(value);
              return entry ? `${entry.code} · ${entry.label}` : undefined;
            })()
          : undefined;
        const overtimeReduction = path.endsWith('straordinario2027.reductions.*.code')
          ? (() => {
              const entry = findOvertimeReduction(value);
              return entry ? `${entry.code} · ${entry.label}` : undefined;
            })()
          : undefined;
        const dirigenzaConditional = path.endsWith('dirigenza2027.conditionalItems.*.code')
          ? (() => {
              const entry = dirigenzaConditionalByCode[value as keyof typeof dirigenzaConditionalByCode];
              return entry ? `${entry.code} · ${entry.label}` : undefined;
            })()
          : undefined;
        const segretarioConditional = path.endsWith('segretario2027.conditionalItems.*.code')
          ? (() => {
              const entry = segretarioConditionalByCode[value as keyof typeof segretarioConditionalByCode];
              return entry ? `${entry.code} · ${entry.label}` : undefined;
            })()
          : undefined;
        return [value, label ?? area ?? resource ?? statutoryLaw ?? reductionType ?? overtimeSource ?? overtimeReduction ?? dirigenzaConditional ?? segretarioConditional ?? workbookOptions[value] ?? workbookCaption(value)];
      })) : undefined;
    const parent = parents[parents.length - 1];
    const field = { path, schema, options, reference: legalReferences.get(path) ?? workbookReferences[path],
      label: parent ? `${parent} · ${caption}` : caption };
    if (policy) return [{ ...field, kind: 'money', monetaryPolicy: policy }];
    const kind = options ? 'choice' : node instanceof z.ZodBoolean ? 'boolean'
      : node instanceof z.ZodNumber || node instanceof z.ZodPipe ? 'number' : 'text';
    return [{ ...field, kind }];
  }

  const sections: WorkbookSection[] = [];
  function section(name: string, base: string, shape: Record<string, z.ZodType>) {
    const fields = Object.entries(shape).flatMap(([key, schema]) => collect(`${base}.${key}`, schema));
    if (fields.length) sections.push({ name, fields });
  }
  const { aperturaFondo2027, risorseStabili2027, costituzione2027, straordinario2027, dirigenza2027, segretario2027,
    quadroRisorse2027, dl25, ccnlRecovery, utilizzi2027, riparto2027, ccdi2027, documentMetadata,
    simulatoreInput, ccnl2024, ...ente } = AnnualDataSchema.shape;
  section('Dati generali e vincoli', 'annualData', ente);
  section('Parte stabile 2026', 'annualData', { aperturaFondo2027 });
  section('Limite storico 2016 e 2018', 'historicalData', { ...HistoricalDataSchema.shape, quadroStorico2016: historicalReview });
  section('Incrementi stabili 2027', 'annualData', { risorseStabili2027 });
  const { existing, ...constitution } = costituzione2027.unwrap().shape;
  section('Risorse variabili e atto', 'annualData.costituzione2027', constitution);
  section('Riscontri voci pregresse', 'annualData.costituzione2027', { existing });
  section('Straordinario', 'annualData', {
    straordinario2027, incrementoFondoStraordinario: z.number().optional(), riduzioneFondoParteStabile: z.boolean().optional(),
  });
  section('Quadro trattamento accessorio', 'annualData', { quadroRisorse2027 });
  section('Incrementi e recuperi', 'annualData', { ccnlRecovery, dl25, simulatoreInput, ccnl2024 });
  const definitionByKey = new Map<string, typeof fad[number]>(fad.map(row => [row.key, row]));
  const fadEntries = Object.entries(FondoDataBaseSchema.shape);
  section('Comparto - risorse stabili', 'fondoAccessorioDipendenteData', Object.fromEntries(
    fadEntries.filter(([key]) => definitionByKey.get(key)?.section === 'stabili' || key.startsWith('st_'))));
  section('Comparto - risorse variabili', 'fondoAccessorioDipendenteData', Object.fromEntries(
    fadEntries.filter(([key]) => key.startsWith('vs_') || key.startsWith('vn_'))));
  section('Comparto - decurtazioni', 'fondoAccessorioDipendenteData', Object.fromEntries(
    fadEntries.filter(([key]) => key.startsWith('fin_') || key.startsWith('cl_'))));
  section('Elevate qualificazioni', 'fondoElevateQualificazioniData', FondoElevateQualificazioniDataSchema.shape);
  section('Dirigenza', 'fondoDirigenzaData', FondoDirigenzaDataSchema.shape);
  section('Dirigenza 2027', 'annualData', { dirigenza2027 });
  section('Segretario', 'fondoSegretarioComunaleData', {
    ...FondoSegretarioComunaleDataSchema.shape,
    st_art36_CCNL2022_2024_incrementoRetribuzionePosizione: z.number().optional(),
    va_art40c1_CCNL2022_2024_incremento0_80MonteSalari2021: z.number().optional(),
    va_art40c2_CCNL2022_2024_incremento0_22MonteSalari2021: z.number().optional(),
  });
  section('Segretario 2027', 'annualData', { segretario2027 });
  section('Oneri fissi e riparto', 'annualData', { utilizzi2027, riparto2027 });
  section('Oneri dal personale', 'personaleServizio', {
    isManualMode: z.boolean().optional(), manualProgressioni: z.number().optional(),
    manualIndennita: z.number().optional(), manualDipendentiEquivalenti: z.number().optional(),
    dettagli: z.array(PersonaleServizioDettaglioSchema),
  });
  section('Destinazioni pregresse', 'distribuzioneRisorseData', DistribuzioneRisorseDataSchema.shape);
  section('Estremi e attestazioni', 'annualData', { documentMetadata });
  return { sections, tables };
}

export const actsSheet = 'Atti principali (facoltativi)';
const principal: Record<string, string> = {
  'annualData.aperturaFondo2027.determination': '1 · Costituzione del Fondo 2026',
  'annualData.aperturaFondo2027.review': '1 · Certificazione della parte stabile 2026',
  'annualData.documentMetadata.numDeliberaGc': '2 · Delibera di bilancio / PEG 2027 · numero',
  'annualData.documentMetadata.dataDeliberaGc': '2 · Delibera di bilancio / PEG 2027 · data',
  'annualData.costituzione2027.constitutiveAct': '3 · Determina di costituzione 2027 · riferimento completo',
  'annualData.documentMetadata.numeroDetermina': '3 · Determina di costituzione 2027 · numero',
  'annualData.documentMetadata.dataDetermina': '3 · Determina di costituzione 2027 · data',
  'annualData.documentMetadata.numVerbaleRevisori': '4 · Parere dell’organo di revisione · numero del verbale',
  'annualData.documentMetadata.dataVerbaleRevisori': '4 · Parere dell’organo di revisione · data',
  'annualData.documentMetadata.opinionOutcome': '4 · Esito del parere',
  'annualData.documentMetadata.notaGenerale': 'Nota generale (facoltativa)',
};

export function secondaryReference(field: WorkbookField) {
  return field.path === 'annualData.entityClassification.territorialContext'
    || isDocumentPath(field.path)
    || /\.(?:missingEvidence|fundNotes|limitNotes|adjustedNotes|eligibilityNote|notes|firmaDigitale)$/.test(field.path);
}

// Il catalogo completo rimane la lista dei percorsi ammessi anche per i file 31e5d93.
export function collectionCatalog(full: WorkbookCatalog, preserveDetails: boolean): WorkbookCatalog {
  const byPath = new Map(full.sections.flatMap(section => section.fields.map(field => [field.path, field] as const)));
  const acts = Object.entries(principal).map(([path, label]) => ({ ...byPath.get(path)!, label }));
  const sections = full.sections.map(section => ({ ...section, fields: section.fields.filter(field =>
    !principal[field.path] && (preserveDetails || !secondaryReference(field))) }));
  sections.push({ name: actsSheet, fields: acts });
  const tables = full.tables.map(table => ({ ...table, fields: table.fields.filter(field => preserveDetails || !secondaryReference(field)) }));
  return { sections, tables };
}
