import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLaunchParams } from './launchParams';

test('parseLaunchParams reads valid tab and entry type shortcuts', () => {
  assert.deepEqual(parseLaunchParams('?tab=history'), {
    tab: 'history',
    newEntryType: null,
  });
  assert.deepEqual(parseLaunchParams('?tab=overview&new=out'), {
    tab: 'overview',
    newEntryType: 'out',
  });
  assert.deepEqual(parseLaunchParams('new=in'), {
    tab: 'overview',
    newEntryType: 'in',
  });
  assert.deepEqual(parseLaunchParams('?tab=LOANS'), {
    tab: 'loans',
    newEntryType: null,
  });
  assert.deepEqual(parseLaunchParams('?tab=analysis'), {
    tab: 'analysis',
    newEntryType: null,
  });
  assert.deepEqual(parseLaunchParams('?tab=budgets'), {
    tab: 'budgets',
    newEntryType: null,
  });
});

test('parseLaunchParams ignores unknown or malformed values safely', () => {
  assert.deepEqual(parseLaunchParams(''), {
    tab: null,
    newEntryType: null,
  });
  assert.deepEqual(parseLaunchParams('?tab=settings&new=crypto'), {
    tab: null,
    newEntryType: null,
  });
  assert.deepEqual(parseLaunchParams('?tab=backup&new=invalid'), {
    tab: 'backup',
    newEntryType: null,
  });
});
