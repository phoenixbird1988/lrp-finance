import { describe, it, expect } from 'vitest';
import { formatINR, formatDateDisplay, getFinancialYearOptions } from './formatters';

describe('Frontend formatters', () => {
  it('formats INR currency properly', () => {
    expect(formatINR(125000.5)).toContain('1,25,000.50');
    expect(formatINR(0)).toContain('0.00');
  });

  it('formats ISO date string to DD-MM-YYYY', () => {
    expect(formatDateDisplay('2026-12-25')).toBe('25-12-2026');
    expect(formatDateDisplay('')).toBe('-');
  });

  it('returns Indian Financial Year options', () => {
    const options = getFinancialYearOptions(3);
    expect(options).toHaveLength(3);
    expect(options[0]).toMatch(/^\d{4}-\d{2}$/);
  });
});
