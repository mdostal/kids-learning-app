import Phaser from 'phaser';
import { line } from '../../../content';
import { MissingLetter } from '../../../core/activities/letters/missing-letter';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawLetter, drawWord } from './draw';
import { addPicture, Points, sayThenRun, soundLine, wordLine } from './kit';
import { BUBBLE_R, bubbleAt, MISSING_PICTURE, MISSING_WORD } from './layout';
import { notAnAnswer } from '../cueMarks';

const WORD_K = 1.15;

/** Missing letter (SP-09): a word with a gap and letter bubbles; pop the one that fills the gap. */
export class MissingLetterView implements ActivityView {
  private readonly game: MissingLetter;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private gapAt = { x: 0, y: 0 };
  private bubbleXY = new Map<string, { x: number; y: number }>();

  constructor(private readonly s: ActivityScene) {
    this.game = new MissingLetter(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    this.showRound();
  }

  intro(): string[] {
    const w = this.game.current?.word.word;
    return w ? [line('letters.missing.intro'), wordLine(w)] : [line('letters.missing.intro')];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.bubbleXY.clear();
    const r = this.game.current;
    if (!r) return;
    const word = r.word.word;
    markState('word', word);
    const pic = addPicture(this.s, r.word.picture, MISSING_PICTURE.x, MISSING_PICTURE.y, 300, 260);
    const zone = notAnAnswer(tapZone(this.s, MISSING_PICTURE.x, MISSING_PICTURE.y, 300, 260, () => {
      this.s.pop(pic);
      this.s.say(wordLine(word));
    }).setName('missing-picture'));
    const g = this.s.add.graphics();
    const at = drawWord(g, word, MISSING_WORD.x, MISSING_WORD.y, WORD_K, Palette.ink, [r.gap]);
    this.gapAt = at[r.gap];
    // The gap: a dashed line where the letter fell out.
    g.lineStyle(8, Palette.coral, 1);
    for (let dx = -34; dx < 34; dx += 20) g.lineBetween(this.gapAt.x + dx, MISSING_WORD.y + 62, this.gapAt.x + dx + 12, MISSING_WORD.y + 62);
    this.roundObjects.push(pic, zone, g);

    r.choices.forEach((letter, i) => {
      const { x, y } = bubbleAt(i, r.choices.length);
      this.bubbleXY.set(letter, { x, y });
      const b = this.s.add.graphics({ x, y });
      b.fillStyle(Palette.portalLight, 1).fillCircle(0, 0, BUBBLE_R);
      b.lineStyle(6, Palette.portal, 1).strokeCircle(0, 0, BUBBLE_R);
      b.fillStyle(Palette.white, 1).fillCircle(-26, -28, 12);
      drawLetter(b, letter, 0, 4, 1.05);
      this.s.tweens.add({ targets: b, y: y - 14, duration: 900 + i * 150, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const bz = tapZone(this.s, x, y, BUBBLE_R * 2 + 20, BUBBLE_R * 2 + 30, () => this.answer(letter, b)).setName(`bubble-${letter}`);
      this.roundObjects.push(b, bz);
    });
    this.points.set(this.game.points);
    const target = this.bubbleXY.get(r.answer)!;
    this.s.setTarget(target.x, target.y);
  }

  private answer(letter: string, bubble: Phaser.GameObjects.Graphics): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const out = this.game.answer(letter);
    this.s.feedback(out, {
      say: out.hint === 'show' ? soundLine(r.answer) : line('letters.missing.hint'),
      show: () => {
        const at = this.bubbleXY.get(r.answer);
        if (at) this.s.glow(at.x, at.y, BUBBLE_R + 20);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(bubble);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    markState('target', '');
    // Pop! The letter drops into the gap.
    this.s.tweens.killTweensOf(bubble);
    this.s.tweens.add({ targets: bubble, scale: 1.4, alpha: 0, duration: 220 });
    const g = this.s.add.graphics({ x: bubble.x, y: bubble.y });
    drawLetter(g, letter, 0, 0, WORD_K, Palette.coral);
    this.roundObjects.push(g);
    this.s.tweens.add({ targets: g, x: this.gapAt.x, y: this.gapAt.y, duration: 420, ease: 'Quad.easeOut' });
    const word = r.word.word;
    if (out.done) {
      this.s.time.delayedCall(500, () => sayThenRun(this.s, [wordLine(word)], () => this.s.finish(line('letters.missing.done'))));
      return;
    }
    this.s.praise();
    this.s.time.delayedCall(900, () =>
      sayThenRun(this.s, [wordLine(word)], () => {
        this.s.locked = false;
        this.showRound();
        const next = this.game.current?.word.word;
        if (next) this.s.hear([wordLine(next)]);
      }),
    );
  }
}
