import test from 'node:test';
import assert from 'node:assert/strict';
import type { HistoryEntry, LoanRecord } from '../types/ledger';
import { buildKittenReminders } from './kittenReminders';

const NOW = new Date('2026-12-25T12:00:00.000Z').getTime();
const DAY = 86_400_000;

test('buildKittenReminders separates borrowers to ask and lenders to pay back', () => {
  const loans: LoanRecord[] = [
    {
      id: 'l1',
      type: 'lend',
      person: 'Rahul',
      note: 'Dinner split',
      bucket: 'sbi',
      amount: 800,
      remaining: 500,
      ts: NOW - DAY * 4,
    },
    {
      id: 'l2',
      type: 'lend',
      person: 'Settled Friend',
      bucket: 'cash',
      amount: 300,
      remaining: 0,
      ts: NOW - DAY * 10,
    },
    {
      id: 'b1',
      type: 'borrow',
      person: 'Amit',
      note: 'Metro card',
      bucket: 'cash',
      amount: 300,
      remaining: 300,
      ts: NOW - DAY * 1,
    },
  ];

  const res = buildKittenReminders(loans, [], undefined, NOW);
  assert.equal(res.collectFromBorrowers.length, 1);
  assert.equal(res.collectFromBorrowers[0].person, 'Rahul');
  assert.equal(res.collectFromBorrowers[0].amount, 500);
  assert.equal(res.collectFromBorrowers[0].ageLabel, '4 days ago');
  assert.equal(res.totalToCollect, 500);

  assert.equal(res.payBackToLenders.length, 1);
  assert.equal(res.payBackToLenders[0].person, 'Amit');
  assert.equal(res.payBackToLenders[0].amount, 300);
  assert.equal(res.payBackToLenders[0].ageLabel, 'Yesterday');
  assert.equal(res.totalToPayBack, 300);

  assert.equal(res.spendingAlerts.length, 0);
  assert.equal(res.totalCount, 2);
  assert.equal(res.hasAnyActivity, true);
});

test('buildKittenReminders flags spending spikes, over-budget categories, and top spend', () => {
  const prevMonthTs = new Date('2026-11-15T12:00:00.000Z').getTime();
  const history: HistoryEntry[] = [
    {
      id: 'p1',
      type: 'out',
      desc: 'Groceries',
      category: 'Groceries',
      total: 400,
      breakdown: [{ mode: 'sbi_upi', bucket: 'sbi', label: 'SBI UPI', amount: 400 }],
      ts: prevMonthTs,
    },
    {
      id: 'c1',
      type: 'out',
      desc: 'Monthly groceries',
      category: 'Groceries',
      total: 900,
      breakdown: [{ mode: 'sbi_upi', bucket: 'sbi', label: 'SBI UPI', amount: 900 }],
      ts: NOW - DAY * 2,
    },
    {
      id: 'c2',
      type: 'out',
      desc: 'Headphones',
      category: 'Shopping',
      total: 1500,
      breakdown: [{ mode: 'bom_upi', bucket: 'bom', label: 'BOM UPI', amount: 1500 }],
      ts: NOW - DAY * 1,
    },
  ];

  const res = buildKittenReminders(
    [],
    history,
    { monthlyLimit: null, categories: { Shopping: 1000 } },
    NOW
  );

  assert.equal(res.topCategoryName, 'Shopping');
  assert.equal(res.topCategoryTotal, 1500);
  assert.ok(res.spendingAlerts.some((a) => a.tone === 'danger' && a.title.includes('Shopping')));
  assert.ok(res.spendingAlerts.some((a) => a.tone === 'warn' && a.title.includes('Groceries')));
  assert.equal(res.hasAnyActivity, true);
});

test('buildKittenReminders returns calm empty state when there is no data', () => {
  const res = buildKittenReminders([], [], undefined, NOW);
  assert.equal(res.totalCount, 0);
  assert.equal(res.hasAnyActivity, false);
  assert.equal(res.topCategoryName, null);
});
