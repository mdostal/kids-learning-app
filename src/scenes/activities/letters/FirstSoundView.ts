import Phaser from 'phaser';
import { line } from '../../../content';
import { FirstSound } from '../../../core/activities/letters/first-sound';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawLetter } from './draw';
import { addPicture, phonemeLine, Points, sayThenRun, wordLine } from './kit';
import { PAD, STONE_R, stoneAt } from './layout';
import { notAnAnswer } from '../cueMarks';

/** First sound (SP-04): a picture floats up on a lily pad; tap the letter its word starts with. */
export class FirstSoundView implements ActivityView {
  private readonly game: FirstSound;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private at = new Map<string, { x: number; y: number }>();

  constructor(private readonly s: ActivityScene) {
    this.game = new FirstSound(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    const water = s.add.graphics();
    water.fillStyle(Palette.portal, 1).fillEllipse(PAD.x, PAD.y + 110, 440, 120);
    s.add.image(PAD.x, PAD.y + 70, Tex.LilyPad).setScale(2.6, 1.6);
    this.showRound();
  }

  intro(): string[] {
    const r = this.game.current;
    return r ? [line('letters.first.intro'), wordLine(r.word.word)] : [line('letters.first.intro')];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.at.clear();
    const r = this.game.current;
    if (!r) return;
    const word = r.word.word;
    markState('word', word);
    const pic = addPicture(this.s, r.word.picture, PAD.x, PAD.y - 20, 250, 230);
    const y = pic.y;
    pic.y = y + 80;
    pic.alpha = 0;
    this.s.tweens.add({ targets: pic, y, alpha: 1, duration: 400, ease: 'Quad.easeOut' });
    const zone = notAnAnswer(tapZone(this.s, PAD.x, PAD.y - 20, 260, 240, () => {
      this.s.pop(pic);
      this.s.say(wordLine(word));
    }).setName('first-picture'));
    this.roundObjects.push(pic, zone);
    r.choices.forEach((letter, i) => {
      const at = stoneAt(i, r.choices.length);
      this.at.set(letter, at);
      const g = this.s.add.graphics({ x: at.x, y: at.y });
      g.fillStyle(Palette.silver, 1).fillEllipse(0, 0, STONE_R * 2.2, STONE_R * 1.9);
      g.lineStyle(6, Palette.ink, 1).strokeEllipse(0, 0, STONE_R * 2.2, STONE_R * 1.9);
      g.fillStyle(Palette.white, 0.6).fillEllipse(-30, -36, 40, 18);
      drawLetter(g, letter, 0, 4, 1.15);
      const z = tapZone(this.s, at.x, at.y, STONE_R * 2.2, STONE_R * 1.9, () => this.answer(letter, g)).setName(`stone-${letter}`);
      this.roundObjects.push(g, z);
    });
    this.points.set(this.game.points);
    const target = this.at.get(r.answer)!;
    this.s.setTarget(target.x, target.y);
  }

  private answer(letter: string, stone: Phaser.GameObjects.Graphics): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const out = this.game.answer(letter);
    this.s.feedback(out, {
      say: [line('letters.first.again'), wordLine(r.word.word), phonemeLine(r.answer)],
      show: () => {
        const at = this.at.get(r.answer);
        if (at) this.s.glow(at.x, at.y, STONE_R + 30);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(stone);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    // The stone hops onto the pad.
    this.s.tweens.add({ targets: stone, x: PAD.x + 150, y: PAD.y + 60, scale: 0.7, duration: 420, ease: 'Quad.easeOut' });
    this.s.time.delayedCall(300, () =>
      sayThenRun(this.s, [phonemeLine(r.answer), wordLine(r.word.word)], () => {
        if (out.done) {
          this.s.finish(line('letters.first.done'));
          return;
        }
        this.s.praise();
        this.s.time.delayedCall(700, () => {
          this.s.locked = false;
          this.showRound();
          const next = this.game.current;
          if (next) this.s.hear([wordLine(next.word.word)]);
        });
      }),
    );
  }
}
