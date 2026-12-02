import { useCallback, useEffect, useState } from 'react';
import {
  budgetToRow,
  deleteRecord,
  emptyWorkspace,
  insertRecord,
  loadWorkspace,
  normalizeBudget,
  normalizeNote,
  normalizeTransaction,
  noteToRow,
  transactionToRow,
  updateRecord,
} from '../lib/workspaceApi';
import { supabase } from '../supabase';

const tableConfig = {
  transactions: { table: 'transactions', toRow: transactionToRow, normalize: normalizeTransaction },
  budgets: { table: 'budgets', toRow: budgetToRow, normalize: normalizeBudget },
  notes: { table: 'notes', toRow: noteToRow, normalize: normalizeNote },
};

export function useWorkspace(user) {
  const [workspace, setWorkspace] = useState(emptyWorkspace);
  const [loading, setLoading] = useState(Boolean(user));
  const [loadError, setLoadError] = useState('');
  const userId = user?.id;

  const refresh = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setLoadError('');
    try {
      const nextWorkspace = await loadWorkspace(userId);
      setWorkspace(nextWorkspace);
    } catch (error) {
      setLoadError(error.message || 'Unable to load your workspace.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    let active = true;
    if (!userId || !supabase) {
      setWorkspace(emptyWorkspace);
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    setLoadError('');
    loadWorkspace(userId)
      .then((nextWorkspace) => {
        if (active) setWorkspace(nextWorkspace);
      })
      .catch((error) => {
        if (active) setLoadError(error.message || 'Unable to load your workspace.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [userId]);

  const create = useCallback(async (kind, record) => {
    if (!userId) throw new Error('Sign in before saving workspace data.');
    const config = tableConfig[kind];
    const result = await insertRecord(config.table, userId, config.toRow(record));
    const normalized = config.normalize(result);
    setWorkspace((current) => ({ ...current, [kind]: [normalized, ...current[kind]] }));
    return normalized;
  }, [userId]);

  const update = useCallback(async (kind, record) => {
    if (!userId) throw new Error('Sign in before saving workspace data.');
    const config = tableConfig[kind];
    const result = await updateRecord(config.table, userId, record.id, config.toRow(record));
    const normalized = config.normalize(result);
    setWorkspace((current) => ({
      ...current,
      [kind]: current[kind].map((item) => item.id === normalized.id ? normalized : item),
    }));
    return normalized;
  }, [userId]);

  const remove = useCallback(async (kind, record) => {
    if (!userId) throw new Error('Sign in before changing workspace data.');
    await deleteRecord(tableConfig[kind].table, userId, record.id);
    setWorkspace((current) => ({
      ...current,
      [kind]: current[kind].filter((item) => item.id !== record.id),
    }));
  }, [userId]);

  const restore = useCallback(async (kind, record) => {
    if (!userId) throw new Error('Sign in before restoring workspace data.');
    const config = tableConfig[kind];
    const result = await insertRecord(config.table, userId, {
      id: record.id,
      ...config.toRow(record),
    });
    const normalized = config.normalize(result);
    setWorkspace((current) => ({ ...current, [kind]: [normalized, ...current[kind]] }));
    return normalized;
  }, [userId]);

  const importCsvTransactions = useCallback(async (rows) => {
    if (!userId || !supabase) throw new Error('Sign in before importing transactions.');
    const payload = rows.map((row) => ({ ...transactionToRow(row), user_id: userId }));
    const { data, error } = await supabase.from('transactions').insert(payload).select('*');
    if (error) throw new Error(error.message || 'Unable to import transactions.');
    const normalized = data.map(normalizeTransaction);
    setWorkspace((current) => ({ ...current, transactions: [...normalized, ...current.transactions] }));
  }, [userId]);

  return {
    workspace,
    loading,
    loadError,
    refresh,
    create,
    update,
    remove,
    restore,
    importCsvTransactions,
  };
}
