const mongoose = require('mongoose');
const { Transaction, OpeningBalance } = require('../models');
const { fromPaise } = require('../utils/money');

const BUCKETS = ['CASH', 'BANK', 'UPI'];
const BUCKET_KEY = { CASH: 'cash', BANK: 'bank', UPI: 'upi' };

function emptyModeMap() {
  return {
    CASH: 0,
    BANK: 0,
    UPI: 0,
  };
}

function toObjectIds(branchIds) {
  return (branchIds || []).map((id) =>
    id instanceof mongoose.Types.ObjectId ? id : new mongoose.Types.ObjectId(String(id))
  );
}

/**
 * Computes exact opening balance (total + Cash/Bank/UPI) immediately BEFORE `startDate`
 * for the given branchIds using ledger entries only (INITIAL + APPROVED ADJUSTMENT + POSTED txns).
 *
 * Accounting Identity (holds unconditionally for all dates, including backdated entries):
 *   Opening(D) = sum(INITIAL <= D) + sum(ADJUSTMENT < D) + sum(POSTED CREDIT < D) - sum(POSTED DEBIT < D)
 *   Closing(D) = Opening(D) + Credit(D) - Debit(D) + Adjustment(D)
 *   Opening(D+1) === Closing(D)
 */
async function getOpeningBalanceBefore(branchIds, startDate, session = null) {
  const ids = toObjectIds(branchIds);
  if (ids.length === 0) {
    return {
      totalPaise: 0,
      cashPaise: 0,
      bankPaise: 0,
      upiPaise: 0,
    };
  }

  const obMatch = {
    branchId: { $in: ids },
    status: 'APPROVED',
    $or: [
      { entryType: 'INITIAL', effectiveDate: { $lte: startDate } },
      { entryType: 'ADJUSTMENT', effectiveDate: { $lt: startDate } },
    ],
  };

  const obAgg = OpeningBalance.aggregate([
    { $match: obMatch },
    {
      $group: {
        _id: null,
        cashPaise: { $sum: '$cashPaise' },
        bankPaise: { $sum: '$bankPaise' },
        upiPaise: { $sum: '$upiPaise' },
        totalPaise: { $sum: '$totalPaise' },
      },
    },
  ]);
  if (session) obAgg.session(session);

  const txAgg = Transaction.aggregate([
    {
      $match: {
        branchId: { $in: ids },
        status: 'POSTED',
        businessDate: { $lt: startDate },
      },
    },
    {
      $group: {
        _id: { bucket: '$balanceBucket', type: '$transactionType' },
        amountPaise: { $sum: '$amountPaise' },
      },
    },
  ]);
  if (session) txAgg.session(session);

  const [obResult, txResult] = await Promise.all([obAgg, txAgg]);

  const modes = emptyModeMap();
  if (obResult[0]) {
    modes.CASH += obResult[0].cashPaise || 0;
    modes.BANK += obResult[0].bankPaise || 0;
    modes.UPI += obResult[0].upiPaise || 0;
  }

  txResult.forEach((row) => {
    const bucket = row._id.bucket || 'BANK';
    const sign = row._id.type === 'CREDIT' ? 1 : -1;
    if (modes[bucket] === undefined) modes[bucket] = 0;
    modes[bucket] += sign * (row.amountPaise || 0);
  });

  const totalPaise = modes.CASH + modes.BANK + modes.UPI;
  return {
    totalPaise,
    cashPaise: modes.CASH,
    bankPaise: modes.BANK,
    upiPaise: modes.UPI,
  };
}

/**
 * Computes opening, credit, debit, adjustments, net movement, closing, and mode-wise breakdown
 * for the inclusive range [startDate, endDate] across branchIds.
 */
async function getPeriodBalanceSummary(branchIds, startDate, endDate, session = null) {
  const ids = toObjectIds(branchIds);
  if (ids.length === 0) {
    return formatBalanceSummary(
      { totalPaise: 0, cashPaise: 0, bankPaise: 0, upiPaise: 0 },
      { CASH: 0, BANK: 0, UPI: 0 },
      { CASH: 0, BANK: 0, UPI: 0 },
      { CASH: 0, BANK: 0, UPI: 0 },
      0
    );
  }

  const openingPromise = getOpeningBalanceBefore(ids, startDate, session);

  const txAgg = Transaction.aggregate([
    {
      $match: {
        branchId: { $in: ids },
        status: 'POSTED',
        businessDate: { $gte: startDate, $lte: endDate },
      },
    },
    {
      $group: {
        _id: { bucket: '$balanceBucket', type: '$transactionType' },
        amountPaise: { $sum: '$amountPaise' },
        count: { $sum: 1 },
      },
    },
  ]);
  if (session) txAgg.session(session);

  const adjAgg = OpeningBalance.aggregate([
    {
      $match: {
        branchId: { $in: ids },
        entryType: 'ADJUSTMENT',
        status: 'APPROVED',
        effectiveDate: { $gte: startDate, $lte: endDate },
      },
    },
    {
      $group: {
        _id: null,
        cashPaise: { $sum: '$cashPaise' },
        bankPaise: { $sum: '$bankPaise' },
        upiPaise: { $sum: '$upiPaise' },
      },
    },
  ]);
  if (session) adjAgg.session(session);

  const [opening, txRows, adjRows] = await Promise.all([openingPromise, txAgg, adjAgg]);

  const credits = emptyModeMap();
  const debits = emptyModeMap();
  let transactionCount = 0;

  txRows.forEach((row) => {
    const bucket = row._id.bucket || 'BANK';
    if (row._id.type === 'CREDIT') {
      credits[bucket] = (credits[bucket] || 0) + (row.amountPaise || 0);
    } else {
      debits[bucket] = (debits[bucket] || 0) + (row.amountPaise || 0);
    }
    transactionCount += row.count || 0;
  });

  const adjustments = emptyModeMap();
  if (adjRows[0]) {
    adjustments.CASH = adjRows[0].cashPaise || 0;
    adjustments.BANK = adjRows[0].bankPaise || 0;
    adjustments.UPI = adjRows[0].upiPaise || 0;
  }

  return formatBalanceSummary(opening, credits, debits, adjustments, transactionCount);
}

function formatBalanceSummary(opening, credits, debits, adjustments, transactionCount) {
  const modeBalances = {};
  const modeBalancesRupees = {};

  let totalCreditPaise = 0;
  let totalDebitPaise = 0;
  let totalAdjustmentPaise = 0;
  let closingBalancePaise = 0;

  BUCKETS.forEach((b) => {
    const key = BUCKET_KEY[b];
    const openVal = opening[`${key}Paise`] || 0;
    const credVal = credits[b] || 0;
    const debVal = debits[b] || 0;
    const adjVal = adjustments[b] || 0;
    const closeVal = openVal + credVal - debVal + adjVal;

    modeBalances[key] = {
      openingPaise: openVal,
      creditPaise: credVal,
      debitPaise: debVal,
      adjustmentPaise: adjVal,
      closingPaise: closeVal,
    };
    modeBalancesRupees[key] = {
      opening: fromPaise(openVal),
      credit: fromPaise(credVal),
      debit: fromPaise(debVal),
      adjustment: fromPaise(adjVal),
      closing: fromPaise(closeVal),
    };

    totalCreditPaise += credVal;
    totalDebitPaise += debVal;
    totalAdjustmentPaise += adjVal;
    closingBalancePaise += closeVal;
  });

  const openingBalancePaise = opening.totalPaise || 0;
  const netMovementPaise = totalCreditPaise - totalDebitPaise + totalAdjustmentPaise;

  return {
    openingBalancePaise,
    totalCreditPaise,
    totalDebitPaise,
    totalAdjustmentPaise,
    netMovementPaise,
    closingBalancePaise,
    openingBalance: fromPaise(openingBalancePaise),
    totalCredit: fromPaise(totalCreditPaise),
    totalDebit: fromPaise(totalDebitPaise),
    totalAdjustment: fromPaise(totalAdjustmentPaise),
    netMovement: fromPaise(netMovementPaise),
    closingBalance: fromPaise(closingBalancePaise),
    transactionCount,
    modeBalances,
    modeBalancesRupees,
  };
}

/**
 * Computes date-wise movement map for [startDate, endDate] for charts and monthly reports.
 */
async function getDailyMovementMap(branchIds, startDate, endDate) {
  const ids = toObjectIds(branchIds);
  if (ids.length === 0) return {};

  const [txRows, adjRows] = await Promise.all([
    Transaction.aggregate([
      {
        $match: {
          branchId: { $in: ids },
          status: 'POSTED',
          businessDate: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: { date: '$businessDate', type: '$transactionType' },
          amountPaise: { $sum: '$amountPaise' },
          count: { $sum: 1 },
        },
      },
    ]),
    OpeningBalance.aggregate([
      {
        $match: {
          branchId: { $in: ids },
          entryType: 'ADJUSTMENT',
          status: 'APPROVED',
          effectiveDate: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: '$effectiveDate',
          totalPaise: { $sum: '$totalPaise' },
        },
      },
    ]),
  ]);

  const map = {};
  txRows.forEach((r) => {
    const dt = r._id.date;
    if (!map[dt]) map[dt] = { creditPaise: 0, debitPaise: 0, adjustmentPaise: 0, count: 0 };
    if (r._id.type === 'CREDIT') map[dt].creditPaise += r.amountPaise || 0;
    else map[dt].debitPaise += r.amountPaise || 0;
    map[dt].count += r.count || 0;
  });

  adjRows.forEach((r) => {
    const dt = r._id;
    if (!map[dt]) map[dt] = { creditPaise: 0, debitPaise: 0, adjustmentPaise: 0, count: 0 };
    map[dt].adjustmentPaise += r.totalPaise || 0;
  });

  return map;
}

module.exports = {
  getOpeningBalanceBefore,
  getPeriodBalanceSummary,
  getDailyMovementMap,
};
