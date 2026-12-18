import ExcelJS from 'exceljs';
import JSZip from 'jszip';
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
  return tab.getRow(row);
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

  it('usa etichette e opzioni italiane in tutto il catalogo e in ogni cella visibile del modello', async () => {
    const catalog = buildFundWorkbook2027Catalog(norme);
    const sections = [...catalog.sections, ...catalog.tables];
    const fields = new Map(sections.flatMap(sheet => sheet.fields.map(field => [field.path, field] as const)));
    const forbidden = /\b(?:External|Entity classification|Year|Other|Calamita)\b|(?:^|·\s*)(?:va|st|fin|cl|sim|vs|vn|ris|lim|u|p)(?:_|\s)|\b(?:annualData|historicalData|riparto2027|costituzione2027)\b/iu;
    for (const { name, fields } of sections) {
      expect(name).not.toMatch(forbidden);
      for (const field of fields) {
        expect([field.label, ...Object.values(field.options ?? {})].filter(label => forbidden.test(label)), field.path).toEqual([]);
      }
    }

    expect(fields.get('annualData.aperturaFondo2027.conditions')?.label).toContain('Condizioni formulate dall’organo di revisione');
    for (const field of ['applicable', 'daily', 'days', 'act']) {
      expect(fields.get('annualData.riparto2027.allowances.conditions.' + field)?.label).toMatch(/^Indennità per condizioni di lavoro · /);
      expect(fields.get('annualData.riparto2027.allowances.external.' + field)?.label).toMatch(/^Indennità di servizio esterno · /);
    }
    expect(fields.get('annualData.entityClassification.entityType')?.label).toBe('Classificazione dell’ente · Natura giuridica dell’ente');
    expect(fields.get('annualData.risorseStabili2027.cessations.*.year')?.label).toBe('Anno di cessazione');
    expect(fields.get('annualData.utilizzi2027.residues.*.year')?.label).toBe('Esercizio di provenienza');
    expect(fields.get('annualData.straordinario2027.specific.*.kind')?.options?.calamita).toBe('Calamità');
    expect(fields.get('annualData.documentMetadata.opinionOutcome')?.options?.OTHER).toBe('Altro');

    const data = practice();
    data.annualData.documentMetadata = { opinionOutcome: 'OTHER' };
    data.annualData.straordinario2027 = { specific: [{ id: 'evento', kind: 'calamita', amount: 10 }] };
    const file = await workbook(data);
    for (const sheet of file.worksheets) {
      sheet.eachRow(row => {
        if (row.hidden) return;
        row.eachCell((cell, column) => {
          if (sheet.getColumn(column).hidden || typeof cell.value !== 'string') return;
          expect(cell.value, `${sheet.name} ${cell.address}`).not.toMatch(forbidden);
          if (sheet.name === 'Oneri fissi e riparto') expect(cell.value).not.toContain('Condizioni formulate dall’organo di revisione');
        });
      });
    }
    const eq = file.getWorksheet('Elevate qualificazioni')!;
    const eqRows = [
      ['va_art18c5_CCNL2026_maggiorazioneSediLavoro', 'gravosità delle sedi di lavoro', 'Art. 18, comma 5'],
      ['va_art16c5_CCNL2026_maggiorazioneInterim', 'retribuzione di risultato per incarichi ad interim', 'Art. 16, comma 5'],
      ['va_dl25_2025_armonizzazione', 'Armonizzazione del trattamento accessorio', 'Art. 14, comma 1-bis'],
    ];
    for (const [key, label, reference] of eqRows) {
      const row = (eq.getColumn(4).values as ExcelJS.CellValue[]).indexOf('fondoElevateQualificazioniData.' + key);
      expect(eq.getCell(row, 1).value).toContain(label);
      expect(eq.getCell(row, 5).value).toContain(reference);
    }
  });

  it('applica formato e validazione monetaria ai percorsi letterali e alle espansioni di un carattere jolly', async () => {
    const catalog = buildFundWorkbook2027Catalog(norme);
    const file = await workbook();
    const stable = 'annualData.risorseStabili2027.rows.';
    const split = 'annualData.costituzione2027.split2021.';
    const fixed = 'annualData.utilizzi2027.fixed.';
    const legacy = 'annualData.costituzione2027.existing.LEGACY_FAD_RESOURCE:vs_art79c2c_risorseScelteOrganizzative.';
    type Entry = [sheet: string, key: string, value: string | number, expected: number];
    const entries: Entry[] = [
      ...'abcdefg'.split('').flatMap<Entry>(letter => [
        ['Incrementi stabili 2027', stable + letter + '.amount', '1.234,56', 1234.56],
        ['Incrementi stabili 2027', stable + letter + '.included', 0, 0],
      ]),
      ['Risorse variabili e atto', split + 'salary', '123.456,78', 123456.78],
      ['Risorse variabili e atto', split + 'staffBase', 0, 0],
      ['Risorse variabili e atto', split + 'eqBase', '27,50', 27.5],
      ['Oneri fissi e riparto', 'annualData.riparto2027.allowances.conditions.daily', '2,75', 2.75],
      ['Oneri fissi e riparto', fixed + 'allowance.budget', '48,30', 48.3],
      ['Riscontri voci pregresse', legacy + 'managementPayroll', '600,25', 600.25],
    ];
    for (const [sheetName, key, value] of entries) {
      expect(catalog.sections.find(sheet => sheet.name === sheetName)?.fields.find(field => field.path === key)?.kind).toBe('money');
      const row = setValue(file, sheetName, key, value);
      expect(row.getCell(3).value).toBe('Euro');
      expect(row.getCell(2).numFmt).toContain('#,##0.00');
    }
    const cohort = file.getWorksheet('Gruppi indennità di comparto')!;
    const monthlyColumn = (cohort.getRow(2).values as ExcelJS.CellValue[]).indexOf(fixed + 'allowance.cohorts.*.fundMonthly');
    expect(cohort.getCell(3, monthlyColumn).value).toBe('Euro');
    expect(cohort.getCell(4, monthlyColumn).numFmt).toContain('#,##0.00');
    const imported = await readFundWorkbook2027(await file.xlsx.writeBuffer(), practice(), norme, entity);
    const exported = await workbook(imported.data);
    for (const [sheetName, key, , expected] of entries) {
      const tab = exported.getWorksheet(sheetName)!;
      const row = (tab.getColumn(4).values as ExcelJS.CellValue[]).indexOf(key);
      expect(tab.getCell(row, 2).value).toBe(expected);
    }
    setValue(file, 'Incrementi stabili 2027', stable + 'a.amount', '2,999');
    setValue(file, 'Risorse variabili e atto', split + 'eqBase', '-0,01');
    await expect(readFundWorkbook2027(await file.xlsx.writeBuffer(), practice(), norme, entity))
      .rejects.toThrow(/Incrementi stabili 2027[\s\S]*decimali[\s\S]*Risorse variabili e atto[\s\S]*negativo/);
  });

  it('mantiene firma, esercizio, ente e compatibilità dei file precedenti con o senza indice', async () => {
    const data = practice();
    data.annualData.documentMetadata = { opinionOutcome: 'OTHER' };
    const file = await workbook(data);
    const guide = file.getWorksheet('Istruzioni')!;
    expect(guide.getCell('B2').value).toBe(entity);
    expect(guide.getCell('B3').value).toBe(2027);
    expect(guide.getCell('C1').value).toBe('FONDO-RISORSE-DECENTRATE-2027/1');
    expect(guide.getColumn(3).hidden).toBe(true);
    const index = (guide.getColumn(1).values as ExcelJS.CellValue[]).slice(12).filter(Boolean).map(String);
    expect(index).toEqual(expect.arrayContaining([
      'Percorso essenziale 2027', 'Quadro dell’ente e componenti separate', 'Dettagli tabellari e voci avanzate',
    ]));
    const listed = index.filter(row => row.includes(' · ') || file.getWorksheet(row)).flatMap(row => row.split(' · '));
    expect(listed.sort()).toEqual(file.worksheets.slice(1).map(sheet => sheet.name).sort());

    const withIndex = await readFundWorkbook2027(await file.xlsx.writeBuffer(), practice(), norme, entity);
    guide.spliceRows(12, guide.rowCount - 11);
    setValue(file, 'Atti principali (facoltativi)', 'annualData.documentMetadata.opinionOutcome', 'Other');
    const old = await readFundWorkbook2027(await file.xlsx.writeBuffer(), practice(), norme, entity);
    expect(old.data).toEqual(withIndex.data);
    guide.getCell('C1').value = 'firma errata';
    await expect(readFundWorkbook2027(await file.xlsx.writeBuffer(), practice(), norme, entity)).rejects.toThrow('tracciato Excel del Fondo 2027');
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

it('raccoglie i soli atti principali e conserva fonte finanziaria e riferimenti dopo il trasferimento', async () => {
  const file = await workbook();
  const acts = 'Atti principali (facoltativi)';
  const keys = (name: string) => file.getWorksheet(name)!.getColumn(4).values;
  expect(keys('Parte stabile 2026')).toContain('annualData.aperturaFondo2027.source');
  expect(keys('Parte stabile 2026')).not.toContain('annualData.aperturaFondo2027.review');
  expect(keys('Incrementi stabili 2027')).not.toContain('annualData.risorseStabili2027.censusSource');
  const cols = file.getWorksheet('Destinazioni per istituto')!.getRow(2).values;
  expect(cols).toContain('annualData.riparto2027.rows.*.source');
  expect(cols).not.toContain('annualData.riparto2027.rows.*.act');
  setValue(file, acts, 'annualData.aperturaFondo2027.determination', 'Determina 14');
  setValue(file, acts, 'annualData.documentMetadata.notaGenerale', 'Nota di prova');
  setValue(file, 'Parte stabile 2026', 'annualData.aperturaFondo2027.stableAmount', 0);
  const base = practice();
  base.annualData.aperturaFondo2027 = { stableAmount: 1, schedule: 'Allegato B' };
  base.annualData.riparto2027 = { rows: [{ id: 'd1', act: 'Delibera 3', proposed: 500, source: 'stable' }] };
  const imported = await readFundWorkbook2027(await file.xlsx.writeBuffer(), base, norme, entity);
  expect(imported.data.annualData.aperturaFondo2027).toEqual({ determination: 'Determina 14', schedule: 'Allegato B', stableAmount: 0 });
  const exported = await workbook(imported.data);
  const copy = await readFundWorkbook2027(await exported.xlsx.writeBuffer(), practice(), norme, entity);
  expect(copy.data.annualData.documentMetadata?.notaGenerale).toBe('Nota di prova');
  expect(copy.data.annualData.aperturaFondo2027).toEqual(imported.data.annualData.aperturaFondo2027);
  expect(copy.data.annualData.riparto2027).toEqual(base.annualData.riparto2027);
});

it('legge gli estremi nelle posizioni e colonne del formato 31e5d93', async () => {
  const file = new ExcelJS.Workbook();
  const guide = file.addWorksheet('Istruzioni');
  guide.getCell('C1').value = 'FONDO-RISORSE-DECENTRATE-2027/1';
  guide.getCell('B3').value = 2027;
  const opening = file.addWorksheet('Parte stabile 2026');
  opening.addRow(['Voce', 'Valore']);
  opening.addRow(['Verbale', 'Verbale 9', '', 'annualData.aperturaFondo2027.review']);
  const table = file.addWorksheet('Straordinario specifico');
  const path = 'annualData.straordinario2027.specific';
  table.getRow(2).values = [path, 'operazione', ...['kind', 'amount', 'fundingTitle', 'treatment', 'exclusionTitle', 'confirmed'].map(key => path + '.*.' + key)];
  table.getRow(4).values = ['r1', '', 'calamita', 0, 'Atto 3', 'included', '', 'Sì'];
  const result = await readFundWorkbook2027(await file.xlsx.writeBuffer(), practice(), norme, entity);
  expect(result.data.annualData.aperturaFondo2027?.review).toBe('Verbale 9');
  expect(result.data.annualData.straordinario2027?.specific?.[0]).toMatchObject({ amount: 0, fundingTitle: 'Atto 3' });
});

it('legge workbook OOXML con prefisso x: (fallback SheetJS) rifiutando comunque le formule', async () => {
  const file = await workbook();
  setValue(file, 'Parte stabile 2026', 'annualData.aperturaFondo2027.stableAmount', 66243.85);
  const rawBuffer = await file.xlsx.writeBuffer();

  const zip = await JSZip.loadAsync(rawBuffer);
  const workbookXml = await zip.file('xl/workbook.xml')!.async('string');
  const prefixedXml = workbookXml
    .replace('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', '<x:workbook xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"')
    .replace(/<\/workbook>/g, '</x:workbook>')
    .replace(/<(\/?)(sheet|sheets|bookViews|workbookView|calcPr|definedNames|definedName|fileVersion|workbookPr)\b/g, '<$1x:$2');
  zip.file('xl/workbook.xml', prefixedXml);
  const prefixedBuffer = await zip.generateAsync({ type: 'arraybuffer' });

  await expect(new ExcelJS.Workbook().xlsx.load(prefixedBuffer)).rejects.toThrow();

  const imported = await readFundWorkbook2027(prefixedBuffer, practice(), norme, entity);
  expect(imported.data.annualData.aperturaFondo2027?.stableAmount).toBe(66243.85);
  expect(imported.changes.some(c => c.label.includes('Parte stabile netta del Fondo 2026'))).toBe(true);

  setValue(file, 'Parte stabile 2026', 'annualData.aperturaFondo2027.stableAmount', { formula: '1+1', result: 2 });
  const formulaZip = await JSZip.loadAsync(await file.xlsx.writeBuffer());
  formulaZip.file('xl/workbook.xml', prefixedXml);
  const formulaBuffer = await formulaZip.generateAsync({ type: 'arraybuffer' });
  await expect(readFundWorkbook2027(formulaBuffer, practice(), norme, entity)).rejects.toThrow(/formule/);
});

it('accetta la sigla provinciale tra parentesi sul nome ente ma rifiuta province o enti diversi', async () => {
  const cantello = createEmptyFundData(2027, 'Comune di Cantello');
  const fileWithProvince = await makeFundWorkbook2027(cantello, norme, 'Comune di Cantello (VA)');

  const accepted = await readFundWorkbook2027(fileWithProvince, createEmptyFundData(2027, 'Comune di Cantello'), norme, 'Comune di Cantello');
  expect(accepted.changes).toEqual([]);

  await expect(
    readFundWorkbook2027(fileWithProvince, createEmptyFundData(2027, 'Comune di Cantello (MI)'), norme, 'Comune di Cantello (MI)'),
  ).rejects.toThrow('diverso');

  await expect(
    readFundWorkbook2027(fileWithProvince, practice(), norme, 'Altro ente'),
  ).rejects.toThrow('diverso');
});
