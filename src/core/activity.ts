/**
 * Shared shape of an activity's rules (README "Done means": every activity has
 * tests for its right answer, wrong answer, hint and points).
 *
 * Rules are plain TypeScript with no Phaser import. A scene turns each
 * Feedback into sound, animation and a spoken line:
 * - right: a step was done correctly; one point.
 * - wrong: nothing is lost, the child hears a gentle hint (a hint code the
 *   scene maps to a line) and tries again. There are no failure screens.
 * - done: the last step; the activity is finished and earns its star.
 * - ignored: the tap meant nothing right now (e.g. tapping a lit candle).
 */
export type Feedback<H extends string = string> =
  | { kind: 'right' }
  | { kind: 'wrong'; hint: H }
  | { kind: 'done' }
  | { kind: 'ignored' };

/** Random numbers in [0, 1). Rules take one so tests can make them predictable. */
export type Rng = () => number;

export const RIGHT = { kind: 'right' } as const;
export const DONE = { kind: 'done' } as const;
export const IGNORED = { kind: 'ignored' } as const;
export function wrong<H extends string>(hint: H): Feedback<H> {
  return { kind: 'wrong', hint };
}

/**
 * Keeps the points and the "done" state every activity shares: a right step
 * scores a point, a wrong one never takes points away, and done happens once.
 */
export class Score {
  points = 0;
  hints = 0;
  done = false;

  apply<H extends string>(f: Feedback<H>): Feedback<H> {
    if (this.done) return IGNORED;
    if (f.kind === 'right' || f.kind === 'done') this.points++;
    if (f.kind === 'wrong') this.hints++;
    if (f.kind === 'done') this.done = true;
    return f;
  }
}

/** A shuffled copy (Fisher-Yates). */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A whole number from min to max, both included. */
export function randInt(min: number, max: number, rng: Rng): number {
  return min + Math.floor(rng() * (max - min + 1));
}
