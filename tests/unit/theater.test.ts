import { describe, expect, it } from 'vitest';
import { Progress } from '../../src/core/progress';
import {
  FEELING_PROP, LIGHT, MAX_CUES, MIDDLE, NEAR, SHOWN, TheaterStudio, apply, bare, fables, lessons, readShow, readStage, readTheater, shadowScale,
  type Goal,
} from '../../src/core/lantern/theater';

/** Answer one goal the way a child tapping the glowing thing would. */
function answer(studio: TheaterStudio, goal: Goal) {
  if (goal.kind === 'part') return studio.tapPart(goal.part);
  if (goal.kind === 'beat') return studio.card(SHOWN.indexOf(goal.beat as 0 | 1 | 2));
  if (goal.kind === 'shadow') return studio.slide(goal.size === 'big' ? 1 : -1);
  if (goal.kind === 'backdrop') return studio.backdrop(goal.backdrop);
  return studio.prop(goal.prop);
}

function finishLesson(studio: TheaterStudio) {
  let out = answer(studio, studio.goal!);
  while (out === 'ok') out = answer(studio, studio.goal!);
  return out;
}

describe('puppet theater rules (PANT-2841)', () => {
  it('names the setting, the character and the prop, in that order', () => {
    const studio = new TheaterStudio();
    expect(studio.lesson?.id).toBe('words');
    expect(studio.stage.cast[MIDDLE]).toEqual({ actor: 'bunny', prop: 'balloon' });
    expect(studio.tapPart('character')).toBe(false);
    expect(studio.tapPart('setting')).toBe('ok');
    expect(studio.tapPart('prop')).toBe(false);
    expect(studio.tapPart('character', 0)).toBe(false);
    expect(studio.tapPart('character')).toBe('ok');
    expect(studio.tapPart('prop')).toBe('lesson');
    expect(studio.lesson?.id).toBe('order');
  });

  it('lays story cards beginning, middle, end, and only the next beat counts', () => {
    const studio = new TheaterStudio({ step: 1 });
    const middle = SHOWN.indexOf(1);
    const first = SHOWN.indexOf(0);
    expect(studio.card(middle)).toBe(false);
    expect(studio.card(first)).toBe('ok');
    expect(studio.laid).toEqual([0]);
    expect(studio.card(first)).toBe(false);
    expect(studio.card(middle)).toBe('ok');
    expect(studio.card(SHOWN.indexOf(2))).toBe('ok');
    // The first story is told; the second starts with nothing laid.
    expect(studio.laid).toEqual([]);
    expect(studio.goal).toEqual({ kind: 'beat', story: 1, beat: 0 });
    expect(studio.card(9)).toBe(false);
    expect(finishLesson(studio)).toBe('lesson');
    expect(studio.lesson?.id).toBe('shadow');
  });

  it('closer to the lamp is a bigger shadow; finishing the shadows opens free play', () => {
    expect(shadowScale(NEAR)).toBeGreaterThan(shadowScale(1));
    expect(shadowScale(1)).toBeGreaterThan(shadowScale(0));
    const studio = new TheaterStudio({ step: 2 });
    expect(studio.goal).toEqual({ kind: 'shadow', size: 'big' });
    expect(studio.near).toBe(1);
    expect(studio.slide(-1)).toBe('ok');
    expect(studio.slide(-1)).toBe(false);
    for (let i = 0; i < NEAR - 1; i++) expect(studio.slide(1)).toBe('ok');
    expect(studio.slide(1)).toBe('ok');
    expect(studio.near).toBe(NEAR);
    expect(studio.goal).toEqual({ kind: 'shadow', size: 'small' });
    expect(studio.slide(1)).toBe(false);
    studio.slide(-1);
    studio.slide(-1);
    expect(studio.slide(-1)).toBe('light');
    expect(studio.step).toBe(LIGHT);
    expect(studio.free).toBe(true);
  });

  it('a fable takes the backdrop that matches the weather and the prop that matches the feeling', () => {
    const studio = new TheaterStudio({ step: LIGHT });
    const [pip] = fables;
    expect(studio.lesson?.id).toBe('pip');
    expect(studio.stage.backdrop).toBeNull();
    expect(studio.stage.cast[MIDDLE]).toEqual({ actor: pip.actor });
    expect(studio.prop('balloon')).toBe(false);
    expect(studio.backdrop('rainy')).toBe(false);
    expect(studio.backdrop('sunny')).toBe('ok');
    expect(studio.stage.backdrop).toBe('sunny');
    expect(studio.prop('hanky')).toBe(false);
    expect(studio.prop('balloon')).toBe('ok');
    expect(studio.stage.cast[MIDDLE]?.prop).toBe('balloon');
    expect(studio.goal).toEqual({ kind: 'backdrop', beat: 1, backdrop: 'rainy' });
    expect(finishLesson(studio)).toBe('lesson');
    expect(studio.lesson?.id).toBe('bramble');
    expect(finishLesson(studio)).toBe('all');
    expect(studio.step).toBe(0);
    expect(studio.free).toBe(true);
  });

  it('every fable is three beats, each a weather backdrop and the feeling prop', () => {
    for (const fable of fables) {
      const lesson = lessons.find(l => l.id === fable.id)!;
      expect(lesson.goals).toHaveLength(6);
      fable.beats.forEach((b, i) => {
        expect(lesson.goals[2 * i]).toEqual({ kind: 'backdrop', beat: i, backdrop: b.weather });
        expect(lesson.goals[2 * i + 1]).toMatchObject({ kind: 'prop', beat: i, prop: FEELING_PROP[b.feeling] });
      });
    }
  });

  it('guided play ignores free-play tools; free play ignores guided taps', () => {
    const studio = new TheaterStudio();
    expect(studio.cast(0, 'fox')).toBe(false);
    expect(studio.pull()).toBe(false);
    expect(studio.effect('drum')).toBe(false);
    expect(studio.record()).toBe(false);
    expect(studio.silly(MIDDLE)).toBeUndefined();
    studio.toggle();
    expect(studio.tapPart('setting')).toBe(false);
    expect(studio.card(0)).toBe(false);
    expect(studio.slide(1)).toBe(false);
  });

  it('free play: actors, props, curtains, spotlight and silly lines', () => {
    const studio = new TheaterStudio();
    studio.toggle();
    expect(studio.stage).toEqual(bare());
    expect(studio.prop('hanky', 0)).toBe(false);
    expect(studio.silly(0)).toBeUndefined();
    expect(studio.cast(0, 'fox')).toBe('ok');
    expect(studio.prop('hanky', 0)).toBe('ok');
    expect(studio.stage.cast[0]).toEqual({ actor: 'fox', prop: 'hanky' });
    expect(studio.silly(0)).toBe(0);
    expect(studio.silly(0)).toBe(1);
    expect(studio.silly(0)).toBe(2);
    expect(studio.silly(0)).toBe(0);
    expect(studio.pull()).toBe('ok');
    expect(studio.stage.open).toBe(false);
    studio.drape();
    expect(studio.stage.curtain).toBe('blue');
    studio.light();
    expect(studio.stage.spot).toBe('pink');
    expect(studio.backdrop('snowy')).toBe('ok');
    expect(studio.stage.backdrop).toBe('snowy');
    expect(studio.cast(0, null)).toBe('ok');
    expect(studio.cast(0, null)).toBe(false);
    expect(studio.cast(3, 'owl')).toBe(false);
    studio.clear();
    expect(studio.stage).toEqual(bare());
  });

  it('records a show as cues and replays it frame by frame from where it started', () => {
    const studio = new TheaterStudio();
    studio.toggle();
    studio.cast(1, 'owl');
    expect(studio.frames()).toEqual([]);
    expect(studio.record()).toBe(true);
    expect(studio.recording).toBe(true);
    studio.cast(0, 'bunny');
    studio.effect('drum');
    studio.silly(0);
    studio.backdrop('night');
    studio.clap();
    studio.record();
    expect(studio.recording).toBe(false);
    studio.cast(2, 'bear'); // not recorded
    const frames = studio.frames();
    expect(frames.map(f => f.cue.kind)).toEqual(['actor', 'effect', 'say', 'backdrop', 'clap']);
    expect(frames[0].stage.cast[1]).toEqual({ actor: 'owl' });
    expect(frames[0].stage.cast[0]).toEqual({ actor: 'bunny' });
    expect(frames[0].stage.backdrop).toBe('sunny');
    expect(frames.at(-1)!.stage.backdrop).toBe('night');
    expect(frames.at(-1)!.stage.cast[2]).toBeNull();
    // Leaving free play stops a recording.
    studio.record();
    studio.toggle();
    expect(studio.recording).toBe(false);
  });

  it('a show stops recording at MAX_CUES', () => {
    const studio = new TheaterStudio();
    studio.toggle();
    studio.record();
    for (let i = 0; i < MAX_CUES + 5; i++) studio.effect('toot');
    expect(studio.recording).toBe(false);
    expect(studio.show?.cues).toHaveLength(MAX_CUES);
  });

  it('apply never changes the stage it is given', () => {
    const stage = bare();
    const next = apply(stage, { kind: 'actor', place: 2, actor: 'fox' });
    expect(stage.cast[2]).toBeNull();
    expect(next.cast[2]).toEqual({ actor: 'fox' });
    expect(apply(next, { kind: 'prop', place: 0, prop: 'balloon' }).cast[0]).toBeNull();
  });

  it('saves round-trip and bad saves are checked and bounded', () => {
    const studio = new TheaterStudio({ step: 2 });
    studio.toggle();
    studio.record();
    studio.cast(0, 'bear');
    studio.prop('blanket', 0);
    studio.record();
    const again = new TheaterStudio(readTheater(JSON.parse(JSON.stringify(studio.save()))));
    expect(again.step).toBe(2);
    again.toggle();
    expect(again.stage.cast[0]).toEqual({ actor: 'bear', prop: 'blanket' });
    expect(again.frames()).toHaveLength(2);

    expect(readTheater(null)).toBeUndefined();
    expect(readTheater({ step: 0, stage: bare() })).toBeUndefined();
    expect(readTheater({ step: 99 })).toBeUndefined();
    expect(readStage({ curtain: 'plaid', open: 'yes', backdrop: 'mars', spot: 7, cast: [{ actor: 'dragon' }, { actor: 'fox', prop: 'sword' }, 5, 6] }))
      .toEqual({ curtain: 'red', open: true, backdrop: 'sunny', spot: 'warm', cast: [null, { actor: 'fox' }, null] });
    const cues = [
      ...Array.from({ length: MAX_CUES + 10 }, () => ({ kind: 'clap' })),
      { kind: 'say', place: 0, line: 9 },
    ];
    expect(readShow({ start: bare(), cues })?.cues).toHaveLength(MAX_CUES);
    expect(readShow({ start: bare(), cues: [{ kind: 'say', place: 0, line: 9 }, { kind: 'actor', place: 1, actor: null }, { kind: 'nope' }] })?.cues)
      .toEqual([{ kind: 'actor', place: 1, actor: null }]);
    expect(readShow({ cues: [] })).toBeUndefined();
  });

  it('is kept per child and wiped by reset', () => {
    let data = '';
    const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
    const p = new Progress(store);
    const studio = new TheaterStudio({ step: 3 });
    studio.toggle();
    studio.cast(0, 'owl');
    p.setTheater(studio.save());
    expect(new Progress(store).child.theater?.step).toBe(3);
    expect(new Progress(store).child.theater?.stage?.cast[0]).toEqual({ actor: 'owl' });
    p.selectChild(p.addChild('owl')!);
    expect(p.child.theater).toBeUndefined();
    p.setTheater(new TheaterStudio().save());
    expect(p.child.theater).toBeUndefined();
    p.setTheater(studio.save());
    p.reset();
    expect(new Progress(store).child.theater).toBeUndefined();
  });
});
