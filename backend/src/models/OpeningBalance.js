const mongoose = require('mongoose');
const { fromPaise } = require('../utils/money');

const openingBalanceSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    effectiveDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/, index: true },
    entryType: { type: String, enum: ['INITIAL', 'ADJUSTMENT'], required: true, default: 'ADJUSTMENT' },
    cashPaise: { type: Number, default: 0, validate: Number.isInteger },
    bankPaise: { type: Number, default: 0, validate: Number.isInteger },
    upiPaise: { type: Number, default: 0, validate: Number.isInteger },
    totalPaise: { type: Number, required: true, validate: Number.isInteger },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING', index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, default: '' },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        ret.cash = fromPaise(ret.cashPaise);
        ret.bank = fromPaise(ret.bankPaise);
        ret.upi = fromPaise(ret.upiPaise);
        ret.total = fromPaise(ret.totalPaise);
        delete ret.__v;
        return ret;
      },
    },
  }
);

openingBalanceSchema.index({ branchId: 1, effectiveDate: 1, entryType: 1, status: 1 });

module.exports = mongoose.model('OpeningBalance', openingBalanceSchema);
