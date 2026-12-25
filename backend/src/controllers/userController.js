const { User, Branch } = require('../models');
const { recordAudit } = require('../services/auditService');
const { asyncHandler } = require('../utils/helpers');
const AppError = require('../utils/AppError');

const listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role && ['ADMIN', 'BRANCH_MANAGER', 'STAFF'].includes(req.query.role.toUpperCase())) {
    filter.role = req.query.role.toUpperCase();
  }
  if (req.query.status && ['ACTIVE', 'INACTIVE'].includes(req.query.status.toUpperCase())) {
    filter.status = req.query.status.toUpperCase();
  }
  if (req.query.search) {
    const regex = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { mobileNumber: regex }];
  }

  const users = await User.find(filter)
    .populate('assignedBranches', 'branchName branchCode status')
    .sort({ createdAt: -1 });

  res.json({ success: true, data: users });
});

const getUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).populate('assignedBranches', 'branchName branchCode status');
  if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  res.json({ success: true, data: user });
});

const createUser = asyncHandler(async (req, res) => {
  const data = req.body;
  const email = data.email.toLowerCase();

  const existing = await User.findOne({ email });
  if (existing) throw new AppError('A user with this email already exists', 409, 'DUPLICATE_EMAIL');

  if (data.assignedBranches && data.assignedBranches.length > 0) {
    const validCount = await Branch.countDocuments({ _id: { $in: data.assignedBranches } });
    if (validCount !== data.assignedBranches.length) {
      throw new AppError('One or more assigned branches do not exist', 400, 'INVALID_BRANCH');
    }
  }

  const passwordHash = await User.hashPassword(data.password);
  const defaultPerms = User.defaultPermissionsForRole(data.role);
  const permissions = { ...defaultPerms, ...(data.permissions || {}) };

  const user = await User.create({
    name: data.name,
    email,
    mobileNumber: data.mobileNumber || '',
    passwordHash,
    role: data.role,
    assignedBranches: data.role === 'ADMIN' ? [] : data.assignedBranches || [],
    permissions,
    status: data.status || 'ACTIVE',
    createdBy: req.user._id,
    updatedBy: req.user._id,
  });

  await recordAudit({
    action: 'USER_CREATED',
    entityType: 'USER',
    entityId: user._id,
    afterState: user.toJSON(),
    req,
  });

  const populated = await User.findById(user._id).populate('assignedBranches', 'branchName branchCode');
  res.status(201).json({
    success: true,
    message: 'User created successfully',
    data: populated,
  });
});

const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

  const beforeState = user.toJSON();
  const data = req.body;

  if (data.email && data.email.toLowerCase() !== user.email) {
    const dup = await User.findOne({ email: data.email.toLowerCase(), _id: { $ne: user._id } });
    if (dup) throw new AppError('Email already in use', 409, 'DUPLICATE_EMAIL');
    user.email = data.email.toLowerCase();
  }
  if (data.name !== undefined) user.name = data.name;
  if (data.mobileNumber !== undefined) user.mobileNumber = data.mobileNumber;
  if (data.role !== undefined) user.role = data.role;
  if (data.assignedBranches !== undefined) {
    if (data.assignedBranches.length > 0) {
      const validCount = await Branch.countDocuments({ _id: { $in: data.assignedBranches } });
      if (validCount !== data.assignedBranches.length) {
        throw new AppError('One or more assigned branches do not exist', 400, 'INVALID_BRANCH');
      }
    }
    user.assignedBranches = user.role === 'ADMIN' ? [] : data.assignedBranches;
  }
  if (data.permissions) {
    user.permissions = { ...(user.permissions.toObject ? user.permissions.toObject() : user.permissions), ...data.permissions };
  }
  user.updatedBy = req.user._id;
  await user.save();

  await recordAudit({
    action: 'USER_UPDATED',
    entityType: 'USER',
    entityId: user._id,
    beforeState,
    afterState: user.toJSON(),
    req,
  });

  const populated = await User.findById(user._id).populate('assignedBranches', 'branchName branchCode');
  res.json({
    success: true,
    message: 'User updated successfully',
    data: populated,
  });
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (String(id) === String(req.user._id) && status === 'INACTIVE') {
    throw new AppError('You cannot deactivate your own account', 400, 'SELF_DEACTIVATE');
  }

  const user = await User.findById(id);
  if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

  const beforeState = { status: user.status };
  user.status = status;
  user.updatedBy = req.user._id;
  if (status === 'INACTIVE') {
    user.refreshTokens = [];
  }
  await user.save();

  await recordAudit({
    action: status === 'ACTIVE' ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
    entityType: 'USER',
    entityId: user._id,
    beforeState,
    afterState: { status },
    req,
  });

  res.json({
    success: true,
    message: `User ${status === 'ACTIVE' ? 'activated' : 'deactivated'} successfully`,
    data: user,
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { newPassword } = req.body;

  const user = await User.findById(id);
  if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

  user.passwordHash = await User.hashPassword(newPassword);
  user.refreshTokens = [];
  user.updatedBy = req.user._id;
  await user.save();

  await recordAudit({
    action: 'USER_PASSWORD_RESET',
    entityType: 'USER',
    entityId: user._id,
    req,
  });

  res.json({
    success: true,
    message: 'Password reset successfully',
  });
});

module.exports = {
  listUsers,
  getUser,
  createUser,
  updateUser,
  updateUserStatus,
  resetPassword,
};
