import { line } from '../../../content';
import { MemoryMatch } from '../../../core/activities/calm/memory';
import { Palette } from '../../../core/palette';
import { Tones } from '../../../core/sound';
import { markState } from '../../../services';
import { STICKER_TEX } from '../../stickers';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { addPicture, Points, roundBox } from '../letters/kit';
import { FlipCard, PairLooks } from '../pairLooks';
import { drawStamp } from './kit';
import { cardAt, cardSize } from './layout';

/**
 * Memory match (CA-09): turn two cards at a time to find pairs. Card backs
 * are all the same cloud pattern; faces are sticker pictures. No move
 * counter is ever shown.
 *
 * Two cards that do not match are looking, not a wrong answer (backlog t-118;
 * src/core/activities/pairs.ts): no hint line, no "oops", no wait. They show
 * for a moment and flip back, and a press on another card flips them back at
 * once. Help comes late (21 misses on the 12 cards): first every card she has
 * turned shows for a moment, then the partner of her first card glows.
 */
export class MemoryView implements ActivityView {
  private readonly game: MemoryMatch;
  private readonly points: Points;
  private readonly cards: FlipCard[] = [];
  private readonly looks: PairLooks;

  constructor(private readonly s: ActivityScene) {
    // The panel's level counts from 0, the level table's rows from 1.
    this.game = new MemoryMatch(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.findsPairs();
    s.setInstruction(line('calm.memory.intro'));
    const { cols, rows } = this.game;
    const { width: w, height: h } = cardSize(cols, rows);
    this.game.cards.forEach((face, i) => {
      const at = cardAt(i, cols, rows);
      const back = s.add.graphics();
      roundBox(back, 0, 0, w, h, Palette.lilac, Palette.ink, 18);
      drawStamp(back, 'cloud', 0, 0, Math.min(w, h) * 0.55, Palette.white);
      const front = s.add.graphics();
      roundBox(front, 0, 0, w, h, Palette.cream, Palette.ink, 18);
      const pic = addPicture(s, STICKER_TEX[face], 0, 0, w * 0.8, h * 0.8);
      this.cards.push(new FlipCard(s, at.x, at.y, [back], [front, pic]));
      tapZone(s, at.x, at.y, w, h, () => this.press(i)).setName(`card-${i}`);
    });
    markState('cards', String(this.game.cards.length));
    this.looks = new PairLooks(s, this.game.board, {
      draw: (help) => this.draw(help),
      spot: (i) => ({ ...cardAt(i, cols, rows), r: Math.min(w, h) / 2 }),
      cards: this.cards,
      // "Not a match. Remember where they are!": said once, with the look-help, not at every miss.
      lookLine: line('calm.memory.again'),
    });
  }

  intro(): string[] {
    return [line('calm.memory.intro')];
  }

  /** Turn every card to the side the rules have it on. */
  private draw(help = false): void {
    const how = this.looks.how(help);
    this.cards.forEach((card, i) => card.show(this.game.faceUp(i), how));
  }

  private press(i: number): void {
    const turn = this.looks.press(i, () => this.game.press(i));
    if (!turn) return;
    this.draw(turn.help === 'look');
    if (turn.kind !== 'match') {
      // A card turned, the first of a turn or the second of a miss: the same soft sound, and nothing is judged.
      this.s.svc.sound.play(Tones.tap);
      this.looks.after(turn);
      return;
    }
    this.s.feedback(turn.out, { say: '', show: () => undefined });
    this.looks.after(turn);
    this.points.set(this.game.points);
    for (const j of [i, this.game.partner(i)]) this.s.pop(this.cards[j].box);
    if (turn.out.done) this.s.finish(line('calm.memory.done'));
    else this.s.say(line('calm.memory.match'));
  }
}
