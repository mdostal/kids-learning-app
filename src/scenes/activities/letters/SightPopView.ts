import Phaser from 'phaser';
import { line } from '../../../content';
import { SightPop } from '../../../core/activities/letters/sight-pop';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { inFlight } from '../../steady';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { drawWord, wordWidth } from './draw';
import { Points, sayThenRun, sightLine } from './kit';
import { SIGHT_BUBBLE_R, SIGHT_DRIFT, sightBubbleAt } from './layout';

/** The widest a word may be inside its bubble. */
const WORD_MAX = SIGHT_BUBBLE_R * 1.6;

interface Bubble {
  word: string;
  g: Phaser.GameObjects.Graphics;
  home: { x: number; y: number };
  /** Where in its slow sway the bubble is (radians). */
  phase: number;
}

/**
 * Sight word pop (SP-12): word bubbles sway slowly around their spots. Nubbin
 * says a word; tap its bubble to pop it. The bubbles hold still while a finger
 * is down, and they never float away or pop by themselves.
 */
export class SightPopView implements ActivityView {
  private readonly game: SightPop;
  private readonly points: Points;
  private bubbles: Bubble[] = [];
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private held = false;

  constructor(private readonly s: ActivityScene) {
    this.game = new SightPop(s.mode, s.rng, s.level + 1);
    // The word to find is only said: a question for the ear (src/core/listen.ts).
    s.askByEar();
    this.points = new Points(s);
    s.input.on(Phaser.Input.Events.POINTER_DOWN, () => (this.held = true));
    s.input.on(Phaser.Input.Events.POINTER_UP, () => (this.held = false));
    s.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, () => (this.held = false));
    this.showRound();
  }

  intro(): string[] {
    const w = this.game.current?.answer;
    return w ? [line('letters.sightpop.intro'), line('letters.sightpop.find'), sightLine(w)] : [line('letters.sightpop.intro')];
  }

  update(deltaMs: number): void {
    if (this.held) return;
    for (const b of this.bubbles) {
      // A bubble shaking its "no" holds its sway until it is back: two things moving its place at once
      // would leave it beside where the shake began (the motion sweep found this under fast wrong taps).
      if (inFlight(b.g)) continue;
      b.phase += deltaMs / 1400;
      b.g.setPosition(b.home.x + Math.sin(b.phase * 0.7) * SIGHT_DRIFT * 0.5, b.home.y + Math.sin(b.phase) * SIGHT_DRIFT);
    }
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const r = this.game.current;
    if (!r) return;
    markState('word', r.answer);
    this.bubbles = r.choices.map((word, i) => {
      const home = sightBubbleAt(i, r.choices.length);
      const g = this.s.add.graphics({ x: home.x, y: home.y });
      g.fillStyle(Palette.portalLight, 0.9).fillCircle(0, 0, SIGHT_BUBBLE_R);
      g.lineStyle(6, Palette.portal, 1).strokeCircle(0, 0, SIGHT_BUBBLE_R);
      g.fillStyle(Palette.white, 1).fillCircle(-SIGHT_BUBBLE_R * 0.5, -SIGHT_BUBBLE_R * 0.5, 14);
      drawWord(g, word, 0, 0, Math.min(0.9, WORD_MAX / wordWidth(word, 1)));
      g.setScale(0);
      this.s.tweens.add({
        targets: g,
        scale: 1,
        duration: 300,
        delay: i * 90,
        ease: 'Back.easeOut',
      });
      const bubble = { word, g, home, phase: i * 1.7 };
      // The tap area covers the whole sway, so a bubble is never missed.
      const zone = tapZone(this.s, home.x, home.y, SIGHT_BUBBLE_R * 2, SIGHT_BUBBLE_R * 2 + SIGHT_DRIFT * 2, () => this.tap(bubble)).setName(`sight-${word}`);
      this.roundObjects.push(g, zone);
      return bubble;
    });
    this.points.set(this.game.points);
    const at = sightBubbleAt(r.choices.indexOf(r.answer), r.choices.length);
    this.s.setTarget(at.x, at.y);
  }

  private tap(b: Bubble): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const out = this.game.answer(b.word);
    this.s.feedback(out, {
      say: [line('letters.sightpop.again'), sightLine(r.answer)],
      show: () => {
        const at = sightBubbleAt(r.choices.indexOf(r.answer), r.choices.length);
        this.s.glow(at.x, at.y, SIGHT_BUBBLE_R + 20);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(b.g);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    markState('target', '');
    // Pop: the bubble swells and is gone, with a ring of little drops.
    this.bubbles = this.bubbles.filter((x) => x !== b);
    this.s.tweens.add({ targets: b.g, scale: 1.4, alpha: 0, duration: 220 });
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const drop = this.s.add.circle(b.g.x, b.g.y, 10, Palette.portalLight);
      this.s.tweens.add({
        targets: drop,
        x: b.g.x + Math.cos(a) * 150,
        y: b.g.y + Math.sin(a) * 150,
        alpha: 0,
        duration: 450,
        onComplete: () => drop.destroy(),
      });
    }
    const word = r.answer;
    if (out.done) {
      this.s.time.delayedCall(400, () => sayThenRun(this.s, [sightLine(word)], () => this.s.finish(line('letters.sightpop.done'))));
      return;
    }
    this.s.praise();
    this.s.time.delayedCall(700, () =>
      sayThenRun(this.s, [sightLine(word)], () => {
        this.s.locked = false;
        this.showRound();
        const next = this.game.current?.answer;
        if (next) this.s.hear([line('letters.sightpop.find'), sightLine(next)]);
      }),
    );
  }
}
