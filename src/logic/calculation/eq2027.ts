import Big from 'big.js';
import type {
  AnnualData,
  FondoAccessorioDipendenteData,
  FondoElevateQualificazioniData,
} from '../../domain';
import FinancialMath from '../../utils/financialMath';
import { formatCurrency } from '../../utils/formatters';
import { eqWith2027Splits, resolveSplit2027 } from './constitution2027';
import { resolveDl25Instruction2027 } from './dl25Instruction2027';

const sum = FinancialMath.sumAll;

export function roundUpToCent(value: Big.BigSource): number {
  return Number(new Big(value).round(2, Big.roundUp).toString());
}

export function resolveEq2027Analysis(
  annual: AnnualData,
  eqRaw: FondoElevateQualificazioniData,
  fad: FondoAccessorioDipendenteData,
  recoveryEq = 0
) {
  const eq = eqWith2027Splits(annual, eqRaw);
  const split2018 = annual.costituzione2027 ? resolveSplit2027(annual, 2018) : undefined;
  const split2021 = annual.costituzione2027 ? resolveSplit2027(annual, 2021) : undefined;

  const subjectGross = sum(
    eq.ris_fondoPO2017,
    eq.ris_incrementoConRiduzioneFondoDipendenti,
    eq.ris_incrementoLimiteArt23c2_DL34
  );
  const capReduction = Math.abs(eq.fin_art23c2_adeguamentoTetto2016 || 0);
  const capReductionExceedsSubject = capReduction > subjectGross;
  const subjectNet = Math.max(0, FinancialMath.subtractExact(subjectGross, capReduction));

  const excludedNet = sum(
    eq.ris_incremento022MonteSalari2018,
    eq.va_incremento022_ms2021_eq,
    eq.va_dl25_2025_armonizzazione,
    recoveryEq
  );
  const netTotal = sum(subjectNet, excludedNet);

  const posizione = eq.st_art16c2_retribuzionePosizione;
  const risultato = eq.va_art16c3_retribuzioneRisultato;
  const maggiorazioneSedi = eq.va_art18c5_CCNL2026_maggiorazioneSediLavoro ?? 0;
  const compensoInterim = eq.va_art16c5_CCNL2026_maggiorazioneInterim ?? 0;

  const allocatedTotal = posizione != null || risultato != null ? sum(posizione, risultato) : undefined;
  const unallocatedDelta = allocatedTotal != null
    ? FinancialMath.subtractExact(netTotal, allocatedTotal)
    : undefined;
  const minResultAmount = netTotal > 0 ? roundUpToCent(new Big(netTotal).times(0.15)) : 0;
  const minResultFromPosition = (posizione ?? 0) > 0
    ? roundUpToCent(new Big(posizione!).times(15).div(85))
    : 0;
  const resultPercentage = netTotal > 0 && risultato != null
    ? FinancialMath.roundTo2DP((risultato / netTotal) * 100)
    : undefined;
  const resultMeetsMinimum = netTotal === 0 || (risultato != null && risultato >= minResultAmount);
  const allocationBalanced =
    (netTotal === 0 && (posizione ?? 0) === 0 && (risultato ?? 0) === 0) ||
    (netTotal > 0 && posizione != null && risultato != null && unallocatedDelta === 0);

  const hasLegacy014 =
    (eqRaw.st_incremento014_ms2021_eq ?? 0) > 0 || (eqRaw.va_arretrati014_eq ?? 0) > 0;

  const dl25 = resolveDl25Instruction2027(annual, fad, eqRaw);
  const dl25OnInapplicableEntity =
    dl25.inapplicable && (eqRaw.va_dl25_2025_armonizzazione ?? 0) > 0;

  const d08FrdAmount = sum(
    ...(annual.costituzione2027?.reductions ?? [])
      .filter(r => r.code === 'D.08')
      .map(r => Math.max(0, FinancialMath.subtractExact(r.amount ?? 0, r.absorbed ?? 0)))
  );
  const possibleD08Duplication =
    (eqRaw.ris_incrementoConRiduzioneFondoDipendenti ?? 0) > 0 && d08FrdAmount > 0;

  const sediExceedsPosizione = maggiorazioneSedi > (posizione ?? 0);
  const interimExceedsRisultato = compensoInterim > (risultato ?? 0);

  const issues: string[] = [];
  if (capReductionExceedsSubject) {
    issues.push('La decurtazione per il rispetto del tetto 2016 supera la quota EQ soggetta al limite.');
  }
  if (dl25OnInapplicableEntity) {
    issues.push('L’armonizzazione D.L. 25/2025 non è applicabile alla tipologia dell’ente: azzera o verifica l’importo indicato.');
  }
  if ((eqRaw.va_dl25_2025_armonizzazione ?? 0) > 0 && dl25.combinedExceedsRemaining) {
    issues.push('La somma tra incremento FRD e quota EQ D.L. 25/2025 supera la capienza residua del limite del 48%.');
  }
  if (netTotal > 0) {
    if (posizione == null || risultato == null) {
      issues.push('Completa la destinazione delle risorse EQ tra retribuzione di posizione e retribuzione di risultato.');
    } else if (unallocatedDelta != null && unallocatedDelta < 0) {
      issues.push(
        `La destinazione tra posizione e risultato supera le risorse EQ disponibili di ${formatCurrency(Math.abs(unallocatedDelta))}.`
      );
    } else if (unallocatedDelta != null && unallocatedDelta > 0) {
      issues.push(
        `Destinazione incompleta: restano ${formatCurrency(unallocatedDelta)} di risorse EQ da attribuire tra posizione e risultato.`
      );
    }
    if (risultato != null && risultato < minResultAmount) {
      issues.push(
        `La retribuzione di risultato (${formatCurrency(risultato)}) è inferiore al minimo contrattuale del 15% (${formatCurrency(minResultAmount)}, art. 20, c. 4, CCNL 28.10.2026).`
      );
    }
  } else if ((posizione ?? 0) > 0 || (risultato ?? 0) > 0) {
    issues.push('Sono presenti importi di destinazione EQ a fronte di risorse EQ nette pari a zero.');
  }
  if (sediExceedsPosizione) {
    issues.push('La maggiorazione per gravosità sedi convenzionate è una quota della retribuzione di posizione e non può superarla.');
  }
  if (interimExceedsRisultato) {
    issues.push('Il compenso per incarichi ad interim è una quota della retribuzione di risultato e non può superarla.');
  }

  return {
    eq,
    split2018,
    split2021,
    recoveryEq,
    subjectGross,
    capReduction,
    capReductionExceedsSubject,
    subjectNet,
    excludedNet,
    netTotal,
    posizione,
    risultato,
    maggiorazioneSedi,
    compensoInterim,
    allocatedTotal,
    unallocatedDelta,
    minResultAmount,
    minResultFromPosition,
    resultPercentage,
    resultMeetsMinimum,
    allocationBalanced,
    hasLegacy014,
    dl25,
    dl25OnInapplicableEntity,
    d08FrdAmount,
    possibleD08Duplication,
    sediExceedsPosizione,
    interimExceedsRisultato,
    issues,
  };
}
