import { guideScale } from '../../lantern/guidePortrait';
import Phaser from 'phaser';
import { line } from '../../../content';
import { LetterDice } from '../../../core/activities/letters/letter-dice';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawLetter } from './draw';
import { nameLine, Points, roundBox, soundLine } from './kit';
import { DICE_TABLE, DIE, dieAt, SIGN } from './layout';

/** Die faces take turns through these, so neighbours differ. */
const FACES = [Palette.cream, Palette.sun, Palette.white, Palette.cheek, Palette.lilac, Palette.leaf];

/** Letter dice (SP-23): big dice tumble onto the table; tap the one showing the letter Nubbin names. */
export class LetterDiceView implements ActivityView {
  private readonly game: LetterDice;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly at = new Map<string, { x: number; y: number }>();

  constructor(private readonly s: ActivityScene) {
    this.game = new LetterDice(s.mode, s.rng, s.level + 1);
    // With no sign the letter is only named: a question for the ear (src/core/listen.ts).
    s.askByEar(!this.game.showSign);
    this.points = new Points(s);
    const table = s.add.graphics();
    roundBox(table, DICE_TABLE.x, DICE_TABLE.y, DICE_TABLE.width, DICE_TABLE.height, Palette.wood, Palette.woodDark, 18);
    this.showRound();
  }

  intro(): string[] {
    return [line('letters.dice.intro'), ...this.ask()];
  }

  private ask(): string[] {
    const r = this.game.current;
    return r ? [line('letters.dice.ask'), nameLine(r.answer)] : [];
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
      const { x, y } = dieAt(i, r.choices.length, this.game.showSign);
      this.at.set(letter, { x, y });
      const die = this.s.add.graphics({ x, y });
      // A soft shadow, the die's body with rounded corners, and a pip in each corner around the letter.
      die.fillStyle(Palette.ink, 0.15).fillRoundedRect(-DIE / 2 + 8, -DIE / 2 + 10, DIE, DIE, 24);
      roundBox(die, 0, 0, DIE, DIE, FACES[i % FACES.length]!, Palette.ink, 24);
      die.fillStyle(Palette.ink, 0.35);
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        die.fillCircle(dx! * (DIE / 2 - 18), dy! * (DIE / 2 - 18), 6);
      drawLetter(die, letter, 0, 0, 1.05);
      // Tumble in from above the table, spinning, and land at the round's tilt.
      die.setPosition(x - 60, y - 260).setAngle(-200).setAlpha(0);
      this.s.tweens.add({ targets: die, x, y, angle: r.tilts[i] ?? 0, alpha: 1, duration: 520, delay: i * 90, ease: 'Bounce.easeOut' });
      const zone = tapZone(this.s, x, y, DIE + 30, DIE + 30, () => this.answer(letter, die)).setName(`die-${letter}`);
      this.roundObjects.push(die, zone);
    });
    const at = this.at.get(r.answer)!;
    this.s.setTarget(at.x, at.y);
  }

  private answer(letter: string, die: Phaser.GameObjects.Graphics): void {
    if (this.s.locked) return;
    const answer = this.game.current?.answer ?? '';
    const out = this.game.answer(letter);
    this.s.feedback(out, {
      // First Nubbin names the letter again; then the right die glows.
      say:
        out.hint === 'show'
          ? [nameLine(answer), soundLine(answer)]
          : [this.game.showSign ? line('letters.dice.hint') : line('letters.dice.hint-hard'), nameLine(answer)],
      show: () => {
        const at = this.at.get(answer);
        if (at) this.s.glow(at.x, at.y, DIE / 2 + 30);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(die);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    // The tapped die rolls over.
    this.s.tweens.add({ targets: die, angle: die.angle + 360, scale: 1.15, duration: 420, ease: 'Cubic.easeOut' });
    if (out.done) {
      this.s.finish(line('letters.dice.done'));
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
