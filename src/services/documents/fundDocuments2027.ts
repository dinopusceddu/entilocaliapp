import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';
import { displayDocumentCell, type FundDocument2027, type FundDossier2027 } from '../../presenters/fundDocuments2027';

export function document2027Status(model: FundDocument2027, forceDraft = false) {
  return forceDraft && !model.draft ? 'BOZZA · Anteprima di ' + model.status.toLowerCase() : model.status;
}

export function document2027Filename(model: FundDocument2027, base: string, type: string, forceDraft = false) {
  return base + '_' + (model.draft || forceDraft ? 'BOZZA_' : '') + model.year + '.' + type;
}

export function document2027Text(model: FundDocument2027, forceDraft = false) {
  const blocks = [model.title, model.entity + ' · Esercizio ' + model.year, document2027Status(model, forceDraft), model.introduction];
  for (const section of model.sections) {
    if (!section.rows.length) continue;
    blocks.push(section.title, ...section.rows.map(row => row.map(displayDocumentCell).map((value, i) =>
      i === 0 ? value : section.headers[i] + ' — ' + value).join(' | ')));
  }
  if (model.notices.length) blocks.push('Rilievi e azioni', ...model.notices.map(item =>
    [item.fact, item.effect, item.action, 'Percorso ' + item.target.path].join(' • ')));
  return blocks.join('\r\n') + '\r\n';
}

export function buildDocuments2027Pdf(models: FundDocument2027[], forceDraft = false) {
  const doc = new jsPDF();
  for (const [index, model] of models.entries()) {
    if (index) doc.addPage();
    let y = 44;
    const startPage = doc.getNumberOfPages();
    function printHeading(title: string, y: number, size: number) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(size);
      doc.text(title, 14, y, { maxWidth: 182 });
    }
    printHeading(model.title, 20, 15);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(model.entity + ' · Esercizio ' + model.year, 14, 29);
    printHeading(document2027Status(model, forceDraft), 37, 10);
    doc.setFont('helvetica', 'normal');
    const introduction = doc.splitTextToSize(model.introduction, 182);
    doc.text(introduction, 14, y);
    y += introduction.length * 5 + 6;
    const tables = model.sections.filter(section => section.rows.length).map(section => ({
      title: section.title, head: section.headers, rows: section.rows.map(row => row.map(displayDocumentCell)),
    }));
    if (model.notices.length) tables.push({ title: 'Rilievi e azioni',
      head: ['Fatto e conseguenza', 'Documento da acquisire o dato da correggere'],
      rows: model.notices.map(item => [item.fact + '\n' + item.effect, item.action + '\nPercorso ' + item.target.path.split(' → ').join(' / ')]) });
    for (const table of tables) {
      if (y > 244) { doc.addPage(); y = 24; }
      printHeading(table.title, y, 11);
      autoTable(doc, { startY: y + 4, margin: { left: 14, right: 14, top: 22, bottom: 20 },
        head: [table.head], body: table.rows, theme: 'grid', rowPageBreak: 'avoid',
        styles: { font: 'helvetica', fontSize: table.head.length > 4 ? 8 : 9, overflow: 'linebreak', cellPadding: 2 },
        headStyles: { fillColor: [117, 47, 53], textColor: [255, 255, 255] },
        columnStyles: table.head.length === 6 ? {
          0: { cellWidth: 50 }, 1: { cellWidth: 21 }, 2: { cellWidth: 21 }, 3: { cellWidth: 21 }, 4: { cellWidth: 22 }, 5: { cellWidth: 47 },
        } : undefined,
      });
      y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
    }
    for (let page = startPage; page <= doc.getNumberOfPages(); page++) {
      doc.setPage(page);
      if (page > startPage) printHeading(document2027Status(model, forceDraft) + ' · Fondo ' + model.year, 13, 9);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(model.entity + ' · Fondo ' + model.year, 14, 286, { maxWidth: 157 });
      doc.text(String(page), 196, 286, { align: 'right' });
    }
  }
  return doc;
}

export function buildDocuments2027Workbook(dossier: FundDossier2027, forceDraft = false) {
  const workbook = new ExcelJS.Workbook();
  const tabs = [
    { name: 'Costituzione', model: dossier.DETERMINA, sections: ['Estremi', 'Prospetto A', 'Raccordo art. 60', 'Voci di costituzione'] },
    { name: 'Limite', model: dossier.RELAZIONE, sections: ['Prospetto B', 'Componenti dell’ente'] },
    { name: 'Utilizzi', model: dossier.PROSPETTO, sections: ['Prospetto C', 'Oneri', 'Indennità di comparto', 'Destinazioni', 'Controlli'] },
  ];
  for (const { name, model, sections } of tabs) {
    const sheet = workbook.addWorksheet(name, { pageSetup: { orientation: 'landscape', fitToPage: true, fitToHeight: 0, fitToWidth: 1 } });
    sheet.columns = [52, 27, 24, 31, 24, 52].map(width => ({ width }));
    function band(line: string, tone = '752F35') {
      const row = sheet.addRow([line]);
      sheet.mergeCells(row.number, 1, row.number, 6);
      row.font = { color: { argb: 'FFFFFF' }, bold: true };
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: tone } };
      row.height = 20;
    }
    band(name + ' · ' + model.entity + ' · Fondo ' + model.year);
    band(document2027Status(model, forceDraft), model.draft || forceDraft ? '8C5216' : '373C47');
    for (const section of [...new Map([...dossier.RELAZIONE.sections, ...model.sections].map(item => [item.title, item])).values()]) {
      if (!section.rows.length || !sections.some(prefix => section.title.startsWith(prefix))) continue;
      band(section.title);
      sheet.addRow(section.headers).font = { bold: true };
      for (const values of section.rows) {
        const row = sheet.addRow(values.map(value => typeof value === 'number' ? value : displayDocumentCell(value)));
        let lines = 1;
        row.eachCell((cell, index) => {
          if (typeof cell.value === 'number') cell.numFmt = '#,##0.00 "€"';
          else {
            cell.alignment = { vertical: 'top', wrapText: true };
            lines = Math.max(lines, Math.ceil(String(cell.value).length / (sheet.getColumn(index).width! - 4)));
          }
        });
        row.height = Math.min(115, 15 * lines);
      }
    }
    if (model.notices.length) band('Rilievi e azioni');
    for (const item of model.notices) {
      const row = sheet.addRow([item.fact + ' · ' + item.effect, item.action + ' · Percorso ' + item.target.path]);
      sheet.mergeCells(row.number, 2, row.number, 6);
      row.alignment = { vertical: 'top', wrapText: true };
      row.height = Math.max(30, Math.ceil(String(row.getCell(1).value).length / 48) * 15,
        Math.ceil(String(row.getCell(2).value).length / 115) * 15);
    }
    sheet.views = [{ state: 'frozen', ySplit: 2 }];
  }
  return workbook;
}
