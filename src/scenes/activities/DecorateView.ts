import Phaser from 'phaser';
import { line } from '../../content';
import { DecorateGame } from '../../core/activities/decorate';
import type { XmasColor } from '../../core/activities/rules';
import { Palette } from '../../core/palette';
import { contentOf } from '../../core/progress';
import { Tex } from '../textures';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { COLOR, drawOrnament } from './shapes';
import { tapZone } from './common';

const FIND: Record<XmasColor, string> = {
  red: line('christmas.tree.find.red'),
  blue: line('christmas.tree.find.blue'),
  yellow: line('christmas.tree.find.yellow'),
  purple: line('christmas.tree.find.purple'),
  orange: line('christmas.tree.find.orange'),
};
const AGAIN: Record<XmasColor, string> = {
  red: line('christmas.tree.again.red'),
  blue: line('christmas.tree.again.blue'),
  yellow: line('christmas.tree.again.yellow'),
  purple: line('christmas.tree.again.purple'),
  orange: line('christmas.tree.again.orange'),
};

const SPOTS = {
  easy: [
    [380, 420],
    [330, 530],
    [430, 650],
  ],
  hard: [
    [380, 397],
    [332, 513],
    [428, 513],
    [320, 657],
    [440, 657],
  ],
} as const;

const R = 34;

/** Decorate the tree: tap the ornament the glowing spot wants. */
export class DecorateView implements ActivityView {
  private readonly game: DecorateGame;
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly trayAt = new Map<XmasColor, { x: number; y: number }>();

  constructor(private readonly s: ActivityScene) {
    this.game = new DecorateGame(s.mode, s.rng);
    // Hard names the colour and shows nothing: a question for the ear (src/core/listen.ts).
    s.askByEar(s.mode === 'hard');
    s.add.image(380, 785, Tex.FirTree).setOrigin(0.5, 1);
    this.ring = s.add.graphics();
    this.game.tray.forEach((color, i) => {
      const x = 720 + (i % 3) * 140;
      const y = 420 + Math.floor(i / 3) * 170;
      this.trayAt.set(color, { x, y });
      const g = s.add.graphics({ x, y });
      drawOrnament(g, 0, 0, R + 8, COLOR[color]);
      tapZone(s, x, y - 6, 120, 130, () => this.choose(color, g)).setName(`ornament-${color}`);
    });
    this.showSpot();
  }

  intro(): string[] {
    const first = this.game.target;
    const intro = this.s.mode !== 'hard' ? line('christmas.tree.intro') : line('christmas.tree.intro-hard');
    return first ? [intro, FIND[first]] : [intro];
  }

  private spot(i: number): { x: number; y: number } {
    const [x, y] = contentOf(SPOTS, this.s.mode)[i];
    return { x, y };
  }

  /** The glowing ring on the next spot (colored in Easy) and the e2e target. */
  private showSpot(): void {
    this.ring.clear();
    const want = this.game.target;
    if (!want) return;
    const { x, y } = this.spot(this.game.current);
    const color = this.game.ringShowsColor ? COLOR[want] : Palette.white;
    this.ring.lineStyle(8, color, 1).strokeCircle(x, y, R + 6);
    this.ring.lineStyle(3, Palette.ink, 0.6).strokeCircle(x, y, R + 12);
    this.s.tweens.killTweensOf(this.ring);
    this.ring.setAlpha(1);
    this.s.tweens.add({ targets: this.ring, alpha: 0.4, duration: 600, yoyo: true, repeat: -1 });
    const at = this.trayAt.get(want)!;
    this.s.setTarget(at.x, at.y);
  }

  private choose(color: XmasColor, from: Phaser.GameObjects.Graphics): void {
    if (this.s.locked) return;
    const want = this.game.target;
    const spot = this.spot(this.game.current);
    const out = this.game.choose(color);
    this.s.feedback(out, {
      say: want ? AGAIN[want] : '',
      show: () => {
        const at = want && this.trayAt.get(want);
        if (at) this.s.glow(at.x, at.y, R + 26);
      },
    });
    if (out.verdict === 'wrong') {
      this.s.shake(from);
      return;
    }
    if (out.verdict !== 'right') return;
    // A copy of the ornament hops onto the tree.
    const g = this.s.add.graphics({ x: from.x, y: from.y });
    drawOrnament(g, 0, 0, R, COLOR[color]);
    this.s.tweens.add({ targets: g, x: spot.x, y: spot.y, duration: 450, ease: 'Quad.easeOut' });
    this.showSpot();
    if (out.done) this.s.finish(line('christmas.tree.done'));
    else this.s.hear([FIND[this.game.target!]]);
  }
}
