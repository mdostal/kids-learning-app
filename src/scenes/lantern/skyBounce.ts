import Phaser from 'phaser';
import { BOUNCE_CROUCH, BOUNCE_PROFILES, cappedArc, type BounceArc, type BounceProfile, type Pt } from '../../core/lantern/bounce';
import { BounceRun, FINISHED, LANDED, neighbours } from '../../core/lantern/bounceRun';
import { CLOUD_LANDING_TONE, SKY_SHADOW } from '../../core/lantern/cloudPrints';
import { GUIDE_HEIGHT, guideScaleAt, type Hotspot, type PaintedPlace } from '../../core/lantern/places';
import type { QualityTier } from '../../core/lantern/quality';
import type { Tone } from '../../core/sound';
import { markState } from '../../services';
import type { PuppetView } from '../../puppet/phaser/PuppetView';
import { createCanvasTexture } from '../canvasTexture';
import type { PlaceFx } from './placeFx';

const SHADOW_KEY = 'fx.shadow.sky';
const SPRING_MS = 280;
const LITE_SQUASH = { scaleY: 0.85, ms: 160 } as const;

/** The guide's sky-blue shadow on the deck, a soft oval baked once (plan §3.3). */
function skyShadowTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(SHADOW_KEY)) return SHADOW_KEY;
  const { width, height, color } = SKY_SHADOW;
  const tex = createCanvasTexture(scene, SHADOW_KEY, width, height);
  if (!tex) return SHADOW_KEY;
  const ctx = tex.getContext();
  const rgb = `${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}`;
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(width / height, 1);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, height / 2);
  grad.addColorStop(0, `rgba(${rgb}, 1)`);
  grad.addColorStop(0.7, `rgba(${rgb}, 0.7)`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, height / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  tex.refresh();
  return SHADOW_KEY;
}

interface Tuft {
  readonly id: string;
  readonly img: Phaser.GameObjects.Image;
  readonly stand: Pt;
  readonly base: number;
  compressionMs: number;
}

export interface SkyBounceOpts {
  readonly place: PaintedPlace;
  readonly hero: PuppetView;
  readonly tier: QualityTier;
  /** The calm profile (the child's calm setting, or reduced motion on the device). */
  readonly calm: boolean;
  readonly fx: PlaceFx | null;
  /** Clamp a point to the walk deck (the scene's clampToArea), so stand points match addSpot's. */
  readonly clamp: (p: Pt) => Pt;
  /** Play a tone, only when the child may hear one (not calm, audio unlocked). */
  readonly fwump: (tones: readonly Tone[]) => void;
  /** Optional listener called on each tuft landing (used by The Tumbled Star story). */
  readonly onLand?: (tuftId: string) => void;
}

/**
 * Bouncing on cloud tufts in a sky place (PANT-2656, plan §3): runs a BounceRun each frame,
 * squashes the tufts, moves the sky-blue shadow, stamps a landing puff and plays the fwump.
 * The scene owns the tuft images; this drives them.
 */
export class SkyBounce {
  private readonly run = new BounceRun();
  private readonly tufts: Tuft[] = [];
  private readonly order: string[] = [];
  private readonly profile: BounceProfile;
  private readonly lite: boolean;
  private readonly shadow: Phaser.GameObjects.Image;
  private from: Tuft | null = null;
  private to: Tuft | null = null;
  private pending: (() => void) | null = null;
  private landings = 0;
  private peak = 0;
  private cheered = false;
  private landListeners: ((tuftId: string) => void)[] = [];

  constructor(
    scene: Phaser.Scene,
    private readonly opts: SkyBounceOpts,
  ) {
    this.profile = BOUNCE_PROFILES[opts.calm ? 'calm' : 'playful'];
    this.lite = opts.tier === 'lite';
    this.shadow = scene.add.image(opts.hero.x, opts.hero.y, skyShadowTexture(scene)).setDepth(0.5).setName('guide-shadow');
    if (opts.onLand) this.landListeners.push(opts.onLand);
    markState('bounce', 'idle');
    markState('bounceProfile', opts.calm ? 'calm' : 'playful');
  }

  /** Subscribe to tuft touchdowns (returns unsubscribe function). */
  onLanding(fn: (tuftId: string) => void): () => void {
    this.landListeners.push(fn);
    return () => {
      this.landListeners = this.landListeners.filter((f) => f !== fn);
    };
  }

  /** Squash the tuft from its feet: the picture's bottom stays on the deck. */
  addTuft(id: string, img: Phaser.GameObjects.Image, at: Hotspot): void {
    img.setOrigin(0.5, 1).setY(at.y + img.displayHeight / 2);
    this.tufts.push({ id, img, stand: this.opts.clamp(at.standAt), base: img.scaleX, compressionMs: Infinity });
    // Left to right, so neighbours are the next one along.
    this.tufts.sort((a, b) => a.stand.x - b.stand.x);
    this.order.length = 0;
    for (const t of this.tufts) this.order.push(t.id);
  }

  get busy(): boolean {
    return this.run.busy;
  }

  /** Where the guide's feet meet the deck (its anchor while in the air). */
  get ground(): Pt {
    return this.run.busy ? this.run.ground : this.opts.hero;
  }

  /** The tuft at a stand point (a walk aimed at a tuft), or null. */
  tuftAt(p: Pt): Tuft | null {
    return this.tufts.find((t) => Math.hypot(t.stand.x - p.x, t.stand.y - p.y) < 4) ?? null;
  }

  /** The tuft the guide stands on now, or null. */
  private standingOn(): Tuft | null {
    return this.run.busy ? null : this.tuftAt({ x: this.opts.hero.x, y: this.opts.hero.y });
  }

  /**
   * A walk was asked for. Returns true when this took it: during a bounce, a tuft tap is ignored
   * and any other walk waits for the next touchdown (the guide never walks in mid-air); standing
   * on a tuft, a tap on a neighbouring one hops across.
   */
  intercept(target: Pt, walk: () => void): boolean {
    const tuft = this.tuftAt(target);
    if (this.run.busy) {
      if (!tuft) {
        this.pending = walk;
        this.run.cut = true;
      }
      return true;
    }
    const on = this.standingOn();
    if (tuft && on && tuft !== on && neighbours(this.order, on.id, tuft.id)) {
      this.hop(on, tuft);
      return true;
    }
    return false;
  }

  /** The tuft's own action: bounce on it (ignored while a bounce is under way). */
  bounceOn(id: string): void {
    if (this.run.busy) return;
    const tuft = this.tufts.find((t) => t.id === id);
    if (!tuft) return;
    const arcs = this.profile.bounces.map((a) => this.capped(a, tuft.stand.y));
    this.begin(arcs, tuft, tuft);
  }

  /** Trigger one bounce on a tuft (used when stepping a story beat on each tap). */
  bounceOnce(id: string): void {
    if (this.run.busy) return;
    const tuft = this.tufts.find((t) => t.id === id);
    if (!tuft) return;
    const arc = this.capped(this.profile.bounces[0]!, tuft.stand.y);
    this.begin([arc], tuft, tuft);
  }

  private hop(a: Tuft, b: Tuft): void {
    const top = Math.min(a.stand.y, b.stand.y);
    this.begin([this.capped(this.profile.hop, top)], a, b);
  }

  private capped(a: BounceArc, groundY: number): BounceArc {
    return cappedArc(a, groundY, GUIDE_HEIGHT * guideScaleAt(this.opts.place, groundY));
  }

  private begin(arcs: readonly BounceArc[], from: Tuft, to: Tuft): void {
    this.from = from;
    this.to = to;
    this.pending = null;
    this.peak = 0;
    this.cheered = false;
    this.run.start(arcs, from.stand, to.stand, this.lite);
    this.opts.hero.bounceFrame(from.stand.x, from.stand.y, 0, 0, this.profile.stretch, !this.lite);
    if (!this.lite) from.compressionMs = 0;
    markState('bounce', this.run.stage);
    markState('bounceTuft', to.id);
  }

  /** Step the bounce, before the hero's own tick. */
  tick(dt: number): void {
    const hero = this.opts.hero;
    if (this.run.busy) {
      const before = this.run.stage;
      const ev = this.run.advance(dt);
      if (this.run.onTopArc && !this.cheered) {
        this.cheered = true;
        hero.puppet.play('cheer');
      }
      this.peak = Math.max(this.peak, this.run.lift);
      if (ev & LANDED) this.land(!!(ev & FINISHED));
      if (this.run.busy) {
        hero.bounceFrame(this.run.ground.x, this.run.ground.y, this.run.lift, this.run.v, this.profile.stretch, !this.lite && this.run.stage === 'crouch');
      }
      if (this.run.stage !== before) markState('bounce', this.run.stage);
    }
    for (let i = 0; i < this.tufts.length; i++) this.tickTuft(this.tufts[i], dt * 1000);
    this.placeShadow();
  }

  private land(finished: boolean): void {
    const hero = this.opts.hero;
    const tuft = this.to ?? this.from;
    this.landings++;
    markState('bounceLandings', this.landings);
    const g = this.run.ground;
    this.opts.fx?.landing(g.x, g.y, hero.scaleX || 1);
    this.opts.fwump(CLOUD_LANDING_TONE);
    if (tuft) {
      tuft.compressionMs = 0;
      for (const fn of this.landListeners) fn(tuft.id);
    }
    if (!finished) return;
    hero.bounceFrame(g.x, g.y, 0, 0, this.profile.stretch, false);
    hero.endBounce();
    markState('bouncePeak', Math.round(this.peak));
    const next = this.pending;
    this.pending = null;
    next?.();
  }

  /** A clock per pad lets a previous landing settle even when the next hop has begun. */
  private tickTuft(tuft: Tuft, deltaMs: number): void {
    const crouch = BOUNCE_CROUCH.seconds * 1000;
    const duration = this.lite ? LITE_SQUASH.ms : crouch + SPRING_MS;
    if (tuft.compressionMs >= duration) return;
    const ms = (tuft.compressionMs = Math.min(duration, tuft.compressionMs + deltaMs));
    if (this.lite) {
      const weight = (1 - Math.cos(2 * Math.PI * ms / duration)) / 2;
      tuft.img.setScale(tuft.base, tuft.base * (1 - (1 - LITE_SQUASH.scaleY) * weight));
      return;
    }
    const weight = ms < crouch
      ? Phaser.Math.Easing.Sine.Out(ms / crouch)
      : 1 - Phaser.Math.Easing.Back.Out((ms - crouch) / SPRING_MS);
    const { scaleX, scaleY } = this.profile.tuftSquash;
    tuft.img.setScale(tuft.base * (1 + (scaleX - 1) * weight), tuft.base * (1 + (scaleY - 1) * weight));
  }

  /** The shadow stays at the ground point and shrinks and fades as the guide rises (plan §3.3). */
  private placeShadow(): void {
    const g = this.ground;
    const arc = this.run.busy ? this.run.arcs[Math.min(this.run.arc, this.run.arcs.length - 1)] : null;
    const u = arc && arc.h > 0 ? Math.min(1, this.run.lift / arc.h) : 0;
    const s = (this.opts.hero.scaleX || 1) * (1 - 0.45 * u);
    this.shadow
      .setPosition(g.x, g.y + 4)
      .setDisplaySize(SKY_SHADOW.width * s, SKY_SHADOW.height * s)
      .setAlpha(0.3 - 0.18 * u)
      .setVisible(this.opts.hero.visible);
  }
}
