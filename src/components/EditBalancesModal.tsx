import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { BucketKey } from '../types/ledger';
import { BUCKETS, BUCKET_KEYS, round2 } from '../utils/ledgerLogic';

interface EditBalancesModalProps {
  open: boolean;
  balances: Record<BucketKey, number>;
  onClose: () => void;
  onSave: (nextBalances: Record<BucketKey, number>) => void;
}

export const EditBalancesModal: React.FC<EditBalancesModalProps> = ({
  open,
  balances,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<Record<BucketKey, string>>({
    sbi: '',
    bom: '',
    cash: '',
    coins: '',
    savings: '',
  });

  useEffect(() => {
    if (!open) return;
    setDraft({
      sbi: String(round2(balances.sbi ?? 0)),
      bom: String(round2(balances.bom ?? 0)),
      cash: String(round2(balances.cash ?? 0)),
      coins: String(round2(balances.coins ?? 0)),
      savings: String(round2(balances.savings ?? 0)),
    });
  }, [open, balances]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = { ...balances };
    for (const key of BUCKET_KEYS) {
      const parsed = Number.parseFloat(draft[key]);
      next[key] = Number.isFinite(parsed) ? round2(parsed) : 0;
    }
    onSave(next);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-balances-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1917]/30 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-2xl border border-[#1C1917]/[0.1] bg-white p-5 shadow-[0_24px_60px_rgba(28,25,23,0.16)] sm:rounded-2xl sm:p-6"
        style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#1C1917]/15 sm:hidden"
        />
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="edit-balances-title" className="font-display text-lg font-semibold text-[#1C1917]">
              Adjust account balances
            </h2>
            <p className="mt-1 text-xs text-[#57534E]">
              Set exact current amounts without adding history entries.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close balance editor"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F1EEE8] hover:text-[#1C1917] sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          {BUCKET_KEYS.map((key, idx) => {
            const meta = BUCKETS[key];
            const isLast = idx === BUCKET_KEYS.length - 1;
            return (
              <div key={key} className="flex items-center justify-between gap-4">
                <label
                  htmlFor={`bal-edit-${key}`}
                  className="flex items-center gap-2.5 text-sm font-medium text-[#44403C]"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: meta.dot }}
                    aria-hidden="true"
                  />
                  {meta.label}
                </label>
                <div className="relative w-44">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#78716C]">
                    ₹
                  </span>
                  <input
                    id={`bal-edit-${key}`}
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    enterKeyHint={isLast ? 'done' : 'next'}
                    value={draft[key]}
                    onChange={(e) => setDraft((prev) => ({ ...prev, [key]: e.target.value }))}
                    className="h-11 w-full rounded-lg border border-[#1C1917]/[0.12] bg-[#FAF9F6] pl-7 pr-3 text-right font-mono text-base tabular-nums text-[#1C1917] focus:border-indigo-600 focus:bg-white focus:outline-none sm:h-10 sm:text-sm"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-11 flex-1 rounded-lg border border-[#1C1917]/[0.12] bg-white px-4 text-sm font-medium text-[#44403C] hover:bg-[#F1EEE8] sm:h-10 sm:flex-none"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-11 flex-1 rounded-lg bg-[#1C1917] px-5 text-sm font-semibold text-white hover:opacity-90 sm:h-10 sm:flex-none"
          >
            Save balances
          </button>
        </div>
      </form>
    </div>
  );
};
