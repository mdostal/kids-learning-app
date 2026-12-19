import Phaser from 'phaser';
import { line } from '../../content';
import { HOME_PROP_FRAME, HOME_PROPS_KEY } from '../../core/lantern/assets';
import { ARRIVE_REACH, bellTone, COCOA_KETTLE, pickDeliveryFriend, pickRider, SLED_TOYS, type CocoaSpot, type SledToy } from '../../core/lantern/cocoa';
import type { FriendId } from '../../core/lantern/friends';
import { HOME_MAP, toScreen, TRAIL_NODES, type Pt } from '../../core/lantern/homeMap';
import type { DevEditableObject } from './devMapOverlay';
import { SLED_SEATS } from '../../core/lantern/sledRig';
import { REGROW_MS } from '../../core/lantern/worldThings';
import { ease, ROPE_LEN, Tow } from '../../core/lantern/tow';
import { JARS } from '../../core/economy/earn';
import { HUD } from '../../core/layout';
import { dayOf } from '../../core/progress';
import { Tones } from '../../core/sound';
import { dressWorn } from './wool';
import { roundCreature } from '../../lantern/rig';
import { PuppetView, type WalkBounds } from '../../puppet/phaser/PuppetView';
import { Puppet } from '../../puppet/puppet';
import { parseRig } from '../../puppet/schema';
import { markState, type Services } from '../../services';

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
  /** The painted sled cut from the map, or null while its tiles are loading. */
  sledTexture(): string | null;
  /** Walk the guide along the trails to a junction, then `done`. */
  walkToNode(node: keyof typeof TRAIL_NODES, done: () => void): void;
  /** Who rides changed: the scene hides that friend's own view while it sits in the sled. */
  riderChanged(): void;
}

/** The guide walks at this share of its speed while pulling the sled, so the pull reads as effort. */
export const TOW_SPEED = 0.8;
/** The shown sled eases toward its tow point with this time constant (ms). */
const SLED_TAU = 90;
/** The rider's seat in the sled: the sled rig's back seat (PANT-2632), sled px before the map scale. */
const SEAT = SLED_SEATS.back;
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

interface Toy {
  readonly toy: SledToy;
  readonly view: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;
  readonly baseScaleX: number;
  readonly baseScaleY: number;
  at: Pt;
  popped: boolean;
}

export class CocoaDelivery {
  private readonly tow = new Tow(ROPE_LEN * HOME_MAP.scale);
  private kettleView: Phaser.GameObjects.Container | null = null;
  private kettleZone: Phaser.GameObjects.Zone | null = null;
  private kettleAt: Pt = { ...COCOA_KETTLE.at };
  private sled: Phaser.GameObjects.Container | null = null;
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

  constructor(private readonly host: CocoaHost) {}

  /** The friend sitting in the sled now, if any (the scene hides its own view). */
  get riderId(): FriendId | null {
    return this.host.svc.progress.delivery?.rider === 'lantern' ? null : ((this.host.svc.progress.delivery?.rider as FriendId | undefined) ?? null);
  }

  /** The guide is pulling the sled: doors and signs say "cocoa first" instead of opening. */
  get carrying(): boolean {
    return this.host.svc.progress.delivery !== undefined;
  }

  /** Draws the kettle and the toys, and carries on a delivery saved before a reload or a trip away. */
  create(): void {
    this.addKettle();
    for (const toy of SLED_TOYS) this.addToy(toy);
    this.markToys();
    if (this.carrying) this.load(true);
    this.markDelivery();
  }

  /** Called when the scene shuts down: everything here goes with it (no timers are left to fire). */
  destroy(): void {
    this.host.hero.speedScale = 1;
    this.toys.length = 0;
    this.steam.length = 0;
    this.kettleView = this.kettleZone = null;
    this.sled = this.rope = this.mug = this.ring = null;
    this.rider = null;
    this.shiverBase = null;
  }

  /** The friend waiting for the cocoa: tapping it greets it, but it stays put for the sled (it does not follow the guide). */
  isWaiting(id: FriendId): boolean {
    return this.host.svc.progress.delivery?.to === id;
  }

  /** "Let's bring the cocoa first!" with a pulse of the friend's glow ring (a door or sign tapped while carrying). */
  cocoaFirst(): void {
    this.host.say(line('lantern.sled.cocoa-first'));
    const ring = this.ring;
    if (ring && !this.host.calm()) this.host.scene.tweens.add({ targets: ring, scale: ring.scale * 1.35, duration: 260, yoyo: true, ease: 'Sine.easeOut' });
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
    this.kettleZone = this.touchZone(COCOA_KETTLE, 'cocoa-kettle', () => this.tapKettle());
  }

  /** A tap box over a cocoa thing; a tap on it never walks the guide (the scene skips taps that hit a game object). */
  private touchZone(spot: CocoaSpot, name: string, tap: () => void): Phaser.GameObjects.Zone {
    const at = toScreen(spot.at);
    const size = spot.size * HOME_MAP.scale;
    const zone = this.host.scene.add.zone(at.x, at.y, size, size).setInteractive({ useHandCursor: true }).setName(name);
    zone.on(Phaser.Input.Events.POINTER_UP, () => {
      if (!this.host.busy()) tap();
    });
    return zone;
  }

  private tapKettle(): void {
    const { svc } = this.host;
    if (this.paying) return;
    if (this.carrying) {
      this.host.say(line('lantern.sled.cocoa-waiting'));
      return;
    }
    const rider = pickRider(svc.progress.buddy as FriendId | undefined);
    const to = pickDeliveryFriend(svc.progress.metFriends, rider, dayOf(new Date()));
    if (!svc.progress.startDelivery({ rider, to })) return;
    svc.sound.play(Tones.cocoa);
    this.host.say(line('lantern.sled.cocoa-go'));
    this.dropParked();
    this.markDelivery();
    // The guide steps over to the sled by the kettle, and the rider climbs in.
    this.host.walkToNode('sledHill', () => {
      if (this.carrying && !this.sled) this.load(false);
    });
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
    const start = resumed ? { x: hero.x - hero.facing * behind, y: hero.y } : { x: kettle.x - 30 * s, y: kettle.y + 48 * s };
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
  }

  private buildSled(x: number, y: number): void {
    const { scene } = this.host;
    const s = HOME_MAP.scale;
    const tex = this.host.sledTexture();
    const body: Phaser.GameObjects.GameObject[] = [];
    if (tex) body.push(scene.add.image(0, -20 * s, tex).setScale(s * 0.8));
    else {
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
    sled.setSize(90 * s, 60 * s);
    sled.setInteractive({ useHandCursor: true });
    sled.on(Phaser.Input.Events.POINTER_UP, () => this.giggle());
    this.sled = sled;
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
    if (!(this.host.still?.() ?? this.host.calm())) this.host.scene.tweens.add({ targets: this.ring, alpha: 0.35, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.shiverNext = this.time;
  }

  private stopShiver(): void {
    if (this.shiverBase) this.shiverBase.view.x = this.shiverBase.x;
    this.shiverBase = null;
    this.ring?.destroy();
    this.ring = null;
  }

  /** Every frame: pull the sled, draw the rope, shiver the friend and check for the arrival. */
  tick(dtMs: number): void {
    this.time += dtMs / 1000;
    this.markDelivery();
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
      base.view.x = base.x + (this.host.calm() ? 0 : Math.sin(this.time * Math.PI * 2 * SHIVER_HZ) * SHIVER_PX * HOME_MAP.scale);
      if (this.time >= this.shiverNext) {
        base.view.puppet.play('shiver');
        this.shiverNext = this.time + SHIVER_EVERY;
      }
      if (Math.hypot(this.shownX - base.x, this.shownY - base.view.y) <= ARRIVE_REACH * HOME_MAP.scale) this.arrive();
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
    const rider = this.rider;
    if (rider) {
      rider.facing = this.tow.facing;
      // Ground-contact depth just over the sled (PANT-2632): riding, the puppet keeps it instead of its feet.
      rider.rideTo(this.shownX + SEAT.x * s * this.tow.facing, this.shownY + SEAT.y * s, this.tow.tilt * 0.55, this.shownY + 1);
    }
    // The mug stays upright whatever the tilt (it never spills).
    this.mug?.setPosition(this.shownX + (SEAT.x + 18) * s * this.tow.facing, this.shownY + (SEAT.y - 30) * s).setDepth(this.shownY + 2);
  }

  /** The knit rope from the guide's paw to the sled's front: taut while pulling, drooping when slack. */
  private drawRope(): void {
    const rope = this.rope;
    if (!rope || !this.sled) return;
    const s = HOME_MAP.scale;
    const { hero } = this.host;
    const ax = hero.x - hero.facing * 14 * s;
    const ay = hero.y - 30 * s;
    const bx = this.shownX + this.tow.facing * 36 * s;
    const by = this.shownY - 10 * s;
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
      if (!calm) scene.tweens.add({ targets: friend, scaleX: friend.scaleX * 1.06, duration: 200 * k, yoyo: true });
      scene.time.delayedCall(400 * k, () => svc.sound.play(Tones.clink));
    });
    // 4. A group hug (900 ms): the three squeeze together and cheer.
    scene.time.delayedCall(1100 * k, () => {
      for (const v of [hero, friend, rider]) {
        if (!v) continue;
        v.puppet.play('cheer');
        if (!calm) scene.tweens.add({ targets: v, scaleY: v.scaleY * 0.94, duration: 220, yoyo: true, repeat: 1 });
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
  }

  /** A new delivery: the parked sled from the last one fades away (it is back by the kettle). */
  private dropParked(): void {
    const sled = this.sled;
    this.parked = false;
    this.sled = null;
    if (!sled) return;
    this.host.scene.tweens.add({ targets: sled, alpha: 0, duration: 600, onComplete: () => sled.destroy() });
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
      if (!this.host.calm()) scene.tweens.add({ targets: view, angle: { from: -14, to: 14 }, duration: 120, yoyo: true, repeat: 1, onComplete: () => view.setAngle(0) });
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

  /** `rider>to` while a delivery is under way, else `none` (and where the kettle is), for the tests. */
  private markDelivery(): void {
    const d = this.host.svc.progress.delivery;
    const now = d ? `${d.rider}>${d.to}` : 'none';
    if (now === this.markedDelivery) return;
    this.markedDelivery = now;
    markState('delivery', now);
    const kettle = toScreen(this.kettleAt);
    markState('cocoaKettle', `${Math.round(kettle.x)},${Math.round(kettle.y)}`);
  }
}
