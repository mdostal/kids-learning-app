import { describe, expect, it } from 'vitest';
import { PEAK_GAIN } from '../../src/core/sound';
import { PENTA, TOY_ROOT_SHIFT, noteFreq } from '../../src/core/tune';
import {
  BEAVER_COOLDOWN_MS, CALM_TOY_VOL, CROSSING_MS, CrossingWatch, RETRIGGER_MS, TOY_VOICES, VoiceBudget, foleyTones, toyFreq, toyNote, toyRun, voiceLimit, voiceMs,
} from '../../src/core/lantern/foleyToys';

/** Semitones above A4 of a frequency, as the nearest whole step. */
const semis = (f: number) => Math.round(12 * Math.log2(f / 440));

describe('pentatonic toys (PANT-2651)', () => {
  it('plays only C major pentatonic pitches, C5 up to E6, shifted by TOY_ROOT_SHIFT', () => {
    expect(PENTA).toHaveLength(8);
    const pitchClasses = new Set([0, 2, 4, 7, 9]); // C D E G A from C
    for (const f of PENTA) {
      const fromC = (((semis(f) - 3 - TOY_ROOT_SHIFT) % 12) + 12) % 12;
      expect(pitchClasses.has(fromC)).toBe(true);
    }
    expect(PENTA[0]).toBe(noteFreq(3 + TOY_ROOT_SHIFT));
    for (let i = 1; i < PENTA.length; i++) expect(PENTA[i]).toBeGreaterThan(PENTA[i - 1]);
  });

  it('never has two notes a semitone or a tritone apart', () => {
    for (const a of PENTA) {
      for (const b of PENTA) {
        const gap = Math.abs(semis(a) - semis(b)) % 12;
        expect(gap).not.toBe(1);
        expect(gap).not.toBe(11);
        expect(gap).not.toBe(6);
      }
    }
  });

  it('clamps degrees to the scale', () => {
    expect(toyFreq(-2)).toBe(PENTA[0]);
    expect(toyFreq(42)).toBe(PENTA[7]);
  });

  it('builds a marimba note: body, a 4x wooden tock and the foley under it', () => {
    const n = toyNote('marimba', 2, ['wood', 'snow']);
    expect(n.body).toEqual([{ freq: PENTA[2], ms: 260, wave: 'sine', vol: 0.5 }]);
    expect(n.partial[0].freq).toBeCloseTo(PENTA[2] * 4);
    expect(n.partial[0].ms).toBe(70);
    expect(n.foley).toHaveLength(2);
    expect(voiceMs('marimba')).toBe(260);
  });

  it('builds a celesta note with a 2x bell shimmer', () => {
    const n = toyNote('celesta', 0);
    expect(n.body[0].ms).toBe(520);
    expect(n.partial[0].freq).toBeCloseTo(PENTA[0] * 2);
    expect(n.foley).toEqual([]);
  });

  it('calm mode is softer and drops the marimba tock', () => {
    const calm = toyNote('marimba', 3, ['wood'], { calm: true });
    expect(calm.partial).toEqual([]);
    expect(calm.body[0].vol).toBeCloseTo(0.5 * CALM_TOY_VOL);
    expect(calm.foley[0].vol).toBeCloseTo(0.16 * CALM_TOY_VOL);
    expect(toyNote('celesta', 3, [], { calm: true }).partial).toHaveLength(1);
  });

  it('ticks icicles on Rich only', () => {
    expect(foleyTones(['ice'])).toHaveLength(1);
    expect(foleyTones(['ice'], { lite: true })).toEqual([]);
    expect(foleyTones(['wood', 'ice'], { lite: true })).toHaveLength(1);
  });

  it('plays a run with gaps between notes', () => {
    const run = toyRun('marimba', [7, 5, 4, 2, 0], 140);
    const notes = run.filter((t) => t.freq > 0);
    expect(notes.map((t) => t.freq)).toEqual([7, 5, 4, 2, 0].map((d) => PENTA[d]));
    expect(run.reduce((s, t) => s + t.ms, 0)).toBe(4 * 140 + 140);
  });

  it('stays under clipping with a full budget of voices', () => {
    const n = toyNote('marimba', 0, ['wood', 'snow']);
    const one = [...n.body, ...n.partial].reduce((s, t) => s + (t.vol ?? 1), 0);
    expect(TOY_VOICES.rich * PEAK_GAIN * one).toBeLessThan(1);
  });
});

describe('VoiceBudget', () => {
  const clock = () => {
    let t = 0;
    return { now: () => t, advance: (ms: number) => (t += ms) };
  };

  it('plays at most 15 notes for 20 taps in 1 s on one plank', () => {
    const c = clock();
    const b = new VoiceBudget(6, c.now);
    let played = 0;
    for (let i = 0; i < 20; i++) {
      if (b.tryStart('bridge/plank-1', 40)) played++;
      c.advance(50);
    }
    expect(played).toBeLessThanOrEqual(15);
    expect(played).toBeGreaterThan(0);
    expect(b.dropped).toBe(20 - played);
  });

  it('never rings more than the limit across 8 logs (Rich 6, Lite 4)', () => {
    for (const tier of ['rich', 'lite'] as const) {
      const c = clock();
      const b = new VoiceBudget(voiceLimit(tier), c.now);
      let peak = 0;
      for (let i = 0; i < 20; i++) {
        b.tryStart(`xylo/log-${i % 8}`, 260);
        peak = Math.max(peak, b.active);
        c.advance(25);
      }
      expect(peak).toBe(voiceLimit(tier));
      expect(b.dropped).toBeGreaterThan(0);
    }
  });

  it('frees voices as notes end, and allows a re-strike after RETRIGGER_MS', () => {
    const c = clock();
    const b = new VoiceBudget(1, c.now);
    expect(b.tryStart('a', 100)).toBe(true);
    expect(b.tryStart('b', 100)).toBe(false);
    c.advance(100);
    expect(b.active).toBe(0);
    expect(b.tryStart('a', 100)).toBe(true);
    c.advance(RETRIGGER_MS - 1);
    expect(b.tryStart('a', 10)).toBe(false);
  });

  it('calm mode allows 3 voices', () => {
    expect(voiceLimit('rich', true)).toBe(3);
    const b = new VoiceBudget(6, () => 0);
    b.setMax(voiceLimit('lite', true));
    expect(b.limit).toBe(3);
  });
});

describe('CrossingWatch (the clapping beaver)', () => {
  const walk = (w: CrossingWatch, order: number[], t0: number, gap: number): boolean[] => order.map((i, k) => w.step(i, t0 + k * gap));

  it('claps once the guide crosses every plank in one direction, either way', () => {
    expect(walk(new CrossingWatch(6), [0, 1, 2, 3, 4, 5], 0, 300)).toEqual([false, false, false, false, false, true]);
    expect(walk(new CrossingWatch(6), [5, 4, 3, 2, 1, 0], 0, 300).at(-1)).toBe(true);
  });

  it('does not clap for half a crossing, a turn back, or a crossing slower than 6 s', () => {
    expect(walk(new CrossingWatch(6), [0, 1, 2, 1, 2, 3, 4, 5], 0, 300).some(Boolean)).toBe(false);
    expect(walk(new CrossingWatch(6), [2, 3, 4, 5], 0, 300).some(Boolean)).toBe(false);
    expect(walk(new CrossingWatch(6), [0, 1, 2, 3, 4, 5], 0, CROSSING_MS / 4).some(Boolean)).toBe(false);
  });

  it('standing on a plank adds nothing, and the beaver rests 20 s between claps', () => {
    const w = new CrossingWatch(6);
    expect(walk(w, [0, 0, 1, 1, 2, 3, 4, 5], 0, 200).at(-1)).toBe(true);
    expect(walk(w, [5, 4, 3, 2, 1, 0], 2000, 200).some(Boolean)).toBe(false);
    expect(walk(w, [0, 1, 2, 3, 4, 5], BEAVER_COOLDOWN_MS + 2000, 200).at(-1)).toBe(true);
  });
});
