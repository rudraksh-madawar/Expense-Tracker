import React, { useState } from 'react';
import { Pencil } from 'lucide-react';
import type { BucketKey, HistoryEntry, LoanRecord } from '../types/ledger';
import { BUCKETS, BUCKET_KEYS, computeLoanSummary, fmt, round2 } from '../utils/ledgerLogic';

interface LoansPanelProps {
  loans: LoanRecord[];
  history: HistoryEntry[];
  onSettle: (loanId: string, amount: number, bucket: BucketKey) => void;
  onEditOriginLoan: (entry: HistoryEntry) => void;
  compact?: boolean;
}

export const LoansPanel: React.FC<LoansPanelProps> = ({
  loans,
  history,
  onSettle,
  onEditOriginLoan,
  compact = false,
}) => {
  const [openSettleId, setOpenSettleId] = useState<string | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleBucket, setSettleBucket] = useState<BucketKey>('cash');
  const [settleError, setSettleError] = useState<string | null>(null);

  const summary = computeLoanSummary(loans);
  const owe = summary.activeLoans.filter((l) => l.type === 'borrow');
  const owed = summary.activeLoans.filter((l) => l.type === 'lend');

  const openSettle = (loan: LoanRecord) => {
    if (openSettleId === loan.id) {
      setOpenSettleId(null);
      setSettleError(null);
      return;
    }
    setOpenSettleId(loan.id);
    setSettleAmount(String(round2(loan.remaining)));
    setSettleBucket(loan.bucket);
    setSettleError(null);
  };

  const handleConfirmSettle = (e: React.FormEvent, loan: LoanRecord) => {
    e.preventDefault();
    const parsed = round2(Number.parseFloat(settleAmount));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setSettleError('Enter an amount greater than 0.');
      return;
    }
    if (parsed > loan.remaining + 0.004) {
      setSettleError(`Maximum remaining balance is ₹${fmt(loan.remaining)}.`);
      return;
    }
    onSettle(loan.id, parsed, settleBucket);
    setOpenSettleId(null);
    setSettleError(null);
  };

  const findOriginEntry = (loanId: string): HistoryEntry | undefined =>
    history.find((h) => h.type === 'loan' && h.id.replace(/h$/, '') === loanId);

  const renderGroup = (title: string, items: LoanRecord[], tone: 'owe' | 'owed') => {
    if (items.length === 0) return null;
    return (
      <div>
        <h3 className="mb-2 text-xs font-medium text-[#57534E]">{title}</h3>
        <ul className="divide-y divide-[#1C1917]/[0.07] border-t border-[#1C1917]/[0.07]">
          {items.map((loan) => {
            const isOpen = openSettleId === loan.id;
            const origin = findOriginEntry(loan.id);
            const alreadyRepaid = round2(Math.max(0, loan.amount - loan.remaining));
            return (
              <li key={loan.id} className="py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-[#1C1917]">
                        {loan.person}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#78716C]">
                      {loan.note ? `${loan.note} · ` : ''}
                      {loan.noCash ? 'No cash moved' : BUCKETS[loan.bucket]?.label ?? loan.bucket}
                      {alreadyRepaid > 0.004 ? ` · ₹${fmt(alreadyRepaid)} repaid` : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`font-mono text-sm font-semibold tabular-nums ${
                        tone === 'owe' ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      ₹{fmt(loan.remaining)}
                    </span>
                    {origin && (
                      <button
                        type="button"
                        aria-label={`Edit loan with ${loan.person}`}
                        onClick={() => onEditOriginLoan(origin)}
                        className="flex h-10 w-10 items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F1EEE8] hover:text-indigo-700 sm:h-8 sm:w-8"
                      >
                        <Pencil className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openSettle(loan)}
                      aria-expanded={isOpen}
                      aria-label={
                        isOpen
                          ? `Cancel settlement for ${loan.person}`
                          : `Settle loan with ${loan.person}`
                      }
                      className="h-10 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 sm:h-8 sm:px-2.5"
                    >
                      {isOpen ? 'Cancel' : 'Settle'}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <form
                    onSubmit={(e) => handleConfirmSettle(e, loan)}
                    className="mt-3 space-y-2 rounded-xl border border-[#1C1917]/[0.08] bg-[#FAF9F6] p-3"
                  >
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        enterKeyHint="done"
                        aria-label={`Settlement amount for ${loan.person}`}
                        value={settleAmount}
                        onChange={(e) => {
                          setSettleAmount(e.target.value);
                          setSettleError(null);
                        }}
                        className="h-11 min-w-0 flex-1 rounded-lg border border-[#1C1917]/[0.12] bg-white px-3 font-mono text-base tabular-nums text-[#1C1917] focus:border-indigo-600 focus:outline-none sm:h-9 sm:min-w-[110px] sm:text-sm"
                      />
                      <select
                        aria-label={`Account for settling ${loan.person}`}
                        value={settleBucket}
                        onChange={(e) => setSettleBucket(e.target.value as BucketKey)}
                        className="ledger-select h-11 min-w-0 flex-1 rounded-lg border border-[#1C1917]/[0.12] bg-white pl-3 text-base text-[#1C1917] focus:border-indigo-600 focus:outline-none sm:h-9 sm:min-w-[100px] sm:text-sm"
                      >
                        {BUCKET_KEYS.map((k) => (
                          <option key={k} value={k} className="bg-white text-[#1C1917]">
                            {BUCKETS[k].label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="col-span-2 h-11 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700 sm:col-span-1 sm:h-9 whitespace-nowrap"
                      >
                        {loan.type === 'borrow' ? 'Mark paid' : 'Mark received'}
                      </button>
                    </div>
                    {settleError && (
                      <p role="alert" className="text-xs font-medium text-rose-700">
                        {settleError}
                      </p>
                    )}
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  if (compact && summary.activeLoans.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Open loans"
      className="surface-card rounded-2xl p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-base font-semibold text-[#1C1917]">Open loans</h2>
        {summary.activeLoans.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2.5 text-xs text-[#57534E] tabular-nums">
            <span className="text-emerald-700">Owed ₹{fmt(summary.owedToYou)}</span>
            <span aria-hidden="true" className="text-[#A8A29E]">·</span>
            <span className="text-rose-700">You owe ₹{fmt(summary.youOwe)}</span>
          </div>
        )}
      </div>

      {summary.activeLoans.length === 0 ? (
        <p className="py-10 text-center text-sm text-[#78716C]">
          No open borrows or loans right now. Use the Loan tab to record one.
        </p>
      ) : (
        <div className="mt-4 space-y-5">
          {renderGroup('You owe', owe, 'owe')}
          {renderGroup('Owed to you', owed, 'owed')}
        </div>
      )}
    </section>
  );
};
