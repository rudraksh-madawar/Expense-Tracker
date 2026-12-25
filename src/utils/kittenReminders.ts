import type { BudgetSettings, HistoryEntry, LoanRecord } from '../types/ledger';
import { BUCKETS, fmt, monthKey, round2 } from './ledgerLogic';
import { computeSpendingInsights } from './spendingInsights';

export interface LoanReminderItem {
  id: string;
  person: string;
  amount: number;
  note?: string;
  bucketLabel: string;
  daysAgo: number;
  ageLabel: string;
}

export interface SpendingReminderItem {
  id: string;
  tone: 'danger' | 'warn' | 'tip';
  title: string;
  detail: string;
}

export interface KittenReminders {
  collectFromBorrowers: LoanReminderItem[];
  totalToCollect: number;
  payBackToLenders: LoanReminderItem[];
  totalToPayBack: number;
  spendingAlerts: SpendingReminderItem[];
  topCategoryName: string | null;
  topCategoryTotal: number;
  topCategorySharePct: number;
  totalCount: number;
  hasAnyActivity: boolean;
}

const MS_PER_DAY = 86_400_000;

function formatAgeLabel(daysAgo: number): string {
  if (daysAgo <= 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  return `${daysAgo} days ago`;
}

function toLoanReminder(loan: LoanRecord, nowTs: number): LoanReminderItem {
  const daysAgo = Math.max(0, Math.floor((nowTs - loan.ts) / MS_PER_DAY));
  const bucketLabel = BUCKETS[loan.bucket]?.label ?? loan.bucket;
  return {
    id: loan.id,
    person: loan.person.trim() || 'Someone',
    amount: round2(loan.remaining),
    note: loan.note?.trim() || undefined,
    bucketLabel,
    daysAgo,
    ageLabel: formatAgeLabel(daysAgo),
  };
}

/**
 * Computes calm, factual reminders for the sleeping kitten widget:
 * 1) Money to ask back from borrowers (loans where type === 'lend' and remaining > 0)
 * 2) Money to return to people the user borrowed from (type === 'borrow' and remaining > 0)
 * 3) Where spending is highest, spiking, leaking, or over budget this month.
 */
export function buildKittenReminders(
  loans: LoanRecord[],
  history: HistoryEntry[],
  budgets?: BudgetSettings,
  nowTs: number = Date.now()
): KittenReminders {
  const collectFromBorrowers = loans
    .filter((l) => l.type === 'lend' && l.remaining > 0.004)
    .map((l) => toLoanReminder(l, nowTs))
    .sort((a, b) => b.amount - a.amount || b.daysAgo - a.daysAgo);

  const payBackToLenders = loans
    .filter((l) => l.type === 'borrow' && l.remaining > 0.004)
    .map((l) => toLoanReminder(l, nowTs))
    .sort((a, b) => b.amount - a.amount || b.daysAgo - a.daysAgo);

  const totalToCollect = round2(
    collectFromBorrowers.reduce((sum, item) => sum + item.amount, 0)
  );
  const totalToPayBack = round2(
    payBackToLenders.reduce((sum, item) => sum + item.amount, 0)
  );

  const currentMonth = monthKey(nowTs);
  const insights = computeSpendingInsights(history, currentMonth, budgets, nowTs);
  const spendingAlerts: SpendingReminderItem[] = [];
  const usedCategories = new Set<string>();

  // Over-budget or warning-level alerts come first
  for (const rec of insights.recommendations) {
    if (rec.tone === 'good') continue;
    if (
      rec.id === 'daily-over' ||
      rec.id === 'overall-over' ||
      rec.id.startsWith('cat-over-') ||
      rec.id === 'overspend-income'
    ) {
      spendingAlerts.push({
        id: rec.id,
        tone: 'danger',
        title: rec.title,
        detail: rec.detail,
      });
      if (rec.id.startsWith('cat-over-')) {
        usedCategories.add(rec.id.replace('cat-over-', '').toLowerCase());
      }
    }
  }

  // Month-over-month spikes (highest jump first)
  const spikes = [...insights.categoryInsights]
    .filter((c) => c.isSpike && !usedCategories.has(c.name.toLowerCase()))
    .sort((a, b) => b.delta - a.delta);
  for (const spike of spikes.slice(0, 2)) {
    const pctText = spike.deltaPct !== null ? ` (+${Math.round(spike.deltaPct)}%)` : '';
    spendingAlerts.push({
      id: `spike-${spike.name}`,
      tone: 'warn',
      title: `${spike.name} is up ₹${fmt(spike.delta)}${pctText}`,
      detail:
        spike.prevTotal > 0
          ? `₹${fmt(spike.total)} this month vs ₹${fmt(spike.prevTotal)} last month.`
          : `₹${fmt(spike.total)} across ${spike.count} ${spike.count === 1 ? 'entry' : 'entries'} this month.`,
    });
    usedCategories.add(spike.name.toLowerCase());
  }

  // Frequent small "leak" buys
  const topLeak = insights.smallLeaks.find(
    (c) => !usedCategories.has(c.name.toLowerCase())
  );
  if (topLeak && spendingAlerts.length < 3) {
    spendingAlerts.push({
      id: `leak-${topLeak.name}`,
      tone: 'tip',
      title: `Frequent small ${topLeak.name} buys: ₹${fmt(topLeak.total)}`,
      detail: `${topLeak.count} buys averaging ₹${fmt(topLeak.avgPerTx)} each this month.`,
    });
    usedCategories.add(topLeak.name.toLowerCase());
  }

  // Always highlight #1 biggest spending category when spending exists and not yet listed
  const topCategory = insights.categoryInsights[0] ?? null;
  if (
    topCategory &&
    !usedCategories.has(topCategory.name.toLowerCase()) &&
    spendingAlerts.length < 3
  ) {
    spendingAlerts.push({
      id: `top-${topCategory.name}`,
      tone: 'tip',
      title: `Most spent on ${topCategory.name}: ₹${fmt(topCategory.total)}`,
      detail: `${Math.round(topCategory.sharePct)}% of this month's spending across ${topCategory.count} ${topCategory.count === 1 ? 'entry' : 'entries'}.`,
    });
  }

  const trimmedAlerts = spendingAlerts.slice(0, 3);
  const totalCount =
    collectFromBorrowers.length + payBackToLenders.length + trimmedAlerts.length;
  const hasAnyActivity =
    collectFromBorrowers.length > 0 ||
    payBackToLenders.length > 0 ||
    insights.totalSpent > 0;

  return {
    collectFromBorrowers,
    totalToCollect,
    payBackToLenders,
    totalToPayBack,
    spendingAlerts: trimmedAlerts,
    topCategoryName: topCategory?.name ?? null,
    topCategoryTotal: topCategory?.total ?? 0,
    topCategorySharePct: topCategory?.sharePct ?? 0,
    totalCount,
    hasAnyActivity,
  };
}
