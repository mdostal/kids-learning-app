import { describe, expect, it } from 'vitest';
import { Hold, QUIET_MS, SOUND_OFF_MS } from '../../src/core/listen';
import { BIG_SHARE, cueAnswers, cueForm, cueOption, CUE_TIMING, goneAt, HOVER_AT, lightAlong, MOST_ANSWERS, presence, SHORTEST_MS, YOUR_TURN, type CueBox } from '../../src/core/listenCue';
import { Tones } from '../../src/core/sound';

const AREA: CueBox = { x: 590, y: 512, w: 1092, h: 570 };

describe('the listening cue: a design round behind a switch only the tools can set', () => {
  it('is off on a child\'s device, whatever the address or the page says', () => {
    expect(cueOption(false, 'a', '?cue=b')).toBeNull();
    expect(cueOption(false, undefined, '?cue=c')).toBeNull();
  });

  it('a tool\'s browser picks an option by the page global, or by ?cue= in the address', () => {
    expect(cueOption(true, undefined, '')).toBeNull();
    expect(cueOption(true, 'b', '')).toBe('b');
    expect(cueOption(true, undefined, '?look=classic&cue=c')).toBe('c');
    expect(cueOption(true, 'a2', '?cue=c')).toBe('a2');
    expect(cueOption(true, 'z', '')).toBeNull();
    expect(cueOption(true, undefined, '?cue=on')).toBeNull();
  });

  it('the opening gets the full form, a question and a wrong try the short one, and a card\'s word only the guide', () => {
    expect(cueForm('opening', 6000)).toBe('full');
    expect(cueForm('opening', 300)).toBe('full');
    expect(cueForm('ask', 1800)).toBe('short');
    expect(cueForm('wrong', 3000)).toBe('short');
    expect(cueForm('other', 3000)).toBe('guide');
  });

  it('a wait too short to be seen never changes the answers: it would be a flash', () => {
    expect(cueForm('ask', SHORTEST_MS - 1)).toBe('guide');
    expect(cueForm('wrong', QUIET_MS)).toBe('guide');
    // The one second with the sound off is long enough to be shown.
    expect(cueForm('ask', SOUND_OFF_MS)).toBe('short');
  });

  it('nothing in any form comes and goes faster than three times a second', () => {
    for (const t of Object.values(CUE_TIMING)) expect(t.inMs + t.outMs + SHORTEST_MS).toBeGreaterThan(1000 / 3);
    for (const t of Object.values(CUE_TIMING)) expect(Math.min(t.inMs, t.outMs)).toBeGreaterThanOrEqual(1000 / 6);
  });

  it('"your turn" is its own sound: not the tap, the door, the sparkle or the finish', () => {
    const tune = (t: readonly { freq: number }[]) => t.map((n) => n.freq).join(',');
    for (const form of ['full', 'short'] as const) {
      for (const other of [Tones.tap, Tones.door, Tones.sparkle, Tones.allDone, Tones.oops]) expect(tune(YOUR_TURN[form])).not.toBe(tune(other));
      // It rises, and it is soft.
      const notes = YOUR_TURN[form];
      for (let i = 1; i < notes.length; i++) expect(notes[i]!.freq).toBeGreaterThan(notes[i - 1]!.freq);
      for (const n of notes) expect(n.vol ?? 1).toBeLessThanOrEqual(0.6);
      expect(notes.reduce((s, n) => s + n.ms, 0)).toBeLessThanOrEqual(400);
    }
  });
});

describe('the listening cue: coming in and leaving', () => {
  const t = CUE_TIMING.full;

  it('each answer comes in after the one before it, and is fully there in the end', () => {
    expect(presence(0, 0, t, 0, null)).toBe(0);
    expect(presence(t.inMs / 2, 0, t, 0, null)).toBeCloseTo(0.5);
    expect(presence(t.inMs / 2, 1, t, 0, null)).toBeLessThan(0.5);
    expect(presence(t.inMs + 3 * t.stagger, 3, t, 0, null)).toBe(1);
  });

  it('leaves completely: every answer is at 0 by goneAt, and stays there', () => {
    const outAt = 5000;
    for (let i = 0; i < 6; i++) {
      expect(presence(outAt, i, t, 0, outAt)).toBe(1);
      expect(presence(goneAt(outAt, 6, t), i, t, 0, outAt)).toBe(0);
      expect(presence(outAt + 60_000, i, t, 0, outAt)).toBe(0);
    }
  });

  it('a cue told to leave before it was fully in goes from where it was, never up first', () => {
    const outAt = t.inMs / 2;
    expect(presence(outAt, 0, t, 0, outAt)).toBeCloseTo(0.5);
    let last = 1;
    for (let now = outAt; now <= outAt + t.outMs; now += 20) {
      const k = presence(now, 0, t, 0, outAt);
      expect(k).toBeLessThanOrEqual(last);
      last = k;
    }
    expect(last).toBe(0);
  });

  it('Calm has no stagger: everything fades together', () => {
    expect(CUE_TIMING.calm.stagger).toBe(0);
    expect(presence(100, 5, CUE_TIMING.calm, 0, null)).toBe(presence(100, 0, CUE_TIMING.calm, 0, null));
  });
});

describe('the listening cue: the light of option c', () => {
  it('follows what has been said of what is expected, and keeps the last stretch for the moment taps open', () => {
    expect(lightAlong(0, 6000)).toBe(0);
    expect(lightAlong(3000, 3000)).toBeCloseTo(HOVER_AT / 2);
    expect(lightAlong(6000, 0)).toBe(HOVER_AT);
    // A wait that runs long: it hovers, it does not arrive.
    expect(lightAlong(20_000, 0)).toBe(HOVER_AT);
    expect(HOVER_AT).toBeLessThan(1);
  });

  it('a wait knows about how much longer it lasts', () => {
    // Nothing said yet (the sound is off): to the end of the quiet second.
    const quiet = new Hold(0, { capMs: 6000, quietMs: SOUND_OFF_MS });
    expect(quiet.expectedLeftMs(0)).toBe(SOUND_OFF_MS);
    expect(quiet.expectedLeftMs(400)).toBe(SOUND_OFF_MS - 400);
    // A line being said: to the end of the lines, without the margin a silent voice is given.
    const said = new Hold(0, { capMs: 4500 });
    said.began(0, 3000, 3000);
    expect(said.expectedLeftMs(0)).toBe(3000);
    expect(said.expectedLeftMs(2000)).toBe(1000);
    expect(said.expectedLeftMs(9000)).toBe(0);
    // The growth after a hasty wrong tap counts too.
    const grown = new Hold(0, { capMs: 6000, floorMs: 4000, fixedCap: true });
    expect(grown.expectedLeftMs(0)).toBeGreaterThanOrEqual(4000);
  });
});

describe('the listening cue: which things are the answers', () => {
  const box = (x: number, y: number, w = 190, h = 190): CueBox => ({ x, y, w, h });

  it('everything that takes a tap, in reading order', () => {
    const got = cueAnswers([box(900, 500), box(500, 500), box(700, 500), box(600, 300)], AREA);
    expect(got.map((b) => b.x)).toEqual([600, 500, 700, 900]);
    expect(got.every((b) => !b.big)).toBe(true);
  });

  it('a card and the zone over it are one answer', () => {
    const got = cueAnswers([box(500, 500, 180, 200), box(500, 500, 200, 220), box(800, 500)], AREA);
    expect(got).toHaveLength(2);
    expect(got[0]).toMatchObject({ x: 500, y: 500, w: 200, h: 220 });
  });

  it('what lies outside the play area is not an answer, and an answer is kept inside it', () => {
    expect(cueAnswers([box(120, 178, 77, 94)], AREA)).toEqual([{ ...AREA, big: true }]);
    const [edge] = cueAnswers([box(1100, 500, 200, 200)], AREA);
    expect(edge!.x + edge!.w / 2).toBeLessThanOrEqual(AREA.x + AREA.w / 2);
  });

  it('a page to draw on is framed, not covered; so is a game with no answers to find, or too many', () => {
    const [page] = cueAnswers([box(590, 500, 1000, 520)], AREA);
    expect(page!.big).toBe(true);
    expect(1000 * 520).toBeGreaterThan(AREA.w * AREA.h * BIG_SHARE);
    expect(cueAnswers([], AREA)).toEqual([{ ...AREA, big: true }]);
    const many = Array.from({ length: MOST_ANSWERS + 1 }, (_, i) => box(80 + i * 40, 300 + (i % 4) * 100, 30, 30));
    expect(cueAnswers(many, AREA)).toEqual([{ ...AREA, big: true }]);
  });
});
