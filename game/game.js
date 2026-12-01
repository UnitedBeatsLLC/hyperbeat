// HyperBeat playfield: fixed-timestep (200 Hz) simulation, render decoupled via rAF.
// Inputs land in a timestamped lossless queue from the event handlers - the sim
// consumes them in order, so a busy frame can never eat a pad hit.
import { generateSet, toSM } from './simgen.js';
import { detectBPM, toMono } from './bpmdetect.js';
import { roundTrips } from './smparse.js';
import { InputQueue, ScoreKeeper, consumeInputs, sweepMisses, LANE_KEYS } from './engine.js';
import { PadPoller } from './pad.js';
import { parseKioskConfig, SessionSummary } from './kiosk.js';

const kioskCfg = parseKioskConfig(location.search);
const summary = new SessionSummary();
import { measureOffsetMs, combineOffsets, CALIBRATION_CLICKS, CALIBRATION_INTERVAL_MS } from './calibration.js';

let offsetMs = Number(localStorage.getItem('hyperbeat.offsetMs') || 0);
let calibrating = null; // { clicks:[ms], taps:[ms] }

const canvas = document.getElementById('stage'), ctx = canvas.getContext('2d');
const LANE_W = canvas.width / 4, HIT_Y = canvas.height - 90, LEAD = 1.4;
const $ = id => document.getElementById(id);
const ARROWS = ['\u2190', '\u2193', '\u2191', '\u2192'];

let chart = generateSet({ bpm: 140, minutes: 60, seed: 1 });
let keeper = new ScoreKeeper();
let queue = new InputQueue(() => perfNow());
const pad = new PadPoller(queue);
addEventListener('gamepadconnected', e => { pad.connect(e.gamepad.index); $('judgeNow').textContent = `PAD CONNECTED: ${e.gamepad.id.slice(0, 40)}`; });
let audioCtx = null, startAt = 0, playing = false;
let musicBuffer = null, musicSource = null, songName = null;
let simTime = 0, lastFrame = 0, frames = 0, fpsAt = performance.now();

function perfNow() { return audioCtx ? (audioCtx.currentTime - startAt) * 1000 : performance.now(); }
function songSec() { return audioCtx ? audioCtx.currentTime - startAt : 0; }

let summaryPrev = { counts: {}, score: 0 };
function feedSummary() {
  // Feed the session summary from judgement/score deltas since the last step.
  for (const name of Object.keys(keeper.counts)) {
    const delta = keeper.counts[name] - (summaryPrev.counts[name] || 0);
    for (let i = 0; i < delta; i++) summary.record(name, 0, keeper.maxCombo);
  }
  summary.score = keeper.score;
  summary.maxCombo = Math.max(summary.maxCombo, keeper.maxCombo);
  summaryPrev = { counts: { ...keeper.counts }, score: keeper.score };
}

function stepSim(dt) {
  simTime += dt;
  const inputs = queue.drain(simTime * 1000);
  if (inputs.length) {
    const res = consumeInputs(chart, keeper, inputs, i => i.at / 1000 - offsetMs / 1000);
    const judged = res.find(r => r.judge);
    if (judged) $('judgeNow').textContent = `${judged.judge.name} (${judged.deltaMs}ms)`;
    updateHud();
  }
  if (sweepMisses(chart, keeper, simTime)) updateHud();
  feedSummary();
}
function updateHud() {
  const s = keeper.snapshot();
  $('score').textContent = s.score; $('combo').textContent = s.combo; $('health').textContent = s.health;
  const mm = Math.floor(simTime / 60), ss = Math.floor(simTime % 60);
  $('clock').textContent = `${mm}:${String(ss).padStart(2, '0')} / ${chart.minutes}:00`;
}
function draw() {
  const t = simTime;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#0f1a0f' : '#122212';
    ctx.fillRect(i * LANE_W, 0, LANE_W - 2, canvas.height);
    ctx.fillStyle = '#4ade80'; ctx.font = '28px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(ARROWS[i], i * LANE_W + LANE_W / 2, HIT_Y + 34); ctx.textAlign = 'left';
  }
  ctx.fillStyle = '#4ade80'; ctx.fillRect(0, HIT_Y, canvas.width, 3);
  for (const n of chart.notes) {
    if (n.hit) continue;
    const dt = n.time - t;
    if (dt > LEAD) break;
    if (dt < -0.3) continue;
    const y = HIT_Y - (dt / LEAD) * HIT_Y;
    ctx.fillStyle = n.jump ? '#facc15' : '#7ef0a0';
    ctx.beginPath(); ctx.arc(n.lane * LANE_W + LANE_W / 2, y, 20, 0, 7); ctx.fill();
    ctx.fillStyle = '#0a0f0a'; ctx.font = '20px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(ARROWS[n.lane], n.lane * LANE_W + LANE_W / 2, y + 7); ctx.textAlign = 'left';
  }
}
function frame(ts) {
  if (!playing) return;
  pad.poll(navigator.getGamepads ? navigator.getGamepads() : [], perfNow());
  const target = songSec();
  while (simTime < target) stepSim(Math.min(0.005, target - simTime)); // 200 Hz fixed steps
  draw();
  frames++;
  if (ts - fpsAt >= 500) { $('fps').textContent = Math.round(frames * 1000 / (ts - fpsAt)); frames = 0; fpsAt = ts; }
  if (simTime > chart.durationSec) {
    playing = false;
    $('judgeNow').textContent = 'SET COMPLETE';
    const s = summary.finish(performance.now(), chart.notes.length);
    $('summaryOut').textContent = `Session: ${s.activeMin} min active - ${s.hits} hits / ${s.misses} misses (${s.accuracy}% accuracy) - score ${s.score} - best combo ${s.maxCombo} - est. ${s.estKcal} kcal (estimate, 75kg @ MET 7)`;
    return;
  }
  requestAnimationFrame(frame);
}
async function start() {
  if (!audioCtx) audioCtx = new AudioContext();
  await audioCtx.resume();
  summary.start(performance.now());
  summaryPrev = { counts: {}, score: 0 };
  keeper = new ScoreKeeper(); queue = new InputQueue(() => perfNow()); pad.queue = queue;
  for (const n of chart.notes) { n.hit = false; n.missed = false; }
  simTime = 0; startAt = audioCtx.currentTime + 1;
  if (musicBuffer) {
    if (musicSource) { try { musicSource.stop(); } catch { /* already stopped */ } }
    musicSource = audioCtx.createBufferSource();
    musicSource.buffer = musicBuffer;
    musicSource.connect(audioCtx.destination);
    musicSource.start(startAt);
  }
  playing = true; requestAnimationFrame(frame);
}
addEventListener('keydown', e => {
  const lane = LANE_KEYS[e.code];
  if (e.code === 'Enter') { start(); return; }
  if (lane === undefined || e.repeat) return;
  e.preventDefault();
  queue.push(lane); // timestamped at arrival; consumed by the sim - never dropped
});
$('genBtn').onclick = () => {
  chart = generateSet({ bpm: Number($('bpm').value), minutes: Number($('minutes').value), seed: Number($('seed').value), targetMeter: Number($('meter').value), title: songName || 'Psytrance Set' });
  keeper = new ScoreKeeper(); simTime = 0; updateHud(); draw();
  $('meterOut').textContent = `Estimated meter: ${chart.estimatedMeter} (target ${chart.targetMeter})`;
  $('judgeNow').textContent = `SET GENERATED: ${chart.notes.length} arrows`;
};
$('smBtn').onclick = () => {
  const sm = toSM(chart);
  const rt = roundTrips(chart, sm);
  $('meterOut').textContent = rt.ok
    ? `.sm verified: ${rt.got} notes round-trip intact (meter ${chart.estimatedMeter})`
    : `.sm WARNING: round-trip mismatch ${rt.got}/${rt.expected} notes`;
  const blob = new Blob([sm], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'hyperbeat_set.sm'; a.click();
  URL.revokeObjectURL(a.href);
};
$('startBtn').onclick = start;
// Song mode: decode -> mono -> onset-envelope BPM detection -> chart the track.
// The detected tempo lands in the editable BPM input, so a half/double octave
// miss (or a remix) is one field edit away from a correct chart.
$('audioFile').onchange = async e => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  if (!audioCtx) audioCtx = new AudioContext();
  try {
    const buf = await audioCtx.decodeAudioData(await file.arrayBuffer());
    musicBuffer = buf;
    songName = file.name.replace(/\.[^.]+$/, '');
    const channels = [];
    for (let c = 0; c < buf.numberOfChannels; c++) channels.push(buf.getChannelData(c));
    const { bpm, confidence, candidates } = detectBPM(toMono(channels), buf.sampleRate);
    const minutes = Math.min(90, Math.max(1, Math.round((buf.duration / 60) * 10) / 10));
    if (bpm > 0) $('bpm').value = String(Math.round(bpm));
    $('minutes').value = String(minutes);
    const cand = candidates.map(c => c.bpm).join(' / ');
    $('songOut').textContent = `Song: ${file.name} - detected ${bpm} BPM (${Math.round(confidence * 100)}% confidence, candidates ${cand}) - charting ${minutes} min. Adjust BPM if the arrows feel early/late.`;
    $('genBtn').click();
  } catch (err) {
    $('songOut').textContent = `Could not decode ${file.name}: ${err.message}`;
  }
};
async function enterKiosk() {
  chart = generateSet({ bpm: kioskCfg.bpm, minutes: kioskCfg.minutes, seed: kioskCfg.seed, targetMeter: kioskCfg.targetMeter });
  $('bpm').value = kioskCfg.bpm; $('minutes').value = kioskCfg.minutes; $('seed').value = kioskCfg.seed; $('meter').value = kioskCfg.targetMeter;
  $('meterOut').textContent = `Estimated meter: ${chart.estimatedMeter} (target ${chart.targetMeter}) - kiosk set ready`;
  document.body.classList.add('kiosk');
  try { await document.documentElement.requestFullscreen(); } catch { /* fullscreen needs a gesture on some browsers - the click qualifies */ }
  await start();
}
$('kioskBtn').onclick = enterKiosk;
if (kioskCfg.kiosk) {
  chart = generateSet({ bpm: kioskCfg.bpm, minutes: kioskCfg.minutes, seed: kioskCfg.seed, targetMeter: kioskCfg.targetMeter });
  $('meterOut').textContent = `Kiosk config loaded (est. meter ${chart.estimatedMeter}) - press START or use autoplay next visit`;
  if (kioskCfg.autoplay) enterKiosk();
}
$('offsetVal').textContent = offsetMs;
$('calBtn').onclick = async () => {
  if (!audioCtx) audioCtx = new AudioContext();
  await audioCtx.resume();
  const t0 = performance.now() + 600;
  calibrating = { clicks: Array.from({ length: CALIBRATION_CLICKS }, (_, i) => t0 + i * CALIBRATION_INTERVAL_MS), taps: [] };
  $('judgeNow').textContent = 'CALIBRATING - tap any lane on each click';
  calibrating.clicks.forEach((c, i) => setTimeout(() => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = i === CALIBRATION_CLICKS - 1 ? 1320 : 880;
    g.gain.value = 0.08; o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + 0.08);
  }, c - performance.now()));
  setTimeout(finishCalibration, CALIBRATION_CLICKS * CALIBRATION_INTERVAL_MS + 900);
};
function finishCalibration() {
  if (!calibrating) return;
  const { clicks, taps } = calibrating; calibrating = null;
  if (taps.length < 4) { $('judgeNow').textContent = 'CALIBRATION FAILED - too few taps, try again'; return; }
  const measured = measureOffsetMs(taps.slice(0, clicks.length), clicks.slice(0, taps.length));
  offsetMs = combineOffsets(measured, (audioCtx.outputLatency || 0) * 1000);
  localStorage.setItem('hyperbeat.offsetMs', String(offsetMs));
  $('offsetVal').textContent = offsetMs;
  $('judgeNow').textContent = `CALIBRATED: offset ${offsetMs}ms applied`;
}
addEventListener('keydown', e => {
  if (calibrating && (LANE_KEYS[e.code] !== undefined)) calibrating.taps.push(performance.now());
}, true);
updateHud(); draw();
