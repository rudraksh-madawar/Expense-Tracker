import type { BudgetPeriod, BudgetSettings, HistoryEntry } from '../types/ledger';
import { fmt, monthKey, round2, shiftMonthKey } from './ledgerLogic';

export type BudgetStatusLevel = 'none' | 'ok' | 'warning' | 'over';

export interface CategoryInsight {
  name: string;
  total: number;
  prevTotal: number;
  delta: number;
  deltaPct: number | null;
  sharePct: number;
  count: number;
  avgPerTx: number;
  budget: number | null;
  budgetUsedPct: number | null;
  budgetStatus: BudgetStatusLevel;
  isSpike: boolean;
  isSmallLeak: boolean;
  suggestedLimit: number;
}

export interface OverallBudgetStatus {
  limit: number | null;
  spent: number;
  remaining: number;
  pctUsed: number;
  dailySafeSpend: number | null;
  derivedFromDaily: boolean;
  status: BudgetStatusLevel;
}

export interface DailyBudgetStatus {
  limit: number | null;
  todaySpent: number;
  remainingToday: number;
  pctUsed: number;
  projectedMonthlyFromDaily: number | null;
  daysOverCount: number;
  status: BudgetStatusLevel;
}

export interface ManagementRecommendation {
  id: string;
  tone: 'danger' | 'warn' | 'tip' | 'good';
  title: string;
  detail: string;
  actionLabel?: string;
  suggestedTarget?: 'monthly' | 'category';
  suggestedCategory?: string;
  suggestedAmount?: number;
}

export interface UnusedBudgetCap {
  name: string;
  budget: number;
}

export interface CategoryBudgetStatus {
  name: string;
  period: BudgetPeriod;
  budget: number;
  spent: number;
  monthSpent: number;
  remaining: number;
  count: number;
  monthCount: number;
  daysOverCount: number;
  pctUsed: number;
  status: BudgetStatusLevel;
}

export interface BudgetRowDraft {
  id: string;
  name: string;
  amount: string;
  period?: BudgetPeriod;
}

export interface ParsedBudgetRows {
  settings: BudgetSettings;
  duplicateNames: string[];
  missingAmountNames: string[];
}

export interface SpendingInsights {
  selectedMonth: string;
  prevMonth: string;
  isCurrentMonth: boolean;
  daysElapsed: number;
  daysInMonth: number;
  daysRemaining: number;
  totalSpent: number;
  prevTotalSpent: number;
  totalDelta: number;
  totalDeltaPct: number | null;
  totalIncome: number;
  savingsRatePct: number | null;
  dailyAvg: number;
  projectedMonthTotal: number;
  budgetStatus: OverallBudgetStatus;
  dailyBudgetStatus: DailyBudgetStatus;
  categoryInsights: CategoryInsight[];
  categoryBudgets: CategoryBudgetStatus[];
  unusedBudgetCaps: UnusedBudgetCap[];
  smallLeaks: CategoryInsight[];
  smallLeaksTotal: number;
  recommendations: ManagementRecommendation[];
}

export const EMPTY_BUDGETS: BudgetSettings = {
  monthlyLimit: null,
  dailyLimit: null,
  categories: {},
};

function getDaysInMonth(key: string): number {
  const [y, m] = key.split('-').map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}

function niceRoundCap(amount: number): number {
  if (amount <= 50) return Math.max(20, Math.round(amount / 10) * 10);
  if (amount <= 500) return Math.max(50, Math.round(amount / 50) * 50);
  if (amount <= 5000) return Math.round(amount / 100) * 100;
  return Math.round(amount / 500) * 500;
}

function computeBudgetLevel(spent: number, limit: number | null): BudgetStatusLevel {
  if (!limit || limit <= 0) return 'none';
  if (spent > limit + 0.004) return 'over';
  if (spent / limit >= 0.8) return 'warning';
  return 'ok';
}

function entryGroupKey(h: Extract<HistoryEntry, { type: 'in' | 'out' }>): string {
  return (h.category && h.category.trim()) || (h.desc && h.desc.trim()) || 'Uncategorized';
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Matches an expense entry to at most one saved budget name (never double-counting).
 * Priority: exact category match -> exact description match -> whole-word match in category -> whole-word match in description.
 */
export function matchBudgetName(
  entry: Extract<HistoryEntry, { type: 'in' | 'out' }>,
  budgetNames: string[]
): string | null {
  if (budgetNames.length === 0) return null;
  const cat = (entry.category ?? '').trim().toLowerCase();
  const desc = (entry.desc ?? '').trim().toLowerCase();

  const sorted = [...budgetNames]
    .map((n) => n.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  if (cat) {
    const exactCat = sorted.find((name) => name.toLowerCase() === cat);
    if (exactCat) return exactCat;
  }

  if (desc) {
    const exactDesc = sorted.find((name) => name.toLowerCase() === desc);
    if (exactDesc) return exactDesc;
  }

  if (cat) {
    const wordCat = sorted.find((name) => {
      const re = new RegExp(`\\b${escapeRegExp(name.toLowerCase())}\\b`, 'i');
      return re.test(cat);
    });
    if (wordCat) return wordCat;
  }

  if (desc) {
    const wordDesc = sorted.find((name) => {
      const re = new RegExp(`\\b${escapeRegExp(name.toLowerCase())}\\b`, 'i');
      return re.test(desc);
    });
    if (wordDesc) return wordDesc;
  }

  return null;
}

/**
 * Pure spending analysis & budget management engine.
 * Compares the selected month against the previous month, flags spikes and frequent small
 * purchases, evaluates monthly/category budgets, and generates actionable rupee-level tips.
 */
export function computeSpendingInsights(
  history: HistoryEntry[],
  selectedMonth: string,
  budgetsInput?: BudgetSettings,
  nowTs: number = Date.now()
): SpendingInsights {
  const budgets: BudgetSettings = budgetsInput ?? EMPTY_BUDGETS;
  const prevMonth = shiftMonthKey(selectedMonth, -1);
  const currentMonth = monthKey(nowTs);
  const isCurrentMonth = selectedMonth === currentMonth;
  const daysInMonth = getDaysInMonth(selectedMonth);
  const todayDate = new Date(nowTs).getDate();
  const daysElapsed = isCurrentMonth ? Math.max(1, Math.min(todayDate, daysInMonth)) : daysInMonth;
  const daysRemaining = isCurrentMonth ? Math.max(0, daysInMonth - daysElapsed) : 0;

  const currOut = history.filter(
    (h): h is Extract<HistoryEntry, { type: 'in' | 'out' }> =>
      h.type === 'out' && monthKey(h.ts) === selectedMonth
  );
  const prevOut = history.filter(
    (h): h is Extract<HistoryEntry, { type: 'in' | 'out' }> =>
      h.type === 'out' && monthKey(h.ts) === prevMonth
  );
  const currIn = history.filter(
    (h): h is Extract<HistoryEntry, { type: 'in' | 'out' }> =>
      h.type === 'in' && monthKey(h.ts) === selectedMonth
  );

  const totalSpent = round2(currOut.reduce((s, h) => s + h.total, 0));
  const prevTotalSpent = round2(prevOut.reduce((s, h) => s + h.total, 0));
  const totalIncome = round2(currIn.reduce((s, h) => s + h.total, 0));
  const totalDelta = round2(totalSpent - prevTotalSpent);
  const totalDeltaPct = prevTotalSpent > 0 ? ((totalSpent - prevTotalSpent) / prevTotalSpent) * 100 : null;
  const savingsRatePct =
    totalIncome > 0 ? ((totalIncome - totalSpent) / totalIncome) * 100 : null;

  const dailyAvg = round2(totalSpent / daysElapsed);
  const projectedMonthTotal = isCurrentMonth ? round2(dailyAvg * daysInMonth) : totalSpent;

  const currMap = new Map<string, { total: number; count: number }>();
  for (const h of currOut) {
    const k = entryGroupKey(h);
    const prev = currMap.get(k);
    if (prev) {
      prev.total = round2(prev.total + h.total);
      prev.count += 1;
    } else {
      currMap.set(k, { total: round2(h.total), count: 1 });
    }
  }

  const prevMap = new Map<string, number>();
  for (const h of prevOut) {
    const k = entryGroupKey(h);
    prevMap.set(k, round2((prevMap.get(k) ?? 0) + h.total));
  }

  // Normalize active category budgets so lookup is case-insensitive and period-aware
  const rawPeriods = budgets.categoryPeriods ?? {};
  const periodByLower = new Map<string, BudgetPeriod>();
  for (const [k, v] of Object.entries(rawPeriods)) {
    if (v === 'daily' || v === 'monthly') {
      periodByLower.set(k.trim().toLowerCase(), v);
    }
  }

  const activeBudgetEntries = Object.entries(budgets.categories)
    .filter(([name, limit]) => name.trim().length > 0 && typeof limit === 'number' && limit > 0)
    .map(([name, limit]) => {
      const trimmed = name.trim();
      const period: BudgetPeriod = periodByLower.get(trimmed.toLowerCase()) ?? 'monthly';
      return { name: trimmed, limit: round2(limit), period };
    });
  const activeBudgetNames = activeBudgetEntries.map((b) => b.name);
  const budgetByLower = new Map<string, { name: string; limit: number; period: BudgetPeriod }>();
  for (const b of activeBudgetEntries) {
    budgetByLower.set(b.name.toLowerCase(), b);
  }

  // Track exact spending deducted from each configured budget (at most one budget per expense)
  // Monthly totals, today's local-day totals, and per-day totals stay strictly isolated per budget
  const budgetSpentMap = new Map<string, { total: number; count: number }>();
  const budgetTodayMap = new Map<string, { total: number; count: number }>();
  const budgetByDayMap = new Map<string, Map<number, number>>();
  for (const h of currOut) {
    const matched = matchBudgetName(h, activeBudgetNames);
    if (!matched) continue;
    const prev = budgetSpentMap.get(matched);
    if (prev) {
      prev.total = round2(prev.total + h.total);
      prev.count += 1;
    } else {
      budgetSpentMap.set(matched, { total: round2(h.total), count: 1 });
    }

    const day = new Date(h.ts).getDate();
    let dayMap = budgetByDayMap.get(matched);
    if (!dayMap) {
      dayMap = new Map<number, number>();
      budgetByDayMap.set(matched, dayMap);
    }
    dayMap.set(day, round2((dayMap.get(day) ?? 0) + h.total));

    if (isCurrentMonth && day === todayDate) {
      const prevToday = budgetTodayMap.get(matched);
      if (prevToday) {
        prevToday.total = round2(prevToday.total + h.total);
        prevToday.count += 1;
      } else {
        budgetTodayMap.set(matched, { total: round2(h.total), count: 1 });
      }
    }
  }

  const categoryBudgets: CategoryBudgetStatus[] = activeBudgetEntries
    .map((b) => {
      const monthAgg = budgetSpentMap.get(b.name);
      const monthSpent = monthAgg ? monthAgg.total : 0;
      const monthCount = monthAgg ? monthAgg.count : 0;

      const dayMap = budgetByDayMap.get(b.name);
      let daysOverCount = 0;
      if (b.period === 'daily' && dayMap) {
        for (const dayTotal of dayMap.values()) {
          if (dayTotal > b.limit + 0.004) daysOverCount += 1;
        }
      }

      if (b.period === 'daily') {
        const todayAgg = budgetTodayMap.get(b.name);
        const spent = isCurrentMonth ? (todayAgg ? todayAgg.total : 0) : monthSpent;
        const count = isCurrentMonth ? (todayAgg ? todayAgg.count : 0) : monthCount;
        const remaining = isCurrentMonth ? round2(b.limit - spent) : round2(b.limit * daysInMonth - monthSpent);
        const pctUsed = isCurrentMonth
          ? (spent / b.limit) * 100
          : b.limit * daysInMonth > 0
            ? (monthSpent / (b.limit * daysInMonth)) * 100
            : 0;
        const status: BudgetStatusLevel = isCurrentMonth
          ? computeBudgetLevel(spent, b.limit)
          : daysOverCount > 0
            ? 'over'
            : 'ok';
        return {
          name: b.name,
          period: 'daily' as const,
          budget: b.limit,
          spent,
          monthSpent,
          remaining,
          count,
          monthCount,
          daysOverCount,
          pctUsed,
          status,
        };
      }

      const remaining = round2(b.limit - monthSpent);
      const pctUsed = (monthSpent / b.limit) * 100;
      const status = computeBudgetLevel(monthSpent, b.limit);
      return {
        name: b.name,
        period: 'monthly' as const,
        budget: b.limit,
        spent: monthSpent,
        monthSpent,
        remaining,
        count: monthCount,
        monthCount,
        daysOverCount: 0,
        pctUsed,
        status,
      };
    })
    .sort((a, b) => {
      if (b.pctUsed !== a.pctUsed) return b.pctUsed - a.pctUsed;
      return b.budget - a.budget;
    });

  // Build insights for every category with spend this month (never hiding small items)
  const categoryInsights: CategoryInsight[] = [...currMap.entries()]
    .map(([name, curr]) => {
      const prevTotal = prevMap.get(name) ?? 0;
      const delta = round2(curr.total - prevTotal);
      const deltaPct = prevTotal > 0 ? ((curr.total - prevTotal) / prevTotal) * 100 : null;
      const sharePct = totalSpent > 0 ? (curr.total / totalSpent) * 100 : 0;
      const avgPerTx = round2(curr.total / curr.count);

      const matchedBudget = budgetByLower.get(name.toLowerCase()) ?? null;
      const budget = matchedBudget
        ? matchedBudget.period === 'daily'
          ? round2(matchedBudget.limit * daysInMonth)
          : matchedBudget.limit
        : null;
      const budgetUsedBase = matchedBudget ? (budgetSpentMap.get(matchedBudget.name)?.total ?? curr.total) : curr.total;
      const budgetUsedPct = budget ? (budgetUsedBase / budget) * 100 : null;
      const budgetStatus = computeBudgetLevel(budgetUsedBase, budget);

      const isSpike =
        delta > 0 &&
        (prevTotal === 0
          ? curr.count >= 2 && curr.total >= 200
          : deltaPct !== null && deltaPct >= 20 && delta >= 50);

      const isSmallLeak = curr.count >= 3 && avgPerTx <= 150 && curr.total >= 100;

      // Suggest a realistic cap: step down ~20% from current spend (or last month if lower)
      const baseline = prevTotal > 0 && prevTotal < curr.total ? (curr.total + prevTotal) / 2 : curr.total * 0.8;
      const suggestedLimit = niceRoundCap(baseline);

      return {
        name,
        total: curr.total,
        prevTotal,
        delta,
        deltaPct,
        sharePct,
        count: curr.count,
        avgPerTx,
        budget,
        budgetUsedPct,
        budgetStatus,
        isSpike,
        isSmallLeak,
        suggestedLimit,
      };
    })
    .sort((a, b) => b.total - a.total);

  const smallLeaks = categoryInsights.filter((c) => c.isSmallLeak);
  const smallLeaksTotal = round2(smallLeaks.reduce((s, c) => s + c.total, 0));

  const rawDailyLimit =
    typeof budgets.dailyLimit === 'number' && budgets.dailyLimit > 0
      ? round2(budgets.dailyLimit)
      : null;

  const explicitMonthlyLimit =
    typeof budgets.monthlyLimit === 'number' && budgets.monthlyLimit > 0
      ? round2(budgets.monthlyLimit)
      : null;

  // When only a daily budget is set, auto-derive the monthly target for the selected month
  const derivedFromDaily = explicitMonthlyLimit === null && rawDailyLimit !== null;
  const monthlyLimit = derivedFromDaily
    ? round2(rawDailyLimit * daysInMonth)
    : explicitMonthlyLimit;

  const budgetStatus: OverallBudgetStatus = {
    limit: monthlyLimit,
    spent: totalSpent,
    remaining: monthlyLimit !== null ? round2(monthlyLimit - totalSpent) : 0,
    pctUsed: monthlyLimit !== null ? (totalSpent / monthlyLimit) * 100 : 0,
    dailySafeSpend:
      monthlyLimit !== null && isCurrentMonth && daysRemaining > 0
        ? round2(Math.max(0, (monthlyLimit - totalSpent) / daysRemaining))
        : null,
    derivedFromDaily,
    status: computeBudgetLevel(totalSpent, monthlyLimit),
  };

  // Track daily spend totals across the selected month for daily budget status
  const byDayMap = new Map<number, number>();
  for (const h of currOut) {
    const day = new Date(h.ts).getDate();
    byDayMap.set(day, round2((byDayMap.get(day) ?? 0) + h.total));
  }
  const todaySpent = isCurrentMonth ? (byDayMap.get(todayDate) ?? 0) : 0;
  let daysOverCount = 0;
  if (rawDailyLimit !== null) {
    for (const dayTotal of byDayMap.values()) {
      if (dayTotal > rawDailyLimit + 0.004) {
        daysOverCount += 1;
      }
    }
  }
  const dailyBudgetStatus: DailyBudgetStatus = {
    limit: rawDailyLimit,
    todaySpent,
    remainingToday: rawDailyLimit !== null ? round2(rawDailyLimit - todaySpent) : 0,
    pctUsed: rawDailyLimit !== null ? (todaySpent / rawDailyLimit) * 100 : 0,
    projectedMonthlyFromDaily: rawDailyLimit !== null ? round2(rawDailyLimit * daysInMonth) : null,
    daysOverCount,
    status:
      rawDailyLimit === null
        ? 'none'
        : isCurrentMonth
          ? computeBudgetLevel(todaySpent, rawDailyLimit)
          : daysOverCount > 0
            ? 'over'
            : 'ok',
  };

  // Build prioritized, concrete management tips
  const recommendations: ManagementRecommendation[] = [];

  if (isCurrentMonth && rawDailyLimit !== null && dailyBudgetStatus.status === 'over') {
    const overToday = round2(todaySpent - rawDailyLimit);
    recommendations.push({
      id: 'daily-over',
      tone: 'danger',
      title: `Over daily budget by ₹${fmt(overToday)} today`,
      detail: `Spent ₹${fmt(todaySpent)} today against your ₹${fmt(rawDailyLimit)}/day target.`,
    });
  } else if (isCurrentMonth && rawDailyLimit !== null && dailyBudgetStatus.status === 'warning') {
    const leftToday = round2(Math.max(0, rawDailyLimit - todaySpent));
    recommendations.push({
      id: 'daily-warn',
      tone: 'warn',
      title: `${Math.round(dailyBudgetStatus.pctUsed)}% of today's budget used`,
      detail: `You have ₹${fmt(leftToday)} left inside your ₹${fmt(rawDailyLimit)}/day limit.`,
    });
  } else if (!isCurrentMonth && rawDailyLimit !== null && daysOverCount > 0) {
    recommendations.push({
      id: 'daily-days-over',
      tone: 'warn',
      title: `Passed daily limit on ${daysOverCount} ${daysOverCount === 1 ? 'day' : 'days'}`,
      detail: `Spending exceeded ₹${fmt(rawDailyLimit)}/day on ${daysOverCount} ${daysOverCount === 1 ? 'day' : 'days'} in this month.`,
    });
  }

  if (budgetStatus.status === 'over' && monthlyLimit !== null) {
    const overBy = round2(totalSpent - monthlyLimit);
    recommendations.push({
      id: 'overall-over',
      tone: 'danger',
      title: `Over monthly budget by ₹${fmt(overBy)}`,
      detail:
        daysRemaining > 0
          ? `Pause non-essential spends for the remaining ${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} to keep the gap from growing.`
          : `You exceeded your ₹${fmt(monthlyLimit)} target this month.`,
    });
  } else if (budgetStatus.status === 'warning' && monthlyLimit !== null && isCurrentMonth) {
    const left = round2(Math.max(0, monthlyLimit - totalSpent));
    recommendations.push({
      id: 'overall-warn',
      tone: 'warn',
      title: `${Math.round(budgetStatus.pctUsed)}% of monthly budget used`,
      detail:
        budgetStatus.dailySafeSpend !== null
          ? `Keep daily spending under ₹${fmt(budgetStatus.dailySafeSpend)} across the next ${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} (₹${fmt(left)} left).`
          : `Only ₹${fmt(left)} left inside your ₹${fmt(monthlyLimit)} budget.`,
    });
  }

  // Category over-budget alert (uses matched budget totals so "food" / "Food delivery" & daily caps alert accurately)
  const overCat = categoryBudgets.find((c) => c.status === 'over');
  if (overCat) {
    if (overCat.period === 'daily' && isCurrentMonth) {
      const overBy = round2(overCat.spent - overCat.budget);
      recommendations.push({
        id: `cat-over-${overCat.name}`,
        tone: 'danger',
        title: `${overCat.name} passed its ₹${fmt(overCat.budget)}/day cap today`,
        detail: `Spent ₹${fmt(overCat.spent)} on ${overCat.name} today (+₹${fmt(overBy)} over). Only ${overCat.name} expenses count toward this limit.`,
      });
    } else if (overCat.period === 'daily') {
      recommendations.push({
        id: `cat-over-${overCat.name}`,
        tone: 'warn',
        title: `${overCat.name} passed ₹${fmt(overCat.budget)}/day on ${overCat.daysOverCount} ${overCat.daysOverCount === 1 ? 'day' : 'days'}`,
        detail: `Total ${overCat.name} spend this month: ₹${fmt(overCat.monthSpent)}.`,
      });
    } else {
      const overBy = round2(overCat.spent - overCat.budget);
      recommendations.push({
        id: `cat-over-${overCat.name}`,
        tone: 'danger',
        title: `${overCat.name} passed its ₹${fmt(overCat.budget)} cap`,
        detail: `Spent ₹${fmt(overCat.spent)} (+₹${fmt(overBy)} over). Shift focus to lower-cost options here until next month.`,
      });
    }
  }

  // Biggest month-over-month spike
  const topSpike = [...categoryInsights]
    .filter((c) => c.isSpike && c.budgetStatus !== 'over')
    .sort((a, b) => b.delta - a.delta)[0];
  if (topSpike) {
    const pctPart = topSpike.deltaPct !== null ? ` (+${Math.round(topSpike.deltaPct)}%)` : '';
    const hasLowerCap = topSpike.budget !== null && topSpike.budget <= topSpike.suggestedLimit;
    recommendations.push({
      id: `spike-${topSpike.name}`,
      tone: 'warn',
      title: `${topSpike.name} jumped by ₹${fmt(topSpike.delta)}${pctPart}`,
      detail:
        topSpike.prevTotal > 0
          ? `Up from ₹${fmt(topSpike.prevTotal)} last month to ₹${fmt(topSpike.total)}. Setting a ₹${fmt(topSpike.suggestedLimit)} cap brings it closer to normal.`
          : `Already ₹${fmt(topSpike.total)} across ${topSpike.count} entries. A ₹${fmt(topSpike.suggestedLimit)} monthly cap can help keep it predictable.`,
      ...(!hasLowerCap
        ? {
            actionLabel: `Set ₹${fmt(topSpike.suggestedLimit)} cap`,
            suggestedTarget: 'category' as const,
            suggestedCategory: topSpike.name,
            suggestedAmount: topSpike.suggestedLimit,
          }
        : {}),
    });
  }

  // Frequent small "leak" purchases
  const topLeak = smallLeaks[0];
  if (topLeak) {
    const potentialSave = round2(topLeak.total / 3);
    recommendations.push({
      id: `leak-${topLeak.name}`,
      tone: 'tip',
      title: `Small ${topLeak.name} buys add up to ₹${fmt(topLeak.total)}`,
      detail: `${topLeak.count} purchases averaging ₹${fmt(topLeak.avgPerTx)} each. Skipping 1 in 3 saves about ₹${fmt(potentialSave)} this month.`,
      ...(topLeak.budget === null
        ? {
            actionLabel: `Cap at ₹${fmt(topLeak.suggestedLimit)}`,
            suggestedTarget: 'category' as const,
            suggestedCategory: topLeak.name,
            suggestedAmount: topLeak.suggestedLimit,
          }
        : {}),
    });
  }

  // Spend vs income check
  if (totalIncome > 0 && totalSpent > totalIncome) {
    const deficit = round2(totalSpent - totalIncome);
    recommendations.push({
      id: 'overspend-income',
      tone: 'danger',
      title: `Spending exceeds income by ₹${fmt(deficit)}`,
      detail: `You received ₹${fmt(totalIncome)} and spent ₹${fmt(totalSpent)}. Try keeping monthly spend below ₹${fmt(niceRoundCap(totalIncome * 0.85))} to save.`,
      ...(monthlyLimit === null
        ? {
            actionLabel: `Set ₹${fmt(niceRoundCap(totalIncome * 0.85))} budget`,
            suggestedTarget: 'monthly' as const,
            suggestedAmount: niceRoundCap(totalIncome * 0.85),
          }
        : {}),
    });
  }

  // Concentration tip for #1 expense if not already covered by spike or leak
  const topCat = categoryInsights[0];
  if (
    topCat &&
    topCat.sharePct >= 35 &&
    recommendations.length < 4 &&
    !recommendations.some((r) => r.id.endsWith(topCat.name))
  ) {
    const save15 = round2(topCat.total * 0.15);
    recommendations.push({
      id: `top-share-${topCat.name}`,
      tone: 'tip',
      title: `${topCat.name} is ${Math.round(topCat.sharePct)}% of your spend`,
      detail: `Trimming just 15% from ${topCat.name} frees up ₹${fmt(save15)} this month.`,
      ...(topCat.budget === null
        ? {
            actionLabel: `Cap at ₹${fmt(topCat.suggestedLimit)}`,
            suggestedTarget: 'category' as const,
            suggestedCategory: topCat.name,
            suggestedAmount: topCat.suggestedLimit,
          }
        : {}),
    });
  }

  // Healthy budget encouragement
  if (
    budgetStatus.status === 'ok' &&
    budgetStatus.dailySafeSpend !== null &&
    recommendations.length < 4
  ) {
    recommendations.push({
      id: 'budget-on-track',
      tone: 'good',
      title: 'On track with your monthly budget',
      detail: `You can safely spend about ₹${fmt(budgetStatus.dailySafeSpend)}/day for the next ${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} and still finish within budget.`,
    });
  }

  // Prompt to set a monthly budget when none exists
  if (monthlyLimit === null && totalSpent > 0 && recommendations.length < 4) {
    const suggestedOverall = niceRoundCap(projectedMonthTotal * 0.9);
    recommendations.push({
      id: 'suggest-monthly-budget',
      tone: 'tip',
      title: 'Add a monthly spending limit',
      detail: isCurrentMonth
        ? `At ₹${fmt(dailyAvg)}/day, this month projects to ₹${fmt(projectedMonthTotal)}. A ₹${fmt(suggestedOverall)} limit gives you a clear daily pace.`
        : `Set a monthly limit so Kharcha Pani can track your daily safe-to-spend pace automatically.`,
      actionLabel: `Set ₹${fmt(suggestedOverall)} limit`,
      suggestedTarget: 'monthly',
      suggestedAmount: suggestedOverall,
    });
  }

  const unusedBudgetCaps: UnusedBudgetCap[] = categoryBudgets
    .filter((b) => b.monthSpent === 0)
    .map((b) => ({ name: b.name, budget: b.budget }))
    .sort((a, b) => b.budget - a.budget);

  return {
    selectedMonth,
    prevMonth,
    isCurrentMonth,
    daysElapsed,
    daysInMonth,
    daysRemaining,
    totalSpent,
    prevTotalSpent,
    totalDelta,
    totalDeltaPct,
    totalIncome,
    savingsRatePct,
    dailyAvg,
    projectedMonthTotal,
    budgetStatus,
    dailyBudgetStatus,
    categoryInsights,
    categoryBudgets,
    unusedBudgetCaps,
    smallLeaks,
    smallLeaksTotal,
    recommendations: recommendations.slice(0, 4),
  };
}

/**
 * Parses the multi-row budget editor draft into BudgetSettings.
 * Detects case-insensitive duplicate names and named rows with blank/invalid amounts.
 */
export function parseBudgetRows(
  monthlyDraft: string,
  rows: BudgetRowDraft[],
  dailyDraft: string = ''
): ParsedBudgetRows {
  const parsedMonthly = round2(Number.parseFloat(monthlyDraft));
  const monthlyLimit =
    Number.isFinite(parsedMonthly) && parsedMonthly > 0 ? parsedMonthly : null;

  const parsedDaily = round2(Number.parseFloat(dailyDraft));
  const dailyLimit =
    Number.isFinite(parsedDaily) && parsedDaily > 0 ? parsedDaily : null;

  const categories: Record<string, number> = {};
  const categoryPeriods: Record<string, BudgetPeriod> = {};
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  const missingAmountNames: string[] = [];

  for (const row of rows) {
    const name = row.name.trim();
    const rawAmount = row.amount.trim();

    if (!name && !rawAmount) continue;

    if (!name) {
      missingAmountNames.push('Unnamed budget');
      continue;
    }

    const key = name.toLowerCase();
    if (seen.has(key)) {
      duplicates.add(name);
      continue;
    }
    seen.add(key);

    const parsed = round2(Number.parseFloat(rawAmount));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      missingAmountNames.push(name);
      continue;
    }

    categories[name] = parsed;
    if (row.period === 'daily') {
      categoryPeriods[name] = 'daily';
    }
  }

  const settings: BudgetSettings =
    Object.keys(categoryPeriods).length > 0
      ? { monthlyLimit, dailyLimit, categories, categoryPeriods }
      : { monthlyLimit, dailyLimit, categories };

  return {
    settings,
    duplicateNames: [...duplicates],
    missingAmountNames,
  };
}

/**
 * Returns case-insensitively deduplicated category names not already present in usedNames.
 */
export function getUnusedBudgetCategories(
  allCategories: string[],
  usedNames: string[]
): string[] {
  const used = new Set(usedNames.map((n) => n.trim().toLowerCase()).filter(Boolean));
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of allCategories) {
    const name = raw.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (used.has(key) || seen.has(key)) continue;
    seen.add(key);
    result.push(name);
  }

  return result;
}
