const { Branch, OpeningBalance, User } = require('../models');
const { withTransaction } = require('../config/db');
const { recordAudit } = require('../services/auditService');
const { getPeriodBalanceSummary } = require('../services/balanceService');
const { toPaise } = require('../utils/money');
const { getTodayIST, toBusinessDateIST } = require('../utils/dateUtils');
const { asyncHandler } = require('../utils/helpers');
const { assertBranchAccess } = require('../middleware/auth');
const AppError = require('../utils/AppError');

const listBranches = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role !== 'ADMIN') {
    filter._id = { $in: req.user.assignedBranches || [] };
  }
  if (req.query.status && ['ACTIVE', 'INACTIVE'].includes(req.query.status.toUpperCase())) {
    filter.status = req.query.status.toUpperCase();
  }
  if (req.query.search) {
    const regex = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ branchName: regex }, { branchCode: regex }, { address: regex }];
  }

  const branches = await Branch.find(filter)
    .populate('branchManager', 'name email mobileNumber role')
    .sort({ branchCode: 1 });

  const today = getTodayIST();
  const withBalances = await Promise.all(
    branches.map(async (branch) => {
      const summary = await getPeriodBalanceSummary([branch._id], today, today);
      return {
        ...branch.toJSON(),
        currentBalance: summary.closingBalance,
        currentBalancePaise: summary.closingBalancePaise,
        modeBalancesRupees: summary.modeBalancesRupees,
        todayCredit: summary.totalCredit,
        todayDebit: summary.totalDebit,
      };
    })
  );

  res.json({ success: true, data: withBalances });
});

const getBranch = asyncHandler(async (req, res) => {
  const { id } = req.params;
  assertBranchAccess(req.user, id);

  const branch = await Branch.findById(id).populate('branchManager', 'name email mobileNumber role');
  if (!branch) throw new AppError('Branch not found', 404, 'BRANCH_NOT_FOUND');

  const today = getTodayIST();
  const balance = await getPeriodBalanceSummary([branch._id], today, today);

  res.json({
    success: true,
    data: {
      ...branch.toJSON(),
      balanceSummary: balance,
    },
  });
});

const createBranch = asyncHandler(async (req, res) => {
  const data = req.body;
  const openingDate = toBusinessDateIST(data.openingDate);

  const hasSplit =
    data.openingCash !== undefined || data.openingBank !== undefined || data.openingUpi !== undefined;

  let cashPaise = 0;
  let bankPaise = 0;
  let upiPaise = 0;
  let totalPaise = 0;

  if (hasSplit) {
    cashPaise = data.openingCash !== undefined ? toPaise(data.openingCash, { fieldName: 'openingCash' }) : 0;
    bankPaise = data.openingBank !== undefined ? toPaise(data.openingBank, { fieldName: 'openingBank' }) : 0;
    upiPaise = data.openingUpi !== undefined ? toPaise(data.openingUpi, { fieldName: 'openingUpi' }) : 0;
    totalPaise = cashPaise + bankPaise + upiPaise;
  } else {
    totalPaise = toPaise(data.initialOpeningBalance || 0, { fieldName: 'initialOpeningBalance' });
    cashPaise = totalPaise;
  }

  let branchManagerId = data.branchManager || null;
  if (branchManagerId === '') branchManagerId = null;
  if (branchManagerId) {
    const manager = await User.findById(branchManagerId);
    if (!manager) throw new AppError('Assigned branch manager not found', 404, 'USER_NOT_FOUND');
  }

  const branch = await withTransaction(async (session) => {
    const createOpts = session ? { session } : undefined;
    const docs = await Branch.create(
      [
        {
          branchName: data.branchName,
          branchCode: data.branchCode.toUpperCase(),
          address: data.address || '',
          contactNumber: data.contactNumber || '',
          branchManager: branchManagerId,
          openingDate,
          initialOpeningBalancePaise: totalPaise,
          openingBalancesByMode: { cashPaise, bankPaise, upiPaise },
          status: data.status || 'ACTIVE',
          createdBy: req.user._id,
          updatedBy: req.user._id,
        },
      ],
      createOpts
    );
    const created = docs[0];

    await OpeningBalance.create(
      [
        {
          branchId: created._id,
          effectiveDate: openingDate,
          entryType: 'INITIAL',
          cashPaise,
          bankPaise,
          upiPaise,
          totalPaise,
          reason: `Initial opening balance for branch ${created.branchCode}`,
          status: 'APPROVED',
          createdBy: req.user._id,
          approvedBy: req.user._id,
          approvedAt: new Date(),
        },
      ],
      createOpts
    );

    if (branchManagerId) {
      await User.findByIdAndUpdate(
        branchManagerId,
        { $addToSet: { assignedBranches: created._id } },
        session ? { session } : {}
      );
    }

    await recordAudit(
      {
        action: 'BRANCH_CREATED',
        entityType: 'BRANCH',
        entityId: created._id,
        branchId: created._id,
        afterState: created.toJSON(),
        req,
      },
      session
    );

    return created;
  });

  const populated = await Branch.findById(branch._id).populate('branchManager', 'name email mobileNumber');
  res.status(201).json({
    success: true,
    message: 'Branch created successfully',
    data: populated,
  });
});

const updateBranch = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const branch = await Branch.findById(id);
  if (!branch) throw new AppError('Branch not found', 404, 'BRANCH_NOT_FOUND');

  const beforeState = branch.toJSON();
  const data = req.body;

  if (data.branchName !== undefined) branch.branchName = data.branchName;
  if (data.branchCode !== undefined) branch.branchCode = data.branchCode.toUpperCase();
  if (data.address !== undefined) branch.address = data.address;
  if (data.contactNumber !== undefined) branch.contactNumber = data.contactNumber;
  if (data.branchManager !== undefined) {
    const managerId = data.branchManager === '' ? null : data.branchManager;
    if (managerId) {
      const manager = await User.findById(managerId);
      if (!manager) throw new AppError('Branch manager not found', 404, 'USER_NOT_FOUND');
      await User.findByIdAndUpdate(managerId, { $addToSet: { assignedBranches: branch._id } });
    }
    branch.branchManager = managerId;
  }
  branch.updatedBy = req.user._id;
  await branch.save();

  await recordAudit({
    action: 'BRANCH_UPDATED',
    entityType: 'BRANCH',
    entityId: branch._id,
    branchId: branch._id,
    beforeState,
    afterState: branch.toJSON(),
    req,
  });

  const populated = await Branch.findById(branch._id).populate('branchManager', 'name email mobileNumber');
  res.json({
    success: true,
    message: 'Branch updated successfully',
    data: populated,
  });
});

const updateBranchStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const branch = await Branch.findById(id);
  if (!branch) throw new AppError('Branch not found', 404, 'BRANCH_NOT_FOUND');

  const beforeState = { status: branch.status };
  branch.status = status;
  branch.updatedBy = req.user._id;
  await branch.save();

  await recordAudit({
    action: status === 'ACTIVE' ? 'BRANCH_ACTIVATED' : 'BRANCH_DEACTIVATED',
    entityType: 'BRANCH',
    entityId: branch._id,
    branchId: branch._id,
    beforeState,
    afterState: { status: branch.status },
    req,
  });

  res.json({
    success: true,
    message: `Branch ${status === 'ACTIVE' ? 'activated' : 'deactivated'} successfully`,
    data: branch,
  });
});

module.exports = {
  listBranches,
  getBranch,
  createBranch,
  updateBranch,
  updateBranchStatus,
};
