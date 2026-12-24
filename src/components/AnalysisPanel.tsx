import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type {
  AnalysisView,
  BudgetSettings,
  HistoryEntry,
  LoanChartMode,
  LoanRecord,
  MonthlyTotals,
  RadialSegment,
} from '../types/ledger';
import { SpendingAnalysisSection } from './SpendingAnalysisSection';
import { ScrollReveal } from './MotionPrimitives';
import { EMPTY_BUDGETS, computeSpendingInsights } from '../utils/spendingInsights';
import {
  buildIndividualSegments,
  buildLoanSegments,
  categoryColor,
  computeLoanSummary,
  computeMonthlySummary,
  computeRingArcs,
  fmt,
  fmtCompact,
  formatPct,
  groupEntriesByCategoryOrDesc,
  monthKey,
  monthLabelFromKey,
  round2,
  shiftMonthKey,
} from '../utils/ledgerLogic';

interface AnalysisPanelProps {
  history: HistoryEntry[];
  loans: LoanRecord[];
  monthlyArchive: Record<string, MonthlyTotals>;
  budgets?: BudgetSettings;
  expenseCategories?: string[];
  onUpdateBudgets: (next: BudgetSettings) => void;
}

type BreakdownMode = 'each' | 'category';

function formatSubEntryMeta(h: Extract<HistoryEntry, { type: 'in' | 'out' }>): string {
  const dateStr = new Date(h.ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
  if (h.paidBy) return `${dateStr} · Paid by ${h.paidBy}`;
  if (h.breakdown.length === 1) return `${dateStr} · ${h.breakdown[0].label}`;
  if (h.breakdown.length > 1) return `${dateStr} · ${h.breakdown.length} modes`;
  return dateStr;
}

const RadialGauge: React.FC<{
  segments: RadialSegment[];
  centerLabel: string;
  centerValue: number;
  expanded: boolean;
  onToggleExpand: () => void;
  allowCategoryDrilldown?: boolean;
  breakdownLabel?: string;
  fallbackEntryLabel?: string;
}> = ({
  segments,
  centerLabel,
  centerValue,
  expanded,
  onToggleExpand,
  allowCategoryDrilldown = false,
  breakdownLabel = 'breakdown',
  fallbackEntryLabel = 'Expense',
}) => {
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({});
  const size = 196;
  const cx = size / 2;
  const cy = size / 2;
  const useConcentric = segments.length <= 8;

  const toggleCategory = (key: string) => {
    setOpenCategories((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const segmentedArcs = useMemo(() => {
    if (useConcentric) return [];
    const r = 78;
    const circumference = 2 * Math.PI * r;
    return computeRingArcs(segments, circumference, 1.5, 2.5);
  }, [segments, useConcentric]);

  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={expanded}
        aria-label={expanded ? `Hide ${breakdownLabel}` : `Show ${breakdownLabel}`}
        className="group relative inline-flex items-center justify-center rounded-full p-1 transition-transform duration-150 hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600"
      >
        <svg
          key={`${segments.length}-${centerLabel}-${Math.round(centerValue)}`}
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          className="animate-arc-sweep block"
        >
          <g transform={`rotate(-90 ${cx} ${cy})`}>
            {useConcentric ? (
              segments.map((seg, idx) => {
                const segKey = seg.key ?? seg.name;
                const rOuter = 88;
                const rInner = 48;
                const n = segments.length;
                const step = n > 1 ? (rOuter - rInner) / (n - 1) : 0;
                const stroke = n > 1 ? Math.max(3.5, Math.min(8.5, step - 2.2)) : 9;
                const r = rOuter - idx * step;
                const circumference = 2 * Math.PI * r;
                const minFilled = seg.amt > 0 ? Math.min(circumference, 3) : 0;
                const filled = Math.max(
                  minFilled,
                  circumference * (Math.min(100, Math.max(0, seg.pct)) / 100)
                );
                return (
                  <g key={segKey}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill="none"
                      stroke="rgba(28,25,23,0.08)"
                      strokeWidth={stroke}
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={stroke}
                      strokeLinecap="round"
                      strokeDasharray={`${filled.toFixed(2)} ${(circumference - filled).toFixed(2)}`}
                    />
                  </g>
                );
              })
            ) : (
              // Segmented single ring prevents overlap and keeps even tiny expenses visibly drawn
              (() => {
                const r = 78;
                const circumference = 2 * Math.PI * r;
                return (
                  <>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill="none"
                      stroke="rgba(28,25,23,0.08)"
                      strokeWidth={14}
                    />
                    {segments.map((seg, idx) => {
                      const segKey = seg.key ?? seg.name;
                      const arc = segmentedArcs[idx];
                      if (!arc || arc.dash <= 0) return null;
                      return (
                        <circle
                          key={segKey}
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth={14}
                          strokeDasharray={`${arc.dash.toFixed(2)} ${circumference.toFixed(2)}`}
                          strokeDashoffset={(-arc.offset).toFixed(2)}
                        />
                      );
                    })}
                  </>
                );
              })()
            )}
          </g>
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[11px] font-medium text-[#57534E]">{centerLabel}</span>
          <span
            title={`₹${fmt(centerValue)}`}
            className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#1C1917]"
          >
            ₹{fmtCompact(centerValue)}
          </span>
        </div>
      </button>

      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={expanded}
        className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917]"
      >
        <span>
          {expanded ? 'Hide breakdown' : 'Show breakdown'} ({segments.length})
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {expanded && (
        <ul className="mt-4 w-full divide-y divide-[#1C1917]/[0.07] border-t border-[#1C1917]/[0.07]">
          {segments.map((seg) => {
            const segKey = seg.key ?? seg.name;
            const canDrill = allowCategoryDrilldown && !!seg.items && seg.items.length > 0;
            const isOpen = !!openCategories[segKey];

            if (canDrill) {
              return (
                <li key={segKey} className="py-2">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleCategory(segKey)}
                    className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg px-1 py-1.5 text-left text-sm transition-colors hover:bg-[#1C1917]/[0.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: seg.color }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-[#1C1917]">{seg.name}</span>
                        {seg.items && seg.items.length > 1 && (
                          <span className="block text-[11px] text-[#78716C]">
                            {seg.items.length} entries
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 font-mono text-xs tabular-nums text-[#57534E]">
                      <span>
                        ₹{fmt(seg.amt)} · {formatPct(seg.pct)}
                      </span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 text-[#78716C] transition-transform duration-150 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </span>
                  </button>

                  {isOpen && seg.items && (
                    <ul className="mt-1.5 ml-2 space-y-1.5 border-l border-[#1C1917]/[0.1] pl-3.5">
                      {seg.items.map((item) => {
                        const itemPct = centerValue > 0 ? (item.total / centerValue) * 100 : 0;
                        const label =
                          item.desc?.trim() || item.category?.trim() || fallbackEntryLabel;
                        return (
                          <li
                            key={item.id}
                            className="flex items-start justify-between gap-3 py-1 text-xs"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-[#44403C]">{label}</span>
                              <span className="block text-[11px] text-[#78716C]">
                                {formatSubEntryMeta(item)}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono tabular-nums text-[#57534E]">
                              ₹{fmt(item.total)} · {formatPct(itemPct)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            }

            return (
              <li
                key={segKey}
                className="flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: seg.color }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-[#1C1917]">{seg.name}</span>
                    {seg.subtitle && (
                      <span className="block truncate text-[11px] text-[#78716C]">
                        {seg.subtitle}
                      </span>
                    )}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-[#57534E]">
                  ₹{fmt(seg.amt)} · {formatPct(seg.pct)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export const AnalysisPanel: React.FC<AnalysisPanelProps> = ({
  history,
  loans,
  monthlyArchive,
  budgets,
  expenseCategories = [],
  onUpdateBudgets,
}) => {
  const currentMonthKey = monthKey(Date.now());
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [view, setView] = useState<AnalysisView>('spent');
  const [breakdownMode, setBreakdownMode] = useState<BreakdownMode>('each');
  const [loanMode, setLoanMode] = useState<LoanChartMode>('net');
  const [expanded, setExpanded] = useState(true);

  const outEntries = useMemo(
    () =>
      history.filter(
        (h): h is Extract<HistoryEntry, { type: 'in' | 'out' }> =>
          h.type === 'out' && monthKey(h.ts) === selectedMonth
      ),
    [history, selectedMonth]
  );
  const inEntries = useMemo(
    () =>
      history.filter(
        (h): h is Extract<HistoryEntry, { type: 'in' | 'out' }> =>
          h.type === 'in' && monthKey(h.ts) === selectedMonth
      ),
    [history, selectedMonth]
  );

  const totalOut = useMemo(
    () => round2(outEntries.reduce((sum, h) => sum + h.total, 0)),
    [outEntries]
  );
  const totalIn = useMemo(
    () => round2(inEntries.reduce((sum, h) => sum + h.total, 0)),
    [inEntries]
  );
  const loanSummary = useMemo(() => computeLoanSummary(loans), [loans]);

  const spentCategorySegments = useMemo<RadialSegment[]>(() => {
    const groups = groupEntriesByCategoryOrDesc(outEntries);
    return groups.map((g, i) => ({
      key: g.name,
      name: g.name,
      amt: g.total,
      color: categoryColor(i),
      pct: totalOut > 0 ? (g.total / totalOut) * 100 : 0,
      items: g.items,
    }));
  }, [outEntries, totalOut]);

  const spentEachSegments = useMemo(
    () => buildIndividualSegments(outEntries, 'Expense'),
    [outEntries]
  );

  const incomeCategorySegments = useMemo<RadialSegment[]>(() => {
    const groups = groupEntriesByCategoryOrDesc(inEntries);
    return groups.map((g, i) => ({
      key: g.name,
      name: g.name,
      amt: g.total,
      color: categoryColor(i),
      pct: totalIn > 0 ? (g.total / totalIn) * 100 : 0,
      items: g.items,
    }));
  }, [inEntries, totalIn]);

  const incomeEachSegments = useMemo(
    () => buildIndividualSegments(inEntries, 'Income'),
    [inEntries]
  );

  const spentSegments =
    breakdownMode === 'each' ? spentEachSegments : spentCategorySegments;
  const incomeSegments =
    breakdownMode === 'each' ? incomeEachSegments : incomeCategorySegments;

  const loanChart = useMemo(
    () => buildLoanSegments(loanSummary, loanMode),
    [loanSummary, loanMode]
  );

  const monthlySummary = useMemo(
    () => computeMonthlySummary(history, monthlyArchive),
    [history, monthlyArchive]
  );
  const maxMonthVal = useMemo(
    () => Math.max(1, ...monthlySummary.map((m) => Math.max(m.out, m.in))),
    [monthlySummary]
  );

  const resolvedBudgets = budgets ?? EMPTY_BUDGETS;
  const insights = useMemo(
    () => computeSpendingInsights(history, selectedMonth, resolvedBudgets),
    [history, selectedMonth, resolvedBudgets]
  );

  const isFutureBlocked = selectedMonth >= currentMonthKey;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 px-1">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
            Analysis
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            {view === 'loan' ? 'Current open loans' : `${monthLabelFromKey(selectedMonth)} breakdown & trends`}
          </p>
        </div>

        {view !== 'loan' && (
          <div className="glass-pill-control flex items-center gap-1 rounded-full p-1">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setSelectedMonth((k) => shiftMonthKey(k, -1))}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#57534E] transition-colors hover:bg-[#1C1917]/[0.06] hover:text-[#1C1917] active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-[116px] px-2 text-center text-xs font-medium text-[#1C1917] whitespace-nowrap">
              {monthLabelFromKey(selectedMonth)}
            </span>
            <button
              type="button"
              aria-label="Next month"
              disabled={isFutureBlocked}
              onClick={() => setSelectedMonth((k) => shiftMonthKey(k, 1))}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#57534E] transition-colors hover:bg-[#1C1917]/[0.06] hover:text-[#1C1917] disabled:opacity-30 disabled:hover:bg-transparent active:scale-95"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <ScrollReveal>
        <section
          aria-label="Spending and loan analysis"
          className="surface-card rounded-2xl p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#1C1917]">Breakdown</h2>
              <p className="mt-0.5 text-xs text-[#57534E]">
                {view === 'loan' ? 'Open loan balances' : monthLabelFromKey(selectedMonth)}
              </p>
            </div>
          </div>

        {/* Selectable metric switcher */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            aria-pressed={view === 'spent'}
            onClick={() => setView('spent')}
            className={`rounded-xl border px-3 py-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
              view === 'spent'
                ? 'border-rose-200/85 bg-rose-50/72 shadow-[0_4px_14px_rgba(225,29,72,0.1),inset_0_1px_0_rgba(255,255,255,0.9)]'
                : 'border-white/75 bg-white/42 hover:bg-white/68'
            }`}
          >
            <span className="block text-[11px] font-medium text-[#57534E]">Spent</span>
            <span
              title={`₹${fmt(totalOut)}`}
              className="mt-1 block font-mono text-sm font-semibold tabular-nums text-rose-700 sm:text-base"
            >
              ₹{fmtCompact(totalOut)}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={view === 'received'}
            onClick={() => setView('received')}
            className={`rounded-xl border px-3 py-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
              view === 'received'
                ? 'border-emerald-200/85 bg-emerald-50/72 shadow-[0_4px_14px_rgba(5,150,105,0.1),inset_0_1px_0_rgba(255,255,255,0.9)]'
                : 'border-white/75 bg-white/42 hover:bg-white/68'
            }`}
          >
            <span className="block text-[11px] font-medium text-[#57534E]">Received</span>
            <span
              title={`₹${fmt(totalIn)}`}
              className="mt-1 block font-mono text-sm font-semibold tabular-nums text-emerald-700 sm:text-base"
            >
              ₹{fmtCompact(totalIn)}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={view === 'loan'}
            onClick={() => setView('loan')}
            className={`rounded-xl border px-3 py-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
              view === 'loan'
                ? 'border-amber-200/85 bg-amber-50/75 shadow-[0_4px_14px_rgba(217,119,6,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]'
                : 'border-white/75 bg-white/42 hover:bg-white/68'
            }`}
          >
            <span className="block text-[11px] font-medium text-[#57534E]">Net loans</span>
            <span
              title={`Net ₹${fmt(loanSummary.netPosition)} · Owed ₹${fmt(loanSummary.owedToYou)} · You owe ₹${fmt(loanSummary.youOwe)}`}
              className="mt-1 block font-mono text-sm font-semibold tabular-nums text-amber-700 sm:text-base"
            >
              {loanSummary.netPosition < 0 ? '-' : ''}₹{fmtCompact(Math.abs(loanSummary.netPosition))}
            </span>
          </button>
        </div>

        {/* Loan reconciliation toggle eliminates gross-vs-net confusion */}
        {view === 'loan' && (
          <div className="mt-4 space-y-3 border-t border-[#1C1917]/[0.07] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E] tabular-nums">
              <span>
                Owed to you <strong className="font-mono text-emerald-700">₹{fmt(loanSummary.owedToYou)}</strong>
              </span>
              <span aria-hidden="true" className="text-[#A8A29E]">·</span>
              <span>
                You owe <strong className="font-mono text-rose-700">₹{fmt(loanSummary.youOwe)}</strong>
              </span>
            </div>
            <div className="glass-segment grid grid-cols-3 gap-1 rounded-xl p-1">
              {(
                [
                  { id: 'net', label: 'Net position' },
                  { id: 'owed', label: 'Owed to you' },
                  { id: 'owe', label: 'You owe' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={loanMode === m.id}
                  onClick={() => setLoanMode(m.id)}
                  className={`h-10 rounded-lg text-xs font-medium transition-all whitespace-nowrap sm:h-8 ${
                    loanMode === m.id
                      ? 'bg-white/88 text-[#1C1917] shadow-[0_2px_6px_rgba(28,25,23,0.08),inset_0_1px_0_rgba(255,255,255,0.95)]'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Switch between every individual entry and grouped categories (never lumping small items into Other) */}
        {view !== 'loan' && (
          <div className="glass-segment mt-4 grid grid-cols-2 gap-1 rounded-xl p-1">
            <button
              type="button"
              aria-pressed={breakdownMode === 'each'}
              onClick={() => setBreakdownMode('each')}
              className={`h-10 rounded-lg text-xs font-medium transition-all whitespace-nowrap sm:h-8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                breakdownMode === 'each'
                  ? 'bg-white/88 text-[#1C1917] shadow-[0_2px_6px_rgba(28,25,23,0.08),inset_0_1px_0_rgba(255,255,255,0.95)]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {view === 'spent' ? 'Every expense' : 'Every entry'}
            </button>
            <button
              type="button"
              aria-pressed={breakdownMode === 'category'}
              onClick={() => setBreakdownMode('category')}
              className={`h-10 rounded-lg text-xs font-medium transition-all whitespace-nowrap sm:h-8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                breakdownMode === 'category'
                  ? 'bg-white/88 text-[#1C1917] shadow-[0_2px_6px_rgba(28,25,23,0.08),inset_0_1px_0_rgba(255,255,255,0.95)]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              By category
            </button>
          </div>
        )}

        <div className="mt-6">
          {view === 'spent' &&
            (spentSegments.length > 0 ? (
              <RadialGauge
                segments={spentSegments}
                centerLabel="Spent"
                centerValue={totalOut}
                expanded={expanded}
                onToggleExpand={() => setExpanded((v) => !v)}
                allowCategoryDrilldown={breakdownMode === 'category'}
                breakdownLabel={
                  breakdownMode === 'each' ? 'expense breakdown' : 'category breakdown'
                }
                fallbackEntryLabel="Expense"
              />
            ) : (
              <p className="py-10 text-center text-sm text-[#78716C]">
                No expenses logged in {monthLabelFromKey(selectedMonth)}.
              </p>
            ))}

          {view === 'received' &&
            (incomeSegments.length > 0 ? (
              <RadialGauge
                segments={incomeSegments}
                centerLabel="Received"
                centerValue={totalIn}
                expanded={expanded}
                onToggleExpand={() => setExpanded((v) => !v)}
                allowCategoryDrilldown={breakdownMode === 'category'}
                breakdownLabel={
                  breakdownMode === 'each' ? 'income breakdown' : 'category breakdown'
                }
                fallbackEntryLabel="Income"
              />
            ) : (
              <p className="py-10 text-center text-sm text-[#78716C]">
                No income logged in {monthLabelFromKey(selectedMonth)}.
              </p>
            ))}

          {view === 'loan' &&
            (loanChart.segments.length > 0 ? (
              <RadialGauge
                segments={loanChart.segments}
                centerLabel={loanChart.centerLabel}
                centerValue={loanChart.centerValue}
                expanded={expanded}
                onToggleExpand={() => setExpanded((v) => !v)}
                breakdownLabel="loan breakdown"
              />
            ) : (
              <p className="py-10 text-center text-sm text-[#78716C]">
                {loanSummary.grossTotal > 0 && loanMode === 'net'
                  ? 'All open loans offset to ₹0.00 net. Switch to Owed to you or You owe to inspect.'
                  : 'No open loans in this view.'}
              </p>
            ))}
        </div>
      </section>
      </ScrollReveal>

      <ScrollReveal delayMs={70}>
        <SpendingAnalysisSection
          selectedMonth={selectedMonth}
          budgets={resolvedBudgets}
          insights={insights}
          onUpdateBudgets={onUpdateBudgets}
        />
      </ScrollReveal>

      {/* Monthly comparison section */}
      <ScrollReveal delayMs={110}>
        <section
          aria-label="Monthly cash flow"
          className="surface-card rounded-2xl p-5 sm:p-6"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-[#1C1917]">Monthly cash flow</h2>
            <span className="text-xs text-[#78716C]">All recorded months</span>
          </div>

          {monthlySummary.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#78716C]">
              Monthly totals appear once you record income or expenses.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[#1C1917]/[0.07]">
              {monthlySummary.slice(0, 6).map((m) => {
                const outPct = m.out > 0 ? Math.max(3, Math.round((m.out / maxMonthVal) * 100)) : 0;
                const inPct = m.in > 0 ? Math.max(3, Math.round((m.in / maxMonthVal) * 100)) : 0;
                const net = m.in - m.out;
                return (
                  <div key={m.key} className="space-y-2.5 py-4 first:pt-1 last:pb-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-medium text-[#1C1917]">{m.label}</span>
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        Net {net >= 0 ? '+' : '-'}₹{fmt(Math.abs(net))}
                      </span>
                    </div>
                    <div className="space-y-2">
                      <div>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-[#57534E]">Spent</span>
                          <span className="font-mono tabular-nums text-[#44403C]">₹{fmt(m.out)}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#1C1917]/[0.07]">
                          <div
                            className="bar-fill h-full rounded-full bg-rose-600"
                            style={{ width: `${outPct}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-[#57534E]">Received</span>
                          <span className="font-mono tabular-nums text-[#44403C]">₹{fmt(m.in)}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#1C1917]/[0.07]">
                          <div
                            className="bar-fill h-full rounded-full bg-emerald-600"
                            style={{ width: `${inPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </ScrollReveal>
    </div>
  );
};
