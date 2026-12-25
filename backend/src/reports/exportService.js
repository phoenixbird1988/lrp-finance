const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { formatINR, formatRupeesPlain } = require('../utils/money');
const { formatDateDisplay } = require('../utils/dateUtils');

function buildExportTable(report) {
  const branchLabel =
    report.branches && report.branches.length === 1
      ? `${report.branches[0].branchName} (${report.branches[0].branchCode})`
      : `Consolidated (${(report.branches || []).length} Branches)`;

  if (report.reportType === 'DAILY') {
    return {
      title: `Daily Financial Report - ${formatDateDisplay(report.date)}`,
      subtitle: branchLabel,
      summary: [
        ['Opening Balance', report.summary.openingBalancePaise],
        ['Total Credit', report.summary.totalCreditPaise],
        ['Total Debit', report.summary.totalDebitPaise],
        ['Closing Balance', report.summary.closingBalancePaise],
      ],
      columns: [
        { header: 'Date', key: 'date', width: 14 },
        { header: 'Transaction No', key: 'transactionNumber', width: 24 },
        { header: 'Branch', key: 'branchCode', width: 12 },
        { header: 'Category', key: 'categoryName', width: 20 },
        { header: 'Description', key: 'description', width: 32 },
        { header: 'Mode', key: 'paymentMode', width: 14 },
        { header: 'Credit (INR)', key: 'credit', width: 16, money: true },
        { header: 'Debit (INR)', key: 'debit', width: 16, money: true },
        { header: 'Balance (INR)', key: 'balance', width: 16, money: true },
      ],
      rows: report.rows.map((r) => ({
        date: formatDateDisplay(r.date),
        transactionNumber: r.transactionNumber,
        branchCode: r.branchCode,
        categoryName: r.categoryName,
        description: r.description,
        paymentMode: r.paymentMode,
        credit: r.creditPaise,
        debit: r.debitPaise,
        balance: r.balancePaise,
      })),
    };
  }

  if (report.reportType === 'MONTHLY') {
    const monthNames = [
      '', 'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    return {
      title: `Monthly Financial Report - ${monthNames[report.month]} ${report.year}`,
      subtitle: branchLabel,
      summary: [
        ['Opening Balance', report.summary.openingBalancePaise],
        ['Total Credit', report.summary.totalCreditPaise],
        ['Total Debit', report.summary.totalDebitPaise],
        ['Net Movement', report.summary.netMovementPaise],
        ['Closing Balance', report.summary.closingBalancePaise],
      ],
      columns: [
        { header: 'Date', key: 'date', width: 16 },
        { header: 'Transactions', key: 'count', width: 14 },
        { header: 'Credit (INR)', key: 'credit', width: 18, money: true },
        { header: 'Debit (INR)', key: 'debit', width: 18, money: true },
        { header: 'Adjustment (INR)', key: 'adjustment', width: 18, money: true },
        { header: 'Closing Balance (INR)', key: 'closingBalance', width: 20, money: true },
      ],
      rows: report.dailyRows.map((r) => ({
        date: formatDateDisplay(r.date),
        count: r.transactionCount,
        credit: r.creditPaise,
        debit: r.debitPaise,
        adjustment: r.adjustmentPaise,
        closingBalance: r.closingBalancePaise,
      })),
    };
  }

  if (report.reportType === 'YEARLY') {
    return {
      title: `Yearly Financial Report - FY ${report.financialYear}`,
      subtitle: `${branchLabel} (April ${report.startDate.slice(0, 4)} to March ${report.endDate.slice(0, 4)})`,
      summary: [
        ['Opening Balance', report.summary.openingBalancePaise],
        ['Annual Total Credit', report.summary.totalCreditPaise],
        ['Annual Total Debit', report.summary.totalDebitPaise],
        ['Annual Net Movement', report.summary.netMovementPaise],
        ['Closing Balance', report.summary.closingBalancePaise],
      ],
      columns: [
        { header: 'Month', key: 'month', width: 16 },
        { header: 'Year', key: 'year', width: 10 },
        { header: 'Transactions', key: 'count', width: 14 },
        { header: 'Credit (INR)', key: 'credit', width: 18, money: true },
        { header: 'Debit (INR)', key: 'debit', width: 18, money: true },
        { header: 'Net Movement (INR)', key: 'netMovement', width: 20, money: true },
        { header: 'Closing Balance (INR)', key: 'closingBalance', width: 20, money: true },
      ],
      rows: report.monthlyRows.map((r) => ({
        month: r.month,
        year: r.year,
        count: r.transactionCount,
        credit: r.creditPaise,
        debit: r.debitPaise,
        netMovement: r.netMovementPaise,
        closingBalance: r.closingBalancePaise,
      })),
    };
  }

  return {
    title: `Custom Financial Report (${formatDateDisplay(report.startDate)} to ${formatDateDisplay(report.endDate)})`,
    subtitle: branchLabel,
    summary: [
      ['Opening Balance', report.summary.openingBalancePaise],
      ['Total Credit', report.summary.totalCreditPaise],
      ['Total Debit', report.summary.totalDebitPaise],
      ['Net Movement', report.summary.netMovementPaise],
      ['Closing Balance', report.summary.closingBalancePaise],
    ],
    columns: [
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Transaction No', key: 'transactionNumber', width: 24 },
      { header: 'Branch', key: 'branchCode', width: 12 },
      { header: 'Category', key: 'categoryName', width: 20 },
      { header: 'Description', key: 'description', width: 32 },
      { header: 'Mode', key: 'paymentMode', width: 14 },
      { header: 'Credit (INR)', key: 'credit', width: 16, money: true },
      { header: 'Debit (INR)', key: 'debit', width: 16, money: true },
      { header: 'Balance (INR)', key: 'balance', width: 16, money: true },
    ],
    rows: report.rows.map((r) => ({
      date: formatDateDisplay(r.date),
      transactionNumber: r.transactionNumber,
      branchCode: r.branchCode,
      categoryName: r.categoryName,
      description: r.description,
      paymentMode: r.paymentMode,
      credit: r.creditPaise,
      debit: r.debitPaise,
      balance: r.balancePaise,
    })),
  };
}

async function generateExcelBuffer(report, companyName = 'Apex Branch Finance Pvt. Ltd.') {
  const table = buildExportTable(report);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = companyName;
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Financial Report');
  const colCount = table.columns.length;

  sheet.mergeCells(1, 1, 1, colCount);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = `${companyName} — ${table.title}`;
  titleCell.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2942' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getRow(1).height = 28;

  sheet.mergeCells(2, 1, 2, colCount);
  const subCell = sheet.getCell(2, 1);
  subCell.value = table.subtitle;
  subCell.font = { italic: true, size: 10, color: { argb: 'FF334155' } };
  sheet.getRow(2).height = 20;

  let currentRow = 4;
  table.summary.forEach(([label, paise]) => {
    sheet.getCell(currentRow, 1).value = label;
    sheet.getCell(currentRow, 1).font = { bold: true };
    const valCell = sheet.getCell(currentRow, 2);
    valCell.value = Number(formatRupeesPlain(paise));
    valCell.numFmt = '#,##0.00';
    valCell.font = { bold: true };
    currentRow += 1;
  });

  currentRow += 1;
  const headerRow = sheet.getRow(currentRow);
  table.columns.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = col.header;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
    cell.alignment = { horizontal: col.money ? 'right' : 'left', vertical: 'middle' };
    sheet.getColumn(idx + 1).width = col.width;
  });
  headerRow.height = 22;

  table.rows.forEach((row) => {
    currentRow += 1;
    const dataRow = sheet.getRow(currentRow);
    table.columns.forEach((col, idx) => {
      const cell = dataRow.getCell(idx + 1);
      if (col.money) {
        cell.value = Number(formatRupeesPlain(row[col.key] || 0));
        cell.numFmt = '#,##0.00';
        cell.alignment = { horizontal: 'right' };
      } else {
        cell.value = row[col.key] !== undefined ? row[col.key] : '';
      }
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function generatePdfBuffer(report, companyName = 'Apex Branch Finance Pvt. Ltd.') {
  const table = buildExportTable(report);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

    // Header banner
    doc.rect(doc.page.margins.left, doc.page.margins.top, pageWidth, 46).fill('#0F2942');
    doc
      .fillColor('#FFFFFF')
      .fontSize(14)
      .font('Helvetica-Bold')
      .text(companyName, doc.page.margins.left + 12, doc.page.margins.top + 8, { width: pageWidth - 24 });
    doc
      .fontSize(10)
      .font('Helvetica')
      .text(`${table.title}  |  ${table.subtitle}`, doc.page.margins.left + 12, doc.page.margins.top + 26, {
        width: pageWidth - 24,
      });

    let y = doc.page.margins.top + 58;

    // Summary boxes
    const boxGap = 8;
    const boxWidth = (pageWidth - boxGap * (table.summary.length - 1)) / table.summary.length;
    table.summary.forEach(([label, paise], idx) => {
      const x = doc.page.margins.left + idx * (boxWidth + boxGap);
      doc.rect(x, y, boxWidth, 38).fillAndStroke('#F1F5F9', '#CBD5E1');
      doc.fillColor('#475569').fontSize(8).font('Helvetica').text(label, x + 6, y + 6, { width: boxWidth - 12 });
      doc
        .fillColor('#0F2942')
        .fontSize(10)
        .font('Helvetica-Bold')
        .text(formatINR(paise).replace('₹', 'Rs. '), x + 6, y + 20, { width: boxWidth - 12 });
    });

    y += 52;

    // Column widths scaled to page width
    const totalWeight = table.columns.reduce((sum, c) => sum + c.width, 0);
    const colWidths = table.columns.map((c) => (c.width / totalWeight) * pageWidth);

    const drawTableHeader = () => {
      doc.rect(doc.page.margins.left, y, pageWidth, 20).fill('#1E3A5F');
      let x = doc.page.margins.left;
      table.columns.forEach((col, i) => {
        doc
          .fillColor('#FFFFFF')
          .fontSize(8)
          .font('Helvetica-Bold')
          .text(col.header.replace('(INR)', '(Rs.)'), x + 3, y + 6, {
            width: colWidths[i] - 6,
            align: col.money ? 'right' : 'left',
          });
        x += colWidths[i];
      });
      y += 20;
    };

    drawTableHeader();

    table.rows.forEach((row, rowIdx) => {
      if (y + 18 > doc.page.height - doc.page.margins.bottom - 20) {
        doc.addPage({ margin: 36, size: 'A4', layout: 'landscape' });
        y = doc.page.margins.top;
        drawTableHeader();
      }
      if (rowIdx % 2 === 1) {
        doc.rect(doc.page.margins.left, y, pageWidth, 16).fill('#F8FAFC');
      }
      let x = doc.page.margins.left;
      table.columns.forEach((col, i) => {
        const text = col.money ? formatRupeesPlain(row[col.key] || 0) : String(row[col.key] ?? '');
        doc
          .fillColor('#1E293B')
          .fontSize(7.5)
          .font('Helvetica')
          .text(text, x + 3, y + 4, {
            width: colWidths[i] - 6,
            align: col.money ? 'right' : 'left',
            ellipsis: true,
            lineBreak: false,
          });
        x += colWidths[i];
      });
      y += 16;
    });

    doc
      .fillColor('#64748B')
      .fontSize(7)
      .font('Helvetica')
      .text(
        `Generated on ${new Date().toISOString()} | Timezone: Asia/Kolkata`,
        doc.page.margins.left,
        doc.page.height - doc.page.margins.bottom - 10
      );

    doc.end();
  });
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function generateCsvString(report) {
  const table = buildExportTable(report);
  const lines = [];
  lines.push(escapeCsvCell(table.title));
  lines.push(escapeCsvCell(table.subtitle));
  lines.push('');
  table.summary.forEach(([label, paise]) => {
    lines.push(`${escapeCsvCell(label)},${escapeCsvCell(formatRupeesPlain(paise))}`);
  });
  lines.push('');
  lines.push(table.columns.map((c) => escapeCsvCell(c.header)).join(','));
  table.rows.forEach((row) => {
    const line = table.columns.map((col) => {
      if (col.money) return escapeCsvCell(formatRupeesPlain(row[col.key] || 0));
      return escapeCsvCell(row[col.key] ?? '');
    });
    lines.push(line.join(','));
  });
  return lines.join('\r\n');
}

module.exports = {
  generateExcelBuffer,
  generatePdfBuffer,
  generateCsvString,
};
