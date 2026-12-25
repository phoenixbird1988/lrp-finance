const AppError = require('./AppError');

/**
 * Strictly converts a rupee value (string or number) into integer paise (minor units).
 * Avoids floating-point rounding errors (e.g., 19.99 * 100 === 1998.9999999999998).
 */
function toPaise(input, options = {}) {
  const { allowZero = true, allowNegative = false, fieldName = 'amount' } = options;

  if (input === null || input === undefined || input === '') {
    throw new AppError(`${fieldName} is required`, 400, 'INVALID_AMOUNT');
  }

  let raw = typeof input === 'number' ? input.toFixed(2) : String(input).trim();
  raw = raw.replace(/,/g, '');

  if (!/^-?\d+(\.\d{1,2})?$/.test(raw)) {
    throw new AppError(`${fieldName} must be a valid monetary value with up to 2 decimal places`, 400, 'INVALID_AMOUNT');
  }

  const isNegative = raw.startsWith('-');
  if (isNegative && !allowNegative) {
    throw new AppError(`${fieldName} cannot be negative`, 400, 'INVALID_AMOUNT');
  }

  const unsigned = isNegative ? raw.slice(1) : raw;
  const parts = unsigned.split('.');
  const rupees = parts[0];
  const fraction = (parts[1] || '').padEnd(2, '0');

  const paise = Number(rupees) * 100 + Number(fraction);
  if (!Number.isSafeInteger(paise)) {
    throw new AppError(`${fieldName} exceeds supported range`, 400, 'INVALID_AMOUNT');
  }

  const signed = isNegative ? -paise : paise;
  if (!allowZero && signed === 0) {
    throw new AppError(`${fieldName} must be greater than zero`, 400, 'INVALID_AMOUNT');
  }
  return signed;
}

function fromPaise(paise) {
  const value = Math.round(Number(paise || 0));
  return Number((value / 100).toFixed(2));
}

function formatRupeesPlain(paise) {
  const value = Math.round(Number(paise || 0));
  const negative = value < 0;
  const abs = Math.abs(value);
  const rupees = Math.floor(abs / 100);
  const decimals = String(abs % 100).padStart(2, '0');
  return `${negative ? '-' : ''}${rupees}.${decimals}`;
}

function formatINR(paise) {
  const value = Math.round(Number(paise || 0));
  const negative = value < 0;
  const abs = Math.abs(value);
  const rupees = Math.floor(abs / 100).toString();
  const decimals = String(abs % 100).padStart(2, '0');

  let formattedInt = rupees;
  if (rupees.length > 3) {
    const lastThree = rupees.slice(-3);
    const rest = rupees.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    formattedInt = `${rest},${lastThree}`;
  }
  return `${negative ? '-' : ''}₹${formattedInt}.${decimals}`;
}

function sumPaise(values) {
  return values.reduce((acc, v) => acc + Math.round(Number(v || 0)), 0);
}

module.exports = {
  toPaise,
  fromPaise,
  formatRupeesPlain,
  formatINR,
  sumPaise,
};
