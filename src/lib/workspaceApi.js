import { parseAmountToMinorUnits, SUPPORTED_CURRENCIES } from './money';
import { supabase } from '../supabase';

const emptyWorkspace = { transactions: [], budgets: [], notes: [] };

function throwIfError(error) {
  if (error) throw new Error(error.message || 'The Supabase request failed.');
}

function normalizeAmount(value) {
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('Supabase returned an invalid amount.');
  }
  return amount;
}

export function normalizeTransaction(row) {
  return {
    id: row.id,
    description: row.description,
    amountMinor: normalizeAmount(row.amount_minor),
    currency: row.currency,
    type: row.type,
    category: row.category,
    date: row.transaction_date,
  };
}

export function normalizeBudget(row) {
  return {
    id: row.id,
    category: row.category,
    limitMinor: normalizeAmount(row.limit_minor),
    currency: row.currency,
  };
}

export function normalizeNote(row) {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    updatedAt: row.updated_at,
  };
}

export function transactionToRow(transaction) {
  return {
    description: transaction.description.trim(),
    amount_minor: transaction.amountMinor,
    currency: transaction.currency,
    type: transaction.type,
    category: transaction.category.trim(),
    transaction_date: transaction.date,
  };
}

export function budgetToRow(budget) {
  return {
    category: budget.category.trim(),
    limit_minor: budget.limitMinor,
    currency: budget.currency,
  };
}

export function noteToRow(note) {
  return { title: note.title.trim(), content: note.content.trim() };
}

export function normalizeBackupRecord(kind, record) {
  if (kind === 'transactions') {
    if (!record || !['income', 'expense'].includes(record.type)) throw new Error('Backup contains an invalid transaction type.');
    if (!SUPPORTED_CURRENCIES.includes(record.currency)) throw new Error('Backup contains an unsupported transaction currency.');
    if (!record.description?.trim() || !record.category?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) {
      throw new Error('Backup contains a transaction with invalid details.');
    }
    const amountMinor = Number(record.amountMinor);
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new Error('Backup contains an invalid transaction amount.');
    return transactionToRow({ ...record, amountMinor });
  }
  if (kind === 'budgets') {
    if (!record?.category?.trim() || !SUPPORTED_CURRENCIES.includes(record.currency)) {
      throw new Error('Backup contains a budget with invalid details.');
    }
    const limitMinor = Number(record.limitMinor);
    if (!Number.isSafeInteger(limitMinor) || limitMinor <= 0) throw new Error('Backup contains an invalid budget limit.');
    return budgetToRow({ ...record, limitMinor });
  }
  if (!record?.title?.trim() || typeof record.content !== 'string') {
    throw new Error('Backup contains a note with invalid details.');
  }
  return noteToRow(record);
}

export async function loadWorkspace(userId) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const [transactionsResult, budgetsResult, notesResult] = await Promise.all([
    supabase.from('transactions').select('*').eq('user_id', userId).order('transaction_date', { ascending: false }),
    supabase.from('budgets').select('*').eq('user_id', userId).order('category'),
    supabase.from('notes').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
  ]);
  throwIfError(transactionsResult.error);
  throwIfError(budgetsResult.error);
  throwIfError(notesResult.error);
  return {
    transactions: transactionsResult.data.map(normalizeTransaction),
    budgets: budgetsResult.data.map(normalizeBudget),
    notes: notesResult.data.map(normalizeNote),
  };
}

export async function insertRecord(table, userId, record) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from(table)
    .insert({ ...record, user_id: userId })
    .select('*')
    .single();
  throwIfError(error);
  return data;
}

export async function updateRecord(table, userId, id, record) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from(table)
    .update(record)
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single();
  throwIfError(error);
  return data;
}

export async function deleteRecord(table, userId, id) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from(table).delete().eq('id', id).eq('user_id', userId);
  throwIfError(error);
}

export async function importWorkspace(userId, backup) {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (backup?.schemaVersion !== 1) throw new Error('This backup version is not supported.');
  for (const kind of ['transactions', 'budgets', 'notes']) {
    if (!Array.isArray(backup[kind])) throw new Error(`The backup is missing its ${kind} list.`);
  }
  const p_transactions = backup.transactions.map((record) => normalizeBackupRecord('transactions', record));
  const p_budgets = backup.budgets.map((record) => normalizeBackupRecord('budgets', record));
  const p_notes = backup.notes.map((record) => normalizeBackupRecord('notes', record));
  const { error } = await supabase.rpc('import_workspace_data', {
    p_transactions,
    p_budgets,
    p_notes,
  });
  throwIfError(error);
}

export function createWorkspaceBackup(workspace) {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    transactions: workspace.transactions.map((transaction) => ({ ...transaction })),
    budgets: workspace.budgets.map((budget) => ({ ...budget })),
    notes: workspace.notes.map((note) => ({ ...note })),
  };
}

export function convertLegacyWorkspace(legacy) {
  if (!legacy || !Array.isArray(legacy.transactions) || !Array.isArray(legacy.budgets) || !Array.isArray(legacy.notes)) {
    throw new Error('The old browser workspace format is invalid.');
  }
  return {
    schemaVersion: 1,
    transactions: legacy.transactions
      .filter((record) => !String(record.id).startsWith('seed-'))
      .map((record) => ({
        ...record,
        currency: 'USD',
        amountMinor: parseAmountToMinorUnits(record.amount, 'USD'),
      })),
    budgets: legacy.budgets
      .filter((record) => !/^budget-[123]$/.test(String(record.id)))
      .map((record) => ({
        ...record,
        currency: 'USD',
        limitMinor: parseAmountToMinorUnits(record.limit, 'USD'),
      })),
    notes: legacy.notes.map((note) => ({
      ...note,
      updatedAt: note.updatedAt || new Date().toISOString(),
    })),
  };
}

export function toImportRows(backup) {
  return {
    transactions: backup.transactions.map((record) => normalizeBackupRecord('transactions', record)),
    budgets: backup.budgets.map((record) => normalizeBackupRecord('budgets', record)),
    notes: backup.notes.map((record) => normalizeBackupRecord('notes', record)),
  };
}

export { emptyWorkspace };
