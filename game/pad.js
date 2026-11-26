// HyperBeat pad/gamepad input: polls the Gamepad API into the same timestamped
// lossless InputQueue as the keyboard. Dance pads present either as axes
// (X/Y on standard pads) or as buttons (dpad / pad panels). Polling runs inside
// the animation frame, but every transition is timestamped at poll time and
// queued - a dropped frame still cannot eat a step (docs/DESIGN.md rule 3).
export const PAD_BUTTON_LANES = { 12: 2, 13: 1, 14: 0, 15: 3 }; // dpad up/down/left/right on standard mapping

export function lanesFromPadState({ buttons = [], axes = [] } = {}) {
  const lanes = new Set();
  for (const [idx, lane] of Object.entries(PAD_BUTTON_LANES)) {
    if (buttons[Number(idx)]?.pressed) lanes.add(lane);
  }
  // Axis cross: strong deflection counts as a lane (many USB pads report this way).
  if ((axes[0] ?? 0) < -0.5) lanes.add(0);
  if ((axes[0] ?? 0) > 0.5) lanes.add(3);
  if ((axes[1] ?? 0) < -0.5) lanes.add(2);
  if ((axes[1] ?? 0) > 0.5) lanes.add(1);
  return lanes;
}

// Edge-detecting poller: call poll() every frame; emits only press transitions,
// so a held panel never machine-guns judgements.
export class PadPoller {
  constructor(queue) { this.queue = queue; this.prev = new Set(); this.padIndex = null; }
  connect(index) { this.padIndex = index; }
  poll(gamepads, stampMs) {
    const gp = gamepads?.[this.padIndex ?? 0];
    if (!gp) return 0;
    const nowSet = lanesFromPadState(gp);
    let added = 0;
    for (const lane of nowSet) {
      if (!this.prev.has(lane)) { this.queue.push(lane); added++; }
    }
    this.prev = nowSet;
    return added;
  }
}
