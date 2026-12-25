import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KITTEN_IDLE_ACTIVITIES,
  computeActivityDurationMs,
  computeLedgeRoamingRange,
  computeWalkDurationMs,
  pickRandomIdleActivity,
  pickRandomLedgeX,
  shouldFaceRight,
} from './kittenBehavior';

test('computeLedgeRoamingRange stays strictly within card width on mobile and desktop', () => {
  const desktop = computeLedgeRoamingRange(672, 102);
  assert.ok(desktop.minX >= 8);
  assert.ok(desktop.maxX <= 672 - 102 - 8);
  assert.ok(desktop.maxX > desktop.minX);

  const mobile = computeLedgeRoamingRange(358, 86);
  assert.ok(mobile.minX >= 8);
  assert.ok(mobile.maxX <= 358 - 86 - 8);
  assert.ok(mobile.maxX > mobile.minX);
});

test('pickRandomLedgeX stays inside card rim and travels noticeably across it', () => {
  const range = computeLedgeRoamingRange(672, 102);
  const start = 520;
  const dest = pickRandomLedgeX(range, start, 0.92);
  assert.ok(dest >= range.minX && dest <= range.maxX);
  assert.ok(Math.abs(dest - start) >= 140);
});

test('computeWalkDurationMs scales naturally and clamps cleanly', () => {
  assert.equal(computeWalkDurationMs(0, 10), 1100);
  assert.equal(computeWalkDurationMs(0, 900), 4600);
  const mid = computeWalkDurationMs(100, 355);
  assert.ok(mid >= 2500 && mid <= 3500);
});

test('pickRandomIdleActivity never repeats the previous activity', () => {
  for (const prev of KITTEN_IDLE_ACTIVITIES) {
    for (const seed of [0, 0.25, 0.5, 0.85, 0.99]) {
      const next = pickRandomIdleActivity(prev, seed);
      assert.notEqual(next, prev);
      assert.ok(KITTEN_IDLE_ACTIVITIES.includes(next));
    }
  }
});

test('shouldFaceRight flips horizontally only when moving meaningfully left or right', () => {
  assert.equal(shouldFaceRight(100, 400, false), true);
  assert.equal(shouldFaceRight(400, 100, true), false);
  assert.equal(shouldFaceRight(100, 102, true), true);
  assert.equal(shouldFaceRight(100, 102, false), false);
});

test('computeActivityDurationMs stays inside each activity min/max range', () => {
  for (const act of KITTEN_IDLE_ACTIVITIES) {
    const low = computeActivityDurationMs(act, 0);
    const high = computeActivityDurationMs(act, 0.99);
    assert.ok(low >= 3000);
    assert.ok(high >= low);
  }
});
