/*
 * The guess sweep (tools/guess, docs/dev.md "The guess sweep"): what a made-up child meets in every
 * game, and that the sweep's own lists are true to the games.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KINDS } from '../../src/core/skills';
import { ACTIVITY_KINDS } from '../../src/core/worlds';
import {
  BROWSER_CHECKS,
  cardProblems,
  CHECK_WORDS,
  compare,
  exemptProblems,
  judge,
  keyOf,
  playedCounts,
  RULES_CHECKS,
  type CardsFile,
  type Check,
  type ExemptFile,
  type Failure,
} from '../../tools/guess/checks';
import { shareUp } from '../../tools/guess/exact';
import { GAMES } from '../../tools/guess/games';
import { runRules, type ChildFigures, type GameReport, type RulesReport } from '../../tools/guess/rules';
import { isDriver } from '../../tools/guess/types';
import { buildEnv } from '../../tools/taps/harness.mjs';

/** The tests that play games are given time: the machine they run on is shared and often busy. */
const SLOW = 120_000;

const file = <T>(name: string): T => JSON.parse(readFileSync(resolve(process.cwd(), 'tools/guess', name), 'utf8')) as T;
const EXEMPT = file<ExemptFile>('exempt.json');
const CARDS = file<CardsFile>('cards.json');
const KNOWN = file<{ failures: Failure[] }>('known-failures.json').failures;

describe('every game has a line in the sweep', () => {
  it('is played on its rules, or named with the reason it is not', () => {
    for (const kind of ACTIVITY_KINDS) {
      const entry = GAMES[kind];
      expect(entry, kind).toBeDefined();
      if (!isDriver(entry)) expect(entry.reason.length, `${kind}: a reason a reader can check`).toBeGreaterThan(30);
    }
  });

  it('counts how many games each child could play, and none is "browser only" today', () => {
    const counts = playedCounts(runRules({ children: 1 }));
    expect(counts.notPlayed.browser ?? []).toEqual([]);
    expect(counts.notPlayed.strokes).toHaveLength(20);
    expect(counts.notPlayed.free).toEqual(['coloring', 'hanukkah-coloring', 'trim-tree', 'sticker-scene', 'calm-coloring', 'free-draw', 'read-reveal', 'hush-song']);
    expect(counts.children).toEqual({ blind: 90, 'one-side': 90, 'each-in-turn': 90, 'knows-it': 86, 'puzzle-8': 4, 'puzzle-5': 4 });
  }, SLOW);

  it('every sitting of every child ends, and no driver names an answer right that the rules call wrong', () => {
    const report = runRules({ children: 3 });
    for (const g of report.games)
      for (const r of g.rows)
        for (const [who, c] of Object.entries(r.children)) {
          expect(c.unended, `${g.game} L${r.level} ${who}: sittings that did not end`).toBe(0);
          expect(c.faults, `${g.game} L${r.level} ${who}: driver faults`).toBe(0);
        }
  }, SLOW);

  it('the same seed gives the same figures, whichever games are played beside it', () => {
    const alone = runRules({ children: 20, only: ['count'] }).games[0].rows;
    const beside = runRules({ children: 20, only: ['count', 'pattern', 'memory'] }).games[0].rows;
    const byLevel = runRules({ children: 20, only: ['count'], levels: [1] }).games[0].rows;
    const plain = (rows: typeof alone) => JSON.stringify(rows);
    expect(plain(beside)).toBe(plain(alone));
    expect(plain(byLevel)).toBe(plain([alone[1]]));
  }, SLOW);
});

describe('the exact arithmetic of the planning probes', () => {
  const near = (x: number) => Math.round(10 * x) / 10;

  it('gives the figures of audit/probes/bars3.txt and pairs.txt', () => {
    // Today's bar, 4 of the last 5.
    expect(near(shareUp(1 / 3, 4, 5, 24))).toBe(37.3);
    expect(near(shareUp(0.8, 4, 5, 10))).toBe(95.8);
    // The bar of story 10, 5 of the last 6: the "true figures" the checks are set by.
    expect(near(shareUp(1 / 3, 5, 6, 24))).toBe(16.2);
    expect(near(shareUp(0.8, 5, 6, 10))).toBe(86.3);
    // A pair of questions, each known 8 times in 10, keeps 4 of 5 and is given 15 rounds.
    expect(near(shareUp(0.64, 4, 5, 15))).toBe(89.6);
    expect(near(shareUp(0.25, 4, 5, 24))).toBe(16.3);
  });

  it('the made-up children sit beside it: a game of three answers, as the rules stand today', () => {
    const count = runRules({ children: 300, only: ['count'], levels: [0] }).games[0].rows[0];
    expect(count.answers).toBe(3);
    for (const who of ['blind', 'one-side', 'each-in-turn'] as const) expect(Math.abs(count.children[who]!.firstIn100 - 100 / 3), `${who}: right first time`).toBeLessThan(5);
    expect(Math.abs(count.children.blind!.upIn100 - shareUp(1 / 3, 4, 5, 24)), 'blind: up within 24').toBeLessThan(10);
    expect(Math.abs(count.children['knows-it']!.upIn100 - shareUp(0.8, 4, 5, 10)), 'knows it: up within 10').toBeLessThan(5);
  }, SLOW);

  it('the puzzle child: a jigsaw of four is right first time with at most one wrong try (story 03, src/core/puzzleRound.ts)', () => {
    const jigsaw = runRules({ children: 300, only: ['jigsaw'], levels: [0] }).games[0].rows[0];
    expect(jigsaw.round).toBe('puzzle');
    expect(jigsaw.children['knows-it']).toBeUndefined();
    // Four pieces, each tried until it is right, a try right 8 times in 10: no wrong try, or just one.
    const whole = 0.8 ** 4 * (1 + 4 * 0.2);
    expect(Math.abs(jigsaw.children['puzzle-8']!.firstIn100 - 100 * whole)).toBeLessThan(6);
    expect(Math.abs(jigsaw.children['puzzle-8']!.upIn100 - shareUp(whole, 4, 5, 10))).toBeLessThan(10);
  }, SLOW);
});

// A report made by hand, to try the checks on.
const figures = (over: Partial<ChildFigures> = {}): ChildFigures => ({ children: 300, within: 24, sittings: 2400, unended: 0, tapsMean: 9, tapsMax: 20, roundsMin: 3, roundsMax: 3, wrongs: 100, faults: 0, recorded: 7200, firstIn100: 33, upIn100: 16, downIn100: 0, ...over });
const game = (name: string, rows: { top?: boolean; blind?: Partial<ChildFigures>; side?: Partial<ChildFigures>; knows?: Partial<ChildFigures> }[]): GameReport => ({
  game: name as GameReport['game'],
  spot: null,
  levels: rows.length,
  played: 'rules',
  ms: 0,
  rows: rows.map((r, i) => ({
    level: i + 1,
    top: r.top ?? i === rows.length - 1,
    round: 'question',
    answers: 3,
    children: { blind: figures(r.blind), 'one-side': figures(r.side), 'knows-it': figures({ within: 10, upIn100: 90, ...r.knows }) },
  })),
});
const report = (...games: GameReport[]): RulesReport => ({ children: 300, seed: 1, ms: 0, games });
const NO_EXEMPT: ExemptFile = { levels: [] };
// A card for every game, so check e says nothing unless a test is about it.
const ALL_CARDS: CardsFile = { cards: { made: [...ACTIVITY_KINDS] }, showAgain: {} };
const lines = (fs: Failure[]) => fs.map(keyOf);

describe('the five checks', () => {
  it('a: every sitting ends and writes the same number of rounds', () => {
    expect(lines(judge(report(game('count', [{}, {}])), NO_EXEMPT, ALL_CARDS))).toEqual([]);
    expect(lines(judge(report(game('count', [{ blind: { roundsMin: 3, roundsMax: 4 } }, {}])), NO_EXEMPT, ALL_CARDS))).toEqual(['count L1 a']);
    expect(lines(judge(report(game('count', [{ side: { unended: 2 } }, {}])), NO_EXEMPT, ALL_CARDS))).toEqual(['count L1 a']);
  });

  it('b: right first time for a guesser in at most 40 rounds of 100, at every level', () => {
    expect(lines(judge(report(game('count', [{ blind: { firstIn100: 40 } }, { side: { firstIn100: 40 } }])), NO_EXEMPT, ALL_CARDS))).toEqual([]);
    expect(lines(judge(report(game('count', [{ blind: { firstIn100: 40.1 } }, { side: { firstIn100: 50 } }])), NO_EXEMPT, ALL_CARDS))).toEqual(['count L1 b', 'count L2 b']);
  });

  it('c: fewer than 25 guessers in 100 move up; nobody moves up from the top level', () => {
    expect(lines(judge(report(game('count', [{ blind: { upIn100: 24.9 } }, {}])), NO_EXEMPT, ALL_CARDS))).toEqual([]);
    expect(lines(judge(report(game('count', [{ side: { upIn100: 25 } }, { blind: { upIn100: 100 } }])), NO_EXEMPT, ALL_CARDS))).toEqual(['count L1 c']);
  });

  it('d: at least 75 in 100 who know it move up', () => {
    expect(lines(judge(report(game('count', [{ knows: { upIn100: 75 } }, { knows: { upIn100: 0 } }])), NO_EXEMPT, ALL_CARDS))).toEqual([]);
    expect(lines(judge(report(game('count', [{ knows: { upIn100: 74.9 } }, {}])), NO_EXEMPT, ALL_CARDS))).toEqual(['count L1 d']);
  });

  it('a doing level is not asked b, c or d, and is still asked a', () => {
    const easy = { blind: { firstIn100: 100, upIn100: 100, wrongs: 0 }, side: { firstIn100: 100, upIn100: 100, wrongs: 0 }, knows: { upIn100: 0 } };
    const free: ExemptFile = { levels: [{ game: 'coins', levels: ['L1'], kind: 'free', reason: 'only 1s to pay with' }] };
    expect(lines(judge(report(game('coins', [easy, {}])), NO_EXEMPT, ALL_CARDS))).toEqual(['coins L1 b', 'coins L1 c', 'coins L1 d']);
    expect(lines(judge(report(game('coins', [easy, {}])), free, ALL_CARDS))).toEqual([]);
    expect(lines(judge(report(game('coins', [{ ...easy, blind: { ...easy.blind, roundsMax: 9 } }, {}])), free, ALL_CARDS))).toEqual(['coins L1 a']);
  });

  it('e: a game that asks something needs a card, or to show the thing again; a game that asks nothing does not', () => {
    const none: CardsFile = { cards: {}, showAgain: {} };
    expect(lines(judge(report(game('count', [{}, {}])), NO_EXEMPT, none))).toEqual(['count all e']);
    expect(lines(judge(report(game('count', [{}, {}])), NO_EXEMPT, { cards: { counting: ['count'] }, showAgain: {} }))).toEqual([]);
    expect(lines(judge(report(game('memory', [{}, {}])), NO_EXEMPT, { cards: {}, showAgain: { pairs: ['memory'] } }))).toEqual([]);
    const asksNothing: ExemptFile = { levels: [{ game: 'count', levels: ['L1', 'L2'], kind: 'free', reason: 'made up for the test' }] };
    expect(lines(judge(report(game('count', [{}, {}])), asksNothing, none))).toEqual([]);
  });

  it('every check has its words', () => {
    for (const c of [...RULES_CHECKS, ...BROWSER_CHECKS]) expect(CHECK_WORDS[c].length).toBeGreaterThan(10);
  });
});

describe('the known list is exact', () => {
  const f = (g: string, level: string, check: Check): Failure => ({ game: g, level, check });

  it('a failure not on the list is new, and a listed line that passes is gone', () => {
    const known = [f('count', 'L1', 'c'), f('count', 'all', 'e')];
    expect(compare(known, known, null, RULES_CHECKS)).toEqual({ fresh: [], gone: [] });
    expect(lines(compare([...known, f('count', 'L2', 'b')], known, null, RULES_CHECKS).fresh)).toEqual(['count L2 b']);
    expect(lines(compare([known[1]], known, null, RULES_CHECKS).gone)).toEqual(['count L1 c']);
  });

  it('what is found is not compared with `found`, only the game, the level and the check', () => {
    expect(compare([{ ...f('count', 'L1', 'c'), found: 'blind 41' }], [{ ...f('count', 'L1', 'c'), found: 'blind 38.7' }], null, RULES_CHECKS)).toEqual({ fresh: [], gone: [] });
  });

  it('a run of a few games, or without the browser, says nothing about the other lines', () => {
    const known = [f('count', 'L1', 'c'), f('memory', 'L1', 'b'), f('count', 'L1', 'wait')];
    expect(compare([], known, ['count'], RULES_CHECKS).gone.map(keyOf)).toEqual(['count L1 c']);
    expect(compare([], known, null, [...RULES_CHECKS, ...BROWSER_CHECKS]).gone).toHaveLength(3);
  });

  it('every line of tools/guess/known-failures.json names a game, a level it has, and a check; none twice', () => {
    const checks: readonly string[] = [...RULES_CHECKS, ...BROWSER_CHECKS];
    for (const line of KNOWN) {
      expect(ACTIVITY_KINDS as readonly string[], keyOf(line)).toContain(line.game);
      expect(checks, keyOf(line)).toContain(line.check);
      if (line.check === 'e') expect(line.level, keyOf(line)).toBe('all');
      else {
        expect(line.level, keyOf(line)).toMatch(/^L\d$/);
        expect(Number(line.level.slice(1)), keyOf(line)).toBeLessThanOrEqual(KINDS[line.game as keyof typeof KINDS].levels);
      }
    }
    expect(new Set(KNOWN.map(keyOf)).size).toBe(KNOWN.length);
  });

  it('for a handful of quick games the list is what 300 children find today (npm run guess:sweep holds all of them)', () => {
    const quick = ['count', 'presents', 'harvest', 'pattern', 'more-or-less', 'first-sound', 'coins', 'build-house'];
    const found = judge(runRules({ children: 300, only: quick }), EXEMPT, CARDS);
    const { fresh, gone } = compare(found, KNOWN, quick, RULES_CHECKS);
    expect(lines(fresh), 'new failures: fix the game, or say why and add the line').toEqual([]);
    expect(lines(gone), 'these pass now: take the lines off tools/guess/known-failures.json').toEqual([]);
  }, SLOW);
});

describe('the doing levels and the cards', () => {
  it('exempt.json is true to the games: no wrong try at a level listed free, and no top level that asks', () => {
    const listed = [...new Set(EXEMPT.levels.map((e) => e.game))];
    expect(exemptProblems(EXEMPT, runRules({ children: 30, only: listed }))).toEqual([]);
    for (const e of EXEMPT.levels) expect(e.reason.length, `${e.game}: a reason`).toBeGreaterThan(20);
  }, SLOW);

  it('a level listed free where a child had a wrong try is a problem; so is a top level that is only shown', () => {
    const played = runRules({ children: 30, only: ['count', 'kinara'] });
    const wrongFree: ExemptFile = { levels: [{ game: 'count', levels: ['L1'], kind: 'free', reason: 'made up for the test' }] };
    expect(exemptProblems(wrongFree, played).join()).toMatch(/count L1 is listed free, but a try was wrong/);
    const shownTop: ExemptFile = { levels: [{ game: 'kinara', levels: ['L2'], kind: 'shown', reason: 'made up for the test' }] };
    expect(exemptProblems(shownTop, played).join()).toMatch(/kinara L2 is the top level/);
    const noLevel: ExemptFile = { levels: [{ game: 'count', levels: ['L9'], kind: 'free', reason: 'made up for the test' }] };
    expect(exemptProblems(noLevel, played).join()).toMatch(/count has no level L9/);
  }, SLOW);

  it('cards.json names real games, has no card yet, and shows again every game that is drawn', () => {
    expect(cardProblems(CARDS)).toEqual([]);
    expect(Object.values(CARDS.cards).flat()).toEqual([]);
    const strokes = ACTIVITY_KINDS.filter((k) => !isDriver(GAMES[k]) && (GAMES[k] as { why: string }).why === 'strokes');
    expect([...CARDS.showAgain.strokes].sort()).toEqual([...strokes].sort());
  });

  it('with no card built, every game that asks a question fails check e, and no other', () => {
    const e = KNOWN.filter((l) => l.check === 'e').map((l) => l.game);
    const shown = new Set(Object.values(CARDS.showAgain).flat());
    const allExempt = (k: string) => EXEMPT.levels.filter((x) => x.game === k).flatMap((x) => x.levels).length === KINDS[k as keyof typeof KINDS].levels;
    expect(e.sort()).toEqual(ACTIVITY_KINDS.filter((k) => !shown.has(k) && !allExempt(k)).sort());
  });
});

describe('the build a sweep starts', () => {
  it('is the build families get: it does not inherit NODE_ENV from the rules part (Vite sets it to development)', () => {
    const env = buildEnv({ NODE_ENV: 'development', PATH: '/usr/bin', BUILD_ID: 'abc' });
    expect(env).toEqual({ PATH: '/usr/bin', BUILD_ID: 'abc' });
    expect('NODE_ENV' in buildEnv({ NODE_ENV: 'test' })).toBe(false);
  });
});
