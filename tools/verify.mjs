#!/usr/bin/env node
// Repo verify gate: runs the full suite and prints the COMPLETE TAP counts.
// Exits nonzero unless tests>0 and fail==0. The point of this script is that
// nobody (human or agent) can claim green from a truncated tail ever again:
// the counts are parsed, printed, and asserted here.
import { spawnSync } from 'node:child_process';

const testDir = process.argv[2] || 'game';
// Single command string (not args array) with shell:true: same behavior,
// avoids Node DEP0190 (passing args with shell:true is deprecated).
const r = spawnSync('npm test', { cwd: testDir, encoding: 'utf8', shell: true });
const out = (r.stdout || '') + (r.stderr || '');
// Accepts both the classic TAP summary ("# tests N ... # pass N ... # fail N")
// and the Node >=22 default spec reporter ("tests N ... pass N ... fail N",
// lines prefixed with the info marker U+2139). Each count is matched on its
// own summary line so digits inside test names (e.g. "128 BPM") can't skew it.
const num = (label) => {
  const line = out.match(new RegExp(`^[ \\t\\u2139#*+-]*${label}\\s+(\\d+)\\s*$`, 'im'));
  return line ? Number(line[1]) : null;
};
const tests = num('tests');
const pass = num('pass');
const fail = num('fail');
if (tests === null || pass === null || fail === null) {
  console.error(out.slice(-2000));
  console.error('VERIFY: could not parse TAP summary - treating as failure');
  process.exit(2);
}
console.log(`VERIFY ${testDir}: tests=${tests} pass=${pass} fail=${fail}`);
if (tests === 0 || fail !== 0 || pass !== tests) {
  console.error(out.slice(-3000));
  console.error('VERIFY FAILED');
  process.exit(1);
}
console.log('VERIFY OK');
