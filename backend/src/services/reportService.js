const mongoose = require('mongoose');
const { Transaction, OpeningBalance } = require('../models');
const { getPeriodBalanceSummary, getDailyMovementMap } = require('./balanceService');
const {
  getTodayIST,
  toBusinessDateIST,
  getMonthRange,
  parseFinancialYear,
  enumerateDates,
  FINANCIAL_YEAR_MONTHS,
} = require('../utils/dateUtils');
const { fromPaise } = require('../utils/money');
const AppError = require('../utils/AppError');

async function generateDailyReport({ branchIds, branches, date, type, categoryId, paymentMode }) {
  const reportDate = date ? toBusinessDateIST(date) : getTodayIST();
  const baseSummary = await getPeriodBalanceSummary(branchIds, reportDate, reportDate);

  const txFilter = {
    branchId: { $in: branchIds },
    businessDate: reportDate,
    status: 'POSTED',
  };
  if (type && ['CREDIT', 'DEBIT'].includes(type.toUpperCase())) {
    txFilter.transactionType = type.toUpperCase();
  }
  if (categoryId && mongoose.Types.ObjectId.isValid(categoryId)) {
    txFilter.categoryId = new mongoose.Types.ObjectId(categoryId);
  }
  if (paymentMode) {
    txFilter.paymentMode = paymentMode;
  }

  const [transactions, adjustments] = await Promise.all([
    Transaction.find(txFilter)
      .populate('branchId', 'branchName branchCode')
      .populate('createdBy', 'name email')
      .sort({ transactionDate: 1, createdAt: 1 }),
    OpeningBalance.find({
      branchId: { $in: branchIds },
      entryType: 'ADJUSTMENT',
      status: 'APPROVED',
      effectiveDate: reportDate,
    }).populate('branchId', 'branchName branchCode'),
  ]);

  const hasSubFilter = Boolean(type || categoryId || paymentMode);

  // Build running ledger rows chronologically starting from opening balance
  let runningPaise = baseSummary.openingBalancePaise;
  let filteredCreditPaise = 0;
  let filteredDebitPaise = 0;

  const rows = transactions.map((tx) => {
    const creditPaise = tx.transactionType === 'CREDIT' ? tx.amountPaise : 0;
    const debitPaise = tx.transactionType === 'DEBIT' ? tx.amountPaise : 0;
    filteredCreditPaise += creditPaise;
    filteredDebitPaise += debitPaise;
    runningPaise += creditPaise - debitPaise;

    return {
      _id: tx._id,
      date: tx.businessDate,
      transactionNumber: tx.transactionNumber,
      branchName: tx.branchId ? tx.branchId.branchName : '',
      branchCode: tx.branchId ? tx.branchId.branchCode : '',
      transactionType: tx.transactionType,
      categoryName: tx.categoryName,
      description: tx.description,
      paymentMode: tx.paymentMode,
      referenceNumber: tx.referenceNumber,
      creditPaise,
      debitPaise,
      balancePaise: runningPaise,
      credit: fromPaise(creditPaise),
      debit: fromPaise(debitPaise),
      balance: fromPaise(runningPaise),
      createdByName: tx.createdBy ? tx.createdBy.name : '',
    };
  });

  // Also include approved balance adjustments on this day in running reconciliation when unfiltered
  if (!hasSubFilter && adjustments.length > 0) {
    adjustments.forEach((adj) => {
      runningPaise += adj.totalPaise;
      rows.push({
        _id: adj._id,
        date: adj.effectiveDate,
        transactionNumber: 'ADJ',
        branchName: adj.branchId ? adj.branchId.branchName : '',
        branchCode: adj.branchId ? adj.branchId.branchCode : '',
        transactionType: adj.totalPaise >= 0 ? 'CREDIT' : 'DEBIT',
        categoryName: 'Balance Adjustment',
        description: adj.reason,
        paymentMode: 'Adjustment',
        referenceNumber: '',
        creditPaise: adj.totalPaise > 0 ? adj.totalPaise : 0,
        debitPaise: adj.totalPaise < 0 ? Math.abs(adj.totalPaise) : 0,
        balancePaise: runningPaise,
        credit: adj.totalPaise > 0 ? fromPaise(adj.totalPaise) : 0,
        debit: adj.totalPaise < 0 ? fromPaise(Math.abs(adj.totalPaise)) : 0,
        balance: fromPaise(runningPaise),
        createdByName: 'System Approved',
        isAdjustment: true,
      });
    });
  }

  return {
    reportType: 'DAILY',
    date: reportDate,
    branches: branches.map((b) => ({ _id: b._id, branchName: b.branchName, branchCode: b.branchCode })),
    filters: { type: type || 'ALL', categoryId: categoryId || 'ALL', paymentMode: paymentMode || 'ALL' },
    summary: {
      ...baseSummary,
      filteredCreditPaise,
      filteredDebitPaise,
      filteredCredit: fromPaise(filteredCreditPaise),
      filteredDebit: fromPaise(filteredDebitPaise),
      filteredTransactionCount: transactions.length,
    },
    rows,
  };
}

async function generateMonthlyReport({ branchIds, branches, month, year }) {
  const today = getTodayIST();
  const [curYear, curMonth] = today.split('-').map(Number);
  const targetYear = Number(year) || curYear;
  const targetMonth = Number(month) || curMonth;
  const { startDate, endDate } = getMonthRange(targetYear, targetMonth);

  const [periodSummary, movementMap] = await Promise.all([
    getPeriodBalanceSummary(branchIds, startDate, endDate),
    getDailyMovementMap(branchIds, startDate, endDate),
  ]);

  const dates = enumerateDates(startDate, endDate);
  let runningPaise = periodSummary.openingBalancePaise;

  const dailyRows = dates.map((d) => {
    const mov = movementMap[d] || { creditPaise: 0, debitPaise: 0, adjustmentPaise: 0, count: 0 };
    runningPaise += mov.creditPaise - mov.debitPaise + mov.adjustmentPaise;
    return {
      date: d,
      creditPaise: mov.creditPaise,
      debitPaise: mov.debitPaise,
      adjustmentPaise: mov.adjustmentPaise,
      netMovementPaise: mov.creditPaise - mov.debitPaise + mov.adjustmentPaise,
      closingBalancePaise: runningPaise,
      credit: fromPaise(mov.creditPaise),
      debit: fromPaise(mov.debitPaise),
      adjustment: fromPaise(mov.adjustmentPaise),
      netMovement: fromPaise(mov.creditPaise - mov.debitPaise + mov.adjustmentPaise),
      closingBalance: fromPaise(runningPaise),
      transactionCount: mov.count,
    };
  });

  return {
    reportType: 'MONTHLY',
    month: targetMonth,
    year: targetYear,
    startDate,
    endDate,
    branches: branches.map((b) => ({ _id: b._id, branchName: b.branchName, branchCode: b.branchCode })),
    summary: periodSummary,
    dailyRows,
  };
}

async function generateYearlyReport({ branchIds, branches, financialYear }) {
  const fy = parseFinancialYear(financialYear);
  const [periodSummary, txMonthly, adjMonthly] = await Promise.all([
    getPeriodBalanceSummary(branchIds, fy.startDate, fy.endDate),
    Transaction.aggregate([
      {
        $match: {
          branchId: { $in: branchIds },
          status: 'POSTED',
          businessDate: { $gte: fy.startDate, $lte: fy.endDate },
        },
      },
      {
        $group: {
          _id: {
            ym: { $substrBytes: ['$businessDate', 0, 7] },
            type: '$transactionType',
          },
          amountPaise: { $sum: '$amountPaise' },
          count: { $sum: 1 },
        },
      },
    ]),
    OpeningBalance.aggregate([
      {
        $match: {
          branchId: { $in: branchIds },
          entryType: 'ADJUSTMENT',
          status: 'APPROVED',
          effectiveDate: { $gte: fy.startDate, $lte: fy.endDate },
        },
      },
      {
        $group: {
          _id: { $substrBytes: ['$effectiveDate', 0, 7] },
          totalPaise: { $sum: '$totalPaise' },
        },
      },
    ]),
  ]);

  const ymMap = {};
  txMonthly.forEach((r) => {
    const ym = r._id.ym;
    if (!ymMap[ym]) ymMap[ym] = { creditPaise: 0, debitPaise: 0, adjustmentPaise: 0, count: 0 };
    if (r._id.type === 'CREDIT') ymMap[ym].creditPaise += r.amountPaise || 0;
    else ymMap[ym].debitPaise += r.amountPaise || 0;
    ymMap[ym].count += r.count || 0;
  });
  adjMonthly.forEach((r) => {
    const ym = r._id;
    if (!ymMap[ym]) ymMap[ym] = { creditPaise: 0, debitPaise: 0, adjustmentPaise: 0, count: 0 };
    ymMap[ym].adjustmentPaise += r.totalPaise || 0;
  });

  let runningPaise = periodSummary.openingBalancePaise;
  const monthlyRows = FINANCIAL_YEAR_MONTHS.map((m) => {
    const yr = m.month >= 4 ? fy.startYear : fy.endYear;
    const ym = `${yr}-${String(m.month).padStart(2, '0')}`;
    const mov = ymMap[ym] || { creditPaise: 0, debitPaise: 0, adjustmentPaise: 0, count: 0 };
    const netPaise = mov.creditPaise - mov.debitPaise + mov.adjustmentPaise;
    runningPaise += netPaise;

    return {
      monthNumber: m.month,
      month: m.label,
      year: yr,
      yearMonth: ym,
      creditPaise: mov.creditPaise,
      debitPaise: mov.debitPaise,
      adjustmentPaise: mov.adjustmentPaise,
      netMovementPaise: netPaise,
      closingBalancePaise: runningPaise,
      credit: fromPaise(mov.creditPaise),
      debit: fromPaise(mov.debitPaise),
      adjustment: fromPaise(mov.adjustmentPaise),
      netMovement: fromPaise(netPaise),
      closingBalance: fromPaise(runningPaise),
      transactionCount: mov.count,
    };
  });

  return {
    reportType: 'YEARLY',
    financialYear: fy.financialYear,
    startDate: fy.startDate,
    endDate: fy.endDate,
    branches: branches.map((b) => ({ _id: b._id, branchName: b.branchName, branchCode: b.branchCode })),
    summary: periodSummary,
    monthlyRows,
  };
}

async function generateCustomReport({ branchIds, branches, startDate, endDate, type, categoryId, paymentMode }) {
  const start = toBusinessDateIST(startDate);
  const end = toBusinessDateIST(endDate);
  if (start > end) {
    throw new AppError('Start date cannot be after end date', 400, 'INVALID_DATE_RANGE');
  }

  const periodSummary = await getPeriodBalanceSummary(branchIds, start, end);

  const txFilter = {
    branchId: { $in: branchIds },
    businessDate: { $gte: start, $lte: end },
    status: 'POSTED',
  };
  if (type && ['CREDIT', 'DEBIT'].includes(type.toUpperCase())) {
    txFilter.transactionType = type.toUpperCase();
  }
  if (categoryId && mongoose.Types.ObjectId.isValid(categoryId)) {
    txFilter.categoryId = new mongoose.Types.ObjectId(categoryId);
  }
  if (paymentMode) {
    txFilter.paymentMode = paymentMode;
  }

  const [transactions, categoryBreakdown, modeBreakdown] = await Promise.all([
    Transaction.find(txFilter)
      .populate('branchId', 'branchName branchCode')
      .populate('createdBy', 'name')
      .sort({ businessDate: 1, createdAt: 1 }),
    Transaction.aggregate([
      { $match: txFilter },
      {
        $group: {
          _id: { categoryName: '$categoryName', type: '$transactionType' },
          amountPaise: { $sum: '$amountPaise' },
          count: { $sum: 1 },
        },
      },
      { $sort: { amountPaise: -1 } },
    ]),
    Transaction.aggregate([
      { $match: txFilter },
      {
        $group: {
          _id: { paymentMode: '$paymentMode', type: '$transactionType' },
          amountPaise: { $sum: '$amountPaise' },
          count: { $sum: 1 },
        },
      },
      { $sort: { amountPaise: -1 } },
    ]),
  ]);

  let runningPaise = periodSummary.openingBalancePaise;
  let filteredCreditPaise = 0;
  let filteredDebitPaise = 0;

  const rows = transactions.map((tx) => {
    const creditPaise = tx.transactionType === 'CREDIT' ? tx.amountPaise : 0;
    const debitPaise = tx.transactionType === 'DEBIT' ? tx.amountPaise : 0;
    filteredCreditPaise += creditPaise;
    filteredDebitPaise += debitPaise;
    runningPaise += creditPaise - debitPaise;

    return {
      _id: tx._id,
      date: tx.businessDate,
      transactionNumber: tx.transactionNumber,
      branchName: tx.branchId ? tx.branchId.branchName : '',
      branchCode: tx.branchId ? tx.branchId.branchCode : '',
      transactionType: tx.transactionType,
      categoryName: tx.categoryName,
      description: tx.description,
      paymentMode: tx.paymentMode,
      referenceNumber: tx.referenceNumber,
      creditPaise,
      debitPaise,
      balancePaise: runningPaise,
      credit: fromPaise(creditPaise),
      debit: fromPaise(debitPaise),
      balance: fromPaise(runningPaise),
      createdByName: tx.createdBy ? tx.createdBy.name : '',
    };
  });

  return {
    reportType: 'CUSTOM',
    startDate: start,
    endDate: end,
    branches: branches.map((b) => ({ _id: b._id, branchName: b.branchName, branchCode: b.branchCode })),
    filters: { type: type || 'ALL', categoryId: categoryId || 'ALL', paymentMode: paymentMode || 'ALL' },
    summary: {
      ...periodSummary,
      filteredCreditPaise,
      filteredDebitPaise,
      filteredCredit: fromPaise(filteredCreditPaise),
      filteredDebit: fromPaise(filteredDebitPaise),
      filteredTransactionCount: transactions.length,
    },
    rows,
    categoryBreakdown: categoryBreakdown.map((c) => ({
      categoryName: c._id.categoryName,
      type: c._id.type,
      amountPaise: c.amountPaise,
      amount: fromPaise(c.amountPaise),
      count: c.count,
    })),
    modeBreakdown: modeBreakdown.map((m) => ({
      paymentMode: m._id.paymentMode,
      type: m._id.type,
      amountPaise: m.amountPaise,
      amount: fromPaise(m.amountPaise),
      count: m.count,
    })),
  };
}

module.exports = {
  generateDailyReport,
  generateMonthlyReport,
  generateYearlyReport,
  generateCustomReport,
};
