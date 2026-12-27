/**
 * Words said in turn: a word is never cut by the next word (sight word memory, ruling M10 of
 * backlog t-118; docs/decisions.md 2026-12-26).
 *
 * In sight word memory the word on a card is what the game teaches, and no tap waits for it. So a
 * child who turns cards fast would hear only the clipped starts of words. Here:
 *
 * - a word asked for while another of these words is being said waits, and is said right after it;
 * - at most one waits: a newer word takes the waiting one's place;
 * - a pair's "A match!" is said only when nothing is being said: when its word has to wait, the
 *   word alone waits (the two cards and the tone already say it is a pair);
 * - a word is not said for a card that has flipped back by the time its turn comes (`still`).
 *
 * It says nothing by itself: it goes through the panel's own chain of lines (ActivityScene.sayChain
 * over the line player), so everything else that speaks still cuts and is cut as before. Only these
 * words wait for each other. Plain TypeScript, no Phaser.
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
  still: () => boolean;
  then?: () => void;
}

export class SaidInTurn {
  /** The lines of ours being said now. */
  private mine: readonly string[] = [];
  private next: Waiting | null = null;
  private waits = 0;

  constructor(private readonly voice: TurnVoice) {}

  /** The line waiting its turn, or null. */
  get waiting(): string | null {
    return this.next?.id ?? null;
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
    this.put([id], { id, still, then });
  }

  /** A pair found: `lead` ("A match!") and then its word. When a word is being said the word alone waits. */
  pair(lead: string, id: string, then?: () => void): void {
    this.put([lead, id], { id, still: () => true, then });
  }

  private put(ids: readonly string[], alone: Waiting): void {
    if (this.busy) {
      // A newer word takes the place of the one that was waiting.
      this.next = alone;
      this.waits++;
      return;
    }
    // Nothing of ours is being said (it ended, or something else cut it): whatever waited behind it is gone.
    this.next = null;
    this.start(ids, alone.then);
  }

  private start(ids: readonly string[], then?: () => void): void {
    this.mine = ids;
    this.voice.chain(ids, () => {
      this.mine = [];
      then?.();
      const next = this.next;
      this.next = null;
      if (!next) return;
      if (next.still()) this.start([next.id], next.then);
      else next.then?.();
    });
  }
}
