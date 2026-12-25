const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, index: true },
    entityType: {
      type: String,
      enum: [
        'USER',
        'BRANCH',
        'TRANSACTION',
        'CATEGORY',
        'PAYMENT_MODE',
        'OPENING_BALANCE',
        'DAILY_CLOSING',
        'SETTINGS',
        'AUTH',
      ],
      required: true,
      index: true,
    },
    entityId: { type: mongoose.Schema.Types.Mixed, default: null, index: true },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', default: null, index: true },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    beforeState: { type: mongoose.Schema.Types.Mixed, default: null },
    afterState: { type: mongoose.Schema.Types.Mixed, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: null },
    ipAddress: { type: String, default: '' },
    userAgent: { type: String, default: '' },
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

auditLogSchema.index({ branchId: 1, createdAt: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
