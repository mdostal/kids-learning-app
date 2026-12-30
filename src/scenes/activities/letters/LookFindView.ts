import Phaser from 'phaser';
import { line } from '../../../content';
import { LookFindGame, type LookFind } from '../../../core/activities/letters/look-find';
import { shuffle } from '../../../core/activities/rules';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { artSize } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { Points, wordLine } from './kit';
import { LOOK_LIST, LOOK_MEADOW, LOOK_SPOTS, lookListAt } from './layout';
import { notAnAnswer } from '../cueMarks';

/**
 * Look and find (SP-24): one busy painted meadow holds the things on the
 * list. Nubbin names one; tap it and it pops, fades and ticks its picture on
 * the checklist in the corner. A wrong tap says the name again (then the
 * right thing glows), never a loss. No timer. Tap the checklist to hear the
 * ask again.
 *
 * Every thing is asked for aloud, as it becomes the one wanted, and the meadow's taps wait while it is
 * said. Only the first used to be: after a find the next name was kept for the guide button and never
 * spoken, so a child who cannot read met it by tapping the list or by getting it wrong (games deep
 * dive, story 04).
 */
export class LookFindView implements ActivityView {
  private readonly game: LookFindGame;
  private readonly points: Points;
  private readonly pieces = new Map<number, Phaser.GameObjects.Image>();
  private readonly zones = new Map<number, Phaser.GameObjects.Zone>();
  private readonly ticks = new Map<number, Phaser.GameObjects.Graphics>();
  private readonly spots: { x: number; y: number }[];

  constructor(private readonly s: ActivityScene) {
    this.game = new LookFindGame(s.mode, s.rng, s.level + 1);
    // Which thing is wanted is only said: a question for the ear (src/core/listen.ts).
    s.askByEar();
    this.points = new Points(s);
    this.spots = shuffle(s.rng, LOOK_SPOTS).slice(0, this.game.finds.length);
    this.drawMeadow();
    this.drawList();
    this.game.finds.forEach((f, i) => this.placeThing(f, this.spots[i]));
    markState('things', this.game.finds.length);
    markState('found', 0);
    this.retarget();
    s.setInstruction(line('letters.lookfind.intro'));
    s.setAsk(this.ask());
  }

  intro(): string[] {
    return [line('letters.lookfind.intro'), ...this.ask()];
  }

  private ask(): string[] {
    const w = this.game.wanted;
    return w ? [line('letters.lookfind.ask'), wordLine(w.thing.name)] : [];
  }

  /** The painted meadow: flat sky, a sun, soft hills and a big rounded grass front, in palette colors. */
  private drawMeadow(): void {
    const m = LOOK_MEADOW;
    const w = m.right - m.left;
    const h = m.bottom - m.top;
    const g = this.s.add.graphics().setDepth(0);
    g.fillStyle(Palette.sky, 1).fillRoundedRect(m.left, m.top, w, h, 30);
    g.fillStyle(Palette.sun, 1).fillCircle(m.right - 90, m.top + 70, 40);
    g.fillStyle(Palette.grassDark, 1).fillEllipse(m.left + w * 0.3, m.top + h * 0.52, w * 0.7, 160);
    g.fillStyle(Palette.grassLight, 1).fillRoundedRect(m.left, m.top + h * 0.5, w, h * 0.5, { tl: 60, tr: 60, bl: 30, br: 30 });
    g.fillStyle(Palette.grass, 0.7);
    for (const [x, y, rw] of [
      [m.left + 140, m.top + h * 0.68, 130],
      [m.left + 420, m.top + h * 0.8, 170],
      [m.left + 660, m.top + h * 0.62, 120],
    ])
      g.fillEllipse(x, y, rw, rw * 0.3);
    g.lineStyle(5, Palette.ink, 0.25).strokeRoundedRect(m.left, m.top, w, h, 30);
  }

  /** The picture checklist in the corner: one small picture per thing, ticked when found. */
  private drawList(): void {
    const r = LOOK_LIST;
    const g = this.s.add.graphics();
    g.fillStyle(Palette.cream, 1).fillRoundedRect(r.left, r.top, r.right - r.left, r.bottom - r.top, 24);
    g.lineStyle(5, Palette.wood, 1).strokeRoundedRect(r.left, r.top, r.right - r.left, r.bottom - r.top, 24);
    const n = this.game.finds.length;
    this.game.finds.forEach((f, i) => {
      const at = lookListAt(i, n);
      const size = artSize(f.thing.picture);
      const k = Math.min(64 / size.width, 64 / size.height);
      // Named for the browser test, which taps a thing's picture in the list.
      this.s.add.image(at.x, at.y, f.thing.picture).setScale(k).setDepth(1).setName(`look-list-${f.thing.name}`);
      this.ticks.set(f.id, this.s.add.graphics().setDepth(2));
    });
    notAnAnswer(tapZone(this.s, (r.left + r.right) / 2, (r.top + r.bottom) / 2, r.right - r.left, r.bottom - r.top, () => {
      if (!this.s.locked) this.s.sayChain(this.ask());
    }).setName('look-list'));
  }

  private placeThing(f: LookFind, at: { x: number; y: number }): void {
    const target = this.game.config.target;
    const img = this.s.add.image(at.x, at.y, f.thing.picture);
    const a = artSize(f.thing.picture);
    const scale = target / Math.max(a.width, a.height);
    img.setScale(0).setDepth(2);
    this.s.tweens.add({ targets: img, scale, duration: 280, delay: f.id * 60, ease: 'Back.easeOut' });
    this.pieces.set(f.id, img);
    this.zones.set(f.id, tapZone(this.s, at.x, at.y, target, target, () => this.tap(f.id)).setName(`look-${f.thing.name}`));
  }

  private retarget(): void {
    const w = this.game.wanted;
    if (!w) return this.s.clearTarget();
    const img = this.pieces.get(w.id)!;
    this.s.setTarget(img.x, img.y);
    markState('want', w.thing.name);
  }

  private tick(id: number): void {
    const i = this.game.finds.findIndex((f) => f.id === id);
    const at = lookListAt(i, this.game.finds.length);
    const g = this.ticks.get(id)!;
    const x = at.x + 24;
    const y = at.y + 20;
    g.lineStyle(9, Palette.leafDark, 1).beginPath().moveTo(x - 14, y).lineTo(x - 3, y + 11).lineTo(x + 16, y - 14).strokePath();
  }

  private tap(id: number): void {
    if (this.s.locked) return;
    const want = this.game.wanted;
    const out = this.game.tap(id);
    if (out.verdict === 'ignored') return;
    const img = this.pieces.get(id)!;
    this.s.feedback(out, {
      say: [line('letters.lookfind.again'), ...(want ? [wordLine(want.thing.name)] : [])],
      show: () => {
        if (want) {
          const right = this.pieces.get(want.id)!;
          this.s.glow(right.x, right.y, this.game.config.target / 2 + 14);
        }
      },
    });
    if (out.verdict === 'wrong') return this.s.shake(img);
    // Found: it pops, joins the checklist and fades back into the meadow.
    this.s.pop(img);
    img.setAlpha(0.45);
    this.zones.get(id)!.input!.enabled = false;
    this.tick(id);
    this.points.set(this.game.points);
    markState('found', this.game.foundCount);
    if (out.done) {
      this.s.locked = true;
      this.s.clearTarget();
      this.s.sayThen(line('letters.lookfind.found'), () => this.s.finish(line('letters.lookfind.done')));
      return;
    }
    // The next thing is named now, after the praise, and taps wait until it has been.
    this.s.setAsk(this.ask());
    this.retarget();
    this.s.hear([line('letters.lookfind.found'), ...this.ask()]);
  }
}