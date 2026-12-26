const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const cookieParser = require('cookie-parser');

const env = require('./config/env');
const { connectDB } = require('./config/db');
const AppError = require('./utils/AppError');
const xssSanitizer = require('./middleware/sanitize');
const { uploadRoot } = require('./middleware/upload');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const branchRoutes = require('./routes/branchRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const balanceRoutes = require('./routes/balanceRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const reportRoutes = require('./routes/reportRoutes');
const dayClosingRoutes = require('./routes/dayClosingRoutes');
const userRoutes = require('./routes/userRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const settingsRoutes = require('./routes/settingsRoutes');

const app = express();

// Trust Vercel / reverse proxy headers for accurate req.ip and rate limiting
app.set('trust proxy', 1);

// Security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// CORS configuration (supports configured origins and same-origin Vercel deployments)
app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const allowedOrigins = new Set([
      ...env.clientOrigin,
      ...(host ? [`https://${host}`, ...(!env.isProd ? [`http://${host}`] : [])] : []),
      ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
      ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
        : []),
    ]);

    let allowed = false;
    if (!origin || env.clientOrigin.includes('*') || allowedOrigins.has(origin)) {
      allowed = true;
    } else if (!env.isProd && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
      allowed = true;
    }

    if (allowed) {
      callback(null, {
        origin: true,
        credentials: true,
        exposedHeaders: ['Content-Disposition'],
      });
    } else {
      callback(new AppError('Not allowed by CORS', 403, 'CORS_FORBIDDEN'));
    }
  })
);

// Rate limiting
if (!env.isTest) {
  const apiLimiter = rateLimit({
    windowMs: env.rateLimitWindowMs,
    max: env.rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests, please try again later.', code: 'RATE_LIMITED' },
  });
  app.use('/api', apiLimiter);

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    message: { success: false, message: 'Too many login attempts, please wait.', code: 'RATE_LIMITED' },
  });
  app.use('/api/auth/login', authLimiter);
}

// Body parsers & cookies
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());

// MongoDB injection & XSS prevention
app.use(mongoSanitize());
app.use(xssSanitizer);

// Logging
if (!env.isTest) {
  app.use(morgan(env.isProd ? 'combined' : 'dev'));
}

// Static uploads directory for transaction receipts
app.use('/uploads', express.static(uploadRoot));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    status: 'OK',
    timezone: env.businessTimezone,
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    mongoConfigured: Boolean(process.env.MONGO_URI),
    timestamp: new Date().toISOString(),
  });
});

// Ensure MongoDB connection in serverless environments (Vercel)
if (process.env.VERCEL) {
  app.use('/api', async (_req, _res, next) => {
    if (!process.env.MONGO_URI) {
      return next(
        new AppError(
          'Database is not configured. Please set MONGO_URI in Vercel project environment variables.',
          503,
          'DATABASE_NOT_CONFIGURED'
        )
      );
    }
    try {
      await connectDB();
      return next();
    } catch (err) {
      console.error('[DB] Connection failed:', err.message);
      return next(
        new AppError(
          'Unable to connect to the database. Please check MONGO_URI and network access settings.',
          503,
          'DATABASE_UNAVAILABLE'
        )
      );
    }
  });
}

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/branches', branchRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/balances', balanceRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/day-closing', dayClosingRoutes);
app.use('/api/users', userRoutes);
app.use('/api', categoryRoutes);
app.use('/api', settingsRoutes);

// Error handlers
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
