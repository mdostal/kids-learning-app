import Phaser from 'phaser';
import { HOME_MAP, toScreen, type Pt } from '../../core/lantern/homeMap';
import type { DevPropEdit } from '../../core/lantern/devMapEditor';
import { MAP_TOYS, TOY_MS, TOY_SOUNDS, TOYLAND_KEY, toyFrame, toyTouch, type MapToy } from '../../core/lantern/toyland';
import type { Tone } from '../../core/sound';
import type { DevEditableObject } from './devMapOverlay';

/**
 * Toy Land on the home map (`MAP_TOYS`, src/core/lantern/toyland.ts): the painted wooden dogs, the peg
 * top, the music box, the yellow block and the market awnings answer a tap.
 *
 * Each toy's cut-out (the toyland sheet) is drawn over the painting where it is painted, so at rest the
 * map looks as before; under it, a patch of ground with the toy painted out, so a hop (or a Dev Mode
 * move) never shows the painted toy twice. A tap plays the toy's sound at once, then a short move;
 * under Calm or reduced motion only the sound and a soft glow. A toy still moving only answers with
 * its sound. `data-map-toys` lists them (`id:x,y`, map screen px) and `data-toy-tapped` the last tap
 * (`id:count`), for the tests and the tap sweep.
 */
export interface ToylandHost {
  scene: Phaser.Scene;
  play(tones: readonly Tone[]): boolean;
  /** Interface motion is still (Calm, or the device asks for reduced motion). */
  still(): boolean;
  /** A card, a game, a walk out or Dev Mode is up: toys do not answer. */
  busy(): boolean;
  mark(key: string, value: string): void;
}

interface ToyView {
  toy: MapToy;
  sprite: Phaser.GameObjects.Image;
  patch: Phaser.GameObjects.Image | null;
  hit: Phaser.GameObjects.Zone;
  /** Live place, turn and size (Dev Mode). */
  at: Pt;
  rotation: number;
  scale: number;
  moving: boolean;
}

/** Soft glow key made by HomeScene.makeSoftTextures (used when it exists). */
const FX_GLOW = 'lantern.fx.glow';

export class HomeToyland {
  private readonly views = new Map<string, ToyView>();
  private taps = 0;

  constructor(private readonly host: ToylandHost) {}

  create(): void {
    const { scene } = this.host;
    this.views.clear();
    if (!scene.textures.exists(TOYLAND_KEY)) {
      this.host.mark('mapToys', 'none');
      return;
    }
    for (const toy of MAP_TOYS) {
      const f = toyFrame(toy.id);
      if (!f) continue;
      const pf = toyFrame(`${toy.id}.patch`);
      const painted = toScreen(toy.painted);
      const patch = pf ? scene.add.image(painted.x, painted.y, TOYLAND_KEY, pf.index).setScale(HOME_MAP.scale / pf.res) : null;
      const sprite = scene.add.image(0, 0, TOYLAND_KEY, f.index).setName(`toy-${toy.id}`);
      const hit = scene.add.zone(0, 0, 10, 10).setName(`toy-${toy.id}-touch`).setInteractive({ useHandCursor: true });
      const view: ToyView = { toy, sprite, patch, hit, at: { ...toy.at }, rotation: 0, scale: 1, moving: false };
      this.views.set(toy.id, view);
      this.place(view);
      hit.on(Phaser.Input.Events.POINTER_UP, () => this.tap(view));
    }
    this.markAll();
  }

  /** Draw a toy where it stands now, at its turn and size. Its depth is its top edge: whoever stands on it is drawn over it, as on the painting. */
  private place(v: ToyView): void {
    const f = toyFrame(v.toy.id)!;
    const at = toScreen(v.at);
    const top = at.y - (f.height / 2) * HOME_MAP.scale * v.scale;
    const base = (HOME_MAP.scale / f.res) * v.scale;
    v.sprite.setPosition(at.x, at.y).setScale(base).setAngle(v.rotation).setOrigin(0.5).setDepth(top);
    v.patch?.setDepth(top - 0.5);
    const hit = toScreen({ x: v.at.x + (v.toy.hit.x - v.toy.at.x) * v.scale, y: v.at.y + (v.toy.hit.y - v.toy.at.y) * v.scale });
    const size = toyTouch(v.toy, v.scale);
    v.hit.setPosition(hit.x, hit.y).setSize(size.width, size.height).setDepth(top);
    v.hit.input?.hitArea.setTo(0, 0, size.width, size.height);
  }

  private markAll(): void {
    const marks = [...this.views.values()].map((v) => {
      return `${v.toy.id}:${Math.round(v.hit.x)},${Math.round(v.hit.y)}`;
    });
    this.host.mark('mapToys', marks.join(' ') || 'none');
  }

  private tap(v: ToyView): void {
    if (this.host.busy()) return;
    this.host.play(TOY_SOUNDS[v.toy.move]);
    this.host.mark('toyTapped', `${v.toy.id}:${++this.taps}`);
    if (v.moving) return;
    v.moving = true;
    const { scene } = this.host;
    scene.time.delayedCall(TOY_MS[v.toy.move], () => {
      v.moving = false;
      this.place(v);
    });
    if (this.host.still()) {
      this.glow(v);
      return;
    }
    // Moving: drawn over whatever stands near it until it settles.
    const f = toyFrame(v.toy.id)!;
    v.sprite.setDepth(toScreen(v.at).y + (f.height / 2) * HOME_MAP.scale * v.scale + 1);
    if (v.toy.move === 'hop') this.hop(v);
    else if (v.toy.move === 'spin') this.spin(v);
    else if (v.toy.move === 'wobble') this.wobble(v);
    else if (v.toy.move === 'tune') this.tune(v);
    else this.flutter(v);
  }

  /** The base scale and the point the move turns about (the foot, or the top for an awning), with the sprite moved there. */
  private pivot(v: ToyView, foot: boolean): { base: number; x: number; y: number } {
    const f = toyFrame(v.toy.id)!;
    const at = toScreen(v.at);
    const base = (HOME_MAP.scale / f.res) * v.scale;
    const half = (f.height / 2) * HOME_MAP.scale * v.scale;
    const y = foot ? at.y + half : at.y - half;
    v.sprite.setOrigin(0.5, foot ? 1 : 0).setPosition(at.x, y);
    return { base, x: at.x, y };
  }

  /** A wooden dog wags (a quick wiggle), hops with a squash on landing, and settles. */
  private hop(v: ToyView): void {
    const { base, y } = this.pivot(v, true);
    const lift = 16 * HOME_MAP.scale * Math.max(0.6, v.scale);
    const a = v.rotation;
    this.host.scene.tweens.chain({
      targets: v.sprite,
      tweens: [
        { angle: a + 9, duration: 60, ease: 'Sine.easeOut' },
        { angle: a - 9, duration: 70, ease: 'Sine.easeInOut' },
        { angle: a, scaleY: base * 0.86, scaleX: base * 1.1, duration: 70, ease: 'Sine.easeIn' },
        { y: y - lift, scaleY: base * 1.08, scaleX: base * 0.95, duration: 170, ease: 'Quad.easeOut' },
        { y, scaleY: base * 0.9, scaleX: base * 1.08, duration: 150, ease: 'Quad.easeIn' },
        { scaleY: base, scaleX: base, duration: 110, ease: 'Back.easeOut' },
      ],
    });
    this.sparks(v, 3);
  }

  /** The peg spins like a top: its face turns round (a flip of its width) a few times, with a lean that settles. */
  private spin(v: ToyView): void {
    const { base } = this.pivot(v, true);
    const a = v.rotation;
    this.host.scene.tweens.chain({
      targets: v.sprite,
      tweens: [
        { scaleX: -base, angle: a - 6, duration: 110, ease: 'Sine.easeInOut' },
        { scaleX: base, angle: a + 6, duration: 110, ease: 'Sine.easeInOut' },
        { scaleX: -base, angle: a - 5, duration: 130, ease: 'Sine.easeInOut' },
        { scaleX: base, angle: a + 4, duration: 150, ease: 'Sine.easeInOut' },
        { scaleX: -base, angle: a - 2, duration: 180, ease: 'Sine.easeInOut' },
        { scaleX: base, angle: a, duration: 200, ease: 'Sine.easeOut' },
      ],
    });
    this.sparks(v, 4);
  }

  /** The block rocks on its bottom edge, tock-tock, and settles. */
  private wobble(v: ToyView): void {
    const { base } = this.pivot(v, true);
    const a = v.rotation;
    this.host.scene.tweens.chain({
      targets: v.sprite,
      tweens: [
        { angle: a + 3.5, scaleY: base * 1.03, duration: 120, ease: 'Sine.easeOut' },
        { angle: a - 3, scaleY: base * 0.99, duration: 160, ease: 'Sine.easeInOut' },
        { angle: a + 1.5, scaleY: base * 1.01, duration: 160, ease: 'Sine.easeInOut' },
        { angle: a, scaleY: base, duration: 150, ease: 'Sine.easeIn' },
      ],
    });
  }

  /** The music box bobs in time with its tune, and little notes of light float up. */
  private tune(v: ToyView): void {
    const { base, y } = this.pivot(v, true);
    const bob = 5 * HOME_MAP.scale * Math.max(0.6, v.scale);
    // steady-ok: `v.moving` keeps a second tap out for TOY_MS.tune (longer than this move), and place(v) then puts the toy back
    this.host.scene.tweens.add({ targets: v.sprite, y: y - bob, scaleY: base * 1.03, duration: 170, yoyo: true, repeat: 2, ease: 'Sine.easeInOut' });
    this.sparks(v, 5, 1100);
  }

  /** A stall's awning flutters in a breeze from its top edge, and the shop bell rings. */
  private flutter(v: ToyView): void {
    const { base } = this.pivot(v, false);
    const a = v.rotation;
    this.host.scene.tweens.chain({
      targets: v.sprite,
      tweens: [
        { scaleY: base * 1.08, angle: a + 1.2, duration: 120, ease: 'Sine.easeOut' },
        { scaleY: base * 1.0, angle: a - 0.8, duration: 140, ease: 'Sine.easeInOut' },
        { scaleY: base * 1.05, angle: a + 0.6, duration: 140, ease: 'Sine.easeInOut' },
        { scaleY: base * 1.01, angle: a, duration: 140, ease: 'Sine.easeInOut' },
        { scaleY: base, duration: 120, ease: 'Sine.easeIn' },
      ],
    });
    this.sparks(v, 3);
  }

  /** Little golden sparks pop out of the toy and fade (not in Calm or reduced motion). */
  private sparks(v: ToyView, n: number, ms = 420): void {
    const { scene } = this.host;
    const f = toyFrame(v.toy.id)!;
    const at = toScreen(v.at);
    const top = at.y - (f.height / 2) * HOME_MAP.scale * v.scale;
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI * 0.85 + (Math.PI * 0.7 * i) / Math.max(1, n - 1);
      const spark = scene.add.circle(at.x, top + 6, 4.5, 0xffe27a, 0.95).setDepth(at.y + 400);
      scene.tweens.add({
        targets: spark,
        x: at.x + Math.cos(ang) * 36,
        y: top + 6 + Math.sin(ang) * 30 - (ms > 600 ? 26 : 0),
        alpha: 0,
        scale: 0.3,
        delay: ms > 600 ? i * 170 : 0,
        duration: ms > 600 ? 520 : ms,
        ease: 'Quad.easeOut',
        onComplete: () => spark.destroy(),
      });
    }
  }

  /** Calm or reduced motion: no move, only a soft warm glow over the toy that fades. */
  private glow(v: ToyView): void {
    const { scene } = this.host;
    const at = toScreen(v.at);
    const f = toyFrame(v.toy.id)!;
    const size = Math.max(f.width, f.height) * HOME_MAP.scale * v.scale * 1.5;
    const glow = scene.textures.exists(FX_GLOW)
      ? scene.add.image(at.x, at.y, FX_GLOW).setDisplaySize(size, size)
      : scene.add.circle(at.x, at.y, size / 2, 0xffe9a8, 0.5);
    glow.setDepth(v.sprite.depth + 0.1).setAlpha(0.8);
    scene.tweens.add({ targets: glow, alpha: 0, duration: 600, ease: 'Sine.easeIn', onComplete: () => glow.destroy() });
  }

  /**
   * One Dev Mode handle per toy (`toy-<id>`): move, turn and resize. The baked layout (`layout`, devMapBaked.json
   * `props`) is applied on every host; Dev Mode drags the same handles. The patch stays where the toy is painted, so
   * a toy moved away leaves no painted copy behind.
   */
  getDevObjects(layout?: Readonly<Record<string, DevPropEdit>>): DevEditableObject[] {
    const out: DevEditableObject[] = [];
    for (const v of this.views.values()) {
      const id = `toy-${v.toy.id}`;
      const saved = layout?.[id];
      if (saved) {
        v.rotation = saved.rotation ?? 0;
        v.scale = saved.scale ?? 1;
        this.place(v);
      }
      const f = toyFrame(v.toy.id)!;
      const handle: DevEditableObject = {
        id,
        kind: 'prop',
        label: v.toy.label,
        pt: { x: v.at.x, y: v.at.y },
        pose: { rotation: v.rotation, scale: v.scale },
        radius: Math.max(26, Math.min(70, Math.round(Math.max(f.width, f.height) * 0.45))),
        can: { rotate: true, scale: true },
        moveTo: (pt) => {
          v.at = { x: pt.x, y: pt.y };
          handle.pt = { x: pt.x, y: pt.y };
          this.host.scene.tweens.killTweensOf(v.sprite);
          this.place(v);
          this.markAll();
        },
        transform: (t) => {
          v.rotation = t.rotation;
          v.scale = t.scale;
          handle.pose = { rotation: t.rotation, scale: t.scale };
          this.host.scene.tweens.killTweensOf(v.sprite);
          this.place(v);
          this.markAll();
        },
      };
      out.push(handle);
    }
    this.markAll();
    return out;
  }
}
