const { Counter } = require('../models');

/**
 * Generates an atomic, unique transaction number scoped by branch & business date.
 * Format: <PREFIX>-<BRANCH_CODE>-<YYYYMMDD>-<0001>
 */
async function generateTransactionNumber(prefix, branchCode, businessDate, session = null) {
  const cleanPrefix = String(prefix || 'TXN').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cleanCode = String(branchCode || 'BR').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const compactDate = String(businessDate).replace(/-/g, '');
  const key = `${cleanPrefix}_${cleanCode}_${compactDate}`;

  const options = { new: true, upsert: true, setDefaultsOnInsert: true };
  if (session) options.session = session;

  const counter = await Counter.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    options
  );

  const serial = String(counter.seq).padStart(4, '0');
  return `${cleanPrefix}-${cleanCode}-${compactDate}-${serial}`;
}

module.exports = { generateTransactionNumber };
