import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSet, toSM, phaseAt, estimateDifficulty, densityScaleForMeter } from '../simgen.js';
import { InputQueue, ScoreKeeper, consumeInputs, sweepMisses, judgeFor } from '../engine.js';
import { lanesFromPadState, PadPoller } from '../pad.js';

test('simgen: hour-long psytrance set at 140bpm is dense, beat-locked, deterministic', () => {
  const a = generateSet({ bpm: 140, minutes: 60, seed: 42 });
  const b = generateSet({ bpm: 140, minutes: 60, seed: 42 });
  const c = generateSet({ bpm: 140, minutes: 60, seed: 7 });
  assert.equal(a.durationSec, 3600);
  assert.ok(a.notes.length > 4000, `notes=${a.notes.length}`);
  assert.equal(a.notes.length, b.notes.length);
  assert.ok(a.notes.some((n, i) => c.notes[i] && n.lane !== c.notes[i].lane), 'different seed => different chart');
  for (const n of a.notes) assert.ok(Math.abs(n.time - n.beat * 60 / 140) < 1e-9);
});

test('simgen phases: peak denser than intro, breaks calmer', () => {
  assert.ok(phaseAt(0.14).density > phaseAt(0.01).density);
  assert.ok(phaseAt(0.22).density < phaseAt(0.14).density);
});

test('difficulty: denser charts meter higher; target meter scales generation', () => {
  const easy = generateSet({ bpm: 140, minutes: 5, seed: 3, targetMeter: 4 });
  const hard = generateSet({ bpm: 140, minutes: 5, seed: 3, targetMeter: 14 });
  assert.ok(hard.notes.length > easy.notes.length, `${hard.notes.length} vs ${easy.notes.length}`);
  assert.ok(estimateDifficulty(hard) > estimateDifficulty(easy));
  assert.ok(estimateDifficulty(easy) >= 1 && estimateDifficulty(hard) <= 15);
  assert.equal(densityScaleForMeter(null), 1);
  assert.ok(densityScaleForMeter(14) > 1 && densityScaleForMeter(4) < 1);
  assert.match(toSM(hard), new RegExp(`     ${estimateDifficulty(hard)}:`), 'sm meter defaults to estimated difficulty');
});

test('toSM exports a valid dance-single chart skeleton', () => {
  const sm = toSM(generateSet({ bpm: 140, minutes: 2, seed: 3 }));
  assert.match(sm, /#TITLE:/);
  assert.match(sm, /#BPMS:0\.000=140;/);
  assert.match(sm, /dance-single:/);
  assert.match(sm, /^[0100]{4}$/m);
});

test('input queue is lossless and ordered (never pad fault)', () => {
  let t = 0; const q = new InputQueue(() => t);
  for (let i = 0; i < 500; i++) { t = i; q.push(i % 4); }
  assert.equal(q.size, 500);
  const out = q.drain(499);
  assert.equal(out.length, 500);
  assert.deepEqual(out.slice(0, 4).map(x => x.lane), [0, 1, 2, 3]);
});

test('pad mapping: dpad buttons and axis-cross both resolve to lanes', () => {
  const byButton = lanesFromPadState({ buttons: Object.assign([], { 14: { pressed: true }, 12: { pressed: true } }) });
  assert.deepEqual([...byButton].sort(), [0, 2]);
  const byAxis = lanesFromPadState({ axes: [0.9, -0.9] });
  assert.deepEqual([...byAxis].sort((a, b) => a - b), [2, 3]);
});

test('pad poller: edge-only, held panel never repeats, presses queue in order', () => {
  let t = 0; const q = new InputQueue(() => t);
  const poller = new PadPoller(q);
  const pad = { buttons: Object.assign([], { 15: { pressed: true } }), axes: [0, 0] };
  assert.equal(poller.poll([pad], t), 1);
  assert.equal(poller.poll([pad], t), 0, 'held panel does not repeat');
  pad.buttons[15].pressed = false; poller.poll([pad], t);
  pad.buttons[15].pressed = true;
  assert.equal(poller.poll([pad], t), 1, 're-press after release registers');
  assert.deepEqual(q.drain(0).map(x => x.lane), [3, 3]);
});

test('judgement windows and consume: fast repeat taps in one lane both register', () => {
  assert.equal(judgeFor(45).name, 'MARVELOUS');
  assert.equal(judgeFor(46).name, 'PERFECT');
  const chart = { notes: [
    { beat: 0, time: 1.0, lane: 0, hit: false }, { beat: 1, time: 1.2, lane: 0, hit: false },
  ] };
  const keeper = new ScoreKeeper();
  const res = consumeInputs(chart, keeper, [{ lane: 0, at: 0 }, { lane: 0, at: 0 }], () => 1.05);
  // both queued inputs are processed (none dropped); each judges a note - fast repeats register
  assert.equal(res.length, 2);
  assert.equal(chart.notes[0].hit, true);
  assert.equal(chart.notes[1].hit, true, 'second fast repeat also registers (no pad fault)');
  assert.equal(sweepMisses(chart, keeper, 2), 0);
});
