const xss = require('xss');

function sanitizeString(value) {
  if (typeof value !== 'string') return value;
  return xss(value.trim(), { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ['script'] });
}

function sanitizeObject(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') return sanitizeString(obj);
  if (Array.isArray(obj)) return obj.map(sanitizeObject);
  if (typeof obj === 'object') {
    const clean = {};
    Object.keys(obj).forEach((key) => {
      if (key.startsWith('$') || key.includes('.')) return;
      clean[key] = sanitizeObject(obj[key]);
    });
    return clean;
  }
  return obj;
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) return String(forwarded).split(',')[0].trim();
  return req.ip || (req.connection && req.connection.remoteAddress) || '';
}

module.exports = {
  sanitizeString,
  sanitizeObject,
  asyncHandler,
  getClientIp,
};
