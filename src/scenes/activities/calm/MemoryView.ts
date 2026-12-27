import Phaser from 'phaser';
import { line } from '../../../content';
import { MemoryMatch } from '../../../core/activities/calm/memory';
import { Palette } from '../../../core/palette';
import { Tones } from '../../../core/sound';
import { markState } from '../../../services';
import { STICKER_TEX } from '../../stickers';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { addPicture, Points, roundBox } from '../letters/kit';
import { isCalm } from '../numbers/kit';
import { drawStamp } from './kit';
import { cardAt, cardSize } from './layout';

/** How long two cards that do not match stay face up. */
const MISS_MS = 1200;

/**
 * Memory match (CA-09): turn two cards at a time to find pairs. Card backs
 * are all the same cloud pattern; faces are sticker pictures. No move
 * counter is ever shown.
 */
export class MemoryView implements ActivityView {
  private readonly game: MemoryMatch;
  private readonly points: Points;
  private readonly backs: Phaser.GameObjects.Container[] = [];
  private readonly faces: Phaser.GameObjects.Container[] = [];

  constructor(private readonly s: ActivityScene) {
    // The panel's level counts from 0, the level table's rows from 1.
    this.game = new MemoryMatch(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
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
      this.backs.push(s.add.container(at.x, at.y, [back]));
      this.faces.push(s.add.container(at.x, at.y, [front, pic]).setVisible(false));
      tapZone(s, at.x, at.y, w, h, () => this.turn(i)).setName(`card-${i}`);
    });
    markState('cards', String(this.game.cards.length));
    this.markTarget();
  }

  intro(): string[] {
    return [line('calm.memory.intro')];
  }

  /** Flip card i to show its face (true) or its back. */
  private show(i: number, up: boolean): void {
    const face = this.faces[i];
    const back = this.backs[i];
    if (face.visible === up) return;
    if (isCalm(this.s)) {
      face.setVisible(up);
      back.setVisible(!up);
      return;
    }
    const [from, to] = up ? [back, face] : [face, back];
    this.s.tweens.add({
      targets: from,
      scaleX: 0,
      duration: 110,
      onComplete: () => {
        from.setVisible(false).setScale(1);
        to.setVisible(true).setScale(0, 1);
        this.s.tweens.add({ targets: to, scaleX: 1, duration: 110 });
      },
    });
  }

  private sync(): void {
    this.game.cards.forEach((_, i) => this.show(i, this.game.faceUp(i)));
    markState('open', this.game.open.join(','));
    markState('matched', String(this.game.matched.size));
  }

  private markTarget(): void {
    const i = this.game.open.length === 1 ? this.game.partner(this.game.open[0]) : this.game.cards.findIndex((_, j) => !this.game.matched.has(j));
    if (i < 0 || this.game.missShowing) return this.s.clearTarget();
    const at = cardAt(i, this.game.cols, this.game.rows);
    this.s.setTarget(at.x, at.y);
  }

  private turn(i: number): void {
    if (this.s.locked) return;
    const before = this.game.open.length;
    const first = this.game.open[0];
    const out = this.game.turn(i);
    if (out.verdict === 'ignored') {
      if (before === 0 && this.game.open.length === 1) {
        // The first card of a turn: it just flips over.
        this.s.svc.sound.play(Tones.tap);
        this.sync();
        this.markTarget();
      }
      return;
    }
    this.s.feedback(out, {
      // The answer is the pair turned over, not the second card alone.
      answer: [first ?? i, i].sort((a, b) => a - b).join('+'),
      say: line('calm.memory.again'),
      show: () => undefined,
    });
    this.sync();
    if (out.verdict === 'wrong') {
      this.markTarget();
      const showMe = out.hint === 'show';
      this.s.time.delayedCall(MISS_MS, () => {
        this.game.hideMiss();
        this.sync();
        this.markTarget();
        // "Show me": a whole pair glows for a moment once the cards are back.
        if (showMe)
          for (const j of this.game.hint) {
            const at = cardAt(j, this.game.cols, this.game.rows);
            this.s.glow(at.x, at.y, Math.min(...Object.values(cardSize(this.game.cols, this.game.rows))) / 2);
          }
      });
      return;
    }
    this.points.set(this.game.points);
    for (const j of [i, this.game.partner(i)]) this.s.pop(this.faces[j]);
    this.markTarget();
    if (out.done) this.s.finish(line('calm.memory.done'));
    else this.s.say(line('calm.memory.match'));
  }
}
