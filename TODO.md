# hyperbeat - TODO

- [x] P1: pad/gamepad input + latency calibration (v0.2.0, v0.3.0)
- [x] P2: generator v2 target-meter (v0.4.0) + audio-BPM per-song charts (v0.7.0, `game/bpmdetect.js`)
- [x] P0 (found + fixed 2026-12-21): static server crashed (EISDIR, process death) on any root URL with a query string — i.e. the documented kiosk boot URL `?autoplay=1&...`. Fixed: query stripped before routing, directory reads return 500, never crash. Regression suite `game/test/server.test.js` (4 tests: kiosk URL serves, 404 stays up, traversal contained). Suite now 30/30.
- [ ] P3: engine export profiles (ITGmania/SM5 themes)
- [ ] P4: gym deployment profile with `engines/fcdm` calibration (Robert-confirm: commercial/gym licensing)
- [ ] Cross-check detection against real psytrance tracks (dev-only; no charts ship with audio) and vs `engines/ddc_onset` research when that engine is initialized
- [ ] Init heavy engines locally only when working in them (`git submodule update --init engines/<name>`)
- [x] Docs: sync BUILDER-PROMPT.md + prompts.txt Always-Show text to Dec 18 One-UI-by-Default ruling (22:41)
