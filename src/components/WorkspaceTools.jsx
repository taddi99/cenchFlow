import React, { useRef, useState } from 'react';
import { Download, FileUp, Upload } from 'lucide-react';
import { createTransactionsCsv, parseTransactionsCsv } from '../lib/csv';
import { formatDecimalAmount } from '../lib/money';
import { createWorkspaceBackup } from '../lib/workspaceApi';

const buttonClass = 'inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#1F2937] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-brand-500/60 hover:text-white';
const MAX_FILE_SIZE = 5 * 1024 * 1024;

function downloadFile(filename, contents, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function WorkspaceTools({ workspace, onImportCsv, onImportBackup }) {
  const csvInput = useRef(null);
  const backupInput = useRef(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const importFile = async (event, kind) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setError('');
    setMessage('');
    if (file.size > MAX_FILE_SIZE) {
      setError('Files must be 5 MB or smaller.');
      return;
    }

    setBusy(true);
    try {
      const contents = await file.text();
      if (kind === 'backup' && !window.confirm('Restore this backup by adding its records to the current account? Existing records will not be overwritten.')) {
        return;
      }
      const result = kind === 'csv'
        ? await onImportCsv(parseTransactionsCsv(contents))
        : await onImportBackup(JSON.parse(contents));
      if (result) throw new Error(result);
      setMessage(kind === 'csv' ? 'Transactions imported.' : 'Workspace backup imported.');
    } catch (importError) {
      setError(importError.message || 'The selected file could not be imported.');
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    const rows = workspace.transactions.map((transaction) => ({
      ...transaction,
      amount: formatDecimalAmount(transaction.amountMinor, transaction.currency),
    }));
    downloadFile('cenchflow-transactions.csv', `\uFEFF${createTransactionsCsv(rows)}`, 'text/csv;charset=utf-8');
  };

  const exportBackup = () => {
    const backup = createWorkspaceBackup(workspace);
    downloadFile('cenchflow-backup.json', JSON.stringify(backup, null, 2), 'application/json');
  };

  return (
    <section className="mb-5 rounded-xl border border-slate-800 bg-[#111827] p-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-sm font-semibold text-slate-200">Data tools</h2>
          <p className="mt-1 text-xs text-slate-500">Export transaction CSVs or back up this account’s full workspace.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportCsv} className={buttonClass}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button type="button" onClick={exportBackup} className={buttonClass}>
            <Download className="h-3.5 w-3.5" /> Download backup
          </button>
          <button type="button" disabled={busy} onClick={() => csvInput.current?.click()} className={buttonClass}>
            <Upload className="h-3.5 w-3.5" /> Import CSV
          </button>
          <button type="button" disabled={busy} onClick={() => backupInput.current?.click()} className={buttonClass}>
            <FileUp className="h-3.5 w-3.5" /> Restore backup
          </button>
        </div>
      </div>
      <input ref={csvInput} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => importFile(event, 'csv')} />
      <input ref={backupInput} type="file" accept=".json,application/json" className="hidden" onChange={(event) => importFile(event, 'backup')} />
      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
      {message && <p role="status" className="mt-3 text-sm text-positive-300">{message}</p>}
      {busy && <p role="status" className="mt-3 text-sm text-slate-400">Importing data…</p>}
    </section>
  );
}
