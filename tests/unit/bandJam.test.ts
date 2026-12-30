import { describe, expect, it } from 'vitest';
import { BandJam, DEEPER, LESSONS, LIGHT, instrumentTones, instruments, pinTune, readJam, stepMs, stepTones, type Lesson } from '../../src/core/lantern/bandJam';
import { Progress } from '../../src/core/progress';
import { PENTA, tuneMs } from '../../src/core/tune';

function answerOf(l: Lesson) {
  if (l.kind === 'pitch' || l.kind === 'tempo' || l.kind === 'name') return l.answer;
  throw new Error('not a Light lesson');
}

describe('band jam lessons (PANT-2833)', () => {
  it('walks Light, refusing wrong answers without moving, then opens free play', () => {
    const jam = new BandJam();
    expect(jam.stage).toBe('light');
    expect(jam.answer('low')).toBe(false);
    expect(jam.step).toBe(0);
    for (const l of LIGHT) {
      expect(jam.lesson).toEqual(l);
      expect(jam.answer(answerOf(l))).toBe(true);
    }
    expect(jam.free).toBe(true);
    expect(jam.stage).toBe('free');
    expect(jam.step).toBe(LIGHT.length);
  });

  it('echoes pins in order, keeping progress through a wrong pin', () => {
    const jam = new BandJam({ step: LIGHT.length, song: { melody: [], beats: [], voice: 'bell', tempo: 'slow' } as never });
    expect(jam.stage).toBe('deeper');
    expect(jam.shown.melody.slice(0, 4)).toEqual([0, 2, 4, 2]);
    expect(jam.pin(0)).toBe(true);
    expect(jam.pin(7)).toBe(false);
    expect(jam.echoed).toBe(1);
    for (const d of [2, 4, 2]) expect(jam.pin(d)).toBe(true);
    expect(jam.echoNext).toBe(4);
    for (const d of [4, 3, 2, 0, 0, 4, 7, 4]) expect(jam.pin(d)).toBe(true);
    expect(jam.lesson?.kind).toBe('layer');
  });

  it('lays a drum on each marked beat only, then plays freely and starts Deeper over', () => {
    const jam = new BandJam({ step: LESSONS.length - 1, song: readJam({ step: 1, song: {} })!.song });
    const layer = DEEPER[DEEPER.length - 1];
    if (layer.kind !== 'layer') throw new Error('expected the layer lesson');
    expect(jam.layBeat(1, 'drum')).toBe(false);
    expect(jam.layBeat(0, 'maracas')).toBe(false);
    expect(jam.layBeat(0, 'drum')).toBe(true);
    expect(jam.layBeat(0, 'drum')).toBe(false);
    expect(jam.shown.beats[0]).toBe('drum');
    expect(jam.beatsWanted).toEqual([2, 4, 6]);
    for (const b of [2, 4, 6]) jam.layBeat(b, 'drum');
    expect(jam.free).toBe(true);
    expect(jam.step).toBe(LIGHT.length);
    // The lesson never wrote into the free-play song.
    expect(jam.song.beats.every(b => b === null)).toBe(true);
  });

  it('keeps the free-play song apart from the lessons and toggles pins', () => {
    const jam = new BandJam();
    expect(jam.setNote(0, 3)).toBe(false);
    jam.free = true;
    expect(jam.setNote(0, 3)).toBe(true);
    expect(jam.setNote(8, 3)).toBe(false);
    expect(jam.setBeat(1, 'maracas')).toBe(true);
    expect(jam.shown.melody[0]).toBe(3);
    jam.free = false;
    expect(jam.shown.melody[0]).toBeNull();
    expect(jam.answer('low')).toBe(false);
    jam.free = true;
    jam.setNote(0, 3);
    expect(jam.song.melody[0]).toBeNull();
    jam.song.tempo = 'fast';
    jam.clear();
    expect(jam.song.beats[1]).toBeNull();
    expect(jam.song.tempo).toBe('fast');
  });
});

describe('band jam sound', () => {
  it('plays every pin on the pentatonic scale and every instrument softly', () => {
    for (const inst of instruments) {
      const lists = instrumentTones(inst, 4);
      expect(lists.length).toBeGreaterThan(0);
      for (const t of lists.flat().filter(t => t.freq > 0)) expect(t.vol ?? 1).toBeLessThanOrEqual(0.9);
    }
    expect(instrumentTones('bell', 2)[0][0].freq).toBe(PENTA[2]);
    expect(instrumentTones('flute', 7)[0][0].to).toBe(PENTA[7]);
    const calm = instrumentTones('kalimba', 0, true)[0][0].vol!;
    expect(calm).toBeLessThan(instrumentTones('kalimba', 0)[0][0].vol!);
    expect(stepMs('slow', true)).toBeGreaterThan(stepMs('slow'));
    expect(stepMs('fast')).toBeLessThan(stepMs('slow'));
  });

  it('sounds a step as its pin and beat, and a tune at its gap', () => {
    const song = { melody: [0, null, null, null, null, null, null, null], beats: ['drum', null, null, null, null, null, null, null], voice: 'xylophone', tempo: 'slow' } as const;
    expect(stepTones({ ...song, melody: [...song.melody], beats: [...song.beats] }, 0)).toHaveLength(3);
    expect(stepTones({ ...song, melody: [...song.melody], beats: [...song.beats] }, 1)).toHaveLength(0);
    expect(tuneMs(pinTune('bell', [0, 2, 4, 2], 400))).toBe(1600);
  });
});

describe('band jam save', () => {
  it('reads only bounded, known values', () => {
    expect(readJam(undefined)).toBeUndefined();
    expect(readJam({ step: 0, song: {} })).toBeUndefined();
    expect(readJam({ step: 99, song: { melody: [9, -1, 2.5, 3], beats: ['bongo', 'drum'], voice: 'tuba', tempo: 'fast' } })).toEqual({
      step: 0,
      song: { melody: [null, null, null, 3, null, null, null, null], beats: [null, 'drum', null, null, null, null, null, null], voice: 'xylophone', tempo: 'fast' },
    });
    expect(readJam({ step: 3 })?.step).toBe(3);
  });

  it('keeps a jam local to one child and clears it on reset', () => {
    let data = '';
    const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
    const p = new Progress(store);
    const jam = new BandJam();
    jam.free = true;
    jam.setNote(2, 5);
    p.setJam({ ...jam.save, step: 4 });
    const again = new Progress(store).child.jam!;
    expect(again.step).toBe(4);
    expect(again.song.melody[2]).toBe(5);
    p.selectChild(p.addChild('owl')!);
    expect(p.child.jam).toBeUndefined();
    p.setJam(jam.save);
    p.reset();
    expect(new Progress(store).child.jam).toBeUndefined();
  });
});
