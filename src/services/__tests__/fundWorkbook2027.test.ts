import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import normative from '../../../public/normativa.json';
import type { FundData, NormativeData } from '../../domain';
import { createEmptyFundData } from '../../domain/emptyFund';
import { AreaQualifica } from '../../domain/enums';
import { normalizeInput } from '../../application/input/inputNormalizer';
import { calculateFundCompletely } from '../../logic';
import { buildFundWorkbook2027Catalog } from '../fundWorkbook2027Catalog';
import { makeFundWorkbook2027, readFundWorkbook2027 } from '../fundWorkbook2027';

const norme = normative as NormativeData;
const entity = 'Comune sintetico';
function practice(): FundData {
  const data = createEmptyFundData(2027);
  data.annualData.denominazioneEnte = entity;
  data.metadata = { snapshotStatus: 'OPEN', ownerNote: 'da conservare' };
  return data;
}

async function workbook(data?: FundData) {
  const file = new ExcelJS.Workbook();
  await file.xlsx.load(await makeFundWorkbook2027(data, norme, entity));
  return file;
}

function setValue(file: ExcelJS.Workbook, sheet: string, key: string, value: ExcelJS.CellValue) {
  const tab = file.getWorksheet(sheet)!;
  const row = (tab.getColumn(4).values as ExcelJS.CellValue[]).findIndex(item => item === key);
  expect(row).toBeGreaterThan(1);
  tab.getCell(row, 2).value = value;
}

describe('Modello Excel del Fondo 2027', () => {
  it('espone le voci tecniche di costituzione, i riscontri e i prospetti analitici', async () => {
    const catalog = buildFundWorkbook2027Catalog(norme);
    const names = [...catalog.sections, ...catalog.tables].map(sheet => sheet.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.every(name => name.length <= 31)).toBe(true);
    const fields = [...catalog.sections, ...catalog.tables].flatMap(sheet => sheet.fields);
    expect(fields.find(field => field.path === 'annualData.aperturaFondo2027.stableAmount'))
      .toMatchObject({ label: expect.stringContaining('Parte stabile netta del Fondo 2026'), kind: 'money' });
    expect(fields.map(field => field.path)).toEqual(expect.arrayContaining([
      'historicalData.quadroStorico2016.components.fondoStraordinario2016.source',
      'annualData.costituzione2027.existing.LEGACY_FAD_RESOURCE:vs_art79c2c_risorseScelteOrganizzative.act',
      'annualData.quadroRisorse2027.evidence.segretario.confirmed',
      'annualData.aperturaFondo2027.compartment60.population.*.percentage',
      'annualData.ccnlRecovery.instructions.*.requestedRecoveryAmount',
      'annualData.utilizzi2027.fixed.progression.cohorts.*.fundMonthly',
      'annualData.riparto2027.rows.*.vacation.vacationDays',
      'personaleServizio.dettagli.*.livelloPeoStoriche',
    ]));
    const file = await workbook();
    expect(file.getWorksheet('Parte stabile 2026')?.getColumn(4).hidden).toBe(true);
    expect(file.getWorksheet('Istruzioni')?.getCell('B2').value).toBe('');
  });

  it('fa un ciclo completo senza modificare dati o esiti, ed esporta gli importi come numeri Excel', async () => {
    const prior = practice();
    prior.annualData.aperturaFondo2027 = { source: 'external', stableAmount: 0, review: 'Verbale 17', outcome: 'conditional', conditions: 'Integrare il prospetto' };
    prior.annualData.quadroRisorse2027 = { secretaryMode: 'shared' };
    prior.fondoSegretarioComunaleData = {
      st_art3c6_CCNL2011_retribuzionePosizione: 10000, fin_percentualeCoperturaPostoSegretario: 40,
    };
    prior.annualData.costituzione2027 = {
      resources: [{ id: 'stanziamento', kind: 'a', amount: 6500, amountStatus: 'allocated' }],
      reductions: [{ id: 'riduzione', amount: 1000, title: 'Riduzione documentata' }],
      enactedTotal: 107000, adoption: 'draft',
    };
    prior.annualData.utilizzi2027 = { fixed: { allowance: { mode: 'personnel' } } };
    prior.annualData.riparto2027 = { rows: [{ id: 'premi', institute: 'individual', source: 'variable', proposed: 4000, agreed: 3000, paid: 1200 }] };
    prior.personaleServizio.dettagli = [{ id: 'persona-1', areaQualifica: AreaQualifica.ISTRUTTORE, partTimePercentage: 100, fullYearService: true, numeroDifferenziali: 1 }];
    const file = await workbook(prior);
    const amount = (file.getWorksheet('Dettaglio risorse variabili')!.getRow(2).values as ExcelJS.CellValue[])
      .findIndex(value => value === 'annualData.costituzione2027.resources.*.amount');
    expect(file.getWorksheet('Dettaglio risorse variabili')!.getCell(4, amount).value).toBe(6500);
    const buffer = await file.xlsx.writeBuffer();
    const identical = await readFundWorkbook2027(buffer, prior, norme, entity);
    expect(identical.changes).toEqual([]);
    expect(identical.data).toEqual(prior);
    const transferred = await readFundWorkbook2027(buffer, practice(), norme, entity);
    expect(transferred.data.annualData.costituzione2027).toEqual(prior.annualData.costituzione2027);
    expect(transferred.data.personaleServizio.dettagli).toEqual(prior.personaleServizio.dettagli);
    expect(transferred.data.annualData.riparto2027).toEqual(prior.annualData.riparto2027);
    expect(calculateFundCompletely(normalizeInput(transferred.data), norme).fondi)
      .toEqual(calculateFundCompletely(normalizeInput(prior), norme).fondi);
  });

  it('importa zero, riferimenti e righe senza sostituire i campi lasciati vuoti', async () => {
    const base = practice();
    base.annualData.aperturaFondo2027 = { stableAmount: 100000, review: 'Verbale già registrato' };
    base.annualData.simulatoreInput.simStipendiTabellari2023 = 300000;
    const file = await workbook();
    setValue(file, 'Parte stabile 2026', 'annualData.aperturaFondo2027.stableAmount', 0);
    setValue(file, 'Incrementi e recuperi', 'annualData.simulatoreInput.simStipendiTabellari2023', '#SVUOTA');
    const sheet = file.getWorksheet('Dettaglio risorse variabili')!;
    const column = (sheet.getRow(2).values as ExcelJS.CellValue[]).findIndex(key => key === 'annualData.costituzione2027.resources.*.amount');
    sheet.getCell(4, column).value = '6.500,00';
    const result = await readFundWorkbook2027(await file.xlsx.writeBuffer(), base, norme, entity);
    expect(result.data.annualData.aperturaFondo2027).toEqual({ stableAmount: 0, review: 'Verbale già registrato' });
    expect(result.data.annualData.costituzione2027?.resources?.[0]).toMatchObject({ id: expect.any(String), amount: 6500 });
    expect(result.data.annualData.simulatoreInput.simStipendiTabellari2023).toBeUndefined();
    expect(base.annualData.aperturaFondo2027.stableAmount).toBe(100000);
    expect(result.data.metadata).toEqual(base.metadata);
  });

  it('rifiuta formule, importi oltre i centesimi e pratiche diverse senza applicare modifiche', async () => {
    const base = practice();
    const file = await workbook(base);
    setValue(file, 'Parte stabile 2026', 'annualData.aperturaFondo2027.stableAmount', { formula: '1+1', result: 2 });
    setValue(file, 'Risorse variabili e atto', 'annualData.costituzione2027.enactedTotal', 1000.001);
    const buffer = await file.xlsx.writeBuffer();
    await expect(readFundWorkbook2027(buffer, base, norme, 'Altro ente')).rejects.toThrow('diverso');
    await expect(readFundWorkbook2027(buffer, base, norme, entity)).rejects.toThrow(/formule[\s\S]*decimali/);
    expect(base.annualData.aperturaFondo2027).toBeUndefined();
    base.metadata.snapshotStatus = 'CLOSED';
    await expect(readFundWorkbook2027(buffer, base, norme, entity)).rejects.toThrow('annualità 2027 aperta');
  });
});
