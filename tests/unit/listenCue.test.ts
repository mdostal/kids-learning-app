import { describe, expect, it } from 'vitest';
import { Hold, QUIET_MS, SOUND_OFF_MS, type HoldKind } from '../../src/core/listen';
import {
  answersIn,
  BIG_SHARE,
  biggerForm,
  cueAnswers,
  notKeptFree,
  curtainOver,
  ROD_ABOVE,
  ROD_PAST,
  cueForm,
  cueTiming,
  CUE_DATA,
  CUE_SURFACE,
  CUE_TIMING,
  GAP_MS,
  goneAt,
  grownForm,
  MOST_ANSWERS,
  NOT_AN_ANSWER,
  presence,
  QUICK_MS,
  RING_EVERY_MS,
  SHORTEST_MS,
  UPGRADE_MS,
  WRONG_DELAY_MS,
  YOUR_TURN,
  type CueBox,
} from '../../src/core/listenCue';
import { PEAK_GAIN, Tones } from '../../src/core/sound';
import { isNotAnAnswer, notAnAnswer, playSurface, surfaceOf } from '../../src/scenes/activities/cueMarks';

const AREA: CueBox = { x: 590, y: 512, w: 1092, h: 570 };

describe('the listening cue: which form a wait gets', () => {
  it('the opening gets the full form, a question and a wrong try the short one, and a card\'s word only the guide', () => {
    expect(cueForm('opening', 6000)).toBe('full');
    expect(cueForm('ask', 1800)).toBe('short');
    expect(cueForm('wrong', 3000)).toBe('short');
    expect(cueForm('other', 3000)).toBe('guide');
  });

  it('a hint too short to be seen never changes the answers: it would be a flash', () => {
    expect(cueForm('wrong', SHORTEST_MS - 1)).toBe('guide');
    expect(cueForm('wrong', QUIET_MS)).toBe('guide');
  });

  it('a round\'s question always shows on the answers, however short the word asked is: the same cue every round', () => {
    expect(cueForm('ask', SHORTEST_MS - 1)).toBe('short');
    expect(cueForm('ask', 0)).toBe('short');
  });

  it('the sound off: the one second is long enough to be shown, in the short form, at an opening too', () => {
    expect(cueForm('ask', SOUND_OFF_MS)).toBe('short');
    expect(cueForm('opening', SOUND_OFF_MS)).toBe('short');
    expect(SOUND_OFF_MS).toBeLessThan(QUICK_MS);
    // And an opening is never left to the guide alone, however short it looks when it begins.
    expect(cueForm('opening', 100)).toBe('short');
  });

  it('a cue that is up only ever grows', () => {
    expect(biggerForm('full', 'short')).toBe('full');
    expect(biggerForm('short', 'full')).toBe('full');
    expect(biggerForm('guide', 'short')).toBe('short');
    expect(biggerForm('short', 'guide')).toBe('short');
  });

  it('a wait that turns out long grows: a card\'s word with more to come, an opening whose first line began late', () => {
    expect(grownForm('guide', 'other', UPGRADE_MS + 1, 2000)).toBe('short');
    expect(grownForm('guide', 'other', UPGRADE_MS - 200, 2000)).toBe('guide');
    expect(grownForm('short', 'opening', 700, 4000)).toBe('full');
    // The one second with the sound off stays short to its end.
    for (let at = 0; at <= SOUND_OFF_MS; at += 100) expect(grownForm('short', 'opening', at, SOUND_OFF_MS - at)).toBe('short');
    // A question or a hint is never the full show.
    for (const kind of ['ask', 'wrong', 'other'] as HoldKind[]) expect(grownForm('short', kind, 3000, 5000)).toBe('short');
  });

  it('nothing grows for a last moment: that would be a flash', () => {
    expect(grownForm('guide', 'other', 5000, SHORTEST_MS)).toBe('guide');
    expect(grownForm('short', 'opening', 5000, SHORTEST_MS)).toBe('short');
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

describe('the listening cue: timings', () => {
  it('the opening is slower than a question, and each has its own timing', () => {
    expect(cueTiming('full', false)).toBe(CUE_TIMING.full);
    expect(cueTiming('short', false)).toBe(CUE_TIMING.short);
    expect(cueTiming('guide', false)).toBe(CUE_TIMING.short);
    expect(CUE_TIMING.full.inMs).toBeGreaterThan(CUE_TIMING.short.inMs);
    expect(CUE_TIMING.full.stagger).toBeGreaterThan(CUE_TIMING.short.stagger);
  });

  it('Calm, or reduced motion: one timing for every form, with no stagger, and a longer glow', () => {
    for (const form of ['full', 'short', 'guide'] as const) expect(cueTiming(form, true)).toBe(CUE_TIMING.calm);
    expect(CUE_TIMING.calm.stagger).toBe(0);
    expect(presence(100, 5, CUE_TIMING.calm, 0, null)).toBe(presence(100, 0, CUE_TIMING.calm, 0, null));
    expect(CUE_TIMING.calm.popMs).toBeGreaterThan(CUE_TIMING.full.popMs);
  });

  it('nothing in any form comes and goes faster than three times a second', () => {
    const third = 1000 / 3;
    // No part comes in or leaves in a blink.
    for (const t of Object.values(CUE_TIMING)) expect(Math.min(t.inMs, t.outMs)).toBeGreaterThanOrEqual(1000 / 6);
    // The answers' part: from one way in to the next is the way in, the way out, and at least the gap.
    expect(GAP_MS).toBeGreaterThan(third);
    for (const lastOut of [0, 100, 5000]) expect(answersIn(lastOut, 0, lastOut) - lastOut).toBeGreaterThanOrEqual(GAP_MS);
    expect(answersIn(9000, 0, 100)).toBe(9000);
    expect(answersIn(9000, WRONG_DELAY_MS, null)).toBe(9000 + WRONG_DELAY_MS);
    // A wait has to be expected to last this long before the answers change at all.
    expect(SHORTEST_MS).toBeGreaterThan(third);
    // The rings of sound, and the ring a tap that waits gets.
    expect(RING_EVERY_MS).toBeGreaterThan(third);
    // The pop that says "your turn" is one move, not a blink.
    for (const t of Object.values(CUE_TIMING)) expect(t.popMs).toBeGreaterThanOrEqual(third);
  });

  it('after a wrong try the curtains wait for the "no" to be seen', () => {
    expect(WRONG_DELAY_MS).toBeGreaterThanOrEqual(200);
    expect(WRONG_DELAY_MS).toBeLessThan(SHORTEST_MS);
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
    expect(YOUR_TURN.short.length).toBeLessThan(YOUR_TURN.full.length);
  });
});

describe('the listening cue: the review page plays the same "your turn"', () => {
  it('tools/listen-cue/round.json carries the notes the game plays, and the tone player\'s loudness', async () => {
    const { readFileSync } = await import('node:fs');
    const round = JSON.parse(readFileSync('tools/listen-cue/round.json', 'utf8')) as { yourTurn: unknown; peakGain: number };
    expect(round.yourTurn).toEqual(YOUR_TURN);
    expect(round.peakGain).toBe(PEAK_GAIN);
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
    for (const timing of Object.values(CUE_TIMING))
      for (let i = 0; i < 6; i++) {
        expect(presence(outAt, i, timing, 0, outAt)).toBe(1);
        expect(presence(goneAt(outAt, 6, timing), i, timing, 0, outAt)).toBe(0);
        expect(presence(outAt + 60_000, i, timing, 0, outAt)).toBe(0);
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

  it('a page to draw on is a surface: one curtain over the whole of it, in its own box', () => {
    const [page] = cueAnswers([box(590, 500, 1000, 520)], AREA);
    expect(page).toEqual({ x: 590, y: 500, w: 1000, h: 520, big: true });
    expect(1000 * 520).toBeGreaterThan(AREA.w * AREA.h * BIG_SHARE);
  });

  it('what lies on a surface is under its curtain and gets none of its own; what lies beside it gets one', () => {
    const got = cueAnswers([box(660, 520, 760, 460), box(500, 500, 60, 60), box(800, 600, 60, 60), box(140, 400, 110, 90)], AREA);
    expect(got).toEqual([
      { x: 660, y: 520, w: 760, h: 460, big: true },
      { x: 140, y: 400, w: 110, h: 90, big: false },
    ]);
  });

  it('a surface the view names is a surface whatever its size, and takes the place of a found one that is the same thing', () => {
    const named = box(640, 520, 420, 420);
    expect(cueAnswers([], AREA, named)).toEqual([{ ...named, big: true }]);
    expect(cueAnswers([box(640, 520, 80, 80), box(200, 400, 100, 100)], AREA, named)).toEqual([
      { ...named, big: true },
      { x: 200, y: 400, w: 100, h: 100, big: false },
    ]);
    const page = box(590, 500, 1000, 520);
    expect(cueAnswers([page], AREA, { ...page, w: 990 })).toEqual([{ ...page, w: 990, big: true }]);
  });

  it('a view\'s own button in the bar row is an answer too, when the panel is where answers may lie', () => {
    const panel: CueBox = { x: 590, y: 460, w: 1092, h: 672 };
    const button = box(980, 185, 80, 80);
    expect(cueAnswers([button], AREA)).toEqual([{ ...AREA, big: true }]);
    expect(cueAnswers([button, box(500, 500)], AREA, null, panel)).toEqual([
      { ...button, big: false },
      { x: 500, y: 500, w: 190, h: 190, big: false },
    ]);
  });

  it('a game with no answers to find and no surface named, or with too many: the play area is the surface', () => {
    expect(cueAnswers([], AREA)).toEqual([{ ...AREA, big: true }]);
    const many = Array.from({ length: MOST_ANSWERS + 1 }, (_, i) => box(80 + i * 40, 300 + (i % 4) * 100, 30, 30));
    expect(cueAnswers(many, AREA)).toEqual([{ ...AREA, big: true }]);
  });
});

describe('the listening cue: what a view tells it', () => {
  /** The least of a game object: Phaser's setData and the data manager it makes. */
  const thing = () => {
    const store = new Map<string, unknown>();
    const t: { data: { get(k: string): unknown } | null; setData(k: string, v: unknown): unknown } = {
      data: null,
      setData(k, v) {
        t.data ??= { get: (key) => store.get(key) };
        store.set(k, v);
        return t;
      },
    };
    return t;
  };

  it('a thing is an answer until the view says it is not', () => {
    const picture = thing();
    expect(isNotAnAnswer(picture)).toBe(false);
    expect(notAnAnswer(picture)).toBe(picture);
    expect(isNotAnAnswer(picture)).toBe(true);
    expect(picture.data!.get(CUE_DATA)).toBe(NOT_AN_ANSWER);
    // A thing that carries other data is still an answer.
    const other = thing();
    other.setData('letter', 'B');
    expect(isNotAnAnswer(other)).toBe(false);
  });

  it('a view names the surface it is played on, and the next game starts without one', () => {
    const store = new Map<string, unknown>();
    const scene = { data: { set: (k: string, v: unknown) => store.set(k, v), get: (k: string) => store.get(k) } };
    expect(surfaceOf(scene)).toBeNull();
    playSurface(scene, { x: 640, y: 520, w: 420, h: 420 });
    expect(store.get(CUE_SURFACE)).toEqual({ x: 640, y: 520, w: 420, h: 420 });
    expect(surfaceOf(scene)).toEqual({ x: 640, y: 520, w: 420, h: 420 });
    playSurface(scene, null);
    expect(surfaceOf(scene)).toBeNull();
    // A box with no size is no surface.
    playSurface(scene, { x: 0, y: 0, w: 0, h: 0 });
    expect(surfaceOf(scene)).toBeNull();
  });
});

describe('the listening cue: a curtain keeps off the bar', () => {
  const guide = { x: 120, y: 178, w: 77, h: 94 };
  const play = { x: 430, y: 178, w: 80, h: 80 };
  const help = { x: 916, y: 88, w: 72, h: 72 };
  /** What the curtain covers on the screen, rod and knobs with it. */
  const seen = (c: { x: number; top: number; w: number; h: number }): { l: number; r: number; t: number; b: number } => ({ l: c.x - c.w / 2 - ROD_PAST, r: c.x + c.w / 2 + ROD_PAST, t: c.top - ROD_ABOVE, b: c.top + 4 + c.h });
  const apart = (c: ReturnType<typeof seen>, k: typeof guide): boolean => c.r <= k.x - k.w / 2 || c.l >= k.x + k.w / 2 || c.b <= k.y - k.h / 2 || c.t >= k.y + k.h / 2;

  it('with nothing near, an answer\'s curtain hangs a little past it on every side', () => {
    const c = curtainOver({ x: 600, y: 500, w: 100, h: 100, big: false }, [guide, play, help]);
    expect(c).toEqual({ x: 600, top: 444, w: 120, h: 120 });
  });

  it('a surface\'s curtain is the surface\'s own size, its rod inside the box', () => {
    const c = curtainOver({ x: 590, y: 510, w: 1000, h: 560, big: true }, [guide, play, help]);
    expect(c.w).toBe(1000);
    expect(c.top - ROD_ABOVE).toBeGreaterThanOrEqual(510 - 280);
    expect(c.top + 4 + c.h).toBeLessThanOrEqual(510 + 280);
  });

  it('an answer just under the guide: the curtain starts lower, and still covers the answer', () => {
    const dot = { x: 110, y: 290, w: 110, h: 110, big: false };
    const c = curtainOver(dot, [guide, play, help]);
    expect(apart(seen(c), guide)).toBe(true);
    expect(c.top).toBeLessThan(dot.y - dot.h / 2 + 24);
    expect(c.top + 4 + c.h).toBeGreaterThanOrEqual(dot.y + dot.h / 2);
  });

  it('a view\'s own button in the bar row, beside Play and under the help button: cut short on that side and started lower', () => {
    const undo = { x: 515, y: 180, w: 90, h: 90, big: false };
    const c = curtainOver(undo, [guide, play, help]);
    expect(apart(seen(c), play)).toBe(true);
    expect(c.x).toBeGreaterThan(undo.x);
    const redo = { x: 965, y: 180, w: 90, h: 90, big: false };
    expect(apart(seen(curtainOver(redo, [guide, play, help])), help)).toBe(true);
  });

  it('no curtain ever lies on a button of the bar, wherever the answer is', () => {
    const bar = [guide, play, help, { x: 230, y: 178, w: 80, h: 80 }, { x: 330, y: 178, w: 80, h: 80 }, { x: 1075, y: 178, w: 88, h: 88 }];
    for (let x = 80; x <= 1100; x += 34) {
      for (let y = 180; y <= 760; y += 29) {
        const a = { x, y, w: 96, h: 88, big: false };
        // An answer that itself lies on a bar button is not a thing a game has.
        if (bar.some((k) => Math.abs(a.x - k.x) < (a.w + k.w) / 2 && Math.abs(a.y - k.y) < (a.h + k.h) / 2)) continue;
        const c = seen(curtainOver(a, bar));
        for (const k of bar) expect(apart(c, k), `answer at ${x},${y}`).toBe(true);
      }
    }
  });
});

describe('the listening cue: only the question takes a tap', () => {
  const area = { x: 590, y: 520, w: 1080, h: 580 };
  it('nothing found and nothing marked (a game that hears the whole scene): the play area as one surface', () => {
    expect(cueAnswers([], area)).toEqual([{ ...area, big: true }]);
  });
  it('nothing found but the question\'s own picture: nothing is hung, so the question is never under a cloth', () => {
    expect(cueAnswers([], area, null, area, true)).toEqual([]);
  });
  it('answers found beside the question\'s picture: they get their curtains as ever', () => {
    expect(cueAnswers([{ x: 700, y: 600, w: 120, h: 120 }], area, null, area, true)).toHaveLength(1);
  });
});

describe('the listening cue: a spot a view keeps free', () => {
  const peek = { x: 628, y: 178, w: 88, h: 88 };
  it('a thing on a kept-free spot is not an answer (the jigsaw\'s finished picture button)', () => {
    const board = { x: 350, y: 500, w: 480, h: 480 };
    expect(notKeptFree([board, { x: 628, y: 178, w: 88, h: 88 }], [peek])).toEqual([board]);
  });
  it('with nothing kept free every thing found stays', () => {
    const found = [{ x: 350, y: 500, w: 100, h: 100 }];
    expect(notKeptFree(found, [])).toEqual(found);
  });
  it('a curtain keeps off a kept-free spot as it keeps off the bar', () => {
    const tool = { x: 728, y: 178, w: 90, h: 90, big: false };
    const c = curtainOver(tool, [peek]);
    expect(c.x - c.w / 2 - ROD_PAST).toBeGreaterThanOrEqual(peek.x + peek.w / 2);
  });
});
