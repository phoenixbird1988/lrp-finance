const mongoose = require('mongoose');

const transactionCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 50 },
    type: { type: String, enum: ['CREDIT', 'DEBIT'], required: true, index: true },
    description: { type: String, trim: true, default: '', maxlength: 300 },
    isSystem: { type: Boolean, default: false },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE', index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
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

transactionCategorySchema.index({ type: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('TransactionCategory', transactionCategorySchema);
