# HyperBeat — Fitness Dance Game

**Owner:** United Beats LLC · **Repo:** `UnitedBeatsLLC/hyperbeat` · **Version:** see [VERSION.md](VERSION.md)

HyperBeat is the fitness dance game: plug in a pad (or keyboard), generate an hour-long psytrance arrow set, and just move. Good mindless arrows, buttery smooth, and the pad never lies to you.

## The three rules (docs/DESIGN.md)

1. **Simfile generation is the product.** `game/simgen.js` builds a full set (60 min @ 140 BPM by default) with intro/build/peak/break phases, seeded and deterministic, and exports real StepMania `.sm` files for the engines below.
2. **100 fps-class smoothness.** Fixed-timestep 200 Hz simulation, rendering decoupled; the UI shows live FPS so smoothness is proven, not claimed.
3. **Never, ever pad fault.** Inputs are timestamped into a lossless queue the moment they arrive and consumed in order by the simulation. A busy frame cannot eat a hit, fast repeats register, and stray taps are free — no ghost faults, no dropped steps.

## Play

```bash
node game/server.js   # http://localhost:4175
```

Arrows or WASD. Generate a set (BPM/minutes/seed), download the `.sm`, or play it right in the browser. **Song mode:** load any audio file — its tempo is detected on-device (onset-envelope + autocorrelation, `game/bpmdetect.js`), the BPM/length fields fill in, a chart is generated for the track, and the song plays as the set's music. The detected BPM is editable (candidates listed) in case the octave guesses wrong.

## Engines (submodules under `engines/`, init on demand)

fcdm (fitness dance machine) · planet_fitness_stepmaniax_agent · stepmania · itgmania · Simply-Love-SM5 (SM5 line; SM5.2 + NotITG are design/modchart inspiration — no public engine repo exists for either as of 2026-11-24, recorded in `docs/DESIGN.md`) · arrowvortex (chart editor) · ddc + ddc_onset (auto chart generation research) · ffr-difficulty-model.

HyperBeat is a submodule of `unitedbeats` and of `robertpelloni/workspace`. Sibling: `masterbeat` (piano BMS), `dance` (camera TV multiplayer).
