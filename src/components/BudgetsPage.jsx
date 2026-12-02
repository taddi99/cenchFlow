import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { formatDecimalAmount, parseAmountToMinorUnits, SUPPORTED_CURRENCIES } from '../lib/money';

const fieldClass = 'mt-1 w-full rounded-lg border border-slate-700 bg-[#1F2937] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500';
const buttonClass = 'rounded-lg px-3 py-2 text-sm font-semibold transition-colors';

function BudgetForm({ budget, categories, defaultCurrency, onSubmit, onCancel }) {
  const [category, setCategory] = useState(budget?.category || '');
  const [currency, setCurrency] = useState(budget?.currency || defaultCurrency);
  const [limit, setLimit] = useState(budget ? formatDecimalAmount(budget.limitMinor, budget.currency) : '');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    let limitMinor;
    try {
      limitMinor = parseAmountToMinorUnits(limit, currency);
    } catch (validationError) {
      setError(validationError.message);
      return;
    }
    if (!category.trim()) {
      setError('A budget category is required.');
      return;
    }
    setIsSaving(true);
    const saveError = await onSubmit({ ...(budget || {}), category: category.trim(), currency, limitMinor });
    setIsSaving(false);
    if (saveError) setError(saveError);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="budget-form-title" className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#111827] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 id="budget-form-title" className="text-lg font-bold text-white">{budget ? 'Edit budget' : 'Create budget'}</h2>
            <p className="mt-1 text-sm text-slate-400">Set a monthly limit in one currency.</p>
          </div>
          <button type="button" onClick={onCancel} aria-label="Close dialog" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-300">
            Category
            <input autoFocus required maxLength={40} list="budget-categories" value={category} onChange={(event) => setCategory(event.target.value)} placeholder="e.g. Groceries" className={fieldClass} />
            <datalist id="budget-categories">
              {categories.map((item) => <option key={item} value={item} />)}
            </datalist>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-300">
              Monthly limit
              <input required type="number" min="0.01" step="0.01" value={limit} onChange={(event) => setLimit(event.target.value)} placeholder="0.00" className={fieldClass} />
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-300">
              Currency
              <select value={currency} onChange={(event) => setCurrency(event.target.value)} className={fieldClass}>
                {SUPPORTED_CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
              </select>
            </label>
          </div>
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onCancel} className={`${buttonClass} border border-slate-700 text-slate-300 hover:bg-slate-800`}>Cancel</button>
            <button disabled={isSaving} type="submit" className={`${buttonClass} bg-brand-600 text-white hover:bg-brand-500 disabled:opacity-60`}>
              {isSaving ? 'Saving…' : budget ? 'Save changes' : 'Create budget'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function BudgetsPage({ budgets, transactions, selectedCurrency, formatAmount, onCreate, onUpdate, onDelete }) {
  const [editingBudget, setEditingBudget] = useState(null);
  const [isCreating, setIsCreating] = useState(false);
  const monthPrefix = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const selectedBudgets = budgets.filter((budget) => budget.currency === selectedCurrency);

  const categories = useMemo(
    () => [...new Set(transactions.filter((transaction) => transaction.type === 'expense').map((transaction) => transaction.category))],
    [transactions],
  );
  const spendingByCategory = useMemo(() => transactions
    .filter((transaction) => transaction.type === 'expense'
      && transaction.currency === selectedCurrency
      && transaction.date.startsWith(monthPrefix))
    .reduce((totals, transaction) => {
      totals[transaction.category] = (totals[transaction.category] || 0) + transaction.amountMinor;
      return totals;
    }, {}), [transactions, monthPrefix, selectedCurrency]);
  const totalBudget = selectedBudgets.reduce((sum, budget) => sum + budget.limitMinor, 0);
  const totalSpent = selectedBudgets.reduce((sum, budget) => sum + (spendingByCategory[budget.category] || 0), 0);

  const submitBudget = async (budget) => {
    const duplicate = budgets.some((item) => item.id !== budget.id
      && item.currency === budget.currency
      && item.category.toLowerCase() === budget.category.toLowerCase());
    if (duplicate) return 'A budget already exists for this category and currency.';
    const error = editingBudget ? await onUpdate(budget) : await onCreate(budget);
    if (!error) {
      setEditingBudget(null);
      setIsCreating(false);
    }
    return error;
  };

  return (
    <section>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-300">Monthly planning</p>
          <h1 className="mt-1 text-2xl font-bold text-white">Budgets</h1>
          <p className="mt-1 text-sm text-slate-400">Monthly spending in {selectedCurrency}. Other currencies are kept separate.</p>
        </div>
        <button onClick={() => setIsCreating(true)} className="flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-500">
          <Plus className="h-4 w-4" /> Add budget
        </button>
      </div>

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Total budgeted</p>
          <p className="mt-2 text-xl font-bold text-white">{formatAmount(totalBudget, selectedCurrency)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Spent in budgets</p>
          <p className="mt-2 text-xl font-bold text-warning-300">{formatAmount(totalSpent, selectedCurrency)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Remaining</p>
          <p className={`mt-2 text-xl font-bold ${totalBudget - totalSpent < 0 ? 'text-red-400' : 'text-positive-300'}`}>
            {formatAmount(totalBudget - totalSpent, selectedCurrency)}
          </p>
        </div>
      </div>

      {selectedBudgets.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {selectedBudgets.map((budget) => {
            const spent = spendingByCategory[budget.category] || 0;
            const percentage = budget.limitMinor > 0 ? (spent / budget.limitMinor) * 100 : 0;
            const isOver = percentage > 100;
            return (
              <article key={budget.id} className="rounded-xl border border-slate-800 bg-[#111827] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-white">{budget.category}</h2>
                    <p className="mt-1 text-xs text-slate-500">Monthly limit: {formatAmount(budget.limitMinor, budget.currency)}</p>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => setEditingBudget(budget)} aria-label={`Edit ${budget.category} budget`} className="rounded-md p-2 text-slate-400 hover:bg-slate-700 hover:text-brand-300">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => onDelete(budget)} aria-label={`Delete ${budget.category} budget`} className="rounded-md p-2 text-slate-400 hover:bg-slate-700 hover:text-red-400">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-5 flex items-end justify-between gap-2">
                  <p className={`text-lg font-bold ${isOver ? 'text-red-400' : 'text-white'}`}>
                    {formatAmount(spent, budget.currency)} <span className="text-xs font-normal text-slate-500">spent</span>
                  </p>
                  <p className={`text-xs font-medium ${isOver ? 'text-red-400' : 'text-slate-400'}`}>
                    {isOver
                      ? `${formatAmount(spent - budget.limitMinor, budget.currency)} over limit`
                      : `${formatAmount(budget.limitMinor - spent, budget.currency)} remaining`}
                  </p>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${isOver ? 'bg-red-500' : percentage >= 80 ? 'bg-warning-400' : 'bg-positive-500'}`}
                    style={{ width: `${Math.min(percentage, 100)}%` }}
                    role="progressbar"
                    aria-label={`${budget.category} budget used`}
                    aria-valuenow={Math.min(Math.round(percentage), 100)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  />
                </div>
                <p className={`mt-2 text-xs ${isOver ? 'text-red-300' : percentage >= 80 ? 'text-warning-300' : 'text-slate-500'}`}>
                  {Math.round(percentage)}% used{isOver ? ' · Over budget' : percentage >= 80 ? ' · Approaching limit' : ''}
                </p>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-700 bg-[#111827] py-12 text-center">
          <p className="text-sm font-medium text-slate-300">{budgets.length ? `No ${selectedCurrency} budgets yet` : 'No budgets yet'}</p>
          <p className="mt-1 text-sm text-slate-500">Create a monthly category limit to start planning.</p>
        </div>
      )}

      {(isCreating || editingBudget) && (
        <BudgetForm
          key={editingBudget?.id || 'new'}
          budget={editingBudget}
          categories={categories}
          defaultCurrency={selectedCurrency}
          onSubmit={submitBudget}
          onCancel={() => {
            setIsCreating(false);
            setEditingBudget(null);
          }}
        />
      )}
    </section>
  );
}
