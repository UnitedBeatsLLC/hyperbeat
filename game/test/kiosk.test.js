import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseKioskConfig, SessionSummary } from '../kiosk.js';

test('kiosk config: defaults sane, params clamped, autoplay implies kiosk', () => {
  const d = parseKioskConfig('');
  assert.deepEqual(d, { bpm: 140, minutes: 60, seed: 1, targetMeter: 9, autoplay: false, kiosk: false });
  const c = parseKioskConfig('?bpm=999&minutes=45&meter=12&autoplay=1');
  assert.equal(c.bpm, 200);
  assert.equal(c.minutes, 45);
  assert.equal(c.targetMeter, 12);
  assert.equal(c.autoplay, true);
  assert.equal(c.kiosk, true);
  assert.equal(parseKioskConfig('?bpm=abc').bpm, 140);
});

test('session summary: accuracy, active time, combo, labeled kcal estimate', () => {
  const s = new SessionSummary();
  s.start(0);
  s.record('PERFECT', 800, 5);
  s.record('MISS', 0, 0);
  s.record('MARVELOUS', 1000, 9);
  const out = s.finish(30 * 60000, 5000);
  assert.equal(out.activeMin, 30);
  assert.equal(out.hits, 2);
  assert.equal(out.misses, 1);
  assert.equal(out.accuracy, 66.7);
  assert.equal(out.maxCombo, 9);
  assert.equal(out.estKcal, Math.round(7 * 75 * 0.5));
  assert.equal(out.arrows, 5000);
});

test('summary before start is safe zeros', () => {
  const out = new SessionSummary().finish(1000, 10);
  assert.equal(out.activeSec, 0);
  assert.equal(out.accuracy, 0);
});
