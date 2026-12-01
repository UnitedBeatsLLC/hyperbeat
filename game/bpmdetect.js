// HyperBeat BPM detection core - dependency-free, deterministic, Node-testable.
// Lineage: onset-strength envelope (positive log-energy flux, Ellis-style) +
// autocorrelation with a tempo prior - the ddc_onset / DDC auto-chart-generation
// research distilled into a module the browser can run on a decoded song.
// Pure math only: no Web Audio here; the game wires decoded PCM in.
//
// Known musical ambiguity: a bare click track at 174 BPM is periodic at 87 too;
// the tempo prior resolves the common cases and the UI exposes the candidate
// list so a half/double miss is one edit away from correct.

const DEFAULTS = { hopMs: 10, frameMs: 40, minBPM: 60, maxBPM: 200, priorCenter: 120, priorWidth: 0.5 };

// Average N channel arrays into one mono Float32Array (Web Audio -> here).
export function toMono(channels) {
  if (!channels || !channels.length) return new Float32Array(0);
  if (channels.length === 1) return Float32Array.from(channels[0]);
  const out = new Float32Array(channels[0].length);
  for (let c = 0; c < channels.length; c++) {
    const ch = channels[c];
    for (let i = 0; i < out.length; i++) out[i] += ch[i] / channels.length;
  }
  return out;
}

// Onset-strength envelope: frame log-energy, then positive first difference.
// Returns { flux, hopMs } - flux is one value per hop.
export function onsetEnvelope(samples, sampleRate, opts = {}) {
  const { hopMs, frameMs } = { ...DEFAULTS, ...opts };
  const hop = Math.max(1, Math.round((sampleRate * hopMs) / 1000));
  const frame = Math.max(1, Math.round((sampleRate * frameMs) / 1000));
  const n = samples.length;
  const count = n < frame ? 0 : Math.floor((n - frame) / hop) + 1;
  const logE = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    let e = 0;
    const start = i * hop;
    for (let j = 0; j < frame; j++) {
      const s = samples[start + j];
      e += s * s;
    }
    logE[i] = Math.log10(e / frame + 1e-12);
  }
  const flux = new Float64Array(Math.max(0, count - 1));
  for (let i = 1; i < count; i++) {
    const d = logE[i] - logE[i - 1];
    flux[i - 1] = d > 0 ? d : 0;
  }
  return { flux, hopMs };
}

// Autocorrelation of the onset envelope over the tempo lag window.
// Returns [{ lag, r }] with mean-removed normalization.
export function autocorrelation(flux, opts = {}) {
  const { hopMs, minBPM, maxBPM } = { ...DEFAULTS, ...opts };
  const minLag = Math.max(2, Math.floor(60000 / (maxBPM * hopMs)));
  const maxLag = Math.min(flux.length - 2, Math.ceil(60000 / (minBPM * hopMs)));
  if (maxLag < minLag) return [];
  let mean = 0;
  for (let i = 0; i < flux.length; i++) mean += flux[i];
  mean /= Math.max(1, flux.length);
  const out = [];
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    const n = flux.length - lag;
    for (let i = 0; i < n; i++) sum += (flux[i] - mean) * (flux[i + lag] - mean);
    out.push({ lag, r: sum / Math.max(1, n) });
  }
  return out;
}

// Tempo prior: log-normal preference around priorCenter BPM (fitness dance
// music lives near 120-145; this keeps 87 vs 174-type octave errors rare).
function prior(bpm, opts = {}) {
  const { priorCenter, priorWidth } = { ...DEFAULTS, ...opts };
  const x = Math.log2(bpm / priorCenter);
  return Math.exp(-(x * x) / priorWidth);
}

// Parabolic interpolation around a discrete lag peak for sub-frame precision.
function refineLag(lags, bestIdx) {
  const y0 = lags[bestIdx - 1]?.r, y1 = lags[bestIdx].r, y2 = lags[bestIdx + 1]?.r;
  if (y0 === undefined || y2 === undefined) return lags[bestIdx].lag;
  const denom = y0 - 2 * y1 + y2;
  if (!denom) return lags[bestIdx].lag;
  return lags[bestIdx].lag + (0.5 * (y0 - y2)) / denom;
}

// Detect tempo from mono PCM. Returns { bpm, confidence, candidates } where
// candidates is the top-3 octave family ({ bpm, score }) for manual correction.
export function detectBPM(samples, sampleRate, opts = {}) {
  const merged = { ...DEFAULTS, ...opts };
  const { flux, hopMs } = onsetEnvelope(samples, sampleRate, merged);
  const lags = autocorrelation(flux, merged);
  if (!lags.length) return { bpm: 0, confidence: 0, candidates: [] };

  let maxR = 0;
  for (const l of lags) maxR = Math.max(maxR, l.r);
  maxR = maxR || 1e-12;

  const scored = lags.map((l, idx) => {
    const bpm = 60000 / (l.lag * hopMs);
    return { idx, lag: l.lag, bpm, r: l.r, score: (l.r / maxR) * prior(bpm, merged) };
  });
  const byScore = scored.slice().sort((a, b) => b.score - a.score || a.lag - b.lag);

  const best = byScore[0];
  const refined = refineLag(lags, best.idx);
  const bpm = Math.round((60000 / (refined * hopMs)) * 10) / 10;

  // Confidence: peak prominence over the lag-window spread. Best-vs-median
  // gap normalized by the strongest correlation: clicks land near 1, noise near 0.
  const rs = lags.map(l => l.r).sort((a, b) => a - b);
  const median = rs[Math.floor(rs.length / 2)] ?? 0;
  const confidence = Math.min(1, Math.max(0, (best.r - median) / (maxR + 1e-12)));

  const candidates = byScore.slice(0, 3).map(s => ({
    bpm: Math.round((60000 / (s.lag * hopMs)) * 10) / 10,
    score: Math.round(s.score * 1000) / 1000,
  }));

  return { bpm, confidence: Math.round(confidence * 100) / 100, candidates };
}
