const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models');
const AppError = require('../utils/AppError');
const { asyncHandler, getClientIp } = require('../utils/helpers');
const { issueCsrfToken } = require('../middleware/csrf');
const { recordAudit } = require('../services/auditService');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseDurationMs(duration) {
  const match = /^(\d+)([smhd])$/.exec(String(duration || '7d'));
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const val = Number(match[1]);
  const unit = match[2];
  if (unit === 's') return val * 1000;
  if (unit === 'm') return val * 60 * 1000;
  if (unit === 'h') return val * 60 * 60 * 1000;
  return val * 24 * 60 * 60 * 1000;
}

function signAccessToken(user) {
  return jwt.sign(
    { sub: String(user._id), role: user.role, email: user.email },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn }
  );
}

function signRefreshToken(user) {
  return jwt.sign(
    { sub: String(user._id), type: 'refresh', jti: crypto.randomBytes(12).toString('hex') },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn }
  );
}

function setAuthCookies(res, accessToken, refreshToken) {
  const refreshMaxAge = parseDurationMs(env.jwtRefreshExpiresIn);
  const accessMaxAge = parseDurationMs(env.jwtAccessExpiresIn);
  const baseCookie = {
    httpOnly: true,
    sameSite: env.isProd ? 'strict' : 'lax',
    secure: env.cookieSecure,
    path: '/',
  };
  res.cookie('accessToken', accessToken, { ...baseCookie, maxAge: accessMaxAge });
  res.cookie('refreshToken', refreshToken, { ...baseCookie, maxAge: refreshMaxAge });
  return issueCsrfToken(res);
}

const getCsrfToken = asyncHandler(async (_req, res) => {
  const csrfToken = issueCsrfToken(res);
  res.json({ success: true, data: { csrfToken } });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() })
    .select('+passwordHash +refreshTokens')
    .populate('assignedBranches', 'branchName branchCode status');

  if (!user || !(await user.comparePassword(password))) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }
  if (user.status !== 'ACTIVE') {
    throw new AppError('Your account is deactivated. Please contact an administrator.', 403, 'ACCOUNT_INACTIVE');
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  const tokenHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + parseDurationMs(env.jwtRefreshExpiresIn));
  const ipAddress = getClientIp(req);
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);

  // Prune expired tokens and cap stored history/tokens
  const now = new Date();
  user.refreshTokens = (user.refreshTokens || [])
    .filter((t) => t.expiresAt > now)
    .slice(-9);
  user.refreshTokens.push({ tokenHash, expiresAt, ipAddress, userAgent });

  user.lastLoginAt = now;
  user.loginHistory = [
    { loggedInAt: now, ipAddress, userAgent },
    ...(user.loginHistory || []).slice(0, 19),
  ];
  await user.save();

  const csrfToken = setAuthCookies(res, accessToken, refreshToken);

  await recordAudit({
    action: 'USER_LOGIN',
    entityType: 'AUTH',
    entityId: user._id,
    performedBy: user._id,
    metadata: { email: user.email, role: user.role },
    req,
  });

  res.json({
    success: true,
    message: 'Login successful',
    data: {
      accessToken,
      refreshToken,
      csrfToken,
      user: user.toJSON(),
    },
  });
});

const refreshToken = asyncHandler(async (req, res) => {
  const token = (req.body && req.body.refreshToken) || (req.cookies && req.cookies.refreshToken);
  if (!token) {
    throw new AppError('Refresh token is required', 401, 'MISSING_REFRESH_TOKEN');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtRefreshSecret);
  } catch (_err) {
    throw new AppError('Invalid or expired refresh token', 401, 'INVALID_REFRESH_TOKEN');
  }

  const user = await User.findById(payload.sub)
    .select('+refreshTokens')
    .populate('assignedBranches', 'branchName branchCode status');

  if (!user || user.status !== 'ACTIVE') {
    throw new AppError('Account unavailable', 401, 'UNAUTHORIZED');
  }

  const tokenHash = hashToken(token);
  const now = new Date();
  const existingIdx = (user.refreshTokens || []).findIndex(
    (t) => t.tokenHash === tokenHash && t.expiresAt > now
  );

  if (existingIdx === -1) {
    throw new AppError('Refresh token has been revoked or expired', 401, 'REVOKED_REFRESH_TOKEN');
  }

  // Rotate refresh token
  user.refreshTokens.splice(existingIdx, 1);
  const newAccessToken = signAccessToken(user);
  const newRefreshToken = signRefreshToken(user);
  user.refreshTokens.push({
    tokenHash: hashToken(newRefreshToken),
    expiresAt: new Date(Date.now() + parseDurationMs(env.jwtRefreshExpiresIn)),
    ipAddress: getClientIp(req),
    userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
  });
  user.refreshTokens = user.refreshTokens.filter((t) => t.expiresAt > now).slice(-10);
  await user.save();

  const csrfToken = setAuthCookies(res, newAccessToken, newRefreshToken);

  res.json({
    success: true,
    data: {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      csrfToken,
      user: user.toJSON(),
    },
  });
});

const logout = asyncHandler(async (req, res) => {
  const token = (req.body && req.body.refreshToken) || (req.cookies && req.cookies.refreshToken);
  if (token) {
    const tokenHash = hashToken(token);
    await User.updateOne(
      { 'refreshTokens.tokenHash': tokenHash },
      { $pull: { refreshTokens: { tokenHash } } }
    );
  }

  res.clearCookie('accessToken', { path: '/' });
  res.clearCookie('refreshToken', { path: '/' });
  res.clearCookie('csrfToken', { path: '/' });

  if (req.user) {
    await recordAudit({
      action: 'USER_LOGOUT',
      entityType: 'AUTH',
      entityId: req.user._id,
      performedBy: req.user._id,
      req,
    });
  }

  res.json({ success: true, message: 'Logged out successfully' });
});

const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate(
    'assignedBranches',
    'branchName branchCode status openingDate'
  );
  res.json({ success: true, data: { user } });
});

module.exports = {
  getCsrfToken,
  login,
  refreshToken,
  logout,
  getMe,
};
