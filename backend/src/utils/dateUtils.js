const AppError = require('./AppError');

// Asia/Kolkata (IST) is a fixed offset UTC+05:30 with no Daylight Saving Time.
const IST_OFFSET_MS = 330 * 60 * 1000;

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const FINANCIAL_YEAR_MONTHS = [
  { month: 4, label: 'April' },
  { month: 5, label: 'May' },
  { month: 6, label: 'June' },
  { month: 7, label: 'July' },
  { month: 8, label: 'August' },
  { month: 9, label: 'September' },
  { month: 10, label: 'October' },
  { month: 11, label: 'November' },
  { month: 12, label: 'December' },
  { month: 1, label: 'January' },
  { month: 2, label: 'February' },
  { month: 3, label: 'March' },
];

function isValidDateString(dateStr) {
  if (typeof dateStr !== 'string' || !DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function getTodayIST() {
  const ist = new Date(Date.now() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toBusinessDateIST(input) {
  if (!input) return getTodayIST();
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (DATE_REGEX.test(trimmed)) {
      if (!isValidDateString(trimmed)) {
        throw new AppError(`Invalid date: ${trimmed}`, 400, 'INVALID_DATE');
      }
      return trimmed;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError(`Invalid date: ${trimmed}`, 400, 'INVALID_DATE');
    }
    const ist = new Date(parsed.getTime() + IST_OFFSET_MS);
    return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}-${String(ist.getUTCDate()).padStart(2, '0')}`;
  }
  const dt = new Date(input);
  if (Number.isNaN(dt.getTime())) {
    throw new AppError('Invalid date value', 400, 'INVALID_DATE');
  }
  const ist = new Date(dt.getTime() + IST_OFFSET_MS);
  return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}-${String(ist.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Returns a Date object representing midnight IST (00:00:00+05:30) for the given YYYY-MM-DD.
 */
function businessDateToUTCStart(dateStr) {
  if (!isValidDateString(dateStr)) {
    throw new AppError(`Invalid business date: ${dateStr}`, 400, 'INVALID_DATE');
  }
  return new Date(`${dateStr}T00:00:00.000+05:30`);
}

function businessDateToUTCEnd(dateStr) {
  if (!isValidDateString(dateStr)) {
    throw new AppError(`Invalid business date: ${dateStr}`, 400, 'INVALID_DATE');
  }
  return new Date(`${dateStr}T23:59:59.999+05:30`);
}

function addDays(dateStr, days) {
  if (!isValidDateString(dateStr)) {
    throw new AppError(`Invalid date: ${dateStr}`, 400, 'INVALID_DATE');
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function getDaysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function getMonthRange(year, month) {
  const y = Number(year);
  const m = Number(month);
  if (!Number.isInteger(y) || y < 1970 || y > 2100 || !Number.isInteger(m) || m < 1 || m > 12) {
    throw new AppError('Invalid month or year', 400, 'INVALID_DATE_RANGE');
  }
  const mm = String(m).padStart(2, '0');
  const lastDay = String(getDaysInMonth(y, m)).padStart(2, '0');
  return {
    startDate: `${y}-${mm}-01`,
    endDate: `${y}-${mm}-${lastDay}`,
    daysInMonth: Number(lastDay),
  };
}

/**
 * Indian Financial Year (April to March).
 * Example: '2026-04-01' -> '2026-27', '2027-02-15' -> '2026-27'.
 */
function getFinancialYear(dateStr) {
  const bd = toBusinessDateIST(dateStr);
  const [y, m] = bd.split('-').map(Number);
  const startYear = m >= 4 ? y : y - 1;
  const endShort = String(startYear + 1).slice(-2);
  return `${startYear}-${endShort}`;
}

function parseFinancialYear(fyInput) {
  if (!fyInput) {
    const currentFy = getFinancialYear(getTodayIST());
    return parseFinancialYear(currentFy);
  }
  const str = String(fyInput).trim().replace(/^FY\s*/i, '');
  let startYear;
  if (/^\d{4}-\d{2}$/.test(str)) {
    const parts = str.split('-');
    startYear = Number(parts[0]);
    const endShort = Number(parts[1]);
    if ((startYear + 1) % 100 !== endShort) {
      throw new AppError(`Invalid financial year: ${fyInput}`, 400, 'INVALID_FINANCIAL_YEAR');
    }
  } else if (/^\d{4}-\d{4}$/.test(str)) {
    const parts = str.split('-');
    startYear = Number(parts[0]);
    if (Number(parts[1]) !== startYear + 1) {
      throw new AppError(`Invalid financial year: ${fyInput}`, 400, 'INVALID_FINANCIAL_YEAR');
    }
  } else if (/^\d{4}$/.test(str)) {
    startYear = Number(str);
  } else {
    throw new AppError(`Invalid financial year format: ${fyInput}. Use YYYY-YY (e.g., 2026-27).`, 400, 'INVALID_FINANCIAL_YEAR');
  }

  const endYear = startYear + 1;
  const label = `${startYear}-${String(endYear).slice(-2)}`;
  return {
    financialYear: label,
    startYear,
    endYear,
    startDate: `${startYear}-04-01`,
    endDate: `${endYear}-03-31`,
  };
}

function enumerateDates(startDate, endDate) {
  const dates = [];
  let cursor = startDate;
  while (cursor <= endDate) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

function formatDateDisplay(dateStr) {
  if (!isValidDateString(dateStr)) return dateStr || '';
  const [y, m, d] = dateStr.split('-');
  return `${d}-${m}-${y}`;
}

module.exports = {
  FINANCIAL_YEAR_MONTHS,
  isValidDateString,
  getTodayIST,
  toBusinessDateIST,
  businessDateToUTCStart,
  businessDateToUTCEnd,
  addDays,
  getDaysInMonth,
  getMonthRange,
  getFinancialYear,
  parseFinancialYear,
  enumerateDates,
  formatDateDisplay,
};
