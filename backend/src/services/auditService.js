const { AuditLog } = require('../models');
const { getClientIp } = require('../utils/helpers');

async function recordAudit(
  {
    action,
    entityType,
    entityId = null,
    branchId = null,
    performedBy = null,
    beforeState = null,
    afterState = null,
    metadata = null,
    req = null,
  },
  session = null
) {
  const payload = {
    action,
    entityType,
    entityId,
    branchId: branchId || null,
    performedBy: performedBy || (req && req.user ? req.user._id : null),
    beforeState,
    afterState,
    metadata,
    ipAddress: req ? getClientIp(req) : '',
    userAgent: req ? String(req.headers['user-agent'] || '').slice(0, 300) : '',
  };

  if (session) {
    const docs = await AuditLog.create([payload], { session });
    return docs[0];
  }
  return AuditLog.create(payload);
}

module.exports = { recordAudit };
