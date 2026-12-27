import { guideScale } from '../../lantern/guidePortrait';
import Phaser from 'phaser';
import { line } from '../../../content';
import { FindLetter } from '../../../core/activities/letters/find-letter';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import { thereAndBack } from '../../steady';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawLetter } from './draw';
import { nameLine, Points, roundBox, soundLine } from './kit';
import { FLOWER_R, flowerAt, SIGN } from './layout';

const PETALS = [Palette.coral, Palette.lilac, Palette.sun, Palette.berry, Palette.blue, Palette.cheek];

/** Find the letter (SP-01): capital letters grow on flowers; tap the one Nubbin asks for. */
export class FindLetterView implements ActivityView {
  private readonly game: FindLetter;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly at = new Map<string, { x: number; y: number }>();

  constructor(private readonly s: ActivityScene) {
    this.game = new FindLetter(s.mode, s.rng, s.level + 1);
    // With no sign the letter is only named: a question for the ear (src/core/listen.ts).
    s.askByEar(!this.game.showSign);
    this.points = new Points(s);
    this.showRound();
  }

  intro(): string[] {
    return [line('letters.find.intro'), ...this.ask()];
  }

  private ask(): string[] {
    const r = this.game.current;
    return r ? [line('letters.find.ask'), nameLine(r.answer)] : [];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.at.clear();
    const r = this.game.current;
    if (!r) return;
    markState('letter', r.answer);
    if (this.game.showSign) {
      // Nubbin's sign shows the letter, to match by shape.
      const post = this.s.add.graphics();
      post.fillStyle(Palette.woodDark, 1).fillRect(SIGN.x - 10, SIGN.y + 60, 20, 200);
      roundBox(post, SIGN.x, SIGN.y, 170, 160, Palette.cream, Palette.wood, 26);
      drawLetter(post, r.answer, SIGN.x, SIGN.y, 1.2);
      const guide = this.s.add.image(SIGN.x - 95, SIGN.y + 250, Tex.Guide).setScale(0.6 * guideScale(this.s)).setOrigin(0.5, 1);
      this.roundObjects.push(post, guide);
    }
    r.choices.forEach((letter, i) => {
      const { x, y } = flowerAt(i, r.choices.length, this.game.showSign);
      this.at.set(letter, { x, y });
      const g = this.s.add.graphics({ x, y });
      g.fillStyle(Palette.leafDark, 1).fillRect(-6, FLOWER_R - 10, 12, 120);
      g.fillStyle(Palette.leaf, 1).fillEllipse(24, FLOWER_R + 60, 44, 20);
      const petal = PETALS[i % PETALS.length];
      for (let p = 0; p < 8; p++) {
        const a = (p * Math.PI) / 4;
        g.fillStyle(petal, 1).fillCircle(Math.cos(a) * FLOWER_R, Math.sin(a) * FLOWER_R, 34);
      }
      g.fillStyle(Palette.white, 1).fillCircle(0, 0, FLOWER_R);
      g.lineStyle(5, Palette.ink, 0.25).strokeCircle(0, 0, FLOWER_R);
      drawLetter(g, letter, 0, 0, 1.05);
      g.setScale(0);
      this.s.tweens.add({ targets: g, scale: 1, duration: 320, delay: i * 80, ease: 'Back.easeOut' });
      const zone = tapZone(this.s, x, y, FLOWER_R * 2 + 30, FLOWER_R * 2 + 30, () => this.answer(letter, g)).setName(`flower-${letter}`);
      this.roundObjects.push(g, zone);
    });
    const at = this.at.get(r.answer)!;
    this.s.setTarget(at.x, at.y);
  }

  private answer(letter: string, flower: Phaser.GameObjects.Graphics): void {
    if (this.s.locked) return;
    const answer = this.game.current?.answer ?? '';
    const out = this.game.answer(letter);
    this.s.feedback(out, {
      say: out.hint === 'show' ? soundLine(answer) : this.game.showSign ? line('letters.find.hint') : line('letters.find.hint-hard'),
      show: () => {
        const at = this.at.get(answer);
        if (at) this.s.glow(at.x, at.y, FLOWER_R + 30);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(flower);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    thereAndBack(this.s, flower, { scale: 1.3, angle: 20 }, { duration: 180 });
    if (out.done) {
      this.s.finish(line('letters.find.done'));
      return;
    }
    this.s.praise();
    this.s.locked = true;
    this.s.time.delayedCall(1000, () => {
      this.s.locked = false;
      this.showRound();
      this.s.hear(this.ask());
    });
  }
}
