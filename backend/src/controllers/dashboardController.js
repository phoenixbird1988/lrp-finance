const { Transaction } = require('../models');
const { getPeriodBalanceSummary, getDailyMovementMap } = require('../services/balanceService');
const { generateYearlyReport } = require('../services/reportService');
const {
  getTodayIST,
  toBusinessDateIST,
  getMonthRange,
  getFinancialYear,
  parseFinancialYear,
  addDays,
  enumerateDates,
} = require('../utils/dateUtils');
const { fromPaise } = require('../utils/money');
const { asyncHandler } = require('../utils/helpers');
const { resolveAuthorizedBranchIds } = require('../middleware/auth');

const getSummary = asyncHandler(async (req, res) => {
  const { branchIds, branches, isConsolidated } = await resolveAuthorizedBranchIds(
    req.user,
    req.query.branchId
  );

  const selectedDate = req.query.date ? toBusinessDateIST(req.query.date) : getTodayIST();
  const [year, month] = selectedDate.split('-').map(Number);
  const monthRange = getMonthRange(year, month);
  const fy = parseFinancialYear(getFinancialYear(selectedDate));

  const [todaySummary, monthSummary, yearSummary, recentTransactions] = await Promise.all([
    getPeriodBalanceSummary(branchIds, selectedDate, selectedDate),
    getPeriodBalanceSummary(branchIds, monthRange.startDate, monthRange.endDate),
    getPeriodBalanceSummary(branchIds, fy.startDate, fy.endDate),
    Transaction.find({ branchId: { $in: branchIds } })
      .populate('branchId', 'branchName branchCode')
      .populate('createdBy', 'name')
      .sort({ businessDate: -1, createdAt: -1 })
      .limit(10),
  ]);

  res.json({
    success: true,
    data: {
      date: selectedDate,
      financialYear: fy.financialYear,
      isConsolidated,
      branchCount: branches.length,
      today: todaySummary,
      currentMonth: {
        month,
        year,
        startDate: monthRange.startDate,
        endDate: monthRange.endDate,
        ...monthSummary,
      },
      currentYear: {
        financialYear: fy.financialYear,
        startDate: fy.startDate,
        endDate: fy.endDate,
        ...yearSummary,
      },
      recentTransactions,
    },
  });
});

const getCharts = asyncHandler(async (req, res) => {
  const { branchIds, branches } = await resolveAuthorizedBranchIds(req.user, req.query.branchId);
  const selectedDate = req.query.date ? toBusinessDateIST(req.query.date) : getTodayIST();
  const [year, month] = selectedDate.split('-').map(Number);
  const monthRange = getMonthRange(year, month);
  const fy = parseFinancialYear(getFinancialYear(selectedDate));

  // Last 14 days daily trend ending at selectedDate
  const trendStart = addDays(selectedDate, -13);
  const [dailyMap, yearlyReport, modeAgg, branchSummaryAgg] = await Promise.all([
    getDailyMovementMap(branchIds, trendStart, selectedDate),
    generateYearlyReport({ branchIds, branches, financialYear: fy.financialYear }),
    Transaction.aggregate([
      {
        $match: {
          branchId: { $in: branchIds },
          status: 'POSTED',
          businessDate: { $gte: monthRange.startDate, $lte: monthRange.endDate },
        },
      },
      {
        $group: {
          _id: '$paymentMode',
          totalPaise: { $sum: '$amountPaise' },
          creditPaise: {
            $sum: { $cond: [{ $eq: ['$transactionType', 'CREDIT'] }, '$amountPaise', 0] },
          },
          debitPaise: {
            $sum: { $cond: [{ $eq: ['$transactionType', 'DEBIT'] }, '$amountPaise', 0] },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { totalPaise: -1 } },
    ]),
    Transaction.aggregate([
      {
        $match: {
          branchId: { $in: branchIds },
          status: 'POSTED',
          businessDate: { $gte: monthRange.startDate, $lte: monthRange.endDate },
        },
      },
      {
        $group: {
          _id: { branchId: '$branchId', type: '$transactionType' },
          amountPaise: { $sum: '$amountPaise' },
        },
      },
    ]),
  ]);

  const dailySeries = enumerateDates(trendStart, selectedDate).map((d) => {
    const mov = dailyMap[d] || { creditPaise: 0, debitPaise: 0, count: 0 };
    return {
      date: d,
      label: d.slice(5),
      credit: fromPaise(mov.creditPaise),
      debit: fromPaise(mov.debitPaise),
      net: fromPaise(mov.creditPaise - mov.debitPaise),
    };
  });

  // Monthly daily summary for current month
  const currentMonthMap = await getDailyMovementMap(branchIds, monthRange.startDate, monthRange.endDate);
  const monthlyDailySeries = enumerateDates(monthRange.startDate, monthRange.endDate).map((d) => {
    const mov = currentMonthMap[d] || { creditPaise: 0, debitPaise: 0 };
    return {
      day: d.slice(8),
      date: d,
      credit: fromPaise(mov.creditPaise),
      debit: fromPaise(mov.debitPaise),
    };
  });

  const branchTotals = {};
  branchSummaryAgg.forEach((row) => {
    const id = String(row._id.branchId);
    if (!branchTotals[id]) branchTotals[id] = { creditPaise: 0, debitPaise: 0 };
    if (row._id.type === 'CREDIT') branchTotals[id].creditPaise += row.amountPaise;
    else branchTotals[id].debitPaise += row.amountPaise;
  });

  const branchComparison = branches.map((b) => {
    const t = branchTotals[String(b._id)] || { creditPaise: 0, debitPaise: 0 };
    return {
      branchId: b._id,
      branchCode: b.branchCode,
      branchName: b.branchName,
      credit: fromPaise(t.creditPaise),
      debit: fromPaise(t.debitPaise),
      net: fromPaise(t.creditPaise - t.debitPaise),
    };
  });

  const paymentModeDistribution = modeAgg.map((m) => ({
    name: m._id,
    value: fromPaise(m.totalPaise),
    credit: fromPaise(m.creditPaise),
    debit: fromPaise(m.debitPaise),
    count: m.count,
  }));

  res.json({
    success: true,
    data: {
      dailySeries,
      monthlyDailySeries,
      yearlyMonthlySeries: yearlyReport.monthlyRows.map((m) => ({
        month: m.month.slice(0, 3),
        fullMonth: m.month,
        credit: m.credit,
        debit: m.debit,
        netMovement: m.netMovement,
      })),
      branchComparison,
      paymentModeDistribution,
    },
  });
});

const getBranchSummary = asyncHandler(async (req, res) => {
  const { branches } = await resolveAuthorizedBranchIds(req.user, req.query.branchId);
  const selectedDate = req.query.date ? toBusinessDateIST(req.query.date) : getTodayIST();
  const [year, month] = selectedDate.split('-').map(Number);
  const monthRange = getMonthRange(year, month);

  const data = await Promise.all(
    branches.map(async (branch) => {
      const [todayBal, monthBal] = await Promise.all([
        getPeriodBalanceSummary([branch._id], selectedDate, selectedDate),
        getPeriodBalanceSummary([branch._id], monthRange.startDate, monthRange.endDate),
      ]);
      return {
        branchId: branch._id,
        branchName: branch.branchName,
        branchCode: branch.branchCode,
        status: branch.status,
        todayOpening: todayBal.openingBalance,
        todayCredit: todayBal.totalCredit,
        todayDebit: todayBal.totalDebit,
        todayClosing: todayBal.closingBalance,
        monthCredit: monthBal.totalCredit,
        monthDebit: monthBal.totalDebit,
        modeBalances: todayBal.modeBalancesRupees,
      };
    })
  );

  res.json({ success: true, data });
});

module.exports = {
  getSummary,
  getCharts,
  getBranchSummary,
};
