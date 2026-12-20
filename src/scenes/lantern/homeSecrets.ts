import { marks } from '../../ui/picnic';
import Phaser from 'phaser';
import { critterKey, HOME_PROP_FRAME, HOME_PROPS_KEY } from '../../core/lantern/assets';
import {
  ERRAND_HINT_MS,
  errandSpotsShown,
  errandsMark,
  errandStepDone,
  nextErrandStep,
  openTrailEdges,
  SECRET_ERRANDS,
  type Errand,
  type ErrandSpot,
  type ErrandStep,
} from '../../core/lantern/errands';
import { toyNote } from '../../core/lantern/foleyToys';
import { toScreen, type Pt, type TrailNode } from '../../core/lantern/homeMap';
import type { DevEditableObject } from './devMapOverlay';
import type { DevPropEdit } from '../../core/lantern/devMapEditor';
import { poseOf, rotateAbout } from '../../core/lantern/devMapOps';
import { DUSK_DEPTH } from '../../core/lantern/twilight';
import { HUD } from '../../core/layout';
import type { Progress } from '../../core/progress';
import { Tones, type Tone } from '../../core/sound';
import { SOUND_THINGS } from '../../core/tune';
import { heartBurst } from './heartBurst';
import { FX_GLOW_AMBER } from './homeToys';

/** Lit lantern posts glow above the dusk veil. */
const GLOW_DEPTH = DUSK_DEPTH + 4;
/** Above everything on the map, like the cards: the keepsake on its way to the sticker book. */
const FLIGHT_DEPTH = 50_000;
/** The celesta degree each lantern post plays as it lights. */
const POST_DEGREES = [0, 2, 4];
/** The owl's hoot is soft: half the usual loudness (plan §4.2). */
const OWL_HOOT: readonly Tone[] = SOUND_THINGS.owl.tones.map((t: Tone) => ({ ...t, vol: (t.vol ?? 1) * 0.5 }));
const OWLET_SIZE = 60;

export interface SecretsHost {
  scene: Phaser.Scene;
  progress: Progress;
  play(tones: readonly Tone[]): boolean;
  say(id: string): void;
  calm(): boolean;
  /** Looping motion (glows, bobs, steam) is still: Calm or the device's reduced motion (ui-redo slice 5). Calm alone when absent. */
  still?(): boolean;
  /** The level of dusk now, 0 to 1. */
  dusk(): number;
  /** A card is open, the scene is leaving, or a game is playing on the map: taps wait. */
  busy(): boolean;
  picnic(onClose: () => void): void;
  /** Walk the guide; the answer says whether that walk is still going (a tap elsewhere replaces it). */
  walkAlong(to: TrailNode, done: () => void): () => boolean;
  mark(key: string, value: string): void;
}

interface SpotView {
  state: string;
  at: Pt;
  objs: Phaser.GameObjects.GameObject[];
  view: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Zone;
  glow?: Phaser.GameObjects.Image;
}

/**
 * The secret woodland trail discoveries (plan §4.2–4.3, PANT-2652):
 * - the Pine-Needle Tea Picnic: three glinting tufts of pine needles lead up past the pine gate to
 *   a hollow stump; a shy owl hops out, a blanket tea party appears, and the teapot pours tea for two;
 * - the Winding Lantern-Post Shortcut: three unlit posts climb from the south-west bend to Sled
 *   Hill; each one lit opens the next stretch of the hidden path, and the guide walks it from then on.
 * Each tap walks the guide over first, then the spot answers. No timer and no fail state; the step
 * reached is kept. The rules are pure and tested in `errands.ts` and `homeMap.ts`.
 */
export class HomeSecrets {
  private readonly scene: Phaser.Scene;
  private readonly views = new Map<string, SpotView>();
  private readonly customPositions = new Map<string, Pt>();
  /** Turn (degrees) and size of a spot's picture and touch area, from the baked layout or Dev Mode. */
  private readonly customPoses = new Map<string, { rotation: number; scale: number }>();
  private devPreview = false;
  private hint: Phaser.GameObjects.Arc | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  /** The guide walking over to a spot: other secret taps wait. */
  private walking = false;
  private stillWalking: () => boolean = () => false;

  constructor(private readonly host: SecretsHost) {
    this.scene = host.scene;
  }

  create(): void {
    this.views.clear();
    this.walking = false;
    // A tea picnic finished on an earlier visit is ready to play again (no second sticker);
    // a finished shortcut stays lit, its path open for good.
    const p = this.host.progress;
    for (const e of SECRET_ERRANDS) {
      if (!e.unlocksEdges && (p.errandProgress(e.id)?.step ?? 0) >= e.steps.length) p.replayErrand(e.id);
    }
    this.sync();
  }

  /** Reveal hidden-until-step secret spots while Dev Map Editor is active so every prop can be repositioned. */
  setDevMode(editing: boolean): void {
    if (this.devPreview === editing) return;
    this.devPreview = editing;
    this.sync();
  }

  /** Every frame: lit posts glow brighter as dusk falls, and a walk the child replaced is let go. */
  update(): void {
    if (this.walking && !this.stillWalking()) this.walking = false;
    const glow = 0.25 + 0.7 * this.host.dusk();
    for (const v of this.views.values()) v.glow?.setAlpha(glow);
  }

  /** Live painting coordinate of a spot (including any Dev Map Editor move). */
  private spotAt(spot: ErrandSpot): Pt {
    return this.customPositions.get(spot.id) ?? spot.at;
  }

  /**
   * Handles for every secret trail prop (tufts, stump, tea picnic, lantern posts): move, turn and
   * resize. The baked layout (`layout`, devMapBaked.json `props`) is applied here on every host;
   * Dev Mode drags the same handles.
   */
  getDevObjects(layout?: Readonly<Record<string, DevPropEdit>>): DevEditableObject[] {
    const out: DevEditableObject[] = [];
    for (const errand of SECRET_ERRANDS) {
      for (const spot of errand.spots) {
        const id = `secret-${spot.id}`;
        const label = spot.kind.startsWith('tuft-')
          ? `Pine Tuft (${spot.id})`
          : spot.kind === 'stump'
            ? 'Owl Hollow Stump'
            : spot.kind === 'teapot'
              ? 'Tea Picnic Blanket'
              : `Lantern Post (${spot.id})`;
        const now = this.spotAt(spot);
        const handle: DevEditableObject = {
          id,
          kind: 'prop',
          label,
          pt: { x: now.x, y: now.y },
          pose: { ...(this.customPoses.get(spot.id) ?? { rotation: 0, scale: 1 }) },
          radius: 36,
          can: { rotate: true, scale: true },
          moveTo: (pt) => {
            this.customPositions.set(spot.id, { x: pt.x, y: pt.y });
            handle.pt = { x: pt.x, y: pt.y };
            const cur = this.views.get(spot.id);
            if (!cur) return;
            const prev = toScreen(cur.at);
            const next = toScreen(pt);
            const dx = next.x - prev.x;
            const dy = next.y - prev.y;
            cur.at = { x: pt.x, y: pt.y };
            for (const o of cur.objs) {
              const p = o as unknown as { x?: number; y?: number };
              if (typeof p.x === 'number' && typeof p.y === 'number') {
                p.x += dx;
                p.y += dy;
              }
            }
            cur.view.setDepth(next.y);
            this.markAll();
          },
          transform: (t) => {
            handle.pose = { rotation: t.rotation, scale: t.scale };
            this.customPoses.set(spot.id, { rotation: t.rotation, scale: t.scale });
            // Drawn again at the new size (glow, touch area and all).
            if (this.views.has(spot.id)) {
              this.drop(spot.id);
              this.sync();
            }
          },
        };
        const baked = layout?.[id];
        if (baked) {
          const pose = poseOf(baked);
          handle.moveTo(pose);
          if (pose.rotation !== 0 || pose.scale !== 1) handle.transform!({ rotation: pose.rotation, scale: pose.scale });
        }
        out.push(handle);
      }
    }
    return out;
  }

  // ── State ─────────────────────────────────────────────────────────────

  private step(errand: Errand): number {
    return this.host.progress.errandProgress(errand.id)?.step ?? 0;
  }

  private done(errand: Errand): boolean {
    return this.host.progress.errandProgress(errand.id)?.done ?? false;
  }

  /** Whether the step that taps this spot is already behind the child. */
  private used(errand: Errand, spot: ErrandSpot): boolean {
    const i = errand.steps.findIndex((s) => s.spot === spot.kind);
    return i >= 0 && i < this.step(errand);
  }

  /** What a spot looks like now, or null when it is not on the map. */
  private stateOf(errand: Errand, spot: ErrandSpot): string | null {
    const used = this.used(errand, spot);
    if (spot.kind.startsWith('post-')) return used || this.done(errand) ? 'lit' : 'unlit';
    if (spot.kind.startsWith('tuft-')) return used && !this.devPreview ? null : 'tuft';
    if (spot.kind === 'stump') return used ? 'owl-out' : 'stump';
    return used ? 'poured' : 'waiting';
  }

  /** Bring every spot's picture up to date with the steps done. */
  private sync(): void {
    const want = new Set<string>();
    for (const e of SECRET_ERRANDS) {
      const shownSpots = this.devPreview ? e.spots : errandSpotsShown(e, this.step(e));
      // After discovery, leave the blanket available even while the trail is replayable.
      for (const spot of e.spots) {
        if (!shownSpots.includes(spot) && !(spot.kind === 'teapot' && this.done(e))) continue;
        const state = this.stateOf(e, spot);
        if (state === null) continue;
        want.add(spot.id);
        const have = this.views.get(spot.id);
        if (have?.state === state) continue;
        this.drop(spot.id);
        this.views.set(spot.id, this.draw(e, spot, state));
      }
    }
    for (const id of [...this.views.keys()]) if (!want.has(id)) this.drop(id);
    this.restartHint();
    this.markAll();
  }

  private drop(id: string): void {
    const v = this.views.get(id);
    if (!v) return;
    for (const o of v.objs) o.destroy();
    this.views.delete(id);
  }

  // ── Drawing ───────────────────────────────────────────────────────────

  private draw(errand: Errand, spot: ErrandSpot, state: string): SpotView {
    const livePt = this.spotAt(spot);
    const at = toScreen(livePt);
    const objs: Phaser.GameObjects.GameObject[] = [];
    let glow: Phaser.GameObjects.Image | undefined;
    const view = this.picture(spot, state, at);
    const pose = this.customPoses.get(spot.id) ?? { rotation: 0, scale: 1 };
    // What stands beside the picture turns and sizes with it, as one picture (founder, 12-20).
    const by = (dx: number, dy: number): Pt => rotateAbout({ x: at.x + dx * pose.scale, y: at.y + dy * pose.scale }, at, pose.rotation);
    view.setDepth(at.y).setName(`secret-${spot.id}`);
    if (pose.scale !== 1) view.setScale(view.scaleX * pose.scale, view.scaleY * pose.scale);
    view.setAngle(pose.rotation).setData('restAngle', pose.rotation);
    objs.push(view);
    if (spot.kind.startsWith('tuft-') && !(this.host.still?.() ?? this.host.calm())) {
      // A little glint so a child spots it; calm mode keeps it still.
      const g = by(10, -18);
      const glint = this.scene.add.circle(g.x, g.y, 5 * pose.scale, 0xfffbe6).setDepth(at.y + 1);
      this.scene.tweens.add({ targets: glint, alpha: 0.15, duration: 900 + (spot.at.x % 4) * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      objs.push(glint);
    }
    if (state === 'lit') {
      const g = by(0, -46);
      glow = this.scene.add.image(g.x, g.y, FX_GLOW_AMBER).setDisplaySize(70 * pose.scale, 70 * pose.scale).setDepth(GLOW_DEPTH).setAlpha(0.25 + 0.7 * this.host.dusk()).setName(`secret-glow-${spot.id}`);
      objs.push(glow);
    }
    if (state === 'owl-out' || state === 'poured') {
      // After the stump: the owlet sits by a blanket tea party.
      if (spot.kind === 'stump') objs.push(this.owlet(by(46, 6)).setAngle(pose.rotation).setScale(this.owletScale() * pose.scale));
    }
    const cloth = this.host.progress.child.picnicCloth;
    if (spot.kind === 'teapot' && this.done(errand)) {
      const motif = cloth ? marks[cloth] : '🫖';
      const m = by(32, -36);
      objs.push(this.scene.add.text(m.x, m.y, motif, { fontSize: '38px' }).setOrigin(0.5).setDepth(GLOW_DEPTH));
      this.host.mark('picnicCloth', cloth ?? 'none');
    }
    const touch = spot.touch * Math.max(1, pose.scale);
    const h = by(0, -16);
    const hit = this.scene.add.zone(h.x, h.y, touch, touch).setDepth(GLOW_DEPTH + 1).setInteractive({ useHandCursor: true }).setName(`secret-hit-${spot.id}`);
    hit.on(Phaser.Input.Events.POINTER_UP, () => this.tap(errand, spot));
    objs.push(hit);
    return { state, at: { ...livePt }, objs, view, hit, glow };
  }

  /** The painted prop when it has loaded, else a small drawing in code. */
  private picture(spot: ErrandSpot, state: string, at: { x: number; y: number }): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
    const key = state === 'lit' ? `${spot.art}-lit` : spot.art;
    if (this.scene.textures.exists(key)) {
      const img = this.scene.add.image(at.x, at.y, key).setOrigin(0.5, 1);
      return img.setScale(Math.min(spot.touch / img.width, (spot.touch * 1.3) / img.height));
    }
    if (this.scene.textures.exists(HOME_PROPS_KEY)) {
      const frame = spot.kind.startsWith('tuft-')
        ? HOME_PROP_FRAME.pineTuft
        : spot.kind === 'stump'
          ? HOME_PROP_FRAME.hollowStump
          : spot.kind === 'teapot'
            ? HOME_PROP_FRAME.teaBlanket
            : state === 'lit'
              ? HOME_PROP_FRAME.lanternPostLit
              : HOME_PROP_FRAME.lanternPostUnlit;
      const size = spot.kind.startsWith('tuft-')
        ? 58
        : spot.kind === 'stump'
          ? 88
          : spot.kind === 'teapot'
            ? 84
            : 84;
      const originY = spot.kind === 'teapot' ? 0.65 : 0.94;
      return this.scene.add.image(at.x, at.y, HOME_PROPS_KEY, frame).setOrigin(0.5, originY).setDisplaySize(size, size);
    }
    const g = this.scene.add.graphics({ x: at.x, y: at.y });
    if (spot.kind.startsWith('tuft-')) {
      g.lineStyle(4, 0x5d7a3a, 1);
      for (let i = -3; i <= 3; i++) g.lineBetween(0, 0, i * 6, -22 + Math.abs(i) * 3);
      g.fillStyle(0x8a6a3a, 1).fillEllipse(0, 0, 26, 8);
    } else if (spot.kind === 'stump') {
      g.fillStyle(0x7a5530, 1).fillRoundedRect(-30, -40, 60, 42, 8);
      g.fillStyle(0xa47a4a, 1).fillEllipse(0, -40, 60, 16);
      g.fillStyle(0x3b2a1a, 1).fillEllipse(0, -18, 22, 26);
      if (state === 'stump') g.fillStyle(0xfff1b8, 1).fillCircle(-5, -22, 3).fillCircle(5, -22, 3);
      g.lineStyle(3, 0x3b2a1a, 1).strokeRoundedRect(-30, -40, 60, 42, 8);
    } else if (spot.kind === 'teapot') {
      g.fillStyle(0xd9534f, 1).fillRect(-46, -10, 92, 22);
      g.fillStyle(0xfff6d8, 1).fillRect(-30, -10, 16, 22).fillRect(2, -10, 16, 22).fillRect(34, -10, 12, 22);
      g.fillStyle(0x8fc1e3, 1).fillEllipse(-6, -26, 36, 28);
      g.fillStyle(0xfff6d8, 1).fillRoundedRect(18, -20, 14, 10, 3).fillRoundedRect(-36, -18, 12, 9, 3);
      g.lineStyle(3, 0x3b2a1a, 1).strokeEllipse(-6, -26, 36, 28).lineBetween(-24, -28, -34, -38);
    } else {
      // A lantern post: unlit grey glass, or lit warm gold.
      g.fillStyle(0x6b4a2b, 1).fillRect(-5, -60, 10, 60).fillRect(-16, -78, 32, 6);
      g.fillStyle(state === 'lit' ? 0xffd36b : 0x9aa3ad, 1).fillRoundedRect(-12, -72, 24, 26, 5);
      g.lineStyle(3, 0x3b2a1a, 1).strokeRoundedRect(-12, -72, 24, 26, 5);
    }
    return g;
  }

  private owlet(at: { x: number; y: number }): Phaser.GameObjects.Image | Phaser.GameObjects.Arc {
    const key = critterKey('owlet');
    if (!this.scene.textures.exists(key)) return this.scene.add.circle(at.x, at.y - 20, 20, 0x9a7a55).setStrokeStyle(3, 0x3b2a1a).setDepth(at.y).setName('secret-owlet');
    return this.scene.add.image(at.x, at.y, key).setOrigin(0.5, 1).setDepth(at.y).setName('secret-owlet');
  }

  /** The owlet's size: OWLET_SIZE across its longer side (1 for the drawing in code). */
  private owletScale(): number {
    const key = critterKey('owlet');
    if (!this.scene.textures.exists(key)) return 1;
    const f = this.scene.textures.getFrame(key);
    return Math.min(OWLET_SIZE / f.width, OWLET_SIZE / f.height);
  }

  // ── Taps ──────────────────────────────────────────────────────────────

  private tap(errand: Errand, spot: ErrandSpot): void {
    if (this.host.busy() || this.walking) return;
    const step = nextErrandStep(errand, this.host.progress.errandProgress(errand.id));
    if (!step || !errandStepDone(step, { trigger: 'tapSpot', spot: spot.kind, dusk: this.host.dusk() })) {
      if (spot.kind === 'teapot' && this.done(errand)) {
        this.host.picnic(() => {
          this.drop(spot.id);
          this.sync();
        });
        return;
      }
      this.notYet(errand, spot);
      return;
    }
    this.clearHint();
    this.host.play(Tones.tap);
    if (!spot.node) {
      this.answer(errand, spot, step);
      return;
    }
    this.walking = true;
    this.stillWalking = this.host.walkAlong(spot.node, () => {
      this.walking = false;
      this.answer(errand, spot, step);
    });
    this.markAll();
  }

  /** A spot already found (or not yet its turn) just wiggles; a lit post rings its note again. */
  private notYet(errand: Errand, spot: ErrandSpot): void {
    const v = this.views.get(spot.id);
    if (v?.state === 'lit') {
      const i = errand.spots.indexOf(spot);
      this.host.play(toyNote('celesta', POST_DEGREES[i] ?? 0, [], { calm: this.host.calm() }).body);
    } else this.host.play(Tones.tap);
    if (v && !this.host.calm()) {
      const rest = typeof v.view.getData('restAngle') === 'number' ? (v.view.getData('restAngle') as number) : 0;
      this.scene.tweens.add({ targets: v.view, angle: rest + 6, duration: 110, yoyo: true, repeat: 1, onComplete: () => v.view.setAngle(rest) });
    }
  }

  /** The guide arrived: the spot answers, the step is saved, and the next spots appear. */
  private answer(errand: Errand, spot: ErrandSpot, step: ErrandStep): void {
    if (this.used(errand, spot)) return;
    const at = toScreen(this.spotAt(spot));
    const calm = this.host.calm();
    const view = this.views.get(spot.id);
    const earned = this.host.progress.advanceErrand(errand.id);
    if (spot.kind.startsWith('tuft-')) {
      this.host.play(Tones.sparkle);
      if (view) {
        // The tuft floats away to show the way on; it is gone from the map once the tween ends.
        // Its touch goes at once, so a tap on the next tuft during the float is not lost.
        this.views.delete(spot.id);
        view.hit.destroy();
        this.scene.tweens.add({
          targets: view.objs.filter((o) => o !== view.hit),
          alpha: 0,
          y: `-=${calm ? 0 : 30}`,
          duration: 500,
          onComplete: () => {
            for (const o of view.objs) o.destroy();
          },
        });
      }
    } else if (spot.kind === 'stump') {
      this.host.play(OWL_HOOT);
    } else if (spot.kind === 'teapot') {
      this.host.play(toyNote('celesta', 0, [], { calm }).body);
      this.scene.time.delayedCall(320, () => this.host.play(toyNote('celesta', 4, [], { calm }).body));
      if (view && !calm) this.scene.tweens.add({ targets: view.view, angle: -14, duration: 380, yoyo: true });
    } else {
      const i = errand.spots.indexOf(spot);
      this.host.play(toyNote('celesta', POST_DEGREES[i] ?? 0, [], { calm }).body);
    }
    if (step.line) this.host.say(step.line);
    this.sync();
    if (this.step(errand) >= errand.steps.length) {
      heartBurst(this.scene, { x: at.x, y: at.y - 80 }, calm ? 3 : 6, GLOW_DEPTH + 2);
      if (earned) this.flyKeepsake(errand, { x: at.x, y: at.y - 80 });
    }
  }

  /** The keepsake sticker flies up into the sticker book (which stays put while the map scrolls). */
  private flyKeepsake(errand: Errand, from: { x: number; y: number }): void {
    const cam = this.scene.cameras.main;
    const x = from.x - cam.scrollX;
    const y = from.y - cam.scrollY;
    const art: Phaser.GameObjects.Image | Phaser.GameObjects.Container = this.scene.textures.exists(errand.keepsake)
      ? this.scene.add.image(x, y, errand.keepsake).setDisplaySize(72, 72)
      : this.scene.add.container(x, y, [this.scene.add.image(0, 0, FX_GLOW_AMBER).setDisplaySize(84, 84), this.scene.add.circle(0, 0, 18, 0xffd36b).setStrokeStyle(3, 0x3b2a1a)]);
    art.setScrollFactor(0).setDepth(FLIGHT_DEPTH).setName('secret-keepsake');
    this.scene.tweens.chain({
      targets: art,
      tweens: [
        { y: y - 60, duration: 260, ease: 'Quad.easeOut' },
        { x: HUD.book.x, y: HUD.book.y, scale: 0.35, duration: 700, ease: 'Cubic.easeIn' },
      ],
      onComplete: () => art.destroy(),
    });
  }

  // ── Hints and hooks ───────────────────────────────────────────────────

  /** The spot each started secret is waiting on next. */
  private nextSpots(onlyStarted: boolean): { errand: Errand; spot: ErrandSpot }[] {
    const out: { errand: Errand; spot: ErrandSpot }[] = [];
    for (const e of SECRET_ERRANDS) {
      const s = this.step(e);
      if (onlyStarted && (s === 0 || s >= e.steps.length)) continue;
      const next = e.steps[s];
      const spot = next && e.spots.find((sp) => sp.kind === next.spot);
      if (spot && this.views.has(spot.id)) out.push({ errand: e, spot });
    }
    return out;
  }

  /** After a quiet while, a breathing ring on the next spot of a secret the child has started. */
  private restartHint(): void {
    this.clearHint();
    this.hintTimer = this.scene.time.delayedCall(ERRAND_HINT_MS, () => {
      if (this.walking || this.host.busy()) return;
      const first = this.nextSpots(true)[0];
      if (!first) return;
      const at = toScreen(this.spotAt(first.spot));
      const ring = this.scene.add.circle(at.x, at.y - 16, 40, 0xffcc70, 0).setStrokeStyle(6, 0xffcc70, 0.85).setDepth(GLOW_DEPTH + 1).setName('secret-hint');
      if (!(this.host.still?.() ?? this.host.calm())) this.scene.tweens.add({ targets: ring, scale: 1.15, alpha: 0.35, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.hint = ring;
    });
  }

  private clearHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hint?.destroy();
    this.hint = null;
  }

  /** Test hooks: the spots waiting for a tap now (`id:x,y`, world screen px), the found trail stretches, and every errand's step. */
  private markAll(): void {
    const spots = this.walking ? [] : this.nextSpots(false).map(({ spot }) => {
      const at = toScreen(this.spotAt(spot));
      return `${spot.id}:${Math.round(at.x)},${Math.round(at.y - 16)}`;
    });
    this.host.mark('secretSpots', spots.join(' ') || 'none');
    this.host.mark('trailOpen', [...openTrailEdges(this.host.progress.errands)].sort().join(' ') || 'none');
    this.host.mark('errands', errandsMark(this.host.progress.errands) || 'none');
  }
}
