import { line } from '../../../content';
import { SightMemory } from '../../../core/activities/letters/sight-memory';
import { SIGHT_PICTURES } from '../../../core/activities/letters/sight';
import { Palette } from '../../../core/palette';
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
 * card she has turned shows for a moment, then the partner of her first card
 * glows, silently. Nothing here holds a tap but the first hearing of the
 * opening and that look: a card's word and "A match!" are said as she plays on.
 */
export class SightMemoryView implements ActivityView {
  private readonly game: SightMemory;
  private readonly points: Points;
  private readonly cards: FlipCard[] = [];
  private readonly looks: PairLooks;

  constructor(private readonly s: ActivityScene) {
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
    this.looks = new PairLooks(s, this.game.board, {
      draw: (help) => this.draw(help),
      spot: (i) => ({ ...memoryCardAt(i, n), r: Math.min(w, h) / 2 }),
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
      // The card says its word (level 1). It holds no tap: the next card may be turned while it is said.
      if (this.game.config.speak) this.s.say(sightLine(card.word));
      this.looks.after(turn);
      return;
    }
    this.s.feedback(turn.out, { say: '', show: () => undefined });
    this.looks.after(turn);
    this.points.set(this.game.points);
    for (const j of [i, this.game.partner(i)]) this.s.pop(this.cards[j].box);
    if (turn.out.done) {
      this.s.locked = true;
      this.s.sayChain([sightLine(card.word)], () => this.s.finish(line('letters.sightmemory.done')));
      this.s.time.delayedCall(3500, () => this.s.finish(line('letters.sightmemory.done')));
    } else this.s.sayChain([line('letters.sightmemory.match'), sightLine(card.word)]);
  }
}
