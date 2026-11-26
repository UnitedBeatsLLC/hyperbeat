import { test } from 'node:test';
import assert from 'node:assert/strict';
import { median, measureOffsetMs, calibratedDeltaMs, combineOffsets } from '../calibration.js';

test('median handles even and odd counts', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), 0);
});

test('wizard offset: median of tap-minus-click, outliers resisted', () => {
  const clicks = [0, 500, 1000, 1500, 2000, 2500, 3000, 3500];
  const taps = clicks.map(c => c + 42);
  taps[3] += 300; // one sloppy tap must not move the result
  assert.ok(Math.abs(measureOffsetMs(taps, clicks) - 42) <= 1);
});

test('calibrated delta shifts judgement by the offset (late taps forgiven)', () => {
  assert.equal(calibratedDeltaMs(80, 42), 38);
  assert.equal(calibratedDeltaMs(-20, 42), -62);
});

test('combine folds audio output latency into the suggestion', () => {
  assert.equal(combineOffsets(42, 18.5), 60.5);
  assert.equal(combineOffsets(42), 42);
});
