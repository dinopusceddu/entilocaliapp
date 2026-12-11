import type { AnnualData, FondoAccessorioDipendenteData, FundLedgerEntry } from '../../domain';
import { openingRequirements } from '../../domain/fundOpening2027';
import { overtimeFadKeys } from '../../domain/overtime2027';
import { stableLetters, stable2027Catalog, stable2027FadKeys } from '../../domain/stable2027';
import FinancialMath from '../../utils/financialMath';
import { mapLegacyTipologiaEnteToArt33EntityType } from '../shared/art33ApplicationPolicy';
import { getDl25ApplicabilityStatus } from '../wizard2026/dl25Increment';

import { resolveDl25Instruction2027 } from './dl25Instruction2027';

const sum = FinancialMath.sumAll;

export function resolveStable2027(annual: AnnualData, fad: FondoAccessorioDipendenteData, dl25Status?: FundLedgerEntry['status']) {
  const info = annual.risorseStabili2027 ?? {};
  const opening = annual.aperturaFondo2027 ?? {};
  const certified = opening.confirmed === true && !openingRequirements(opening).length;
  const base = opening.stableAmount;
  const baseQualified = certified && info.baseSubject != null && base != null && info.baseSubject <= base && !!info.baseSource?.trim();
  const entity = annual.entityClassification?.entityType ?? mapLegacyTipologiaEnteToArt33EntityType(annual.tipologiaEnte);
  const censusReady = info.census != null && Number.isSafeInteger(info.census) && info.census >= 0 && !!info.censusSource?.trim();
  const asp = entity === 'ASP' || info.assimilated === true;
  const legacyRiparto = info.rows?.b;
  const outsideMunicipalScope = entity && entity !== 'COMUNE' && entity !== 'ALTRO';
  const ripartoStatus = outsideMunicipalScope ? 'nonRecipient' : entity !== 'COMUNE' ? 'pending'
    : info.ripartoStatus ? info.ripartoSource?.trim() ? info.ripartoStatus : 'pending'
    : legacyRiparto?.confirmed && legacyRiparto.amount != null && legacyRiparto.source?.trim() ? 'recipient' : 'pending';
  const ripartoSource = outsideMunicipalScope ? 'Tipologia di ente · art. 1, comma 674, L. 199/2025'
    : info.ripartoStatus ? info.ripartoSource : ripartoStatus === 'recipient' ? legacyRiparto?.source : undefined;
  const cAnnual = censusReady && ripartoStatus === 'nonRecipient' ? sum(info.census! * 164.75) : undefined;
  const cessations = info.cessations ?? [];
  const keys = new Map<string, number>();
  const cessationRows = cessations.map(row => {
    const ref = row.reference?.trim().toLocaleLowerCase('it-IT');
    if (ref) keys.set(ref, (keys.get(ref) ?? 0) + 1);
    const amount = row.year === 2026 && row.ria != null && row.personal != null && row.thirteenth != null
      ? sum((row.ria + row.personal) * 12, row.thirteenth) : undefined;
    return { ...row, amount, ref };
  });
  const cessationReady = cessationRows.length > 0 && cessationRows.every(row => row.amount != null && row.ref && keys.get(row.ref) === 1);
  const rows = stableLetters.filter(letter => letter !== 'h').map(letter => {
    const evidence = info.rows?.[letter];
    if (letter === 'd' && annual.dl25?.instruction2027) {
      const review = resolveDl25Instruction2027(annual, fad);
      return { letter, inapplicable: review.inapplicable, absent: false, gross: review.gross, included: review.included,
        source: review.source, issue: review.issues.join(' '), qualified: review.amount != null,
        newAmount: review.amount, excluded: true };
    }
    const scope = entity && getDl25ApplicabilityStatus(entity);
    const inapplicable = (letter === 'b' && ripartoStatus === 'nonRecipient') || (letter === 'c' && ripartoStatus === 'recipient')
      || (letter === 'd' && scope === 'NOT_APPLICABLE');
    const optional = ['d', 'e', 'f', 'g'].includes(letter);
    const absent = optional && evidence?.absent === true;
    const entered = letter === 'd' ? fad.st_incrementoDL25_2025 ?? fad.st_incrementoDecretoPA
      : letter === 'g' ? fad[stable2027FadKeys.g] : evidence?.amount;
    const gross = letter === 'a' ? (censusReady ? sum(info.census! * (asp ? 104 : 52)) : undefined)
      : letter === 'c' ? (cAnnual == null ? undefined : sum(cAnnual / 2))
      : letter === 'e' ? (cessationReady ? sum(...cessationRows.map(row => row.amount)) : undefined) : entered;
    const requiresAct = letter !== 'a' && letter !== 'c';
    const source = requiresAct ? evidence?.source : info.censusSource;
    const included = absent ? 0 : evidence?.included;
    const classificationIssue = !entity ? 'Indica la tipologia dell’ente nella scheda di apertura.' :
      letter === 'a' && info.assimilated === true && entity !== 'ASP' && !info.assimilationSource?.trim()
        ? 'Indica il riscontro dell’assimilazione ad ASP secondo il CCNQ.' : '';
    const issue = inapplicable ? '' : classificationIssue
      || ((letter === 'b' || letter === 'c') && ripartoStatus === 'pending'
        ? 'Verifica se l’ente è destinatario del provvedimento di riparto ex art. 43 e registra il riscontro.' : '')
      || (!absent && letter === 'b' && (gross == null || !source?.trim())
        ? 'Manca il provvedimento di riparto del Comune. Inserisci l’importo assegnato al netto di oneri riflessi e IRAP.' : '')
      || (!absent && letter === 'e' && !cessationReady
        ? 'Completa il prospetto delle cessazioni 2026 con riferimenti distinti, importi mensili e tredicesima.' : '')
      || (!absent && (letter === 'a' || letter === 'c') && !censusReady
        ? 'Acquisisci il prospetto dei destinatari in servizio al 31 dicembre 2023.' : '')
      || (!(absent || gross != null) || !source?.trim() ? 'Indica l’atto e l’importo o attesta l’assenza della risorsa.' : '')
      || (absent && (gross ?? 0) > 0 ? 'Riconcilia l’importo presente con l’attestazione di assenza.' : '')
      || (!absent && (included == null || included > gross! || (included > 0 && (base == null || included > base)))
        ? 'Indica la quota già compresa nella base e riconciliala con il prospetto.' : '')
      || (letter === 'd' && !absent && gross! > (included ?? 0) && dl25Status !== 'VALID'
        ? 'Acquisisci la verifica di ammissibilità, sostenibilità e stanziamento nella pratica D.L. 25/2025.' : '')
      || (letter === 'f' && !absent && gross! > (included ?? 0) && (!evidence?.treatment ||
        (evidence.treatment === 'excluded' && !evidence.exclusionSource?.trim()))
        ? 'Qualifica la quota finanziata da terzi ai fini del limite. Per l’esclusione indica il titolo.' : '');
    const qualified = !issue && !inapplicable && evidence?.confirmed === true;
    const newAmount = qualified ? absent ? 0 : sum(gross, -included!) : undefined;
    const excluded = stable2027Catalog[letter].excluded === true || (letter === 'f' && evidence?.treatment === 'excluded');
    return { letter, inapplicable, absent, gross, included, source, issue, qualified, newAmount, excluded };
  });
  const duplicates = sum(...rows.filter(row => row.qualified).map(row => row.included),
    annual.straordinario2027?.stable?.confirmed && annual.straordinario2027.stable.consolidated ? fad[overtimeFadKeys.stable] : 0);
  const overlapIssue = duplicates > (base ?? 0) ? 'Le quote dichiarate già comprese superano la base 2026. Riconcilia il prospetto.' : '';
  return { base, certified, baseQualified, rows, cAnnual, cessationRows, overlapIssue, entity, ripartoStatus, ripartoSource };
}
