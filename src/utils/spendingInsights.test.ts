import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSpendingInsights,
  getUnusedBudgetCategories,
  parseBudgetRows,
} from './spendingInsights';
import { parseBackup } from './ledgerLogic';
import type { HistoryEntry } from '../types/ledger';

function makeOut(id: string, desc: string, category: string | null, total: number, iso: string): HistoryEntry {
  return {
    id,
    type: 'out',
    desc,
    category,
    total,
    breakdown: [{ mode: 'cash', bucket: 'cash', label: 'Cash', amount: total }],
    ts: new Date(iso).getTime(),
  };
}

function makeIn(id: string, desc: string, total: number, iso: string): HistoryEntry {
  return {
    id,
    type: 'in',
    desc,
    category: 'Allowance',
    total,
    breakdown: [{ mode: 'sbi_upi', bucket: 'sbi', label: 'SBI UPI', amount: total }],
    ts: new Date(iso).getTime(),
  };
}

test('computeSpendingInsights detects month-over-month spikes and frequent small leaks', () => {
  const nowTs = new Date('2026-12-15T12:00:00').getTime();
  const history: HistoryEntry[] = [
    // Last month (Nov 2026)
    makeOut('n1', 'Food', 'Food', 500, '2026-11-10T10:00:00'),
    makeOut('n2', 'Travel', 'Travel', 400, '2026-11-12T10:00:00'),
    // This month (Dec 2026) — Food spiked from 500 -> 1000, Chai is 4x ₹40 small leak
    makeOut('d1', 'Lunch', 'Food', 600, '2026-12-03T13:00:00'),
    makeOut('d2', 'Dinner', 'Food', 400, '2026-12-09T20:00:00'),
    makeOut('d3', 'Chai', 'Chai', 40, '2026-12-01T09:00:00'),
    makeOut('d4', 'Chai', 'Chai', 40, '2026-12-04T09:00:00'),
    makeOut('d5', 'Chai', 'Chai', 40, '2026-12-08T09:00:00'),
    makeOut('d6', 'Chai', 'Chai', 40, '2026-12-11T09:00:00'),
    makeIn('i1', 'Allowance', 3000, '2026-12-01T08:00:00'),
  ];

  const insights = computeSpendingInsights(history, '2026-12', { monthlyLimit: null, categories: {} }, nowTs);

  assert.equal(insights.totalSpent, 1160);
  assert.equal(insights.prevTotalSpent, 900);
  assert.equal(insights.totalDelta, 260);
  assert.equal(insights.isCurrentMonth, true);
  assert.equal(insights.daysElapsed, 15);
  assert.equal(insights.daysRemaining, 16);

  const food = insights.categoryInsights.find((c) => c.name === 'Food')!;
  assert.equal(food.isSpike, true);
  assert.equal(food.delta, 500);
  assert.equal(Math.round(food.deltaPct!), 100);

  const chai = insights.categoryInsights.find((c) => c.name === 'Chai')!;
  assert.equal(chai.isSmallLeak, true);
  assert.equal(chai.count, 4);
  assert.equal(chai.total, 160);
  assert.equal(insights.smallLeaksTotal, 160);

  assert.ok(insights.recommendations.some((r) => r.id === 'spike-Food'));
  assert.ok(insights.recommendations.some((r) => r.id === 'leak-Chai'));
  assert.ok(insights.recommendations.some((r) => r.suggestedAmount && r.actionLabel));
});

test('computeSpendingInsights calculates budget status and daily safe spend accurately', () => {
  const nowTs = new Date('2026-12-20T12:00:00').getTime();
  const history: HistoryEntry[] = [
    makeOut('e1', 'Food', 'Food', 900, '2026-12-05T12:00:00'),
    makeOut('e2', 'Travel', 'Travel', 100, '2026-12-06T12:00:00'),
  ];

  const warning = computeSpendingInsights(
    history,
    '2026-12',
    { monthlyLimit: 1200, categories: { Food: 800 } },
    nowTs
  );
  assert.equal(warning.budgetStatus.status, 'warning'); // 1000 / 1200 = 83.3%
  assert.equal(warning.budgetStatus.remaining, 200);
  assert.equal(warning.budgetStatus.dailySafeSpend, 18.18); // 200 / 11 remaining days
  assert.equal(warning.categoryInsights.find((c) => c.name === 'Food')?.budgetStatus, 'over');
  assert.ok(warning.recommendations.some((r) => r.id === 'cat-over-Food'));

  const ok = computeSpendingInsights(
    history,
    '2026-12',
    { monthlyLimit: 2000, categories: {} },
    nowTs
  );
  assert.equal(ok.budgetStatus.status, 'ok');
  assert.equal(ok.recommendations.some((r) => r.id === 'budget-on-track'), true);
});

test('parseBackup preserves valid budgets and defaults missing budgets safely', () => {
  const withBudgets = JSON.stringify({
    app: 'expense-tracker',
    version: 2,
    data: {
      balances: { sbi: 1000 },
      history: [],
      loans: [],
      budgets: {
        monthlyLimit: 5000,
        dailyLimit: 200,
        categories: { Food: 1500, Bad: -10, '  ': 200 },
      },
    },
  });
  const parsed = parseBackup(withBudgets);
  assert.equal(parsed.budgets?.monthlyLimit, 5000);
  assert.equal(parsed.budgets?.dailyLimit, 200);
  assert.deepEqual(parsed.budgets?.categories, { Food: 1500 });

  const oldV1 = JSON.stringify({
    app: 'expense-tracker',
    version: 1,
    data: { balances: { sbi: 500 }, history: [], loans: [] },
  });
  const parsedOld = parseBackup(oldV1);
  assert.deepEqual(parsedOld.budgets, { monthlyLimit: null, dailyLimit: null, categories: {} });
});

test('parseBudgetRows validates duplicates, blank/invalid amounts, and keeps valid entries', () => {
  const valid = parseBudgetRows(
    '4000',
    [
      { id: '1', name: ' Food ', amount: '1200' },
      { id: '2', name: 'Gym', amount: '800.5' },
      { id: '3', name: '  ', amount: '  ' },
    ],
    '150'
  );
  assert.equal(valid.settings.monthlyLimit, 4000);
  assert.equal(valid.settings.dailyLimit, 150);
  assert.deepEqual(valid.settings.categories, { Food: 1200, Gym: 800.5 });
  assert.deepEqual(valid.duplicateNames, []);
  assert.deepEqual(valid.missingAmountNames, []);

  const invalid = parseBudgetRows('', [
    { id: '1', name: 'Food', amount: '1000' },
    { id: '2', name: 'food', amount: '500' },
    { id: '3', name: 'Travel', amount: '' },
    { id: '4', name: '', amount: '250' },
  ]);
  assert.equal(invalid.settings.monthlyLimit, null);
  assert.equal(invalid.settings.dailyLimit, null);
  assert.deepEqual(invalid.duplicateNames, ['food']);
  assert.deepEqual(invalid.missingAmountNames, ['Travel', 'Unnamed budget']);
});

test('getUnusedBudgetCategories deduplicates case-insensitively and excludes used names', () => {
  const unused = getUnusedBudgetCategories(
    ['Food', 'Travel', 'food', 'Gym', '  ', 'Snacks'],
    ['food', 'Travel']
  );
  assert.deepEqual(unused, ['Gym', 'Snacks']);
});

test('computeSpendingInsights exposes unusedBudgetCaps for budgeted categories with zero spend', () => {
  const nowTs = new Date('2026-12-15T12:00:00').getTime();
  const history: HistoryEntry[] = [
    makeOut('e1', 'Lunch', 'Food', 500, '2026-12-05T12:00:00'),
  ];
  const insights = computeSpendingInsights(
    history,
    '2026-12',
    { monthlyLimit: 5000, categories: { Food: 1000, Gym: 1500, Subscriptions: 400 } },
    nowTs
  );
  assert.deepEqual(insights.unusedBudgetCaps, [
    { name: 'Gym', budget: 1500 },
    { name: 'Subscriptions', budget: 400 },
  ]);
});

test('computeSpendingInsights tracks daily budget and derives monthly target when monthlyLimit is unset', () => {
  const nowTs = new Date('2026-12-15T15:00:00').getTime();
  const history: HistoryEntry[] = [
    makeOut('d1', 'Groceries', 'Food', 250, '2026-12-05T12:00:00'),
    makeOut('d2', 'Lunch', 'Food', 180, '2026-12-15T13:00:00'),
    makeOut('d3', 'Coffee', 'Food', 60, '2026-12-15T14:00:00'),
  ];

  // Daily only (₹200/day in 31-day Dec -> derives ₹6,200 monthly target)
  const derived = computeSpendingInsights(
    history,
    '2026-12',
    { monthlyLimit: null, dailyLimit: 200, categories: {} },
    nowTs
  );
  assert.equal(derived.budgetStatus.limit, 6200);
  assert.equal(derived.budgetStatus.derivedFromDaily, true);
  assert.equal(derived.dailyBudgetStatus.limit, 200);
  assert.equal(derived.dailyBudgetStatus.todaySpent, 240);
  assert.equal(derived.dailyBudgetStatus.remainingToday, -40);
  assert.equal(derived.dailyBudgetStatus.daysOverCount, 2);
  assert.equal(derived.dailyBudgetStatus.status, 'over');
  assert.ok(derived.recommendations.some((r) => r.id === 'daily-over'));

  // Explicit monthly + daily stay independent
  const both = computeSpendingInsights(
    history,
    '2026-12',
    { monthlyLimit: 5000, dailyLimit: 300, categories: {} },
    nowTs
  );
  assert.equal(both.budgetStatus.limit, 5000);
  assert.equal(both.budgetStatus.derivedFromDaily, false);
  assert.equal(both.dailyBudgetStatus.status, 'warning'); // 240 / 300 = 80%
  assert.ok(both.recommendations.some((r) => r.id === 'daily-warn'));
});

test('computeSpendingInsights subtracts matching spends case-insensitively and by description without double-counting', () => {
  const nowTs = new Date('2026-12-15T15:00:00').getTime();
  const history: HistoryEntry[] = [
    makeOut('f1', 'Lunch', 'food', 300, '2026-12-05T12:00:00'),
    makeOut('f2', 'Food delivery', null, 250, '2026-12-06T13:00:00'),
    makeOut('f3', 'Burger', 'Fast Food', 150, '2026-12-07T19:00:00'),
    makeOut('f4', 'Food & snacks', 'Food', 100, '2026-12-08T15:00:00'),
    makeOut('t1', 'Bus ticket', 'Travel', 200, '2026-12-09T09:00:00'),
  ];

  const insights = computeSpendingInsights(
    history,
    '2026-12',
    { monthlyLimit: 5000, categories: { Food: 2000, Gym: 1000 } },
    nowTs
  );

  const foodBudget = insights.categoryBudgets.find((b) => b.name === 'Food')!;
  assert.equal(foodBudget.budget, 2000);
  assert.equal(foodBudget.spent, 800);
  assert.equal(foodBudget.remaining, 1200);
  assert.equal(foodBudget.count, 4);
  assert.equal(foodBudget.pctUsed, 40);
  assert.equal(foodBudget.status, 'ok');

  const gymBudget = insights.categoryBudgets.find((b) => b.name === 'Gym')!;
  assert.equal(gymBudget.spent, 0);
  assert.equal(gymBudget.remaining, 1000);
  assert.deepEqual(insights.unusedBudgetCaps, [{ name: 'Gym', budget: 1000 }]);
});

test('per-category daily budget isolates only matching category spends for today and persists period', () => {
  const nowTs = new Date('2026-12-24T18:00:00').getTime();
  const history: HistoryEntry[] = [
    // Today's Food spends (₹60 + ₹40 = ₹100 out of ₹150/day)
    makeOut('f-today-1', 'Breakfast', 'food', 60, '2026-12-24T09:00:00'),
    makeOut('f-today-2', 'Food delivery', null, 40, '2026-12-24T13:00:00'),
    // Today's NON-Food expenses — must NOT be subtracted from Food daily budget
    makeOut('t-today', 'Cab ride', 'Travel', 500, '2026-12-24T11:00:00'),
    makeOut('s-today', 'T-shirt', 'Shopping', 900, '2026-12-24T14:00:00'),
    // Yesterday's Food spend — exceeded yesterday, must NOT reduce today's ₹150
    makeOut('f-yest', 'Dinner', 'Food', 220, '2026-12-23T20:00:00'),
  ];

  const parsedDraft = parseBudgetRows('', [
    { id: '1', name: 'Food', amount: '150', period: 'daily' },
    { id: '2', name: 'Travel', amount: '2000', period: 'monthly' },
  ]);
  assert.deepEqual(parsedDraft.settings.categoryPeriods, { Food: 'daily' });

  const backupJson = JSON.stringify({
    app: 'expense-tracker',
    version: 2,
    data: {
      balances: { sbi: 5000 },
      history,
      loans: [],
      budgets: parsedDraft.settings,
    },
  });
  const restored = parseBackup(backupJson);
  assert.deepEqual(restored.budgets?.categoryPeriods, { Food: 'daily' });

  const insights = computeSpendingInsights(history, '2026-12', restored.budgets, nowTs);
  const foodDaily = insights.categoryBudgets.find((b) => b.name === 'Food')!;
  assert.equal(foodDaily.period, 'daily');
  assert.equal(foodDaily.budget, 150);
  assert.equal(foodDaily.spent, 100);
  assert.equal(foodDaily.remaining, 50);
  assert.equal(foodDaily.count, 2);
  assert.equal(foodDaily.monthSpent, 320);
  assert.equal(foodDaily.daysOverCount, 1);
  assert.equal(foodDaily.status, 'ok');

  const travelMonthly = insights.categoryBudgets.find((b) => b.name === 'Travel')!;
  assert.equal(travelMonthly.period, 'monthly');
  assert.equal(travelMonthly.spent, 500);
  assert.equal(travelMonthly.remaining, 1500);
});


