const mongoose = require('mongoose');
const env = require('./env');

let transactionsSupported = null;
let connectPromise = null;

async function detectTransactionSupport() {
  if (transactionsSupported !== null) return transactionsSupported;
  try {
    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 }).catch(() => admin.command({ isMaster: 1 }));
    transactionsSupported = Boolean(hello && (hello.setName || hello.msg === 'isdbgrid'));
  } catch (_err) {
    transactionsSupported = false;
  }
  return transactionsSupported;
}

async function connectDB(uri) {
  const targetUri = (uri || env.mongoUri).trim();
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (!connectPromise) {
    mongoose.set('strictQuery', true);
    connectPromise = mongoose
      .connect(targetUri, {
        useNewUrlParser: true,
        useUnifiedTopology: true,
        serverSelectionTimeoutMS: 8000,
      })
      .then(async () => {
        transactionsSupported = null;
        await detectTransactionSupport();
        return mongoose.connection;
      })
      .catch((err) => {
        connectPromise = null;
        throw err;
      });
  }
  return connectPromise;
}

async function disconnectDB() {
  transactionsSupported = null;
  connectPromise = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

/**
 * Runs callback inside a MongoDB transaction when supported (replica set / Atlas / mongos).
 * Gracefully executes without a multi-document transaction on standalone MongoDB instances
 * while preserving atomic single-document guarantees and optimistic concurrency checks.
 */
async function withTransaction(fn) {
  const supported = await detectTransactionSupport();
  if (!supported) {
    return fn(null);
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

module.exports = {
  connectDB,
  disconnectDB,
  withTransaction,
  detectTransactionSupport,
};
