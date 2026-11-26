// HyperBeat latency calibration.
// Players' pads/displays/audio paths each add delay, so raw tap timing is
// systematically off. The wizard plays 8 steady clicks; the player taps on
// each click; the median signed error becomes the offset (positive = the
// player's taps register late, so judgement shifts earlier by that amount).
// Pure functions - Node-tested; the browser stores the result per machine.
export function median(values) {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// tapTimesMs / clickTimesMs are paired by index (same clock). Returns signed ms.
export function measureOffsetMs(tapTimesMs, clickTimesMs) {
  const diffs = tapTimesMs.map((t, i) => t - clickTimesMs[i]).filter(Number.isFinite);
  return Math.round(median(diffs) * 10) / 10;
}

// Judge a raw delta with the calibration offset removed.
export function calibratedDeltaMs(rawDeltaMs, offsetMs) {
  return rawDeltaMs - offsetMs;
}

// Suggested offset also folds in reported audio output latency when known.
export function combineOffsets(measuredMs, audioOutputLatencyMs = 0) {
  return Math.round((measuredMs + (audioOutputLatencyMs || 0)) * 10) / 10;
}

export const CALIBRATION_CLICKS = 8;
export const CALIBRATION_INTERVAL_MS = 500;
