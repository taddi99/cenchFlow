import { describe, expect, it } from 'vitest';
import { convertLegacyWorkspace, normalizeBackupRecord } from './workspaceApi';

describe('workspace data migration and validation', () => {
  it('converts user-created browser records and excludes seeded examples', () => {
    const result = convertLegacyWorkspace({
      transactions: [
        { id: 'seed-1', description: 'Demo income', amount: 100, type: 'income', category: 'Salary', date: '2026-11-20' },
        { id: 8, description: 'Rent', amount: 1250.5, type: 'expense', category: 'Housing', date: '2026-11-21' },
      ],
      budgets: [
        { id: 'budget-1', category: 'Demo', limit: 500 },
        { id: 9, category: 'Housing', limit: 1800 },
      ],
      notes: [{ id: 'memo-1', title: 'Renewal', content: 'Review rent renewal.' }],
    });

    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0].amountMinor).toBe(125050);
    expect(result.budgets).toHaveLength(1);
    expect(result.budgets[0].limitMinor).toBe(180000);
    expect(result.notes[0].title).toBe('Renewal');
  });

  it('rejects invalid amounts in a JSON backup', () => {
    expect(() => normalizeBackupRecord('transactions', {
      description: 'Invalid',
      amountMinor: 1.5,
      currency: 'USD',
      type: 'expense',
      category: 'Other',
      date: '2026-11-25',
    })).toThrow('invalid transaction amount');
  });
});
