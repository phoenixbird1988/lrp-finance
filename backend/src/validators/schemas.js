const { z } = require('zod');
const mongoose = require('mongoose');

const objectIdSchema = z
  .string()
  .trim()
  .refine((v) => mongoose.Types.ObjectId.isValid(v), { message: 'Invalid ObjectId' });

const dateStrSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

const moneyInputSchema = z.union([z.number(), z.string()]).refine(
  (val) => {
    const str = String(val).trim().replace(/,/g, '');
    return /^-?\d+(\.\d{1,2})?$/.test(str);
  },
  { message: 'Must be a valid amount with up to 2 decimal places' }
);

const positiveMoneySchema = z.union([z.number(), z.string()]).refine(
  (val) => {
    const str = String(val).trim().replace(/,/g, '');
    return /^\d+(\.\d{1,2})?$/.test(str) && parseFloat(str) > 0;
  },
  { message: 'Amount must be greater than zero with up to 2 decimal places' }
);

const nonNegativeMoneySchema = z.union([z.number(), z.string()]).refine(
  (val) => {
    const str = String(val).trim().replace(/,/g, '');
    return /^\d+(\.\d{1,2})?$/.test(str) && parseFloat(str) >= 0;
  },
  { message: 'Amount must be zero or positive with up to 2 decimal places' }
);

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const createBranchSchema = z.object({
  branchName: z.string().trim().min(2).max(150),
  branchCode: z.string().trim().min(2).max(20),
  address: z.string().trim().max(500).optional().default(''),
  contactNumber: z.string().trim().max(30).optional().default(''),
  branchManager: z.union([objectIdSchema, z.literal(''), z.null()]).optional(),
  openingDate: dateStrSchema,
  initialOpeningBalance: nonNegativeMoneySchema.optional().default(0),
  openingCash: nonNegativeMoneySchema.optional(),
  openingBank: nonNegativeMoneySchema.optional(),
  openingUpi: nonNegativeMoneySchema.optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
});

const updateBranchSchema = z.object({
  branchName: z.string().trim().min(2).max(150).optional(),
  branchCode: z.string().trim().min(2).max(20).optional(),
  address: z.string().trim().max(500).optional(),
  contactNumber: z.string().trim().max(30).optional(),
  branchManager: z.union([objectIdSchema, z.literal(''), z.null()]).optional(),
});

const statusUpdateSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE']),
});

const createTransactionSchema = z.object({
  branchId: objectIdSchema,
  transactionDate: dateStrSchema.optional(),
  transactionType: z.enum(['CREDIT', 'DEBIT']),
  categoryId: objectIdSchema,
  description: z.string().trim().min(2).max(300),
  amount: positiveMoneySchema,
  paymentMode: z.string().trim().min(1).max(60),
  referenceNumber: z.string().trim().max(100).optional().default(''),
  remarks: z.string().trim().max(500).optional().default(''),
  idempotencyKey: z.string().trim().max(120).optional(),
});

const updateTransactionSchema = z.object({
  transactionDate: dateStrSchema.optional(),
  categoryId: objectIdSchema.optional(),
  description: z.string().trim().min(2).max(300).optional(),
  amount: positiveMoneySchema.optional(),
  paymentMode: z.string().trim().min(1).max(60).optional(),
  referenceNumber: z.string().trim().max(100).optional(),
  remarks: z.string().trim().max(500).optional(),
});

const reverseTransactionSchema = z.object({
  reason: z.string().trim().min(3, 'Reversal reason is required (min 3 characters)').max(500),
});

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  mobileNumber: z.string().trim().max(20).optional().default(''),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  role: z.enum(['ADMIN', 'BRANCH_MANAGER', 'STAFF']),
  assignedBranches: z.array(objectIdSchema).optional().default([]),
  permissions: z
    .object({
      canApproveTransactions: z.boolean().optional(),
      canReverseTransactions: z.boolean().optional(),
      canCloseDay: z.boolean().optional(),
      canReopenDay: z.boolean().optional(),
      canViewReports: z.boolean().optional(),
      canExportReports: z.boolean().optional(),
      canAdjustBalances: z.boolean().optional(),
    })
    .optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().optional(),
  mobileNumber: z.string().trim().max(20).optional(),
  role: z.enum(['ADMIN', 'BRANCH_MANAGER', 'STAFF']).optional(),
  assignedBranches: z.array(objectIdSchema).optional(),
  permissions: z
    .object({
      canApproveTransactions: z.boolean().optional(),
      canReverseTransactions: z.boolean().optional(),
      canCloseDay: z.boolean().optional(),
      canReopenDay: z.boolean().optional(),
      canViewReports: z.boolean().optional(),
      canExportReports: z.boolean().optional(),
      canAdjustBalances: z.boolean().optional(),
    })
    .optional(),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(2).max(50).optional(),
  type: z.enum(['CREDIT', 'DEBIT']),
  description: z.string().trim().max(300).optional().default(''),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
});

const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(300).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

const createPaymentModeSchema = z.object({
  name: z.string().trim().min(2).max(60),
  code: z.string().trim().min(2).max(30).optional(),
  bucket: z.enum(['CASH', 'BANK', 'UPI']),
  description: z.string().trim().max(250).optional().default(''),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
});

const updatePaymentModeSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  bucket: z.enum(['CASH', 'BANK', 'UPI']).optional(),
  description: z.string().trim().max(250).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

const balanceAdjustmentSchema = z.object({
  branchId: objectIdSchema,
  effectiveDate: dateStrSchema,
  cashAmount: moneyInputSchema.optional().default(0),
  bankAmount: moneyInputSchema.optional().default(0),
  upiAmount: moneyInputSchema.optional().default(0),
  reason: z.string().trim().min(3).max(500),
});

const dayClosingSubmitSchema = z.object({
  branchId: objectIdSchema,
  closingDate: dateStrSchema,
  physicalCash: nonNegativeMoneySchema,
  notes: z.string().trim().max(1000).optional().default(''),
});

const dayClosingReopenSchema = z.object({
  reason: z.string().trim().min(3, 'Reopen reason is required').max(500),
});

const settingsUpdateSchema = z.object({
  companyName: z.string().trim().min(2).max(150).optional(),
  companyAddress: z.string().trim().max(500).optional(),
  contactEmail: z.string().trim().email().optional(),
  contactPhone: z.string().trim().max(30).optional(),
  gstNumber: z.string().trim().max(30).optional(),
  transactionPrefix: z.string().trim().min(2).max(10).optional(),
  allowStaffReports: z.boolean().optional(),
  allowStaffEditBeforeClose: z.boolean().optional(),
  requireApprovalForReversal: z.boolean().optional(),
  requireApprovalForHighValue: nonNegativeMoneySchema.optional(),
  enforceDayClosingLock: z.boolean().optional(),
});

function validateBody(schema) {
  return (req, _res, next) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = {
  validateBody,
  loginSchema,
  createBranchSchema,
  updateBranchSchema,
  statusUpdateSchema,
  createTransactionSchema,
  updateTransactionSchema,
  reverseTransactionSchema,
  createUserSchema,
  updateUserSchema,
  resetPasswordSchema,
  createCategorySchema,
  updateCategorySchema,
  createPaymentModeSchema,
  updatePaymentModeSchema,
  balanceAdjustmentSchema,
  dayClosingSubmitSchema,
  dayClosingReopenSchema,
  settingsUpdateSchema,
};
