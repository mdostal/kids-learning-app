import Phaser from 'phaser';
import { line } from '../../../content';
import { LetterPairs } from '../../../core/activities/letters/letter-pairs';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawLetter } from './draw';
import { nameLine, Points } from './kit';
import { POT, potAt, SEED, SEED_R } from './layout';

/**
 * Letter pairs (SP-02): a seed with a small letter, pots with capitals. Drag
 * the seed into the pot with its capital partner (or tap the pot) and it sprouts.
 */
export class LetterPairsView implements ActivityView {
  private readonly game: LetterPairs;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private seed: Phaser.GameObjects.Container | null = null;
  private pots: { letter: string; at: { x: number; y: number }; g: Phaser.GameObjects.Graphics }[] = [];

  constructor(private readonly s: ActivityScene) {
    this.game = new LetterPairs(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.input.dragDistanceThreshold = 12;
    s.input.on(Phaser.Input.Events.DRAG, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container, x: number, y: number) => {
      if (!this.s.locked) obj.setPosition(x, y);
    });
    s.input.on(Phaser.Input.Events.DRAG_END, () => this.drop());
    this.showRound();
  }

  intro(): string[] {
    return [line('letters.pairs.intro'), ...this.ask()];
  }

  private ask(): string[] {
    const r = this.game.current;
    return r ? [line('letters.pairs.ask'), nameLine(r.answer)] : [];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const r = this.game.current;
    if (!r) return;
    markState('letter', r.answer);
    this.pots = r.choices.map((letter, i) => {
      const at = potAt(i, r.choices.length);
      const g = this.s.add.graphics({ x: at.x, y: at.y });
      const w = POT.width;
      const h = POT.height;
      g.fillStyle(Palette.coral, 1).lineStyle(6, Palette.ink, 1);
      g.beginPath();
      g.moveTo(-w / 2 + 14, -h / 2 + 30);
      g.lineTo(w / 2 - 14, -h / 2 + 30);
      g.lineTo(w / 2 - 34, h / 2);
      g.lineTo(-w / 2 + 34, h / 2);
      g.closePath();
      g.fillPath().strokePath();
      g.fillStyle(Palette.coral, 1).fillRoundedRect(-w / 2, -h / 2, w, 40, 12);
      g.lineStyle(6, Palette.ink, 1).strokeRoundedRect(-w / 2, -h / 2, w, 40, 12);
      drawLetter(g, letter.toUpperCase(), 0, 26, 1, Palette.cream);
      const zone = tapZone(this.s, at.x, at.y, w, h, () => this.answer(letter)).setName(`pot-${letter}`);
      this.roundObjects.push(g, zone);
      return { letter, at, g };
    });
    const sg = this.s.add.graphics();
    sg.fillStyle(Palette.potato, 1).fillEllipse(0, 0, SEED_R * 2, SEED_R * 2.3);
    sg.lineStyle(6, Palette.woodDark, 1).strokeEllipse(0, 0, SEED_R * 2, SEED_R * 2.3);
    sg.fillStyle(Palette.leaf, 1).fillEllipse(14, -SEED_R * 1.15 - 6, 34, 18);
    drawLetter(sg, r.answer, 0, 4, 1.05);
    this.seed = this.s.add.container(SEED.x, SEED.y, [sg]).setSize(SEED_R * 2 + 20, SEED_R * 2.3 + 20).setName(`seed-${r.answer}`);
    this.seed.setInteractive({ useHandCursor: true, draggable: true });
    this.seed.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (!this.s.locked) this.s.say(nameLine(r.answer));
    });
    this.seed.setScale(0);
    this.s.tweens.add({ targets: this.seed, scale: 1, duration: 300, ease: 'Back.easeOut' });
    this.roundObjects.push(this.seed);
    this.points.set(this.game.points);
    const target = this.pots.find((p) => p.letter === r.answer)!;
    this.s.setTarget(target.at.x, target.at.y);
  }

  /** The seed let go: over a pot it answers; anywhere else it floats back. */
  private drop(): void {
    const seed = this.seed;
    if (!seed || this.s.locked) return;
    const pot = this.pots.find((p) => Math.abs(seed.x - p.at.x) < POT.width / 2 + 20 && Math.abs(seed.y - p.at.y) < POT.height / 2 + 40);
    if (pot) this.answer(pot.letter);
    else this.goHome();
  }

  private goHome(): void {
    if (this.seed) this.s.tweens.add({ targets: this.seed, x: SEED.x, y: SEED.y, duration: 220, ease: 'Quad.easeOut' });
  }

  private answer(letter: string): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const out = this.game.answer(letter);
    this.s.feedback(out, {
      answer: letter,
      say: [line('letters.pairs.again'), nameLine(r.answer)],
      show: () => {
        const at = this.pots.find((p) => p.letter === r.answer)?.at;
        if (at) this.s.glow(at.x, at.y, POT.width / 2 + 20);
      },
    });
    if (out.verdict === 'wrong') {
      this.goHome();
      const pot = this.pots.find((p) => p.letter === letter);
      if (pot) this.s.shake(pot.g);
      return;
    }
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    const pot = this.pots.find((p) => p.letter === r.answer)!;
    // The seed drops into its pot and a sprout pops up.
    this.s.tweens.add({ targets: this.seed, x: pot.at.x, y: pot.at.y - 60, scale: 0.4, alpha: 0, duration: 320, ease: 'Quad.easeIn' });
    const sprout = this.s.add.graphics({ x: pot.at.x, y: pot.at.y - POT.height / 2 });
    sprout.lineStyle(10, Palette.leafDark, 1).lineBetween(0, 0, 0, -70);
    sprout.fillStyle(Palette.leaf, 1).fillEllipse(-22, -60, 44, 24).fillEllipse(22, -74, 44, 24);
    sprout.setScale(0);
    this.roundObjects.push(sprout);
    this.s.tweens.add({ targets: sprout, scale: 1, delay: 300, duration: 300, ease: 'Back.easeOut' });
    if (out.done) {
      // The sprout is on its way up; the "all done" cue is already showing.
      this.s.time.delayedCall(350, () => this.s.finish(line('letters.pairs.done')));
      return;
    }
    this.s.praise();
    this.s.time.delayedCall(1300, () => {
      this.s.locked = false;
      this.showRound();
      this.s.hear(this.ask());
    });
  }
}
