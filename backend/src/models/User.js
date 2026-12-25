const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const loginHistorySchema = new mongoose.Schema(
  {
    loggedInAt: { type: Date, default: Date.now },
    ipAddress: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  { _id: false }
);

const refreshTokenSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
    userAgent: { type: String, default: '' },
    ipAddress: { type: String, default: '' },
  },
  { _id: false }
);

const permissionsSchema = new mongoose.Schema(
  {
    canApproveTransactions: { type: Boolean, default: false },
    canReverseTransactions: { type: Boolean, default: false },
    canCloseDay: { type: Boolean, default: false },
    canReopenDay: { type: Boolean, default: false },
    canViewReports: { type: Boolean, default: true },
    canExportReports: { type: Boolean, default: true },
    canAdjustBalances: { type: Boolean, default: false },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    mobileNumber: { type: String, trim: true, default: '' },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['ADMIN', 'BRANCH_MANAGER', 'STAFF'],
      required: true,
      default: 'STAFF',
      index: true,
    },
    assignedBranches: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Branch' }],
    permissions: { type: permissionsSchema, default: () => ({}) },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE', index: true },
    lastLoginAt: { type: Date, default: null },
    loginHistory: { type: [loginHistorySchema], default: [] },
    refreshTokens: { type: [refreshTokenSchema], default: [], select: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.refreshTokens;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.methods.comparePassword = async function comparePassword(plainPassword) {
  return bcrypt.compare(plainPassword, this.passwordHash);
};

userSchema.statics.hashPassword = async function hashPassword(plainPassword) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(plainPassword, salt);
};

userSchema.statics.defaultPermissionsForRole = function defaultPermissionsForRole(role) {
  if (role === 'ADMIN') {
    return {
      canApproveTransactions: true,
      canReverseTransactions: true,
      canCloseDay: true,
      canReopenDay: true,
      canViewReports: true,
      canExportReports: true,
      canAdjustBalances: true,
    };
  }
  if (role === 'BRANCH_MANAGER') {
    return {
      canApproveTransactions: true,
      canReverseTransactions: true,
      canCloseDay: true,
      canReopenDay: false,
      canViewReports: true,
      canExportReports: true,
      canAdjustBalances: false,
    };
  }
  return {
    canApproveTransactions: false,
    canReverseTransactions: false,
    canCloseDay: false,
    canReopenDay: false,
    canViewReports: true,
    canExportReports: false,
    canAdjustBalances: false,
  };
};

module.exports = mongoose.model('User', userSchema);
