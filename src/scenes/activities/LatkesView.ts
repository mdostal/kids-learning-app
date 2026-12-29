import Phaser from 'phaser';
import { Latkes, type LatkeHint, type LatkeStep, type Topping } from '../../core/hanukkah/latkes';
import { Palette } from '../../core/palette';
import { line } from '../../content';
import { markState } from '../../services';
import { Tex } from '../textures';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { APPLESAUCE, BOWL, latkeAt, PAN, POTATO, SOUR_CREAM, SPOON, type Pt } from './layout';

const HINT: Readonly<Record<LatkeHint, string>> = {
  'now-grate': line('hanukkah.latkes.hint.now-grate'),
  'now-mix': line('hanukkah.latkes.hint.now-mix'),
  'now-scoop': line('hanukkah.latkes.hint.now-scoop'),
  'now-fry': line('hanukkah.latkes.hint.now-fry'),
  'now-topping': line('hanukkah.latkes.hint.now-topping'),
  enough: line('hanukkah.latkes.hint.enough'),
  'wait-golden': line('hanukkah.latkes.hint.wait-golden'),
};

/** What Nubbin says when a new step starts (the first step is in the start line). */
const STEP: Readonly<Record<Exclude<LatkeStep, 'grate'>, string>> = {
  mix: line('hanukkah.latkes.step.mix'),
  scoop: line('hanukkah.latkes.step.scoop'),
  fry: line('hanukkah.latkes.step.fry'),
  topping: line('hanukkah.latkes.step.topping'),
};

/**
 * Make latkes (rules: src/core/hanukkah/latkes.ts): grate, mix, scoop, flip
 * each latke when it turns golden, then pick a topping. The pan is pretend:
 * Nubbin says hot oil is for grown-ups before anything starts.
 */
export class LatkesView implements ActivityView {
  private readonly rules: Latkes;
  private readonly potato: Phaser.GameObjects.Image;
  private readonly bowl: Phaser.GameObjects.Image;
  private readonly shreds: Phaser.GameObjects.Image;
  private readonly spoon: Phaser.GameObjects.Image;
  private readonly toppings: Record<Topping, Phaser.GameObjects.Image>;
  private readonly glows: Phaser.GameObjects.Ellipse[] = [];
  private latkes: Phaser.GameObjects.Image[] = [];
  /** Golden latkes waiting for a flip bounce a little: "tap me". */
  private readonly bounces = new Map<number, Phaser.Tweens.Tween>();
  /** The rocking of the potato and of the bowl, kept so a new tap ends the one still going (both rest at angle 0). */
  private potatoRock?: Phaser.Tweens.Tween;
  private bowlRock?: Phaser.Tweens.Tween;
  private readonly sizzle: Phaser.GameObjects.Arc[] = [];
  private lastStep: LatkeStep;

  constructor(private readonly host: ActivityScene) {
    const scene = host;
    this.rules = new Latkes(host.mode);
    this.lastStep = this.rules.step;

    // Easy: a warm glow behind the next thing to tap (two for the toppings).
    for (let i = 0; i < 2; i++) {
      const g = scene.add.ellipse(0, 0, 190, 170, Palette.star, 0.9).setVisible(false);
      scene.tweens.add({ targets: g, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });
      this.glows.push(g);
    }

    scene.add.image(PAN.x, PAN.y, Tex.Pan).setName('pan');
    // Little bubbles in the pan once latkes are in: sizzle.
    for (let i = 0; i < 6; i++) {
      const b = scene.add.circle(PAN.x - 260 + i * 80, PAN.y + (i % 2 ? 40 : -44), 6, Palette.flameCore, 0.8).setVisible(false);
      scene.tweens.add({ targets: b, y: b.y - 10, alpha: 0.2, duration: 400 + i * 70, yoyo: true, repeat: -1 });
      this.sizzle.push(b);
    }

    this.potato = this.tool(POTATO, Tex.Potato, 'potato', () => this.use('grate', this.potato));
    this.bowl = this.tool(BOWL, Tex.Bowl, 'bowl', () => this.use('mix', this.bowl));
    this.shreds = scene.add.image(BOWL.x, BOWL.y - 30, Tex.Shreds).setVisible(false);
    this.spoon = this.tool(SPOON, Tex.Spoon, 'spoon', () => this.use('scoop', this.spoon));
    this.toppings = {
      applesauce: this.tool(APPLESAUCE, Tex.Applesauce, 'applesauce', () => this.top('applesauce')),
      'sour-cream': this.tool(SOUR_CREAM, Tex.SourCream, 'sour-cream', () => this.top('sour-cream')),
    };

    this.refresh();
  }

  /** The view talks in steps (start), so the panel has no intro of its own to say. */
  intro(): string[] {
    return [];
  }

  start(): void {
    this.host.sayThen(line('hanukkah.latkes.safe'), () => this.host.instruct(line('hanukkah.latkes.start')));
  }

  private tool(at: Pt, tex: string, name: string, onTap: () => void): Phaser.GameObjects.Image {
    const img = this.host.add.image(at.x, at.y, tex).setName(name).setInteractive({ useHandCursor: true });
    img.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, onTap);
    return img;
  }

  private use(tool: 'grate' | 'mix' | 'scoop', img: Phaser.GameObjects.Image): void {
    const fb = this.host.react(this.rules.use(tool), (h) => HINT[h], img);
    if (fb.kind !== 'right') return;
    if (tool === 'grate') {
      // The potato gets smaller with each tap; the shreds land in the bowl.
      this.potato.setScale(1 - this.rules.grated * 0.18);
      this.potatoRock?.stop();
      this.potato.setAngle(0);
      // steady-ok: guarded by hand, the rest value is angle 0 (the old rock is stopped above; both ends are fixed from/to)
      this.potatoRock = this.host.tweens.add({ targets: this.potato, angle: { from: -10, to: 10 }, duration: 70, yoyo: true, repeat: 1, onComplete: () => this.potato.setAngle(0) });
    } else if (tool === 'mix') {
      this.bowlRock?.stop();
      const level = (): void => {
        this.bowl.setAngle(0);
        this.shreds.setAngle(0);
      };
      level();
      // steady-ok: guarded by hand, the rest value is angle 0 for the bowl and the shreds in it (the old rock is stopped above; both ends are fixed from/to)
      this.bowlRock = this.host.tweens.add({ targets: [this.bowl, this.shreds], angle: { from: -8, to: 8 }, duration: 110, yoyo: true, repeat: 2, onComplete: level });
    } else this.host.pop(this.spoon);
    this.refresh();
  }

  private flip(i: number): void {
    const img = this.latkes[i];
    const fb = this.host.react(this.rules.flip(i), (h) => HINT[h], img);
    if (fb.kind !== 'right') return;
    // A flip: squash flat, swap sides, pop back.
    // steady-ok: a latke flips once (the rules ignore a second flip), and onYoyo swaps its side while it is flat
    this.host.tweens.add({ targets: img, scaleY: 0, duration: 120, yoyo: true, onYoyo: () => this.refresh() });
  }

  private top(t: Topping): void {
    const fb = this.host.react(this.rules.addTopping(t), (h) => HINT[h], this.toppings[t]);
    if (fb.kind !== 'done') return;
    this.host.pop(this.toppings[t]);
    // A dollop on every latke.
    this.latkes.forEach((l, i) => {
      const dollop = this.host.add.image(l.x, l.y - 14, t === 'applesauce' ? Tex.Applesauce : Tex.SourCream).setScale(0);
      this.host.tweens.add({ targets: dollop, scale: 0.32, duration: 260, delay: i * 90, ease: 'Back.easeOut' });
    });
    this.refresh();
    this.host.finish(line('hanukkah.latkes.done'));
  }

  update(delta: number): void {
    if (this.rules.score.done || this.rules.pan.length === 0) return;
    if (this.rules.tick(delta)) this.refresh();
  }

  private refresh(): void {
    const r = this.rules;
    this.shreds.setVisible(r.grated >= 3);

    // One image per latke in the pan; pale side up until golden; after the flip the pale side is up again until cooked.
    while (this.latkes.length < r.pan.length) {
      const i = this.latkes.length;
      const at = latkeAt(i, r.target);
      const img = this.host.add.image(at.x, at.y, Tex.LatkePale).setName(`latke-${i}`).setInteractive({ useHandCursor: true });
      img.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.flip(i));
      img.setScale(0);
      this.host.tweens.add({ targets: img, scale: 1, duration: 220, ease: 'Back.easeOut' });
      this.latkes.push(img);
    }
    r.pan.forEach((l, i) => {
      const img = this.latkes[i];
      img.setTexture(l.state === 'golden' || l.state === 'cooked' ? Tex.Latke : Tex.LatkePale);
      const bounce = this.bounces.get(i);
      if (l.state === 'golden' && !bounce) {
        this.bounces.set(i, this.host.tweens.add({ targets: img, y: img.y - 8, duration: 220, yoyo: true, repeat: -1 }));
      } else if (l.state !== 'golden' && bounce) {
        bounce.stop();
        this.bounces.delete(i);
        img.setY(latkeAt(i, r.target).y);
      }
    });
    this.sizzle.forEach((b) => b.setVisible(r.pan.length > 0 && !r.score.done));

    // Easy: glow behind the next tool.
    const glowAt: Pt[] = [];
    const next = r.glowing;
    if (next === 'grate') glowAt.push(POTATO);
    else if (next === 'mix') glowAt.push(BOWL);
    else if (next === 'scoop') glowAt.push(SPOON);
    else if (next === 'topping') glowAt.push(APPLESAUCE, SOUR_CREAM);
    this.glows.forEach((g, i) => {
      const at = glowAt[i];
      g.setVisible(!!at);
      if (at) g.setPosition(at.x, at.y);
    });

    if (r.step !== this.lastStep) {
      this.lastStep = r.step;
      if (r.step !== 'grate') this.host.instruct(STEP[r.step]);
    }
    markState('latkes', `${r.step}|${r.pan.map((l) => l.state).join(',')}`);
  }
}
