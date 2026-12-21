# Handoff - hyperbeat

## 2026-12-21 - P0 server crash fixed + real-browser E2E (loop cycle)

E2E in headless Chromium (agent-browser) found a release-blocking defect: any root URL with a query string (`/?autoplay=1...` — the documented kiosk boot URL) crashed `game/server.js` with EISDIR (empty rel -> readFile on the directory, uncaught, process death). Fixed minimally (query stripped before routing, directory reads -> 500, process never dies) with a failing-first regression suite `game/test/server.test.js` (kiosk URL serves 200, 404 keeps serving, traversal contained). Suite 30/30 via `node tools/verify.mjs game` (VERIFY OK). Committed + pushed to origin/main. Also synced 5 upstream doc commits (BUILDER-PROMPT.md/prompts.txt canonical builder prompt), committed the previously-pending verify.mjs Node>=22 parser fix, archived ~80 stale `.fleet-entry-*.md` relay notes to `archive/fleet-entries/` (untracked, preserved). Browser-verified live: generate (7370 arrows, meter 8/target 9), start, arrow input, FPS 60-120 headless, miss sweep + health decay, screenshot of playfield, kiosk `?autoplay=1&bpm=120&minutes=1&meter=5` serves + parses + starts via button (autoplay-without-gesture stays audio-suspended per documented autoplay policy; button tap unlocks it). Still blocked on Robert: P3/P4 (commercial/licensing), real-track BPM cross-check, engine submodule init; no Muse.ai project tab in Edge so multi-model debate not run.

## 2026-11-30 - Song mode: audio BPM detection + per-song charts (pi / deepseek-v4-pro)

Shipped v0.7.0 (roadmap P2, the ddc_onset lineage distilled): `game/bpmdetect.js` (dependency-free onset-envelope flux + mean-removed autocorrelation with tempo-prior scoring + parabolic refinement; `toMono` helper) wired into the game - load any audio file, tempo + length are detected on-device, BPM lands in the editable input (top-3 octave candidates listed for one-edit correction), a chart is generated for the track, and the song plays as set music (BufferSource at startAt). 9 new Node tests (synthetic click tracks 96/128/140, 87-not-doubled octave check, noise-vs-click confidence, short-signal degradation, envelope shapes, toMono) - suite 27/27. BPM input range widened to 60-200. No audio uploads anywhere (privacy note in DESIGN.md stands: on-device only).

## 2026-11-24 - Created (Muse / muse-wonder-1.0)

See README.md and docs/DESIGN.md. Game core in game/ with Node tests passing (including fresh-clone). Engines are gitlinks under engines/ - init on demand.
