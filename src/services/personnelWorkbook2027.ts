import ExcelJS, { type CellValue } from 'exceljs';
import {
  maxPersonnelImportRows, personnelImportHeaders, readPersonnelImport,
  type PersonnelImportCell, type PersonnelImportSourceRow,
} from '../logic/distribution/personnelImport2027';

function extractCell(raw: CellValue, format: string): PersonnelImportCell {
  if (raw && typeof raw === 'object' && ('formula' in raw || 'sharedFormula' in raw)) {
    return { ...extractCell(raw.result, format), formula: true };
  }
  if (raw instanceof Date || typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') {
    return { value: raw, format };
  }
  if (!raw) return { value: null };
  if ('richText' in raw) return { value: raw.richText.map(part => part.text).join('') };
  if ('hyperlink' in raw) return { value: raw.text };
  return { value: null, error: 'Valore Excel in errore o non leggibile.' };
}

export async function readPersonnelWorkbook2027(buffer: ArrayBuffer) {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new Error('Il file non è un XLSX leggibile.');
  }
  const visible = workbook.worksheets.filter(sheet => sheet.state === 'visible' && sheet.actualRowCount > 0);
  const preferred = visible.find(sheet => sheet.name.toLocaleLowerCase('it-IT') === 'personale');
  const sheets = preferred ? [preferred] : visible;
  let firstError: unknown;
  for (const sheet of sheets) {
    try {
      if (sheet.actualRowCount > maxPersonnelImportRows + 1) throw new Error('Il foglio supera il limite di 10.000 righe dati.');
      const rows: PersonnelImportSourceRow[] = [];
      sheet.eachRow((row, number) => {
        const cells: PersonnelImportCell[] = [];
        row.eachCell((cell, index) => { cells[index - 1] = extractCell(cell.value, cell.numFmt); });
        rows.push({ number, cells });
      });
      return { ...readPersonnelImport(rows, workbook.properties.date1904), sheetName: sheet.name };
    } catch (error) {
      firstError ??= error;
    }
  }
  throw firstError ?? new Error('Il file non contiene un foglio con dati del personale.');
}

export function makePersonnelTemplate2027() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Personale', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = personnelImportHeaders.map(header => ({ header, width: Math.max(19, header.length + 3) }));
  sheet.getColumn(1).numFmt = '@';
  sheet.getColumn(5).numFmt = '@';
  sheet.getColumn(6).numFmt = '@';
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF205344' } };
  return workbook.xlsx.writeBuffer();
}

export async function downloadPersonnelTemplate2027() {
  const buffer = await makePersonnelTemplate2027();
  const { saveAs } = await import('file-saver');
  saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'Modello_Personale_2027.xlsx');
}
