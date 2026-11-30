import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSet, toSM } from '../simgen.js';
import { parseSM, roundTrips, noteKeys } from '../smparse.js';

test('round trip: generated sets survive export->parse with identical note sets', () => {
  for (const opts of [
    { bpm: 140, minutes: 3, seed: 5 },
    { bpm: 128, minutes: 2, seed: 9, targetMeter: 13 },
    { bpm: 150, minutes: 2, seed: 2, targetMeter: 5 },
  ]) {
    const chart = generateSet(opts);
    const rt = roundTrips(chart, toSM(chart));
    assert.equal(rt.ok, true, `seed ${opts.seed}: ${rt.got}/${rt.expected} notes`);
    assert.equal(rt.bpm, opts.bpm);
  }
});

test('parses a hand-written .sm fixture (measure rows, jumps)', () => {
  const sm = [
    '#TITLE:Fixture;', '#ARTIST:Test;', '#BPMS:0.000=120;', '',
    '#NOTES:', '     dance-single:', '     :', '     Hard:', '     8:', '     0,0,0,0,0:',
    '1000', '0000', '0100', '0000', '0000', '0001', '0000', '0000',
    ',',
    '0000', '0000', '0010', '0000', '0000', '0000', '0000', '1001',
    ';',
  ].join('\n');
  const out = parseSM(sm);
  assert.equal(out.title, 'Fixture');
  assert.equal(out.bpm, 120);
  // 8 rows/measure: row r is beat m*4 + r*0.5
  assert.deepEqual(noteKeys(out.notes), ['0:0', '1:1', '2.5:3', '5:2', '7.5:0', '7.5:3']);
});

test('missing NOTES block yields empty chart, not a crash', () => {
  assert.deepEqual(parseSM('#TITLE:X;').notes, []);
});
