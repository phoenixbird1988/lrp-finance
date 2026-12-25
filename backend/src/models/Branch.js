const mongoose = require('mongoose');
const { fromPaise } = require('../utils/money');

const openingModeBalancesSchema = new mongoose.Schema(
  {
    cashPaise: { type: Number, default: 0, validate: Number.isInteger },
    bankPaise: { type: Number, default: 0, validate: Number.isInteger },
    upiPaise: { type: Number, default: 0, validate: Number.isInteger },
  },
  { _id: false }
);

const branchSchema = new mongoose.Schema(
  {
    branchName: { type: String, required: true, trim: true, maxlength: 150 },
    branchCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 20,
      index: true,
    },
    address: { type: String, trim: true, default: '', maxlength: 500 },
    contactNumber: { type: String, trim: true, default: '', maxlength: 30 },
    branchManager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    openingDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    initialOpeningBalancePaise: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: (v) => Number.isInteger(v) && v >= 0,
        message: 'Initial opening balance must be a non-negative integer in paise',
      },
    },
    openingBalancesByMode: {
      type: openingModeBalancesSchema,
      default: () => ({ cashPaise: 0, bankPaise: 0, upiPaise: 0 }),
    },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE', index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        ret.initialOpeningBalance = fromPaise(ret.initialOpeningBalancePaise);
        if (ret.openingBalancesByMode) {
          ret.openingBalancesByModeRupees = {
            cash: fromPaise(ret.openingBalancesByMode.cashPaise),
            bank: fromPaise(ret.openingBalancesByMode.bankPaise),
            upi: fromPaise(ret.openingBalancesByMode.upiPaise),
          };
        }
        delete ret.__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

module.exports = mongoose.model('Branch', branchSchema);
