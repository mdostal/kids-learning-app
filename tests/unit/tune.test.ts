import { describe, expect, it } from 'vitest';
import {
  BARS, BREATH_COUNTS, SCALE, SOUND_IDS, SOUND_THINGS, TEMPO, barNote, barTune, beatTimes, matchRhythm, noteFreq, rhythmTune, soundShape, tuneMs,
} from '../../src/core/tune';

describe('tune engine', () => {
  it('builds a C major scale from C5 to C6', () => {
    expect(noteFreq(0)).toBe(440);
    expect(BARS).toBe(8);
    expect(SCALE[0]).toBeCloseTo(523.25, 1);
    expect(SCALE[7]).toBeCloseTo(1046.5, 1);
    for (let i = 1; i < BARS; i++) expect(SCALE[i]).toBeGreaterThan(SCALE[i - 1]);
  });

  it('plays one bar note per bar, clamped to the xylophone', () => {
    expect(barNote(-3)[0].freq).toBe(SCALE[0]);
    expect(barNote(99)[0].freq).toBe(SCALE[7]);
    expect(barTune([0, 2, 4]).filter((t) => t.freq > 0)).toHaveLength(3);
  });

  it('times rhythms by short and long beats', () => {
    expect(beatTimes([1, 1, 2, 1], 700)).toEqual([0, 700, 1400, 2800]);
    expect(tuneMs(rhythmTune([1, 2], 700))).toBe(700 * 3);
  });

  it('matches taps by the gaps between them, within the window', () => {
    const { beatMs, windowMs } = TEMPO.normal;
    expect(matchRhythm([5000, 5700, 6400], [1, 1, 1], beatMs, windowMs)).toBe(true);
    expect(matchRhythm([0, 900, 1500], [1, 1, 1], beatMs, windowMs)).toBe(true);
    expect(matchRhythm([0, 300, 1000], [1, 1, 1], beatMs, windowMs)).toBe(false);
    expect(matchRhythm([0, 700], [1, 1, 1], beatMs, windowMs)).toBe(false);
    expect(matchRhythm([0, 1400, 2100], [2, 1, 1], beatMs, windowMs)).toBe(true);
    expect(matchRhythm([0, 700, 1400], [2, 1, 1], beatMs, windowMs)).toBe(false);
  });

  it('slow tempo is slower and more forgiving', () => {
    expect(TEMPO.slow.beatMs).toBeGreaterThan(TEMPO.normal.beatMs);
    expect(TEMPO.slow.windowMs).toBeGreaterThan(TEMPO.normal.windowMs);
  });

  it('every sound thing is short, has a caption and a drawable shape', () => {
    expect(SOUND_IDS.length).toBeGreaterThanOrEqual(8);
    for (const id of SOUND_IDS) {
      const thing = SOUND_THINGS[id];
      expect(thing.caption.length).toBeGreaterThan(0);
      expect(tuneMs(thing.tones)).toBeLessThan(1500);
      const shape = soundShape(thing.tones);
      expect(shape.length).toBeGreaterThan(0);
      for (const seg of shape) {
        for (const v of [seg.from, seg.to, seg.start, seg.end]) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('offers 3, 5 or 10 breaths', () => {
    expect([...BREATH_COUNTS]).toEqual([3, 5, 10]);
  });
});
