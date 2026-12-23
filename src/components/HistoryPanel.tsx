import React, { useMemo, useState } from 'react';
import { Pencil, Search, Trash2, X } from 'lucide-react';
import type { BucketKey, HistoryEntry } from '../types/ledger';
import {
  BUCKETS,
  BUCKET_KEYS,
  balancesAsOf,
  dayInfo,
  filterHistory,
  fmt,
  totalBalance,
} from '../utils/ledgerLogic';

interface HistoryPanelProps {
  history: HistoryEntry[];
  balances: Record<BucketKey, number>;
  editingId: string | null;
  onEdit: (entry: HistoryEntry) => void;
  onDelete: (id: string) => void;
  compact?: boolean;
  onOpenFullHistory?: () => void;
}

type TypeFilter = 'all' | 'out' | 'in' | 'transfer' | 'loan';

function describeEntry(item: HistoryEntry): {
  title: string;
  meta: string;
  amountText: string;
  toneClass: string;
  editable: boolean;
} {
  const timeStr = new Date(item.ts).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const catPrefix = item.category ? `${item.category} · ` : '';

  if (item.type === 'transfer') {
    const fromLabel = BUCKETS[item.from]?.label ?? item.from;
    const toLabel = BUCKETS[item.to]?.label ?? item.to;
    return {
      title: item.desc || 'Transfer',
      meta: `${catPrefix}${fromLabel} → ${toLabel} · ${timeStr}`,
      amountText: `⇄ ₹${fmt(item.total)}`,
      toneClass: 'text-indigo-700',
      editable: true,
    };
  }

  if (item.type === 'loan') {
    const dir = item.subtype === 'borrow' ? `Borrowed from ${item.person}` : `Lent to ${item.person}`;
    const bucketPart = item.noCash ? 'No cash moved' : BUCKETS[item.bucket]?.label ?? item.bucket;
    return {
      title: item.note || dir,
      meta: `${dir} · ${bucketPart} · ${timeStr}`,
      amountText: `${item.subtype === 'borrow' ? '+' : '-'}₹${fmt(item.total)}`,
      toneClass: 'text-amber-700',
      editable: true,
    };
  }

  if (item.type === 'loan_repay') {
    const dir =
      item.subtype === 'borrow' ? `Repaid ${item.person}` : `${item.person} repaid you`;
    return {
      title: dir,
      meta: `${BUCKETS[item.bucket]?.label ?? item.bucket} · ${timeStr}`,
      amountText: `${item.subtype === 'borrow' ? '-' : '+'}₹${fmt(item.total)}`,
      toneClass: 'text-amber-700',
      editable: false,
    };
  }

  const modeSummary = item.paidBy
    ? `Paid by ${item.paidBy}`
    : (item.breakdown || []).map((b) => `${b.label} ₹${fmt(b.amount)}`).join(' + ');

  const resolvedTitle =
    item.desc || item.category || (item.type === 'in' ? 'Income' : 'Expense');
  const showCatPrefix =
    item.category && item.category.trim().toLowerCase() !== resolvedTitle.trim().toLowerCase();

  return {
    title: resolvedTitle,
    meta: `${showCatPrefix ? `${item.category} · ` : ''}${modeSummary} · ${timeStr}`,
    amountText: `${item.type === 'in' ? '+' : '-'}₹${fmt(item.total)}`,
    toneClass: item.type === 'in' ? 'text-emerald-700' : 'text-rose-700',
    editable: true,
  };
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({
  history,
  balances,
  editingId,
  onEdit,
  onDelete,
  compact = false,
  onOpenFullHistory,
}) => {
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [showAllDays, setShowAllDays] = useState(!compact);

  const filtered = useMemo(
    () => filterHistory(history, search, dateFilter || null, typeFilter),
    [history, search, dateFilter, typeFilter]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, { label: string; isToday: boolean; items: HistoryEntry[] }>();
    for (let i = filtered.length - 1; i >= 0; i -= 1) {
      const item = filtered[i];
      const info = dayInfo(item.ts);
      const bucket = map.get(info.key);
      if (bucket) {
        bucket.items.push(item);
      } else {
        map.set(info.key, { label: info.label, isToday: info.isToday, items: [item] });
      }
    }
    return [...map.entries()];
  }, [filtered]);

  const asOfBalances = useMemo(() => {
    if (!dateFilter) return null;
    return balancesAsOf(balances, history, dateFilter);
  }, [balances, history, dateFilter]);

  const visibleGroups =
    dateFilter || showAllDays ? grouped : grouped.slice(0, 1);

  const latestIsToday = grouped.length > 0 && grouped[0][1].isToday;

  const filterDateHeading = dateFilter
    ? new Date(dateFilter + 'T00:00:00').toLocaleDateString('en-IN', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';

  return (
    <section
      aria-label="Transaction history"
      className="surface-card rounded-2xl p-5 sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-[#1C1917]">
            {compact ? 'Recent activity' : 'Transaction history'}
          </h2>
          <p className="mt-0.5 text-xs text-[#57534E] tabular-nums">
            {history.length} {history.length === 1 ? 'entry' : 'entries'} stored
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-52">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C] sm:h-3.5 sm:w-3.5"
              aria-hidden="true"
            />
            <input
              type="search"
              enterKeyHint="search"
              aria-label="Search transactions"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search entries..."
              className="h-11 w-full rounded-lg border border-[#1C1917]/[0.12] bg-[#FAF9F6] pl-9 pr-3 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:border-indigo-600 focus:bg-white focus:outline-none sm:h-9 sm:pl-8 sm:text-xs"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Jump to date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="h-11 flex-1 rounded-lg border border-[#1C1917]/[0.12] bg-[#FAF9F6] px-3 font-mono text-sm text-[#1C1917] [color-scheme:light] focus:border-indigo-600 focus:bg-white focus:outline-none sm:h-9 sm:flex-none sm:text-xs"
            />

            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                aria-label="Clear date filter"
                className="inline-flex h-11 items-center gap-1 rounded-lg border border-[#1C1917]/[0.12] bg-white px-3 text-xs text-[#44403C] hover:bg-[#F1EEE8] hover:text-[#1C1917] sm:h-9 sm:px-2.5 shrink-0"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Interactive type filter bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex w-full items-center gap-1 overflow-x-auto rounded-lg border border-[#1C1917]/[0.06] bg-[#F1EEE8] p-1 sm:w-auto">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'out', label: 'Out' },
              { id: 'in', label: 'In' },
              { id: 'transfer', label: 'Transfer' },
              { id: 'loan', label: 'Loan' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={typeFilter === tab.id}
              onClick={() => setTypeFilter(tab.id)}
              className={`h-9 flex-1 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap sm:h-7 sm:flex-none sm:px-2.5 ${
                typeFilter === tab.id
                  ? 'bg-white text-[#1C1917] shadow-sm'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {compact && onOpenFullHistory && history.length > 0 && (
          <button
            type="button"
            onClick={onOpenFullHistory}
            className="text-xs font-medium text-indigo-700 hover:text-indigo-800 whitespace-nowrap"
          >
            View full history
          </button>
        )}
      </div>

      {/* Historical end-of-day balance snapshot when a date filter is active */}
      {dateFilter && asOfBalances && (
        <div
          data-testid="date-balance-snapshot"
          className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-indigo-700">
              Balance as of {filterDateHeading}
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-[#1C1917]">
              Total ₹{fmt(totalBalance(asOfBalances))}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {BUCKET_KEYS.map((key) => (
              <div key={key}>
                <span className="block text-[11px] text-[#57534E]">{BUCKETS[key].label}</span>
                <span className="mt-0.5 block font-mono text-sm font-medium tabular-nums text-[#1C1917]">
                  ₹{fmt(asOfBalances[key] ?? 0)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* List */}
      <div className={`mt-4 ${compact ? 'max-h-[420px] overflow-y-auto pr-1' : ''}`}>
        {visibleGroups.length === 0 ? (
          <p className="py-12 text-center text-sm text-[#78716C]">
            {history.length === 0
              ? 'No transactions yet — add your first entry to get started.'
              : 'No transactions match your current filter.'}
          </p>
        ) : (
          <div className="space-y-4">
            {visibleGroups.map(([key, group]) => (
              <div key={key}>
                <h3 className="mb-1.5 text-xs font-medium text-[#57534E]">{group.label}</h3>
                <ul className="divide-y divide-[#1C1917]/[0.07] border-t border-[#1C1917]/[0.07]">
                  {group.items.map((item) => {
                    const info = describeEntry(item);
                    const isEditing = editingId === item.id;
                    return (
                      <li
                        key={item.id}
                        className={`flex items-center justify-between gap-3 py-3 transition-colors ${
                          isEditing ? '-mx-2 rounded-lg bg-indigo-50 px-2' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-[#1C1917]">
                            {info.title}
                            {isEditing && (
                              <span className="ml-2 text-xs font-normal text-indigo-700">
                                Editing
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[#78716C]">{info.meta}</p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                          <span
                            className={`font-mono text-sm font-semibold tabular-nums whitespace-nowrap pr-1 ${info.toneClass}`}
                          >
                            {info.amountText}
                          </span>
                          {info.editable && (
                            <button
                              type="button"
                              aria-label={`Edit ${info.title}`}
                              onClick={() => onEdit(item)}
                              className="flex h-10 w-10 items-center justify-center rounded-lg text-[#78716C] transition-colors hover:bg-[#F1EEE8] hover:text-indigo-700 active:scale-[0.95] sm:h-8 sm:w-8"
                            >
                              <Pencil className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Delete ${info.title}`}
                            onClick={() => onDelete(item.id)}
                            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#78716C] transition-colors hover:bg-rose-50 hover:text-rose-700 active:scale-[0.95] sm:h-8 sm:w-8"
                          >
                            <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      {!dateFilter && grouped.length > 1 && (
        <div className="mt-4 flex justify-center border-t border-[#1C1917]/[0.07] pt-4">
          <button
            type="button"
            onClick={() => setShowAllDays((v) => !v)}
            className="text-xs font-medium text-indigo-700 hover:text-indigo-800"
          >
            {showAllDays
              ? latestIsToday
                ? 'Show today only'
                : 'Show latest day only'
              : `Show all ${grouped.length} days`}
          </button>
        </div>
      )}
    </section>
  );
};
