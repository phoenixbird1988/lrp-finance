const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema(
  {
    singletonKey: { type: String, default: 'GLOBAL', unique: true },
    companyName: { type: String, required: true, default: 'Apex Branch Finance Pvt. Ltd.' },
    companyAddress: { type: String, default: 'Chennai, Tamil Nadu, India' },
    contactEmail: { type: String, default: 'finance@apexbranches.in' },
    contactPhone: { type: String, default: '+91-44-4000-1000' },
    gstNumber: { type: String, default: '' },
    currency: { type: String, default: 'INR' },
    currencySymbol: { type: String, default: '₹' },
    timezone: { type: String, default: 'Asia/Kolkata' },
    financialYearStartMonth: { type: Number, default: 4, min: 1, max: 12 },
    transactionPrefix: { type: String, default: 'TXN', uppercase: true, maxlength: 10 },
    allowStaffReports: { type: Boolean, default: true },
    allowStaffEditBeforeClose: { type: Boolean, default: true },
    requireApprovalForReversal: { type: Boolean, default: false },
    requireApprovalForHighValuePaise: { type: Number, default: 0, validate: Number.isInteger },
    enforceDayClosingLock: { type: Boolean, default: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

module.exports = mongoose.model('Settings', settingsSchema);
