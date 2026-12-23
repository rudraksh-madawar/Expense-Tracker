import React, { useRef, useState } from 'react';
import { Archive, Download, Plus, Smartphone, Upload, X } from 'lucide-react';
import type { CustomCategories, LedgerState } from '../types/ledger';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  archiveAndPruneHistory,
  fmt,
  parseBackup,
  totalBalance,
} from '../utils/ledgerLogic';

interface BackupPanelProps {
  state: LedgerState;
  editingActive: boolean;
  onReplaceState: (next: LedgerState) => void;
  onUpdateCategories: (next: CustomCategories) => void;
  onArchivePrune: (days: number) => number;
  onOpenEditBalances: () => void;
}

export const BackupPanel: React.FC<BackupPanelProps> = ({
  state,
  editingActive,
  onReplaceState,
  onUpdateCategories,
  onArchivePrune,
  onOpenEditBalances,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [pendingImport, setPendingImport] = useState<LedgerState | null>(null);
  const [backupMsg, setBackupMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const [newOutCat, setNewOutCat] = useState('');
  const [newInCat, setNewInCat] = useState('');
  const [pruneMsg, setPruneMsg] = useState<string | null>(null);

  const handleExport = () => {
    const payload = {
      app: 'expense-tracker',
      version: 2,
      exportedAt: new Date().toISOString(),
      data: state,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    a.href = url;
    a.download = `ledger-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupMsg({
      text: editingActive
        ? 'Backup downloaded. Your un-saved draft was excluded; original entry is preserved.'
        : 'Backup saved to your downloads.',
      tone: 'ok',
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseBackup(String(reader.result));
        setPendingImport(parsed);
        setBackupMsg(null);
      } catch (err) {
        setPendingImport(null);
        setBackupMsg({
          text: err instanceof Error ? err.message : 'Could not parse backup file.',
          tone: 'err',
        });
      }
    };
    reader.onerror = () => {
      setBackupMsg({ text: 'Could not read that file.', tone: 'err' });
    };
    reader.readAsText(file);
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    onReplaceState(pendingImport);
    setPendingImport(null);
    if (fileRef.current) fileRef.current.value = '';
    setBackupMsg({ text: 'Backup restored successfully.', tone: 'ok' });
  };

  const cancelImport = () => {
    setPendingImport(null);
    if (fileRef.current) fileRef.current.value = '';
    setBackupMsg(null);
  };

  const addCategory = (kind: 'out' | 'in') => {
    const raw = (kind === 'out' ? newOutCat : newInCat).trim();
    if (!raw) return;
    const existing = state.categories[kind];
    if (existing.some((c) => c.toLowerCase() === raw.toLowerCase())) return;
    onUpdateCategories({
      ...state.categories,
      [kind]: [...existing, raw],
    });
    if (kind === 'out') setNewOutCat('');
    else setNewInCat('');
  };

  const removeCategory = (kind: 'out' | 'in', cat: string) => {
    onUpdateCategories({
      ...state.categories,
      [kind]: state.categories[kind].filter((c) => c !== cat),
    });
  };

  const oldCount = archiveAndPruneHistory(state, 62).trimmedCount;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Backup & Restore */}
      <section
        aria-label="Backup and restore"
        className="surface-card rounded-2xl p-5 sm:p-6"
      >
        <h2 className="font-display text-base font-semibold text-[#1C1917]">Backup &amp; restore</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
          Export all balances, transactions, loans, monthly archives, and custom categories as a JSON
          file. Older v1 backups are also supported.
        </p>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[#1C1917]/[0.12] bg-[#FAF9F6] px-4 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#F1EEE8] active:scale-[0.98] sm:h-10 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export backup
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 active:scale-[0.98] sm:h-10 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {pendingImport && (
          <div className="mt-4 space-y-3 rounded-xl border border-amber-200 bg-amber-50/75 p-4">
            <p className="text-xs leading-relaxed text-[#44403C] tabular-nums">
              This file contains <strong className="text-[#1C1917]">{pendingImport.history.length}</strong>{' '}
              transactions, <strong className="text-[#1C1917]">{pendingImport.loans.length}</strong> open
              loans, and a total liquid balance of{' '}
              <strong className="font-mono text-[#1C1917]">
                ₹{fmt(totalBalance(pendingImport.balances))}
              </strong>
              . Restoring will replace your current data.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={confirmImport}
                className="h-9 flex-1 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Replace data
              </button>
              <button
                type="button"
                onClick={cancelImport}
                className="h-9 flex-1 rounded-lg border border-[#1C1917]/[0.12] bg-white px-3 text-xs font-medium text-[#44403C] hover:bg-[#F1EEE8]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {backupMsg && (
          <p
            role="status"
            className={`mt-3 text-xs font-medium ${
              backupMsg.tone === 'ok' ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {backupMsg.text}
          </p>
        )}

        <div className="mt-6 border-t border-[#1C1917]/[0.07] pt-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-medium text-[#1C1917]">Account starting balances</h3>
              <p className="mt-0.5 text-xs text-[#57534E]">
                Reconcile SBI, BOM, Cash, Coins, or Savings anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenEditBalances}
              className="h-9 rounded-lg border border-[#1C1917]/[0.12] bg-[#FAF9F6] px-3 text-xs font-medium text-[#44403C] hover:bg-[#F1EEE8] whitespace-nowrap shrink-0"
            >
              Adjust
            </button>
          </div>
        </div>

        <div className="mt-5 border-t border-[#1C1917]/[0.07] pt-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-medium text-[#1C1917]">Archive older entries</h3>
              <p className="mt-0.5 text-xs text-[#57534E] tabular-nums">
                {oldCount > 0
                  ? `${oldCount} entries older than 62 days can be archived while keeping monthly totals exact.`
                  : 'No entries older than 62 days yet. Full history is preserved automatically.'}
              </p>
            </div>
            <button
              type="button"
              disabled={oldCount === 0}
              onClick={() => {
                const count = onArchivePrune(62);
                setPruneMsg(
                  count > 0
                    ? `Archived and trimmed ${count} old entries. Monthly totals were preserved.`
                    : 'Nothing to archive.'
                );
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1C1917]/[0.12] bg-[#FAF9F6] px-3 text-xs font-medium text-[#44403C] hover:bg-[#F1EEE8] disabled:opacity-35 whitespace-nowrap shrink-0"
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              Archive
            </button>
          </div>
          {pruneMsg && <p className="mt-2 text-xs text-emerald-700">{pruneMsg}</p>}
        </div>

        {!isInstalled && (
          <div className="mt-5 border-t border-[#1C1917]/[0.07] pt-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h3 className="flex items-center gap-1.5 text-sm font-medium text-[#1C1917]">
                  <Smartphone className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
                  Install on phone
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[#57534E]">
                  {isInstallable
                    ? 'Add Ledger to your home screen for full-screen offline use and quick shortcuts.'
                    : isIOS
                      ? 'Tap Share in Safari, then choose Add to Home Screen.'
                      : 'In Chrome on Android, tap the menu (⋮) and choose Install app or Add to Home screen.'}
                </p>
              </div>
              {isInstallable && (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700 active:scale-[0.98] sm:h-9 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Install
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Custom Categories */}
      <section
        aria-label="Manage categories"
        className="surface-card rounded-2xl p-5 sm:p-6"
      >
        <h2 className="font-display text-base font-semibold text-[#1C1917]">Quick categories</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
          Customize the quick-select category buttons shown in the entry form.
        </p>

        <div className="mt-5 space-y-6">
          {/* Expense categories */}
          <div>
            <h3 className="mb-2 text-xs font-medium text-rose-700">Expense categories</h3>
            <div className="flex flex-wrap gap-1.5">
              {state.categories.out.map((cat) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C1917]/[0.1] bg-[#FAF9F6] py-1.5 pl-2.5 pr-1 text-xs text-[#1C1917]"
                >
                  <span>{cat}</span>
                  <button
                    type="button"
                    aria-label={`Remove expense category ${cat}`}
                    onClick={() => removeCategory('out', cat)}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[#78716C] hover:bg-rose-50 hover:text-rose-700"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCategory('out');
              }}
              className="mt-3 flex gap-2"
            >
              <input
                type="text"
                enterKeyHint="done"
                aria-label="New expense category"
                value={newOutCat}
                onChange={(e) => setNewOutCat(e.target.value)}
                placeholder="Add expense category..."
                className="h-10 flex-1 rounded-lg border border-[#1C1917]/[0.12] bg-[#FAF9F6] px-3 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-indigo-600 focus:bg-white focus:outline-none sm:h-9 sm:text-xs"
              />
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-1 rounded-lg border border-[#1C1917]/[0.12] bg-[#FAF9F6] px-3.5 text-xs font-medium text-[#1C1917] hover:bg-[#F1EEE8] sm:h-9"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            </form>
          </div>

          {/* Income categories */}
          <div className="border-t border-[#1C1917]/[0.07] pt-5">
            <h3 className="mb-2 text-xs font-medium text-emerald-700">Income categories</h3>
            <div className="flex flex-wrap gap-1.5">
              {state.categories.in.map((cat) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C1917]/[0.1] bg-[#FAF9F6] py-1.5 pl-2.5 pr-1 text-xs text-[#1C1917]"
                >
                  <span>{cat}</span>
                  <button
                    type="button"
                    aria-label={`Remove income category ${cat}`}
                    onClick={() => removeCategory('in', cat)}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[#78716C] hover:bg-rose-50 hover:text-rose-700"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCategory('in');
              }}
              className="mt-3 flex gap-2"
            >
              <input
                type="text"
                enterKeyHint="done"
                aria-label="New income category"
                value={newInCat}
                onChange={(e) => setNewInCat(e.target.value)}
                placeholder="Add income category..."
                className="h-10 flex-1 rounded-lg border border-[#1C1917]/[0.12] bg-[#FAF9F6] px-3 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-indigo-600 focus:bg-white focus:outline-none sm:h-9 sm:text-xs"
              />
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-1 rounded-lg border border-[#1C1917]/[0.12] bg-[#FAF9F6] px-3.5 text-xs font-medium text-[#1C1917] hover:bg-[#F1EEE8] sm:h-9"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
};
