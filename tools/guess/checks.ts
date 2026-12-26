/*
 * The guess sweep: what the figures are judged against (docs/dev.md "The guess sweep").
 *
 * Five checks on what the rules part measured (tools/guess/rules.ts), per game and level:
 *
 *   a  a sitting ends, and writes the same number of rounds every time
 *   b  a recorded round is right first time for the blind child and for the one-side child in at
 *      most 40 of 100 rounds (a true guess is 33 with three answers and 50 with two)
 *   c  fewer than 25 in 100 blind children, and fewer than 25 in 100 one-side children, move up
 *      within 24 recorded rounds (a true guess among three answers: 16.2)
 *   d  at least 75 in 100 children who know it 8 times in 10 move up within 10 recorded rounds, or
 *      within 15 where a round is a pair (true figures 86.3 and 89.6)
 *   e  the game has a teaching card, or is on the show-again list (tools/guess/cards.json)
 *
 * b, c and d are not asked of a doing level (tools/guess/exempt.json); c and d are not asked of a
 * top level, from which nobody moves up; e is asked once of a game, not of each level.
 * The browser part adds three more (tools/guess/browser.mjs): `wait`, `early-on` and `early-off`.
 */

import { ACTIVITY_KINDS, type ActivityKind } from '../../src/core/worlds';
import { KINDS } from '../../src/core/skills';
import type { GameReport, RulesReport } from './rules';

export const FIRST_AT_MOST = 40;
export const GUESS_UP_BELOW = 25;
export const KNOWS_UP_AT_LEAST = 75;

export type Check = 'a' | 'b' | 'c' | 'd' | 'e' | 'wait' | 'early-on' | 'early-off';

/** The checks of the rules part, and of the browser part. */
export const RULES_CHECKS: readonly Check[] = ['a', 'b', 'c', 'd', 'e'];
export const BROWSER_CHECKS: readonly Check[] = ['wait', 'early-on', 'early-off'];

export const CHECK_WORDS: Record<Check, string> = {
  a: 'a sitting ends, with the same number of rounds every time',
  b: `guessed right first time in at most ${FIRST_AT_MOST} rounds of 100`,
  c: `fewer than ${GUESS_UP_BELOW} guessing children in 100 move up within 24 rounds`,
  d: `at least ${KNOWS_UP_AT_LEAST} children in 100 who know it move up within 10 rounds (15 for pairs)`,
  e: 'a teaching card, or on the show-again list',
  wait: 'nothing points at the answer while she waits 15 seconds after the guide has finished',
  'early-on': 'a tap one second after the game opens is held, not let through (sound on)',
  'early-off': 'a tap one second after the game opens is held, not let through (sound off)',
};

/** One failure: a game, a level ("L1", or "all" for check e) and a check. `found` says what was seen; it is not compared. */
export interface Failure {
  game: string;
  level: string;
  check: Check;
  found?: string;
}

export const keyOf = (f: Failure): string => `${f.game} ${f.level} ${f.check}`;

/** A doing level (tools/guess/exempt.json). */
export interface Exempt {
  game: string;
  levels: string[];
  /** `free`: nothing is wrong. `shown`: the next thing glows from the start and anything else is refused. */
  kind: 'free' | 'shown';
  reason: string;
}

export interface ExemptFile {
  about?: string;
  levels: Exempt[];
}

export interface CardsFile {
  about?: string;
  /** Card name to the games that have it today. */
  cards: Record<string, string[]>;
  /** Group name to the games that show the thing again where others get a card. */
  showAgain: Record<string, string[]>;
  /** Card name to the games planned for it (design discussion section 4): not counted until the card is in `cards`. */
  planned?: Record<string, string[]>;
}

const isKind = (g: string): g is ActivityKind => (ACTIVITY_KINDS as readonly string[]).includes(g);

/** Game and level ("coins L1") to the kind of doing level it is. */
export function exemptLevels(file: ExemptFile): Map<string, 'free' | 'shown'> {
  const map = new Map<string, 'free' | 'shown'>();
  for (const e of file.levels) for (const l of e.levels) map.set(`${e.game} ${l}`, e.kind);
  return map;
}

/**
 * Is the exempt list true to the games? A problem here is a mistake in the list, not a failure of a
 * game: the sweep stops on it.
 *   - a free level the children played must have had no wrong try, and every round right first time;
 *   - a top level is listed only when it is free and that was seen (or the game is never judged):
 *     a top level that asks anything is never exempt.
 */
export function exemptProblems(file: ExemptFile, report: RulesReport): string[] {
  const problems: string[] = [];
  const games = new Map(report.games.map((g) => [g.game as string, g]));
  for (const e of file.levels) {
    if (!isKind(e.game)) {
      problems.push(`exempt.json: no game is called "${e.game}"`);
      continue;
    }
    if (!e.reason?.trim()) problems.push(`exempt.json: ${e.game} has no reason`);
    const levels = KINDS[e.game].levels;
    const g = games.get(e.game);
    for (const l of e.levels) {
      const n = Number(l.slice(1));
      if (!/^L\d+$/.test(l) || n < 1 || n > levels) {
        problems.push(`exempt.json: ${e.game} has no level ${l} (it has ${levels})`);
        continue;
      }
      // A run of a few games (--only) cannot speak for the others.
      if (!g) continue;
      const row = g.rows.find((r) => r.level === n);
      const played = Object.entries(row?.children ?? {});
      const wrongs = played.filter(([, c]) => c.wrongs > 0 || (c.recorded > 0 && c.firstIn100 < 100)).map(([who]) => who);
      if (e.kind === 'free' && wrongs.length) problems.push(`exempt.json: ${e.game} ${l} is listed free, but a try was wrong there (${wrongs.join(', ')})`);
      if (n === levels) {
        if (e.kind !== 'free') problems.push(`exempt.json: ${e.game} ${l} is the top level; a top level that asks anything is never exempt`);
        else if (g.played !== 'free' && played.length === 0) problems.push(`exempt.json: ${e.game} ${l} is the top level and nobody played it, so "free" was not seen`);
      }
    }
  }
  return problems;
}

/** The games that need no card: they have one, or they show the thing again. */
function carded(cards: CardsFile): Set<string> {
  return new Set([...Object.values(cards.cards).flat(), ...Object.values(cards.showAgain).flat()]);
}

export function cardProblems(cards: CardsFile): string[] {
  const all = [...Object.values(cards.cards), ...Object.values(cards.showAgain), ...Object.values(cards.planned ?? {})].flat();
  return [...new Set(all)].filter((g) => !isKind(g)).map((g) => `cards.json: no game is called "${g}"`);
}

const level = (n: number) => `L${n}`;

/** Checks a to d for one game, from what the children measured. */
function measured(g: GameReport, exempt: Map<string, 'free' | 'shown'>): Failure[] {
  const out: Failure[] = [];
  for (const r of g.rows) {
    const at = level(r.level);
    const kids = Object.entries(r.children);
    // a: every sitting ended, and wrote as many rounds as every other.
    const unended = kids.filter(([, c]) => c.unended > 0).map(([who, c]) => `${who}: ${c.unended} sittings did not end`);
    const lo = Math.min(...kids.map(([, c]) => c.roundsMin));
    const hi = Math.max(...kids.map(([, c]) => c.roundsMax));
    if (unended.length) out.push({ game: g.game, level: at, check: 'a', found: unended.join('; ') });
    else if (kids.length && lo !== hi) out.push({ game: g.game, level: at, check: 'a', found: `a sitting writes ${lo} to ${hi} rounds` });
    if (exempt.has(`${g.game} ${at}`)) continue;
    const guessers = (['blind', 'one-side'] as const).filter((who) => r.children[who]).map((who) => [who, r.children[who]!] as const);
    const first = guessers.filter(([, c]) => c.firstIn100 > FIRST_AT_MOST);
    if (first.length) out.push({ game: g.game, level: at, check: 'b', found: first.map(([who, c]) => `${who} ${c.firstIn100}`).join(', ') });
    if (r.top) continue;
    const up = guessers.filter(([, c]) => c.upIn100 >= GUESS_UP_BELOW);
    if (up.length) out.push({ game: g.game, level: at, check: 'c', found: up.map(([who, c]) => `${who} ${c.upIn100}`).join(', ') });
    const knows = r.children['knows-it'];
    if (knows && knows.upIn100 < KNOWS_UP_AT_LEAST) out.push({ game: g.game, level: at, check: 'd', found: `${knows.upIn100} within ${knows.within}` });
  }
  return out;
}

/** Every failure the rules part finds, in the order of the games. */
export function judge(report: RulesReport, exemptFile: ExemptFile, cards: CardsFile): Failure[] {
  const exempt = exemptLevels(exemptFile);
  const has = carded(cards);
  const out: Failure[] = [];
  for (const g of report.games) {
    if (g.played === 'rules') out.push(...measured(g, exempt));
    // e: a game with a level that asks something needs a card, or to show the thing again.
    const asks = Array.from({ length: g.levels }, (_, i) => level(i + 1)).some((l) => !exempt.has(`${g.game} ${l}`));
    if (asks && !has.has(g.game)) out.push({ game: g.game, level: 'all', check: 'e', found: 'no card, and not on the show-again list' });
  }
  return out;
}

export interface Compared {
  /** Found now and not on the list: something broke, or the list was never told. */
  fresh: Failure[];
  /** On the list and not found now: it passes, so the line comes off the list. */
  gone: Failure[];
}

/**
 * The failures found against the list of known ones. The two must be the same lines exactly.
 * `only`: the games that were played (a run of a few games says nothing about the others' lines).
 * `checks`: the checks that were run (the rules part does not run the browser's two).
 */
export function compare(found: readonly Failure[], known: readonly Failure[], only: readonly string[] | null, checks: readonly Check[]): Compared {
  const inRun = (f: Failure) => checks.includes(f.check) && (!only || only.includes(f.game));
  const have = new Set(found.map(keyOf));
  const listed = new Set(known.map(keyOf));
  return { fresh: found.filter((f) => !listed.has(keyOf(f))), gone: known.filter((f) => inRun(f) && !have.has(keyOf(f))) };
}

/** How many games each made-up child could play, and the games nobody played, by reason. */
export function playedCounts(report: RulesReport): { children: Record<string, number>; notPlayed: Record<string, string[]> } {
  const children: Record<string, number> = {};
  const notPlayed: Record<string, string[]> = {};
  for (const g of report.games) {
    if (g.played !== 'rules') {
      (notPlayed[g.played] ??= []).push(g.game);
      continue;
    }
    for (const who of new Set(g.rows.flatMap((r) => Object.keys(r.children)))) children[who] = (children[who] ?? 0) + 1;
  }
  return { children, notPlayed };
}
