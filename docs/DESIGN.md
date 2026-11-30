# HyperBeat — Design v0.1.0

Authoritative design (United Beats LLC). Status: v0.1.0 web core built and tested.

## What it is

A fitness dance game for long psytrance sets: StepMania/ITG-shaped 4-panel arrows, tuned for an hour of continuous movement at the gym or at home — Planet Fitness dance-machine energy (see `engines/planet_fitness_stepmaniax_agent`, `engines/fcdm`).

## Non-negotiables

1. **Simfile generation first.** The generator (`game/simgen.js`) is the heart: seeded/deterministic, phase-structured (intro 25% → build 50% → peak 85%+offbeats → break 35%, four arcs per hour), beat-locked, mostly singles with peak-only jumps, no 3-in-a-row lane repeats. Exports `.sm` (dance-single) playable in `engines/stepmania`/`engines/itgmania`. Quality bar for generation research: `engines/ddc`, `engines/ddc_onset` (onset/chart generation), `engines/ffr-difficulty-model` (difficulty calibration).
2. **Smoothness is measured.** 200 Hz fixed-timestep sim decoupled from rendering; live FPS readout in the UI; target is a stable high-refresh experience (100 fps-class on capable displays), never judder from generation or GC pauses (chart is fully generated up front).
3. **Never pad fault.** Three-part rule: (a) every input is timestamped on arrival into a lossless ordered queue — the sim, not the frame, consumes it; (b) per-lane there is no lockout beyond the judgement itself, so legitimate fast repeats register; (c) taps with no note in window are *free* (recorded, never punished, never converted into a fault on the next note). Ghost/miss attribution bugs are release-blocking defects, tested in `game/test/engine.test.js`.
4. **Mindless by design.** Beat grid only, generous windows (45/90/160/240 ms), health that forgives. This is cardio, not an exam — contrast MasterBeat's strict EX windows.

## Inspiration, honestly labeled

SM5.2 and NotITG (modchart culture, Simply-Love lineage in `engines/Simply-Love-SM5`) are *design inspiration*: visual flair and mod readability ideas. As of 2026-11-24 neither has a public engine repo we can submodule (verified by search); if that changes, they join `engines/` as gitlinks and this doc gets a version bump. No NotITG/SM5.2 code or assets ship here.

## Roadmap

P1: pad/gamepad input mapping + latency calibration wizard; P2: generator v2 (BPM detection from audio via ddc_onset, per-song generation instead of set-tempo); P3: engine export profiles (ITGmania/SM5 themes); P4: gym deployment profile with `engines/fcdm` calibration. Robert-confirm: commercial/gym licensing.

## Generator v2 (0.4.0)

Difficulty is estimated FFR-style (overall NPS blended with peak 10s NPS, squashed 1-15) and generation accepts a target meter that scales phase densities (offbeats unlock beyond peak at high targets). The estimate is a transparent formula proxy informed by the upstream models mirrored in engines/ - it is not those models, and the UI labels it 'estimated'.


## Gym/kiosk profile (0.6.0)

Boot a gym machine with `game/?autoplay=1&bpm=140&minutes=60&meter=9` - it generates and starts fullscreen with no clicking (autoplay policies may still require one tap for audio; the KIOSK MODE button is that tap). Every set ends with a session summary (active minutes, hit/miss accuracy, score, best combo, and a clearly-labeled kcal estimate). Pair with engines/fcdm hardware calibration for pad deployments.

