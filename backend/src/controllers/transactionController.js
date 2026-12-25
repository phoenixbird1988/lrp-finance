const mongoose = require('mongoose');
const {
  Transaction,
  Branch,
  TransactionCategory,
  PaymentMode,
  DailyClosing,
  AuditLog,
} = require('../models');
const { withTransaction } = require('../config/db');
const { generateTransactionNumber } = require('../services/sequenceService');
const { recordAudit } = require('../services/auditService');
const { getSettings } = require('../services/settingsService');
const { toPaise } = require('../utils/money');
const {
  getTodayIST,
  toBusinessDateIST,
  businessDateToUTCStart,
  getFinancialYear,
} = require('../utils/dateUtils');
const { asyncHandler } = require('../utils/helpers');
const { resolveAuthorizedBranchIds, assertBranchAccess } = require('../middleware/auth');
const AppError = require('../utils/AppError');

async function ensureDayNotLocked(branchId, businessDate, settings, session = null) {
  if (!settings.enforceDayClosingLock) return;
  const query = DailyClosing.findOne({
    branchId,
    closingDate: businessDate,
    status: { $in: ['SUBMITTED', 'APPROVED'] },
  });
  if (session) query.session(session);
  const existing = await query;
  if (existing) {
    throw new AppError(
      `Account for ${businessDate} is ${existing.status.toLowerCase()} and locked. Request authorized reopen to modify.`,
      423,
      'DAY_LOCKED'
    );
  }
}

async function resolvePaymentMode(modeName, session = null) {
  const regex = new RegExp(`^${String(modeName).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  const query = PaymentMode.findOne({ name: regex, status: 'ACTIVE' });
  if (session) query.session(session);
  const modeDoc = await query;
  if (modeDoc) {
    return {
      paymentMode: modeDoc.name,
      paymentModeId: modeDoc._id,
      balanceBucket: modeDoc.bucket,
    };
  }
  const fallbackBucket =
    /cash/i.test(modeName) ? 'CASH' : /upi/i.test(modeName) ? 'UPI' : 'BANK';
  return {
    paymentMode: String(modeName).trim(),
    paymentModeId: null,
    balanceBucket: fallbackBucket,
  };
}

const listTransactions = asyncHandler(async (req, res) => {
  const { branchIds } = await resolveAuthorizedBranchIds(req.user, req.query.branchId);
  if (branchIds.length === 0) {
    return res.json({
      success: true,
      data: { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } },
    });
  }

  const filter = { branchId: { $in: branchIds } };

  if (req.query.type && ['CREDIT', 'DEBIT'].includes(req.query.type.toUpperCase())) {
    filter.transactionType = req.query.type.toUpperCase();
  }
  if (req.query.status && ['POSTED', 'PENDING_APPROVAL', 'REVERSED', 'REVERSAL_ENTRY', 'REJECTED'].includes(req.query.status.toUpperCase())) {
    filter.status = req.query.status.toUpperCase();
  }
  if (req.query.categoryId && mongoose.Types.ObjectId.isValid(req.query.categoryId)) {
    filter.categoryId = new mongoose.Types.ObjectId(req.query.categoryId);
  }
  if (req.query.paymentMode && req.query.paymentMode !== 'ALL') {
    filter.paymentMode = req.query.paymentMode;
  }
  if (req.query.date) {
    filter.businessDate = toBusinessDateIST(req.query.date);
  } else if (req.query.startDate || req.query.endDate) {
    filter.businessDate = {};
    if (req.query.startDate) filter.businessDate.$gte = toBusinessDateIST(req.query.startDate);
    if (req.query.endDate) filter.businessDate.$lte = toBusinessDateIST(req.query.endDate);
  }
  if (req.query.search) {
    const regex = new RegExp(String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { transactionNumber: regex },
      { description: regex },
      { referenceNumber: regex },
      { categoryName: regex },
    ];
  }

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const sortFieldMap = {
    date: 'businessDate',
    transactionDate: 'businessDate',
    amount: 'amountPaise',
    createdAt: 'createdAt',
    transactionNumber: 'transactionNumber',
  };
  const sortField = sortFieldMap[req.query.sortBy] || 'businessDate';
  const sortDir = req.query.sortOrder === 'asc' ? 1 : -1;
  const sort = { [sortField]: sortDir, createdAt: sortDir };

  const [items, total] = await Promise.all([
    Transaction.find(filter)
      .populate('branchId', 'branchName branchCode')
      .populate('categoryId', 'name type code')
      .populate('createdBy', 'name email role')
      .populate('reversedBy', 'name email')
      .populate('approvedBy', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    Transaction.countDocuments(filter),
  ]);

  return res.json({
    success: true,
    data: {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    },
  });
});

const getTransaction = asyncHandler(async (req, res) => {
  const tx = await Transaction.findById(req.params.id)
    .populate('branchId', 'branchName branchCode')
    .populate('categoryId', 'name type code')
    .populate('createdBy', 'name email role')
    .populate('updatedBy', 'name email role')
    .populate('approvedBy', 'name email role')
    .populate('reversedBy', 'name email role')
    .populate('reversalOf', 'transactionNumber businessDate transactionType amountPaise')
    .populate('reversalTransactionId', 'transactionNumber businessDate transactionType amountPaise');

  if (!tx) throw new AppError('Transaction not found', 404, 'TRANSACTION_NOT_FOUND');
  assertBranchAccess(req.user, tx.branchId._id || tx.branchId);

  const auditLogs = await AuditLog.find({ entityType: 'TRANSACTION', entityId: tx._id })
    .populate('performedBy', 'name email role')
    .sort({ createdAt: -1 });

  res.json({ success: true, data: { transaction: tx, auditLogs } });
});

const createTransaction = asyncHandler(async (req, res) => {
  const data = req.body;
  assertBranchAccess(req.user, data.branchId);

  const rawIdemKey =
    (req.headers['x-idempotency-key'] && String(req.headers['x-idempotency-key']).trim()) ||
    (data.idempotencyKey && String(data.idempotencyKey).trim()) ||
    '';
  const idempotencyKey = rawIdemKey ? rawIdemKey : undefined;

  // Check for duplicate submission before creating
  if (idempotencyKey) {
    const duplicate = await Transaction.findOne({ branchId: data.branchId, idempotencyKey });
    if (duplicate) {
      return res.status(200).json({
        success: true,
        duplicatePrevented: true,
        message: 'Duplicate submission prevented; returning existing transaction.',
        data: duplicate,
      });
    }
  }

  const amountPaise = toPaise(data.amount, { allowZero: false, fieldName: 'amount' });
  const businessDate = toBusinessDateIST(data.transactionDate || getTodayIST());
  const transactionDate = businessDateToUTCStart(businessDate);
  const financialYear = getFinancialYear(businessDate);

  const attachment = req.file
    ? {
        originalName: req.file.originalname,
        filename: req.file.filename,
        mimeType: req.file.mimetype,
        size: req.file.size,
        url: `/uploads/${req.file.filename}`,
      }
    : null;

  const created = await withTransaction(async (session) => {
    const settings = await getSettings(session);

    const branchQuery = Branch.findById(data.branchId);
    if (session) branchQuery.session(session);
    const branch = await branchQuery;
    if (!branch) throw new AppError('Branch not found', 404, 'BRANCH_NOT_FOUND');
    if (branch.status !== 'ACTIVE') {
      throw new AppError('Cannot post transactions to an inactive branch', 400, 'BRANCH_INACTIVE');
    }
    if (businessDate < branch.openingDate) {
      throw new AppError(
        `Transaction date cannot be before branch opening date (${branch.openingDate})`,
        400,
        'BEFORE_OPENING_DATE'
      );
    }

    await ensureDayNotLocked(branch._id, businessDate, settings, session);

    const catQuery = TransactionCategory.findById(data.categoryId);
    if (session) catQuery.session(session);
    const category = await catQuery;
    if (!category || category.status !== 'ACTIVE') {
      throw new AppError('Selected category is invalid or inactive', 400, 'INVALID_CATEGORY');
    }
    if (category.type !== data.transactionType) {
      throw new AppError(
        `Category "${category.name}" is for ${category.type} transactions, not ${data.transactionType}`,
        400,
        'CATEGORY_TYPE_MISMATCH'
      );
    }

    const modeInfo = await resolvePaymentMode(data.paymentMode, session);
    const transactionNumber = await generateTransactionNumber(
      settings.transactionPrefix,
      branch.branchCode,
      businessDate,
      session
    );

    // Optional high-value approval rule for non-admins/non-managers
    const needsApproval =
      settings.requireApprovalForHighValuePaise > 0 &&
      amountPaise >= settings.requireApprovalForHighValuePaise &&
      req.user.role === 'STAFF';

    const status = needsApproval ? 'PENDING_APPROVAL' : 'POSTED';

    const createOpts = session ? { session } : undefined;
    const docs = await Transaction.create(
      [
        {
          transactionNumber,
          branchId: branch._id,
          businessDate,
          transactionDate,
          financialYear,
          transactionType: data.transactionType,
          categoryId: category._id,
          categoryName: category.name,
          description: data.description,
          amountPaise,
          paymentMode: modeInfo.paymentMode,
          paymentModeId: modeInfo.paymentModeId,
          balanceBucket: modeInfo.balanceBucket,
          referenceNumber: data.referenceNumber || '',
          remarks: data.remarks || '',
          attachment,
          status,
          idempotencyKey,
          createdBy: req.user._id,
          approvedBy: status === 'POSTED' ? req.user._id : null,
          approvedAt: status === 'POSTED' ? new Date() : null,
          updatedBy: req.user._id,
        },
      ],
      createOpts
    );

    const tx = docs[0];

    await recordAudit(
      {
        action: 'TRANSACTION_CREATED',
        entityType: 'TRANSACTION',
        entityId: tx._id,
        branchId: branch._id,
        afterState: tx.toJSON(),
        metadata: { backdated: businessDate < getTodayIST() },
        req,
      },
      session
    );

    return tx;
  });

  const populated = await Transaction.findById(created._id)
    .populate('branchId', 'branchName branchCode')
    .populate('createdBy', 'name email role');

  return res.status(201).json({
    success: true,
    message:
      created.status === 'PENDING_APPROVAL'
        ? 'Transaction submitted for approval'
        : `${created.transactionType === 'CREDIT' ? 'Credit' : 'Debit'} transaction posted successfully`,
    data: populated,
  });
});

const updateTransaction = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const data = req.body;

  const updated = await withTransaction(async (session) => {
    const query = Transaction.findById(id);
    if (session) query.session(session);
    const tx = await query;

    if (!tx) throw new AppError('Transaction not found', 404, 'TRANSACTION_NOT_FOUND');
    assertBranchAccess(req.user, tx.branchId);

    if (tx.status === 'REVERSED' || tx.isReversal) {
      throw new AppError('Reversed transactions and reversal entries cannot be edited', 400, 'IMMUTABLE_TRANSACTION');
    }

    const settings = await getSettings(session);
    if (req.user.role === 'STAFF' && !settings.allowStaffEditBeforeClose) {
      throw new AppError('Staff are not permitted to edit transactions', 403, 'FORBIDDEN');
    }

    await ensureDayNotLocked(tx.branchId, tx.businessDate, settings, session);

    const beforeState = tx.toJSON();

    if (data.transactionDate) {
      const newDate = toBusinessDateIST(data.transactionDate);
      const branchQuery = Branch.findById(tx.branchId);
      if (session) branchQuery.session(session);
      const branch = await branchQuery;
      if (branch && newDate < branch.openingDate) {
        throw new AppError(
          `Transaction date cannot be before branch opening date (${branch.openingDate})`,
          400,
          'BEFORE_OPENING_DATE'
        );
      }
      await ensureDayNotLocked(tx.branchId, newDate, settings, session);
      tx.businessDate = newDate;
      tx.transactionDate = businessDateToUTCStart(newDate);
      tx.financialYear = getFinancialYear(newDate);
    }

    if (data.categoryId) {
      const catQuery = TransactionCategory.findById(data.categoryId);
      if (session) catQuery.session(session);
      const category = await catQuery;
      if (!category || category.status !== 'ACTIVE') {
        throw new AppError('Invalid or inactive category', 400, 'INVALID_CATEGORY');
      }
      if (category.type !== tx.transactionType) {
        throw new AppError(
          `Category type mismatch: expected ${tx.transactionType}`,
          400,
          'CATEGORY_TYPE_MISMATCH'
        );
      }
      tx.categoryId = category._id;
      tx.categoryName = category.name;
    }

    if (data.description !== undefined) tx.description = data.description;
    if (data.amount !== undefined) tx.amountPaise = toPaise(data.amount, { allowZero: false });
    if (data.paymentMode !== undefined) {
      const modeInfo = await resolvePaymentMode(data.paymentMode, session);
      tx.paymentMode = modeInfo.paymentMode;
      tx.paymentModeId = modeInfo.paymentModeId;
      tx.balanceBucket = modeInfo.balanceBucket;
    }
    if (data.referenceNumber !== undefined) tx.referenceNumber = data.referenceNumber;
    if (data.remarks !== undefined) tx.remarks = data.remarks;
    tx.updatedBy = req.user._id;

    await tx.save(session ? { session } : undefined);

    await recordAudit(
      {
        action: 'TRANSACTION_UPDATED',
        entityType: 'TRANSACTION',
        entityId: tx._id,
        branchId: tx.branchId,
        beforeState,
        afterState: tx.toJSON(),
        req,
      },
      session
    );

    return tx;
  });

  const populated = await Transaction.findById(updated._id)
    .populate('branchId', 'branchName branchCode')
    .populate('createdBy', 'name email role')
    .populate('updatedBy', 'name email role');

  res.json({
    success: true,
    message: 'Transaction updated successfully',
    data: populated,
  });
});

const approveTransaction = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const approved = await withTransaction(async (session) => {
    const query = Transaction.findById(id);
    if (session) query.session(session);
    const tx = await query;

    if (!tx) throw new AppError('Transaction not found', 404, 'TRANSACTION_NOT_FOUND');
    assertBranchAccess(req.user, tx.branchId);

    if (tx.status !== 'PENDING_APPROVAL') {
      throw new AppError(`Only pending transactions can be approved (current: ${tx.status})`, 400, 'INVALID_STATUS');
    }

    const beforeState = { status: tx.status };
    tx.status = 'POSTED';
    tx.approvedBy = req.user._id;
    tx.approvedAt = new Date();
    tx.updatedBy = req.user._id;
    await tx.save(session ? { session } : undefined);

    await recordAudit(
      {
        action: 'TRANSACTION_APPROVED',
        entityType: 'TRANSACTION',
        entityId: tx._id,
        branchId: tx.branchId,
        beforeState,
        afterState: { status: tx.status },
        req,
      },
      session
    );

    return tx;
  });

  res.json({
    success: true,
    message: 'Transaction approved and posted',
    data: approved,
  });
});

const reverseTransaction = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;

  const result = await withTransaction(async (session) => {
    const query = Transaction.findById(id);
    if (session) query.session(session);
    const original = await query;

    if (!original) throw new AppError('Transaction not found', 404, 'TRANSACTION_NOT_FOUND');
    assertBranchAccess(req.user, original.branchId);

    if (original.isReversal) {
      throw new AppError('Cannot reverse a reversal record', 400, 'CANNOT_REVERSE_REVERSAL');
    }
    if (original.status === 'REVERSED') {
      throw new AppError('Transaction has already been reversed', 409, 'ALREADY_REVERSED');
    }
    if (original.status !== 'POSTED') {
      throw new AppError('Only posted transactions can be reversed', 400, 'INVALID_STATUS');
    }

    const settings = await getSettings(session);
    await ensureDayNotLocked(original.branchId, original.businessDate, settings, session);

    const branchQuery = Branch.findById(original.branchId);
    if (session) branchQuery.session(session);
    const branch = await branchQuery;

    // Atomic conditional update to prevent concurrent double-reversal
    const updatedOriginal = await Transaction.findOneAndUpdate(
      { _id: original._id, status: 'POSTED' },
      {
        $set: {
          status: 'REVERSED',
          reversedBy: req.user._id,
          reversedAt: new Date(),
          reversalReason: reason,
          updatedBy: req.user._id,
        },
      },
      { new: true, ...(session ? { session } : {}) }
    );

    if (!updatedOriginal) {
      throw new AppError('Transaction was already reversed concurrently', 409, 'ALREADY_REVERSED');
    }

    const revNumber = await generateTransactionNumber(
      'REV',
      branch ? branch.branchCode : 'BR',
      original.businessDate,
      session
    );

    const oppositeType = original.transactionType === 'CREDIT' ? 'DEBIT' : 'CREDIT';
    const createOpts = session ? { session } : undefined;
    const revDocs = await Transaction.create(
      [
        {
          transactionNumber: revNumber,
          branchId: original.branchId,
          businessDate: original.businessDate,
          transactionDate: original.transactionDate,
          financialYear: original.financialYear,
          transactionType: oppositeType,
          categoryId: original.categoryId,
          categoryName: original.categoryName,
          description: `REVERSAL of ${original.transactionNumber}: ${original.description}`.slice(0, 300),
          amountPaise: original.amountPaise,
          paymentMode: original.paymentMode,
          paymentModeId: original.paymentModeId,
          balanceBucket: original.balanceBucket,
          referenceNumber: original.transactionNumber,
          remarks: `Reason: ${reason}`,
          status: 'REVERSAL_ENTRY',
          isReversal: true,
          reversalOf: original._id,
          createdBy: req.user._id,
          approvedBy: req.user._id,
          approvedAt: new Date(),
          updatedBy: req.user._id,
        },
      ],
      createOpts
    );

    const reversalEntry = revDocs[0];
    updatedOriginal.reversalTransactionId = reversalEntry._id;
    await updatedOriginal.save(session ? { session } : undefined);

    await recordAudit(
      {
        action: 'TRANSACTION_REVERSED',
        entityType: 'TRANSACTION',
        entityId: updatedOriginal._id,
        branchId: original.branchId,
        beforeState: { status: 'POSTED', amountPaise: original.amountPaise },
        afterState: {
          status: 'REVERSED',
          reversalTransactionNumber: revNumber,
          reason,
        },
        req,
      },
      session
    );

    return { original: updatedOriginal, reversalEntry };
  });

  res.json({
    success: true,
    message: 'Transaction reversed successfully with audit record',
    data: result,
  });
});

const getTransactionAudit = asyncHandler(async (req, res) => {
  const tx = await Transaction.findById(req.params.id);
  if (!tx) throw new AppError('Transaction not found', 404, 'TRANSACTION_NOT_FOUND');
  assertBranchAccess(req.user, tx.branchId);

  const logs = await AuditLog.find({ entityType: 'TRANSACTION', entityId: tx._id })
    .populate('performedBy', 'name email role')
    .sort({ createdAt: -1 });

  res.json({ success: true, data: logs });
});

module.exports = {
  listTransactions,
  getTransaction,
  createTransaction,
  updateTransaction,
  approveTransaction,
  reverseTransaction,
  getTransactionAudit,
};
