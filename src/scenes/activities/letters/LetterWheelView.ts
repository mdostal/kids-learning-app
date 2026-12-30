import Phaser from 'phaser';
import { line } from '../../../content';
import { LetterWheel } from '../../../core/activities/letters/letter-wheel';
import { ALPHABET } from '../../../core/activities/letters/words';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawLetter } from './draw';
import { addPicture, checkMark, nameLine, Points, roundBox, sayThenRun, soundLine, spelledLines, wordLine } from './kit';
import { slotAt, WHEEL, WHEEL_LETTER_R, WHEEL_PICTURE, wheelAt } from './layout';
import { notAnAnswer, playSurface } from '../cueMarks';

const SLOT = 96;

/**
 * Letter wheel (SP-07, Hard spelling): a picture and empty blocks, no letters
 * shown. Pick each letter in order from the whole alphabet on the wheel; a
 * wrong letter never fills a block.
 */
export class LetterWheelView implements ActivityView {
  private readonly game: LetterWheel;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly bubbles = new Map<string, Phaser.GameObjects.Graphics>();

  constructor(private readonly s: ActivityScene) {
    this.game = new LetterWheel(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    const wheel = s.add.graphics();
    wheel.fillStyle(Palette.grassLight, 1).fillCircle(WHEEL.x, WHEEL.y, 285);
    wheel.lineStyle(8, Palette.leafDark, 1).strokeCircle(WHEEL.x, WHEEL.y, 285);
    wheel.fillStyle(Palette.sun, 1).fillCircle(WHEEL.x, WHEEL.y, 70);
    // Twenty-six letters on one wheel: the listening cue hangs one curtain over the wheel, not one on each letter.
    playSurface(s, { x: WHEEL.x, y: WHEEL.y, w: 570, h: 570 });
    for (const letter of ALPHABET) {
      const { x, y } = wheelAt(letter);
      const g = s.add.graphics({ x, y });
      g.fillStyle(Palette.white, 1).fillCircle(0, 0, WHEEL_LETTER_R);
      g.lineStyle(4, Palette.leafDark, 1).strokeCircle(0, 0, WHEEL_LETTER_R);
      drawLetter(g, letter, 0, 0, 0.62);
      this.bubbles.set(letter, g);
      tapZone(s, x, y, WHEEL_LETTER_R * 2 + 6, WHEEL_LETTER_R * 2 + 6, () => this.pick(letter)).setName(`wheel-${letter}`);
    }
    this.showRound();
  }

  intro(): string[] {
    return [line('letters.wheel.intro'), ...this.ask()];
  }

  private ask(): string[] {
    const w = this.game.current?.word.word;
    return w ? [line('letters.wheel.ask'), wordLine(w)] : [];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const r = this.game.current;
    if (!r) return;
    const word = r.word.word;
    markState('word', word);
    markState('check', 'none');
    const pic = addPicture(this.s, r.word.picture, WHEEL_PICTURE.x, WHEEL_PICTURE.y, 300, 260);
    const zone = notAnAnswer(tapZone(this.s, WHEEL_PICTURE.x, WHEEL_PICTURE.y, 300, 260, () => {
      this.s.pop(pic);
      this.s.say(wordLine(word));
    }).setName('wheel-picture'));
    const slots = this.s.add.graphics();
    for (let i = 0; i < word.length; i++) {
      const at = slotAt(i, word.length);
      roundBox(slots, at.x, at.y, SLOT, SLOT, Palette.cream, Palette.sunDark, 20);
    }
    this.roundObjects.push(pic, zone, slots);
    this.points.set(this.game.points);
    this.updateTarget();
  }

  private updateTarget(): void {
    const next = this.game.next;
    if (!next) return;
    const at = wheelAt(next);
    this.s.setTarget(at.x, at.y);
  }

  private pick(letter: string): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const want = this.game.next;
    const slot = r.filled;
    const out = this.game.pick(letter);
    const bubble = this.bubbles.get(letter)!;
    this.s.feedback(out, {
      say: this.game.sayAgain ? soundLine(want) : line('letters.wheel.hint'),
      show: () => {
        const at = wheelAt(want);
        this.s.glow(at.x, at.y, WHEEL_LETTER_R + 16);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(bubble);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    // The letter hops from the wheel into its block.
    const from = wheelAt(letter);
    const to = slotAt(slot, r.word.word.length);
    const g = this.s.add.graphics({ x: from.x, y: from.y });
    drawLetter(g, letter, 0, 0, 0.95);
    this.roundObjects.push(g);
    this.s.tweens.add({ targets: g, x: to.x, y: to.y, duration: 380, ease: 'Quad.easeOut' });
    this.s.pop(bubble);
    if (!out.roundDone) {
      this.s.hear([nameLine(letter), line('letters.wheel.next')]);
      this.updateTarget();
      return;
    }
    this.s.locked = true;
    markState('target', '');
    const word = r.word.word;
    this.s.time.delayedCall(450, () => {
      checkMark(this.s, slotAt(0, 1).x, slotAt(0, 1).y - 130);
      sayThenRun(this.s, spelledLines(word), () => {
        if (this.game.done) {
          this.s.finish(line('letters.wheel.done'));
          return;
        }
        this.s.locked = false;
        this.showRound();
        this.s.hear(this.ask());
      });
    });
  }
}
