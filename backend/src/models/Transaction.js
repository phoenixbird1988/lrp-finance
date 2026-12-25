const mongoose = require('mongoose');
const { fromPaise } = require('../utils/money');

const attachmentSchema = new mongoose.Schema(
  {
    originalName: { type: String, default: '' },
    filename: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    size: { type: Number, default: 0 },
    url: { type: String, default: '' },
  },
  { _id: false }
);

const transactionSchema = new mongoose.Schema(
  {
    transactionNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
      index: true,
    },
    businessDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    transactionDate: {
      type: Date,
      required: true,
      index: true,
    },
    financialYear: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}$/,
      index: true,
    },
    transactionType: {
      type: String,
      enum: ['CREDIT', 'DEBIT'],
      required: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TransactionCategory',
      required: true,
    },
    categoryName: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    amountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v) => Number.isInteger(v) && v > 0,
        message: 'Transaction amount must be a positive integer in paise',
      },
    },
    paymentMode: {
      type: String,
      required: true,
      trim: true,
    },
    paymentModeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentMode',
      default: null,
    },
    balanceBucket: {
      type: String,
      enum: ['CASH', 'BANK', 'UPI'],
      required: true,
      default: 'CASH',
      index: true,
    },
    referenceNumber: {
      type: String,
      trim: true,
      default: '',
      maxlength: 100,
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    attachment: {
      type: attachmentSchema,
      default: null,
    },
    status: {
      type: String,
      enum: ['POSTED', 'PENDING_APPROVAL', 'REVERSED', 'REVERSAL_ENTRY', 'REJECTED'],
      default: 'POSTED',
      index: true,
    },
    isReversal: { type: Boolean, default: false },
    reversalOf: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', default: null },
    reversedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reversedAt: { type: Date, default: null },
    reversalReason: { type: String, trim: true, default: '', maxlength: 500 },
    reversalTransactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', default: null },
    idempotencyKey: { type: String, trim: true, default: undefined },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        ret.amount = fromPaise(ret.amountPaise);
        delete ret.__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

// Required compound indexes for financial reporting & access patterns
transactionSchema.index({ branchId: 1, businessDate: 1 });
transactionSchema.index({ branchId: 1, transactionType: 1 });
transactionSchema.index({ branchId: 1, status: 1 });
transactionSchema.index({ branchId: 1, businessDate: 1, status: 1 });
transactionSchema.index({ branchId: 1, financialYear: 1, status: 1 });
transactionSchema.index(
  { branchId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);
transactionSchema.index({ transactionDate: -1, createdAt: -1 });

module.exports = mongoose.model('Transaction', transactionSchema);
