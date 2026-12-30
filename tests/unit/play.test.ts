import { describe, expect, it } from 'vitest';
import { CountGame } from '../../src/core/activities/count';
import { Xylophone } from '../../src/core/activities/calm/xylophone';
import { TraceShapes } from '../../src/core/activities/writing/tracing';
import { seededRng } from '../../src/core/activities/rules';
import { GAME_KINDS } from '../../src/core/gameList';
import { ACTIVITY_BAR, QUESTION_NOTE } from '../../src/core/layout';
import { KIND_PLAY, PLAY_FAMILIES, playRule, type PlayFamily } from '../../src/core/play';
import { Progress } from '../../src/core/progress';
import type { KeyValueStore } from '../../src/core/sound';

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('Play mode, one rule per engine family', () => {
  it('every game kind resolves to a Play rule, and nothing else is listed', () => {
    expect(Object.keys(KIND_PLAY).sort()).toEqual([...GAME_KINDS].sort());
    for (const kind of GAME_KINDS) {
      const rule = playRule(kind);
      expect(PLAY_FAMILIES).toContain(rule.family);
      expect(rule.neverFail).toBe(true);
    }
  });

  it('the families match the proposed defaults', () => {
    const by = (family: PlayFamily) => playRule(Object.entries(KIND_PLAY).find(([, f]) => f === family)![0] as (typeof GAME_KINDS)[number]);
    expect(by('choice')).toMatchObject({ hintsAlways: true, glowAfterFirstWrong: false, neverFail: true });
    expect(by('trace')).toMatchObject({ modelAlwaysVisible: true, noStrokeScore: true, neverFail: true });
    expect(by('hunt')).toMatchObject({ glowFindables: true, checklistOptional: true, neverFail: true });
    expect(by('make')).toMatchObject({ hideGoals: true, neverFail: true });
    expect(by('music')).toMatchObject({ freeInstrument: true, copyTargetsOptional: true, neverFail: true });
  });

  it('Play never moves the level, and finishing still earns the star', () => {
    const p = new Progress(memoryStore());
    p.setMode('play');
    const before = p.levelOf('letters', 'find-letter', 'find-letter');
    for (let i = 0; i < 6; i++) expect(p.recordRound('letters', 'find-letter', 'find-letter', 'glow')).toBeNull();
    expect(p.levelOf('letters', 'find-letter', 'find-letter')).toBe(before);
    expect(p.skillOf('letters', 'find-letter')?.rounds).toEqual([]);
    expect(p.complete('letters', 'find-letter')).toBe(true);
    expect(p.isDone('letters', 'find-letter')).toBe(true);
  });

  it('an old Easy / Hard save still loads', () => {
    const store = memoryStore();
    store.setItem('kla.progress', JSON.stringify({ v: 1, mode: 'hard', done: ['letters/find-letter'] }));
    const p = new Progress(store);
    expect(p.mode).toBe('hard');
    expect(p.isDone('letters', 'find-letter')).toBe(true);
  });

  // Play climbs the same ladder as Easy and Hard (WRONGS_BEFORE_SHOW): it no longer glows on the first wrong tap.
  it('choice: a wrong tap hints twice and glows on the third (as in Easy and Hard), does not end the round, and right answers still finish', () => {
    const g = new CountGame('play', seededRng(3));
    const round = g.current!;
    const wrong = round.choices.find((k) => k !== round.n)!;
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say', done: false, roundDone: false });
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'say', done: false, roundDone: false });
    expect(g.answer(wrong)).toMatchObject({ verdict: 'wrong', hint: 'show', done: false, roundDone: false });
    expect(g.current).toBe(round);
    expect(g.points).toBe(0);
    // Easy and Hard give the same three steps.
    for (const mode of ['easy', 'hard'] as const) {
      const other = new CountGame(mode, seededRng(3));
      const miss = other.current!.choices.find((k) => k !== other.current!.n)!;
      expect([other.answer(miss).hint, other.answer(miss).hint, other.answer(miss).hint]).toEqual(['say', 'say', 'show']);
    }
    let out;
    while (g.current) out = g.answer(g.current.n);
    expect(out!.done).toBe(true);
    expect(g.star).toBe(true);
  });

  it('trace: a stroke is never scored wrong, and the activity can still finish', () => {
    const g = new TraceShapes('play', seededRng(1), 1);
    const scribble = [{ x: 0, y: 0 }, { x: 40, y: 10 }, { x: 80, y: 0 }];
    let guard = 0;
    while (!g.done && guard++ < 40) {
      const out = g.item.kind === 'free' ? g.write([scribble]) : g.trace(scribble);
      expect(out.verdict).not.toBe('wrong');
      if (out.roundDone) g.nextItem();
    }
    expect(g.done).toBe(true);
    expect(g.star).toBe(true);
  });

  it('music: Play is free play, with no tune to copy, and still finishes', () => {
    const g = new Xylophone('play', seededRng(1), 3);
    expect(g.free).toBe(true);
    expect(g.tune).toEqual([]);
    for (let b = 0; b < 8; b++) g.tap(b);
    expect(g.done).toBe(true);
    expect(g.star).toBe(true);
  });

  it('the Play button sits beside Hard and clear of the how-many note', () => {
    const { bar, barAt, border } = QUESTION_NOTE;
    expect(barAt.x - bar.w / 2 - border / 2).toBeGreaterThanOrEqual(ACTIVITY_BAR.play.x + 48 + 24);
  });
});
