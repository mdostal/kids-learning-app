import Phaser from 'phaser';
import { critterKey, STORY_PROP_FRAME, STORY_PROPS_KEY } from '../../core/lantern/assets';
import {
  ERRAND_DUSK,
  ERRAND_HINT_MS,
  errandsMark,
  errandStepDone,
  FIREFLY_ERRAND,
  lanternGlow,
  nextErrandStep,
  type ErrandSpot,
} from '../../core/lantern/errands';
import { toyNote } from '../../core/lantern/foleyToys';
import { toScreen, type Pt, type TrailNode } from '../../core/lantern/homeMap';
import type { DevEditableObject } from './devMapOverlay';
import { DUSK_DEPTH } from '../../core/lantern/twilight';
import { HUD } from '../../core/layout';
import type { Progress } from '../../core/progress';
import { Tones, type Tone } from '../../core/sound';
import { heartBurst } from './heartBurst';
import { FX_GLOW_AMBER } from './homeToys';

/** Glowing things draw above the dusk veil; the hedgehog itself stands in the scene like any critter. */
const GLOW_DEPTH = DUSK_DEPTH + 4;
/** Above everything on the map, like the cards: the keepsake on its way to the sticker book. */
const FLIGHT_DEPTH = 50_000;
/** The celesta degree each firefly plays as it reaches the lantern. */
const FIREFLY_DEGREES = [0, 2, 4];
const FIREFLY_FLIGHT_MS = 1_200;
/** How long the music hushes after goodnight before it returns to the dusk volume. */
const HUSH_MS = 8_000;
const HEDGEHOG_SIZE = 64;
/** Where the lantern hangs from the hedgehog's paw. */
const LANTERN_AT = { x: 26, y: -10 };
/** The guide walks everyone home to here, by the chick. */
const WALK_TO: TrailNode = 'plazaE';

/** Something that yawns and gets a moon at the end of the walk. */
type Sleeper = Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject;

export interface ErrandsHost {
  scene: Phaser.Scene;
  progress: Progress;
  play(tones: readonly Tone[]): boolean;
  say(id: string): void;
  calm(): boolean;
  /** Looping motion (glows, bobs, steam) is still: Calm or the device's reduced motion (ui-redo slice 5). Calm alone when absent. */
  still?(): boolean;
  /** The level of dusk now, 0 to 1, and where the dial is heading. */
  dusk(): { level: number; target: number };
  /** A card is open, the scene is leaving, or a game is playing on the map: taps wait. */
  busy(): boolean;
  /** The guide, its walk along the trails, and the others who get tucked in at the end. */
  guide(): { x: number; y: number };
  /** Walk the guide; the answer says whether that walk is still going (a tap elsewhere replaces it). */
  walkAlong(to: TrailNode, done: () => void): () => boolean;
  sleepers(): Sleeper[];
  mark(key: string, value: string): void;
}

/**
 * The Firefly Lantern Walk (plan §3.4, PANT-2651): at dusk a hedgehog with an unlit lantern waits
 * on the plaza, three fireflies bob nearby, and each one tapped drifts into the lantern. With the
 * lantern lit the hedgehog and the guide walk over to the chick, everyone yawns and gets a moon,
 * and the guide says goodnight. No timer and no fail state: turning the dial back to day fades it
 * all out, and the step reached is kept. The rules are pure and tested in `errands.ts`.
 */
export class HomeErrands {
  private readonly scene: Phaser.Scene;
  private readonly errand = FIREFLY_ERRAND;
  private readonly customPositions = new Map<string, Pt>();
  private devPreview = false;
  private shown = false;
  private hedgehog: Phaser.GameObjects.Image | null = null;
  private hedgehogHit: Phaser.GameObjects.Zone | null = null;
  private lantern: Phaser.GameObjects.Image | null = null;
  private bubble: Phaser.GameObjects.Container | null = null;
  private readonly flies = new Map<string, { img: Phaser.GameObjects.Image; hit: Phaser.GameObjects.Zone }>();
  /** Fireflies already in the lantern this play. */
  private readonly caught = new Set<string>();
  private hint: Phaser.GameObjects.Arc | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  /** Fireflies on their way to the lantern, the walk, or the goodnight: taps wait. */
  private moving = 0;
  private walking = false;
  private stillWalking: () => boolean = () => false;
  private marked = '';

  constructor(private readonly host: ErrandsHost) {
    this.scene = host.scene;
  }

  create(): void {
    this.shown = false;
    this.caught.clear();
    this.moving = 0;
    this.walking = false;
    this.marked = '';
    this.markProgress();
    this.host.mark('errandSpots', 'none');
    this.update();
  }

  /** Reveal dusk-only hedgehog & fireflies while Dev Map Editor is active so they can be repositioned. */
  setDevMode(editing: boolean): void {
    if (this.devPreview === editing) return;
    this.devPreview = editing;
    this.update();
  }

  private spotAt(spot: ErrandSpot): Pt {
    return this.customPositions.get(spot.id) ?? spot.at;
  }

  /** Dev-mode editable handles for the Firefly Lantern Walk hedgehog and fireflies. */
  getDevObjects(savedProps?: Readonly<Record<string, Pt>>): DevEditableObject[] {
    const out: DevEditableObject[] = [];
    for (const spot of this.errand.spots) {
      const id = `errand-${spot.id}`;
      const label = spot.kind === 'hedgehog' ? 'Dusk Hedgehog' : `Dusk Firefly (${spot.id})`;
      const initial = savedProps?.[id] ?? this.spotAt(spot);
      const handle: DevEditableObject = {
        id,
        kind: 'prop',
        label,
        pt: { x: initial.x, y: initial.y },
        radius: spot.kind === 'hedgehog' ? 38 : 26,
        moveTo: (pt) => {
          this.customPositions.set(spot.id, { x: pt.x, y: pt.y });
          handle.pt = { x: pt.x, y: pt.y };
          const at = toScreen(pt);
          if (spot.kind === 'hedgehog' && this.hedgehog) {
            this.hedgehog.setPosition(at.x, at.y).setDepth(at.y);
            this.followHedgehog();
          } else {
            const fly = this.flies.get(spot.id);
            if (fly) {
              this.scene.tweens.killTweensOf(fly.img);
              fly.img.setPosition(at.x, at.y);
              fly.hit.setPosition(at.x, at.y);
              if (!(this.host.still?.() ?? this.host.calm())) {
                this.scene.tweens.add({ targets: fly.img, y: at.y - 12, duration: 1300 + (Math.round(pt.x) % 5) * 140, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
              }
            }
          }
          this.markSpots();
        },
      };
      const saved = savedProps?.[id];
      if (saved) handle.moveTo(saved);
      out.push(handle);
    }
    return out;
  }

  /** Every frame: show or fade with the dusk, and keep the hedgehog beside the guide on the walk. */
  update(): void {
    const { level } = this.host.dusk();
    const want = this.devPreview || level >= ERRAND_DUSK;
    if (want && !this.shown) this.show();
    else if (!want && this.shown && !this.walking && this.moving === 0) this.hide();
    if (this.walking && !this.stillWalking()) {
      // The child sent the guide somewhere else: the walk ends cozy right here.
      this.walking = false;
      this.goodnight(this.errand.steps[this.errand.steps.length - 1]?.line);
    }
    if (this.walking && this.hedgehog) {
      const g = this.host.guide();
      const to = { x: g.x - 70, y: g.y + 8 };
      this.hedgehog.x += (to.x - this.hedgehog.x) * 0.08;
      this.hedgehog.y += (to.y - this.hedgehog.y) * 0.08;
      this.hedgehog.setFlipX(to.x < this.hedgehog.x - 2).setDepth(this.hedgehog.y);
      this.followHedgehog();
    }
  }

  // ── Showing ───────────────────────────────────────────────────────────

  private show(): void {
    this.shown = true;
    const p = this.host.progress;
    // Back at dusk after finishing: the walk is ready to play again (no second sticker).
    if ((p.errandProgress(this.errand.id)?.step ?? 0) >= this.errand.steps.length) p.replayErrand(this.errand.id);
    const step = p.errandProgress(this.errand.id)?.step ?? 0;
    this.caught.clear();
    // The fireflies already caught on an earlier visit stay in the lantern.
    for (const s of this.fireflySpots().slice(0, Math.min(step, FIREFLY_DEGREES.length))) this.caught.add(s.id);
    this.addHedgehog(step);
    for (const s of this.fireflySpots()) if (!this.caught.has(s.id)) this.addFirefly(s);
    this.syncBubble();
    this.restartHint();
    this.markProgress();
    this.markSpots();
  }

  /** The dial went back to day: everything fades out, and the step reached is kept. */
  private hide(): void {
    this.shown = false;
    this.clearHint();
    const fading: Phaser.GameObjects.GameObject[] = [];
    if (this.hedgehog) fading.push(this.hedgehog);
    if (this.lantern) fading.push(this.lantern);
    if (this.bubble) fading.push(this.bubble);
    for (const f of this.flies.values()) {
      fading.push(f.img);
      f.hit.destroy();
    }
    this.hedgehogHit?.destroy();
    this.flies.clear();
    this.hedgehog = this.lantern = null;
    this.bubble = null;
    this.hedgehogHit = null;
    for (const obj of fading) {
      this.scene.tweens.killTweensOf(obj);
      this.scene.tweens.add({ targets: obj, alpha: 0, duration: 600, onComplete: () => obj.destroy() });
    }
    this.markSpots();
  }

  private fireflySpots(): ErrandSpot[] {
    return this.errand.spots.filter((s) => s.kind === 'firefly');
  }

  private art(key: string, fallback: string): string {
    return this.scene.textures.exists(key) ? key : fallback;
  }

  private addHedgehog(step: number): void {
    const spot = this.errand.spots.find((s) => s.kind === 'hedgehog')!;
    const at = toScreen(this.spotAt(spot));
    // Its own painting when there is one, else its frame of the story props, else the mouse (the old stand-in).
    const img = (this.scene.textures.exists(spot.art) || !this.scene.textures.exists(STORY_PROPS_KEY)
      ? this.scene.add.image(at.x, at.y, this.art(spot.art, critterKey('mouse')))
      : this.scene.add.image(at.x, at.y, STORY_PROPS_KEY, STORY_PROP_FRAME.hedgehog)).setDepth(at.y).setName('errand-hedgehog').setAlpha(0);
    img.setScale(Math.min(HEDGEHOG_SIZE / img.width, HEDGEHOG_SIZE / img.height));
    img.setData('scale', img.scaleY);
    this.hedgehog = img;
    this.lantern = this.scene.add.image(at.x + LANTERN_AT.x, at.y + LANTERN_AT.y, FX_GLOW_AMBER).setDisplaySize(54, 54).setDepth(GLOW_DEPTH).setAlpha(0).setName('errand-lantern');
    this.scene.tweens.add({ targets: img, alpha: 1, duration: 600 });
    this.scene.tweens.add({ targets: this.lantern, alpha: lanternGlow(step), duration: 600 });
    const hit = this.scene.add.zone(at.x, at.y, spot.touch, spot.touch).setDepth(GLOW_DEPTH + 1).setInteractive({ useHandCursor: true }).setName('errand-hit-hedgehog');
    hit.on(Phaser.Input.Events.POINTER_UP, () => this.tapHedgehog());
    this.hedgehogHit = hit;
  }

  private addFirefly(spot: ErrandSpot): void {
    const livePt = this.spotAt(spot);
    const at = toScreen(livePt);
    const img = this.scene.add.image(at.x, at.y, this.art(spot.art, FX_GLOW_AMBER)).setDisplaySize(30, 30).setDepth(GLOW_DEPTH).setAlpha(0).setName(`errand-${spot.id}`);
    this.scene.tweens.add({ targets: img, alpha: 1, duration: 600 });
    // They bob gently and never flee; in calm mode they hold still.
    if (!(this.host.still?.() ?? this.host.calm())) {
      this.scene.tweens.add({ targets: img, y: at.y - 12, duration: 1300 + (Math.round(livePt.x) % 5) * 140, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    const hit = this.scene.add.zone(at.x, at.y, spot.touch, spot.touch).setDepth(GLOW_DEPTH + 1).setInteractive({ useHandCursor: true }).setName(`errand-hit-${spot.id}`);
    hit.on(Phaser.Input.Events.POINTER_UP, () => this.tapFirefly(spot));
    this.flies.set(spot.id, { img, hit });
  }

  /** The hedgehog's picture bubble: a firefly while the lantern waits for them. */
  private syncBubble(): void {
    this.bubble?.destroy();
    this.bubble = null;
    if (!this.hedgehog) return;
    const next = nextErrandStep(this.errand, this.host.progress.errandProgress(this.errand.id));
    if (next?.spot !== 'firefly') return;
    const back = this.scene.add.circle(0, 0, 26, 0xfffaf0, 0.95).setStrokeStyle(4, 0xd8b47c);
    const fly = this.scene.add.image(0, 0, FX_GLOW_AMBER).setDisplaySize(30, 30);
    this.bubble = this.scene.add.container(0, 0, [back, fly]).setDepth(GLOW_DEPTH).setName('errand-bubble');
    this.followHedgehog();
  }

  private followHedgehog(): void {
    const h = this.hedgehog;
    if (!h) return;
    const side = h.flipX ? -1 : 1;
    this.lantern?.setPosition(h.x + LANTERN_AT.x * side, h.y + LANTERN_AT.y);
    this.hedgehogHit?.setPosition(h.x, h.y);
    this.bubble?.setPosition(h.x, h.y - 78);
  }

  // ── Taps ──────────────────────────────────────────────────────────────

  private tapFirefly(spot: ErrandSpot): void {
    if (this.host.busy() || this.walking || this.caught.has(spot.id)) return;
    const step = nextErrandStep(this.errand, this.host.progress.errandProgress(this.errand.id));
    if (!step || !errandStepDone(step, { trigger: 'tapSpot', spot: spot.kind, dusk: this.host.dusk().level })) return;
    const fly = this.flies.get(spot.id);
    if (!fly || !this.lantern) return;
    this.caught.add(spot.id);
    this.flies.delete(spot.id);
    fly.hit.destroy();
    this.clearHint();
    this.host.play(Tones.sparkle);
    this.moving++;
    this.scene.tweens.killTweensOf(fly.img);
    // A slow, curving drift into the lantern, never a dart.
    const from = { x: fly.img.x, y: fly.img.y };
    const path = { t: 0 };
    this.scene.tweens.add({
      targets: path,
      t: 1,
      duration: FIREFLY_FLIGHT_MS,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        const to = this.lantern ?? fly.img;
        const lift = Math.sin(path.t * Math.PI) * 60;
        fly.img.setPosition(Phaser.Math.Linear(from.x, to.x, path.t), Phaser.Math.Linear(from.y, to.y, path.t) - lift);
      },
      onComplete: () => {
        this.moving--;
        fly.img.destroy();
        const before = this.host.progress.errandProgress(this.errand.id)?.step ?? 0;
        this.host.progress.advanceErrand(this.errand.id);
        const deg = FIREFLY_DEGREES[Math.min(before, FIREFLY_DEGREES.length - 1)]!;
        this.host.play(toyNote('celesta', deg, [], { calm: this.host.calm() }).body);
        if (this.lantern) this.scene.tweens.add({ targets: this.lantern, alpha: lanternGlow(before + 1), displayWidth: 54 + before * 14, displayHeight: 54 + before * 14, duration: 400 });
        if (step.line) this.host.say(step.line);
        this.syncBubble();
        this.restartHint();
        this.markProgress();
        this.markSpots();
      },
    });
  }

  private tapHedgehog(): void {
    if (this.host.busy() || this.walking || this.moving > 0 || !this.hedgehog) return;
    const step = nextErrandStep(this.errand, this.host.progress.errandProgress(this.errand.id));
    if (!step || !errandStepDone(step, { trigger: 'tapSpot', spot: 'hedgehog', dusk: this.host.dusk().level })) {
      // Not yet: a little wiggle, and the bubble asks for the fireflies again.
      this.host.play(Tones.tap);
      this.scene.tweens.add({ targets: this.hedgehog, angle: 8, duration: 120, yoyo: true, repeat: 1, onComplete: () => this.hedgehog?.setAngle(0) });
      if (this.bubble) this.scene.tweens.add({ targets: this.bubble, scale: 1.15, duration: 200, yoyo: true });
      return;
    }
    this.clearHint();
    this.walking = true;
    this.hedgehogHit?.disableInteractive();
    this.host.play(Tones.sparkle);
    this.stillWalking = this.host.walkAlong(WALK_TO, () => {
      this.walking = false;
      this.goodnight(step.line);
    });
    this.markSpots();
  }

  // ── Goodnight ─────────────────────────────────────────────────────────

  /** Everyone yawns and gets a moon, the guide says goodnight, and the keepsake flies to the book. */
  private goodnight(lineId: string | undefined): void {
    const sleepers: Sleeper[] = [...this.host.sleepers()];
    if (this.hedgehog) sleepers.push(this.hedgehog);
    sleepers.forEach((s, i) => this.scene.time.delayedCall(i * 450, () => this.settle(s)));
    const g = this.host.guide();
    this.moving++;
    this.scene.time.delayedCall(sleepers.length * 450 + 300, () => {
      this.moving--;
      if (lineId) this.host.say(lineId);
      heartBurst(this.scene, { x: g.x, y: g.y - 120 }, this.host.calm() ? 3 : 6, GLOW_DEPTH + 2);
      const earned = this.host.progress.advanceErrand(this.errand.id);
      if (earned) this.flyKeepsake({ x: g.x, y: g.y - 100 });
      this.host.mark('duskMusic', 'hush');
      this.scene.time.delayedCall(HUSH_MS, () => this.host.mark('duskMusic', this.host.dusk().target === 1 ? 'dusk' : 'day'));
      this.markProgress();
      this.markSpots();
    });
  }

  /** A yawn (a slow squash) and a little moon that floats up and fades. */
  private settle(s: Sleeper): void {
    if (!s.active) return;
    const base = (s.getData('scale') as number | undefined) ?? s.scaleY;
    this.scene.tweens.add({ targets: s, scaleY: base * 0.92, duration: 600, yoyo: true, ease: 'Sine.easeInOut', onComplete: () => s.setScale(s.scaleX, base) });
    const moon = this.scene.add
      .text(s.x + 18, s.y - 70, '☾', { fontFamily: 'system-ui, -apple-system, sans-serif', fontSize: '30px', color: '#fff1b8', stroke: '#2a3550', strokeThickness: 4 })
      .setOrigin(0.5)
      .setDepth(GLOW_DEPTH + 2)
      .setAlpha(0);
    this.scene.tweens.chain({
      targets: moon,
      tweens: [
        { alpha: 1, y: moon.y - 16, duration: 400, ease: 'Sine.easeOut' },
        { alpha: 0, y: moon.y - 70, duration: 1400, ease: 'Sine.easeIn' },
      ],
      onComplete: () => moon.destroy(),
    });
  }

  /** The firefly-lantern sticker flies up into the sticker book (which stays put while the map scrolls). */
  private flyKeepsake(from: { x: number; y: number }): void {
    const cam = this.scene.cameras.main;
    const x = from.x - cam.scrollX;
    const y = from.y - cam.scrollY;
    const art: Phaser.GameObjects.Image | Phaser.GameObjects.Container = this.scene.textures.exists(this.errand.keepsake)
      ? this.scene.add.image(x, y, this.errand.keepsake).setDisplaySize(72, 72)
      : this.scene.add.container(x, y, [
          this.scene.add.image(0, 0, FX_GLOW_AMBER).setDisplaySize(84, 84),
          this.scene.add.rectangle(0, 4, 26, 32, 0x6b4a2b).setStrokeStyle(3, 0x3b2a1a),
          this.scene.add.circle(0, 4, 9, 0xffd36b),
        ]);
    art.setScrollFactor(0).setDepth(FLIGHT_DEPTH).setName('errand-keepsake');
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

  /** After a quiet while, a breathing ring on the next thing to tap. */
  private restartHint(): void {
    this.clearHint();
    this.hintTimer = this.scene.time.delayedCall(ERRAND_HINT_MS, () => {
      if (!this.shown || this.walking) return;
      const next = nextErrandStep(this.errand, this.host.progress.errandProgress(this.errand.id));
      const target = next?.spot === 'hedgehog' ? this.hedgehog : [...this.flies.values()][0]?.img;
      if (!target) return;
      const ring = this.scene.add.circle(target.x, target.y, 40, 0xffcc70, 0).setStrokeStyle(6, 0xffcc70, 0.85).setDepth(GLOW_DEPTH + 1).setName('errand-hint');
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

  private markProgress(): void {
    const v = errandsMark(this.host.progress.errands) || 'none';
    if (v !== this.marked) this.host.mark('errands', (this.marked = v));
  }

  /** The spots waiting for a tap now (`id:x,y`, world screen px), for the tests. */
  private markSpots(): void {
    const out: string[] = [];
    if (this.shown) {
      for (const s of this.errand.spots) {
        if (s.kind === 'firefly' && !this.flies.has(s.id)) continue;
        if (s.kind === 'hedgehog' && (!this.hedgehog || this.walking)) continue;
        const at = toScreen(s.at);
        out.push(`${s.id}:${Math.round(at.x)},${Math.round(at.y)}`);
      }
    }
    this.host.mark('errandSpots', out.join(' ') || 'none');
  }
}
