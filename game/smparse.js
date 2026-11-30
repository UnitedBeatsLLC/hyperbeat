// HyperBeat .sm reader: parses StepMania simfiles (the subset HyperBeat
// exports) back into beat/lane notes so exports can be round-trip validated -
// if StepMania/ITGmania will read it, this reader must agree with it.
// Handles: #TITLE, #BPMS (first entry), #NOTES dance-single block, measures
// split on commas, rows of 4 columns (Left Down Up Right).
export function parseSM(text) {
  const title = (String(text).match(/#TITLE:([^;]*);/) || [])[1] || '';
  const bpmM = String(text).match(/#BPMS:0\.000=([0-9.]+)/);
  const bpm = bpmM ? parseFloat(bpmM[1]) : 0;
  const notesMatch = String(text).match(/#NOTES:\s*dance-single:[\s\S]*?:\s*[^:]*:\s*[^:]*:\s*[^:]*:\s*([\s\S]*?);/);
  if (!notesMatch) return { title, bpm, notes: [] };
  const measures = notesMatch[1].split(',');
  const notes = [];
  measures.forEach((measureText, m) => {
    const rows = measureText.trim().split(/\r?\n/).map(r => r.trim()).filter(Boolean);
    rows.forEach((row, r) => {
      const beat = m * 4 + (r / rows.length) * 4;
      for (let lane = 0; lane < 4; lane++) {
        if (row[lane] === '1' || row[lane] === '2' || row[lane] === '4') {
          notes.push({ beat: Math.round(beat * 2) / 2, lane });
        }
      }
    });
  });
  notes.sort((a, b) => a.beat - b.beat || a.lane - b.lane);
  return { title, bpm, notes };
}

// Canonical note key list for equality checks (beat quantized to the 8th grid,
// which is the finest grid HyperBeat generates or exports).
export function noteKeys(notes) {
  return notes.map(n => `${Math.round(n.beat * 2) / 2}:${n.lane}`).sort();
}

export function roundTrips(chart, smText) {
  const back = parseSM(smText);
  const a = noteKeys(chart.notes);
  const b = noteKeys(back.notes);
  return { ok: a.length === b.length && a.every((k, i) => k === b[i]), expected: a.length, got: b.length, bpm: back.bpm, title: back.title };
}
