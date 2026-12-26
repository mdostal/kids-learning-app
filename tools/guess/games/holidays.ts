/*
 * Guess sweep drivers: the holiday games (src/core/activities and src/core/hanukkah). They have two
 * levels: the first is played on Easy, the top on Hard. The Hanukkah games answer with a Feedback
 * and go to the panel by its react door.
 */

import type { Feedback } from '../../../src/core/activity';
import { CountGame } from '../../../src/core/activities/count';
import { DecorateGame } from '../../../src/core/activities/decorate';
import { HarvestGame } from '../../../src/core/activities/harvest';
import { CANDLES, KinaraGame } from '../../../src/core/activities/kinara';
import { MazeGame } from '../../../src/core/activities/maze';
import { BEADS, PatternGame } from '../../../src/core/activities/pattern';
import { PresentsGame } from '../../../src/core/activities/presents';
import { Dreidel as DreidelRules, LETTER_MOVE } from '../../../src/core/hanukkah/dreidel';
import { Latkes as LatkesRules } from '../../../src/core/hanukkah/latkes';
import { HOLDERS, Menorah } from '../../../src/core/hanukkah/menorah';
import { answer, react, row, seat, type Driver, type NotPlayed, type Pick } from '../types';
import { mazeSteps } from './calm';

export const decorate: Driver = {
  open(_level, mode, rng) {
    const g = new DecorateGame(mode, rng);
    return seat(() => g.done, () => row(g.tray, g.target!, (c) => g.choose(c)));
  },
};

export const count: Driver = {
  open(_level, mode, rng) {
    const g = new CountGame(mode, rng);
    return seat(() => g.done, () => row(g.current!.choices, g.current!.n, (k) => g.answer(k)));
  },
};

export const harvest: Driver = {
  open(_level, mode, rng) {
    const g = new HarvestGame(mode, rng);
    return seat(() => g.done, () => row(g.current!.choices, g.current!.n, (k) => g.answer(k)));
  },
};

export const presents: Driver = {
  open(_level, mode, rng) {
    const g = new PresentsGame(mode, rng);
    return seat(() => g.done, () => row(g.current!.choices.map((_, i) => i), g.answerIndex, (i) => g.pick(i)));
  },
};

export const pattern: Driver = {
  open(_level, mode, rng) {
    const g = new PatternGame(mode, rng);
    return seat(() => g.done, () => row(BEADS, g.answer!, (b) => g.pick(b)));
  },
};

export const maze: Driver = {
  open(_level, mode) {
    const g = new MazeGame(mode);
    const been = new Set<string>();
    return seat(() => g.done, () => mazeSteps(g.grid, g.pos, g.nextStep, been).map((s) => ({ right: s.right, at: { x: s.cell.col, y: s.cell.row }, tap: () => answer(g.step(s.cell)) })));
  },
};

export const kinara: Driver = {
  open(_level, mode) {
    const g = new KinaraGame(mode);
    return seat(() => g.done, () => row(CANDLES.map((_, i) => i).filter((i) => !g.lit[i]), g.next!, (i) => g.light(i)));
  },
};

/**
 * What can be tapped on a menorah now: the shamash and the eight holders, less the ones a tap does
 * nothing to. Which is right follows the rules' own state (src/core/hanukkah/menorah.ts): candles
 * in first (on Hard from the right), then the shamash, then the candles lit (on Hard from the left).
 */
export function menorahPicks(m: Menorah, tap: (fb: Feedback, shamash: boolean) => ReturnType<Pick['tap']>): Pick[] {
  if (m.nightComplete) m.nextNight();
  const picks: Pick[] = [];
  if (m.phase !== 'light') picks.push({ right: m.phase === 'shamash', tap: () => tap(m.tapShamash(), true) });
  for (let h = 0; h < HOLDERS; h++) {
    if (m.phase === 'place' ? m.placed.has(h) : m.lit.has(h)) continue;
    const right = m.phase === 'place' ? !m.ordered || h === m.nextHolder : m.phase === 'light' && m.placed.has(h) && (!m.ordered || h === m.nextCandle);
    picks.push({ right, tap: () => tap(m.tapHolder(h), false) });
  }
  return picks;
}

export const menorah: Driver = {
  open(_level, mode, rng) {
    const m = new Menorah(mode, rng);
    return seat(() => m.phase === 'finished', () => menorahPicks(m, (fb) => react(fb)));
  },
};

export const dreidel: Driver = {
  open(_level, mode, rng) {
    const d = new DreidelRules(mode, rng);
    return seat(() => d.phase === 'finished', () => {
      // The spin is not judged, and the cards are not there before it.
      if (d.phase === 'spin') d.spin();
      const want = LETTER_MOVE[d.letter!];
      return d.choices.map((m) => ({ right: m === want, tap: () => react(d.choose(m)) }));
    });
  },
};

/** She taps about this often; the pan cooks meanwhile. */
const TAP_MS = 700;

export const latkes: Driver = {
  open(_level, mode) {
    const l = new LatkesRules(mode);
    const tools = ['grate', 'mix', 'scoop'] as const;
    return seat(() => l.score.done, () => {
      l.tick(TAP_MS);
      // A child who knows waits for a latke to turn golden: time goes by until there is something to do.
      while (l.step === 'fry' && !l.pan.some((p) => p.state === 'golden')) l.tick(100);
      const picks: Pick[] = tools.map((t) => ({ right: t === l.step, tap: () => react(l.use(t)) }));
      l.pan.forEach((p, i) => {
        if (p.state === 'pale' || p.state === 'golden') picks.push({ right: p.state === 'golden', tap: () => react(l.flip(i)) });
      });
      for (const t of ['applesauce', 'sour-cream'] as const) picks.push({ right: l.step === 'topping', tap: () => react(l.addTopping(t)) });
      return picks;
    });
  },
};

export const coloring: NotPlayed = {
  why: 'free',
  reason: 'any crayon on any part is right; the one thing the rules call wrong is a tap on the picture before a crayon is picked (ColoringGame.tapAt, src/core/activities/coloring.ts)',
};

export const hanukkahColoring: NotPlayed = {
  why: 'free',
  reason: 'any crayon on any part is right; the one thing the rules call wrong is a tap beside the picture (Coloring.tap, src/core/hanukkah/coloring.ts)',
};
