import { describe, expect, it } from 'vitest';
import { Hold, QUIET_MS, SOUND_OFF_MS, type HoldKind } from '../../src/core/listen';
import {
  answersIn,
  arriveTiming,
  asSeen,
  BAND_FULL,
  BIG_SHARE,
  biggerForm,
  cueAnswers,
  cueForm,
  CueMachine,
  cueTiming,
  CUE_DATA,
  CUE_SURFACE,
  CUE_TIMING,
  curtainOver,
  GAP_MS,
  goneAt,
  grownForm,
  HEM_FULL,
  LEAST_LEFT_MS,
  leaveTiming,
  LIFT_MS,
  MOST_ANSWERS,
  notKeptFree,
  NOT_AN_ANSWER,
  popLife,
  presence,
  QUICK_MS,
  RING_EVERY_MS,
  ROD_FULL,
  ROD_PAST,
  ROD_SLIM,
  shareGap,
  SHORTEST_MS,
  SOUND_HOLD_MS,
  surfaceBox,
  surfaceQuestion,
  WRONG_DELAY_MS,
  YOUR_TURN,
  type CueAnswer,
  type CueBox,
  type CueNow,
  type CurtainBox,
} from '../../src/core/listenCue';
import { PEAK_GAIN, Tones } from '../../src/core/sound';
import { isNotAnAnswer, notAnAnswer, playSurface, questionOf, surfaceOf } from '../../src/scenes/activities/cueMarks';

const AREA: CueBox = { x: 590, y: 512, w: 1092, h: 570 };

describe('the listening cue: which form a wait gets', () => {
  it('the opening gets the full form, and every other wait the short one, whatever it is for (ruling L13)', () => {
    expect(cueForm('opening', 6000)).toBe('full');
    expect(cueForm('ask', 1800)).toBe('short');
    expect(cueForm('wrong', 3000)).toBe('short');
    // A word said in the middle of a game ("Night two!", a card's word): the reviewer saw waits of 1.0 s and 1.7 s with no curtain.
    expect(cueForm('other', 3000)).toBe('short');
    expect(cueForm('other', 1700)).toBe('short');
    expect(cueForm('other', 1000)).toBe('short');
    expect(cueForm('other', SHORTEST_MS)).toBe('short');
  });

  it('a wait too short to be seen never changes the answers: it would be a flash', () => {
    for (const kind of ['wrong', 'other'] as HoldKind[]) {
      expect(cueForm(kind, SHORTEST_MS - 1)).toBe('guide');
      expect(cueForm(kind, QUIET_MS)).toBe('guide');
    }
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

  it('a wait that turns out long grows: a moment of quiet in which a line then begins, an opening whose first line began late', () => {
    // The moment of quiet was the guide's alone; 100 ms in, a line of 1.5 s begins.
    expect(grownForm('guide', 'other', 100, 1800)).toBe('short');
    expect(grownForm('guide', 'wrong', 100, 1800)).toBe('short');
    // Still short of a wait worth showing.
    expect(grownForm('guide', 'other', 100, SHORTEST_MS - 101)).toBe('guide');
    expect(grownForm('short', 'opening', 700, 4000)).toBe('full');
    // The one second with the sound off stays short to its end.
    for (let at = 0; at <= SOUND_OFF_MS; at += 100) expect(grownForm('short', 'opening', at, SOUND_OFF_MS - at)).toBe('short');
    // A question or a hint is never the full show.
    for (const kind of ['ask', 'wrong', 'other'] as HoldKind[]) expect(grownForm('short', kind, 3000, 5000)).toBe('short');
  });

  it('nothing grows for a last moment: that would be a flash', () => {
    expect(grownForm('guide', 'other', 5000, LEAST_LEFT_MS - 1)).toBe('guide');
    expect(grownForm('guide', 'other', 580, QUIET_MS - 100)).toBe('guide');
    expect(grownForm('short', 'opening', 5000, SHORTEST_MS)).toBe('short');
  });

  it('a wait knows about how much longer it lasts', () => {
    // Nothing said yet (the sound is off): to the end of the quiet second.
    const quiet = new Hold(0, { capMs: 6000, quietMs: SOUND_OFF_MS });
    expect(quiet.expectedLeftMs(0)).toBe(SOUND_OFF_MS);
    expect(quiet.expectedLeftMs(400)).toBe(SOUND_OFF_MS - 400);
    // A line being said: to the end of the lines and the quiet after them (taps wait through that too),
    // without the margin a silent voice is given.
    const said = new Hold(0, { capMs: 4500 });
    said.began(0, 3000, 3000);
    expect(said.expectedLeftMs(0)).toBe(3000 + QUIET_MS);
    expect(said.expectedLeftMs(2000)).toBe(1000 + QUIET_MS);
    expect(said.expectedLeftMs(9000)).toBe(0);
    // So a word of half a second is a wait of 0.8 s, and gets its curtains.
    const word = new Hold(0, { capMs: 2000 });
    word.began(0, 500, 500);
    expect(cueForm('other', word.expectedLeftMs(0))).toBe('short');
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
    expect(CUE_TIMING.calm.popMs).toBeLessThanOrEqual(LIFT_MS);
  });

  it('when taps count the curtains are gone: the whole leaving takes half a second at most, however many answers there are (ruling L16)', () => {
    // Half a second, less room for a slow frame: the cue is cleared on the first frame past LIFT_MS.
    expect(LIFT_MS).toBeLessThanOrEqual(500 - 100);
    for (const timing of Object.values(CUE_TIMING))
      for (const count of [1, 2, 3, 6, 10, 24, 40]) {
        const t = leaveTiming(timing, count);
        // The reviewer's numbers: with 10 answers the last curtain began to go 672 ms after "your turn", with 24, 1,664 ms.
        expect((count - 1) * t.stagger + t.outMs, `${count} answers: the last curtain`).toBeLessThanOrEqual(LIFT_MS);
        for (let i = 0; i < count; i++) expect(i * t.stagger + popLife(t, i), `${count} answers: ring of light ${i}`).toBeLessThanOrEqual(LIFT_MS);
        expect(goneAt(1000, count, t) - 1000).toBeLessThanOrEqual(LIFT_MS);
        for (let i = 0; i < count; i++) expect(presence(goneAt(1000, count, t), i, timing, 0, 1000, t)).toBe(0);
        // Few answers leave as they came, one after another.
        if (count <= 3) expect(t.stagger).toBe(count > 1 ? timing.stagger : 0);
      }
  });

  it('a curtain is down while its tap is held: with many answers the last one hangs as soon as with few', () => {
    for (const [name, timing] of Object.entries(CUE_TIMING))
      for (const count of [1, 2, 5, 10, 24]) {
        const t = arriveTiming(timing, count);
        expect((count - 1) * t.stagger + t.inMs, `${name}, ${count} answers: the last curtain hangs`).toBeLessThanOrEqual(2 * timing.inMs);
        for (let i = 0; i < count; i++) expect(presence(2 * timing.inMs, i, t, 0, null)).toBe(1);
        // Few answers come one after another as designed.
        if (count <= 3) expect(t.stagger).toBe(count > 1 ? timing.stagger : 0);
      }
    // Ten answers and a round's question (the sweep found the tenth still coming 450 ms into the wait).
    const m = new CueMachine();
    m.hold('ask', 2000);
    for (let at = 0; at < 2 * CUE_TIMING.short.inMs; at += 16) m.tick(16, { still: false, leftMs: 2000, shieldUp: true, answers: 10 });
    expect(m.hung(10)).toBe(true);
    for (let i = 0; i < 10; i++) expect(m.answer(i)).toBe(1);
  });

  it('a picture that reaches over a curtain\'s corner gets soft cloth, not the strong side line or a knob (the boat by a place to dig)', () => {
    const spot: CueAnswer = { x: 335, y: 455, w: 110, h: 90, big: false };
    const alone = curtainOver(spot, { within: PANEL });
    expect(alone.cut).toBe(false);
    // The boat stands up and to the left, and its box reaches over the curtain's top left corner.
    const boat = { x: 230, y: 370, w: 130, h: 130 };
    const c = curtainOver(spot, { read: [boat], within: PANEL });
    expect(c.cut).toBe(true);
    // The answer is still under the cloth, whole.
    expect(c.x - c.w / 2).toBeLessThanOrEqual(spot.x - spot.w / 2);
    expect(c.x + c.w / 2).toBeGreaterThanOrEqual(spot.x + spot.w / 2);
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
    // The pop that says "your turn" is one move, not a blink, also the last of many.
    for (const t of Object.values(CUE_TIMING)) expect(t.popMs).toBeGreaterThanOrEqual(third);
    for (const t of Object.values(CUE_TIMING)) expect(popLife(leaveTiming(t, 24), 23)).toBeGreaterThanOrEqual(1000 / 6);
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
  it('tools/listen-cue/page.json carries the notes the game plays, and the tone player\'s loudness', async () => {
    const { readFileSync } = await import('node:fs');
    const round = JSON.parse(readFileSync('tools/listen-cue/page.json', 'utf8')) as { yourTurn: unknown; peakGain: number };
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

  it('a view names the question on its surface, and the cloth starts below it (ruling L20)', () => {
    const store = new Map<string, unknown>();
    const scene = { data: { set: (k: string, v: unknown) => store.set(k, v), get: (k: string) => store.get(k) } };
    const area = { x: 590, y: 510, w: 1060, h: 560 };
    // The name's boxes over the writing lines.
    const banner = { x: 590, y: 268, w: 1060, h: 84 };
    playSurface(scene, area, banner);
    const cloth = surfaceOf(scene)!;
    expect(cloth.y - cloth.h / 2).toBeGreaterThan(banner.y + banner.h / 2);
    expect(cloth.y + cloth.h / 2).toBe(area.y + area.h / 2);
    expect(cloth.w).toBe(area.w);
    expect(questionOf(scene)).toEqual(banner);
    // Or how far down from the surface's top the question reaches.
    playSurface(scene, area, 120);
    expect(surfaceOf(scene)!.y - surfaceOf(scene)!.h / 2).toBe(230 + 120);
    expect(questionOf(scene)).toEqual({ x: 590, y: 290, w: 1060, h: 120 });
    // No question named: the whole surface, as before.
    playSurface(scene, area);
    expect(surfaceOf(scene)).toEqual(area);
    expect(questionOf(scene)).toBeNull();
    expect(surfaceBox(area)).toEqual(area);
    expect(surfaceQuestion(area)).toBeNull();
    // A question that fills the surface leaves no cloth at all.
    playSurface(scene, area, 560);
    expect(surfaceOf(scene)).toBeNull();
  });
});

type Rect = { l: number; r: number; t: number; b: number };
const rect = (k: CueBox): Rect => ({ l: k.x - k.w / 2, r: k.x + k.w / 2, t: k.y - k.h / 2, b: k.y + k.h / 2 });
const meet = (a: Rect, b: Rect): boolean => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
const rodTall = (c: CurtainBox): number => (c.rod === 'full' ? ROD_FULL : ROD_SLIM);
/** The rod with its knobs: they stand past the cloth unless the cloth was cut short on a side, or the rod is see-through. */
const knobs = (c: CurtainBox): number => (c.cut || c.rod === 'ghost' ? 0 : ROD_PAST);
const rodOf = (c: CurtainBox): Rect => ({ l: c.x - c.w / 2 - knobs(c), r: c.x + c.w / 2 + knobs(c), t: c.rodY - rodTall(c) / 2, b: c.rodY + rodTall(c) / 2 });
/** Everything of a curtain on the screen, rod and knobs with it. */
const seenAll = (c: CurtainBox): Rect => ({ ...rodOf(c), b: c.top + c.h });
/** The parts of a curtain that hide what is under them: the rod (unless it is see-through), the striped band, the striped hem. */
const solids = (c: CurtainBox): Rect[] => {
  const out: Rect[] = [];
  if (c.rod !== 'ghost') out.push(rodOf(c));
  if (c.band) out.push({ l: c.x - c.w / 2, r: c.x + c.w / 2, t: c.top, b: c.top + c.band });
  if (c.hem) out.push({ l: c.x - c.w / 2, r: c.x + c.w / 2, t: c.top + c.h - c.hem, b: c.top + c.h });
  return out;
};
const PANEL: CueBox = { x: 590, y: 460, w: 1092, h: 672 };

describe('the listening cue: the cloth never hides what she reads (ruling L14)', () => {
  it('with room all round: the rod and the striped band hang above the answer, the striped hem below it, and only see-through cloth is over it', () => {
    const a = { x: 600, y: 500, w: 100, h: 100, big: false };
    const c = curtainOver(a, { within: PANEL });
    expect(c.rod).toBe('full');
    expect(c.band).toBe(BAND_FULL);
    expect(c.hem).toBe(HEM_FULL);
    // The band ends above the answer, the hem begins below it.
    expect(c.top + c.band).toBeLessThanOrEqual(a.y - a.h / 2);
    expect(c.top + c.h - c.hem).toBeGreaterThanOrEqual(a.y + a.h / 2);
    for (const part of solids(c)) expect(meet(part, rect(a))).toBe(false);
    // The cloth hangs a little past the answer on each side.
    expect(c.x).toBe(600);
    expect(c.w).toBe(120);
  });

  it('a short word tile ("pig", "dog"): the whole tile is under see-through cloth, whatever its height', () => {
    for (const h of [56, 64, 80, 96, 132]) {
      const a = { x: 250, y: 690, w: 250, h, big: false };
      const c = curtainOver(a, { within: PANEL });
      for (const part of solids(c)) expect(meet(part, rect(a)), `a tile ${h} tall`).toBe(false);
      expect(c.top + c.band).toBeLessThanOrEqual(a.y - h / 2);
      expect(c.top + c.h - c.hem).toBeGreaterThanOrEqual(a.y + h / 2);
    }
  });

  it('a picture or a word that takes no tap, just above or below the answer: the solid parts keep off it, shorter or see-through', () => {
    const a = { x: 600, y: 500, w: 100, h: 100, big: false };
    const label = { x: 600, y: 432, w: 160, h: 24 };
    const dots = { x: 600, y: 566, w: 90, h: 16 };
    const c = curtainOver(a, { read: [label, dots], within: PANEL });
    for (const part of solids(c)) {
      expect(meet(part, rect(label))).toBe(false);
      expect(meet(part, rect(dots))).toBe(false);
      expect(meet(part, rect(a))).toBe(false);
    }
    // 6 px over the answer is room for nothing solid: the band is gone and the rod is see-through.
    expect(c.band).toBe(0);
    expect(c.rod).toBe('ghost');
    // 8 px under it is not room for a hem.
    expect(c.hem).toBe(0);
    // A thing behind the answer or beside it is nothing to keep off.
    const far = curtainOver(a, { read: [{ x: 600, y: 500, w: 400, h: 300 }, { x: 900, y: 440, w: 100, h: 40 }], within: PANEL });
    expect(far.band).toBe(BAND_FULL);
    expect(far.hem).toBe(HEM_FULL);
  });

  it('two answers, one over the other: they share the gap, the rod first', () => {
    for (let gap = 0; gap <= 80; gap++) {
      const { above, below } = shareGap(gap);
      expect(above + below, `a gap of ${gap}`).toBeLessThanOrEqual(gap);
      expect(above).toBeGreaterThanOrEqual(Math.min(gap, ROD_FULL));
      if (gap < ROD_FULL + 12) expect(below).toBeLessThanOrEqual(2);
    }
    expect(shareGap(80)).toEqual({ above: ROD_FULL + BAND_FULL, below: 2 + HEM_FULL });
    const top = { x: 600, y: 400, w: 120, h: 100, big: false };
    for (const gap of [0, 4, 9, 14, 22, 30, 44, 70]) {
      const low = { x: 600, y: 400 + 100 + gap, w: 120, h: 100, big: false };
      const answers = [top, low];
      const curtains = answers.map((a) => curtainOver(a, { answers, within: PANEL }));
      for (const c of curtains) for (const part of solids(c)) for (const a of answers) expect(meet(part, rect(a)), `a gap of ${gap}`).toBe(false);
      // The two curtains do not lie on each other.
      expect(curtains[0]!.top + curtains[0]!.h).toBeLessThanOrEqual(rodOf(curtains[1]!).t + 1);
      if (gap < ROD_SLIM) expect(curtains[1]!.rod).toBe('ghost');
    }
  });

  it('two answers side by side share the gap between them', () => {
    const left = { x: 500, y: 500, w: 100, h: 100, big: false };
    for (const gap of [0, 6, 12, 20, 40]) {
      const right = { x: 600 + gap, y: 500, w: 100, h: 100, big: false };
      const answers = [left, right];
      const [a, b] = answers.map((x) => curtainOver(x, { answers, within: PANEL }));
      expect(a!.x + a!.w / 2, `a gap of ${gap}`).toBeLessThanOrEqual(b!.x - b!.w / 2 + 0.01);
      // Neither cloth reaches onto the other answer.
      expect(a!.x + a!.w / 2).toBeLessThanOrEqual(right.x - right.w / 2);
      expect(b!.x - b!.w / 2).toBeGreaterThanOrEqual(left.x + left.w / 2);
    }
  });

  it('no solid part of any curtain lies on an answer, on what is read or on the bar, in boards of every kind', () => {
    const bar = [{ x: 120, y: 178, w: 77, h: 94 }, { x: 230, y: 178, w: 80, h: 80 }, { x: 330, y: 178, w: 80, h: 80 }, { x: 430, y: 178, w: 80, h: 80 }, { x: 1075, y: 178, w: 88, h: 88 }];
    // A seeded board: rows and columns of answers with every gap from touching to wide, and a line of words between some rows.
    let seed = 7;
    const rnd = (n: number): number => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let board = 0; board < 400; board++) {
      const cols = 1 + rnd(8);
      const rows = 1 + rnd(4);
      const w = 60 + rnd(120);
      const h = 50 + rnd(110);
      const gx = rnd(50);
      const gy = rnd(70);
      const x0 = 590 - ((cols - 1) * (w + gx)) / 2;
      const y0 = 250 + h / 2 + rnd(40);
      const answers: { x: number; y: number; w: number; h: number; big: boolean }[] = [];
      const read: CueBox[] = [];
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const a = { x: x0 + c * (w + gx), y: y0 + r * (h + gy), w, h, big: false };
          if (a.x - w / 2 < 60 || a.x + w / 2 > 1120 || a.y + h / 2 > 790) continue;
          answers.push(a);
        }
      if (gy > 30) for (let r = 0; r + 1 < rows; r++) read.push({ x: 590, y: y0 + r * (h + gy) + h / 2 + gy / 2, w: 300, h: 14 });
      const curtains = answers.map((a) => curtainOver(a, { answers, read, keepOff: bar, within: PANEL }));
      for (const [i, c] of curtains.entries()) {
        for (const part of solids(c)) {
          for (const a of answers) expect(meet(part, rect(a)), `board ${board}: a solid part of curtain ${i} on an answer`).toBe(false);
          for (const r of read) expect(meet(part, rect(r)), `board ${board}: a solid part of curtain ${i} on a word`).toBe(false);
        }
        for (const k of bar) expect(meet(seenAll(c), rect(k)), `board ${board}: curtain ${i} on the bar`).toBe(false);
        // The see-through cloth covers its own answer from top to bottom (but for the top few px under a see-through rod).
        expect(c.top + c.band, `board ${board}`).toBeLessThanOrEqual(answers[i]!.y - h / 2 + (c.rod === 'ghost' ? ROD_SLIM : 0));
        expect(c.top + c.h - c.hem, `board ${board}`).toBeGreaterThanOrEqual(answers[i]!.y + h / 2);
        expect(c.w).toBeGreaterThanOrEqual(16);
      }
    }
  });

  it('a see-through rod never lies on the cloth: the two together would hide what is under them', () => {
    // No room over the answer: a word sits right on top of it.
    const a = { x: 600, y: 500, w: 100, h: 100, big: false };
    const c = curtainOver(a, { read: [{ x: 600, y: 440, w: 160, h: 20 }], within: PANEL });
    expect(c.rod).toBe('ghost');
    expect(rodOf(c).b).toBeLessThanOrEqual(c.top);
    // A rod clear of the answer is solid, and the cloth is tucked under it.
    const free = curtainOver(a, { within: PANEL });
    expect(rodOf(free).b).toBeGreaterThan(free.top);
    expect(rodOf(free).b).toBeLessThanOrEqual(a.y - a.h / 2);
  });

  it('a thing that reaches over the answer\'s top or under its bottom (a frog sitting on it, a picture bigger than its tap): no solid part on it', () => {
    const plank = { x: 642, y: 560, w: 80, h: 130, big: false };
    // The frog's feet are 20 px into the plank's box: it is neither above the plank nor its own picture.
    const frog = { x: 642, y: 470, w: 90, h: 90 };
    const c = curtainOver(plank, { answers: [plank], read: [frog], within: PANEL });
    expect(c.rod).toBe('ghost');
    expect(c.band).toBe(0);
    for (const part of solids(c)) expect(meet(part, rect(frog))).toBe(false);
    // A tab of a puzzle piece that pokes out under a surface: the surface's hem is see-through there.
    const board = { x: 608, y: 511, w: 1024, h: 500, big: true };
    const tab = { x: 1020, y: 700, w: 312, h: 180 };
    expect(curtainOver(board, { answers: [board], within: PANEL }).hem).toBe(HEM_FULL);
    expect(curtainOver(board, { answers: [board], read: [tab], within: PANEL }).hem).toBe(0);
    // A picture an answer lies on is the game's backdrop, not something read: the curtain is as it would be without it.
    const pond = { x: 600, y: 560, w: 700, h: 300 };
    const onPond = curtainOver(plank, { answers: [plank], read: [pond], within: PANEL });
    expect(onPond.band).toBe(BAND_FULL);
    expect(onPond.hem).toBe(HEM_FULL);
  });

  it('a word beside the answer: the cloth stops short of it, with soft edges and no knob', () => {
    const a = { x: 600, y: 500, w: 100, h: 100, big: false };
    const word = { x: 700, y: 500, w: 90, h: 40 };
    const c = curtainOver(a, { read: [word], within: PANEL });
    expect(c.cut).toBe(true);
    expect(c.x + c.w / 2).toBeLessThanOrEqual(word.x - word.w / 2);
    expect(c.x + c.w / 2).toBeGreaterThanOrEqual(a.x + a.w / 2 - 4);
    expect(rodOf(c).r).toBeLessThanOrEqual(word.x - word.w / 2);
    // Alone, the cloth reaches past the answer on both sides and the rod has its knobs.
    expect(curtainOver(a, { within: PANEL }).cut).toBe(false);
  });

  it('an answer is as big as it is seen: its own picture counts, a pond behind it does not', () => {
    const zone = { x: 600, y: 520, w: 90, h: 90, big: false };
    const flower = { x: 600, y: 500, w: 120, h: 150 };
    const pond = { x: 590, y: 520, w: 900, h: 400 };
    const sign = { x: 300, y: 500, w: 100, h: 100 };
    const [seen] = asSeen([zone], [flower, pond, sign]);
    expect(rect(seen!)).toEqual({ l: 540, r: 660, t: 425, b: 575 });
    // So the solid parts hang clear of the whole flower.
    const c = curtainOver(seen!, { within: PANEL });
    for (const part of solids(c)) expect(meet(part, rect(flower))).toBe(false);
    // A surface is not grown.
    const page = { x: 590, y: 510, w: 1000, h: 500, big: true };
    expect(asSeen([page], [flower])).toEqual([page]);
  });
});

describe('the listening cue: a curtain keeps off the bar', () => {
  const guide = { x: 120, y: 178, w: 77, h: 94 };
  const play = { x: 430, y: 178, w: 80, h: 80 };
  const help = { x: 916, y: 88, w: 72, h: 72 };
  const keepOff = [guide, play, help];
  const apart = (c: CurtainBox, k: CueBox): boolean => !meet(seenAll(c), rect(k));

  it('a surface\'s curtain is the surface\'s own size; its rod hangs over it where there is room, and else along its top edge, see-through', () => {
    // Under the bar: no room over it. The rod lies on the surface itself, which is the answer: see-through, the cloth under it.
    const page = { x: 590, y: 510, w: 1000, h: 560, big: true };
    const c = curtainOver(page, { keepOff, within: PANEL });
    expect(c.w).toBe(1000);
    expect(c.band).toBe(0);
    expect(c.rod).toBe('ghost');
    expect(c.cut).toBe(true);
    expect(rodOf(c).t).toBeGreaterThanOrEqual(page.y - page.h / 2);
    expect(rodOf(c).b).toBeLessThanOrEqual(page.y - page.h / 2 + 2 + ROD_SLIM);
    expect(rodOf(c).b).toBeLessThanOrEqual(c.top);
    expect(c.top + c.h).toBe(page.y + page.h / 2);
    for (const k of keepOff) expect(apart(c, k)).toBe(true);
    // Lower down, with room over it: rod and band above the box, and the cloth starts at its top.
    const low = { x: 590, y: 560, w: 1000, h: 400, big: true };
    const d = curtainOver(low, { keepOff, within: PANEL });
    expect(d.rod).toBe('full');
    expect(d.band).toBe(BAND_FULL);
    expect(d.top + d.band).toBe(low.y - low.h / 2);
    expect(rodOf(d).b).toBeLessThanOrEqual(low.y - low.h / 2);
    expect(d.hem).toBe(HEM_FULL);
  });

  it('a surface that starts below its question: no part of the curtain is on the question, and nothing solid is on the surface', () => {
    const banner = { x: 590, y: 268, w: 1060, h: 84 };
    const cloth = { ...surfaceBox({ x: 590, y: 510, w: 1060, h: 560, question: banner }), big: true };
    const c = curtainOver(cloth, { keepOff, read: [banner], within: PANEL });
    expect(meet(seenAll(c), rect(banner))).toBe(false);
    expect(c.rod).toBe('ghost');
    expect(solids(c).every((part) => !meet(part, rect(cloth)))).toBe(true);
  });

  it('an answer just under the guide: nothing of the curtain is on her, and the answer is still covered', () => {
    const dot = { x: 110, y: 290, w: 110, h: 110, big: false };
    const c = curtainOver(dot, { keepOff, within: PANEL });
    expect(apart(c, guide)).toBe(true);
    expect(c.top).toBeLessThanOrEqual(dot.y - dot.h / 2 + ROD_SLIM);
    expect(c.top + c.h - c.hem).toBeGreaterThanOrEqual(dot.y + dot.h / 2);
  });

  it('a view\'s own button in the bar row, beside Play and under the help button: cut short on that side and kept under the help button', () => {
    const undo = { x: 515, y: 180, w: 90, h: 90, big: false };
    const c = curtainOver(undo, { keepOff, within: PANEL });
    expect(apart(c, play)).toBe(true);
    expect(c.x).toBeGreaterThan(undo.x);
    const redo = { x: 965, y: 180, w: 90, h: 90, big: false };
    expect(apart(curtainOver(redo, { keepOff, within: PANEL }), help)).toBe(true);
  });

  it('no curtain ever lies on a button of the bar, wherever the answer is', () => {
    const bar = [guide, play, help, { x: 230, y: 178, w: 80, h: 80 }, { x: 330, y: 178, w: 80, h: 80 }, { x: 1075, y: 178, w: 88, h: 88 }];
    for (let x = 80; x <= 1100; x += 34) {
      for (let y = 180; y <= 760; y += 29) {
        const a = { x, y, w: 96, h: 88, big: false };
        // An answer that itself lies on a bar button is not a thing a game has.
        if (bar.some((k) => Math.abs(a.x - k.x) < (a.w + k.w) / 2 && Math.abs(a.y - k.y) < (a.h + k.h) / 2)) continue;
        const c = curtainOver(a, { keepOff: bar, within: PANEL });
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
    const c = curtainOver(tool, { keepOff: [peek], within: PANEL });
    expect(c.x - c.w / 2 - ROD_PAST).toBeGreaterThanOrEqual(peek.x + peek.w / 2);
  });
});

/*
 * The cue from one frame to the next (CueMachine): what a child gets when waits follow each other,
 * when a wrong try comes in the middle of one, when a finger rests on the game, when Calm is
 * switched, and when the game closes. Driven as the scene drives it: hold, open, and a tick a frame.
 */
describe('the listening cue: from one frame to the next', () => {
  const FRAME = 16;
  const base: CueNow = { still: false, leftMs: 0, shieldUp: false, answers: 3 };
  /** Step the machine for `ms`, a frame at a time, and keep what happened. */
  const run = (m: CueMachine, ms: number, now: Partial<CueNow> = {}): { sounds: string[]; lefts: string[]; cleared: number; marks: string[] } => {
    const got = { sounds: [] as string[], lefts: [] as string[], cleared: 0, marks: [] as string[] };
    for (let t = 0; t < ms; t += FRAME) {
      const step = m.tick(FRAME, { ...base, ...now });
      if (step.sound) got.sounds.push(step.sound);
      if (step.left) got.lefts.push(step.left);
      if (step.cleared) got.cleared++;
      if (got.marks[got.marks.length - 1] !== m.mark) got.marks.push(m.mark);
    }
    return got;
  };

  it('one wait: curtains down while it lasts, up when it ends, "your turn" once and then nothing left', () => {
    const m = new CueMachine();
    m.hold('opening', 6000);
    expect(m.mark).toBe('hold:full');
    const during = run(m, 3000, { shieldUp: true, leftMs: 3000 });
    expect(during).toMatchObject({ sounds: [], lefts: [], cleared: 0 });
    for (let i = 0; i < 3; i++) expect(m.answer(i)).toBe(1);
    expect(m.hung(3)).toBe(true);
    m.open(true);
    const after = run(m, 1000);
    expect(after.lefts).toEqual(['pop']);
    expect(after.sounds).toEqual(['full']);
    expect(after.cleared).toBe(1);
    expect(after.marks).toEqual(['open', 'none']);
    expect(m.form).toBeNull();
    expect(m.idle).toBe(true);
    // And it stays quiet.
    expect(run(m, 3000)).toMatchObject({ sounds: [], lefts: [], cleared: 0 });
  });

  it('waits that merge: a question asked inside the opening is the same cue, with one "your turn" at the end of it all', () => {
    const m = new CueMachine();
    m.hold('opening', 5000);
    run(m, 2000, { shieldUp: true, leftMs: 3000 });
    m.hold('opening', 1500);
    m.hold('ask', 1200);
    expect(m.mark).toBe('hold:full');
    const during = run(m, 1500, { shieldUp: true, leftMs: 1000 });
    expect(during).toMatchObject({ sounds: [], lefts: [] });
    expect(m.answer(2)).toBe(1);
    m.open(true);
    expect(run(m, 1000).sounds).toEqual(['full']);
  });

  it('a wait that follows within the quiet moment is the same wait: one "your turn", at its own end (ruling L22)', () => {
    const m = new CueMachine();
    m.hold('wrong', 2000);
    run(m, 2000, { shieldUp: true, leftMs: 500 });
    m.open(true);
    // The hint is over; a frame later its question is asked.
    const gap = run(m, FRAME);
    expect(gap.lefts).toEqual(['pop']);
    expect(gap.sounds).toEqual([]);
    m.hold('ask', 1500);
    expect(m.mark).toBe('hold:short');
    const second = run(m, 1500, { shieldUp: true, leftMs: 800 });
    expect(second.sounds, 'the first wait\'s sound is not played in the middle of the second').toEqual([]);
    m.open(true);
    const end = run(m, 1000);
    expect(end.sounds).toEqual(['short']);
    // The sound was held back one quiet moment, and no longer.
    const lone = new CueMachine();
    lone.hold('ask', 1500);
    run(lone, 1000, { shieldUp: true });
    lone.open(true);
    expect(run(lone, SOUND_HOLD_MS - FRAME).sounds).toEqual([]);
    expect(run(lone, 3 * FRAME).sounds).toEqual(['short']);
  });

  it('a wait she sat through still gets its sound when the wait that follows is only a moment long', () => {
    const m = new CueMachine();
    m.hold('opening', 4000);
    run(m, 3000, { shieldUp: true, leftMs: 500 });
    m.open(true);
    run(m, FRAME);
    // A moment of quiet the game holds (too short for curtains).
    m.hold('other', 300);
    expect(m.mark).toBe('hold:guide');
    run(m, 300, { shieldUp: true, leftMs: 100 });
    m.open(true);
    const end = run(m, 1000);
    expect(end.sounds, 'the opening\'s "your turn", once').toEqual(['full']);
  });

  it('a wait in the middle of a game shows from its start; one too short to see leaves the answers alone and makes no sound (ruling L13)', () => {
    const m = new CueMachine();
    m.hold('other', 1000);
    expect(m.mark).toBe('hold:short');
    expect(m.curtains).toBe(true);
    run(m, 400, { shieldUp: true, leftMs: 600 });
    expect(m.answer(0)).toBe(1);
    m.open(true);
    expect(run(m, 1000)).toMatchObject({ lefts: ['pop'], sounds: ['short'] });

    const quick = new CueMachine();
    quick.hold('other', 300);
    expect(quick.mark).toBe('hold:guide');
    run(quick, 300, { shieldUp: true, leftMs: 0 });
    expect(quick.curtains).toBe(false);
    expect(quick.answer(0)).toBe(0);
    quick.open(true);
    expect(run(quick, 1000)).toMatchObject({ lefts: ['quiet'], sounds: [] });

    // A moment of quiet in which a line then begins: the curtains come as soon as that is known.
    const grows = new CueMachine();
    grows.hold('other', 300);
    run(grows, 100, { shieldUp: true, leftMs: 200 });
    expect(grows.curtains).toBe(false);
    run(grows, FRAME, { shieldUp: true, leftMs: 1800 });
    expect(grows.mark).toBe('hold:short');
    expect(grows.curtains).toBe(true);
  });

  it('a wrong try in the middle of another wait: the cloth fades in after the "no", and never comes down (ruling L15)', () => {
    const m = new CueMachine();
    // A moment the game holds, with only the guide lit.
    m.hold('other', 300);
    run(m, 100, { shieldUp: true, leftMs: 200 });
    m.hold('wrong', 3000);
    expect(m.mark).toBe('hold:short');
    expect(m.enter).toBe('fade');
    expect(m.fades).toBe(true);
    // Nothing on the answer just tapped until the wiggle has been seen.
    run(m, WRONG_DELAY_MS - 2 * FRAME, { shieldUp: true, leftMs: 2500 });
    expect(m.answer(0)).toBe(0);
    run(m, 1000, { shieldUp: true, leftMs: 1500 });
    expect(m.answer(0)).toBe(1);
    expect(m.fades).toBe(true);
    m.open(true);
    run(m, 5 * FRAME);
    expect(m.exit).toBe('fade');
    expect(m.fades, 'it fades away too').toBe(true);
  });

  it('a wrong try while the curtains already hang: they stay as they hang, and fade away at the end', () => {
    const m = new CueMachine();
    m.hold('ask', 2000);
    run(m, 800, { shieldUp: true, leftMs: 1200 });
    expect(m.fades).toBe(false);
    const before = [0, 1, 2].map((i) => m.answer(i));
    m.hold('wrong', 3000);
    expect([0, 1, 2].map((i) => m.answer(i))).toEqual(before);
    run(m, 500, { shieldUp: true, leftMs: 2500 });
    m.open(true);
    run(m, 3 * FRAME);
    expect(m.fades).toBe(true);
    // A question after the hint: the cloth goes up again as it does for a question.
    const then = new CueMachine();
    then.hold('wrong', 2000);
    run(then, 1000, { shieldUp: true, leftMs: 1000 });
    then.hold('ask', 1500);
    run(then, 500, { shieldUp: true, leftMs: 1000 });
    then.open(true);
    run(then, 3 * FRAME);
    expect(then.exit).toBe('lift');
  });

  it('a wrong try while the curtains of the last wait are still going up: they do not come down again, the cloth fades in', () => {
    const m = new CueMachine();
    m.hold('ask', 1500);
    run(m, 1000, { shieldUp: true, leftMs: 500 });
    m.open(true);
    run(m, 5 * FRAME);
    expect(m.outAt).not.toBeNull();
    m.hold('wrong', 3000);
    expect(m.enter).toBe('fade');
    // Not at once: never inside the gap that keeps the cue from flickering.
    expect(m.answersAt - m.now).toBeGreaterThanOrEqual(WRONG_DELAY_MS);
    expect(m.answer(0)).toBe(0);
  });

  it('a finger resting on the game: the curtains stay, with no sound, until it lifts (ruling L18)', () => {
    const m = new CueMachine();
    m.hold('ask', 1500);
    run(m, 1500, { shieldUp: true, leftMs: 0 });
    m.open(true);
    // The wait is over, but the sheet that takes the taps is still up for the resting finger.
    const resting = run(m, 2000, { shieldUp: true });
    expect(resting).toMatchObject({ sounds: [], lefts: [], cleared: 0 });
    expect(m.mark).toBe('hold:short');
    expect(m.holding).toBe(true);
    for (let i = 0; i < 3; i++) expect(m.answer(i)).toBe(1);
    // It lifts.
    const lifted = run(m, 1000, { shieldUp: false });
    expect(lifted.lefts).toEqual(['pop']);
    expect(lifted.sounds).toEqual(['short']);
    expect(lifted.cleared).toBe(1);
  });

  it('a new wait begun while the finger rests: the same cue goes on, and opens once', () => {
    const m = new CueMachine();
    m.hold('wrong', 1500);
    run(m, 1500, { shieldUp: true });
    m.open(true);
    run(m, 300, { shieldUp: true });
    m.hold('ask', 1200);
    const during = run(m, 1200, { shieldUp: true, leftMs: 600 });
    expect(during).toMatchObject({ sounds: [], lefts: [] });
    m.open(true);
    expect(run(m, 1000).sounds).toEqual(['short']);
  });

  it('a game that is over opens nothing: the cue goes at once, finger or no finger, and nothing sounds', () => {
    const m = new CueMachine();
    m.hold('ask', 1500);
    run(m, 1000, { shieldUp: true, leftMs: 500 });
    m.open(false);
    const end = run(m, 1000, { shieldUp: true });
    expect(end.lefts).toEqual(['quiet']);
    expect(end.sounds).toEqual([]);
    expect(end.cleared).toBe(1);
    expect(m.mark).toBe('none');
    // Also when a "your turn" was still owed from the wait before.
    const owed = new CueMachine();
    owed.hold('ask', 1500);
    run(owed, 1000, { shieldUp: true });
    owed.open(true);
    run(owed, FRAME);
    owed.hold('other', 1000);
    run(owed, 200, { shieldUp: true });
    owed.open(false);
    expect(run(owed, 1000, { shieldUp: true }).sounds).toEqual([]);
  });

  it('the game is done a moment after its last wait ended: the "your turn" that had not sounded yet never does (ruling L22)', () => {
    const m = new CueMachine();
    m.hold('other', 1500);
    run(m, 1000, { shieldUp: true, leftMs: 500 });
    m.open(true);
    expect(run(m, 100).sounds).toEqual([]);
    m.over();
    const end = run(m, 1000);
    expect(end).toMatchObject({ sounds: [], cleared: 1 });
    // The same with a finger still resting on the game when it is done: the cue goes, and nothing sounds.
    const finger = new CueMachine();
    finger.hold('other', 1500);
    run(finger, 1000, { shieldUp: true, leftMs: 500 });
    finger.open(true);
    run(finger, 100, { shieldUp: true });
    finger.over();
    expect(run(finger, 1000, { shieldUp: true })).toMatchObject({ sounds: [], lefts: ['quiet'], cleared: 1 });
  });

  it('the game closes in the middle of a wait: nothing is left and nothing sounds, ever', () => {
    const m = new CueMachine();
    m.hold('opening', 6000);
    run(m, 2000, { shieldUp: true, leftMs: 4000 });
    m.reset();
    expect(m.form).toBeNull();
    expect(m.mark).toBe('none');
    expect(m.idle).toBe(true);
    expect(m.answer(0)).toBe(0);
    expect(m.guide()).toBe(0);
    expect(run(m, 3000)).toMatchObject({ sounds: [], lefts: [], cleared: 0 });
    // Closed between the curtains going up and the sound: the sound is not played into the next screen.
    const late = new CueMachine();
    late.hold('ask', 1500);
    run(late, 1000, { shieldUp: true });
    late.open(true);
    run(late, 5 * FRAME);
    late.reset();
    expect(run(late, 2000).sounds).toEqual([]);
    // And the machine is good for the next game.
    late.hold('opening', 5000);
    expect(late.mark).toBe('hold:full');
  });

  it('Calm switched on in the middle of a wait: from then on nothing moves, and all the curtains fade away together', () => {
    const m = new CueMachine();
    m.hold('opening', 6000);
    run(m, 2000, { shieldUp: true, leftMs: 4000, answers: 6 });
    expect(m.fades).toBe(false);
    run(m, 500, { shieldUp: true, leftMs: 3500, answers: 6, still: true });
    expect(m.fades).toBe(true);
    for (let i = 0; i < 6; i++) expect(m.answer(i)).toBe(1);
    m.open(true);
    run(m, 100, { answers: 6, still: true });
    const ks = [0, 1, 2, 3, 4, 5].map((i) => m.answer(i));
    expect(new Set(ks).size, 'no curtain leaves before another').toBe(1);
    expect(ks[0]).toBeGreaterThan(0);
    expect(ks[0]).toBeLessThan(1);
    expect(m.leaving().stagger).toBe(0);
  });

  it('Calm switched off in the middle of a wait: the curtains that hang stay hung, and go up one after another', () => {
    const m = new CueMachine();
    m.hold('opening', 6000);
    run(m, 2000, { shieldUp: true, leftMs: 4000, still: true });
    expect(m.fades).toBe(true);
    run(m, 200, { shieldUp: true, leftMs: 3800 });
    expect(m.fades).toBe(false);
    for (let i = 0; i < 3; i++) expect(m.answer(i)).toBe(1);
    m.open(true);
    run(m, 100);
    expect(m.answer(0)).toBeLessThan(m.answer(2));
  });

  it('when taps count the curtains are gone: 10 answers, 24 answers, all up and nothing left within half a second (ruling L16)', () => {
    for (const answers of [3, 10, 24]) {
      for (const kind of ['opening', 'ask'] as HoldKind[]) {
        const m = new CueMachine();
        m.hold(kind, 4000);
        run(m, 4000, { shieldUp: true, answers });
        m.open(true);
        const from = m.now;
        let gone = -1;
        for (let t = 0; t < 1000 && gone < 0; t += FRAME) if (m.tick(FRAME, { ...base, answers }).cleared) gone = m.now - from;
        expect(gone, `${answers} answers after ${kind}`).toBeGreaterThan(0);
        expect(gone, `${answers} answers after ${kind}`).toBeLessThanOrEqual(500);
        for (let i = 0; i < answers; i++) expect(m.answer(i)).toBe(0);
      }
    }
  });

  it('an opening that turns out long grows to the full form without sending up the curtains that already hang', () => {
    const m = new CueMachine();
    // The view speaks for itself: the first line had not begun when taps began to wait.
    m.hold('opening', 1000);
    expect(m.mark).toBe('hold:short');
    run(m, 620, { shieldUp: true, leftMs: 5000, answers: 8 });
    expect(m.mark).toBe('hold:full');
    for (let i = 0; i < 8; i++) expect(m.answer(i), `curtain ${i}`).toBe(1);
  });

  it('a wait the game shows itself (the look-help of a pairs game): no curtain, no sound, and it takes down curtains that hang', () => {
    const m = new CueMachine();
    m.hold('other', 2500, true);
    expect(m.mark).toBe('hold:own');
    // However long it lasts, it does not grow.
    run(m, 2400, { shieldUp: true, leftMs: 2000 });
    expect(m.mark).toBe('hold:own');
    expect(m.curtains).toBe(false);
    m.open(true);
    expect(run(m, 1000)).toMatchObject({ sounds: [], lefts: ['quiet'] });
    // Curtains hang for a question when the look-help begins: they are not left over what she is meant to look at.
    const over = new CueMachine();
    over.hold('ask', 1500);
    run(over, 600, { shieldUp: true, leftMs: 900 });
    expect(over.answer(0)).toBe(1);
    over.hold('other', 2500, true);
    expect(over.curtains).toBe(false);
    expect(over.answer(0)).toBe(0);
    // A question asked after it brings them back.
    over.hold('ask', 1500);
    expect(over.curtains).toBe(true);
  });

  it('two rings of light never pop closer together than the gap that keeps the cue from flickering', () => {
    const m = new CueMachine();
    m.hold('ask', 1000);
    run(m, 1000, { shieldUp: true });
    m.open(true);
    expect(run(m, FRAME).lefts).toEqual(['pop']);
    // A short wait at once after it (its curtains have no time to come: the gap).
    m.hold('ask', 100);
    run(m, 6 * FRAME, { shieldUp: true });
    m.open(true);
    const second = run(m, FRAME);
    expect(second.lefts).toEqual(['quiet']);
    expect(7 * FRAME).toBeLessThan(GAP_MS);
  });
});
