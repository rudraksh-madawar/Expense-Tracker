import React, { useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import type { BudgetSettings } from '../types/ledger';
import { fmt, fmtCompact, formatPct, monthLabelFromKey, round2 } from '../utils/ledgerLogic';
import type { ManagementRecommendation, SpendingInsights } from '../utils/spendingInsights';

interface SpendingAnalysisSectionProps {
  selectedMonth: string;
  budgets: BudgetSettings;
  insights: SpendingInsights;
  onUpdateBudgets: (next: BudgetSettings) => void;
}

const TONE_DOT: Record<ManagementRecommendation['tone'], string> = {
  danger: 'bg-rose-600',
  warn: 'bg-amber-500',
  tip: 'bg-indigo-600',
  good: 'bg-emerald-600',
};

export const SpendingAnalysisSection: React.FC<SpendingAnalysisSectionProps> = ({
  selectedMonth,
  budgets,
  insights,
  onUpdateBudgets,
}) => {
  const [showAllDrivers, setShowAllDrivers] = useState(false);

  const handleQuickApply = (rec: ManagementRecommendation) => {
    if (!rec.suggestedAmount || rec.suggestedAmount <= 0) return;
    if (rec.suggestedTarget === 'monthly') {
      onUpdateBudgets({
        ...budgets,
        monthlyLimit: round2(rec.suggestedAmount),
      });
    } else if (rec.suggestedTarget === 'category' && rec.suggestedCategory) {
      onUpdateBudgets({
        ...budgets,
        categories: {
          ...budgets.categories,
          [rec.suggestedCategory]: round2(rec.suggestedAmount),
        },
      });
    }
  };

  const visibleDrivers = showAllDrivers
    ? insights.categoryInsights
    : insights.categoryInsights.slice(0, 6);

  const topDriver = insights.categoryInsights[0] ?? null;

  return (
    <section
      aria-label="Spending analysis"
      className="surface-card rounded-2xl overflow-hidden"
    >
      <div className="px-5 py-4 sm:px-6 sm:py-5">
        <h2 className="font-display text-base font-semibold text-[#1C1917]">
          Spending analysis
        </h2>
        <p className="mt-0.5 text-xs text-[#57534E]">
          Where you spend more · {monthLabelFromKey(selectedMonth)} vs.{' '}
          {monthLabelFromKey(insights.prevMonth)}
        </p>
      </div>

      {insights.totalSpent === 0 ? (
        <p className="border-t border-[#1C1917]/[0.07] px-5 py-10 text-center text-sm text-[#78716C]">
          Record expenses in {monthLabelFromKey(selectedMonth)} to see top spending drivers,
          month-over-month spikes, and management tips.
        </p>
      ) : (
        <>
          {/* Flat hairline-divided spending pace & comparison strip */}
          <div className="grid grid-cols-1 divide-y divide-[#1C1917]/[0.07] border-t border-[#1C1917]/[0.07] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="px-5 py-3.5 sm:px-6">
              <span className="block text-[11px] font-medium text-[#57534E]">Daily pace</span>
              <span className="mt-1 block font-mono text-base font-semibold tabular-nums text-[#1C1917]">
                ₹{fmtCompact(insights.dailyAvg)}
                <span className="text-xs font-normal text-[#78716C]">/day</span>
              </span>
              <span className="mt-0.5 block text-[11px] text-[#78716C] tabular-nums">
                {insights.isCurrentMonth
                  ? `Projects to ₹${fmtCompact(insights.projectedMonthTotal)}`
                  : `${insights.daysInMonth} days total`}
              </span>
            </div>

            <div className="px-5 py-3.5 sm:px-6">
              <span className="block text-[11px] font-medium text-[#57534E]">vs. previous month</span>
              {insights.prevTotalSpent > 0 ? (
                <>
                  <span
                    className={`mt-1 block font-mono text-base font-semibold tabular-nums ${
                      insights.totalDelta > 0
                        ? 'text-rose-700'
                        : insights.totalDelta < 0
                          ? 'text-emerald-700'
                          : 'text-[#1C1917]'
                    }`}
                  >
                    {insights.totalDelta > 0 ? '+' : insights.totalDelta < 0 ? '-' : ''}₹
                    {fmtCompact(Math.abs(insights.totalDelta))}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[#78716C] tabular-nums">
                    {insights.totalDeltaPct !== null
                      ? `${insights.totalDeltaPct >= 0 ? '+' : ''}${Math.round(insights.totalDeltaPct)}% from ₹${fmtCompact(insights.prevTotalSpent)}`
                      : `From ₹${fmtCompact(insights.prevTotalSpent)}`}
                  </span>
                </>
              ) : (
                <>
                  <span className="mt-1 block text-sm font-semibold text-[#1C1917]">
                    No prior data
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[#78716C]">
                    ₹0 spent in {monthLabelFromKey(insights.prevMonth)}
                  </span>
                </>
              )}
            </div>

            <div className="px-5 py-3.5 sm:px-6">
              <span className="block text-[11px] font-medium text-[#57534E]">
                {insights.smallLeaksTotal > 0 ? 'Small frequent buys' : 'Biggest category'}
              </span>
              {insights.smallLeaksTotal > 0 ? (
                <>
                  <span className="mt-1 block font-mono text-base font-semibold tabular-nums text-amber-700">
                    ₹{fmtCompact(insights.smallLeaksTotal)}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[#78716C]">
                    {insights.smallLeaks.reduce((s, c) => s + c.count, 0)} buys across{' '}
                    {insights.smallLeaks.length}{' '}
                    {insights.smallLeaks.length === 1 ? 'item' : 'items'}
                  </span>
                </>
              ) : topDriver ? (
                <>
                  <span className="mt-1 block truncate text-sm font-semibold text-[#1C1917]">
                    {topDriver.name}
                  </span>
                  <span className="mt-0.5 block font-mono text-[11px] tabular-nums text-[#78716C]">
                    {formatPct(topDriver.sharePct)} of total spend
                  </span>
                </>
              ) : null}
            </div>
          </div>

          {/* Ranked top spending drivers */}
          <div className="border-t border-[#1C1917]/[0.07] px-5 py-4 sm:px-6">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-xs font-medium text-[#57534E]">Top spending drivers</h3>
              <span className="text-[11px] text-[#78716C]">share of total spend</span>
            </div>

            <ul className="mt-3 space-y-3.5">
              {visibleDrivers.map((cat) => {
                const barWidth = Math.max(4, Math.round(cat.sharePct));
                const barColor = cat.isSpike
                  ? 'bg-rose-600'
                  : cat.isSmallLeak
                    ? 'bg-amber-500'
                    : 'bg-indigo-600';

                return (
                  <li key={cat.name} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <span className="truncate text-sm font-medium text-[#1C1917]">
                          {cat.name}
                        </span>
                        <span className="ml-2 text-[11px] text-[#78716C] tabular-nums">
                          {cat.count} {cat.count === 1 ? 'entry' : 'entries'}
                          {cat.isSmallLeak ? ' · frequent small buys' : ''}
                        </span>
                      </div>

                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <span className="text-xs font-semibold text-[#1C1917]">
                          ₹{fmt(cat.total)}
                        </span>
                        <span className="ml-1.5 text-[11px] text-[#78716C]">
                          {formatPct(cat.sharePct)}
                        </span>
                      </div>
                    </div>

                    <div className="h-1.5 overflow-hidden rounded-full bg-[#1C1917]/[0.07]">
                      <div
                        className={`bar-fill h-full rounded-full ${barColor}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        {cat.prevTotal > 0 ? (
                          cat.delta > 0 ? (
                            <span className="inline-flex items-center gap-1 text-rose-700">
                              <TrendingUp className="h-3 w-3" aria-hidden="true" />
                              +₹{fmt(cat.delta)}
                              {cat.deltaPct !== null ? ` (+${Math.round(cat.deltaPct)}%)` : ''}
                            </span>
                          ) : cat.delta < 0 ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <TrendingDown className="h-3 w-3" aria-hidden="true" />
                              -₹{fmt(Math.abs(cat.delta))}
                              {cat.deltaPct !== null ? ` (${Math.round(cat.deltaPct)}%)` : ''}
                            </span>
                          ) : (
                            <span className="text-[#78716C]">Same as last month</span>
                          )
                        ) : (
                          <span className="text-[#78716C]">New vs. last month</span>
                        )}
                      </span>

                      {cat.budget === null ? (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBudgets({
                              ...budgets,
                              categories: { ...budgets.categories, [cat.name]: cat.suggestedLimit },
                            })
                          }
                          className="font-medium text-[#57534E] hover:text-indigo-700"
                        >
                          Cap at ₹{fmt(cat.suggestedLimit)}
                        </button>
                      ) : (
                        <span className="font-mono text-[#78716C]">
                          Capped at ₹{fmt(cat.budget)}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {insights.categoryInsights.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAllDrivers((v) => !v)}
                className="mt-3 text-xs font-medium text-indigo-700 hover:text-indigo-800"
              >
                {showAllDrivers
                  ? 'Show top 6'
                  : `Show all ${insights.categoryInsights.length} categories`}
              </button>
            )}
          </div>

          {/* Actionable management plan */}
          {insights.recommendations.length > 0 && (
            <div className="border-t border-[#1C1917]/[0.07] px-5 py-4 sm:px-6">
              <h3 className="text-xs font-medium text-[#57534E]">How to manage this</h3>
              <ul className="mt-2 divide-y divide-[#1C1917]/[0.07]">
                {insights.recommendations.map((rec) => (
                  <li
                    key={rec.id}
                    className="flex flex-col gap-2.5 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE_DOT[rec.tone]}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1C1917]">{rec.title}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#57534E]">
                          {rec.detail}
                        </p>
                      </div>
                    </div>

                    {rec.actionLabel && rec.suggestedAmount && (
                      <button
                        type="button"
                        onClick={() => handleQuickApply(rec)}
                        className="inline-flex h-10 shrink-0 items-center justify-center self-start rounded-xl border border-indigo-200/85 bg-indigo-50/75 px-3 text-xs font-medium text-indigo-700 shadow-[0_2px_8px_rgba(79,70,229,0.08)] transition-colors hover:bg-indigo-100/85 active:scale-[0.98] sm:h-8 sm:self-center whitespace-nowrap"
                      >
                        {rec.actionLabel}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
};
