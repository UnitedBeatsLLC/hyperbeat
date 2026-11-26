// HyperBeat simfile generation - THE core feature.
// Generates a full-length, fitness-friendly arrow set for a psytrance track:
// mindless, readable, mostly-single notes on a driving beat, with intensity
// phases (intro/build/peak/break) so an hour set breathes. Seeded and
// deterministic: same seed + bpm + minutes => same set, every machine.
export const LANES = ['Left', 'Down', 'Up', 'Right']; // dance-pad order, .sm column order

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Set structure over normalized progress: calm intros, builds, peaks, breaks.
export function phaseAt(p) {
  const cycle = p % 0.25; // four ~15-minute arcs in an hour set
  if (cycle < 0.04) return { name: 'intro', density: 0.25, jumps: 0 };
  if (cycle < 0.12) return { name: 'build', density: 0.5, jumps: 0.02 };
  if (cycle < 0.20) return { name: 'peak', density: 0.85, jumps: 0.08 };
  return { name: 'break', density: 0.35, jumps: 0 };
}

export function generateSet({ bpm = 140, minutes = 60, seed = 1, title = 'Psytrance Set', artist = 'HyperBeat', targetMeter = null } = {}) {
  const rand = mulberry32(seed);
  const scale = densityScaleForMeter(targetMeter);
  const totalBeats = Math.floor(bpm * minutes);
  const notes = [];
  let lastLane = -1;
  for (let beat = 0; beat < totalBeats; beat++) {
    const phase0 = phaseAt(beat / totalBeats);
    const phase = { ...phase0, density: Math.min(1, phase0.density * scale), jumps: phase0.jumps * (scale > 1 ? scale : 1) };
    const onBeat = beat % 1 === 0;
    if (!onBeat) continue;
    // Beat grid only (fitness/mindless): every beat is a candidate; offbeats join at peak,
    // and in build/break too when a high target meter asks for more work.
    const candidates = [beat];
    if (phase.name === 'peak' || (scale >= 1.4 && phase.name !== 'intro')) candidates.push(beat + 0.5);
    for (const b of candidates) {
      if (rand() > phase.density) continue;
      // Avoid 3+ repeats of the same lane in a row; keep it flowing side to side.
      let lane = Math.floor(rand() * 4);
      if (lane === lastLane && rand() < 0.7) lane = (lane + 1 + Math.floor(rand() * 3)) % 4;
      const time = b * (60 / bpm);
      notes.push({ beat: b, time, lane, jump: false });
      lastLane = lane;
      if (phase.jumps && rand() < phase.jumps) {
        let lane2 = (lane + 1 + Math.floor(rand() * 3)) % 4;
        notes.push({ beat: b, time, lane: lane2, jump: true });
      }
    }
  }
  notes.sort((a, b) => a.time - b.time || a.lane - b.lane);
  const out = { title, artist, bpm, minutes, seed, targetMeter, durationSec: minutes * 60, notes };
  out.estimatedMeter = estimateDifficulty(out);
  return out;
}

// Difficulty estimation, FFR-style (engines/ffr-difficulty-model lineage):
// a chart's meter tracks its note density - overall notes/sec blended with
// the densest 10-second window, squashed onto a 1..15 scale. This is a
// transparent proxy for the learned upstream model, not the model itself.
export function estimateDifficulty(chart) {
  if (!chart.notes.length || !chart.durationSec) return 1;
  const overall = chart.notes.length / chart.durationSec;
  let peak = 0;
  const times = chart.notes.map(n => n.time);
  for (let i = 0; i < times.length; i++) {
    let j = i;
    while (j < times.length && times[j] - times[i] < 10) j++;
    peak = Math.max(peak, (j - i) / 10);
  }
  const blended = overall * 0.6 + peak * 0.4;
  const meter = Math.round(1 + 14 / (1 + Math.exp(-(blended - 3.2) / 1.1)));
  return Math.min(15, Math.max(1, meter));
}

// Target-meter generation: scale phase densities (and unlock offbeats in
// build/break at higher targets) so the produced chart lands near the ask.
// Deterministic: density scaling happens before the seeded draws.
export function densityScaleForMeter(targetMeter) {
  if (!targetMeter) return 1;
  return Math.min(2.2, Math.max(0.35, targetMeter / 9));
}

// Export a StepMania .sm (dance-single, one chart) - compatible with the
// stepmania/itgmania engines under ../engines for pad play.
export function toSM(chart, { difficulty = 'Challenge', meter = null } = {}) {
  meter = meter ?? estimateDifficulty(chart);
  const rowsPerMeasure = 4; // quarter-note rows; half-beats fold into 8 rows when present
  const beats = new Map();
  for (const n of chart.notes) {
    const key = Math.round(n.beat * 2) / 2;
    if (!beats.has(key)) beats.set(key, [0, 0, 0, 0]);
    beats.get(key)[n.lane] = 1;
  }
  const maxBeat = Math.max(...chart.notes.map(n => n.beat), 0);
  const measures = [];
  for (let m = 0; m * 4 <= maxBeat; m++) {
    const rows = [];
    for (let r = 0; r < 8; r++) {
      const beat = m * 4 + r * 0.5;
      const lanes = beats.get(Math.round(beat * 2) / 2) || [0, 0, 0, 0];
      rows.push(lanes.join(''));
    }
    measures.push(rows.join('\n'));
  }
  return [
    `#TITLE:${chart.title};`, `#ARTIST:${chart.artist};`, `#BPMS:0.000=${chart.bpm};`,
    `#MUSIC:;`, '', '#NOTES:', '     dance-single:', '     :', `     ${difficulty}:`, `     ${meter}:`, '     0,0,0,0,0:',
    measures.join('\n,\n') + ';', '',
  ].join('\n');
}
