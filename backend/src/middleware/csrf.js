const crypto = require('crypto');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const CSRF_COOKIE_NAME = 'csrfToken';
const CSRF_HEADER_NAME = 'x-csrf-token';

function issueCsrfToken(res) {
  const token = crypto.randomBytes(24).toString('hex');
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    sameSite: env.isProd ? 'strict' : 'lax',
    secure: env.cookieSecure,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return token;
}

/**
 * Validates double-submit CSRF token when a state-changing request relies on cookies
 * (without an Authorization Bearer header or explicit body refreshToken).
 */
function verifyCsrfForCookieAuth(req, _res, next) {
  const method = req.method.toUpperCase();
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return next();

  const hasBearer = (req.headers.authorization || '').startsWith('Bearer ');
  const hasBodyRefresh = Boolean(req.body && req.body.refreshToken);
  if (hasBearer || hasBodyRefresh) return next();

  const hasAuthCookie = Boolean(req.cookies && (req.cookies.refreshToken || req.cookies.accessToken));
  if (!hasAuthCookie) return next();

  const cookieToken = req.cookies[CSRF_COOKIE_NAME];
  const headerToken = req.headers[CSRF_HEADER_NAME];

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return next(new AppError('Invalid or missing CSRF token', 403, 'CSRF_INVALID'));
  }
  return next();
}

module.exports = {
  CSRF_COOKIE_NAME,
  issueCsrfToken,
  verifyCsrfForCookieAuth,
};
