import { describe, expect, it } from 'vitest';
import { formatMinorUnits, parseAmountToMinorUnits } from './money';

describe('currency-safe amounts', () => {
  it('converts displayed decimal amounts into exact minor units', () => {
    expect(parseAmountToMinorUnits('12.34', 'USD')).toBe(1234);
    expect(parseAmountToMinorUnits('0.1', 'EUR')).toBe(10);
  });

  it('rejects zero, negative, unsupported, and unsafe values', () => {
    expect(() => parseAmountToMinorUnits('0', 'USD')).toThrow('greater than zero');
    expect(() => parseAmountToMinorUnits('-3', 'USD')).toThrow('greater than zero');
    expect(() => parseAmountToMinorUnits('not money', 'USD')).toThrow('greater than zero');
    expect(() => parseAmountToMinorUnits('1', 'XYZ')).toThrow('Unsupported currency');
    expect(() => parseAmountToMinorUnits('90071992547410', 'USD')).toThrow('too large');
  });

  it('formats amounts without applying exchange-rate assumptions', () => {
    expect(formatMinorUnits(1234, 'USD', 'en-US')).toBe('$12.34');
    expect(formatMinorUnits(1234, 'EUR', 'de-DE')).toContain('12,34');
  });
});
