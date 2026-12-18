import type { AnnualData, FondoDirigenzaData } from '../../domain';
import {
  dirigenzaConditionalByCode,
  type Dirigenza2027Data,
  type DirigenzaConditionalItem2027,
  type DirigenzaConditionalStatus,
} from '../../domain/dirigenza2027';
import FinancialMath from '../../utils/financialMath';
import { formatCurrency } from '../../utils/formatters';
import {
  DIRIGENZA_ART23_EXCLUDED_FIELDS,
  DIRIGENZA_ART23_SUBJECT_FIELDS,
  type DirigenzaAtomicData,
} from './dirigenzaArt23';

const sum = FinancialMath.sumAll;

const DIRIGENZA2027_NUMERIC_FIELDS = [
  'ms2015',
  'ms2018',
  'ms2021',
  'primaIstituzione',
  'rateiRiaAnnoPrecedente',
  'avvocaturaSpeseCompensate',
  'incentiviImuTari',
  'incentiviFunzioniTecniche',
  'incentiviFunzioniTecnichePnrr',
  'avvocaturaSpeseRecuperate',
  'arretrati153Ms2015',
  'arretrati305Ms2021',
  'arretrati022Ms2018',
  'arretrati022Ms2021',
  'welfareIntegrativo',
] as const;

export const DIRIGENZA2027_LEGACY_CONDITIONAL_FIELDS = [
  'va_art57c2b_CCNL2020_risorseLeggeSponsor',
  'va_art57c2d_CCNL2020_sommeOnnicomprensivita',
  'va_compensiExLege_rilevanti',
  'va_compensiExLege_nonRilevanti',
] as const;

export interface Dirigenza2027ConditionalBreakdown {
  item: DirigenzaConditionalItem2027;
  effectiveStatus: DirigenzaConditionalStatus;
  subject: number;
  excluded: number;
  prudential: number;
  issue?: string;
}

export interface Dirigenza2027Analysis {
  status: 'VALID' | 'INVALID' | 'UNDETERMINED';
  structuralIssues: string[];
  validationIssues: string[];
  hasResidualValues: boolean;
  hasLegacyConditionalValues: boolean;
  hasPnrr2026Values: boolean;
  sectionASubject: number;
  sectionBExcluded: number;
  sectionCSubject: number;
  sectionDExcluded: number;
  sectionEConditionalSubject: number;
  sectionEConditionalExcluded: number;
  sectionFExcluded: number;
  legacySubject: number;
  legacyExcluded: number;
  prudentialSubject: number;
  netAdjustment: number;
  reductionExceedsSubject: boolean;
  subjectGross: number;
  subjectNet: number | null;
  excludedNet: number | null;
  stableNet: number;
  variableNet: number;
  netTotal: number;
  welfareIntegrativo: number;
  welfareMax25: number;
  welfareExceedsLimit: boolean;
  conditionalBreakdowns: Dirigenza2027ConditionalBreakdown[];
  base2020ConsolidatoLordo: number;
  base2020SubjectScorporato: number;
  incr153Amount: number;
  ria2020Amount: number;
  baseOverlapIssue?: string;
}

function invalidNumber(value: unknown, allowNegative = false): boolean {
  if (value == null) return false;
  if (typeof value !== 'number' || !Number.isFinite(value)) return true;
  if (!allowNegative && value < 0) return true;
  return value > Number.MAX_SAFE_INTEGER || value < -Number.MAX_SAFE_INTEGER;
}

export function resolveDirigenza2027Analysis(
  annual: AnnualData,
  dirRaw: DirigenzaAtomicData | FondoDirigenzaData | null | undefined
): Dirigenza2027Analysis {
  const dir: FondoDirigenzaData = (dirRaw ?? {}) as FondoDirigenzaData;
  const d27: Dirigenza2027Data = annual.dirigenza2027 ?? {};
  const conditionalItems = d27.conditionalItems ?? [];

  const allLegacyAtomic = [
    ...DIRIGENZA_ART23_SUBJECT_FIELDS,
    ...DIRIGENZA_ART23_EXCLUDED_FIELDS,
    'lim_art23c2_DLGS75_2017_adeguamentoAnnualeTetto2016',
    'lim_art4_DL16_2014_misureMancatoRispettoVincoli',
  ] as const;

  const hasResidualValues =
    allLegacyAtomic.some(field => Math.abs(Number(dir[field] ?? 0)) > 0) ||
    DIRIGENZA2027_NUMERIC_FIELDS.some(field => Number(d27[field] ?? 0) > 0) ||
    conditionalItems.some(item => Number(item.amount ?? 0) > 0);

  const emptyBase: Omit<
    Dirigenza2027Analysis,
    'status' | 'structuralIssues' | 'validationIssues' | 'subjectNet' | 'excludedNet'
  > = {
    hasResidualValues,
    hasLegacyConditionalValues: false,
    hasPnrr2026Values: false,
    sectionASubject: 0,
    sectionBExcluded: 0,
    sectionCSubject: 0,
    sectionDExcluded: 0,
    sectionEConditionalSubject: 0,
    sectionEConditionalExcluded: 0,
    sectionFExcluded: 0,
    legacySubject: 0,
    legacyExcluded: 0,
    prudentialSubject: 0,
    netAdjustment: 0,
    reductionExceedsSubject: false,
    subjectGross: 0,
    stableNet: 0,
    variableNet: 0,
    netTotal: 0,
    welfareIntegrativo: 0,
    welfareMax25: 0,
    welfareExceedsLimit: false,
    conditionalBreakdowns: [],
    base2020ConsolidatoLordo: 0,
    base2020SubjectScorporato: 0,
    incr153Amount: 0,
    ria2020Amount: 0,
  };

  if (annual.hasDirigenza === false) {
    return {
      ...emptyBase,
      status: 'VALID',
      structuralIssues: [],
      validationIssues: [],
      subjectNet: 0,
      excludedNet: 0,
    };
  }

  if (annual.hasDirigenza == null) {
    return {
      ...emptyBase,
      status: 'UNDETERMINED',
      structuralIssues: ['DIRIGENZA_APPLICABILITY_MISSING'],
      validationIssues: [],
      subjectNet: null,
      excludedNet: null,
    };
  }

  if (annual.hasDirigenza !== true || (dirRaw != null && (typeof dirRaw !== 'object' || Array.isArray(dirRaw)))) {
    return {
      ...emptyBase,
      status: 'INVALID',
      structuralIssues: ['DIRIGENZA_INPUT_INVALID'],
      validationIssues: ['Dati dirigenza non validi.'],
      subjectNet: null,
      excludedNet: null,
    };
  }

  const hasLegacyAtomic = allLegacyAtomic.some(field =>
    Object.prototype.hasOwnProperty.call(dir, field)
  );
  const has2027Atomic =
    conditionalItems.length > 0 ||
    DIRIGENZA2027_NUMERIC_FIELDS.some(
      field => Object.prototype.hasOwnProperty.call(d27, field) && d27[field] != null
    );

  if (!hasLegacyAtomic && !has2027Atomic) {
    return {
      ...emptyBase,
      status: 'UNDETERMINED',
      structuralIssues: ['DIRIGENZA_RESOURCE_DETAIL_MISSING'],
      validationIssues: [],
      subjectNet: null,
      excludedNet: null,
    };
  }

  const structuralIssues: string[] = [];
  for (const field of allLegacyAtomic) {
    const allowNegative = field === 'lim_art23c2_DLGS75_2017_adeguamentoAnnualeTetto2016';
    if (invalidNumber(dir[field], allowNegative)) {
      structuralIssues.push(`DIRIGENZA_RESOURCE_INVALID:${field}`);
    }
  }
  for (const field of DIRIGENZA2027_NUMERIC_FIELDS) {
    if (invalidNumber(d27[field], false)) {
      structuralIssues.push(`DIRIGENZA_RESOURCE_INVALID:${field}`);
    }
  }
  if (structuralIssues.length > 0) {
    return {
      ...emptyBase,
      status: 'INVALID',
      structuralIssues,
      validationIssues: ['Controlla i valori numerici inseriti nella sezione Dirigenza.'],
      subjectNet: null,
      excludedNet: null,
    };
  }

  const validationIssues: string[] = [];

  // Sezione A — Risorse stabili soggette al limite (con controllo anti-duplicazione consolidato 2020)
  const base2020 = dir.st_art57c2a_CCNL2020_unicoImporto2020 ?? 0;
  const ria2020 = dir.st_art57c2a_CCNL2020_riaPersonaleCessato2020 ?? 0;
  const incr153 = dir.st_art56c1_CCNL2020_incremento1_53MonteSalari2015 ?? 0;
  const riaFrom2021 = dir.st_art57c2c_CCNL2020_riaCessatidallAnnoSuccessivo ?? 0;
  const autoStabili = dir.st_art57c2e_CCNL2020_risorseAutonomeStabili ?? 0;
  const primaIstituzione = d27.primaIstituzione ?? 0;

  let base2020SubjectScorporato = base2020;
  let baseOverlapIssue: string | undefined;
  const riaAddedToA = d27.base2020IncludesRia ? 0 : ria2020;

  if (d27.base2020Includes153) {
    base2020SubjectScorporato = Math.max(0, FinancialMath.subtractExact(base2020, incr153));
  }
  if (d27.base2020IncludesRia && d27.base2020Includes153 && sum(ria2020, incr153) > base2020) {
    baseOverlapIssue =
      'La somma tra RIA cessati ≤ 2020 e 1,53% MS 2015 già inclusi supera l’importo unico consolidato 2020.';
  } else if (d27.base2020IncludesRia && ria2020 > base2020) {
    baseOverlapIssue =
      'La RIA cessati ≤ 2020 dichiarata come già inclusa supera l’importo unico consolidato 2020.';
  } else if (d27.base2020Includes153 && incr153 > base2020) {
    baseOverlapIssue =
      'L’incremento dell’1,53% MS 2015 dichiarato come già incluso supera l’importo unico consolidato 2020.';
  }
  if (baseOverlapIssue) validationIssues.push(baseOverlapIssue);

  const sectionASubject = sum(
    base2020SubjectScorporato,
    riaAddedToA,
    riaFrom2021,
    autoStabili,
    primaIstituzione
  );

  // Sezione B — Risorse stabili escluse dal limite
  const incr201 = dir.st_art39c1_CCNL2024_incremento2_01MonteSalari2018 ?? 0;
  const incr305 = dir.st_art24c1_CCNL2022_2024_incremento3_05MonteSalari2021 ?? 0;
  const sectionBExcluded = sum(incr153, incr201, incr305);

  // Sezione C — Risorse variabili soggette al limite
  const rateiRia = d27.rateiRiaAnnoPrecedente ?? 0;
  const autoVariabili = dir.va_art57c2e_CCNL2020_risorseAutonomeVariabili ?? 0;
  const avvCompensate = d27.avvocaturaSpeseCompensate ?? 0;
  const legacyArt33Var = dir.va_art33c2_DL34_2019_incrementoDeroga ?? 0;
  const sectionCSubject = sum(rateiRia, autoVariabili, avvCompensate, legacyArt33Var);

  // Sezione D — Risorse variabili escluse dal limite
  const incr022_2018 = dir.va_art39c2_CCNL2024_incremento0_22MonteSalari2018_valorizzazione ?? 0;
  const incr022_2021 = dir.va_art24c3_CCNL2022_2024_incremento0_22MonteSalari2021 ?? 0;
  const imuTari = d27.incentiviImuTari ?? 0;
  const incTecnici = d27.incentiviFunzioniTecniche ?? 0;
  const avvRecuperate = d27.avvocaturaSpeseRecuperate ?? 0;
  const pnrr5 = dir.va_dl13_2023_art8c3_incrementoPNRR ?? 0;
  const incTecniciPnrr = d27.incentiviFunzioniTecnichePnrr ?? 0;

  const hasPnrr2026Values = pnrr5 > 0 || incTecniciPnrr > 0;
  if (hasPnrr2026Values && d27.pnrrExtensionConfirmed !== true) {
    validationIssues.push(
      'Le deroghe PNRR ex art. 8, cc. 3–5, D.L. 13/2023 hanno validità 2023–2026: azzerale sul 2027 oppure conferma l’eventuale proroga legislativa.'
    );
  }

  const sectionDExcluded = sum(
    incr022_2018,
    incr022_2021,
    imuTari,
    incTecnici,
    avvRecuperate,
    pnrr5,
    incTecniciPnrr
  );

  // Sezione E — Fonti condizionali a 4 stati + eventuale legacy non ancora migrato
  let sectionEConditionalSubject = 0;
  let sectionEConditionalExcluded = 0;
  let prudentialSubject = 0;
  const conditionalBreakdowns: Dirigenza2027ConditionalBreakdown[] = [];

  for (const item of conditionalItems) {
    const spec = dirigenzaConditionalByCode[item.code];
    const displayLabel = item.title?.trim() || spec?.label || item.code;
    const total = item.amount ?? 0;
    const status: DirigenzaConditionalStatus = item.status ?? 'DA_VERIFICARE';
    const hasRef = Boolean(item.exclusionReference?.trim());
    let subject = 0;
    let excluded = 0;
    let prudential = 0;
    let issue: string | undefined;

    if (item.amount == null) {
      issue = `Indica l’importo della fonte condizionale «${displayLabel}».`;
    } else if (status === 'INCLUSA') {
      subject = total;
      if (item.code === 'C.12' && !hasRef && !item.title?.trim()) {
        issue = 'Indica la specifica disposizione di legge per «Ulteriori risorse previste da specifiche disposizioni di legge».';
      }
    } else if (status === 'ESCLUSA') {
      if (!hasRef) {
        // Esclusione non ancora documentata -> computo prudenziale nel limite con segnalazione
        subject = total;
        prudential = total;
        issue = `Indica il riferimento legislativo o giurisprudenziale per l’esclusione di «${displayLabel}» (computo prudenziale nel limite).`;
      } else {
        excluded = total;
      }
    } else if (status === 'MISTA') {
      const sub = item.subjectAmount;
      const exc = item.excludedAmount;
      const balanced =
        sub != null &&
        exc != null &&
        Math.abs(FinancialMath.subtractExact(total, sum(sub, exc))) <= 0.01;
      if (!balanced) {
        subject = total;
        prudential = total;
        issue = `Nella voce mista «${displayLabel}», la somma tra quota inclusa e quota esclusa deve coincidere con ${formatCurrency(total)} (computo prudenziale nel limite).`;
      } else if ((exc ?? 0) > 0 && !hasRef) {
        subject = total;
        prudential = total;
        issue = `Indica il riferimento legislativo o giurisprudenziale per la quota esclusa di «${displayLabel}» (computo prudenziale nel limite).`;
      } else {
        subject = sub ?? 0;
        excluded = exc ?? 0;
      }
    } else {
      // DA_VERIFICARE -> computo prudenziale nel limite e segnalazione bloccante per la conferma definitiva
      subject = total;
      prudential = total;
      issue = `Qualifica la fonte condizionale «${displayLabel}» (attualmente computata prudenzialmente nel limite).`;
    }

    if (issue) validationIssues.push(issue);
    sectionEConditionalSubject = sum(sectionEConditionalSubject, subject);
    sectionEConditionalExcluded = sum(sectionEConditionalExcluded, excluded);
    prudentialSubject = sum(prudentialSubject, prudential);
    conditionalBreakdowns.push({
      item,
      effectiveStatus: status,
      subject,
      excluded,
      prudential,
      issue,
    });
  }

  const legacySubject = sum(
    dir.va_art57c2d_CCNL2020_sommeOnnicomprensivita,
    dir.va_compensiExLege_rilevanti
  );
  const legacyExcluded = sum(
    dir.va_art57c2b_CCNL2020_risorseLeggeSponsor,
    dir.va_compensiExLege_nonRilevanti
  );
  const hasLegacyConditionalValues = DIRIGENZA2027_LEGACY_CONDITIONAL_FIELDS.some(
    field => Number(dir[field] ?? 0) > 0
  );

  // Sezione F — Residui e arretrati contrattuali (esclusi)
  const residui = dir.va_art57c3_CCNL2020_residuiAnnoPrecedente ?? 0;
  const rec046 = dir.va_art39c1_CCNL2024_recupero0_46MonteSalari2018_2020 ?? 0;
  const rec201 = dir.va_art39c1_CCNL2024_recupero2_01MonteSalari2018_2021_2023 ?? 0;
  const arr153 = d27.arretrati153Ms2015 ?? 0;
  const arr305 = d27.arretrati305Ms2021 ?? 0;
  const arr022_18 = d27.arretrati022Ms2018 ?? 0;
  const arr022_21 = d27.arretrati022Ms2021 ?? 0;
  const sectionFExcluded = sum(residui, rec046, rec201, arr153, arr305, arr022_18, arr022_21);

  // Sezione G — Decurtazioni/adeguamenti sul soggetto al limite
  const netAdjustment = FinancialMath.subtractExact(
    dir.lim_art23c2_DLGS75_2017_adeguamentoAnnualeTetto2016 ?? 0,
    Math.abs(dir.lim_art4_DL16_2014_misureMancatoRispettoVincoli ?? 0)
  );

  const subjectGross = sum(
    sectionASubject,
    sectionCSubject,
    sectionEConditionalSubject,
    legacySubject
  );
  const subjectRawAfterAdj = sum(subjectGross, netAdjustment);
  const reductionExceedsSubject = subjectRawAfterAdj < 0;
  if (reductionExceedsSubject) {
    validationIssues.push(
      'Le decurtazioni sul Fondo dirigenza superano le risorse dirigenziali soggette al limite.'
    );
  }
  const subjectNet = Math.max(0, subjectRawAfterAdj);
  const excludedNet = sum(
    sectionBExcluded,
    sectionDExcluded,
    sectionEConditionalExcluded,
    legacyExcluded,
    sectionFExcluded
  );
  const netTotal = sum(subjectNet, excludedNet);
  const stableGross = sum(sectionASubject, sectionBExcluded);
  const stableNet = Math.max(0, sum(stableGross, netAdjustment));
  const variableNet = FinancialMath.subtractExact(netTotal, stableNet);

  // Welfare integrativo (limite 2,5% ex art. 15 e art. 24, c. 2, CCNL 23.02.2026)
  const welfareIntegrativo = d27.welfareIntegrativo ?? 0;
  const welfareMax25 = FinancialMath.roundTo2DP(netTotal * 0.025);
  const welfareExceedsLimit = welfareIntegrativo > welfareMax25;
  if (welfareExceedsLimit) {
    validationIssues.push(
      `La quota destinata al welfare integrativo (${formatCurrency(welfareIntegrativo)}) supera il limite del 2,5% del Fondo dirigenza (${formatCurrency(welfareMax25)}).`
    );
  }

  return {
    status: 'VALID',
    structuralIssues: [],
    validationIssues,
    hasResidualValues,
    hasLegacyConditionalValues,
    hasPnrr2026Values,
    sectionASubject,
    sectionBExcluded,
    sectionCSubject,
    sectionDExcluded,
    sectionEConditionalSubject,
    sectionEConditionalExcluded,
    sectionFExcluded,
    legacySubject,
    legacyExcluded,
    prudentialSubject,
    netAdjustment,
    reductionExceedsSubject,
    subjectGross,
    subjectNet,
    excludedNet,
    stableNet,
    variableNet,
    netTotal,
    welfareIntegrativo,
    welfareMax25,
    welfareExceedsLimit,
    conditionalBreakdowns,
    base2020ConsolidatoLordo: base2020,
    base2020SubjectScorporato,
    incr153Amount: incr153,
    ria2020Amount: ria2020,
    baseOverlapIssue,
  };
}
