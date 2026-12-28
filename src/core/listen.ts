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
 * The question is heard (games deep dive, story 05; founder, 2026-12-25: "the first time through,
 * the instructions need to be fully listened to ... once you've heard the instructions, we can
 * interrupt it"):
 *
 * - every round's question is said and held, in every game whose question changes from round to
 *   round (`ActivityScene.hear`), not only in the letters games;
 * - the first time a child opens a game its spoken opening is heard to the end, and "heard" is then
 *   saved for that child and game. On later sittings a tap may cut the explanation short; that tap
 *   is not judged, and the round's short question is still heard before a tap counts. A voice that
 *   ends at once (a clip that failed) is not a hearing: HEARD_SHARE of the clips' length has to pass;
 * - a wait lasts as long as what is said: it ends when the voice ends, and should a voice never
 *   report its end, after the real length of the clips and a margin (src/core/clipLengths.ts), not
 *   after a fixed 12 or 25 seconds;
 * - after a wrong try the wait lasts as long as the hint, 4 seconds at most. It grows by 2 seconds,
 *   twice at most, with "Slow down. Listen first.", when the wrong tap came within 1.5 seconds of
 *   a question being heard out (`opensQuestion`: not of a card's word or a hint ending) or was the
 *   same wrong answer again (the thing tapped, or the answer the view names: `answerAt`). So from
 *   one tap to the moment a tap counts again is never more than 8 seconds. The growth starts again
 *   with each question, and there is none in Play;
 * - with the sound off nothing is said: the question's picture carries it, and taps wait one second
 *   after each round is drawn.
 *
 * A game of finding pairs (memory match, word memory, sound memory; activities/pairs.ts, backlog t-118)
 * holds its opening exactly as every game does (the first hearing to its end; in a later sitting the
 * first tap cuts the explanation short and is not a turn), so that whatever shows a child "the guide
 * is talking" means the same thing there. After the opening a press is looking, not answering, and
 * nothing holds it but the game's own look-help: not a miss, not a pair found, not a card's word
 * (`ActivityScene.findsPairs`).
 *
 * A tap that has to wait still answers (a soft sound, the guide bobs): a child never taps and gets
 * nothing back. A finger that rests on the game through a wait is not judged when it lifts.
 *
 * Plain TypeScript, no Phaser: the activity panel (ActivityScene) does the holding, on the rules here.
 */

/**
 * Almost every browser test taps straight into a game the moment it opens. They pin the wait off
 * (tests/e2e/test.ts `pinListen`); listen.spec.ts, heard.spec.ts and the sweeps leave it on.
 */
export const TEST_LISTEN_GLOBAL = '__klaTestListen';

export function listeningOn(pin: unknown = (globalThis as Record<string, unknown>)[TEST_LISTEN_GLOBAL]): boolean {
  return pin !== 'off';
}

/** After the last line ends, this long with nothing said and the wait is over (a chain's next line begins at once). */
export const QUIET_MS = 300;

/** Added to the real length of what is said: how much longer a wait lasts when a voice never reports its end. */
export const CLIP_MARGIN_MS = 1500;

/** With the sound off nothing is said: taps wait this long after a round is drawn. */
export const SOUND_OFF_MS = 1000;

/** The longest a try-again or hint line may be, and the longest a wrong try holds the next tap for it. */
export const HINT_LONGEST_MS = 4000;

/** A wrong tap this soon after taps opened was not thought about. */
export const HASTY_MS = 1500;

/** How much longer the wait gets for a hasty wrong tap or the same wrong answer again, and how many times. */
export const GROW_MS = 2000;
export const GROW_TIMES = 2;

/** Within a question, the longest from one tap to the moment a tap counts again. */
export const WRONG_LONGEST_MS = HINT_LONGEST_MS + GROW_MS * GROW_TIMES;

/** Two wrong taps on the same thing this close together are the same wrong answer again (design px). */
export const SAME_ANSWER_PX = 64;

/**
 * "Heard" means the voice reached the end. Of the lines of a wait whose clip length is known, at
 * least this share has to have been said, or it was not heard: a clip failed, or there is no voice
 * on this device and each line "ended" at once. The share is of all those lines together, so a
 * short line the game itself cut into does not unsay an opening that was otherwise said.
 */
export const HEARD_SHARE = 0.8;

/** A view that speaks for itself (it has no list of opening lines): how long its first line is given to begin. */
export const FIRST_LINE_MS = 2000;

/** How long a tune game's own judging waits after a wrong note (XylophoneView), as it did before story 05. */
export const TUNE_WRONG_MS = 2200;

/** A line as the wait needs it: its words, and its clip when it has one. */
export interface SaidLine {
  readonly text: string;
  readonly audio?: string;
}

/** A generous guess at how long words take to say (ms), for a line with no measured clip (the device's own speech). */
export function guessMs(text: string): number {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return 1200 + Math.max(1, words) * 450;
}

/** How long one line takes to say: the real length of its clip when that is known, else the guess. */
export function lineMs(line: SaidLine, clipMs: (audio: string | undefined) => number | null): number {
  return clipMs(line.audio) ?? guessMs(line.text);
}

/** The longest a wait for these lines lasts: what they take to say, one after another, and the margin. */
export function sayingMs(lines: readonly SaidLine[], clipMs: (audio: string | undefined) => number | null): number {
  return lines.reduce((sum, l) => sum + lineMs(l, clipMs), 0) + CLIP_MARGIN_MS;
}

/**
 * Why a wait ended: the voice finished, the lines ended well before their length (`short`: a clip
 * that failed with no other voice to say it), nothing was said (the sound is off), or the longest
 * time ran out.
 */
export type HoldEnd = 'heard' | 'short' | 'quiet' | 'cap';

/** What a wait is for: the game's opening, a round's question, the hint after a wrong try, a view's own sounds. */
export type HoldKind = 'opening' | 'ask' | 'wrong' | 'other';

/**
 * Whether the end of a wait is "taps opening" for the 1.5 seconds a hasty wrong tap is measured
 * from: only when a question has just been heard (the opening, a round's question). A card's word,
 * "A match!", a view's own sounds and the hint after a wrong try are not questions: a child who
 * listened to one of those to the end and then answered did not tap in haste.
 */
export function opensQuestion(kind: HoldKind): boolean {
  return kind === 'opening' || kind === 'ask';
}

/**
 * One wait, as a clock the panel drives: it is told when a line begins and ends and asked every
 * frame whether the wait is over. It ends a quiet moment after the last line (and not before
 * `floorMs`, the growth after a hasty wrong tap), or when the longest time runs out: a cap is not a
 * hearing. Unless `fixedCap`, a line that begins during the wait (the guide asked to say it again)
 * moves the cap out so that line can be said in full.
 */
export class Hold {
  private capAt: number;
  private readonly floorAt: number;
  private readonly fixedCap: boolean;
  private quietAt: number | null;
  private talking = false;
  private begun = 0;
  /** The line being said: when it began and how long its clip is (null: not known). */
  private lineFrom = 0;
  private lineKnownMs: number | null = null;
  /** Of the lines whose clip length is known: how long they are together, and how much of that was said. */
  private knownMs = 0;
  private saidMs = 0;

  constructor(now: number, o: { capMs: number; floorMs?: number; fixedCap?: boolean; quietMs?: number }) {
    const floor = o.floorMs ?? 0;
    this.floorAt = now + floor;
    this.capAt = now + Math.max(o.capMs, floor);
    this.fixedCap = o.fixedCap ?? false;
    this.quietAt = now + (o.quietMs ?? QUIET_MS);
  }

  /**
   * A line began; `ms` is how long it takes to say. `knownMs` is the real length of its clip, where
   * that is known (not a guess): such lines have to last most of their length to count as heard.
   */
  began(now: number, ms: number, knownMs: number | null = null): void {
    this.talking = true;
    this.begun++;
    this.quietAt = null;
    this.lineFrom = now;
    this.lineKnownMs = knownMs;
    if (knownMs !== null) this.knownMs += knownMs;
    if (!this.fixedCap) this.capAt = Math.max(this.capAt, now + ms + CLIP_MARGIN_MS);
  }

  /**
   * The line being said ended (or was cut off). `saidMs` is how long it was said for, when the panel
   * measured that on the wall clock (a clip plays on while a slow frame holds the panel's clock back);
   * else the time since it began.
   */
  ended(now: number, saidMs: number = now - this.lineFrom): void {
    if (!this.talking) return;
    this.talking = false;
    this.quietAt = now + QUIET_MS;
    // No more than its own length: a clip that was slow to start does not make up for one that failed.
    if (this.lineKnownMs !== null) this.saidMs += Math.max(0, Math.min(saidMs, this.lineKnownMs));
  }

  /**
   * About how much longer the wait will last, in ms, for a picture of it (the listening cue): to the
   * end of the quiet when nothing is being said, else to the end of the lines begun so far and the
   * quiet after them.
   */
  expectedLeftMs(now: number): number {
    if (!this.talking && this.quietAt !== null) return Math.max(0, Math.max(this.quietAt, this.floorAt) - now);
    // The lines begun so far, and the quiet that follows them: taps wait through that too.
    return Math.max(0, this.floorAt - now, Math.min(this.capAt, this.capAt - CLIP_MARGIN_MS + QUIET_MS) - now);
  }

  /** True once a line has been said in this wait. */
  get spoke(): boolean {
    return this.begun > 0;
  }

  /** Null while the wait goes on; else why it is over. */
  tick(now: number): HoldEnd | null {
    const said: HoldEnd = !this.begun ? 'quiet' : this.saidMs < this.knownMs * HEARD_SHARE ? 'short' : 'heard';
    if (!this.talking && this.quietAt !== null && now >= Math.max(this.quietAt, this.floorAt)) return said;
    if (now >= this.capAt) return this.talking ? 'cap' : said;
    return null;
  }
}

/** Where a tap landed: the thing it hit (any value that is the same for the same thing) and the place. */
export interface TapAt {
  readonly key: unknown;
  readonly x: number;
  readonly y: number;
}

/**
 * An answer the view names itself, for a game where the tap does not say what was answered: a flag
 * put on a bucket is the flag and the bucket, a card turned over is that card and the one before
 * it, a boat sent off is how many sit in it. Two tries are the same answer when the names are equal.
 */
export function answerAt(answer: string | number): TapAt {
  return { key: `answer:${answer}`, x: 0, y: 0 };
}

/**
 * The growing wait after wrong tries, for one question at a time. A wrong tap that came within
 * HASTY_MS of taps opening, or that landed on a wrong answer already tried in this question, makes
 * its wait GROW_MS longer, and twice that the next time: GROW_TIMES at most. A careful wrong try
 * on another answer waits no longer than its hint. `newQuestion` starts it again.
 */
export class WrongPace {
  private grown = 0;
  private tried: TapAt[] = [];

  newQuestion(): void {
    this.grown = 0;
    this.tried = [];
  }

  /**
   * A wrong try. `sinceOpenMs`: how long taps had been open (null: not known). `at`: where it landed
   * (null: not a tap, the game judged by itself). Returns how many ms longer this wait is.
   */
  wrong(sinceOpenMs: number | null, at: TapAt | null): number {
    const hasty = sinceOpenMs !== null && sinceOpenMs < HASTY_MS;
    const again = at !== null && this.tried.some((t) => t.key === at.key && Math.hypot(t.x - at.x, t.y - at.y) <= SAME_ANSWER_PX);
    if (at) this.tried.push(at);
    if (!hasty && !again) return 0;
    this.grown = Math.min(GROW_TIMES, this.grown + 1);
    return this.grown * GROW_MS;
  }
}

/**
 * How long a wrong try holds the next tap: the growth, then the hint (HINT_LONGEST_MS at most).
 * `floorMs` is the growth: the wait does not end before it, and the hint is said when it is over.
 */
export function wrongHold(hintMs: number, extraMs: number): { capMs: number; floorMs: number } {
  return { capMs: extraMs + Math.min(HINT_LONGEST_MS, hintMs + CLIP_MARGIN_MS), floorMs: extraMs };
}

/** The longest the hint waits past its time for "Slow down. Listen first." to end. */
export const SLOW_DOWN_OVERRUN_MS = 1500;

/**
 * Is it time for the hint that follows "Slow down. Listen first."? At its time (`at`, the growth
 * over), but not while that line is still being said: on a slow tablet the clip started late and
 * the hint cut its last word (the Android emulator, 2026-12-26: cut at 1.07 s of 1.61 s). A line
 * whose end is never reported holds the hint SLOW_DOWN_OVERRUN_MS at most.
 */
export function hintDue(now: number, at: number, speaking: boolean): boolean {
  return now >= at && (!speaking || now >= at + SLOW_DOWN_OVERRUN_MS);
}
