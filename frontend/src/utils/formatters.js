export function formatINR(value) {
  const num = Number(value || 0);
  if (Number.isNaN(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatINRCompact(value) {
  const num = Number(value || 0);
  if (Math.abs(num) >= 10000000) return `₹${(num / 10000000).toFixed(2)}Cr`;
  if (Math.abs(num) >= 100000) return `₹${(num / 100000).toFixed(2)}L`;
  if (Math.abs(num) >= 1000) return `₹${(num / 1000).toFixed(1)}K`;
  return `₹${num.toFixed(0)}`;
}

export function getTodayIST() {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}-${String(
    ist.getUTCDate()
  ).padStart(2, '0')}`;
}

export function formatDateDisplay(dateStr) {
  if (!dateStr) return '-';
  const parts = String(dateStr).slice(0, 10).split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

export function formatDateTime(dateInput) {
  if (!dateInput) return '-';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(dateInput));
  } catch (_e) {
    return String(dateInput);
  }
}

export function getCurrentFinancialYear() {
  const today = getTodayIST();
  const [y, m] = today.split('-').map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String(start + 1).slice(-2)}`;
}

export function getFinancialYearOptions(count = 6) {
  const current = getCurrentFinancialYear();
  const startYear = Number(current.split('-')[0]);
  const list = [];
  for (let i = 0; i < count; i += 1) {
    const sy = startYear - i;
    list.push(`${sy}-${String(sy + 1).slice(-2)}`);
  }
  return list;
}

export function generateIdempotencyKey() {
  return `idk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const MONTHS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];
