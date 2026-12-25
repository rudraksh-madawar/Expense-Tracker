import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeChromaticScales,
  computeDropletStretch,
  encodeDisplacementChannel,
  sampleCapsuleLens,
} from './lensMath.ts';

test('capsule lens center is neutral with zero distortion at exact origin', () => {
  const s = sampleCapsuleLens(50, 30, 100, 60);
  assert.equal(s.dx, 0);
  assert.equal(s.dy, 0);
  assert.equal(s.bezel, 0);
  assert.ok(s.sdf < 0);
});

test('capsule lens interior applies inward magnification pull', () => {
  // Right of center -> sample closer to center (negative dx)
  const right = sampleCapsuleLens(64, 30, 100, 60);
  assert.ok(right.dx < 0, `expected negative dx on right side, got ${right.dx}`);
  // Left of center -> sample closer to center (positive dx)
  const left = sampleCapsuleLens(36, 30, 100, 60);
  assert.ok(left.dx > 0, `expected positive dx on left side, got ${left.dx}`);
  assert.ok(Math.abs(right.dx + left.dx) < 1e-9, 'lens should be horizontally symmetric');
});

test('capsule lens outer bezel produces stronger radial bend than center', () => {
  const mid = sampleCapsuleLens(70, 30, 100, 60);
  const rim = sampleCapsuleLens(96, 30, 100, 60);
  assert.ok(rim.bezel > mid.bezel);
  assert.ok(Math.abs(rim.dx) > Math.abs(mid.dx));
  assert.ok(rim.dx < 0);
});

test('capsule lens outside perimeter drops to zero displacement', () => {
  const outside = sampleCapsuleLens(2, 2, 100, 60);
  assert.equal(outside.dx, 0);
  assert.equal(outside.dy, 0);
  assert.equal(outside.bezel, 0);
});

test('encodeDisplacementChannel clamps cleanly to 0..255 with 128 neutral', () => {
  assert.equal(encodeDisplacementChannel(0), 128);
  assert.equal(encodeDisplacementChannel(1), 255);
  assert.equal(encodeDisplacementChannel(-1), 1);
  assert.equal(encodeDisplacementChannel(2), 255);
  assert.equal(encodeDisplacementChannel(-2), 0);
});

test('computeChromaticScales creates symmetric RGB spread when active and zero at 0', () => {
  assert.deepEqual(computeChromaticScales(0), { r: 0, g: 0, b: 0 });
  const active = computeChromaticScales(24, 3.2);
  assert.ok(active.r > active.g);
  assert.ok(active.g > active.b);
  assert.equal(active.g, 24);
});

test('computeDropletStretch widens horizontally with velocity when lifted and swells larger when held', () => {
  assert.deepEqual(computeDropletStretch(10, false), { scaleX: 1, scaleY: 1 });
  const slow = computeDropletStretch(0, true);
  const fast = computeDropletStretch(12, true);
  const held = computeDropletStretch(0, true, true);
  assert.ok(fast.scaleX > slow.scaleX);
  assert.ok(fast.scaleY <= slow.scaleY);
  assert.ok(held.scaleY > slow.scaleY + 0.2);
  assert.ok(held.scaleX > slow.scaleX);
});
