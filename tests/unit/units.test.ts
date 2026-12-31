import assert from 'node:assert/strict';
import test from 'node:test';
import {
  distanceValue,
  formatDistance,
  formatDuration,
  formatDurationCompact,
  formatElevation,
  formatPace,
  formatPaceFromSpeed,
  paceSecondsFromSpeed,
} from '../../src/lib/units.ts';

test('distance conversion metric vs imperial', () => {
  assert.equal(distanceValue(1000, 'metric'), 1);
  assert.ok(Math.abs(distanceValue(1609.344, 'imperial') - 1) < 1e-6);
  assert.equal(formatDistance(5000, 'metric', 2), '5.00 km');
  assert.equal(formatDistance(1609.344, 'imperial', 2), '1.00 mi');
});

test('elevation conversion metric vs imperial', () => {
  assert.equal(formatElevation(100, 'metric'), '100 m');
  assert.equal(formatElevation(100, 'imperial'), '328 ft');
});

test('pace formatting from distance/time and speed', () => {
  assert.equal(formatPace(5000, 1500, 'metric'), '5:00 /km');
  assert.equal(formatPaceFromSpeed(3.3333333, 'metric'), '5:00 /km');
  const impSec = paceSecondsFromSpeed(1609.344 / 480, 'imperial');
  assert.ok(impSec !== null && Math.abs(impSec - 480) < 0.01);
  assert.equal(formatPaceFromSpeed(1609.344 / 480, 'imperial'), '8:00 /mi');
});

test('duration formatting', () => {
  assert.equal(formatDuration(305), '5:05');
  assert.equal(formatDuration(3723), '1:02:03');
  assert.equal(formatDurationCompact(7500), '2h 5m');
  assert.equal(formatDurationCompact(1800), '30m');
});
