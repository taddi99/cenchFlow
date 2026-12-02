import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import { AlertTriangle, Loader2, LogOut, Shield, Undo2, User } from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { FinanceErrorBoundary } from './components/ErrorBoundary';
import { BudgetsPage } from './components/BudgetsPage';
import { NotesPage } from './components/NotesPage';
import { TransactionsPage } from './components/TransactionsPage';
import { formatMinorUnits, SUPPORTED_CURRENCIES } from './lib/money';
import { convertLegacyWorkspace, importWorkspace } from './lib/workspaceApi';
import { useWorkspace } from './hooks/useWorkspace';
import { isSupabaseConfigured, supabase } from './supabase';

const LEGACY_STORAGE_KEY = 'cenchflow-workspace-v1';
const AUTH_REDIRECT_URL = import.meta.env.VITE_APP_URL?.trim() || window.location.origin;

function getLegacyWorkspace() {
  try {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return { data: null, error: '' };
    const data = JSON.parse(raw);
    const valid = data
      && Array.isArray(data.transactions)
      && Array.isArray(data.budgets)
      && Array.isArray(data.notes);
    return valid
      ? { data, error: '' }
      : { data: null, error: 'Previous browser data was found but could not be read as a valid workspace.' };
  } catch (error) {
    console.error('Unable to read the previous CenchFlow workspace:', error);
    return { data: null, error: 'Previous browser data could not be read. It has not been changed.' };
  }
}

function downloadLegacyBackup(data) {
  const contents = JSON.stringify(data, null, 2);
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'cenchflow-previous-browser-data.json';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function hasLocalStorageValue(key) {
  try {
    return Boolean(window.localStorage.getItem(key));
  } catch (error) {
    console.error('Unable to access CenchFlow browser storage:', error);
    return false;
  }
}

const formatDateLabel = (date) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
  month: 'short',
  day: 'numeric',
});

function AppContent() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [workspaceError, setWorkspaceError] = useState('');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [currency, setCurrency] = useState('USD');
  const [privacyMode, setPrivacyMode] = useState(false);
  const [undoEntry, setUndoEntry] = useState(null);
  const [legacy] = useState(getLegacyWorkspace);
  const [legacyBusy, setLegacyBusy] = useState(false);
  const [legacyMessage, setLegacyMessage] = useState('');
  const undoTimer = useRef(null);

  const {
    workspace,
    loading: workspaceLoading,
    loadError,
    refresh,
    create,
    update,
    remove,
    restore,
    importCsvTransactions,
  } = useWorkspace(user);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return undefined;
    }

    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user || null);
      setAuthError('');
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setIsAuthOpen(true);
      }
    });

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setAuthError(error.message);
        setUser(data.session?.user || null);
        setAuthReady(true);
      })
      .catch((error) => {
        if (!active) return;
        setAuthError(error.message || 'Unable to verify your sign-in session.');
        setAuthReady(true);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => () => {
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
  }, []);

  useEffect(() => {
    if (!undoEntry) return undefined;
    undoTimer.current = window.setTimeout(() => setUndoEntry(null), 8000);
    return () => {
      if (undoTimer.current) window.clearTimeout(undoTimer.current);
    };
  }, [undoEntry]);

  const executeWorkspaceAction = async (action) => {
    setWorkspaceError('');
    try {
      await action();
      return '';
    } catch (error) {
      const message = error.message || 'Unable to save your change.';
      setWorkspaceError(message);
      return message;
    }
  };

  const authenticate = async ({ email, password, name, isSignUp }) => {
    if (!supabase) return { error: 'Add your Supabase URL and publishable/anon key to .env.local, then restart Vite.' };
    setAuthBusy(true);
    setAuthError('');
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: name.trim() },
            emailRedirectTo: AUTH_REDIRECT_URL,
          },
        });
        if (error) throw error;
        if (!data.session) {
          if (data.user?.identities?.length === 0) {
            return { message: 'An account with this email may already exist. Try signing in or resetting your password.' };
          }
          return { message: 'Confirmation email requested. Check your spam folder; if it does not arrive, check the project’s Supabase SMTP settings.' };
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      setIsPasswordRecovery(false);
      return {};
    } catch (error) {
      const message = error.message || 'Authentication failed.';
      setAuthError(message);
      return { error: message };
    } finally {
      setAuthBusy(false);
    }
  };

  const sendPasswordReset = async (email) => {
    if (!supabase) return { error: 'Supabase is not configured.' };
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: AUTH_REDIRECT_URL });
      if (error) throw error;
      return {};
    } catch (error) {
      return { error: error.message || 'Unable to send a password reset email.' };
    } finally {
      setAuthBusy(false);
    }
  };

  const updatePassword = async (password) => {
    if (!supabase) return { error: 'Supabase is not configured.' };
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setIsPasswordRecovery(false);
      setIsAuthOpen(false);
      return {};
    } catch (error) {
      return { error: error.message || 'Unable to update your password.' };
    } finally {
      setAuthBusy(false);
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setWorkspaceError(error.message || 'Unable to sign out.');
  };

  const handleCreate = (kind) => (record) => executeWorkspaceAction(() => create(kind, record));
  const handleUpdate = (kind) => (record) => executeWorkspaceAction(() => update(kind, record));

  const handleDelete = async (kind, record) => {
    const error = await executeWorkspaceAction(() => remove(kind, record));
    if (!error) setUndoEntry({ kind, record });
    return error;
  };

  const undoDelete = async () => {
    if (!undoEntry) return;
    const entry = undoEntry;
    const error = await executeWorkspaceAction(() => restore(entry.kind, entry.record));
    if (!error) setUndoEntry(null);
  };

  const handleImportBackup = async (backup) => executeWorkspaceAction(async () => {
    if (!supabase || !user) throw new Error('Sign in before importing a backup.');
    await importWorkspace(user.id, backup);
    await refresh();
  });

  const handleImportCsv = async (rows) => executeWorkspaceAction(() => importCsvTransactions(rows));

  const importLegacy = async () => {
    if (!legacy.data || !user || !supabase) return;
    const marker = `cenchflow-legacy-imported:${user.id}`;
    if (hasLocalStorageValue(marker)) {
      setLegacyMessage('This browser workspace has already been imported for this account.');
      return;
    }
    setLegacyBusy(true);
    setLegacyMessage('');
    let markerWarning = '';
    const error = await executeWorkspaceAction(async () => {
      const backup = convertLegacyWorkspace(legacy.data);
      await importWorkspace(user.id, backup);
      await refresh();
      try {
        window.localStorage.setItem(marker, 'true');
      } catch (storageError) {
        console.error('Workspace imported but the local migration marker could not be saved:', storageError);
        markerWarning = 'The import succeeded, but this browser could not save the import marker. Avoid importing the same local data again.';
      }
    });
    if (!error) {
      setLegacyMessage(markerWarning || 'Previous browser data imported. The original local copy has been left untouched.');
    }
    setLegacyBusy(false);
  };

  const fullName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Account';
  const selectedTransactions = workspace.transactions.filter((transaction) => transaction.currency === currency);
  const expenses = selectedTransactions.filter((transaction) => transaction.type === 'expense');
  const totalIncome = selectedTransactions
    .filter((transaction) => transaction.type === 'income')
    .reduce((sum, transaction) => sum + transaction.amountMinor, 0);
  const totalExpense = expenses.reduce((sum, transaction) => sum + transaction.amountMinor, 0);
  const balance = totalIncome - totalExpense;

  const trendData = useMemo(() => {
    const totalsByDate = new Map();
    selectedTransactions.forEach((transaction) => {
      if (!totalsByDate.has(transaction.date)) {
        totalsByDate.set(transaction.date, { date: transaction.date, income: 0, expense: 0 });
      }
      totalsByDate.get(transaction.date)[transaction.type] += transaction.amountMinor;
    });
    return [...totalsByDate.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-7)
      .map((item) => ({ ...item, date: formatDateLabel(item.date) }));
  }, [selectedTransactions]);

  const categoryData = useMemo(() => {
    const totalsByCategory = new Map();
    expenses.forEach(({ category, amountMinor }) => {
      totalsByCategory.set(category, (totalsByCategory.get(category) || 0) + amountMinor);
    });
    return [...totalsByCategory.entries()].map(([name, value]) => ({ name, value }));
  }, [expenses]);

  const chartColors = ['#34D399', '#F59E0B', '#60A5FA', '#A78BFA', '#F472B6', '#22D3EE'];
  const formatCurrency = (value, code) => privacyMode ? '••••••' : formatMinorUnits(value, code);
  const formatMoney = (value) => formatCurrency(value, currency);
  const displayName = (record) => record.title || record.description || record.category;
  const isLegacyImported = user && hasLocalStorageValue(`cenchflow-legacy-imported:${user.id}`);

  return (
    <div className="min-h-screen bg-[#0B1220] pb-12 font-sans text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-[#111827]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-8">
            <button onClick={() => setActiveTab('dashboard')} className="text-xl font-bold tracking-tight text-brand-300">
              CenchFlow
            </button>
            {user && (
              <nav className="hidden gap-1 md:flex" aria-label="Main navigation">
                {['dashboard', 'transactions', 'budgets', 'notes'].map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    aria-current={activeTab === tab ? 'page' : undefined}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
                      activeTab === tab
                        ? 'border border-brand-500/30 bg-brand-950/60 text-brand-300'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </nav>
            )}
          </div>

          <div className="flex items-center gap-3">
            {user && (
              <>
                <select
                  aria-label="Reporting currency"
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value)}
                  className="rounded-lg border border-slate-700 bg-[#1F2937] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  {SUPPORTED_CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
                </select>
                <button
                  onClick={() => setPrivacyMode((enabled) => !enabled)}
                  className="rounded-lg border border-slate-700 bg-[#1F2937] p-2 text-slate-400 hover:text-white"
                  title={privacyMode ? 'Turn off privacy mode' : 'Turn on privacy mode'}
                  aria-label={privacyMode ? 'Turn off privacy mode' : 'Turn on privacy mode'}
                  aria-pressed={privacyMode}
                >
                  <Shield className={`h-4 w-4 ${privacyMode ? 'text-brand-300' : ''}`} />
                </button>
              </>
            )}
            {user ? (
              <div className="flex items-center gap-3 border-l border-slate-800 pl-3">
                <span className="hidden max-w-36 truncate text-xs font-medium text-slate-300 sm:inline">{fullName}</span>
                <button onClick={signOut} className="rounded-lg border border-slate-700 bg-[#1F2937] p-2 text-slate-400 hover:text-red-400" title="Sign out" aria-label="Sign out">
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button onClick={() => { setIsAuthOpen(true); setAuthError(''); }} className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-500">
                <User className="h-3.5 w-3.5" />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
        {user && (
          <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2 md:hidden" aria-label="Mobile navigation">
            {['dashboard', 'transactions', 'budgets', 'notes'].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                aria-current={activeTab === tab ? 'page' : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize ${
                  activeTab === tab ? 'bg-brand-950/60 text-brand-300' : 'text-slate-400'
                }`}
              >
                {tab}
              </button>
            ))}
          </nav>
        )}
      </header>

      <main className="mx-auto mt-6 max-w-7xl px-4">
        {!isSupabaseConfigured && (
          <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-warning-500/30 bg-warning-950/30 px-4 py-3 text-sm text-warning-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>Supabase is not configured. Copy <code>.env.example</code> to <code>.env.local</code>, add your project URL and publishable/anon key, then restart Vite.</p>
          </div>
        )}
        {workspaceError && <div role="alert" className="mb-5 rounded-xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">{workspaceError}</div>}
        {loadError && (
          <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">
            <span>{loadError}</span>
            <button onClick={refresh} className="rounded-lg border border-red-400/30 px-3 py-1.5 text-xs font-semibold hover:bg-red-900/40">Retry</button>
          </div>
        )}
        {legacy.error && <div role="alert" className="mb-5 rounded-xl border border-warning-500/30 bg-warning-950/30 px-4 py-3 text-sm text-warning-200">{legacy.error}</div>}

        {!authReady ? (
          <div className="flex min-h-[50vh] items-center justify-center gap-3 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" /> Checking your secure session…
          </div>
        ) : !user ? (
          <section className="mx-auto mt-12 max-w-xl rounded-2xl border border-slate-800 bg-[#111827] p-8 text-center shadow-xl">
            <Shield className="mx-auto h-9 w-9 text-brand-300" />
            <h1 className="mt-4 text-2xl font-bold text-white">Your finances, private by design</h1>
            <p className="mt-2 text-sm leading-6 text-slate-400">Sign in to load your own transactions, budgets, and notes securely from Supabase. No sample transactions are mixed into your totals.</p>
            {authError && <p role="alert" className="mt-4 text-sm text-red-300">{authError}</p>}
            <button onClick={() => { setIsAuthOpen(true); setAuthError(''); }} className="mt-6 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-500">
              Sign in or create account
            </button>
          </section>
        ) : workspaceLoading ? (
          <div className="flex min-h-[50vh] items-center justify-center gap-3 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" /> Loading your workspace…
          </div>
        ) : (
          <>
            {legacy.data && !isLegacyImported && (
              <section className="mb-5 rounded-xl border border-brand-500/30 bg-brand-950/30 p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-sm font-semibold text-brand-200">Previous browser data found</h2>
                    <p className="mt-1 text-xs text-slate-400">Import your old local workspace into this account. Seed/demo records are excluded; the original local copy stays untouched.</p>
                    {legacyMessage && <p role="status" className="mt-2 text-xs text-positive-300">{legacyMessage}</p>}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button onClick={() => downloadLegacyBackup(legacy.data)} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800">Download old data</button>
                    <button disabled={legacyBusy} onClick={importLegacy} className="rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-500 disabled:opacity-60">
                      {legacyBusy ? 'Importing…' : 'Import old data'}
                    </button>
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'dashboard' && (
              <>
                <section className="mb-6 rounded-2xl border border-brand-500/30 bg-gradient-to-br from-[#183654] via-[#15304D] to-[#111827] p-6 shadow-xl">
                  <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-brand-200">Net balance · {currency}</p>
                      <h1 className="mt-1 text-3xl font-extrabold text-white md:text-4xl">{formatMoney(balance)}</h1>
                      <p className="mt-2 text-xs text-slate-300">Only {currency} transactions are included. No exchange rate conversion is applied.</p>
                    </div>
                    <div className="flex gap-4">
                      <div className="rounded-xl border border-positive-400/20 bg-black/20 p-3">
                        <p className="text-xs font-medium text-positive-300">Income</p>
                        <p className="mt-0.5 text-lg font-bold text-white">{formatMoney(totalIncome)}</p>
                      </div>
                      <div className="rounded-xl border border-warning-400/20 bg-black/20 p-3">
                        <p className="text-xs font-medium text-warning-300">Expenses</p>
                        <p className="mt-0.5 text-lg font-bold text-white">{formatMoney(totalExpense)}</p>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
                  <div className="rounded-xl border border-slate-800 bg-[#111827] p-5 lg:col-span-2">
                    <h2 className="mb-4 text-sm font-semibold text-slate-300">Cash flow trend · {currency}</h2>
                    {trendData.length ? (
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={trendData}>
                            <defs>
                              <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#34D399" stopOpacity={0.28} />
                                <stop offset="95%" stopColor="#34D399" stopOpacity={0} />
                              </linearGradient>
                              <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.25} />
                                <stop offset="95%" stopColor="#F59E0B" stopOpacity={0} />
                              </linearGradient>
                            </defs>
                            <XAxis dataKey="date" stroke="#64748B" fontSize={12} />
                            <YAxis tickFormatter={(value) => formatMoney(value)} stroke="#64748B" fontSize={12} />
                            <Tooltip
                              formatter={(value) => formatMoney(value)}
                              contentStyle={{ backgroundColor: '#111827', borderColor: '#334155', color: '#E2E8F0' }}
                            />
                            <Area type="monotone" dataKey="income" name="Income" stroke="#34D399" strokeWidth={2} fill="url(#incomeGrad)" />
                            <Area type="monotone" dataKey="expense" name="Expenses" stroke="#F59E0B" strokeWidth={2} fill="url(#expenseGrad)" />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    ) : <p className="py-16 text-center text-sm text-slate-500">Add transactions in {currency} to see your cash flow.</p>}
                  </div>

                  <div className="flex flex-col rounded-xl border border-slate-800 bg-[#111827] p-5">
                    <h2 className="mb-2 text-sm font-semibold text-slate-300">Expense breakdown · {currency}</h2>
                    {categoryData.length ? (
                      <>
                        <div className="h-52">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie data={categoryData} innerRadius={55} outerRadius={82} paddingAngle={3} dataKey="value" nameKey="name">
                                {categoryData.map((item, index) => <Cell key={item.name} fill={chartColors[index % chartColors.length]} />)}
                              </Pie>
                              <Tooltip
                                formatter={(value) => formatMoney(value)}
                                contentStyle={{ backgroundColor: '#111827', borderColor: '#334155', color: '#E2E8F0' }}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-slate-400">
                          {categoryData.map((item, index) => (
                            <span key={item.name} className="flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: chartColors[index % chartColors.length] }} />
                              {item.name}
                            </span>
                          ))}
                        </div>
                      </>
                    ) : <p className="py-16 text-center text-sm text-slate-500">No {currency} expense data yet.</p>}
                  </div>
                </section>

                <section className="rounded-xl border border-slate-800 bg-[#111827] p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-300">Recent transactions · {currency}</h2>
                    <button onClick={() => setActiveTab('transactions')} className="text-xs font-medium text-brand-300 hover:text-brand-200">
                      View all ({selectedTransactions.length})
                    </button>
                  </div>
                  {selectedTransactions.length ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm text-slate-300">
                        <thead className="bg-[#1F2937] text-xs uppercase text-slate-400">
                          <tr>
                            <th className="rounded-l-lg p-3">Description</th>
                            <th className="p-3">Category</th>
                            <th className="p-3">Date</th>
                            <th className="rounded-r-lg p-3 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {[...selectedTransactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map((transaction) => (
                            <tr key={transaction.id}>
                              <td className="p-3 font-medium text-white">{transaction.description}</td>
                              <td className="p-3 text-slate-400">{transaction.category}</td>
                              <td className="p-3 text-slate-400">{transaction.date}</td>
                              <td className={`p-3 text-right font-semibold ${transaction.type === 'income' ? 'text-positive-300' : 'text-warning-300'}`}>
                                {transaction.type === 'income' ? '+' : '-'}{formatMoney(transaction.amountMinor)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="py-8 text-center text-sm text-slate-500">No transactions in {currency} yet.</p>}
                </section>
              </>
            )}
            {activeTab === 'transactions' && (
              <TransactionsPage
                transactions={workspace.transactions}
                defaultCurrency={currency}
                workspace={workspace}
                formatAmount={formatCurrency}
                onCreate={handleCreate('transactions')}
                onUpdate={handleUpdate('transactions')}
                onDelete={(record) => handleDelete('transactions', record)}
                onImportCsv={handleImportCsv}
                onImportBackup={handleImportBackup}
              />
            )}
            {activeTab === 'budgets' && (
              <BudgetsPage
                budgets={workspace.budgets}
                transactions={workspace.transactions}
                selectedCurrency={currency}
                formatAmount={formatCurrency}
                onCreate={handleCreate('budgets')}
                onUpdate={handleUpdate('budgets')}
                onDelete={(record) => handleDelete('budgets', record)}
              />
            )}
            {activeTab === 'notes' && (
              <NotesPage
                notes={workspace.notes}
                onCreate={handleCreate('notes')}
                onUpdate={handleUpdate('notes')}
                onDelete={(record) => handleDelete('notes', record)}
              />
            )}
          </>
        )}
      </main>

      {undoEntry && (
        <div role="status" className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-slate-700 bg-[#1F2937] px-4 py-3 shadow-xl">
          <span className="truncate text-sm text-slate-200">Deleted {displayName(undoEntry.record)}.</span>
          <button onClick={undoDelete} className="flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-brand-300 hover:bg-slate-700">
            <Undo2 className="h-4 w-4" /> Undo
          </button>
        </div>
      )}

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => {
          setIsAuthOpen(false);
          setIsPasswordRecovery(false);
          setAuthError('');
        }}
        onAuthenticate={authenticate}
        onResetPassword={sendPasswordReset}
        onUpdatePassword={updatePassword}
        isPasswordRecovery={isPasswordRecovery}
        isSubmitting={authBusy}
        authError={authError}
      />
    </div>
  );
}

export default function App() {
  return (
    <FinanceErrorBoundary>
      <AppContent />
    </FinanceErrorBoundary>
  );
}
