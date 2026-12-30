/*
 * The scribble sweep: the two lists run against every model (docs/dev.md "The scribble sweep").
 *
 * For every model (tools/scribble/models.ts) every entry of the lists it is asked (tools/scribble/
 * lists.ts) is drawn and handed to the game's own judge. One model and one entry make one line:
 *
 *   a pass-list line fails when the judge refuses any of its 20 tries;
 *   a fail-list line fails when the judge takes it (any of its tries).
 *
 * Every try has a seed of its own, made from the run's seed, the game, the level, the model, the
 * entry and the try's number, so a line's result does not depend on what else was run.
 */

import { seededRng, type Rng } from '../../src/core/activities/rules';
import { dist } from '../../src/core/activities/writing/trace';
import type { Mode } from '../../src/core/progress';
import { compareLines, type Compared } from '../guess/known';
import { cornerMiss, rounded } from './hand';
import { FAIL_LIST, HAND, PASS_LIST, REPORTED, type PassEntry } from './lists';
import { allModels, LEVELS, modelsOf, STROKE_GAMES, takes, takesOneOf, type How, type Model, type StrokeGame } from './models';
import { cornersOf, tidy, turnCounts, turnTable, type TurnFamily, type TurnKind, type TurnRow } from './turns';

/** One failing line: a model of a game at a level, how it is asked, and the entry. `found` says what was seen; it is not compared. */
export interface Line {
  game: string;
  level: string;
  model: string;
  how: How;
  entry: string;
  found?: string;
}

export const keyOf = (l: Line): string => `${l.game} ${l.level} ${l.model} ${l.how} ${l.entry}`;

/** Easy and Hard are one judge (the mode only picks the level), so the scored lines are judged once, at the model's level. */
const SCORED: Mode = 'easy';

export interface PassCount {
  entry: string;
  what: string;
  /** Models asked. */
  lines: number;
  /** Lines where a try was refused. */
  failed: number;
}

export interface ReportedCount {
  entry: string;
  what: string;
  lines: number;
  /** Tries made, and tries taken. */
  tries: number;
  taken: number;
  /** Models taken 20 times in 20. */
  whole: number;
  /** The models that were not, with how many of their tries were taken and the first reason given. */
  refused: (Line & { taken: number })[];
}

export interface FailCount {
  entry: string;
  what: string;
  lines: number;
  /** Lines the judge took. */
  passed: number;
}

/** The roundest corner a traced triangle is taken with. */
export interface Roundest {
  game: string;
  level: string;
  model: string;
  /** The triangle's shortest side, in px: the share is of this. */
  side: number;
  /** The biggest share of the side its corners can be rounded by and the line still be taken (0 sharp, 0.5 no straight side left). */
  share: number;
  /** How far that line passes from the corner it misses most, in px. */
  miss: number;
  /** Is every smaller share taken too? */
  unbroken: boolean;
  tried: { share: number; taken: boolean; miss: number }[];
}

/** What one level of one game gave: the sweep is run a level at a time, so several processes can share it. */
export interface Part {
  game: string;
  level: number;
  models: number;
  pass: PassCount[];
  reported: ReportedCount[];
  fail: FailCount[];
  failures: Line[];
  /** The roundest corner of the traced triangle, when this level has one. */
  roundest: Roundest | null;
}

export interface Report {
  seed: number;
  ms: number;
  games: string[];
  /** Models: one for each thing a level of a game can ask for, traced, written or pulled. */
  models: number;
  perGame: { game: string; models: number[] }[];
  pass: PassCount[];
  reported: ReportedCount[];
  fail: FailCount[];
  /** Every failing line, in the order of the games, the levels, the models and the lists. */
  failures: Line[];
  /** For the triangle as first drawn (trace-shapes L2), and at the top level; null when the shapes game was not run. */
  roundest: Roundest | null;
  roundestTop: Roundest | null;
  turns: TurnRow[];
  turnCounts: Record<TurnFamily, Record<TurnKind, number>>;
  /** The cursive turns of 158 to 169 degrees, by name. */
  between: string[];
}

/** A number from a string: the same string, the same number. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

const lineOf = (m: Model, entry: string, found: string): Line => ({ game: m.game, level: `L${m.level}`, model: m.name, how: m.how, entry, found });

/** One pass-list entry on one model: how many of its tries were taken, and the first reason for a refusal. */
function tryPass(m: Model, e: PassEntry, rng: (n: number) => Rng): { taken: number; why: string } {
  let taken = 0;
  let why = '';
  for (let t = 0; t < HAND.tries; t++) {
    const res = takes(m, SCORED, e.draw(m, rng(t)));
    if (res.ok) taken++;
    else why ||= res.why ?? '';
  }
  return { taken, why };
}

function roundestOf(models: readonly Model[]): Roundest | null {
  const m = models.find((x) => x.game === 'trace-shapes' && x.name === 'shape triangle' && x.how === 'trace');
  if (!m) return null;
  const st = tidy(m.strokes[0]);
  const corners = cornersOf(st).map((c) => st[c.index]);
  const side = Math.min(...corners.map((c, i) => dist(c, corners[(i + 1) % corners.length])));
  const tried = Array.from({ length: 51 }, (_, i) => {
    const share = i / 100;
    return { share, taken: takes(m, SCORED, [rounded(st, share, true)]).ok, miss: Math.max(...cornerMiss(st, share)) };
  });
  const best = [...tried].reverse().find((t) => t.taken) ?? tried[0];
  return { game: m.game, level: `L${m.level}`, model: m.name, side: Math.round(side * 1e6) / 1e6, share: best.share, miss: best.miss, unbroken: tried.every((t) => t.taken || t.share > best.share), tried };
}

/** Both lists against the models of one level of one game. */
export function runPart(game: StrokeGame, level: number, seed = 1): Part {
  const models = modelsOf(game, level);
  const pass: PassCount[] = PASS_LIST.map((e) => ({ entry: e.id, what: e.what, lines: 0, failed: 0 }));
  const reported: ReportedCount[] = REPORTED.map((e) => ({ entry: e.id, what: e.what, lines: 0, tries: 0, taken: 0, whole: 0, refused: [] }));
  const fail: FailCount[] = FAIL_LIST.map((e) => ({ entry: e.id, what: e.what, lines: 0, passed: 0 }));
  const failures: Line[] = [];

  for (const m of models) {
    const rng = (entry: string) => (n: number) => seededRng(hash(`${seed}|${m.game}|L${m.level}|${m.name}|${m.how}|${entry}|${n}`));
    PASS_LIST.forEach((e, i) => {
      if (!e.asked(m)) return;
      const { taken, why } = tryPass(m, e, rng(e.id));
      pass[i].lines++;
      if (taken === HAND.tries) return;
      pass[i].failed++;
      failures.push(lineOf(m, e.id, `taken ${taken} of ${HAND.tries}; first refused: ${why}`));
    });
    REPORTED.forEach((e, i) => {
      if (!e.asked(m)) return;
      const { taken, why } = tryPass(m, e, rng(e.id));
      const r = reported[i];
      r.lines++;
      r.tries += HAND.tries;
      r.taken += taken;
      if (taken === HAND.tries) r.whole++;
      else r.refused.push({ ...lineOf(m, e.id, `first refused: ${why}`), taken });
    });
    FAIL_LIST.forEach((e, i) => {
      if (!e.asked(m)) return;
      fail[i].lines++;
      let taken = 0;
      for (let t = 0; t < e.tries; t++) if (takesOneOf(m, e.mode === 'play' ? 'play' : SCORED, e.draw(m, rng(e.id)(t))).ok) taken++;
      if (taken === 0) return;
      fail[i].passed++;
      failures.push(lineOf(m, e.id, e.tries === 1 ? 'taken' : `taken ${taken} of ${e.tries}`));
    });
  }
  return { game, level, models: models.length, pass, reported, fail, failures, roundest: roundestOf(models) };
}

/** The games a run plays, in the sweep's order. */
export function gamesOf(only?: readonly string[] | null): StrokeGame[] {
  return STROKE_GAMES.filter((g) => !only || only.includes(g));
}

/** The parts of a run put together, in the order of the games and the levels whatever order they were run in. */
export function join(parts: readonly Part[], seed: number, ms: number): Report {
  const order = (p: Part) => (STROKE_GAMES as readonly string[]).indexOf(p.game) * 10 + p.level;
  const sorted = [...parts].sort((a, b) => order(a) - order(b));
  const games = [...new Set(sorted.map((p) => p.game))];
  const pass: PassCount[] = PASS_LIST.map((e) => ({ entry: e.id, what: e.what, lines: 0, failed: 0 }));
  const reported: ReportedCount[] = REPORTED.map((e) => ({ entry: e.id, what: e.what, lines: 0, tries: 0, taken: 0, whole: 0, refused: [] }));
  const fail: FailCount[] = FAIL_LIST.map((e) => ({ entry: e.id, what: e.what, lines: 0, passed: 0 }));
  for (const p of sorted) {
    p.pass.forEach((x, i) => {
      pass[i].lines += x.lines;
      pass[i].failed += x.failed;
    });
    p.reported.forEach((x, i) => {
      reported[i].lines += x.lines;
      reported[i].tries += x.tries;
      reported[i].taken += x.taken;
      reported[i].whole += x.whole;
      reported[i].refused.push(...x.refused);
    });
    p.fail.forEach((x, i) => {
      fail[i].lines += x.lines;
      fail[i].passed += x.passed;
    });
  }
  const turns = turnTable(allModels(games));
  return {
    seed,
    ms,
    games,
    models: sorted.reduce((n, p) => n + p.models, 0),
    perGame: games.map((g) => ({ game: g, models: LEVELS.map((l) => sorted.find((p) => p.game === g && p.level === l)?.models ?? 0) })),
    pass,
    reported,
    fail,
    failures: sorted.flatMap((p) => p.failures),
    roundest: sorted.find((p) => p.game === 'trace-shapes' && p.level === 2)?.roundest ?? null,
    roundestTop: sorted.find((p) => p.game === 'trace-shapes' && p.level === 3)?.roundest ?? null,
    turns,
    turnCounts: turnCounts(turns),
    between: turns.filter((r) => r.form === 'cursive').flatMap((r) => r.turns.filter((t) => t.kind === 'between').map((t) => `${r.model.replace('cursive ', '')}:${Math.round(t.angle)}`)),
  };
}

/** The whole run in one process (the unit tests; `npm run scribble:sweep` shares the parts among workers). */
export function runSweep(opts: { only?: readonly string[] | null; seed?: number } = {}): Report {
  const started = Date.now();
  const seed = opts.seed ?? 1;
  const parts = gamesOf(opts.only).flatMap((g) => LEVELS.map((l) => runPart(g, l, seed)));
  return join(parts, seed, Date.now() - started);
}

/**
 * The failures found against the known list (tools/scribble/known-failures.json): the two must be
 * the same lines exactly, as in the guess sweep. `only`: the games that were run.
 */
export function compare(found: readonly Line[], known: readonly Line[], only: readonly string[] | null): Compared<Line> {
  return compareLines(found, known, keyOf, (l) => !only || only.includes(l.game));
}

let every: Map<string, Model> | undefined;

/**
 * Is the known list true to the lists and the models? A problem here is a mistake in the file, not
 * a failure of the judge: the sweep stops on it.
 */
export function knownProblems(known: readonly Line[]): string[] {
  every ??= new Map(allModels().map((m) => [`${m.game} L${m.level} ${m.name} ${m.how}`, m]));
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const l of known) {
    const key = keyOf(l);
    if (seen.has(key)) problems.push(`known-failures.json: "${key}" is listed twice`);
    seen.add(key);
    const m = every.get(`${l.game} ${l.level} ${l.model} ${l.how}`);
    if (!(STROKE_GAMES as readonly string[]).includes(l.game) || !m) {
      problems.push(`known-failures.json: "${key}": there is no model "${l.model}" (${l.how}) at ${l.game} ${l.level}`);
      continue;
    }
    const failing = FAIL_LIST.find((e) => e.id === l.entry);
    if (!failing && !PASS_LIST.some((e) => e.id === l.entry)) problems.push(`known-failures.json: "${key}": there is no entry "${l.entry}" on the pass list or the fail list`);
    else if (failing && !failing.asked(m)) problems.push(`known-failures.json: "${key}": "${l.entry}" is not asked of this model`);
  }
  return problems;
}
