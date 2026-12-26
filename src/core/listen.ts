/**
 * Listening first (founder, 2026-12-25). A child found that tapping as fast as she could cut the
 * guide off and lit the answer up before the question had been said. So:
 *
 * - while the guide explains a game as it opens, taps on the game wait (the bar's own buttons still
 *   work: say it again, the way of playing, close);
 * - where the question is a sound or a word, taps wait until it has been said;
 * - after a wrong tap, taps wait while the sound or the hint is said again, so fast wrong taps do not
 *   count one after another;
 * - the answer is shown from the third wrong try (WRONGS_BEFORE_SHOW in activities/rules.ts).
 *
 * A tap that has to wait still answers (a soft sound, the guide bobs): a child never taps and gets
 * nothing back. With the sound off nothing is said, so nothing waits beyond a moment.
 *
 * Plain TypeScript, no Phaser: the activity panel (ActivityScene) does the holding.
 */

/**
 * Almost every browser test taps straight into a game the moment it opens. They pin the wait off
 * (tests/e2e/test.ts `pinListen`); listen.spec.ts and the motion sweep leave it on.
 */
export const TEST_LISTEN_GLOBAL = '__klaTestListen';

export function listeningOn(pin: unknown = (globalThis as Record<string, unknown>)[TEST_LISTEN_GLOBAL]): boolean {
  return pin !== 'off';
}

/** After the last line ends, this long with nothing said and the wait is over (a chain's next line begins at once). */
export const QUIET_MS = 300;

/** The longest a wrong tap makes the next tap wait, however long the hint is. */
export const WRONG_HOLD_MS = 2200;

/** The longest any one wait lasts, in case a voice never says it has finished. */
export const LONGEST_HOLD_MS = 25_000;

/** A generous guess at how long these lines take to say (ms), from their word counts: the cap on a wait. */
export function sayingTime(wordCounts: readonly number[]): number {
  const guess = wordCounts.reduce((sum, words) => sum + 1200 + Math.max(1, words) * 450, 0) + 800;
  return Math.min(LONGEST_HOLD_MS, guess);
}

/** The cap for a game's opening when its lines are not known ahead (a view that speaks for itself). */
export const OPENING_HOLD_MS = 12_000;
