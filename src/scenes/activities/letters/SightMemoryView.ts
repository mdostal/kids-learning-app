import Phaser from 'phaser';
import { line } from '../../../content';
import { SightMemory } from '../../../core/activities/letters/sight-memory';
import { SIGHT_PICTURES } from '../../../core/activities/letters/sight';
import { Palette } from '../../../core/palette';
import { Tones } from '../../../core/sound';
import { markState } from '../../../services';
import { artSize, Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawDots, isCalm } from '../numbers/kit';
import { drawWord, wordWidth } from './draw';
import { Points, roundBox, sightLine } from './kit';
import { memoryCard, memoryCardAt } from './layout';

/** How long two cards that do not match stay face up. */
const MISS_MS = 1300;

/**
 * Sight word memory (SP-13): word cards face down; turn two at a time. A
 * pair stays up and its word is read. Two cards that do not match just flip
 * back: no hint sound and no hint line. After three misses in a row, the
 * partner of the next first card glows, silently.
 */
export class SightMemoryView implements ActivityView {
  private readonly game: SightMemory;
  private readonly points: Points;
  private readonly backs: Phaser.GameObjects.Image[] = [];
  private readonly faces: Phaser.GameObjects.Container[] = [];

  constructor(private readonly s: ActivityScene) {
    this.game = new SightMemory(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    const n = this.game.cards.length;
    const { width: w, height: h } = memoryCard(n);
    this.game.cards.forEach((card, i) => {
      const at = memoryCardAt(i, n);
      this.backs.push(s.add.image(at.x, at.y, Tex.CardBack).setDisplaySize(w, h));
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
      this.faces.push(s.add.container(at.x, at.y, [g]).setVisible(false));
      tapZone(s, at.x, at.y, w, h, () => this.turn(i)).setName(`card-${i}`);
    });
    markState('cards', String(n));
    this.markTarget();
  }

  intro(): string[] {
    return [this.game.config.pictures ? line('letters.sightmemory.intro-pictures') : line('letters.sightmemory.intro')];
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
    // The back image is scaled to the card size; the face is drawn at full size.
    const backScale = memoryCard(this.game.cards.length).width / artSize(Tex.CardBack).width;
    const [from, to, fromScale, toScale] = up ? [back, face, backScale, 1] : [face, back, 1, backScale];
    this.s.tweens.add({
      targets: from,
      scaleX: 0,
      duration: 110,
      onComplete: () => {
        from.setVisible(false);
        from.scaleX = fromScale;
        to.setVisible(true);
        to.scaleX = 0;
        this.s.tweens.add({ targets: to, scaleX: toScale, duration: 110 });
      },
    });
  }

  private sync(): void {
    this.game.cards.forEach((_, i) => this.show(i, this.game.faceUp(i)));
    markState('open', this.game.open.join(','));
    markState('matched', String(this.game.matched.size));
  }

  /** For the e2e tests: the open card's partner, or the first card still face down. */
  private markTarget(): void {
    const g = this.game;
    const i = g.open.length === 1 ? g.partner(g.open[0]) : g.cards.findIndex((_, j) => !g.matched.has(j));
    if (i < 0 || g.missShowing) return this.s.clearTarget();
    const at = memoryCardAt(i, g.cards.length);
    this.s.setTarget(at.x, at.y);
  }

  private turn(i: number): void {
    if (this.s.locked) return;
    const card = this.game.cards[i];
    const openBefore = this.game.open.length;
    const out = this.game.turn(i);
    if (out.verdict === 'ignored') {
      if (this.game.open.length === openBefore) return; // A tap that changed nothing.
      this.s.svc.sound.play(Tones.tap);
      this.sync();
      // The card's word is heard before the next card is turned.
      if (this.game.config.speak) this.s.sayAndWait([sightLine(card.word)]);
      // After three misses in a row, the partner of this first card glows (no sound).
      const glow = this.game.glow;
      if (glow !== undefined) {
        const at = memoryCardAt(glow, this.game.cards.length);
        const { width, height } = memoryCard(this.game.cards.length);
        this.s.glow(at.x, at.y, Math.min(width, height) / 2);
      }
      this.markTarget();
      if (this.game.missShowing) {
        this.s.time.delayedCall(MISS_MS, () => {
          this.game.hideMiss();
          this.sync();
          this.markTarget();
        });
      }
      return;
    }
    this.s.feedback(out, { say: '', show: () => undefined });
    this.sync();
    this.points.set(this.game.points);
    for (const j of [i, this.game.partner(i)]) this.s.pop(this.faces[j]);
    this.markTarget();
    if (out.done) {
      this.s.locked = true;
      this.s.sayChain([sightLine(card.word)], () => this.s.finish(line('letters.sightmemory.done')));
      this.s.time.delayedCall(3500, () => this.s.finish(line('letters.sightmemory.done')));
    } else this.s.sayAndWait([line('letters.sightmemory.match'), sightLine(card.word)]);
  }
}
