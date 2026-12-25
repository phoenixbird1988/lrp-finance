const { AuditLog } = require('../models');
const { getSettings } = require('../services/settingsService');
const { recordAudit } = require('../services/auditService');
const { toPaise, fromPaise } = require('../utils/money');
const { asyncHandler } = require('../utils/helpers');

const fetchSettings = asyncHandler(async (_req, res) => {
  const settings = await getSettings();
  res.json({
    success: true,
    data: {
      ...settings.toJSON(),
      requireApprovalForHighValue: fromPaise(settings.requireApprovalForHighValuePaise),
    },
  });
});

const updateSettings = asyncHandler(async (req, res) => {
  const settings = await getSettings();
  const beforeState = settings.toJSON();
  const data = req.body;

  if (data.companyName !== undefined) settings.companyName = data.companyName;
  if (data.companyAddress !== undefined) settings.companyAddress = data.companyAddress;
  if (data.contactEmail !== undefined) settings.contactEmail = data.contactEmail;
  if (data.contactPhone !== undefined) settings.contactPhone = data.contactPhone;
  if (data.gstNumber !== undefined) settings.gstNumber = data.gstNumber;
  if (data.transactionPrefix !== undefined) settings.transactionPrefix = data.transactionPrefix.toUpperCase();
  if (data.allowStaffReports !== undefined) settings.allowStaffReports = data.allowStaffReports;
  if (data.allowStaffEditBeforeClose !== undefined) settings.allowStaffEditBeforeClose = data.allowStaffEditBeforeClose;
  if (data.requireApprovalForReversal !== undefined) settings.requireApprovalForReversal = data.requireApprovalForReversal;
  if (data.requireApprovalForHighValue !== undefined) {
    settings.requireApprovalForHighValuePaise = toPaise(data.requireApprovalForHighValue, { allowZero: true });
  }
  if (data.enforceDayClosingLock !== undefined) settings.enforceDayClosingLock = data.enforceDayClosingLock;
  settings.updatedBy = req.user._id;
  await settings.save();

  await recordAudit({
    action: 'SETTINGS_UPDATED',
    entityType: 'SETTINGS',
    entityId: settings._id,
    beforeState,
    afterState: settings.toJSON(),
    req,
  });

  res.json({
    success: true,
    message: 'Settings updated successfully',
    data: {
      ...settings.toJSON(),
      requireApprovalForHighValue: fromPaise(settings.requireApprovalForHighValuePaise),
    },
  });
});

const listAuditLogs = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.entityType && req.query.entityType !== 'ALL') {
    filter.entityType = req.query.entityType.toUpperCase();
  }
  if (req.query.branchId && req.query.branchId !== 'ALL') {
    filter.branchId = req.query.branchId;
  }
  if (req.query.action) {
    const regex = new RegExp(String(req.query.action).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.action = regex;
  }

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 30));
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('performedBy', 'name email role')
      .populate('branchId', 'branchName branchCode')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    AuditLog.countDocuments(filter),
  ]);

  res.json({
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

module.exports = {
  fetchSettings,
  updateSettings,
  listAuditLogs,
};
