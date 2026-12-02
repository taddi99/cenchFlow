import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { parseAmountToMinorUnits, SUPPORTED_CURRENCIES } from '../lib/money';
import { WorkspaceTools } from './WorkspaceTools';

const fieldClass = 'mt-1 w-full rounded-lg border border-slate-700 bg-[#1F2937] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';
const buttonClass = 'rounded-lg px-3 py-2 text-sm font-semibold transition-colors';
const PAGE_SIZE = 10;

function localDateValue() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function TransactionForm({ transaction, categories, defaultCurrency, onSubmit, onCancel }) {
  const [description, setDescription] = useState(transaction?.description || '');
  const [amount, setAmount] = useState(transaction
    ? (transaction.amountMinor / (10 ** new Intl.NumberFormat('en', { style: 'currency', currency: transaction.currency }).resolvedOptions().maximumFractionDigits)).toFixed(new Intl.NumberFormat('en', { style: 'currency', currency: transaction.currency }).resolvedOptions().maximumFractionDigits)
    : '');
  const [currency, setCurrency] = useState(transaction?.currency || defaultCurrency);
  const [type, setType] = useState(transaction?.type || 'expense');
  const [category, setCategory] = useState(transaction?.category || '');
  const [date, setDate] = useState(transaction?.date || localDateValue());
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    let amountMinor;
    try {
      amountMinor = parseAmountToMinorUnits(amount, currency);
    } catch (validationError) {
      setError(validationError.message);
      return;
    }
    if (!description.trim() || !category.trim() || !date) {
      setError('Description, category, and date are required.');
      return;
    }

    setIsSaving(true);
    const saveError = await onSubmit({
      ...(transaction || {}),
      description: description.trim(),
      amountMinor,
      currency,
      type,
      category: category.trim(),
      date,
    });
    setIsSaving(false);
    if (saveError) setError(saveError);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="transaction-form-title" className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#111827] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 id="transaction-form-title" className="text-lg font-bold text-white">{transaction ? 'Edit transaction' : 'Add transaction'}</h2>
            <p className="mt-1 text-sm text-slate-400">Amounts are saved in minor currency units.</p>
          </div>
          <button type="button" onClick={onCancel} aria-label="Close dialog" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-300">
            Description
            <input autoFocus required maxLength={100} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="e.g. Monthly salary" className={fieldClass} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-300">
              Amount
              <input required type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" className={fieldClass} />
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-300">
              Currency
              <select value={currency} onChange={(event) => setCurrency(event.target.value)} className={fieldClass}>
                {SUPPORTED_CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
              </select>
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-300">
              Type
              <select value={type} onChange={(event) => setType(event.target.value)} className={fieldClass}>
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-300">
              Category
              <input required maxLength={40} list="transaction-categories" value={category} onChange={(event) => setCategory(event.target.value)} placeholder="e.g. Groceries" className={fieldClass} />
              <datalist id="transaction-categories">
                {categories.map((item) => <option key={item} value={item} />)}
              </datalist>
            </label>
          </div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-300">
            Date
            <input required type="date" value={date} onChange={(event) => setDate(event.target.value)} className={fieldClass} />
          </label>
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onCancel} className={`${buttonClass} border border-slate-700 text-slate-300 hover:bg-slate-800`}>Cancel</button>
            <button disabled={isSaving} type="submit" className={`${buttonClass} bg-brand-600 text-white hover:bg-brand-500 disabled:opacity-60`}>
              {isSaving ? 'Saving…' : transaction ? 'Save changes' : 'Add transaction'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function TransactionsPage({
  transactions,
  defaultCurrency,
  workspace,
  formatAmount,
  onCreate,
  onUpdate,
  onDelete,
  onImportCsv,
  onImportBackup,
}) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [currencyFilter, setCurrencyFilter] = useState('all');
  const [sortBy, setSortBy] = useState('date');
  const [sortDirection, setSortDirection] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [formTransaction, setFormTransaction] = useState(null);
  const [isCreating, setIsCreating] = useState(false);

  const categories = useMemo(
    () => [...new Set(transactions.map((transaction) => transaction.category))].sort((a, b) => a.localeCompare(b)),
    [transactions],
  );
  const currencies = useMemo(
    () => [...new Set(transactions.map((transaction) => transaction.currency))].sort(),
    [transactions],
  );
  const filteredTransactions = useMemo(() => {
    const matches = transactions
      .filter((transaction) => typeFilter === 'all' || transaction.type === typeFilter)
      .filter((transaction) => categoryFilter === 'all' || transaction.category === categoryFilter)
      .filter((transaction) => currencyFilter === 'all' || transaction.currency === currencyFilter)
      .filter((transaction) => `${transaction.description} ${transaction.category}`.toLowerCase().includes(search.trim().toLowerCase()));
    return matches.sort((a, b) => {
      const direction = sortDirection === 'asc' ? 1 : -1;
      if (sortBy === 'amount' && a.currency !== b.currency) {
        return a.currency.localeCompare(b.currency) * direction;
      }
      const left = sortBy === 'amount' ? a.amountMinor : sortBy === 'description' ? a.description.toLowerCase() : a.date;
      const right = sortBy === 'amount' ? b.amountMinor : sortBy === 'description' ? b.description.toLowerCase() : b.date;
      return (left < right ? -1 : left > right ? 1 : 0) * direction;
    });
  }, [transactions, typeFilter, categoryFilter, currencyFilter, search, sortBy, sortDirection]);
  const pageCount = Math.max(1, Math.ceil(filteredTransactions.length / PAGE_SIZE));
  const visibleTransactions = filteredTransactions.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, typeFilter, categoryFilter, currencyFilter, sortBy, sortDirection]);
  useEffect(() => {
    if (currentPage > pageCount) setCurrentPage(pageCount);
  }, [currentPage, pageCount]);

  const submitForm = async (transaction) => {
    const saveError = formTransaction ? await onUpdate(transaction) : await onCreate(transaction);
    if (!saveError) {
      setFormTransaction(null);
      setIsCreating(false);
    }
    return saveError;
  };

  return (
    <section>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-300">Your activity</p>
          <h1 className="mt-1 text-2xl font-bold text-white">Transactions</h1>
          <p className="mt-1 text-sm text-slate-400">Organize income and spending across supported currencies.</p>
        </div>
        <button onClick={() => setIsCreating(true)} className="flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-500">
          <Plus className="h-4 w-4" /> Add transaction
        </button>
      </div>

      <WorkspaceTools workspace={workspace} onImportCsv={onImportCsv} onImportBackup={onImportBackup} />

      <div className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="relative block lg:col-span-2">
            <span className="sr-only">Search transactions</span>
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search description or category" className={`${fieldClass} mt-0 pl-9`} />
          </label>
          <select aria-label="Filter by type" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className={`${fieldClass} mt-0`}>
            <option value="all">All types</option>
            <option value="income">Income</option>
            <option value="expense">Expenses</option>
          </select>
          <select aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className={`${fieldClass} mt-0`}>
            <option value="all">All categories</option>
            {categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          <select aria-label="Filter by currency" value={currencyFilter} onChange={(event) => setCurrencyFilter(event.target.value)} className={`${fieldClass} mt-0`}>
            <option value="all">All currencies</option>
            {currencies.map((code) => <option key={code} value={code}>{code}</option>)}
          </select>
          <select aria-label="Sort transactions" value={sortBy} onChange={(event) => setSortBy(event.target.value)} className={`${fieldClass} mt-0`}>
            <option value="date">Sort: date</option>
            <option value="amount">Sort: amount</option>
            <option value="description">Sort: description</option>
          </select>
          <button
            type="button"
            onClick={() => setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc')}
            className="rounded-lg border border-slate-700 bg-[#1F2937] px-3 py-2 text-sm text-slate-300 hover:border-brand-500/60 hover:text-white"
          >
            {sortDirection === 'asc' ? 'Ascending' : 'Descending'}
          </button>
        </div>

        <p className="mb-3 text-xs text-slate-500" aria-live="polite">
          {filteredTransactions.length} {filteredTransactions.length === 1 ? 'transaction' : 'transactions'}
        </p>
        {visibleTransactions.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm text-slate-300">
                <thead className="bg-[#1F2937] text-xs uppercase text-slate-400">
                  <tr>
                    <th className="rounded-l-lg p-3">Description</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Currency</th>
                    <th className="p-3 text-right">Amount</th>
                    <th className="rounded-r-lg p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {visibleTransactions.map((transaction) => (
                    <tr key={transaction.id} className="hover:bg-slate-800/30">
                      <td className="p-3 font-medium text-white">{transaction.description}</td>
                      <td className="p-3 text-slate-400">{transaction.category}</td>
                      <td className="p-3 text-slate-400">{transaction.date}</td>
                      <td className="p-3 text-slate-400">{transaction.currency}</td>
                      <td className={`p-3 text-right font-semibold ${transaction.type === 'income' ? 'text-positive-300' : 'text-warning-300'}`}>
                        {transaction.type === 'income' ? '+' : '-'}{formatAmount(transaction.amountMinor, transaction.currency)}
                      </td>
                      <td className="p-3">
                        <div className="flex justify-end gap-1">
                          <button onClick={() => setFormTransaction(transaction)} aria-label={`Edit ${transaction.description}`} className="rounded-md p-2 text-slate-400 hover:bg-slate-700 hover:text-brand-300">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button onClick={() => onDelete(transaction)} aria-label={`Delete ${transaction.description}`} className="rounded-md p-2 text-slate-400 hover:bg-slate-700 hover:text-red-400">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-4">
              <p className="text-xs text-slate-500">Page {currentPage} of {pageCount}</p>
              <div className="flex gap-2">
                <button disabled={currentPage === 1} onClick={() => setCurrentPage((page) => page - 1)} aria-label="Previous page" className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800 disabled:opacity-40">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button disabled={currentPage === pageCount} onClick={() => setCurrentPage((page) => page + 1)} aria-label="Next page" className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800 disabled:opacity-40">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-700 py-12 text-center">
            <p className="text-sm font-medium text-slate-300">{transactions.length ? 'No matching transactions' : 'No transactions yet'}</p>
            <p className="mt-1 text-sm text-slate-500">{transactions.length ? 'Try another search or filter.' : 'Add your first transaction to start tracking your finances.'}</p>
          </div>
        )}
      </div>

      {(isCreating || formTransaction) && (
        <TransactionForm
          key={formTransaction?.id || 'new'}
          transaction={formTransaction}
          categories={categories}
          defaultCurrency={defaultCurrency}
          onSubmit={submitForm}
          onCancel={() => {
            setIsCreating(false);
            setFormTransaction(null);
          }}
        />
      )}
    </section>
  );
}
