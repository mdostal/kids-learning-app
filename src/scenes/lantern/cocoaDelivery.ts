import Phaser from 'phaser';
import { line } from '../../content';
import { HOME_PROP_FRAME, HOME_PROPS_KEY } from '../../core/lantern/assets';
import {
  bellTone,
  COCOA_KETTLE,
  friendStep,
  kettleStep,
  pickDeliveryFriend,
  pickRider,
  reachedFriend,
  SLED_TOYS,
  stopStep,
  type CocoaSpot,
  type CocoaState,
  type SledToy,
} from '../../core/lantern/cocoa';
import type { FriendId } from '../../core/lantern/friends';
import { HOME_MAP, nearestNode, toScreen, TRAIL_NODES, type OpenEdges, type Pt } from '../../core/lantern/homeMap';
import type { DevEditableObject } from './devMapOverlay';
import { seatPoint, SLED_CONTACT_Y, SLED_TOW_SCALE } from '../../core/lantern/sledRig';
import { SLED_SHADOW_ALPHA } from './sledProp';
import { DUSK_DEPTH } from '../../core/lantern/twilight';
import { pointerTravel } from '../hiDpi';
import { REGROW_MS } from '../../core/lantern/worldThings';
import { ease, ROPE_LEN, Tow } from '../../core/lantern/tow';
import { JARS } from '../../core/economy/earn';
import { COCOA_STOP, HUD } from '../../core/layout';
import { FOCUS } from '../../core/mirrorLayout';
import { Palette } from '../../core/palette';
import { dayOf } from '../../core/progress';
import { Tones } from '../../core/sound';
import { dressWorn } from './wool';
import { roundCreature } from '../../lantern/rig';
import { PuppetView, type WalkBounds } from '../../puppet/phaser/PuppetView';
import { Puppet } from '../../puppet/puppet';
import { parseRig } from '../../puppet/schema';
import { markState, type Services } from '../../services';
import { mirror } from '../../ui/a11yMirrors';
import { restOf, thereAndBack } from '../steady';

/**
 * The tandem sled cocoa delivery on the home map (PANT-2641, plan
 * `docs/plan/hearts-stars-shop-tandem-sled.md` §4): the steaming kettle at Sled
 * Hill, the sled towed on a knit rope behind the guide with a friend riding and
 * holding the mug, the chilly friend waiting for it, the payoff when the sled
 * arrives, and the snowdrift and bell toys along the way.
 *
 * `HomeScene` owns the map, the guide and the friends; this asks it for them
 * through `CocoaHost`, so the scene only wires it in.
 */
export interface CocoaHost {
  readonly scene: Phaser.Scene;
  readonly svc: Services;
  readonly hero: PuppetView;
  readonly walkBounds: WalkBounds;
  /** Soft textures the scene painted (snow puff, warm glow). */
  readonly fx: { puff: string; glow: string };
  /** Depth above signs and labels for the payoff hearts, star, glow and puffs, so the reward always shows. */
  readonly payoffDepth: number;
  calm(): boolean;
  /** Looping motion (glows, bobs, steam) is still: Calm or the device's reduced motion (ui-redo slice 5). Calm alone when absent. */
  still?(): boolean;
  /** A card, a game, leaving or the map editor is up: taps do nothing here. */
  busy(): boolean;
  say(id: string): void;
  /** The friend's view on the map now (the home one, or the buddy following the guide). */
  friendView(id: FriendId): PuppetView | null;
  /** The painted sled's layers (its shadow, its body, and its near rail, which is drawn over the rider), or null if the picture did not load. */
  sledArt(): { body: string; rail: string; shadow: string } | null;
  /**
   * Walk the guide along the trails to a junction, then `done`. Returns a
   * check that is true while this walk is still the guide's walk (a tap
   * elsewhere starts another one).
   */
  walkToNode(node: keyof typeof TRAIL_NODES, done: () => void): () => boolean;
  /** The trail stretches walkable now (secret paths included). */
  openEdges(): OpenEdges;
  /** Who rides changed: the scene hides that friend's own view while it sits in the sled. */
  riderChanged(): void;
}

/** The guide walks at this share of its speed while pulling the sled, so the pull reads as effort. */
export const TOW_SPEED = 0.8;
/** The shown sled eases toward its tow point with this time constant (ms). */
const SLED_TAU = 90;
/**
 * The tow sled: the hill's sled picture at SLED_TOW_SCALE, big enough for one seated rider on the deck (founder
 * 12-20: riders sit on the deck, not over it). Its picture's centre sits this far above the runners' contact (painting px).
 */
const TOW_SLED_LIFT = SLED_CONTACT_Y * SLED_TOW_SCALE;
/** Where the rider sits on the tow sled's deck. */
const TOW_SEAT = 'solo';
/** The payoff lasts this long (ms), shorter in calm mode. */
const PAYOFF_MS = 3600;
const PAYOFF_CALM_MS = 2400;
/** A shivering friend jitters this much (px) this often (Hz). */
const SHIVER_PX = 1.2;
const SHIVER_HZ = 9;
/** The friend's whole-body shiver plays again this often (s). */
const SHIVER_EVERY = 2.6;
const YARN = 0xc8475a;
const KNIT = 0xf3a6b3;
/** Over the top bar and the map, under cards, like the guide medallion. */
const BUTTON_DEPTH = 46_000;
/** The mug bubble floats this far over the waiting friend's feet (painting px). */
const BUBBLE_UP = 150;
/** ...and this far to the side, so the bubble's tail dots lead down to the friend's head (painting px). */
const BUBBLE_SIDE = 80;
/** Off screen, the mug bubble waits this far inside the screen edge (design px), clear of the top bar. */
const EDGE = 64;
const TOP_EDGE = 185;
const BOTTOM_EDGE = 165;

interface Toy {
  readonly toy: SledToy;
  readonly view: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;
  readonly baseScaleX: number;
  readonly baseScaleY: number;
  at: Pt;
  popped: boolean;
  /** A bell's swing, kept so a new tap ends the one still going (it rests at angle 0). */
  swing?: Phaser.Tweens.Tween;
}

export class CocoaDelivery {
  private readonly tow = new Tow(ROPE_LEN * HOME_MAP.scale);
  private kettleView: Phaser.GameObjects.Container | null = null;
  /** The kettle's "one at a time" jiggle, kept so a new tap ends the one still going (it rests at angle 0). */
  private kettleShake?: Phaser.Tweens.Tween;
  private kettleZone: Phaser.GameObjects.Zone | null = null;
  private kettleAt: Pt = { ...COCOA_KETTLE.at };
  private sled: Phaser.GameObjects.Container | null = null;
  /** The sled's near rail, drawn over the rider (a separate picture so it sorts above the rider). */
  private rail: Phaser.GameObjects.Image | null = null;
  /** Scratch point for the rider's seat each frame. */
  private readonly seatAt = { x: 0, y: 0 };
  private rope: Phaser.GameObjects.Graphics | null = null;
  private rider: PuppetView | null = null;
  private mug: Phaser.GameObjects.Container | null = null;
  private ring: Phaser.GameObjects.Image | null = null;
  private readonly steam: Phaser.GameObjects.Image[] = [];
  private readonly toys: Toy[] = [];
  /** The friend's own spot while it shivers (the jitter is drawn around it). */
  private shiverBase: { view: PuppetView; x: number } | null = null;
  /** When the waiting friend shivers again (s, on this delivery's clock). */
  private shiverNext = 0;
  private shownX = 0;
  private shownY = 0;
  private time = 0;
  /** The payoff is playing: the tow stops and taps do nothing. */
  private paying = false;
  /** The sled stays parked beside the last friend until the kettle is tapped again. */
  private parked = false;
  private markedDelivery = '';
  private markedToys = '';
  /** The guide is walking to the sled by the kettle: true while that walk is still on (else the sled hooks on where the guide is). */
  private loading: (() => boolean) | null = null;
  /** The mug bubble over the waiting friend (or at the screen edge toward them), and its pointer. */
  private bubble: Phaser.GameObjects.Container | null = null;
  private bubbleArrow: Phaser.GameObjects.Graphics | null = null;
  /** The "put the sled back" button by the guide medallion. */
  private stopButton: Phaser.GameObjects.Container | null = null;
  private markedStop = '';
  private markedSled = '';
  private markedWaiting = '';
  /** What the last tap did, numbered so a test sees a repeat (`carrying#2`). */
  private events = 0;

  constructor(private readonly host: CocoaHost) {}

  /** The friend sitting in the sled now, if any (the scene hides its own view). */
  get riderId(): FriendId | null {
    return this.host.svc.progress.delivery?.rider === 'lantern' ? null : ((this.host.svc.progress.delivery?.rider as FriendId | undefined) ?? null);
  }

  /** The guide is pulling the sled: doors and signs say "cocoa first" instead of opening. */
  get carrying(): boolean {
    return this.host.svc.progress.delivery !== undefined;
  }

  private get state(): CocoaState {
    return { delivery: this.host.svc.progress.delivery, paying: this.paying };
  }

  /** Looping and decorative motion is still (Calm, or the device asks for reduced motion). */
  private get still(): boolean {
    return this.host.still?.() ?? this.host.calm();
  }

  /** Draws the kettle and the toys, and carries on a delivery saved before a reload or a trip away. */
  create(): void {
    this.addKettle();
    for (const toy of SLED_TOYS) this.addToy(toy);
    this.addStopButton();
    this.markToys();
    if (this.carrying) this.load(true);
    this.markDelivery();
    this.syncStop();
  }

  /** Called when the scene shuts down: everything here goes with it (no timers are left to fire). */
  destroy(): void {
    this.host.hero.speedScale = 1;
    this.toys.length = 0;
    this.steam.length = 0;
    this.kettleView = this.kettleZone = null;
    this.sled = this.rope = this.mug = this.ring = null;
    this.rail = null;
    this.rider = null;
    this.shiverBase = null;
    this.bubble = null;
    this.bubbleArrow = null;
    this.stopButton = null;
    this.loading = null;
  }

  /** The friend waiting for the cocoa: tapping it greets it, but it stays put for the sled (it does not follow the guide). */
  isWaiting(id: FriendId): boolean {
    return this.host.svc.progress.delivery?.to === id;
  }

  /** "Let's bring the cocoa first!" with a pulse of the friend's glow ring (a door or sign tapped while carrying). */
  cocoaFirst(): void {
    this.host.say(line('lantern.sled.cocoa-first'));
    this.pointToFriend();
  }

  /** The waiting friend's glow ring and mug bubble pulse once: "over there!" (a soft brightening under reduced motion). */
  private pointToFriend(): void {
    const { scene } = this.host;
    const ring = this.ring;
    const bubble = this.bubble;
    if (this.still) {
      if (bubble) thereAndBack(scene, bubble, { alpha: 0.55 }, { duration: 160 });
      return;
    }
    // The ring is wider than it is tall and `scale` is the middle of the two: both go out to that size, as they always have.
    if (ring) thereAndBack(scene, ring, { scale: ((restOf(ring, 'scaleX') + restOf(ring, 'scaleY')) / 2) * 1.35 }, { duration: 260, ease: 'Sine.easeOut' });
    if (bubble) thereAndBack(scene, bubble, { scale: 1.25 }, { duration: 200, ease: 'Sine.easeOut' });
  }

  /**
   * A friend on the home map was tapped. True when the cocoa used the tap
   * (the scene then does nothing more, so the buddy and the rider never swap
   * mid-delivery); false when there is no delivery and the friend may follow
   * the guide as usual. The scene has already played the friend's hello and wave.
   */
  tapFriend(id: FriendId): boolean {
    const step = friendStep(this.state, id);
    if (step === 'befriend') return false;
    if (step === 'deliver') this.deliverTo(id);
    else if (step === 'wave') {
      this.mark('wave', id);
      this.pointToFriend();
    }
    return true;
  }

  /** The child chose who gets the cocoa (or tapped the one waiting): the guide pulls the sled over to them. */
  private deliverTo(id: FriendId): void {
    const { svc, hero } = this.host;
    if (svc.progress.redirectDelivery(id)) {
      // The cocoa goes to this friend now: the mark moves over.
      this.stopShiver();
      if (this.sled) this.startShiver();
      this.markDelivery();
    }
    this.mark('deliver', id);
    const view = this.host.friendView(id);
    if (!view) return;
    const s = HOME_MAP.scale;
    const at = { x: view.x / s, y: view.y / s };
    const node = nearestNode(at, this.host.openEdges());
    // Along the trails to the junction nearest the friend, then the last few steps across the snow to them.
    this.host.walkToNode(node, () => {
      if (this.paying || svc.progress.delivery?.to !== id) return;
      const side = hero.x <= view.x ? -1 : 1;
      hero.walkTo(view.x + side * 70 * s, view.y);
    });
  }

  private addKettle(): void {
    const { scene } = this.host;
    const s = HOME_MAP.scale;
    this.kettleAt = { ...COCOA_KETTLE.at };
    const at = toScreen(this.kettleAt);
    const visual: Phaser.GameObjects.GameObject = scene.textures.exists(HOME_PROPS_KEY)
      ? scene.add.image(0, 26 * s, HOME_PROPS_KEY, HOME_PROP_FRAME.kettle).setOrigin(0.5, 1).setDisplaySize(86 * s, 86 * s)
      : (() => {
          const g = scene.add.graphics();
          // A stump, then a round kettle with a spout and a handle, all from about 70 painting px across.
          g.fillStyle(0x7a5238).fillRoundedRect(-26 * s, 6 * s, 52 * s, 22 * s, 6 * s);
          g.fillStyle(0x9a6b47).fillEllipse(0, 6 * s, 52 * s, 14 * s);
          g.fillStyle(0xd9544d).fillEllipse(0, -8 * s, 44 * s, 34 * s);
          g.fillStyle(0xb8403a).fillRect(14 * s, -14 * s, 18 * s, 6 * s);
          g.lineStyle(4 * s, 0x5b3a2a).strokeCircle(0, -26 * s, 12 * s);
          g.fillStyle(0xfff3e0).fillEllipse(-8 * s, -14 * s, 10 * s, 6 * s);
          return g;
        })();
    const kettle = scene.add.container(at.x, at.y, [visual]).setDepth(at.y + 28 * s).setName('cocoa-kettle');
    this.kettleView = kettle;
    if (!(this.host.still?.() ?? this.host.calm())) {
      for (let i = 0; i < 3; i++) {
        const puff = scene.add.image(at.x - 18 * s, at.y - 26 * s, this.host.fx.puff).setDisplaySize(16 * s, 16 * s).setAlpha(0).setDepth(kettle.depth + 1);
        this.steam.push(puff);
        scene.tweens.add({
          targets: puff,
          y: at.y - 68 * s,
          x: at.x - 28 * s,
          alpha: { from: 0.8, to: 0 },
          displayWidth: 30 * s,
          displayHeight: 30 * s,
          duration: 1500,
          delay: i * 500,
          repeat: -1,
        });
      }
    }
    // Over the sled and the guide standing beside it (they sort by ground y, far below), so a tap on the kettle
    // reaches the kettle; under the secret-trail lantern post beside it (DUSK_DEPTH + 5), which keeps its taps.
    this.kettleZone = this.touchZone(COCOA_KETTLE, 'cocoa-kettle', () => this.tapKettle()).setDepth(DUSK_DEPTH);
  }

  /**
   * A tap box over a cocoa thing; a tap on it never walks the guide (the scene skips taps that hit a game object).
   * A finger lifted at the end of a drag is not a tap: carrying the guide and letting go over the kettle's big
   * box started a delivery nobody asked for, and every sign after that only said "cocoa first".
   */
  private touchZone(spot: CocoaSpot, name: string, tap: () => void): Phaser.GameObjects.Zone {
    const at = toScreen(spot.at);
    const size = spot.size * HOME_MAP.scale;
    const zone = this.host.scene.add.zone(at.x, at.y, size, size).setInteractive({ useHandCursor: true }).setName(name);
    zone.on(Phaser.Input.Events.POINTER_UP, (p: Phaser.Input.Pointer) => {
      if (!this.host.busy() && pointerTravel(p) < 12) tap();
    });
    return zone;
  }

  private tapKettle(): void {
    const { svc } = this.host;
    const step = kettleStep(this.state);
    if (step === 'wait') return;
    if (step === 'carrying') {
      // One cocoa at a time: the kettle jiggles, and the waiting friend's bubble says where this one goes.
      svc.sound.play(Tones.tap);
      this.host.say(line('lantern.sled.cocoa-waiting'));
      const kettle = this.kettleView;
      if (kettle && !this.still) {
        this.kettleShake?.stop();
        kettle.setAngle(0);
        // steady-ok: guarded by hand, the rest value is angle 0 (the old jiggle is stopped above; both ends are fixed from/to)
        this.kettleShake = this.host.scene.tweens.add({ targets: kettle, angle: { from: -6, to: 6 }, duration: 90, yoyo: true, repeat: 1, onComplete: () => kettle.setAngle(0) });
      }
      this.pointToFriend();
      this.mark('carrying');
      return;
    }
    const rider = pickRider(svc.progress.buddy as FriendId | undefined);
    const to = pickDeliveryFriend(svc.progress.metFriends, rider, dayOf(new Date()));
    if (!svc.progress.startDelivery({ rider, to })) return;
    svc.sound.play(Tones.cocoa);
    this.host.say(line('lantern.sled.cocoa-go'));
    this.dropParked();
    this.markDelivery();
    this.mark('start', to);
    // The guide steps over to the sled by the kettle (its nearest open junction: the founder moved the
    // kettle from Sled Hill down to the plaza on 12-19, and Dev Mode can move it again), and the rider climbs in.
    // Walk off first (a tap elsewhere) and the sled hooks on where the guide is (`tick`), so a delivery never sits without one.
    this.loading = this.host.walkToNode(nearestNode(this.kettleAt, this.host.openEdges()), () => {
      if (this.carrying && !this.sled) this.load(false);
    });
    this.syncStop();
  }

  /**
   * The sled appears loaded: beside the kettle at the start, or a rope behind
   * the guide when a saved delivery carries on (after a reload or a trip away).
   */
  private load(resumed: boolean): void {
    const { hero } = this.host;
    const s = HOME_MAP.scale;
    const behind = ROPE_LEN * s * 0.95;
    const kettle = toScreen(this.kettleAt);
    this.loading = null;
    // By the kettle when the guide is there; else on the rope behind the guide (a saved delivery, or the guide walked off).
    const byKettle = !resumed && Math.hypot(hero.x - kettle.x, hero.y - kettle.y) < 200 * s;
    const start = byKettle ? { x: kettle.x - 30 * s, y: kettle.y + 48 * s } : { x: hero.x - hero.facing * behind, y: hero.y };
    this.buildSled(start.x, start.y);
    this.tow.reset(hero.x, hero.y, start.x, start.y);
    this.shownX = this.tow.sledX;
    this.shownY = this.tow.sledY;
    this.seatRider();
    this.startShiver();
    hero.speedScale = TOW_SPEED;
    this.host.riderChanged();
    this.place(0);
    if (!resumed) this.poof(start.x, start.y - 20 * s);
    this.syncStop();
  }

  private buildSled(x: number, y: number): void {
    const { scene } = this.host;
    const s = HOME_MAP.scale;
    const tex = this.host.sledArt();
    const body: Phaser.GameObjects.GameObject[] = [];
    if (tex) {
      body.push(scene.add.image(0, -TOW_SLED_LIFT * s, tex.shadow).setScale(s * SLED_TOW_SCALE).setAlpha(SLED_SHADOW_ALPHA));
      body.push(scene.add.image(0, -TOW_SLED_LIFT * s, tex.body).setScale(s * SLED_TOW_SCALE));
    } else {
      // Drawn fallback: two runners curling up at the front and a wooden deck.
      const g = scene.add.graphics();
      g.lineStyle(4 * s, 0x6b4a33);
      g.beginPath();
      g.moveTo(-40 * s, 0);
      g.lineTo(34 * s, 0);
      g.arc(34 * s, -8 * s, 8 * s, Math.PI / 2, -Math.PI / 2, true);
      g.strokePath();
      g.fillStyle(0xb5774a).fillRoundedRect(-40 * s, -18 * s, 70 * s, 12 * s, 4 * s);
      g.fillStyle(0x8c5a36).fillRect(-30 * s, -6 * s, 4 * s, 6 * s).fillRect(16 * s, -6 * s, 4 * s, 6 * s);
      body.push(g);
    }
    const sled = scene.add.container(x, y, body).setName('cocoa-sled');
    // The tap box stays the old sled's size (not grown with the art), so friends and signs beside a parked sled still take their taps.
    sled.setSize(90 * s, 60 * s);
    sled.setInteractive({ useHandCursor: true });
    sled.on(Phaser.Input.Events.POINTER_UP, () => this.giggle());
    this.sled = sled;
    this.rail = tex ? scene.add.image(x, y, tex.rail).setScale(s * SLED_TOW_SCALE).setName('cocoa-sled-rail') : null;
    this.rope = scene.add.graphics().setName('cocoa-rope');
  }

  private seatRider(): void {
    const { scene, svc } = this.host;
    const id = this.riderId;
    if (!id) return;
    const s = HOME_MAP.scale;
    const rider = new PuppetView(scene, this.shownX, this.shownY, new Puppet(parseRig(roundCreature), id, { seed: 23 + id.length }), {
      interactive: false,
      bounds: this.host.walkBounds,
    });
    rider.setName('cocoa-rider');
    dressWorn(scene, rider.puppet, svc.progress.outfitOf(rider.puppet.skin));
    rider.puppet.play('seat');
    rider.zone.setInteractive({ useHandCursor: true });
    rider.zone.on(Phaser.Input.Events.POINTER_UP, () => this.giggle());
    this.rider = rider;
    // The mug, held at the rider's paw: painted ceramic cocoa mug (or drawn fallback + topping dot).
    const mugVisual: Phaser.GameObjects.GameObject[] = [];
    if (scene.textures.exists(HOME_PROPS_KEY)) {
      mugVisual.push(scene.add.image(0, 0, HOME_PROPS_KEY, HOME_PROP_FRAME.cocoaMug).setDisplaySize(26 * s, 26 * s));
      const topping = svc.progress.equipped('topping');
      if (topping && !topping.includes('marsh')) {
        const dot = scene.add.graphics();
        dot.fillStyle(0xe86a92).fillCircle(0, -8 * s, 3 * s);
        mugVisual.push(dot);
      }
    } else {
      const mug = scene.add.graphics();
      mug.fillStyle(0xf6efe4).fillRoundedRect(-7 * s, -9 * s, 14 * s, 16 * s, 3 * s);
      mug.lineStyle(2.5 * s, 0xf6efe4).strokeCircle(8 * s, -1 * s, 4 * s);
      mug.fillStyle(0x7b4a2e).fillEllipse(0, -8 * s, 12 * s, 4 * s);
      const topping = svc.progress.equipped('topping');
      if (topping) mug.fillStyle(topping.includes('marsh') ? 0xffffff : 0xe86a92).fillCircle(0, -10 * s, 3 * s);
      mugVisual.push(mug);
    }
    // Keep the steam in mug coordinates so it follows turns and the hand-off.
    const cup = scene.add.container(0, 0, mugVisual).setName('cocoa-mug');
    if (!(this.host.still?.() ?? this.host.calm())) {
      for (const side of [-1, 1]) {
        const puff = scene.add.image(side * 2 * s, -10 * s, this.host.fx.puff).setDisplaySize(9 * s, 9 * s).setAlpha(0);
        cup.add(puff);
        scene.tweens.add({
          targets: puff,
          y: -32 * s,
          x: side * 5 * s,
          alpha: { from: 0.8, to: 0 },
          duration: 1200,
          delay: side > 0 ? 600 : 0,
          repeat: -1,
        });
      }
    }
    this.mug = cup;
  }

  private startShiver(): void {
    const to = this.host.svc.progress.delivery?.to;
    const view = to ? this.host.friendView(to) : null;
    if (!view) return;
    this.shiverBase = { view, x: view.x };
    const s = HOME_MAP.scale;
    this.ring?.destroy();
    this.ring = this.host.scene.add.image(view.x, view.y - 4 * s, this.host.fx.glow).setDisplaySize(130 * s, 46 * s).setAlpha(0.7).setDepth(view.depth - 1).setName('cocoa-ring');
    if (!this.still) this.host.scene.tweens.add({ targets: this.ring, alpha: 0.35, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.shiverNext = this.time;
    this.addBubble();
  }

  private stopShiver(): void {
    if (this.shiverBase) {
      this.shiverBase.view.x = this.shiverBase.x;
      this.shiverBase.view.puppet.stop('shiver');
    }
    this.shiverBase = null;
    this.ring?.destroy();
    this.ring = null;
    this.bubble?.destroy();
    this.bubble = null;
    this.bubbleArrow = null;
    this.markWaiting();
  }

  /**
   * A small thought bubble with a mug over the waiting friend: "this one is
   * cold, bring the cocoa here". When the friend is off screen the bubble
   * waits at the screen edge with a pointer toward them. Tapping it is the
   * same as tapping the friend: the guide pulls the sled over.
   */
  private addBubble(): void {
    const { scene } = this.host;
    const s = HOME_MAP.scale;
    const r = 34;
    const back = scene.add.graphics();
    back.fillStyle(Palette.woodDark, 0.25).fillCircle(0, 4, r);
    back.fillStyle(0xffffff, 0.96).fillCircle(0, 0, r);
    back.lineStyle(3, 0xbfd4e6, 1).strokeCircle(0, 0, r);
    // Thought-bubble dots trailing down toward the friend's head.
    back.fillStyle(0xffffff, 0.96).fillCircle(-12, r + 10, 8).fillCircle(-20, r + 24, 5);
    const parts: Phaser.GameObjects.GameObject[] = [back];
    if (scene.textures.exists(HOME_PROPS_KEY)) parts.push(scene.add.image(0, 0, HOME_PROPS_KEY, HOME_PROP_FRAME.cocoaMug).setDisplaySize(46, 46));
    else {
      const mug = scene.add.graphics();
      mug.fillStyle(0xd9544d).fillRoundedRect(-13, -14, 26, 28, 5);
      mug.lineStyle(5, 0xd9544d).strokeCircle(15, 0, 7);
      mug.fillStyle(0x7b4a2e).fillEllipse(0, -12, 22, 6);
      parts.push(mug);
    }
    const arrow = scene.add.graphics().setVisible(false);
    arrow.fillStyle(0xffffff, 0.96).fillTriangle(r + 16, 0, r - 2, -13, r - 2, 13);
    arrow.lineStyle(3, 0xbfd4e6, 1).strokeTriangle(r + 16, 0, r - 2, -13, r - 2, 13);
    parts.unshift(arrow);
    const bubble = scene.add.container(0, 0, parts).setName('cocoa-bubble').setDepth(this.host.payoffDepth - 1).setScale(Math.max(1, s * 0.9));
    bubble.setSize(r * 2 + 16, r * 2 + 16).setInteractive({ useHandCursor: true });
    bubble.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.host.busy()) return;
      const id = this.host.svc.progress.delivery?.to;
      if (!id) return;
      this.host.svc.sound.play(Tones.tap);
      this.tapFriend(id);
    });
    this.bubble = bubble;
    this.bubbleArrow = arrow;
    this.placeBubble();
    if (!this.still) {
      bubble.setAlpha(0);
      scene.tweens.add({ targets: bubble, alpha: 1, duration: 300 });
    }
  }

  /** Over the friend's head, or held inside the screen edge toward them (with the pointer showing the way). */
  private placeBubble(): void {
    const bubble = this.bubble;
    const base = this.shiverBase;
    if (!bubble || !base) return;
    const s = HOME_MAP.scale;
    const bob = this.still ? 0 : Math.sin(this.time * Math.PI * 1.4) * 4;
    const want = { x: base.x + BUBBLE_SIDE * s, y: base.view.y - BUBBLE_UP * s + bob };
    const cam = this.host.scene.cameras.main;
    const view = cam.worldView;
    const z = cam.zoom || 1;
    const left = view.x + EDGE / z;
    const right = view.right - EDGE / z;
    const top = view.y + TOP_EDGE / z;
    const bottom = view.bottom - BOTTOM_EDGE / z;
    const x = Phaser.Math.Clamp(want.x, left, right);
    const y = Phaser.Math.Clamp(want.y, top, bottom);
    const off = x !== want.x || y !== want.y;
    bubble.setPosition(x, y);
    if (this.bubbleArrow) {
      this.bubbleArrow.setVisible(off);
      if (off) this.bubbleArrow.setRotation(Math.atan2(base.view.y - 60 * s - y, base.x - x) - bubble.rotation);
    }
    this.markWaiting();
  }

  /** Where the mug bubble is (`friend:x,y`, world px), or `none`, for the tests. */
  private markWaiting(): void {
    const to = this.host.svc.progress.delivery?.to;
    const b = this.bubble;
    const now = b && to ? `${to}:${Math.round(b.x)},${Math.round(b.y)}` : 'none';
    if (now === this.markedWaiting) return;
    this.markedWaiting = now;
    markState('cocoaWaiting', now);
  }

  /**
   * The "put the sled back" button: a round cream button by the guide
   * medallion with the sled, a mug and a curved back arrow (no words). It
   * shows only while the guide pulls the sled. Tapping it unhooks the sled
   * with a puff, with no penalty: the cocoa goes back to the kettle.
   */
  private addStopButton(): void {
    const { scene } = this.host;
    const { x, y, size } = COCOA_STOP;
    const r = size / 2;
    const g = scene.add.graphics();
    g.fillStyle(Palette.woodDark, 0.3).fillCircle(0, 5, r);
    g.fillStyle(Palette.cream, 1).fillCircle(0, 0, r);
    g.lineStyle(4, Palette.gold, 1).strokeCircle(0, 0, r - 2);
    // A little sled: two runners curling up at the front and a deck.
    g.lineStyle(4, 0x6b4a33, 1);
    g.beginPath();
    g.moveTo(-26, 16);
    g.lineTo(18, 16);
    g.arc(18, 10, 6, Math.PI / 2, -Math.PI / 2, true);
    g.strokePath();
    g.fillStyle(0xb5774a, 1).fillRoundedRect(-26, 2, 44, 9, 3);
    // The mug riding on it.
    g.fillStyle(0xd9544d, 1).fillRoundedRect(-14, -16, 18, 18, 4);
    g.lineStyle(3, 0xd9544d, 1).strokeCircle(6, -7, 5);
    g.fillStyle(0x7b4a2e, 1).fillEllipse(-5, -15, 14, 4);
    // The way back: a curved arrow over the top, pointing left (to the kettle).
    g.lineStyle(5, Palette.ink, 1);
    g.beginPath();
    g.arc(4, -14, 20, -0.15, -Math.PI + 0.35, true);
    g.strokePath();
    const tip = { x: 4 + Math.cos(-Math.PI + 0.35) * 20, y: -14 + Math.sin(-Math.PI + 0.35) * 20 };
    g.fillStyle(Palette.ink, 1).fillTriangle(tip.x - 9, tip.y + 2, tip.x + 5, tip.y + 4, tip.x - 1, tip.y + 15);
    const button = scene.add
      .container(x, y, [g])
      .setSize(size, size)
      .setScrollFactor(0)
      .setDepth(BUTTON_DEPTH)
      .setName('cocoa-stop')
      .setVisible(false)
      .setInteractive({ useHandCursor: true });
    button.on(Phaser.Input.Events.POINTER_UP, () => {
      if (!this.host.busy()) this.stop();
    });
    this.stopButton = button;
    mirror(scene, button, { label: 'Put the sled back', order: FOCUS.home + 2, when: () => button.visible, activate: () => this.stop() });
  }

  /** The button shows while a delivery is under way (not during the payoff). */
  private syncStop(): void {
    const button = this.stopButton;
    if (!button) return;
    const show = stopStep(this.state) === 'stop';
    if (show !== button.visible) {
      button.setVisible(show);
      if (button.input) button.input.enabled = show;
      if (show && !this.still) {
        button.setScale(0.6).setAlpha(0);
        this.host.scene.tweens.add({ targets: button, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' });
      } else button.setScale(1).setAlpha(1);
    }
    const now = show ? `${COCOA_STOP.x},${COCOA_STOP.y}` : 'none';
    if (now !== this.markedStop) markState('cocoaStop', (this.markedStop = now));
  }

  /**
   * Put the sled back: the sled, the rope, the mug and the rider go in a puff,
   * the rider walks with the guide again, the friend stops waiting, and the
   * kettle is ready for another go. No penalty, nothing lost.
   */
  stop(): void {
    if (stopStep(this.state) !== 'stop') return;
    const { svc, hero } = this.host;
    const s = HOME_MAP.scale;
    svc.sound.play(Tones.puff);
    if (this.sled) this.poof(this.shownX, this.shownY - 20 * s);
    else this.poof(hero.x, hero.y - 40 * s);
    svc.progress.cancelDelivery();
    this.stopShiver();
    this.loading = null;
    this.parked = false;
    hero.speedScale = 1;
    this.rope?.destroy();
    this.rope = null;
    if (this.mug) this.host.scene.tweens.killTweensOf(this.mug.list);
    this.mug?.destroy();
    this.mug = null;
    this.rider?.destroy();
    this.rider = null;
    this.sled?.destroy();
    this.sled = null;
    this.rail?.destroy();
    this.rail = null;
    this.host.riderChanged();
    this.markDelivery();
    this.mark('stop');
    this.syncStop();
  }

  /** What the last cocoa tap did (`start`, `carrying`, `wave`, `deliver`, `stop`, with the friend and a count), for the tests. */
  private mark(what: string, id?: string): void {
    markState('cocoaEvent', `${what}${id ? `:${id}` : ''}#${++this.events}`);
  }

  /** Every frame: pull the sled, draw the rope, shiver the friend and check for the arrival. */
  tick(dtMs: number): void {
    this.time += dtMs / 1000;
    this.markDelivery();
    // The guide walked off before reaching the sled: it hooks on behind the guide right here.
    if (this.carrying && !this.sled && !this.paying && (!this.loading || !this.loading() || this.host.hero.walkingTo === null)) this.load(false);
    if (!this.sled || this.parked) return;
    // The rider animates first; place() then seats it on the sled with the rig's ride depth.
    this.rider?.tick(dtMs / 1000);
    if (!this.paying) {
      this.tow.step(this.host.hero.x, this.host.hero.y);
      this.place(dtMs);
    }
    this.drawRope();
    const base = this.shiverBase;
    if (base && !this.paying) {
      // Shivering is drawn round the friend's spot, so it never wanders.
      base.view.x = base.x + (this.still ? 0 : Math.sin(this.time * Math.PI * 2 * SHIVER_HZ) * SHIVER_PX * HOME_MAP.scale);
      if (this.time >= this.shiverNext) {
        base.view.puppet.play('shiver');
        this.shiverNext = this.time + SHIVER_EVERY;
      }
      this.placeBubble();
      const s = HOME_MAP.scale;
      const { hero } = this.host;
      if (reachedFriend({ x: base.x / s, y: base.view.y / s }, { x: hero.x / s, y: hero.y / s }, { x: this.shownX / s, y: this.shownY / s })) this.arrive();
    }
  }

  /** Moves the shown sled toward its tow point and keeps the rider and mug in their seat. */
  private place(dtMs: number): void {
    const sled = this.sled!;
    const s = HOME_MAP.scale;
    this.shownX = dtMs > 0 ? ease(this.shownX, this.tow.sledX, dtMs, SLED_TAU) : this.tow.sledX;
    this.shownY = dtMs > 0 ? ease(this.shownY, this.tow.sledY, dtMs, SLED_TAU) : this.tow.sledY;
    sled.setPosition(this.shownX, this.shownY);
    sled.scaleX = this.tow.facing;
    sled.angle = this.tow.tilt;
    sled.setDepth(this.shownY);
    // The art's centre, turned with the sled about its runners' contact point (the container's origin).
    const r = (this.tow.tilt * Math.PI) / 180;
    const cx = this.shownX + TOW_SLED_LIFT * s * Math.sin(r);
    const cy = this.shownY - TOW_SLED_LIFT * s * Math.cos(r);
    this.rail?.setPosition(cx, cy).setScale(s * SLED_TOW_SCALE * this.tow.facing, s * SLED_TOW_SCALE).setAngle(this.tow.tilt).setDepth(this.shownY + 1.5);
    const rider = this.rider;
    // The deck seat, mirrored with the sled when it faces left, then turned with it.
    const seat = seatPoint(cx, cy, this.tow.tilt, TOW_SEAT, { dx: 0, dy: 0 }, s * SLED_TOW_SCALE, this.seatAt, this.tow.facing);
    if (rider) {
      rider.facing = this.tow.facing;
      // Ground-contact depth just over the sled (PANT-2632): riding, the puppet keeps it instead of its feet.
      rider.rideTo(seat.x, seat.y, this.tow.tilt, this.shownY + 1);
    }
    // The mug stays upright whatever the tilt (it never spills).
    this.mug?.setPosition(seat.x + 18 * s * this.tow.facing, seat.y - 30 * s).setDepth(this.shownY + 2);
  }

  /** The knit rope from the guide's paw to the sled's front: taut while pulling, drooping when slack. */
  private drawRope(): void {
    const rope = this.rope;
    if (!rope || !this.sled) return;
    const s = HOME_MAP.scale;
    const { hero } = this.host;
    const ax = hero.x - hero.facing * 14 * s;
    const ay = hero.y - 30 * s;
    // The top of the tow sled's far runner curl, from its runners' contact point (painting px).
    const bx = this.shownX + this.tow.facing * 66 * s;
    const by = this.shownY - 24 * s;
    const moving = hero.walkingTo !== null && !this.host.calm();
    const wobble = moving ? Math.sin(this.time * Math.PI * 6) : 0;
    const cx = (ax + bx) / 2;
    const cy = (ay + by) / 2 + this.tow.sag() + wobble;
    rope.clear();
    rope.setDepth(Math.min(hero.depth, this.sled.depth) - 0.5);
    for (const [width, color] of [
      [5 * s, YARN],
      [2 * s, KNIT],
    ] as const) {
      rope.lineStyle(width, color, 1);
      rope.beginPath();
      rope.moveTo(ax, ay);
      for (let i = 1; i <= 12; i++) {
        const t = i / 12;
        const u = 1 - t;
        rope.lineTo(u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by);
      }
      rope.strokePath();
    }
  }

  /** The sled reached the friend: the hand-over, the scarf, the clink, the hug and the hearts. */
  private arrive(): void {
    const { scene, svc, hero } = this.host;
    const to = svc.progress.delivery?.to;
    const friend = to ? this.host.friendView(to) : null;
    if (!to || !friend) return;
    this.paying = true;
    this.stopShiver();
    this.syncStop();
    this.mark('arrive', to);
    hero.stopWalk();
    const calm = this.host.calm();
    const total = calm ? PAYOFF_CALM_MS : PAYOFF_MS;
    const k = total / PAYOFF_MS;
    const s = HOME_MAP.scale;
    // 1. The rider hops off and hands the mug over (500 ms).
    const rider = this.rider;
    if (rider) {
      rider.angle = 0;
      rider.puppet.stop('seat');
      scene.tweens.add({ targets: rider, x: friend.x - friend.facing * 46 * s, y: friend.y, duration: 500 * k, ease: 'Quad.easeOut' });
    }
    if (this.mug) scene.tweens.add({ targets: this.mug, x: friend.x + 10 * s, y: friend.y - 52 * s, duration: 500 * k, ease: 'Sine.easeInOut' });
    // 2. The friend's scarf wraps on (400 ms), 3. the mugs clink.
    scene.time.delayedCall(500 * k, () => {
      dressWorn(scene, friend.puppet, { ...svc.progress.outfitOf(friend.puppet.skin), scarf: true });
      if (!calm) thereAndBack(scene, friend, { scaleX: (rest) => rest * 1.06 }, { duration: 200 * k });
      scene.time.delayedCall(400 * k, () => svc.sound.play(Tones.clink));
    });
    // 4. A group hug (900 ms): the three squeeze together and cheer.
    scene.time.delayedCall(1100 * k, () => {
      for (const v of [hero, friend, rider]) {
        if (!v) continue;
        v.puppet.play('cheer');
        if (!calm) thereAndBack(scene, v, { scaleY: (rest) => rest * 0.94 }, { duration: 220, repeat: 1 });
      }
    });
    // 5. The hearts (and a star the first time for this friend), then the delivery is done.
    scene.time.delayedCall(2000 * k, () => {
      const got = svc.progress.finishDelivery();
      this.floatTokens(friend.x, friend.y - 90 * s, got.hearts, got.stars);
      this.host.say(line('lantern.sled.cocoa-thanks'));
    });
    scene.time.delayedCall(total, () => this.endPayoff(friend));
  }

  /**
   * Hearts pop up over the friend and fly to the heart counter; a first-time
   * star rises above them with a glow and flies to the star counter (with one
   * jar, everything goes to the star counter).
   */
  private floatTokens(x: number, y: number, hearts: number, stars: number): void {
    const { scene } = this.host;
    const s = HOME_MAP.scale;
    // The counters are drawn by the UI scene over the screen; this is where they sit on the map now.
    const cam = scene.cameras.main;
    const heartsAt = cam.getWorldPoint(JARS === 'one' ? HUD.stars.x : HUD.hearts.x, HUD.hearts.y);
    const starsAt = cam.getWorldPoint(HUD.stars.x, HUD.stars.y);
    for (let i = 0; i < hearts; i++) {
      const heart = scene.add.text(x + (i - (hearts - 1) / 2) * 34 * s, y, '♥', { fontSize: `${Math.round(40 * s)}px`, color: '#e8485f' }).setOrigin(0.5).setDepth(this.host.payoffDepth + 2).setAlpha(0);
      scene.tweens.chain({
        targets: heart,
        tweens: [
          { alpha: 1, y: y - 20 * s, duration: 220, delay: i * 160 },
          { x: heartsAt.x, y: heartsAt.y, scale: 0.6, duration: 800, ease: 'Cubic.easeIn' },
          { alpha: 0, duration: 120 },
        ],
        onComplete: () => heart.destroy(),
      });
    }
    for (let i = 0; i < stars; i++) {
      const glow = scene.add.image(x, y - 40 * s, this.host.fx.glow).setDisplaySize(90 * s, 90 * s).setDepth(this.host.payoffDepth + 1).setAlpha(0);
      const star = scene.add.text(x, y - 40 * s, '★', { fontSize: `${Math.round(56 * s)}px`, color: '#ffc93c' }).setOrigin(0.5).setDepth(this.host.payoffDepth + 2).setAlpha(0);
      scene.tweens.chain({
        targets: [star, glow],
        tweens: [
          { alpha: 1, duration: 260, delay: 500 },
          { x: starsAt.x, y: starsAt.y, scale: 0.6, duration: 1000, ease: 'Cubic.easeIn' },
          { alpha: 0, duration: 120 },
        ],
        onComplete: () => {
          star.destroy();
          glow.destroy();
        },
      });
    }
  }

  /** The rider walks with the guide again; the sled stays parked beside the friend until the kettle is tapped again. */
  private endPayoff(friend: PuppetView): void {
    this.paying = false;
    this.parked = true;
    // The tow can stop against the lit spruce and post by Wick. Roll the empty
    // sled onto the open stretch below the mouse, keeping its rail in register.
    if (friend.puppet.skin === 'wick' && this.sled) {
      const park = toScreen({ x: 405, y: 876 });
      this.host.scene.tweens.add({
        targets: this.rail ? [this.sled, this.rail] : this.sled,
        x: `+=${park.x - this.sled.x}`,
        y: `+=${park.y - this.sled.y}`,
        duration: this.still ? 0 : 360,
        ease: 'Quad.easeOut',
      });
    }
    this.host.hero.speedScale = 1;
    this.rope?.destroy();
    this.rope = null;
    if (this.mug) this.host.scene.tweens.killTweensOf(this.mug.list);
    this.mug?.destroy();
    this.mug = null;
    this.rider?.destroy();
    this.rider = null;
    this.host.riderChanged();
    friend.puppet.stop('shiver');
    this.markDelivery();
    this.syncStop();
  }

  /** A new delivery: the parked sled from the last one fades away (it is back by the kettle). */
  private dropParked(): void {
    const sled = this.sled;
    const rail = this.rail;
    this.parked = false;
    this.sled = null;
    this.rail = null;
    if (!sled) return;
    this.host.scene.tweens.add({ targets: rail ? [sled, rail] : sled, alpha: 0, duration: 600, onComplete: () => (sled.destroy(), rail?.destroy()) });
  }

  /** Tapping the sled or the rider: a giggle and a puff of steam. It never cancels anything. */
  private giggle(): void {
    if (this.host.busy()) return;
    this.host.svc.sound.play(Tones.giggle);
    this.rider?.puppet.play('cheer');
    this.poof(this.shownX, this.shownY - 50 * HOME_MAP.scale);
  }

  private poof(x: number, y: number): void {
    const { scene } = this.host;
    const s = HOME_MAP.scale;
    const puffs = this.host.calm() ? 1 : 3;
    for (let i = 0; i < puffs; i++) {
      const p = scene.add.image(x, y, this.host.fx.puff).setDisplaySize(26 * s, 26 * s).setAlpha(0.9).setDepth(this.host.payoffDepth);
      scene.tweens.add({ targets: p, x: x + (i - 1) * 26 * s, y: y - 40 * s, displayWidth: 54 * s, displayHeight: 54 * s, alpha: 0, duration: 700, onComplete: () => p.destroy() });
    }
  }

  private addToy(toy: SledToy): void {
    const { scene } = this.host;
    const s = HOME_MAP.scale;
    const at = toScreen(toy.at);
    let view: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
    if (scene.textures.exists(HOME_PROPS_KEY)) {
      if (toy.kind === 'drift') {
        const frame = this.toys.length % 2 === 0 ? HOME_PROP_FRAME.snowdriftA : HOME_PROP_FRAME.snowdriftB;
        view = scene.add
          .image(at.x, at.y + 18 * s, HOME_PROPS_KEY, frame)
          .setOrigin(0.5, 0.92)
          .setDisplaySize(78 * s, 66 * s)
          .setDepth(at.y + 20 * s)
          .setName(`sled-toy-${toy.id}`);
      } else {
        view = scene.add
          .image(at.x, at.y + 26 * s, HOME_PROPS_KEY, HOME_PROP_FRAME.trailBell)
          .setOrigin(0.5, 0.92)
          .setDisplaySize(64 * s, 68 * s)
          .setDepth(at.y + 20 * s)
          .setName(`sled-toy-${toy.id}`);
      }
    } else {
      const g = scene.add.graphics({ x: at.x, y: at.y }).setDepth(at.y + 20 * s).setName(`sled-toy-${toy.id}`);
      if (toy.kind === 'drift') {
        g.fillStyle(0xdfe9f4).fillEllipse(0, 10 * s, 70 * s, 26 * s);
        g.fillStyle(0xfbfdfe).fillEllipse(-8 * s, 2 * s, 46 * s, 30 * s).fillEllipse(14 * s, 6 * s, 34 * s, 20 * s);
      } else {
        // A little bell on a post.
        g.fillStyle(0x7a5238).fillRect(-3 * s, -6 * s, 6 * s, 34 * s);
        g.fillStyle(0xf2c14e).fillTriangle(-16 * s, -6 * s, 16 * s, -6 * s, 0, -34 * s);
        g.fillStyle(0xf2c14e).fillEllipse(0, -6 * s, 34 * s, 10 * s);
        g.fillStyle(0xb8892a).fillCircle(0, -1 * s, 4 * s);
      }
      view = g;
    }
    const zone = this.touchZone(toy, `sled-toy-${toy.id}`, () => this.tapToy(entry));
    const entry: Toy = { toy, view, zone, baseScaleX: view.scaleX, baseScaleY: view.scaleY, at: { ...toy.at }, popped: false };
    this.toys.push(entry);
  }

  /** Dev-mode editable handles for the cocoa kettle and all sled-trail snowdrifts and bells. */
  getDevObjects(savedProps?: Readonly<Record<string, Pt>>): DevEditableObject[] {
    const out: DevEditableObject[] = [];
    if (this.kettleView) {
      const id = 'cocoa-kettle';
      const handle: DevEditableObject = {
        id,
        kind: 'prop',
        label: 'Cocoa Kettle',
        pt: { ...this.kettleAt },
        radius: 46,
        moveTo: (pt) => {
          handle.pt = { x: pt.x, y: pt.y };
          this.moveKettleTo(pt);
        },
      };
      const saved = savedProps?.[id];
      if (saved) handle.moveTo(saved);
      out.push(handle);
    }
    for (const entry of this.toys) {
      const id = `sled-${entry.toy.id}`;
      const label = entry.toy.kind === 'drift' ? `Snowdrift (${entry.toy.id})` : `Trail Bell (${entry.toy.id})`;
      const handle: DevEditableObject = {
        id,
        kind: 'prop',
        label,
        pt: { ...entry.at },
        radius: 34,
        moveTo: (pt) => {
          handle.pt = { x: pt.x, y: pt.y };
          this.moveToyTo(entry, pt);
        },
      };
      const saved = savedProps?.[id];
      if (saved) handle.moveTo(saved);
      out.push(handle);
    }
    return out;
  }

  private moveKettleTo(pt: Pt): void {
    const { scene } = this.host;
    const s = HOME_MAP.scale;
    this.kettleAt = { x: pt.x, y: pt.y };
    const at = toScreen(pt);
    this.kettleView?.setPosition(at.x, at.y).setDepth(at.y + 28 * s);
    this.kettleZone?.setPosition(at.x, at.y);
    const baseDepth = (this.kettleView?.depth ?? at.y + 28 * s) + 1;
    this.steam.forEach((puff, i) => {
      scene.tweens.killTweensOf(puff);
      puff.setPosition(at.x - 18 * s, at.y - 26 * s).setDisplaySize(16 * s, 16 * s).setAlpha(0).setDepth(baseDepth);
      if (!this.host.calm()) {
        scene.tweens.add({
          targets: puff,
          y: at.y - 68 * s,
          x: at.x - 28 * s,
          alpha: { from: 0.8, to: 0 },
          displayWidth: 30 * s,
          displayHeight: 30 * s,
          duration: 1500,
          delay: i * 500,
          repeat: -1,
        });
      }
    });
    markState('cocoaKettle', `${Math.round(at.x)},${Math.round(at.y)}`);
  }

  private moveToyTo(entry: Toy, pt: Pt): void {
    const s = HOME_MAP.scale;
    entry.at = { x: pt.x, y: pt.y };
    const at = toScreen(pt);
    const hasProps = this.host.scene.textures.exists(HOME_PROPS_KEY);
    const yOff = hasProps ? (entry.toy.kind === 'drift' ? 18 * s : 26 * s) : 0;
    entry.view.setPosition(at.x, at.y + yOff).setDepth(at.y + 20 * s);
    entry.zone.setPosition(at.x, at.y);
    this.markToys();
  }

  private tapToy(entry: Toy): void {
    const { scene, svc } = this.host;
    const { toy, view } = entry;
    if (toy.kind === 'bell') {
      svc.sound.play(bellTone(toy, svc.progress.equipped('chime')));
      if (!this.host.calm()) {
        entry.swing?.stop();
        view.setAngle(0);
        // steady-ok: guarded by hand, the rest value is angle 0 (the old swing is stopped above; both ends are fixed from/to)
        entry.swing = scene.tweens.add({ targets: view, angle: { from: -14, to: 14 }, duration: 120, yoyo: true, repeat: 1, onComplete: () => view.setAngle(0) });
      }
      return;
    }
    if (entry.popped) {
      svc.sound.play(Tones.tap);
      return;
    }
    entry.popped = true;
    svc.sound.play(Tones.pop);
    this.poof(view.x, view.y);
    scene.tweens.add({ targets: view, scaleX: entry.baseScaleX * 0.2, scaleY: entry.baseScaleY * 0.1, alpha: 0, duration: 160 });
    this.markToys();
    scene.time.delayedCall(REGROW_MS, () => {
      if (!view.active) return;
      entry.popped = false;
      scene.tweens.add({ targets: view, scaleX: entry.baseScaleX, scaleY: entry.baseScaleY, alpha: 1, duration: 500, ease: 'Back.easeOut' });
      this.markToys();
    });
  }

  /** Toys ready to tap (`id:x,y`, world screen px) and drifts popped, for the tests. */
  private markToys(): void {
    const ready = this.toys.map((t) => `${t.toy.id}:${Math.round(t.view.x)},${Math.round(t.view.y)}`).join(' ');
    const popped = this.toys.filter((t) => t.popped).map((t) => t.toy.id).sort().join(' ') || 'none';
    const marked = `${ready}|${popped}`;
    if (marked === this.markedToys) return;
    this.markedToys = marked;
    markState('sledToys', ready);
    markState('sledToysPopped', popped);
  }

  /** `rider>to` while a delivery is under way, else `none` (and where the kettle is), and whether the sled is hooked on, for the tests. */
  private markDelivery(): void {
    const sled = this.sled && !this.parked ? 'hooked' : 'none';
    if (sled !== this.markedSled) markState('cocoaSled', (this.markedSled = sled));
    const d = this.host.svc.progress.delivery;
    const now = d ? `${d.rider}>${d.to}` : 'none';
    if (now === this.markedDelivery) return;
    this.markedDelivery = now;
    markState('delivery', now);
    const kettle = toScreen(this.kettleAt);
    markState('cocoaKettle', `${Math.round(kettle.x)},${Math.round(kettle.y)}`);
  }
}
