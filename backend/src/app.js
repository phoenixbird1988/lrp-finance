const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const cookieParser = require('cookie-parser');

const env = require('./config/env');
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

// Security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// CORS configuration
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.clientOrigin.includes(origin) || env.clientOrigin.includes('*')) {
        return callback(null, true);
      }
      if (!env.isProd && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
        return callback(null, true);
      }
      return callback(new AppError('Not allowed by CORS', 403, 'CORS_FORBIDDEN'));
    },
    credentials: true,
    exposedHeaders: ['Content-Disposition'],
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
    timestamp: new Date().toISOString(),
  });
});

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
