// HyperBeat BPM detection tests: synthetic click tracks at known tempos plus
// a deterministic noise floor. Detection must land within tolerance without
// octave errors on the slow track (87 must not become 174).
import { test } from 'node:test';
import assert from 'node:assert';
import { onsetEnvelope, autocorrelation, detectBPM, toMono } from '../bpmdetect.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic click track: exponential-decay clicks on a fixed beat grid,
// over a seeded noise floor. Fractional periods accumulate via round(), not
// integer stepping, so tempo accuracy is not quantized by the generator.
function clickTrack(bpm, seconds, { sampleRate = 22050, seed = 42, noise = 0.02, clickLen = 0.03 } = {}) {
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  const period = (60 / bpm) * sampleRate;
  const decay = sampleRate * 0.006;
  const len = Math.floor(sampleRate * clickLen);
  for (let k = 0; k * period < n; k++) {
    const i0 = Math.round(k * period);
    for (let j = 0; j < len && i0 + j < n; j++) out[i0 + j] += Math.exp(-j / decay);
  }
  const rnd = mulberry32(seed);
  for (let i = 0; i < n; i++) out[i] += (rnd() * 2 - 1) * noise;
  return out;
}

function assertTempo(detected, expected, tol) {
  const err = Math.abs(detected - expected);
  assert.ok(err <= tol, `detected ${detected} BPM, expected ${expected} +/- ${tol}`);
}

test('detects 128 BPM click track', () => {
  const { bpm, confidence } = detectBPM(clickTrack(128, 30), 22050);
  assertTempo(bpm, 128, 1.5);
  assert.ok(confidence > 0.5, `confidence ${confidence} should be high on clicks`);
});

test('detects 140 BPM click track (psytrance core range)', () => {
  const { bpm } = detectBPM(clickTrack(140, 30), 22050);
  assertTempo(bpm, 140, 1.5);
});

test('detects 96 BPM click track', () => {
  const { bpm } = detectBPM(clickTrack(96, 30), 22050);
  assertTempo(bpm, 96, 1.5);
});

test('slow 87 BPM track is not doubled to 174 (prior resolves the octave)', () => {
  const { bpm, candidates } = detectBPM(clickTrack(87, 30), 22050);
  assert.ok(Math.abs(bpm - 87) <= 1.5, `detected ${bpm}, expected 87 - candidates ${JSON.stringify(candidates)}`);
});

test('candidate list exposes the octave family', () => {
  const { candidates } = detectBPM(clickTrack(140, 30), 22050);
  assert.ok(candidates.length >= 1, 'candidates present');
  assert.ok(candidates.every(c => c.bpm >= 55 && c.bpm <= 210), 'candidates stay in the tempo window');
});

test('noise-only signal has low confidence', () => {
  const noiseOnly = clickTrack(140, 30, { noise: 0.5, clickLen: 0 }); // no clicks, loud seeded noise
  const { confidence } = detectBPM(noiseOnly, 22050);
  const clicks = detectBPM(clickTrack(140, 30), 22050);
  assert.ok(confidence < clicks.confidence, `noise confidence ${confidence} < click confidence ${clicks.confidence}`);
});

test('short signal degrades gracefully instead of throwing', () => {
  const tiny = new Float32Array(256);
  const r = detectBPM(tiny, 22050);
  assert.ok(typeof r.bpm === 'number' && typeof r.confidence === 'number');
});

test('onsetEnvelope + autocorrelation shapes are sane', () => {
  const samples = clickTrack(140, 20);
  const { flux, hopMs } = onsetEnvelope(samples, 22050);
  assert.ok(flux.length > 100, 'envelope has frames');
  assert.strictEqual(hopMs, 10);
  const lags = autocorrelation(flux, { hopMs });
  assert.ok(lags.length > 10, 'lag window populated');
  assert.ok(lags.every(l => l.lag >= 2), 'lags are positive');
});

test('toMono averages channels and handles mono', () => {
  const l = Float32Array.from([1, 2, 3]);
  const r = Float32Array.from([3, 2, 1]);
  assert.deepStrictEqual(Array.from(toMono([l, r])), [2, 2, 2]);
  assert.deepStrictEqual(Array.from(toMono([l])), [1, 2, 3]);
  assert.strictEqual(toMono([]).length, 0);
});
