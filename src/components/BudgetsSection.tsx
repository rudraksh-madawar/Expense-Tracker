import React, { useMemo, useRef, useState } from 'react';
import { Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import type { BudgetPeriod, BudgetSettings } from '../types/ledger';
import { fmt, fmtCompact, monthLabelFromKey, round2 } from '../utils/ledgerLogic';
import {
  getUnusedBudgetCategories,
  parseBudgetRows,
  type BudgetRowDraft,
  type SpendingInsights,
} from '../utils/spendingInsights';

interface BudgetsSectionProps {
  selectedMonth: string;
  budgets: BudgetSettings;
  insights: SpendingInsights;
  availableCategories?: string[];
  onUpdateBudgets: (next: BudgetSettings) => void;
}

function nextRowId(seqRef: React.MutableRefObject<number>): string {
  seqRef.current += 1;
  return `budget-row-${seqRef.current}`;
}

export const BudgetsSection: React.FC<BudgetsSectionProps> = ({
  selectedMonth,
  budgets,
  insights,
  availableCategories = [],
  onUpdateBudgets,
}) => {
  const [editingBudgets, setEditingBudgets] = useState(false);
  const [monthlyDraft, setMonthlyDraft] = useState('');
  const [dailyDraft, setDailyDraft] = useState('');
  const [budgetRows, setBudgetRows] = useState<BudgetRowDraft[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const rowSeqRef = useRef(0);
  const pendingFocusRef = useRef<{ id: string; field: 'name' | 'amount' } | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const allCategoryOptions = useMemo(() => {
    const names: string[] = [];
    insights.categoryInsights.forEach((c) => names.push(c.name));
    Object.keys(budgets.categories).forEach((k) => names.push(k));
    availableCategories.forEach((c) => names.push(c));
    return getUnusedBudgetCategories(names, []);
  }, [insights.categoryInsights, budgets.categories, availableCategories]);

  const unusedQuickAddCategories = useMemo(
    () =>
      getUnusedBudgetCategories(
        allCategoryOptions,
        budgetRows.map((r) => r.name)
      ),
    [allCategoryOptions, budgetRows]
  );

  const categoryBudgetItems = insights.categoryBudgets;

  const hasAnyBudget =
    insights.budgetStatus.limit !== null ||
    insights.dailyBudgetStatus.limit !== null ||
    categoryBudgetItems.length > 0;

  const focusPendingInput = () => {
    window.requestAnimationFrame(() => {
      const target = pendingFocusRef.current;
      if (!target) return;
      inputRefs.current[`${target.id}:${target.field}`]?.focus();
      pendingFocusRef.current = null;
    });
  };

  const openEditor = (focusField?: 'monthly' | 'daily') => {
    setMonthlyDraft(budgets.monthlyLimit ? String(round2(budgets.monthlyLimit)) : '');
    setDailyDraft(budgets.dailyLimit ? String(round2(budgets.dailyLimit)) : '');
    const existingRows: BudgetRowDraft[] = Object.entries(budgets.categories)
      .filter(([, val]) => typeof val === 'number' && val > 0)
      .map(([name, val]) => ({
        id: nextRowId(rowSeqRef),
        name,
        amount: String(round2(val)),
        period: budgets.categoryPeriods?.[name] ?? 'monthly',
      }));

    if (existingRows.length === 0) {
      // Seed one blank row so adding multiple options starts ready to type
      existingRows.push({ id: nextRowId(rowSeqRef), name: '', amount: '', period: 'monthly' });
    }

    setBudgetRows(existingRows);
    setFormError(null);
    setEditingBudgets(true);

    if (focusField) {
      window.requestAnimationFrame(() => {
        const id = focusField === 'daily' ? 'budget-daily-limit' : 'budget-monthly-limit';
        document.getElementById(id)?.focus();
      });
    }
  };

  const handleAddRow = (presetName = '') => {
    const id = nextRowId(rowSeqRef);
    setBudgetRows((prev) => {
      if (presetName && prev.length === 1 && !prev[0].name.trim() && !prev[0].amount.trim()) {
        pendingFocusRef.current = { id: prev[0].id, field: 'amount' };
        return [{ ...prev[0], name: presetName }];
      }
      pendingFocusRef.current = { id, field: presetName ? 'amount' : 'name' };
      return [...prev, { id, name: presetName, amount: '', period: 'monthly' }];
    });
    setFormError(null);
    focusPendingInput();
  };

  const handleUpdateRow = (
    id: string,
    patch: Partial<Pick<BudgetRowDraft, 'name' | 'amount' | 'period'>>
  ) => {
    setBudgetRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    if (formError) setFormError(null);
  };

  const handleRemoveRow = (id: string) => {
    setBudgetRows((prev) => prev.filter((row) => row.id !== id));
    if (formError) setFormError(null);
  };

  const handleSaveBudgets = (e: React.FormEvent) => {
    e.preventDefault();
    const { settings, duplicateNames, missingAmountNames } = parseBudgetRows(
      monthlyDraft,
      budgetRows,
      dailyDraft
    );
    if (duplicateNames.length > 0) {
      setFormError(`Duplicate budget name: ${duplicateNames.join(', ')}. Rename or remove the duplicate.`);
      return;
    }
    if (missingAmountNames.length > 0) {
      setFormError(`Enter a valid amount greater than ₹0 for: ${missingAmountNames.join(', ')}.`);
      return;
    }
    onUpdateBudgets(settings);
    setFormError(null);
    setEditingBudgets(false);
  };

  const handleClearBudgets = () => {
    onUpdateBudgets({ monthlyLimit: null, dailyLimit: null, categories: {} });
    setMonthlyDraft('');
    setDailyDraft('');
    setBudgetRows([]);
    setFormError(null);
    setEditingBudgets(false);
  };

  const monthlyBarTone =
    insights.budgetStatus.status === 'over'
      ? 'bg-rose-600'
      : insights.budgetStatus.status === 'warning'
        ? 'bg-amber-500'
        : 'bg-emerald-600';

  const dailyBarTone =
    insights.dailyBudgetStatus.status === 'over'
      ? 'bg-rose-600'
      : insights.dailyBudgetStatus.status === 'warning'
        ? 'bg-amber-500'
        : 'bg-emerald-600';

  return (
    <section
      aria-label="Budgets"
      className="surface-card rounded-2xl overflow-hidden"
    >
      <div className="flex items-start justify-between gap-3 px-5 py-4 sm:px-6 sm:py-5">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-[#1C1917]">Budgets</h2>
          <p className="mt-0.5 text-xs text-[#57534E]">
            {monthLabelFromKey(selectedMonth)}
            {categoryBudgetItems.length > 0
              ? ` · ${categoryBudgetItems.length} category ${categoryBudgetItems.length === 1 ? 'cap' : 'caps'}`
              : hasAnyBudget
                ? ' · Active limits'
                : ' · Monthly, daily & category limits'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => (editingBudgets ? setEditingBudgets(false) : openEditor())}
          aria-expanded={editingBudgets}
          className="glass-btn inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#44403C] hover:text-[#1C1917] active:scale-[0.98] sm:h-9 whitespace-nowrap"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          {editingBudgets ? 'Close' : 'Set budgets'}
        </button>
      </div>

      {/* Inline multi-budget editor */}
      {editingBudgets && (() => {
        const parsedMonthlyNum = round2(Number.parseFloat(monthlyDraft));
        const hasMonthlyDraft = Number.isFinite(parsedMonthlyNum) && parsedMonthlyNum > 0;
        const parsedDailyNum = round2(Number.parseFloat(dailyDraft));
        const hasDailyDraft = Number.isFinite(parsedDailyNum) && parsedDailyNum > 0;
        const monthlyFromDaily = hasDailyDraft ? round2(parsedDailyNum * insights.daysInMonth) : 0;
        const dailyFromMonthly = hasMonthlyDraft ? round2(parsedMonthlyNum / insights.daysInMonth) : 0;

        return (
          <form
            onSubmit={handleSaveBudgets}
            className="space-y-4 border-t border-[#1C1917]/[0.06] bg-white/38 px-5 py-4 sm:px-6"
          >
            <div className="space-y-3">
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <label htmlFor="budget-monthly-limit" className="block text-sm font-medium text-[#1C1917]">
                    Overall monthly budget
                  </label>
                  {hasMonthlyDraft ? (
                    <p className="mt-0.5 text-[11px] text-[#78716C] tabular-nums">
                      ≈ ₹{fmt(dailyFromMonthly)}/day ({insights.daysInMonth} days)
                      {!hasDailyDraft && (
                        <button
                          type="button"
                          onClick={() => setDailyDraft(String(dailyFromMonthly))}
                          className="ml-2 font-medium text-indigo-700 hover:text-indigo-800"
                        >
                          Use as daily
                        </button>
                      )}
                    </p>
                  ) : hasDailyDraft ? (
                    <p className="mt-0.5 text-[11px] text-[#78716C] tabular-nums">
                      Auto-sets to ₹{fmt(monthlyFromDaily)} from daily budget
                    </p>
                  ) : null}
                </div>
                <div className="relative w-full sm:w-44 shrink-0">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#78716C]">
                    ₹
                  </span>
                  <input
                    id="budget-monthly-limit"
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    enterKeyHint="done"
                    placeholder={hasDailyDraft ? String(monthlyFromDaily) : 'No limit'}
                    value={monthlyDraft}
                    onChange={(e) => setMonthlyDraft(e.target.value)}
                    className="glass-input h-11 w-full rounded-xl pl-7 pr-3 text-right font-mono text-base tabular-nums text-[#1C1917] placeholder:text-[#8E8781] sm:h-9 sm:text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <label htmlFor="budget-daily-limit" className="block text-sm font-medium text-[#44403C]">
                    Daily budget <span className="text-xs font-normal text-[#78716C]">(optional)</span>
                  </label>
                  {hasDailyDraft && (
                    <p className="mt-0.5 text-[11px] text-[#78716C] tabular-nums">
                      × {insights.daysInMonth} days = ₹{fmt(monthlyFromDaily)}/mo
                      {Math.abs(parsedMonthlyNum - monthlyFromDaily) > 0.01 && (
                        <button
                          type="button"
                          onClick={() => setMonthlyDraft(String(monthlyFromDaily))}
                          className="ml-2 font-medium text-indigo-700 hover:text-indigo-800"
                        >
                          Use as monthly
                        </button>
                      )}
                    </p>
                  )}
                </div>
                <div className="relative w-full sm:w-44 shrink-0">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#78716C]">
                    ₹
                  </span>
                  <input
                    id="budget-daily-limit"
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    enterKeyHint="done"
                    placeholder="Per day"
                    value={dailyDraft}
                    onChange={(e) => setDailyDraft(e.target.value)}
                    className="glass-input h-11 w-full rounded-xl pl-7 pr-3 text-right font-mono text-base tabular-nums text-[#1C1917] placeholder:text-[#8E8781] sm:h-9 sm:text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t border-[#1C1917]/[0.07] pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#57534E]">
                  Category & custom budgets
                  {budgetRows.length > 0 && (
                    <span className="ml-1.5 text-[#78716C] tabular-nums">({budgetRows.length})</span>
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => handleAddRow('')}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-indigo-200/85 bg-indigo-50/75 px-2.5 text-xs font-medium text-indigo-700 transition-colors hover:bg-indigo-100/80 active:scale-[0.98] sm:h-8 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add budget
                </button>
              </div>

              <datalist id="budget-category-options">
                {allCategoryOptions.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>

              {budgetRows.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#1C1917]/[0.14] px-3.5 py-3 text-xs text-[#78716C]">
                  No category budgets added yet. Tap Add budget or pick categories below.
                </p>
              ) : (
                <div className="space-y-3">
                  {budgetRows.map((row, idx) => {
                    const rowPeriod: BudgetPeriod = row.period ?? 'monthly';
                    const parsedRowAmt = round2(Number.parseFloat(row.amount));
                    const hasRowAmt = Number.isFinite(parsedRowAmt) && parsedRowAmt > 0;
                    const labelName = row.name.trim() || 'this category';

                    return (
                      <div key={row.id} className="space-y-1.5">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <input
                            ref={(el) => {
                              inputRefs.current[`${row.id}:name`] = el;
                            }}
                            type="text"
                            list="budget-category-options"
                            autoCapitalize="words"
                            enterKeyHint="next"
                            aria-label={`Budget name ${idx + 1}`}
                            placeholder="Category or name (e.g. Food, Gym)"
                            value={row.name}
                            onChange={(e) => handleUpdateRow(row.id, { name: e.target.value })}
                            className="glass-input h-11 w-full shrink-0 rounded-xl px-3 text-sm text-[#1C1917] placeholder:text-[#8E8781] sm:h-9 sm:w-auto sm:min-w-0 sm:flex-1"
                          />
                          <div className="flex items-center gap-2 sm:shrink-0">
                            <div className="relative flex-1 sm:w-32 sm:flex-none">
                              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#78716C]">
                                ₹
                              </span>
                              <input
                                ref={(el) => {
                                  inputRefs.current[`${row.id}:amount`] = el;
                                }}
                                type="number"
                                min="0"
                                step="0.01"
                                inputMode="decimal"
                                enterKeyHint="done"
                                aria-label={`Budget amount ${idx + 1}`}
                                placeholder={rowPeriod === 'daily' ? 'Per day' : 'Per month'}
                                value={row.amount}
                                onChange={(e) => handleUpdateRow(row.id, { amount: e.target.value })}
                                className="glass-input h-11 w-full rounded-xl pl-7 pr-3 text-right font-mono text-base tabular-nums text-[#1C1917] placeholder:text-[#8E8781] sm:h-9 sm:text-sm"
                              />
                            </div>
                            <div
                              role="group"
                              aria-label={`Budget period ${idx + 1}`}
                              className="glass-segment flex h-11 shrink-0 items-center rounded-xl p-0.5 sm:h-9"
                            >
                              {(['daily', 'monthly'] as const).map((period) => {
                                const selected = rowPeriod === period;
                                return (
                                  <button
                                    key={period}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => handleUpdateRow(row.id, { period })}
                                    className={`h-full rounded-[9px] px-2.5 text-[11px] font-medium transition-all whitespace-nowrap ${
                                      selected
                                        ? 'bg-white/92 text-[#1C1917] shadow-[0_1px_4px_rgba(28,25,23,0.1)]'
                                        : 'text-[#57534E] hover:text-[#1C1917]'
                                    }`}
                                  >
                                    {period === 'daily' ? 'Day' : 'Mo'}
                                  </button>
                                );
                              })}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(row.id)}
                              aria-label={`Remove budget ${row.name.trim() || idx + 1}`}
                              className="glass-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#57534E] hover:text-rose-700 active:scale-[0.98] sm:h-9 sm:w-9"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                        {rowPeriod === 'daily' && (
                          <p className="pl-1 text-[11px] text-[#78716C] tabular-nums">
                            Only {labelName} expenses count toward this daily limit
                            {hasRowAmt
                              ? ` · ≈ ₹${fmt(round2(parsedRowAmt * insights.daysInMonth))}/mo`
                              : ''}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {unusedQuickAddCategories.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] text-[#78716C]">Quick add</p>
                  <div className="flex flex-wrap gap-1.5">
                    {unusedQuickAddCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => handleAddRow(cat)}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/75 bg-white/50 px-2.5 text-xs text-[#44403C] transition-colors hover:border-indigo-200 hover:bg-indigo-50/75 hover:text-indigo-800 active:scale-[0.98] sm:h-7"
                      >
                        <Plus className="h-3 w-3 text-[#78716C]" aria-hidden="true" />
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {formError && (
                <p role="alert" className="text-xs font-medium text-rose-700">
                  {formError}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleClearBudgets}
                className="text-xs font-medium text-[#57534E] hover:text-rose-700"
              >
                Clear all budgets
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setEditingBudgets(false);
                  }}
                  className="glass-btn h-10 rounded-xl px-3.5 text-xs font-medium text-[#44403C] sm:h-9"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="glass-cta h-10 rounded-xl bg-[#1C1917] px-4 text-xs font-semibold text-white hover:opacity-90 sm:h-9"
                >
                  Save budgets
                </button>
              </div>
            </div>
          </form>
        );
      })()}

      {/* Budget overview */}
      <div className="grid grid-cols-1 divide-y divide-[#1C1917]/[0.07] border-t border-[#1C1917]/[0.07] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <div className="px-5 py-3.5 sm:px-6">
          <span className="block text-[11px] font-medium text-[#57534E]">Monthly budget</span>
          {insights.budgetStatus.limit !== null ? (
            <>
              <span
                className={`mt-1 block font-mono text-base font-semibold tabular-nums ${
                  insights.budgetStatus.status === 'over'
                    ? 'text-rose-700'
                    : insights.budgetStatus.status === 'warning'
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {insights.budgetStatus.remaining < 0
                  ? `₹${fmtCompact(Math.abs(insights.budgetStatus.remaining))} over`
                  : `₹${fmtCompact(insights.budgetStatus.remaining)} left`}
              </span>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#1C1917]/[0.07]">
                <div
                  className={`bar-fill h-full rounded-full ${monthlyBarTone}`}
                  style={{ width: `${Math.min(100, Math.round(insights.budgetStatus.pctUsed))}%` }}
                />
              </div>
              <span className="mt-1 block text-[11px] text-[#78716C] tabular-nums">
                ₹{fmtCompact(insights.budgetStatus.limit)} − ₹{fmtCompact(insights.budgetStatus.spent)} spent
                {insights.budgetStatus.derivedFromDaily && insights.dailyBudgetStatus.limit !== null
                  ? ` (₹${fmtCompact(insights.dailyBudgetStatus.limit)}/day × ${insights.daysInMonth})`
                  : ''}
              </span>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openEditor('monthly')}
                className="mt-1 block text-sm font-medium text-indigo-700 hover:text-indigo-800"
              >
                Set a limit
              </button>
              <span className="mt-0.5 block text-[11px] text-[#78716C]">
                Tracks remaining spend & safe pace
              </span>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 sm:px-6">
          <span className="block text-[11px] font-medium text-[#57534E]">Daily budget</span>
          {insights.dailyBudgetStatus.limit !== null ? (
            insights.isCurrentMonth ? (
              <>
                <span
                  className={`mt-1 block font-mono text-base font-semibold tabular-nums ${
                    insights.dailyBudgetStatus.status === 'over'
                      ? 'text-rose-700'
                      : insights.dailyBudgetStatus.status === 'warning'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {insights.dailyBudgetStatus.remainingToday < 0
                    ? `Today ₹${fmtCompact(Math.abs(insights.dailyBudgetStatus.remainingToday))} over`
                    : `Today ₹${fmtCompact(insights.dailyBudgetStatus.remainingToday)} left`}
                </span>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#1C1917]/[0.07]">
                  <div
                    className={`bar-fill h-full rounded-full ${dailyBarTone}`}
                    style={{
                      width: `${Math.min(100, Math.round(insights.dailyBudgetStatus.pctUsed))}%`,
                    }}
                  />
                </div>
                <span className="mt-1 block text-[11px] text-[#78716C] tabular-nums">
                  ₹{fmtCompact(insights.dailyBudgetStatus.limit)}/day − ₹
                  {fmtCompact(insights.dailyBudgetStatus.todaySpent)} spent today
                </span>
              </>
            ) : (
              <>
                <span
                  className={`mt-1 block font-mono text-base font-semibold tabular-nums ${
                    insights.dailyBudgetStatus.daysOverCount > 0
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                  }`}
                >
                  ₹{fmtCompact(insights.dailyBudgetStatus.limit)}
                  <span className="text-xs font-normal text-[#78716C]">/day</span>
                </span>
                <span className="mt-1 block text-[11px] text-[#78716C] tabular-nums">
                  {insights.dailyBudgetStatus.daysOverCount > 0
                    ? `Over limit on ${insights.dailyBudgetStatus.daysOverCount} ${insights.dailyBudgetStatus.daysOverCount === 1 ? 'day' : 'days'}`
                    : 'Stayed within daily limit'}
                </span>
              </>
            )
          ) : (
            <>
              <button
                type="button"
                onClick={() => openEditor('daily')}
                className="mt-1 block text-sm font-medium text-indigo-700 hover:text-indigo-800"
              >
                Set a daily limit
              </button>
              <span className="mt-0.5 block text-[11px] text-[#78716C]">
                Tracks today&apos;s spending vs. target
              </span>
            </>
          )}
        </div>
      </div>

      {/* Category & custom budget progress (subtracts matching spends directly from budget) */}
      {categoryBudgetItems.length > 0 && (
        <div className="border-t border-[#1C1917]/[0.07] px-5 py-4 sm:px-6">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-xs font-medium text-[#57534E]">
              Category budgets ({categoryBudgetItems.length})
            </h3>
            <span className="text-[11px] text-[#78716C]">budget − spent = left</span>
          </div>

          <ul className="mt-3 space-y-3.5">
            {categoryBudgetItems.map((item) => {
              const isDaily = item.period === 'daily';
              const isPastDaily = isDaily && !insights.isCurrentMonth;
              const barWidth =
                item.spent > 0 ? Math.min(100, Math.max(4, Math.round(item.pctUsed))) : 0;
              const barTone =
                item.status === 'over'
                  ? 'bg-rose-600'
                  : item.status === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-emerald-600';
              const remainTone =
                item.status === 'over'
                  ? 'text-rose-700'
                  : item.status === 'warning'
                    ? 'text-amber-700'
                    : 'text-emerald-700';

              return (
                <li key={item.name} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="flex min-w-0 items-baseline gap-2">
                      <span className="truncate text-sm font-medium text-[#1C1917]">
                        {item.name}
                      </span>
                      {isDaily && (
                        <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-[#78716C]">
                          Daily · {item.name} only
                        </span>
                      )}
                    </span>
                    <span className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${remainTone}`}>
                      {isPastDaily
                        ? `₹${fmt(item.budget)}/day`
                        : item.remaining < 0
                          ? `₹${fmt(Math.abs(item.remaining))} over${isDaily ? ' today' : ''}`
                          : `₹${fmt(item.remaining)} left${isDaily ? ' today' : ''}`}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[#1C1917]/[0.07]">
                    {barWidth > 0 && (
                      <div
                        className={`bar-fill h-full rounded-full ${barTone}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                    <span className="text-[#57534E]">
                      {isPastDaily
                        ? item.daysOverCount > 0
                          ? `Over on ${item.daysOverCount} ${item.daysOverCount === 1 ? 'day' : 'days'} · ₹${fmt(item.monthSpent)} total`
                          : `Within limit · ₹${fmt(item.monthSpent)} total`
                        : isDaily
                          ? `₹${fmt(item.budget)}/day − ₹${fmt(item.spent)} ${item.name} today${
                              item.count > 0
                                ? ` · ${item.count} ${item.count === 1 ? 'entry' : 'entries'}`
                                : ''
                            }`
                          : `₹${fmt(item.budget)} − ₹${fmt(item.spent)} spent${
                              item.count > 0
                                ? ` · ${item.count} ${item.count === 1 ? 'entry' : 'entries'}`
                                : ''
                            }`}
                    </span>
                    <span className={`font-mono ${item.status === 'ok' ? 'text-[#57534E]' : remainTone}`}>
                      {isPastDaily
                        ? `${Math.round(item.pctUsed)}% mo`
                        : `${Math.round(item.pctUsed)}% used`}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
};
