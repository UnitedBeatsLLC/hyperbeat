// HyperBeat gym/kiosk profile: unattended big-screen operation.
// - Kiosk config comes from the URL (?bpm=&minutes=&seed=&meter=&autoplay=1)
//   so a gym machine boots straight into a set with zero clicking.
// - Session summary turns a finished set into the numbers a gym member (and
//   the FCDM calibration story) cares about: time active, hit rate, best combo.
// Pure logic - Node-tested; game.js does the fullscreen/DOM parts.
export function parseKioskConfig(search) {
  const q = new URLSearchParams(search || '');
  const num = (key, fallback, min, max) => {
    const v = Number(q.get(key));
    return Number.isFinite(v) && q.has(key) ? Math.min(max, Math.max(min, v)) : fallback;
  };
  return {
    bpm: num('bpm', 140, 80, 200),
    minutes: num('minutes', 60, 1, 180),
    seed: num('seed', 1, 0, 999999),
    targetMeter: num('meter', 9, 1, 15),
    autoplay: q.get('autoplay') === '1',
    kiosk: q.get('kiosk') === '1' || q.get('autoplay') === '1',
  };
}

export class SessionSummary {
  constructor() { this.reset(); }
  reset() {
    this.judged = 0; this.hits = 0; this.misses = 0;
    this.score = 0; this.maxCombo = 0; this.startedAt = null; this.endedAt = null;
  }
  start(nowMs) { this.reset(); this.startedAt = nowMs; }
  record(judgeName, score, combo) {
    this.judged++;
    if (judgeName === 'MISS') this.misses++; else this.hits++;
    this.score += score || 0;
    this.maxCombo = Math.max(this.maxCombo, combo || 0);
  }
  finish(nowMs, totalNotes) {
    this.endedAt = nowMs;
    const activeSec = this.startedAt != null ? Math.max(0, Math.round((nowMs - this.startedAt) / 1000)) : 0;
    const accuracy = this.judged ? Math.round((this.hits / this.judged) * 1000) / 10 : 0;
    return {
      activeSec,
      activeMin: Math.round(activeSec / 60 * 10) / 10,
      arrows: totalNotes,
      judged: this.judged,
      hits: this.hits,
      misses: this.misses,
      accuracy,
      score: this.score,
      maxCombo: this.maxCombo,
      // Rough cardio estimate for a ~75kg adult dancing continuously (MET ~7):
      // kcal = MET * kg * hours. Labeled an estimate everywhere it is shown.
      estKcal: Math.round(7 * 75 * (activeSec / 3600)),
    };
  }
}
