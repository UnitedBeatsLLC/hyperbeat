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

export function generateSet({ bpm = 140, minutes = 60, seed = 1, title = 'Psytrance Set', artist = 'HyperBeat' } = {}) {
  const rand = mulberry32(seed);
  const totalBeats = Math.floor(bpm * minutes);
  const notes = [];
  let lastLane = -1;
  for (let beat = 0; beat < totalBeats; beat++) {
    const phase = phaseAt(beat / totalBeats);
    const onBeat = beat % 1 === 0;
    if (!onBeat) continue;
    // Beat grid only (fitness/mindless): every beat is a candidate; offbeats join at peak.
    const candidates = [beat];
    if (phase.name === 'peak') candidates.push(beat + 0.5);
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
  return { title, artist, bpm, minutes, seed, durationSec: minutes * 60, notes };
}

// Export a StepMania .sm (dance-single, one chart) - compatible with the
// stepmania/itgmania engines under ../engines for pad play.
export function toSM(chart, { difficulty = 'Challenge', meter = 9 } = {}) {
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
