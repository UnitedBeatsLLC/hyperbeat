# Handoff - hyperbeat

## 2026-11-30 - Song mode: audio BPM detection + per-song charts (pi / deepseek-v4-pro)

Shipped v0.7.0 (roadmap P2, the ddc_onset lineage distilled): `game/bpmdetect.js` (dependency-free onset-envelope flux + mean-removed autocorrelation with tempo-prior scoring + parabolic refinement; `toMono` helper) wired into the game - load any audio file, tempo + length are detected on-device, BPM lands in the editable input (top-3 octave candidates listed for one-edit correction), a chart is generated for the track, and the song plays as set music (BufferSource at startAt). 9 new Node tests (synthetic click tracks 96/128/140, 87-not-doubled octave check, noise-vs-click confidence, short-signal degradation, envelope shapes, toMono) - suite 27/27. BPM input range widened to 60-200. No audio uploads anywhere (privacy note in DESIGN.md stands: on-device only).

## 2026-11-24 - Created (Muse / muse-wonder-1.0)

See README.md and docs/DESIGN.md. Game core in game/ with Node tests passing (including fresh-clone). Engines are gitlinks under engines/ - init on demand.
