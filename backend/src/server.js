const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const app = require('./app');

async function startServer() {
  try {
    await connectDB();
    console.log(`[DB] Connected to MongoDB (${env.mongoUri})`);
    const server = app.listen(env.port, () => {
      console.log(`[SERVER] Branch Account Management API running on port ${env.port} (${env.nodeEnv})`);
      console.log(`[TIMEZONE] Business timezone: ${env.businessTimezone}`);
    });

    const shutdown = async () => {
      console.log('[SERVER] Shutting down gracefully...');
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('[FATAL] Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
