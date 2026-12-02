import { describe, expect, it } from 'vitest';
import { createTransactionsCsv, parseTransactionsCsv } from './csv';

describe('transaction CSV', () => {
  it('imports quoted commas, escaped quotes, and supported currencies', () => {
    const csv = [
      'description,type,category,date,amount,currency',
      '"Consulting, phase 2",income,"Client ""A""",2026-11-25,125.40,USD',
    ].join('\r\n');

    expect(parseTransactionsCsv(csv)).toEqual([{
      description: 'Consulting, phase 2',
      type: 'income',
      category: 'Client "A"',
      date: '2026-11-25',
      currency: 'USD',
      amountMinor: 12540,
    }]);
  });

  it('reports missing fields and invalid data with row numbers', () => {
    expect(() => parseTransactionsCsv('description,type\nLunch,expense')).toThrow('Missing CSV columns');
    expect(() => parseTransactionsCsv([
      'description,type,category,date,amount,currency',
      'Lunch,transfer,Food,2026-11-25,10,USD',
    ].join('\n'))).toThrow('Row 2: type must be income or expense');
    expect(() => parseTransactionsCsv('"incomplete')).toThrow('unclosed quoted field');
  });

  it('quotes exported fields and doubles embedded quotes', () => {
    expect(createTransactionsCsv([{
      description: 'Client "A"',
      type: 'income',
      category: 'Consulting, fees',
      date: '2026-11-25',
      amount: '12.00',
      currency: 'USD',
    }])).toContain('"Client ""A"""');
  });
});
