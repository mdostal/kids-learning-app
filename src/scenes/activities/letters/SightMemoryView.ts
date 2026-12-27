import { line } from '../../../content';
import { SightMemory } from '../../../core/activities/letters/sight-memory';
import { SIGHT_PICTURES } from '../../../core/activities/letters/sight';
import { Palette } from '../../../core/palette';
import { SaidInTurn } from '../../../core/saidInTurn';
import { Tones } from '../../../core/sound';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawDots } from '../numbers/kit';
import { FlipCard, PairLooks } from '../pairLooks';
import { drawWord, wordWidth } from './draw';
import { Points, roundBox, sightLine } from './kit';
import { memoryCard, memoryCardAt } from './layout';

/**
 * Sight word memory (SP-13): word cards face down; turn two at a time. A
 * pair stays up and its word is read. Two cards that do not match just flip
 * back: no hint sound and no hint line, and a press on another card flips them
 * back at once. Help comes late and by the size of the board (backlog t-118;
 * src/core/activities/pairs.ts): 14 misses on 8 cards, 21 on 12. First every
 * face-down card shows for a moment, then the partner of her first card
 * glows, silently. Nothing here holds a tap but the opening and that look: a
 * card's word and "A match!" are said as she plays on.
 *
 * The word is what this game teaches, so a word is never cut by the next
 * card's word (src/core/saidInTurn.ts): a word that comes while another is
 * being said waits its turn. A found pair's word is always said, however
 * fast she finds the next; of the plain cards' words one at most waits;
 * "A match!" is left out when its word has to wait; and a card that has
 * flipped back by the time its turn comes is not said. The last pair's word
 * waits its turn too, and the game ends after it.
 */

/** The game ends this long after the last pair's word began, said out or not. */
const LAST_WORD_MS = 3500;
/** While the last word still waits its turn: how often to look whether it has begun. */
const LAST_WORD_LOOK_MS = 250;

export class SightMemoryView implements ActivityView {
  private readonly game: SightMemory;
  private readonly points: Points;
  private readonly cards: FlipCard[] = [];
  private readonly looks: PairLooks;
  /** The cards' words, said in turn through the panel's own chain of lines. */
  private readonly said: SaidInTurn;

  constructor(private readonly s: ActivityScene) {
    this.said = new SaidInTurn({
      speaking: () => s.svc.lines.speaking?.id ?? null,
      chain: (ids, then) => s.sayChain(ids, then),
    });
    this.game = new SightMemory(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.findsPairs();
    const n = this.game.cards.length;
    const { width: w, height: h } = memoryCard(n);
    this.game.cards.forEach((card, i) => {
      const at = memoryCardAt(i, n);
      const back = s.add.image(0, 0, Tex.CardBack).setDisplaySize(w, h);
      const g = s.add.graphics();
      roundBox(g, 0, 0, w, h, Palette.cream, Palette.wood, 18);
      const pic = SIGHT_PICTURES[card.word];
      if (card.face === 'picture' && pic?.color) {
        // A patch of the color ("red": a red patch).
        const color = Palette[pic.color as keyof typeof Palette];
        g.fillStyle(color, 1).fillRoundedRect(-w / 2 + 24, -h / 2 + 30, w - 48, h - 60, 16);
        g.lineStyle(4, Palette.ink, 1).strokeRoundedRect(-w / 2 + 24, -h / 2 + 30, w - 48, h - 60, 16);
      } else if (card.face === 'picture' && pic?.dots) {
        drawDots(g, pic.dots, 0, 0, Math.min(16, (w - 30) / 9.8));
      } else {
        drawWord(g, card.word, 0, 0, Math.min(0.75, (w - 30) / wordWidth(card.word, 1)));
      }
      this.cards.push(new FlipCard(s, at.x, at.y, [back], [g]));
      tapZone(s, at.x, at.y, w, h, () => this.press(i)).setName(`card-${i}`);
    });
    markState('cards', String(n));
    markState('wordsWaited', 0);
    this.looks = new PairLooks(s, this.game.board, {
      draw: (help) => this.draw(help),
      spot: (i) => ({ ...memoryCardAt(i, n), width: w, height: h }),
      cards: this.cards,
    });
  }

  intro(): string[] {
    return [this.game.config.pictures ? line('letters.sightmemory.intro-pictures') : line('letters.sightmemory.intro')];
  }

  /** Turn every card to the side the rules have it on. */
  private draw(help = false): void {
    const how = this.looks.how(help);
    this.cards.forEach((card, i) => card.show(this.game.faceUp(i), how));
  }

  private press(i: number): void {
    const card = this.game.cards[i];
    const turn = this.looks.press(i, () => this.game.press(i));
    if (!turn) return;
    this.draw(turn.help === 'look');
    if (turn.kind !== 'match') {
      // A card turned, the first of a turn or the second of a miss: nothing is judged.
      this.s.svc.sound.play(Tones.tap);
      // The card says its word (level 1). It holds no tap: the next card may be turned while it is
      // said, and that card's word waits for this one to end (if the card is still up by then).
      if (this.game.config.speak) this.said.word(sightLine(card.word), () => this.game.faceUp(i));
      markState('wordsWaited', this.said.waited);
      this.looks.after(turn);
      return;
    }
    this.looks.answer(turn);
    this.looks.after(turn);
    this.points.set(this.game.points);
    for (const j of [i, this.game.partner(i)]) this.s.pop(this.cards[j].box);
    if (turn.out.done) {
      this.s.locked = true;
      this.lastWord(sightLine(card.word));
    } else this.said.pair(line('letters.sightmemory.match'), sightLine(card.word));
    markState('wordsWaited', this.said.waited);
  }

  /**
   * The last pair's word, then the end. The word waits its turn behind the words of the pairs before
   * it, so the backstop (the game must end even when a word cannot be said) runs from when the word
   * begins, not from now: a child who finds the last pairs fast still hears the last word.
   */
  private lastWord(word: string): void {
    const done = (): void => this.s.finish(line('letters.sightmemory.done'));
    let begun = false;
    this.said.pair(null, word, {
      began: () => {
        begun = true;
        this.s.time.delayedCall(LAST_WORD_MS, done);
      },
      then: done,
    });
    // Still waiting its turn: look again while the words before it are being said. If something else
    // cut them, nothing of ours is being said and the word will not come: end.
    const look = (): void => {
      if (begun) return;
      if (this.said.busy) this.s.time.delayedCall(LAST_WORD_LOOK_MS, look);
      else done();
    };
    if (!begun) this.s.time.delayedCall(LAST_WORD_LOOK_MS, look);
  }
}
