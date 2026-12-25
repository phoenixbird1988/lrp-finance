const { OpeningBalance, Branch } = require('../models');
const { getPeriodBalanceSummary } = require('../services/balanceService');
const { recordAudit } = require('../services/auditService');
const { toPaise } = require('../utils/money');
const { getTodayIST, toBusinessDateIST } = require('../utils/dateUtils');
const { asyncHandler } = require('../utils/helpers');
const { resolveAuthorizedBranchIds, assertBranchAccess } = require('../middleware/auth');
const AppError = require('../utils/AppError');

const getBalances = asyncHandler(async (req, res) => {
  const { branchIds, branches } = await resolveAuthorizedBranchIds(req.user, req.query.branchId);
  const date = req.query.date ? toBusinessDateIST(req.query.date) : getTodayIST();

  const consolidated = await getPeriodBalanceSummary(branchIds, date, date);

  const branchBreakdown = await Promise.all(
    branches.map(async (b) => {
      const summary = await getPeriodBalanceSummary([b._id], date, date);
      return {
        branchId: b._id,
        branchName: b.branchName,
        branchCode: b.branchCode,
        status: b.status,
        ...summary,
      };
    })
  );

  const adjustments = await OpeningBalance.find({
    branchId: { $in: branchIds },
    entryType: 'ADJUSTMENT',
  })
    .populate('branchId', 'branchName branchCode')
    .populate('createdBy', 'name email')
    .populate('approvedBy', 'name email')
    .sort({ createdAt: -1 })
    .limit(50);

  res.json({
    success: true,
    data: {
      date,
      consolidated,
      branchBreakdown,
      adjustments,
    },
  });
});

const createBalanceAdjustment = asyncHandler(async (req, res) => {
  const data = req.body;
  assertBranchAccess(req.user, data.branchId);

  const branch = await Branch.findById(data.branchId);
  if (!branch) throw new AppError('Branch not found', 404, 'BRANCH_NOT_FOUND');

  const cashPaise = toPaise(data.cashAmount || 0, { allowNegative: true, fieldName: 'cashAmount' });
  const bankPaise = toPaise(data.bankAmount || 0, { allowNegative: true, fieldName: 'bankAmount' });
  const upiPaise = toPaise(data.upiAmount || 0, { allowNegative: true, fieldName: 'upiAmount' });
  const totalPaise = cashPaise + bankPaise + upiPaise;

  if (cashPaise === 0 && bankPaise === 0 && upiPaise === 0) {
    throw new AppError('At least one adjustment amount (Cash, Bank, or UPI) must be non-zero', 400, 'ZERO_ADJUSTMENT');
  }

  const effectiveDate = toBusinessDateIST(data.effectiveDate);
  const autoApprove = req.user.role === 'ADMIN';

  const adjustment = await OpeningBalance.create({
    branchId: branch._id,
    effectiveDate,
    entryType: 'ADJUSTMENT',
    cashPaise,
    bankPaise,
    upiPaise,
    totalPaise,
    reason: data.reason,
    status: autoApprove ? 'APPROVED' : 'PENDING',
    createdBy: req.user._id,
    approvedBy: autoApprove ? req.user._id : null,
    approvedAt: autoApprove ? new Date() : null,
  });

  await recordAudit({
    action: autoApprove ? 'BALANCE_ADJUSTMENT_APPROVED' : 'BALANCE_ADJUSTMENT_REQUESTED',
    entityType: 'OPENING_BALANCE',
    entityId: adjustment._id,
    branchId: branch._id,
    afterState: adjustment.toJSON(),
    req,
  });

  const populated = await OpeningBalance.findById(adjustment._id)
    .populate('branchId', 'branchName branchCode')
    .populate('createdBy', 'name email')
    .populate('approvedBy', 'name email');

  res.status(201).json({
    success: true,
    message: autoApprove
      ? 'Balance adjustment applied and audited'
      : 'Balance adjustment submitted for admin approval',
    data: populated,
  });
});

const approveBalanceAdjustment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const action = (req.body && req.body.action) || 'APPROVE';

  const adj = await OpeningBalance.findById(id);
  if (!adj) throw new AppError('Balance adjustment not found', 404, 'NOT_FOUND');
  if (adj.status !== 'PENDING') {
    throw new AppError(`Adjustment already ${adj.status.toLowerCase()}`, 400, 'INVALID_STATUS');
  }

  const beforeState = { status: adj.status };
  if (action === 'REJECT') {
    adj.status = 'REJECTED';
    adj.rejectionReason = (req.body && req.body.reason) || 'Rejected by administrator';
  } else {
    adj.status = 'APPROVED';
    adj.approvedBy = req.user._id;
    adj.approvedAt = new Date();
  }
  await adj.save();

  await recordAudit({
    action: action === 'REJECT' ? 'BALANCE_ADJUSTMENT_REJECTED' : 'BALANCE_ADJUSTMENT_APPROVED',
    entityType: 'OPENING_BALANCE',
    entityId: adj._id,
    branchId: adj.branchId,
    beforeState,
    afterState: adj.toJSON(),
    req,
  });

  res.json({
    success: true,
    message: `Balance adjustment ${action === 'REJECT' ? 'rejected' : 'approved'}`,
    data: adj,
  });
});

module.exports = {
  getBalances,
  createBalanceAdjustment,
  approveBalanceAdjustment,
};
