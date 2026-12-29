/**
 * Words said in turn: a word is never cut by the next word (sight word memory, rulings M10 and M12
 * of backlog t-118; docs/decisions.md 2026-12-26).
 *
 * In sight word memory the word on a card is what the game teaches, and no tap waits for it. So a
 * child who turns cards fast would hear only the clipped starts of words. Here:
 *
 * - a word asked for while another of these words is being said waits, and is said in its turn;
 * - a found pair's word is always said: nothing takes its place, and two pairs' words that wait are
 *   both said, in the order she found them;
 * - only a plain card's word (a card turned that made no pair) can be dropped: at most one of them
 *   waits, a newer one takes its place, and it gives way to its own pair's word;
 * - a pair's "A match!" is said only when nothing is being said: when its word has to wait, the
 *   word alone waits (the two cards and the tone already say it is a pair);
 * - a word is not said for a card that has flipped back by the time its turn comes (`still`).
 *
 * It says nothing by itself: it goes through the panel's own chain of lines (ActivityScene.sayChain
 * over the line player), so everything else that speaks still cuts and is cut as before, and what
 * waited behind a word that something else cut is gone. Only these words wait for each other.
 * Plain TypeScript, no Phaser.
 */

/** What it needs of the panel. */
export interface TurnVoice {
  /** The id of the line being said now, or null. */
  speaking(): string | null;
  /**
   * Say lines one after another. `then` runs when the last one has ended (at once or after a moment
   * when nothing can be said), and never when something else cut them short.
   */
  chain(ids: readonly string[], then: () => void): void;
}

interface Waiting {
  id: string;
  /** A found pair's word: never dropped. */
  pair: boolean;
  still: () => boolean;
  /** Runs when its turn has come and it begins to be said. */
  began?: () => void;
  /** Runs after it was said, or after its turn came and it was not. */
  then?: () => void;
}

export class SaidInTurn {
  /** The lines of ours being said now. */
  private mine: readonly string[] = [];
  private queue: Waiting[] = [];
  private waits = 0;

  constructor(private readonly voice: TurnVoice) {}

  /** The lines waiting their turn, the next one first. */
  get waiting(): string[] {
    return this.queue.map((w) => w.id);
  }

  /** How many times a word had to wait behind another (for the tests). */
  get waited(): number {
    return this.waits;
  }

  /** One of ours is being said now. */
  get busy(): boolean {
    const now = this.voice.speaking();
    return now !== null && this.mine.includes(now);
  }

  /**
   * A card's word. `still`: asked when its turn comes; false when the card has flipped back, and
   * then it is not said. `then` runs after it was said, or after its turn came and it was not.
   */
  word(id: string, still: () => boolean = () => true, then?: () => void): void {
    this.put([id], { id, pair: false, still, then });
  }

  /**
   * A pair found: `lead` ("A match!", or null for none) and then its word. When a word is being
   * said the word alone waits. `began` runs when the word's turn has come; `then` after it was said.
   */
  pair(lead: string | null, id: string, o: { began?: () => void; then?: () => void } = {}): void {
    this.put(lead === null ? [id] : [lead, id], { id, pair: true, still: () => true, ...o });
  }

  private put(ids: readonly string[], alone: Waiting): void {
    if (this.busy) {
      // A plain card's word that waits gives way: to a newer card's word, and to its own pair's word.
      this.queue = this.queue.filter((w) => w.pair || (alone.pair && w.id !== alone.id));
      this.queue.push(alone);
      this.waits++;
      return;
    }
    // Nothing of ours is being said (it ended, or something else cut it): whatever waited behind it is gone.
    this.queue = [];
    this.start(ids, alone);
  }

  private start(ids: readonly string[], what: Waiting): void {
    this.mine = ids;
    what.began?.();
    this.voice.chain(ids, () => {
      this.mine = [];
      what.then?.();
      for (let next = this.queue.shift(); next; next = this.queue.shift()) {
        if (next.still()) return this.start([next.id], next);
        next.then?.();
      }
    });
  }
}
