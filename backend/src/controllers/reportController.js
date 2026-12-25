const {
  generateDailyReport,
  generateMonthlyReport,
  generateYearlyReport,
  generateCustomReport,
} = require('../services/reportService');
const {
  generateExcelBuffer,
  generatePdfBuffer,
  generateCsvString,
} = require('../reports/exportService');
const { getSettings } = require('../services/settingsService');
const { resolveAuthorizedBranchIds } = require('../middleware/auth');
const { asyncHandler } = require('../utils/helpers');
const { getTodayIST } = require('../utils/dateUtils');
const AppError = require('../utils/AppError');

async function resolveReportData(req) {
  const settings = await getSettings();
  if (req.user.role === 'STAFF' && !settings.allowStaffReports && !(req.user.permissions && req.user.permissions.canViewReports)) {
    throw new AppError('You do not have permission to view reports', 403, 'FORBIDDEN');
  }

  const reportType = String(req.query.reportType || req.query.type || 'daily').toUpperCase();
  const { branchIds, branches } = await resolveAuthorizedBranchIds(req.user, req.query.branchId);

  if (reportType === 'DAILY') {
    return generateDailyReport({
      branchIds,
      branches,
      date: req.query.date || getTodayIST(),
      type: req.query.transactionType || req.query.txType,
      categoryId: req.query.categoryId,
      paymentMode: req.query.paymentMode !== 'ALL' ? req.query.paymentMode : undefined,
    });
  }
  if (reportType === 'MONTHLY') {
    return generateMonthlyReport({
      branchIds,
      branches,
      month: req.query.month,
      year: req.query.year,
    });
  }
  if (reportType === 'YEARLY') {
    return generateYearlyReport({
      branchIds,
      branches,
      financialYear: req.query.financialYear || req.query.fy,
    });
  }
  if (reportType === 'CUSTOM') {
    if (!req.query.startDate || !req.query.endDate) {
      throw new AppError('startDate and endDate are required for custom reports', 400, 'MISSING_DATE_RANGE');
    }
    return generateCustomReport({
      branchIds,
      branches,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      type: req.query.transactionType || req.query.txType,
      categoryId: req.query.categoryId,
      paymentMode: req.query.paymentMode !== 'ALL' ? req.query.paymentMode : undefined,
    });
  }
  throw new AppError(`Unsupported report type: ${reportType}`, 400, 'INVALID_REPORT_TYPE');
}

const getDailyReport = asyncHandler(async (req, res) => {
  const { branchIds, branches } = await resolveAuthorizedBranchIds(req.user, req.query.branchId);
  const report = await generateDailyReport({
    branchIds,
    branches,
    date: req.query.date || getTodayIST(),
    type: req.query.type,
    categoryId: req.query.categoryId,
    paymentMode: req.query.paymentMode !== 'ALL' ? req.query.paymentMode : undefined,
  });
  res.json({ success: true, data: report });
});

const getMonthlyReport = asyncHandler(async (req, res) => {
  const { branchIds, branches } = await resolveAuthorizedBranchIds(req.user, req.query.branchId);
  const report = await generateMonthlyReport({
    branchIds,
    branches,
    month: req.query.month,
    year: req.query.year,
  });
  res.json({ success: true, data: report });
});

const getYearlyReport = asyncHandler(async (req, res) => {
  const { branchIds, branches } = await resolveAuthorizedBranchIds(req.user, req.query.branchId);
  const report = await generateYearlyReport({
    branchIds,
    branches,
    financialYear: req.query.financialYear || req.query.fy,
  });
  res.json({ success: true, data: report });
});

const getCustomReport = asyncHandler(async (req, res) => {
  if (!req.query.startDate || !req.query.endDate) {
    throw new AppError('startDate and endDate query parameters are required', 400, 'MISSING_DATE_RANGE');
  }
  const { branchIds, branches } = await resolveAuthorizedBranchIds(req.user, req.query.branchId);
  const report = await generateCustomReport({
    branchIds,
    branches,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
    type: req.query.type,
    categoryId: req.query.categoryId,
    paymentMode: req.query.paymentMode !== 'ALL' ? req.query.paymentMode : undefined,
  });
  res.json({ success: true, data: report });
});

const exportExcel = asyncHandler(async (req, res) => {
  const settings = await getSettings();
  const report = await resolveReportData(req);
  const buffer = await generateExcelBuffer(report, settings.companyName);
  const filename = `branch-report-${report.reportType.toLowerCase()}-${Date.now()}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
});

const exportPdf = asyncHandler(async (req, res) => {
  const settings = await getSettings();
  const report = await resolveReportData(req);
  const buffer = await generatePdfBuffer(report, settings.companyName);
  const filename = `branch-report-${report.reportType.toLowerCase()}-${Date.now()}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
});

const exportCsv = asyncHandler(async (req, res) => {
  const report = await resolveReportData(req);
  const csv = generateCsvString(report);
  const filename = `branch-report-${report.reportType.toLowerCase()}-${Date.now()}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
});

module.exports = {
  getDailyReport,
  getMonthlyReport,
  getYearlyReport,
  getCustomReport,
  exportExcel,
  exportPdf,
  exportCsv,
};
