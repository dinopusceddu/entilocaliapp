import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';
import { displayDocumentCell, type FundDocument2027, type FundDossier2027 } from '../../presenters/fundDocuments2027';
import {
  renderDetermina2027Text,
  renderDetermina2027WordHtml,
} from '../templates/determinaCostituzione2027';

export function document2027Status(model: FundDocument2027, forceDraft = false) {
  return forceDraft && !model.draft ? 'BOZZA · Anteprima di ' + model.status.toLowerCase() : model.status;
}

export function document2027Filename(model: FundDocument2027, base: string, type: string, forceDraft = false) {
  return base + '_' + (model.draft || forceDraft ? 'BOZZA_' : '') + model.year + '.' + type;
}

export function document2027Text(model: FundDocument2027, forceDraft = false) {
  const blocks: string[] = [];
  if (model.determina2027) {
    blocks.push(
      document2027Status(model, forceDraft),
      renderDetermina2027Text(model.determina2027),
      'ALLEGATO A — PROSPETTO DI COSTITUZIONE DEL FONDO 2027'
    );
  } else {
    blocks.push(model.title, model.entity + ' · Esercizio ' + model.year, document2027Status(model, forceDraft), model.introduction);
  }
  for (const section of model.sections) {
    if (!section.rows.length) continue;
    blocks.push(section.title, ...section.rows.map(row => row.map(displayDocumentCell).map((value, i) =>
      i === 0 ? value : section.headers[i] + ' — ' + value).join(' | ')));
  }
  if (model.notices.length) blocks.push('Rilievi e azioni', ...model.notices.map(item =>
    [item.fact, item.effect, item.action, 'Percorso ' + item.target.path].join(' • ')));
  return blocks.join('\r\n') + '\r\n';
}

export function document2027WordBlob(model: FundDocument2027, forceDraft = false): Blob {
  if (!model.determina2027) {
    return new Blob([document2027Text(model, forceDraft)], { type: 'text/plain;charset=utf-8' });
  }
  const docModel = forceDraft && !model.determina2027.draftBanner
    ? {
        ...model.determina2027,
        draftBanner: 'BOZZA · Anteprima istruttoria — completare i segnaposto prima della firma.',
      }
    : model.determina2027;
  const html = renderDetermina2027WordHtml(docModel, model.sections, displayDocumentCell);
  return new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
}

export function buildDocuments2027Pdf(models: FundDocument2027[], forceDraft = false) {
  const doc = new jsPDF();
  for (const [index, model] of models.entries()) {
    if (index) doc.addPage();
    let y = 20;
    const startPage = doc.getNumberOfPages();
    function ensureSpace(need: number) {
      if (y + need > 276) {
        doc.addPage();
        y = 22;
      }
    }
    function printHeading(title: string, yPos: number, size: number) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(size);
      doc.text(title, 14, yPos, { maxWidth: 182 });
    }

    if (model.determina2027) {
      const det = model.determina2027;
      if (det.draftBanner || forceDraft) {
        const banner = det.draftBanner || 'BOZZA — Verificare e completare i campi segnaposto prima della firma.';
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(153, 27, 27);
        const bannerLines = doc.splitTextToSize(banner, 182);
        doc.text(bannerLines, 14, y);
        y += bannerLines.length * 4.5 + 4;
        doc.setTextColor(17, 24, 39);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(det.entityHeader, 105, y, { align: 'center', maxWidth: 182 });
      y += 6;
      doc.setFontSize(10);
      doc.text(det.sectorHeader, 105, y, { align: 'center', maxWidth: 182 });
      y += 7;
      doc.setFontSize(11);
      doc.text(det.titleLine, 105, y, { align: 'center', maxWidth: 182 });
      y += 8;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      const objLines = doc.splitTextToSize(det.objectLine, 182);
      doc.text(objLines, 14, y);
      y += objLines.length * 4.6 + 6;

      doc.setFontSize(10.5);
      doc.text(det.authorityLine, 105, y, { align: 'center', maxWidth: 182 });
      y += 8;

      for (const block of det.blocks) {
        if (block.type === 'subheading' && block.text) {
          ensureSpace(12);
          y += 2;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(11);
          doc.text(block.text, 105, y, { align: 'center' });
          y += 7;
        } else if (block.type === 'paragraph') {
          const text = block.leadBold
            ? block.text
              ? `${block.leadBold} ${block.text}`
              : block.leadBold
            : block.text ?? '';
          if (!text) continue;
          doc.setFont('helvetica', block.text ? 'normal' : 'bold');
          doc.setFontSize(9.5);
          const lines = doc.splitTextToSize(text, 182);
          ensureSpace(lines.length * 4.5 + 3);
          doc.text(lines, 14, y);
          y += lines.length * 4.5 + 2.5;
        } else if (block.type === 'bullets' && block.items?.length) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9.3);
          for (const item of block.items) {
            const lines = doc.splitTextToSize(`• ${item}`, 176);
            ensureSpace(lines.length * 4.4 + 2);
            doc.text(lines, 18, y);
            y += lines.length * 4.4 + 1.5;
          }
          y += 2;
        } else if (block.type === 'table' && block.headers?.length && block.rows?.length) {
          ensureSpace(24);
          autoTable(doc, {
            startY: y,
            margin: { left: 14, right: 14, top: 22, bottom: 20 },
            head: [block.headers],
            body: block.rows,
            theme: 'grid',
            rowPageBreak: 'avoid',
            styles: { font: 'helvetica', fontSize: 9, overflow: 'linebreak', cellPadding: 2.2 },
            headStyles: { fillColor: [117, 47, 53], textColor: [255, 255, 255] },
          });
          y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
        }
      }

      ensureSpace(26);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text(det.signaturePlaceDate, 14, y);
      y += 6;
      doc.setFont('helvetica', 'bold');
      doc.text(det.signatureRole, 14, y);
      y += 5;
      doc.text(det.signatureName, 14, y);
      y += 5;
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.text(det.digitalSignatureNote, 14, y, { maxWidth: 182 });
      y += 8;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(det.allegatiTitle, 14, y);
      y += 5;
      doc.setFont('helvetica', 'normal');
      for (const a of det.allegatiItems) {
        const aLines = doc.splitTextToSize(a, 182);
        doc.text(aLines, 14, y);
        y += aLines.length * 4.5 + 2;
      }

      doc.addPage();
      y = 22;
      printHeading('Allegato A – Prospetto di costituzione del Fondo – Anno 2027', y, 12);
      y += 8;
    } else {
      y = 44;
      printHeading(model.title, 20, 15);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(model.entity + ' · Esercizio ' + model.year, 14, 29);
      printHeading(document2027Status(model, forceDraft), 37, 10);
      doc.setFont('helvetica', 'normal');
      const introduction = doc.splitTextToSize(model.introduction, 182);
      doc.text(introduction, 14, y);
      y += introduction.length * 5 + 6;
    }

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
          0: { cellWidth: 42 }, 1: { cellWidth: 23 }, 2: { cellWidth: 23 }, 3: { cellWidth: 23 }, 4: { cellWidth: 24 }, 5: { cellWidth: 47 },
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
