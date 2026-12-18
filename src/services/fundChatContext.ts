import { fundMessage } from '../domain/fundMessages';
import type { CalculationResult, FundData } from '../domain';
import { presentArt23Verification } from '../domain/art23Verification';
import { allocationInstitutes } from '../domain/allocation2027';
import { fixedUses } from '../domain/uses2027';
import { resolveEq2027Analysis } from '../logic/calculation/eq2027';
import { resolveOvertime2027 } from '../logic/calculation/overtime2027';
import { resolveAllocation2027 } from '../logic/distribution/allocation2027';
import { formatCurrency } from '../utils/formatters';

const eur = (val?: number | null, fallback = 'non disponibile'): string =>
  val == null || !Number.isFinite(val) ? fallback : formatCurrency(val, fallback);

const centsEur = (cents?: number | null, fallback = 'non disponibile'): string =>
  cents == null || !Number.isFinite(cents) ? fallback : formatCurrency(cents / 100, fallback);

export function buildFundChatContext(params: {
  fundData?: FundData | null;
  calculationResult?: CalculationResult | null;
  entityName?: string;
  currentYear?: number;
}): string {
  const { fundData, calculationResult, entityName, currentYear } = params;
  if (!fundData) return 'Dati Ente non disponibili.';

  const annual = fundData.annualData;
  const year = currentYear ?? annual.annoRiferimento;
  const name = entityName || annual.denominazioneEnte || 'Ente non specificato';
  const lines: string[] = [];

  lines.push(`CONTESTO COMPLETO PRATICA E RISORSE DEL FONDO (${year}):`);
  lines.push(`- Nome Ente: ${name}`);
  lines.push(`- Anno di riferimento dati: ${year}`);
  lines.push(`- Tipologia Ente: ${annual.entityClassification?.entityType || annual.tipologiaEnte || 'Non specificata'}`);
  lines.push(`- Ente con Dirigenza: ${annual.hasDirigenza ? 'Sì' : 'No'}`);
  lines.push(`- Stato pratica: ${fundData.metadata?.snapshotStatus === 'CLOSED' ? 'Chiusa (sola lettura)' : 'Aperta (in lavorazione)'}`);
  lines.push(`- Personale censito in Personale in servizio: ${fundData.personaleServizio?.dettagli?.length ?? 0}`);
  lines.push(`- Consistenza Personale Anno Rif: ${annual.personaleAnnoRifPerArt23?.length || 0}`);
  lines.push(`- Consistenza Personale 2018: ${annual.personale2018PerArt23?.length || 0}`);
  if (annual.riparto2027?.performanceParticipants != null) {
    lines.push(`- Partecipanti distribuzione indicati direttamente in Art. 48: ${annual.riparto2027.performanceParticipants}`);
  }

  if (!calculationResult) {
    lines.push('');
    lines.push('CALCOLO NON ANCORA ESEGUITO O ASSENTE: eseguire il ricalcolo nell’applicativo per ottenere totali e verifiche aggiornate.');
    return lines.join('\n');
  }

  const art23View = presentArt23Verification(calculationResult);
  const c = calculationResult.compliance.art23c2;
  lines.push('');
  lines.push('VERIFICA COMPLESSIVA LIMITE ART. 23, C. 2, D.LGS. 75/2017:');
  lines.push(`- Totale Risorse Costituzione Fondo dell'anno in corso (calcolato): € ${calculationResult.totals.totaleFondo.toFixed(2)}`);
  lines.push(`- Esito qualificato Art. 23: ${art23View.label}`);
  lines.push(`- Prerequisiti mancanti Art. 23: ${art23View.issues.map(fundMessage).join(', ') || 'nessuno segnalato'}`);
  lines.push(`- Risorse soggette Art. 23 (dato diagnostico): € ${c.valoreSoggetto.toFixed(2)}`);
  lines.push(`- Limite Art. 23: ${art23View.formattedLimit}`);
  if (art23View.ready) {
    lines.push(`- Margine (+) / Superamento (-) rispetto al limite: ${eur(c.delta)}`);
  }
  lines.push('- Non dedurre la conformità dagli importi diagnostici se l\'esito non è determinato.');

  lines.push('');
  lines.push('SINTESI FONDI CALCOLATI:');
  lines.push(`- Fondo Personale Dipendente: Stabile ${eur(calculationResult.fondi.dipendente.summary.totaleStabile)} | Variabile ${eur(calculationResult.fondi.dipendente.summary.totaleVariabile)} | Totale ${eur(calculationResult.fondi.dipendente.summary.totaleFondo)}`);
  lines.push(`- Fondo Elevate Qualificazioni (sintesi): ${eur(calculationResult.fondi.eq.summary.totaleFondo)}`);
  lines.push(`- Fondo Segretario Comunale (sintesi): ${eur(calculationResult.fondi.segretario.summary.totaleFondo)}`);
  if (annual.hasDirigenza) {
    lines.push(`- Fondo Dirigenza (sintesi): ${eur(calculationResult.fondi.dirigenza.summary.totaleFondo)}`);
  }
  lines.push(`- Totale Generale Risorse Decentrate (globale): ${eur(calculationResult.totals.totaleFondo)}`);

  // Dettaglio voci canoniche della costituzione (ledger)
  const canonical = calculationResult.canonicalFund;
  if (canonical) {
    lines.push('');
    lines.push(`COSTITUZIONE FONDO PERSONALE DIPENDENTE (LEDGER CANONICO — stato ${canonical.status}):`);
    lines.push(`- Totale netto Fondo: ${eur(canonical.total)} (Stabile netta: ${eur(canonical.stableTotal)} | Variabile netta: ${eur(canonical.variableTotal)})`);
    const activeEntries = canonical.entries.filter(
      e => e.economicEffect !== false && ((e.amount ?? 0) !== 0 || e.status !== 'VALID')
    );
    if (activeEntries.length > 0) {
      lines.push('- Voci di costituzione registrate:');
      for (const entry of activeEntries.slice(0, 45)) {
        const prov = (entry.provenance ?? {}) as { title?: string; description?: string; statutorySource?: string; act?: string };
        const label = prov.title || prov.description || entry.normativeRef || entry.id;
        const sign = entry.operation === 'DEDUCTION' ? '-' : '+';
        const comp = entry.component === 'STABLE' ? 'Stabile' : 'Variabile';
        const lim = entry.art23Treatment === 'EXCLUDED' ? 'Esclusa limite' : 'Soggetta limite';
        lines.push(
          `  * [${comp} | ${sign} | ${lim} | ${entry.status}] ${label}: ${eur(entry.amount)}${prov.statutorySource ? ` (${prov.statutorySource})` : ''}`
        );
      }
      if (activeEntries.length > 45) {
        lines.push(`  * ... (+${activeEntries.length - 45} ulteriori voci di costituzione)`);
      }
    }
  }

  // Sezioni specifiche 2027
  if (year === 2027) {
    const eq2027 = resolveEq2027Analysis(annual, fundData.fondoElevateQualificazioniData || {}, fundData.fondoAccessorioDipendenteData || {});
    lines.push('');
    lines.push('DETTAGLIO FONDO ELEVATE QUALIFICAZIONI (EQ) 2027:');
    lines.push(`- Risorse EQ nette: ${eur(eq2027.netTotal)} (Soggette limite: ${eur(eq2027.subjectNet)} | Escluse: ${eur(eq2027.excludedNet)})`);
    lines.push(`- Destinazione Posizione: ${eur(eq2027.posizione)} | Risultato: ${eur(eq2027.risultato)} (${eq2027.resultPercentage != null ? `${eq2027.resultPercentage}%` : 'n.d.'}, minimo contrattuale 15% = ${eur(eq2027.minResultAmount)})`);
    if (eq2027.issues.length > 0) {
      lines.push(`- Rilievi EQ: ${eq2027.issues.map(fundMessage).join(' ; ')}`);
    }

    const ot2027 = resolveOvertime2027(annual, fundData.fondoAccessorioDipendenteData || {});
    lines.push('');
    lines.push('DETTAGLIO FONDO LAVORO STRAORDINARIO 2027:');
    lines.push(`- Dotazione di partenza: ${eur(ot2027.start)} | Ordinario soggetto dopo riduzioni/incrementi: ${eur(ot2027.ordinary)} | Totale complessivo: ${eur(ot2027.total)} (Soggetto: ${eur(ot2027.subject)} | Escluso: ${eur(ot2027.excluded)})`);
    if (ot2027.variableAddition > 0) {
      lines.push(`- Economie straordinario riportabili nel Fondo variabile 2027: ${eur(ot2027.variableAddition)}`);
    }

    const alloc = resolveAllocation2027(
      {
        annualData: annual,
        distribuzioneRisorseData: fundData.distribuzioneRisorseData,
        personaleServizio: fundData.personaleServizio,
      },
      calculationResult
    );
    const uses = alloc.uses;
    const phase = annual.riparto2027?.phase ?? (alloc.hasAgreement || alloc.rows.some(r => r.paid != null || r.savings != null) ? 'distribution' : 'planning');

    lines.push('');
    lines.push('DISTRIBUZIONE RISORSE FONDO 2027 (ART. 38 CCNL 28.10.2026):');
    lines.push(`- Fase operativa attiva: ${phase === 'distribution' ? 'Fase 2 · Distribuzione (Erogato e Risparmi)' : 'Fase 1 · Contrattazione (Stanziato)'}`);
    lines.push(`- Oneri fissi consolidati (F01–F06): ${eur(uses.fixed)} -> Disponibile contrattazione: ${eur(uses.available)} | Vincoli riservati: ${eur(uses.restricted)} | Libero da ripartire: ${eur(uses.free)} (Stabile libera: ${eur(uses.stableFree)} | Variabile libera: ${eur(uses.variableFree)})`);
    for (const fixedRow of uses.rows) {
      if ((fixedRow.effective ?? 0) > 0 || fixedRow.mode === 'notApplicable') {
        lines.push(`  * ${fixedUses[fixedRow.kind]}: ${fixedRow.mode === 'notApplicable' ? 'Inapplicabilità attestata' : eur(fixedRow.effective)}`);
      }
    }

    lines.push(`- Proposto sulle risorse libere: ${centsEur(alloc.proposal.unrestricted)} | Totale allocato (con vincoli): ${centsEur(alloc.proposal.reconciled)} | Saldo libero residuo: ${centsEur(alloc.proposal.freeBalance)}`);
    lines.push(`- Controlli Art. 38, c. 3 (Vnet = ${centsEur(alloc.basis)}, Esclusioni Vnet = ${centsEur(alloc.excluded)}):`);
    lines.push(`  * Prevalenza lett. a)–f) (> 50% Vnet): destinati ${centsEur(alloc.proposal.group)} / minimo ${centsEur(alloc.proposal.majorityMinimum)} -> ${alloc.proposal.majorityGap === 0 ? 'RISPETTATO' : alloc.proposal.majorityGap != null ? `MANCANO ${centsEur(alloc.proposal.majorityGap)}` : 'DA VERIFICARE'}`);
    lines.push(`  * Quota Performance (>= 30% Vnet): destinati ${centsEur(alloc.proposal.performance)} / minimo ${centsEur(alloc.proposal.performanceMinimum)} -> ${alloc.proposal.performanceGap === 0 ? 'RISPETTATO' : alloc.proposal.performanceGap != null ? `MANCANO ${centsEur(alloc.proposal.performanceGap)}` : 'DA VERIFICARE'}`);

    const pb = alloc.performanceBudget;
    lines.push(`- Sezione 3 · Budget automatico Performance: ${centsEur(pb.availableTotal)} (Variabile libera: ${centsEur(pb.availableVariable)} | Stabile libera: ${centsEur(pb.availableStable)}) | Inclusione automatica nel riparto: ${alloc.autoPerformanceActive ? 'SÌ' : 'NO'}`);
    if (alloc.performancePlan.status === 'AVAILABLE') {
      const pp = alloc.performancePlan;
      lines.push(`  * Riparto % Ind./Org.: ${pp.individualPercent}% / ${pp.organisationalPercent}%`);
      lines.push(`  * Perf. individuale totale: ${eur(pp.individualTotal)} (Ordinaria N02: ${eur(pp.individualOrdinary)} | Maggiorazione Art. 48 N03: ${eur(pp.premiumTotal)}, applicabilità Art. 48: ${pp.art48Applicable === false ? 'NO (<=5 dip.)' : pp.art48Applicable === true ? `SÌ (${alloc.personnelCount} dip., min ${pp.minPremiumPercent}%)` : 'organico da indicare'})`);
      lines.push(`  * Perf. organizzativa totale: ${eur(pp.organisationalTotal)} (Progetti scorporati: ${eur(pp.projectsTotal)} | Organizzativa netta: ${eur(pp.organisationalNet)})`);
    }

    if (alloc.rows.length > 0) {
      lines.push('- Righe di destinazione attive nel riparto:');
      for (const r of alloc.rows.slice(0, 35)) {
        const inst = r.institute ? `${allocationInstitutes[r.institute].code} ${allocationInstitutes[r.institute].title}` : 'Da indicare';
        const src = alloc.sources.find(s => s.id === r.source)?.name ?? r.source ?? 'n.d.';
        lines.push(`  * ${inst} [${src}]: Stanziato ${eur(r.proposed)}${r.agreed != null ? ` | Concordato CCI ${eur(r.agreed)}` : ''}${r.paid != null ? ` | Erogato ${eur(r.paid)}` : ''}${r.savings != null ? ` | Risparmi ${eur(r.savings)}` : ''}`);
      }
    }

    if (phase === 'distribution') {
      lines.push(`- Economie calcolate Fase 2: Totali ${centsEur(alloc.closeout.expectedSavings)} (Stabili riportabili 2028: ${centsEur(alloc.closeout.stableCarryoverSavings)} | Variabili bilancio: ${centsEur(alloc.closeout.variableBudgetSavings)} | Vincolate: ${centsEur(alloc.closeout.restrictedSavings)}) — Stato consuntivo: ${alloc.closeout.status}`);
    }

    const allIssues = [...uses.issues.map(i => `${i.title}: ${i.message}`), ...alloc.issues.map(i => i.message)];
    if (allIssues.length > 0) {
      lines.push(`- Rilievi aperti in Distribuzione 2027: ${allIssues.slice(0, 10).join(' ; ')}`);
    }
  }

  return lines.join('\n').slice(0, 16_000);
}
