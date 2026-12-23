import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { BudgetSettings, HistoryEntry } from '../types/ledger';
import { monthKey, monthLabelFromKey, shiftMonthKey } from '../utils/ledgerLogic';
import { EMPTY_BUDGETS, computeSpendingInsights } from '../utils/spendingInsights';
import { BudgetsSection } from './BudgetsSection';
import { ScrollReveal } from './MotionPrimitives';

interface BudgetsViewProps {
  history: HistoryEntry[];
  budgets?: BudgetSettings;
  expenseCategories?: string[];
  onUpdateBudgets: (next: BudgetSettings) => void;
}

export const BudgetsView: React.FC<BudgetsViewProps> = ({
  history,
  budgets,
  expenseCategories = [],
  onUpdateBudgets,
}) => {
  const currentMonthKey = monthKey(Date.now());
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);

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
            Budgets
          </h1>
          <p className="mt-1 text-sm text-[#57534E]">
            Monthly, daily, and category limits tracked automatically.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[#1C1917]/[0.08] bg-white p-1 shadow-[0_1px_2px_rgba(28,25,23,0.03)]">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => setSelectedMonth((k) => shiftMonthKey(k, -1))}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#57534E] transition-colors hover:bg-[#F1EEE8] hover:text-[#1C1917] active:scale-95"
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
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#57534E] transition-colors hover:bg-[#F1EEE8] hover:text-[#1C1917] disabled:opacity-30 disabled:hover:bg-transparent active:scale-95"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <ScrollReveal>
        <BudgetsSection
          selectedMonth={selectedMonth}
          budgets={resolvedBudgets}
          insights={insights}
          availableCategories={expenseCategories}
          onUpdateBudgets={onUpdateBudgets}
        />
      </ScrollReveal>
    </div>
  );
};
