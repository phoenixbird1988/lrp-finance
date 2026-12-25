const mongoose = require('mongoose');
const { fromPaise } = require('../utils/money');

const modeSummarySchema = new mongoose.Schema(
  {
    openingPaise: { type: Number, default: 0, validate: Number.isInteger },
    creditPaise: { type: Number, default: 0, validate: Number.isInteger },
    debitPaise: { type: Number, default: 0, validate: Number.isInteger },
    adjustmentPaise: { type: Number, default: 0, validate: Number.isInteger },
    closingPaise: { type: Number, default: 0, validate: Number.isInteger },
  },
  { _id: false }
);

const dailyClosingSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    closingDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/, index: true },
    openingBalancePaise: { type: Number, required: true, validate: Number.isInteger },
    totalCreditPaise: { type: Number, required: true, validate: Number.isInteger },
    totalDebitPaise: { type: Number, required: true, validate: Number.isInteger },
    totalAdjustmentPaise: { type: Number, default: 0, validate: Number.isInteger },
    closingBalancePaise: { type: Number, required: true, validate: Number.isInteger },
    transactionCount: { type: Number, default: 0 },
    modeBalances: {
      cash: { type: modeSummarySchema, default: () => ({}) },
      bank: { type: modeSummarySchema, default: () => ({}) },
      upi: { type: modeSummarySchema, default: () => ({}) },
    },
    expectedCashPaise: { type: Number, required: true, validate: Number.isInteger },
    physicalCashPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v) => Number.isInteger(v) && v >= 0,
        message: 'Physical cash must be a non-negative integer in paise',
      },
    },
    cashDifferencePaise: { type: Number, required: true, validate: Number.isInteger },
    notes: { type: String, trim: true, default: '', maxlength: 1000 },
    status: { type: String, enum: ['SUBMITTED', 'APPROVED', 'REOPENED'], default: 'SUBMITTED', index: true },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    submittedAt: { type: Date, default: Date.now },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    reopenedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reopenedAt: { type: Date, default: null },
    reopenReason: { type: String, trim: true, default: '', maxlength: 500 },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        ret.openingBalance = fromPaise(ret.openingBalancePaise);
        ret.totalCredit = fromPaise(ret.totalCreditPaise);
        ret.totalDebit = fromPaise(ret.totalDebitPaise);
        ret.totalAdjustment = fromPaise(ret.totalAdjustmentPaise);
        ret.closingBalance = fromPaise(ret.closingBalancePaise);
        ret.expectedCash = fromPaise(ret.expectedCashPaise);
        ret.physicalCash = fromPaise(ret.physicalCashPaise);
        ret.cashDifference = fromPaise(ret.cashDifferencePaise);
        if (ret.modeBalances) {
          ret.modeBalancesRupees = {};
          ['cash', 'bank', 'upi'].forEach((k) => {
            const m = ret.modeBalances[k] || {};
            ret.modeBalancesRupees[k] = {
              opening: fromPaise(m.openingPaise),
              credit: fromPaise(m.creditPaise),
              debit: fromPaise(m.debitPaise),
              adjustment: fromPaise(m.adjustmentPaise),
              closing: fromPaise(m.closingPaise),
            };
          });
        }
        delete ret.__v;
        return ret;
      },
    },
  }
);

dailyClosingSchema.index({ branchId: 1, closingDate: 1 }, { unique: true });

module.exports = mongoose.model('DailyClosing', dailyClosingSchema);
