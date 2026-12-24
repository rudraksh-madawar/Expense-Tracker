import React, { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import type { BudgetSettings, HistoryEntry } from '../types/ledger';
import { fmt, fmtCompact, monthKey, round2 } from '../utils/ledgerLogic';
import { EMPTY_BUDGETS, computeSpendingInsights } from '../utils/spendingInsights';

interface HomeTodaySummaryProps {
  history: HistoryEntry[];
  budgets?: BudgetSettings;
  onOpenBudgets: () => void;
}

function isSameLocalDay(ts: number, ref: Date): boolean {
  const d = new Date(ts);
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

export const HomeTodaySummary: React.FC<HomeTodaySummaryProps> = ({
  history,
  budgets,
  onOpenBudgets,
}) => {
  const summary = useMemo(() => {
    const now = new Date();
    const todayEntries = history.filter(
      (h): h is Extract<HistoryEntry, { type: 'in' | 'out' }> =>
        h.type === 'out' && isSameLocalDay(h.ts, now)
    );
    const todaySpent = round2(todayEntries.reduce((s, h) => s + h.total, 0));
    const todayCount = todayEntries.length;

    const insights = computeSpendingInsights(
      history,
      monthKey(now.getTime()),
      budgets ?? EMPTY_BUDGETS,
      now.getTime()
    );

    if (insights.dailyBudgetStatus.limit !== null) {
      return {
        todaySpent,
        todayCount,
        budgetMode: 'daily' as const,
        budgetLabel: "Today's budget left",
        remaining: insights.dailyBudgetStatus.remainingToday,
        limit: insights.dailyBudgetStatus.limit,
        pctUsed: insights.dailyBudgetStatus.pctUsed,
        status: insights.dailyBudgetStatus.status,
        subLabel: `₹${fmtCompact(insights.dailyBudgetStatus.limit)}/day − ₹${fmtCompact(todaySpent)}`,
      };
    }

    const dailyCatBudgets = insights.categoryBudgets.filter((b) => b.period === 'daily');
    if (dailyCatBudgets.length > 0) {
      if (dailyCatBudgets.length === 1) {
        const only = dailyCatBudgets[0];
        return {
          todaySpent,
          todayCount,
          budgetMode: 'daily-cat' as const,
          budgetLabel: `${only.name} left today`,
          remaining: only.remaining,
          limit: only.budget,
          pctUsed: only.pctUsed,
          status: only.status,
          subLabel: `₹${fmtCompact(only.budget)}/day − ₹${fmtCompact(only.spent)} ${only.name}`,
        };
      }
      const totalDailyCap = round2(dailyCatBudgets.reduce((s, b) => s + b.budget, 0));
      const totalDailyUsed = round2(dailyCatBudgets.reduce((s, b) => s + b.spent, 0));
      const remaining = round2(totalDailyCap - totalDailyUsed);
      const pctUsed = totalDailyCap > 0 ? (totalDailyUsed / totalDailyCap) * 100 : 0;
      const status =
        remaining < -0.004 ? 'over' : pctUsed >= 80 ? 'warning' : 'ok';
      return {
        todaySpent,
        todayCount,
        budgetMode: 'daily-cat' as const,
        budgetLabel: 'Daily budgets left',
        remaining,
        limit: totalDailyCap,
        pctUsed,
        status,
        subLabel: `${dailyCatBudgets.length} isolated daily limits`,
      };
    }

    if (insights.budgetStatus.limit !== null) {
      return {
        todaySpent,
        todayCount,
        budgetMode: 'monthly' as const,
        budgetLabel: 'Budget left',
        remaining: insights.budgetStatus.remaining,
        limit: insights.budgetStatus.limit,
        pctUsed: insights.budgetStatus.pctUsed,
        status: insights.budgetStatus.status,
        subLabel: `₹${fmtCompact(insights.budgetStatus.limit)}/mo − ₹${fmtCompact(insights.budgetStatus.spent)}`,
      };
    }

    if (insights.categoryBudgets.length > 0) {
      const totalCap = round2(insights.categoryBudgets.reduce((s, b) => s + b.budget, 0));
      const totalUsed = round2(insights.categoryBudgets.reduce((s, b) => s + b.spent, 0));
      const remaining = round2(totalCap - totalUsed);
      const pctUsed = totalCap > 0 ? (totalUsed / totalCap) * 100 : 0;
      const status =
        remaining < -0.004 ? 'over' : pctUsed >= 80 ? 'warning' : 'ok';
      return {
        todaySpent,
        todayCount,
        budgetMode: 'categories' as const,
        budgetLabel: 'Budget left',
        remaining,
        limit: totalCap,
        pctUsed,
        status,
        subLabel: `${insights.categoryBudgets.length} active ${
          insights.categoryBudgets.length === 1 ? 'budget' : 'budgets'
        }`,
      };
    }

    return {
      todaySpent,
      todayCount,
      budgetMode: 'none' as const,
      budgetLabel: 'Budget left',
      remaining: 0,
      limit: null,
      pctUsed: 0,
      status: 'none' as const,
      subLabel: 'Tap to set a limit',
    };
  }, [history, budgets]);

  const remainTone =
    summary.status === 'over'
      ? 'text-rose-700'
      : summary.status === 'warning'
        ? 'text-amber-700'
        : 'text-emerald-700';

  const barTone =
    summary.status === 'over'
      ? 'bg-rose-600'
      : summary.status === 'warning'
        ? 'bg-amber-500'
        : 'bg-emerald-600';

  return (
    <section
      aria-label="Today's spend and remaining budget"
      className="surface-card overflow-hidden rounded-2xl"
    >
      <div className="grid grid-cols-2 divide-x divide-[#1C1917]/[0.07]">
        {/* Left: Today's spend */}
        <div className="px-4 py-3.5 sm:px-5 sm:py-4">
          <span className="block text-[11px] font-medium text-[#57534E]">
            Today&apos;s spend
          </span>
          <span
            data-testid="home-today-spend"
            className={`mt-1 block truncate font-mono text-lg font-semibold tabular-nums sm:text-xl ${
              summary.todaySpent > 0 ? 'text-rose-700' : 'text-[#1C1917]'
            }`}
          >
            ₹{fmt(summary.todaySpent)}
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-[#78716C] tabular-nums">
            {summary.todayCount === 0
              ? 'No expenses yet'
              : `${summary.todayCount} ${summary.todayCount === 1 ? 'expense' : 'expenses'} today`}
          </span>
        </div>

        {/* Right: Budget left (clickable to open Budgets tab) */}
        <button
          type="button"
          onClick={onOpenBudgets}
          className="group relative flex flex-col justify-start px-4 py-3.5 text-left transition-colors hover:bg-white/40 active:bg-white/55 sm:px-5 sm:py-4 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-600"
        >
          <span className="flex items-center justify-between gap-1 text-[11px] font-medium text-[#57534E]">
            <span className="truncate">{summary.budgetLabel}</span>
            <ChevronRight
              className="h-3.5 w-3.5 shrink-0 text-[#A8A29E] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#57534E]"
              aria-hidden="true"
            />
          </span>

          {summary.budgetMode === 'none' ? (
            <>
              <span className="mt-1 block text-base font-semibold text-indigo-700 sm:text-lg">
                Set budget
              </span>
              <span className="mt-0.5 block truncate text-[11px] text-[#78716C]">
                {summary.subLabel}
              </span>
            </>
          ) : (
            <>
              <span
                data-testid="home-budget-left"
                className={`mt-1 block truncate font-mono text-lg font-semibold tabular-nums sm:text-xl ${remainTone}`}
              >
                {summary.remaining < 0
                  ? `₹${fmt(Math.abs(summary.remaining))} over`
                  : `₹${fmt(summary.remaining)} left`}
              </span>
              <span className="mt-0.5 block truncate text-[11px] text-[#78716C] tabular-nums">
                {summary.subLabel}
              </span>
            </>
          )}

          {summary.limit !== null && (
            <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#1C1917]/[0.05]">
              <div
                className={`bar-fill h-full ${barTone}`}
                style={{ width: `${Math.min(100, Math.round(summary.pctUsed))}%` }}
              />
            </div>
          )}
        </button>
      </div>
    </section>
  );
};
