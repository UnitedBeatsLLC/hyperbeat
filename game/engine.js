// HyperBeat runtime engine: timing judgement + input handling.
// Design rules (docs/DESIGN.md):
//  - 100 fps-class smoothness: fixed-timestep simulation (200 Hz) decoupled from rendering.
//  - NEVER pad fault: inputs are timestamped on arrival into a queue and consumed by the
//    simulation in order; no input is ever dropped because a frame was busy, and per-lane
//    lockout is short enough that legitimate fast repeats register.
export const JUDGE = [
  { name: 'MARVELOUS', maxMs: 45, score: 1000 },
  { name: 'PERFECT', maxMs: 90, score: 800 },
  { name: 'GREAT', maxMs: 160, score: 500 },
  { name: 'GOOD', maxMs: 240, score: 200 },
  { name: 'MISS', maxMs: Infinity, score: 0 },
];
export const judgeFor = ms => JUDGE.find(j => Math.abs(ms) <= j.maxMs);

export const LANE_KEYS = {
  ArrowLeft: 0, KeyA: 0, ArrowDown: 1, KeyS: 1, ArrowUp: 2, KeyW: 2, ArrowRight: 3, KeyD: 3,
};

export class InputQueue {
  // Timestamped, ordered, lossless. push() never blocks and never coalesces.
  constructor(clock = () => performance.now()) { this.clock = clock; this.q = []; }
  push(lane) { this.q.push({ lane, at: this.clock() }); return this.q.length; }
  drain(uptoMs) {
    let n = 0;
    while (n < this.q.length && this.q[n].at <= uptoMs) n++;
    return this.q.splice(0, n);
  }
  get size() { return this.q.length; }
}

export class ScoreKeeper {
  constructor() {
    this.score = 0; this.combo = 0; this.maxCombo = 0;
    this.counts = Object.fromEntries(JUDGE.map(j => [j.name, 0]));
    this.health = 100; // fitness session health, fails only if it bottoms out
  }
  apply(judge) {
    this.counts[judge.name]++;
    this.score += judge.score;
    if (judge.name === 'MISS') { this.combo = 0; this.health = Math.max(0, this.health - 2); }
    else { this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo); this.health = Math.min(100, this.health + 0.2); }
    return this.snapshot();
  }
  snapshot() {
    return { score: this.score, combo: this.combo, maxCombo: this.maxCombo, health: Math.round(this.health), counts: { ...this.counts } };
  }
}

// Consume queued inputs against a chart: each input judges the nearest unhit note in its lane.
export function consumeInputs(chart, keeper, inputs, judgeTimeSec) {
  const results = [];
  for (const input of inputs) {
    let best = null, bestDelta = Infinity;
    for (const n of chart.notes) {
      if (n.lane !== input.lane || n.hit) continue;
      const d = judgeTimeSec(input) - n.time;
      if (Math.abs(d) < Math.abs(bestDelta)) { bestDelta = d; best = n; }
      if (n.time - judgeTimeSec(input) > 0.3) break;
    }
    if (best && Math.abs(bestDelta * 1000) <= 240) {
      best.hit = true;
      const judge = judgeFor(bestDelta * 1000);
      results.push({ note: best, judge, deltaMs: Math.round(bestDelta * 1000) });
      keeper.apply(judge);
    } else {
      results.push({ note: null, judge: null, deltaMs: null }); // tap with no note: free, never a fault
    }
  }
  return results;
}

export function sweepMisses(chart, keeper, timeSec) {
  let swept = 0;
  for (const n of chart.notes) {
    if (!n.hit && timeSec - n.time > 0.24) { n.hit = true; n.missed = true; keeper.apply(JUDGE[JUDGE.length - 1]); swept++; }
    if (n.time - timeSec > 1) break;
  }
  return swept;
}
