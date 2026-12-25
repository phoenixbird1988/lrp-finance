const { DailyClosing, Branch, Transaction } = require('../models');
const { getPeriodBalanceSummary } = require('../services/balanceService');
const { recordAudit } = require('../services/auditService');
const { toPaise } = require('../utils/money');
const { getTodayIST, toBusinessDateIST } = require('../utils/dateUtils');
const { asyncHandler } = require('../utils/helpers');
const { resolveAuthorizedBranchIds, assertBranchAccess } = require('../middleware/auth');
const AppError = require('../utils/AppError');

const listDayClosings = asyncHandler(async (req, res) => {
  const { branchIds } = await resolveAuthorizedBranchIds(req.user, req.query.branchId);
  const filter = { branchId: { $in: branchIds } };

  if (req.query.status && ['SUBMITTED', 'APPROVED', 'REOPENED'].includes(req.query.status.toUpperCase())) {
    filter.status = req.query.status.toUpperCase();
  }
  if (req.query.date) {
    filter.closingDate = toBusinessDateIST(req.query.date);
  }
  if (req.query.startDate || req.query.endDate) {
    filter.closingDate = {};
    if (req.query.startDate) filter.closingDate.$gte = toBusinessDateIST(req.query.startDate);
    if (req.query.endDate) filter.closingDate.$lte = toBusinessDateIST(req.query.endDate);
  }

  const records = await DailyClosing.find(filter)
    .populate('branchId', 'branchName branchCode')
    .populate('submittedBy', 'name email')
    .populate('approvedBy', 'name email')
    .populate('reopenedBy', 'name email')
    .sort({ closingDate: -1, createdAt: -1 })
    .limit(100);

  res.json({ success: true, data: records });
});

const previewDayClosing = asyncHandler(async (req, res) => {
  const { branchId, date } = req.query;
  if (!branchId) throw new AppError('branchId is required', 400, 'BRANCH_REQUIRED');
  assertBranchAccess(req.user, branchId);

  const branch = await Branch.findById(branchId);
  if (!branch) throw new AppError('Branch not found', 404, 'BRANCH_NOT_FOUND');

  const closingDate = date ? toBusinessDateIST(date) : getTodayIST();
  const [summary, existing, pendingCount] = await Promise.all([
    getPeriodBalanceSummary([branch._id], closingDate, closingDate),
    DailyClosing.findOne({ branchId: branch._id, closingDate })
      .populate('submittedBy', 'name email')
      .populate('approvedBy', 'name email')
      .populate('reopenedBy', 'name email'),
    Transaction.countDocuments({
      branchId: branch._id,
      businessDate: closingDate,
      status: 'PENDING_APPROVAL',
    }),
  ]);

  res.json({
    success: true,
    data: {
      branch: { _id: branch._id, branchName: branch.branchName, branchCode: branch.branchCode },
      closingDate,
      summary,
      expectedCashPaise: summary.modeBalances.cash.closingPaise,
      expectedCash: summary.modeBalancesRupees.cash.closing,
      pendingApprovalCount: pendingCount,
      existingClosing: existing,
    },
  });
});

const submitDayClosing = asyncHandler(async (req, res) => {
  const { branchId, closingDate: rawDate, physicalCash, notes } = req.body;
  assertBranchAccess(req.user, branchId);

  const branch = await Branch.findById(branchId);
  if (!branch) throw new AppError('Branch not found', 404, 'BRANCH_NOT_FOUND');

  const closingDate = toBusinessDateIST(rawDate);
  const pendingCount = await Transaction.countDocuments({
    branchId: branch._id,
    businessDate: closingDate,
    status: 'PENDING_APPROVAL',
  });
  if (pendingCount > 0) {
    throw new AppError(
      `Cannot close day: ${pendingCount} transaction(s) are still pending approval`,
      400,
      'PENDING_TRANSACTIONS'
    );
  }

  const existing = await DailyClosing.findOne({ branchId: branch._id, closingDate });
  if (existing && existing.status === 'APPROVED') {
    throw new AppError('This day closing is already approved and locked', 409, 'ALREADY_APPROVED');
  }
  if (existing && existing.status === 'SUBMITTED') {
    throw new AppError('Day closing for this date is already submitted for approval', 409, 'ALREADY_SUBMITTED');
  }

  const summary = await getPeriodBalanceSummary([branch._id], closingDate, closingDate);
  const expectedCashPaise = summary.modeBalances.cash.closingPaise;
  const physicalCashPaise = toPaise(physicalCash, { allowZero: true, fieldName: 'physicalCash' });
  const cashDifferencePaise = physicalCashPaise - expectedCashPaise;

  let record;
  const payload = {
    openingBalancePaise: summary.openingBalancePaise,
    totalCreditPaise: summary.totalCreditPaise,
    totalDebitPaise: summary.totalDebitPaise,
    totalAdjustmentPaise: summary.totalAdjustmentPaise,
    closingBalancePaise: summary.closingBalancePaise,
    transactionCount: summary.transactionCount,
    modeBalances: summary.modeBalances,
    expectedCashPaise,
    physicalCashPaise,
    cashDifferencePaise,
    notes: notes || '',
    status: 'SUBMITTED',
    submittedBy: req.user._id,
    submittedAt: new Date(),
  };

  if (existing && existing.status === 'REOPENED') {
    Object.assign(existing, payload);
    record = await existing.save();
  } else {
    record = await DailyClosing.create({ branchId: branch._id, closingDate, ...payload });
  }

  await recordAudit({
    action: existing ? 'DAY_CLOSING_RESUBMITTED' : 'DAY_CLOSING_SUBMITTED',
    entityType: 'DAILY_CLOSING',
    entityId: record._id,
    branchId: branch._id,
    afterState: record.toJSON(),
    req,
  });

  const populated = await DailyClosing.findById(record._id)
    .populate('branchId', 'branchName branchCode')
    .populate('submittedBy', 'name email');

  res.status(201).json({
    success: true,
    message: 'Day closing submitted and transactions locked pending approval',
    data: populated,
  });
});

const approveDayClosing = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const closing = await DailyClosing.findById(id);
  if (!closing) throw new AppError('Day closing record not found', 404, 'NOT_FOUND');
  assertBranchAccess(req.user, closing.branchId);

  if (closing.status !== 'SUBMITTED') {
    throw new AppError(`Only submitted day closings can be approved (current: ${closing.status})`, 400, 'INVALID_STATUS');
  }

  // Re-verify financial figures against ledger at approval time
  const fresh = await getPeriodBalanceSummary([closing.branchId], closing.closingDate, closing.closingDate);
  closing.openingBalancePaise = fresh.openingBalancePaise;
  closing.totalCreditPaise = fresh.totalCreditPaise;
  closing.totalDebitPaise = fresh.totalDebitPaise;
  closing.totalAdjustmentPaise = fresh.totalAdjustmentPaise;
  closing.closingBalancePaise = fresh.closingBalancePaise;
  closing.modeBalances = fresh.modeBalances;
  closing.expectedCashPaise = fresh.modeBalances.cash.closingPaise;
  closing.cashDifferencePaise = closing.physicalCashPaise - closing.expectedCashPaise;
  closing.status = 'APPROVED';
  closing.approvedBy = req.user._id;
  closing.approvedAt = new Date();
  await closing.save();

  await recordAudit({
    action: 'DAY_CLOSING_APPROVED',
    entityType: 'DAILY_CLOSING',
    entityId: closing._id,
    branchId: closing.branchId,
    afterState: closing.toJSON(),
    req,
  });

  const populated = await DailyClosing.findById(closing._id)
    .populate('branchId', 'branchName branchCode')
    .populate('submittedBy', 'name email')
    .populate('approvedBy', 'name email');

  res.json({
    success: true,
    message: 'Day closing approved and permanently locked',
    data: populated,
  });
});

const reopenDayClosing = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;

  const closing = await DailyClosing.findById(id);
  if (!closing) throw new AppError('Day closing record not found', 404, 'NOT_FOUND');
  assertBranchAccess(req.user, closing.branchId);

  if (closing.status === 'REOPENED') {
    throw new AppError('This day closing is already reopened', 400, 'ALREADY_REOPENED');
  }

  const beforeState = { status: closing.status };
  closing.status = 'REOPENED';
  closing.reopenedBy = req.user._id;
  closing.reopenedAt = new Date();
  closing.reopenReason = reason;
  await closing.save();

  await recordAudit({
    action: 'DAY_CLOSING_REOPENED',
    entityType: 'DAILY_CLOSING',
    entityId: closing._id,
    branchId: closing.branchId,
    beforeState,
    afterState: { status: 'REOPENED', reason },
    req,
  });

  const populated = await DailyClosing.findById(closing._id)
    .populate('branchId', 'branchName branchCode')
    .populate('submittedBy', 'name email')
    .populate('approvedBy', 'name email')
    .populate('reopenedBy', 'name email');

  res.json({
    success: true,
    message: 'Day closing reopened for authorized adjustments',
    data: populated,
  });
});

module.exports = {
  listDayClosings,
  previewDayClosing,
  submitDayClosing,
  approveDayClosing,
  reopenDayClosing,
};
