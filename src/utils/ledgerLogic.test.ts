import test from 'node:test';
import assert from 'node:assert/strict';
import {
  archiveAndPruneHistory,
  balancesAsOf,
  buildIndividualSegments,
  buildLoanSegments,
  commitEntry,
  computeLoanSummary,
  computeMonthlySummary,
  computeRingArcs,
  createInitialState,
  deleteEntry,
  fmt,
  formatPct,
  groupByCategoryOrDesc,
  groupEntriesByCategoryOrDesc,
  parseBackup,
  round2,
  settleLoan,
  toDateKey,
  totalBalance,
} from './ledgerLogic';
import type { LedgerState } from '../types/ledger';

function emptyState(): LedgerState {
  return {
    ...createInitialState(),
    balances: { sbi: 1000, bom: 500, cash: 200, coins: 10, savings: 5000 },
  };
}

test('round2 prevents floating-point drift and negative zero', () => {
  assert.equal(round2(0.1 + 0.2), 0.3);
  assert.equal(round2(-0.0000000001), 0);
  assert.equal(Object.is(round2(-0), 0), true);
  assert.equal(fmt(-0.0001), '0.00');
});

test('commitEntry adds split expense and updates exact bucket balances', () => {
  const s0 = emptyState();
  const s1 = commitEntry(
    s0,
    {
      id: 'tx1',
      type: 'out',
      desc: 'Diet Coke',
      category: 'Diet Coke',
      total: 100,
      breakdown: [
        { mode: 'cash', bucket: 'cash', label: 'Cash', amount: 60 },
        { mode: 'sbi_upi', bucket: 'sbi', label: 'SBI UPI', amount: 40 },
      ],
      ts: 1734900000000,
    },
    null
  );

  assert.equal(s1.balances.cash, 140);
  assert.equal(s1.balances.sbi, 960);
  assert.equal(s1.history.length, 1);
  assert.equal(totalBalance(s1.balances), totalBalance(s0.balances) - 100);
});

test('non-destructive edit updates transfer and preserves category tag', () => {
  const s0 = emptyState();
  const s1 = commitEntry(
    s0,
    {
      id: 'tr1',
      type: 'transfer',
      desc: 'ATM Withdrawal',
      category: 'ATM Withdrawal',
      from: 'sbi',
      to: 'cash',
      total: 200,
      ts: 1734900000000,
    },
    null
  );

  assert.equal(s1.balances.sbi, 800);
  assert.equal(s1.balances.cash, 400);

  // Edit in place from 200 to 300 keeping category tag
  const s2 = commitEntry(
    s1,
    {
      id: 'tr1',
      type: 'transfer',
      desc: 'ATM Withdrawal',
      category: 'ATM Withdrawal',
      from: 'sbi',
      to: 'cash',
      total: 300,
      ts: 1734900000000,
    },
    'tr1'
  );

  assert.equal(s2.balances.sbi, 700);
  assert.equal(s2.balances.cash, 500);
  assert.equal(s2.history.length, 1);
  assert.equal(s2.history[0].category, 'ATM Withdrawal');
});

test('editing a partially settled loan preserves already repaid amount', () => {
  const s0 = emptyState();
  const s1 = commitEntry(
    s0,
    {
      id: 'loan1h',
      type: 'loan',
      subtype: 'borrow',
      person: 'Rahul',
      note: 'Dinner',
      bucket: 'cash',
      total: 1000,
      ts: 1734900000000,
    },
    null
  );

  assert.equal(s1.balances.cash, 1200);
  assert.equal(s1.loans[0].remaining, 1000);

  const { state: s2, settledAmount } = settleLoan(s1, 'loan1', 400, 'cash', 1734900050000);
  assert.equal(settledAmount, 400);
  assert.equal(s2.balances.cash, 800);
  assert.equal(s2.loans[0].remaining, 600);

  // Edit original loan from 1000 -> 1200 (preserving 400 repaid)
  const s3 = commitEntry(
    s2,
    {
      id: 'loan1h',
      type: 'loan',
      subtype: 'borrow',
      person: 'Rahul',
      note: 'Dinner fixed',
      bucket: 'cash',
      total: 1200,
      ts: 1734900000000,
    },
    'loan1h'
  );

  assert.equal(s3.balances.cash, 1000); // 200 + 1200 - 400
  assert.equal(s3.loans.length, 1);
  assert.equal(s3.loans[0].amount, 1200);
  assert.equal(s3.loans[0].remaining, 800); // 1200 - 400 repaid!
});

test('deleting a loan_repay entry restores parent loan remaining balance', () => {
  const s0 = emptyState();
  const s1 = commitEntry(
    s0,
    {
      id: 'loan2h',
      type: 'loan',
      subtype: 'lend',
      person: 'Maya',
      bucket: 'sbi',
      total: 500,
      ts: 1734900000000,
    },
    null
  );
  const { state: s2 } = settleLoan(s1, 'loan2', 500, 'sbi', 1734900020000);
  assert.equal(s2.loans.length, 0);
  assert.equal(s2.balances.sbi, 1000);

  const repayId = s2.history.find((h) => h.type === 'loan_repay')!.id;
  const s3 = deleteEntry(s2, repayId);
  assert.equal(s3.balances.sbi, 500);
  assert.equal(s3.loans.length, 1);
  assert.equal(s3.loans[0].remaining, 500);
});

test('loan summary reconciles gross vs net cleanly when offsetting loans exist', () => {
  const summary = computeLoanSummary([
    { id: '1', type: 'borrow', person: 'Rahul', bucket: 'cash', amount: 500, remaining: 500, ts: 1 },
    { id: '2', type: 'lend', person: 'Rahul', bucket: 'cash', amount: 500, remaining: 500, ts: 2 },
  ]);

  assert.equal(summary.youOwe, 500);
  assert.equal(summary.owedToYou, 500);
  assert.equal(summary.grossTotal, 1000);
  assert.equal(summary.netPosition, 0);
  assert.equal(summary.netByPerson.length, 0);
  assert.equal(summary.owedByPerson.length, 1);
  assert.equal(summary.oweByPerson.length, 1);

  const owedChart = buildLoanSegments(summary, 'owed');
  assert.equal(owedChart.centerValue, 500);
  assert.equal(owedChart.segments.length, 1);
});

test('balancesAsOf reconstructs historical end-of-day balances backward', () => {
  const day1 = new Date('2026-12-01T10:00:00').getTime();
  const day2 = new Date('2026-12-02T10:00:00').getTime();
  let s = emptyState();
  s = commitEntry(
    s,
    {
      id: 'a',
      type: 'out',
      desc: 'Tea',
      total: 50,
      breakdown: [{ mode: 'cash', bucket: 'cash', label: 'Cash', amount: 50 }],
      ts: day1,
    },
    null
  );
  s = commitEntry(
    s,
    {
      id: 'b',
      type: 'in',
      desc: 'Gift',
      total: 300,
      breakdown: [{ mode: 'sbi_upi', bucket: 'sbi', label: 'SBI UPI', amount: 300 }],
      ts: day2,
    },
    null
  );

  const snapDay1 = balancesAsOf(s.balances, s.history, toDateKey(day1));
  assert.equal(snapDay1.cash, 150);
  assert.equal(snapDay1.sbi, 1000); // day2 gift reversed
});

test('archiveAndPruneHistory preserves monthly totals when trimming old entries', () => {
  const oldTs = new Date('2026-08-15T12:00:00').getTime();
  const newTs = new Date('2026-12-20T12:00:00').getTime();
  let s = emptyState();
  s = commitEntry(
    s,
    {
      id: 'old1',
      type: 'out',
      desc: 'Old Expense',
      total: 420,
      breakdown: [{ mode: 'cash', bucket: 'cash', label: 'Cash', amount: 420 }],
      ts: oldTs,
    },
    null
  );
  s = commitEntry(
    s,
    {
      id: 'new1',
      type: 'out',
      desc: 'Recent Expense',
      total: 80,
      breakdown: [{ mode: 'cash', bucket: 'cash', label: 'Cash', amount: 80 }],
      ts: newTs,
    },
    null
  );

  const { state: pruned, trimmedCount } = archiveAndPruneHistory(s, 62, newTs);
  assert.equal(trimmedCount, 1);
  assert.equal(pruned.history.length, 1);
  const monthly = computeMonthlySummary(pruned.history, pruned.monthlyArchive);
  assert.equal(monthly.find((m) => m.key === '2026-08')?.out, 420);
  assert.equal(monthly.find((m) => m.key === '2026-12')?.out, 80);
});

test('parseBackup defaults omitted buckets to 0 instead of hardcoded balances', () => {
  const raw = JSON.stringify({
    app: 'expense-tracker',
    version: 1,
    data: {
      balances: { sbi: 500 },
      history: [
        {
          id: 'h1',
          type: 'out',
          desc: 'Test',
          category: 'Food',
          total: 25,
          ts: 1734900000000,
          breakdown: [{ mode: 'cash', bucket: 'cash', label: 'Cash', amount: 25 }],
        },
      ],
      loans: [],
    },
  });

  const parsed = parseBackup(raw);
  assert.equal(parsed.balances.sbi, 500);
  assert.equal(parsed.balances.savings, 0); // NOT 13500!
  assert.equal(parsed.balances.bom, 0);
  assert.equal(parsed.history.length, 1);
});

test('parseBackup rejects malformed JSON and invalid structures', () => {
  assert.throws(() => parseBackup('not json'));
  assert.throws(() => parseBackup(JSON.stringify({ hello: 'world' })));
});

test('formatPct never rounds tiny positive expenses to 0%', () => {
  assert.equal(formatPct(0), '0%');
  assert.equal(formatPct(0.04), '<0.1%');
  assert.equal(formatPct(0.42), '0.4%');
  assert.equal(formatPct(1.2), '1%');
  assert.equal(formatPct(98.6), '99%');
});

test('small expenses are never lumped into Other in category or individual analysis', () => {
  const baseTs = new Date('2026-12-10T10:00:00').getTime();
  const entries = [
    { id: 'big', type: 'out' as const, desc: 'Rent', category: 'Rent', total: 5000, breakdown: [], ts: baseTs },
    { id: 'f1', type: 'out' as const, desc: 'Lunch', category: 'Food', total: 150, breakdown: [], ts: baseTs + 1 },
    { id: 'f2', type: 'out' as const, desc: 'Samosa', category: 'Food', total: 25, breakdown: [], ts: baseTs + 2 },
    { id: 's1', type: 'out' as const, desc: 'Toffee', category: null, total: 2, breakdown: [], ts: baseTs + 3 },
    { id: 's2', type: 'out' as const, desc: 'Chai', category: null, total: 5, breakdown: [], ts: baseTs + 4 },
    { id: 's3', type: 'out' as const, desc: 'Pen', category: null, total: 10, breakdown: [], ts: baseTs + 5 },
    { id: 's4', type: 'out' as const, desc: 'Water', category: null, total: 12, breakdown: [], ts: baseTs + 6 },
    { id: 's5', type: 'out' as const, desc: 'Mint', category: null, total: 8, breakdown: [], ts: baseTs + 7 },
    { id: 's6', type: 'out' as const, desc: 'Print', category: null, total: 6, breakdown: [], ts: baseTs + 8 },
    { id: 's7', type: 'out' as const, desc: 'Auto', category: null, total: 15, breakdown: [], ts: baseTs + 9 },
    { id: 's8', type: 'out' as const, desc: 'Gum', category: null, total: 1, breakdown: [], ts: baseTs + 10 },
    { id: 's9', type: 'out' as const, desc: 'Gum', category: null, total: 1, breakdown: [], ts: baseTs + 11 },
  ];

  // Category grouping keeps every category separate with zero "Other"
  const byCat = groupByCategoryOrDesc(entries);
  assert.equal(byCat.some(([name]) => name.toLowerCase() === 'other'), false);
  assert.equal(byCat.length, 10);
  const grouped = groupEntriesByCategoryOrDesc(entries);
  assert.equal(grouped.find((g) => g.name === 'Food')?.items.length, 2);

  // Individual breakdown keeps every single expense separate even with identical names
  const indiv = buildIndividualSegments(entries, 'Expense');
  assert.equal(indiv.length, entries.length);
  assert.equal(new Set(indiv.map((s) => s.key)).size, entries.length);
  assert.equal(indiv.some((s) => s.name.toLowerCase() === 'other'), false);
  const pctSum = indiv.reduce((sum, s) => sum + s.pct, 0);
  assert.ok(Math.abs(pctSum - 100) < 0.001);

  // Segmented ring keeps every tiny expense visibly drawn without overflowing circumference
  const circumference = 2 * Math.PI * 78;
  const arcs = computeRingArcs(indiv, circumference, 1.5, 2.5);
  assert.equal(arcs.length, entries.length);
  for (const arc of arcs) {
    assert.ok(arc.dash >= 2.49, `expected visible arc >= 2.5px, got ${arc.dash}`);
  }
  const last = arcs[arcs.length - 1];
  assert.ok(last.offset + last.dash <= circumference + 0.01);
});
