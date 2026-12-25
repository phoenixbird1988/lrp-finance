const { toPaise, fromPaise, formatINR } = require('../src/utils/money');
const { getFinancialYear, parseFinancialYear, getMonthRange } = require('../src/utils/dateUtils');

describe('Money utility (paise precision)', () => {
  test('converts tricky decimal strings and floats cleanly without floating-point errors', () => {
    expect(toPaise('19.99')).toBe(1999);
    expect(toPaise(19.99)).toBe(1999);
    expect(toPaise('1000.10')).toBe(100010);
    expect(toPaise('0.01')).toBe(1);
    expect(toPaise('1,25,000.50')).toBe(12500050);
    expect(fromPaise(1999)).toBe(19.99);
    expect(formatINR(12500050)).toBe('₹1,25,000.50');
  });

  test('rejects invalid monetary values', () => {
    expect(() => toPaise('12.345')).toThrow();
    expect(() => toPaise('-10')).toThrow();
    expect(() => toPaise('0', { allowZero: false })).toThrow();
    expect(toPaise('-25.50', { allowNegative: true })).toBe(-2550);
  });
});

describe('Date & Indian Financial Year utilities', () => {
  test('calculates Indian Financial Year (April to March)', () => {
    expect(getFinancialYear('2026-04-01')).toBe('2026-27');
    expect(getFinancialYear('2026-12-25')).toBe('2026-27');
    expect(getFinancialYear('2027-03-31')).toBe('2026-27');
    expect(getFinancialYear('2026-03-31')).toBe('2025-26');

    const fy = parseFinancialYear('2026-27');
    expect(fy.startDate).toBe('2026-04-01');
    expect(fy.endDate).toBe('2027-03-31');
  });

  test('handles leap years and month boundaries', () => {
    expect(getMonthRange(2024, 2).endDate).toBe('2024-02-29');
    expect(getMonthRange(2026, 2).endDate).toBe('2026-02-28');
  });
});
