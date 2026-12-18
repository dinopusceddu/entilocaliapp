import { describe, expect, it } from 'vitest';
import { createEmptyFundData } from '../../domain/emptyFund';
import type { CalculationResult, FundLedgerEntry } from '../../domain';
import { deriveCanonicalFundResult } from '../../logic/calculation/canonicalFundLedger';
import { presentFundDossier2027 } from '../../presenters/fundDocuments2027';
import { buildDocuments2027Workbook, document2027Text } from '../documents/fundDocuments2027';

function setup() {
  const fund = createEmptyFundData(2027, 'Comune sintetico');
  const absent = { mode: 'notApplicable' as const, source: 'Prospetto personale 2027' };
  fund.annualData.aperturaFondo2027 = { stableAmount: 100000, source: 'external', 'determination': 'Atto 2026',
    schedule: 'Allegato', review: 'Verbale 26', area: 'employees', outcome: 'favorable', confirmed: true };
  fund.annualData.costituzione2027 = { adoption: 'adopted', constitutiveAct: 'Atto 2027', enactedTotal: 107000 };
  fund.annualData.utilizzi2027 = { residuesReview: 'Ricognizione contabile', fixed: {
    progression: { mode: 'document', source: 'Prospetto 2027', period: '2027' },
    allowance: absent, nursery: absent, formerVIII: absent,
  } };
  fund.distribuzioneRisorseData.u_diffProgressioniStoriche = 30000;
  fund.annualData.riparto2027 = { agreement: 'CCI 2027', rows: [
    { id: 'performance-docs', institute: 'organisational', source: 'variable', proposed: 1400, act: 'Istruttoria' },
    { id: 'welfare-docs', institute: 'welfare', source: 'variable', proposed: 2400, act: 'Istruttoria' },
    { id: 'specifiche-docs', institute: 'responsibilities', source: 'variable', proposed: 1200, act: 'Istruttoria' },
    { id: 'ind', institute: 'individual', source: 'stable', proposed: 70000, agreed: 3000, paid: 1200, paymentAct: 'Liquidazione 1', act: 'Istruttoria' },
  ] };
  const entry = { source: 'MANUAL', operation: 'ADDITION', art23Treatment: 'SUBJECT', status: 'VALID', competenceYear: 2027 } as const;
  const rows: FundLedgerEntry[] = [
    { ...entry, id: 'stable', component: 'STABLE', amount: 100000 },
    { ...entry, id: 'var', component: 'VARIABLE', amount: 6000 },
    { ...entry, id: 'cut', component: 'VARIABLE', operation: 'DEDUCTION', amount: 1000, provenance: { target: 'var' } },
    { ...entry, id: 'law', component: 'VARIABLE', amount: 2000, art23Treatment: 'EXCLUDED',
      provenance: { kind: 'e', destination: 'Funzioni tecniche', act: 'Atto L1' } },
  ];
  const result = { canonicalFund: deriveCanonicalFundResult(rows), compliance: { art23c2: {
    status: 'VALID', comparisonReady: true, isCompliant: true, limite: 220000, valoreSoggetto: 145000, delta: 75000, review2027: {
      limitReady: true, forecast: false, initialLimit: 200000, art33: 20000, rows: [], issues: [],
    },
  } } } as unknown as CalculationResult;
  return { fund, result };
}

describe('Documenti della pratica guidata 2027', () => {
  it('mantiene stati distinti e usa gli stessi valori nei fogli e nelle destinazioni', () => {
    const { fund, result } = setup();
    const before = structuredClone(fund);
    const dossier = presentFundDossier2027(fund, result);
    expect(dossier.DETERMINA.draft).toBe(false);
    expect(dossier.PROSPETTO.draft).toBe(true);
    expect(fund).toEqual(before);
    const workbook = buildDocuments2027Workbook(dossier);
    expect(workbook.worksheets.map(sheet => sheet.name)).toEqual(['Costituzione', 'Limite', 'Utilizzi']);
    expect(workbook.getWorksheet('Utilizzi')?.getColumn(2).values).toContain(77000);
    expect(workbook.getWorksheet('Limite')?.getColumn(2).values).toContain(145000);
    const beforeText = document2027Text(dossier.PROSPETTO);
    expect(beforeText).toMatch(/Carenza €\s100,00/);
    expect(dossier.PROSPETTO.notices.find(item => /Carenza €\s100,00\./.test(item.effect))?.target.id).toBe('riparto-performance-docs');
    const rows = fund.annualData.riparto2027!.rows!;
    rows[0].proposed = 1500;
    rows[1].proposed = 2300;
    const updated = document2027Text(presentFundDossier2027(fund, result).PROSPETTO);
    expect(updated).not.toMatch(/Carenza €\s100,00/);
    expect(updated).toMatch(/Premi per la performance individuale[^\r]+€\s3\.000,00[^\r]+€\s1\.200,00[^\r]+€\s1\.800,00/);
    expect(beforeText).toContain('Quota di performance inferiore al 30%');
  });
  it('distingue gli importi ancora da acquisire dal computo figurativo documentato', () => {
    const { fund, result } = setup();
    const base: FundLedgerEntry = { id: 'ART37_BASE', component: 'STABLE', operation: 'ADDITION',
      art23Treatment: 'SUBJECT', status: 'UNDETERMINED', amount: null, competenceYear: 2027, source: 'MANUAL' };
    const canonicalFund = deriveCanonicalFundResult([base, { ...base, id: 'ART60_ART23_FIGURATIVE',
      economicEffect: false, status: 'VALID', amount: 70839 }]);
    const output = document2027Text(presentFundDossier2027(fund, { ...result, canonicalFund }).DETERMINA);
    expect(output).toMatch(/Parte stabile prima delle decurtazioni[^\r\n]*Da acquisire/);
    expect(output).toMatch(/Subtotale delle sole voci verificate[^\r\n]*Da acquisire/);
    expect(output).toMatch(/Subtotale rilevante del comparto[^\r\n]*70\.?839,00/);
  });
  it('mantiene la bozza se mancano lo stato di adozione o la quadratura e stampa tutti gli esiti del confronto', () => {
    const { fund, result } = setup();
    const act = fund.annualData.costituzione2027!;
    delete act.adoption;
    const document = () => presentFundDossier2027(fund, result).DETERMINA;
    const output = () => document2027Text(document());
    expect(document().draft).toBe(true);
    expect(output()).toMatch(/Stato di adozione[^\r]+Da verificare/);
    expect(output()).toMatch(/Scostamento rispetto all’atto[^\r]+0,00 · Importi coincidenti/);
    act.adoption = 'adopted';
    act.enactedTotal = 106500;
    expect(document().draft).toBe(true);
    expect(output()).toMatch(/Scostamento rispetto all’atto[^\r]+500,00 · Fondo superiore alla determina/);
    act.enactedTotal = 107500;
    expect(output()).toMatch(/Scostamento rispetto all’atto[^\r]+500,00 · Fondo inferiore alla determina/);
    delete act.enactedTotal;
    expect(output()).toMatch(/Scostamento rispetto all’atto[^\r]+Totale dell’atto da acquisire/);
  });
  it('mantiene stampabili determina e relazione senza estremi e avvisa prima della firma', () => {
    const { fund, result } = setup();
    delete fund.annualData.costituzione2027!.constitutiveAct;
    fund.annualData.documentMetadata = { notaGenerale: 'Nota istruttoria di prova' };
    const documents = presentFundDossier2027(fund, result);
    for (const model of [documents.DETERMINA, documents.RELAZIONE]) {
      const text = document2027Text(model);
      expect(text).toContain('BOZZA');
      expect(text).toContain('Prima della firma');
      expect(text).toContain('Nota istruttoria di prova');
    }
  });

  it('stampa in bozza il parere dirigenziale e il parere pertinente da acquisire', () => {
    const { fund } = setup();
    fund.annualData.aperturaFondo2027 = { review: 'Verbale n. 70 del 04/06/2026', area: 'management' };
    const draft = presentFundDossier2027(fund).DETERMINA;
    const output = document2027Text(draft);
    expect(output).toContain('BOZZA');
    expect(output).toContain('riguarda il personale dirigente');
    expect(output).toContain('Acquisisci il parere sul Fondo del personale non dirigente.');
    expect(output).toContain('Costituzione → Personale → Parte stabile certificata 2026');
  });
  it('in apertura riporta la stabile proposta senza presentare uno zero come simulazione del Fondo', () => {
    const { fund, result } = setup();
    delete fund.annualData.costituzione2027;
    fund.annualData.aperturaFondo2027 = { source: 'external', stableAmount: 100000 };
    const resultAtOpening = { ...result, canonicalFund: deriveCanonicalFundResult([
      { ...result.canonicalFund.entries[0], amount: null, status: 'UNDETERMINED' },
      { ...result.canonicalFund.entries[1], amount: 0 },
    ]) };
    const document = presentFundDossier2027(fund, resultAtOpening).DETERMINA;
    expect(document.draft).toBe(true);
    const output = document2027Text(document);
    expect(output).toMatch(/Base 2026 riportata per la simulazione[^\r]+€\s100\.000,00/);
    expect(output).not.toContain('Simulazione con gli importi disponibili');
  });
});
