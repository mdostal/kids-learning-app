import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { LANTERN_ASSET_ROOT } from '../core/lantern/assets';
import { FOCUS } from '../core/mirrorLayout';
import { reducedMotion } from '../core/motion';
import { BADGE_NAME, type Child } from '../core/progress';
import { isBigKid } from '../core/skills';
import { Tones } from '../core/sound';
import { WHO_GUIDE, WHO_RING, WHO_ROOM, WHO_WINDOW, whoRow, type WhoRow } from '../core/whoLayout';
import { SceneKey } from '../core/worlds';
import { roundCreature } from '../lantern/rig';
import { ensureSoftRadialTex, PuppetView } from '../puppet/phaser/PuppetView';
import { Puppet } from '../puppet/puppet';
import { parseRig } from '../puppet/schema';
import { markState, services } from '../services';
import { mirror } from '../ui/a11yMirrors';
import { releaseBoot, whenBootLeaves } from '../ui/bootScreen';
import { DPR } from './hiDpi';
import { guideScale, paintGuide } from './lantern/guidePortrait';
import { dressWorn } from './lantern/wool';
import { opening } from './opening';
import { thereAndBack } from './steady';
import { artUrl, badgeTex, Tex } from './textures';

const GLOW = 'who.glow';
const SHADOW = 'who.shadow';
const BIG_KID = 'who.big-kid';
const badgeKey = (child: Child): string => `who.${badgeTex(child.badge)}`;

const WOOD = 0x6b3a22;
const NIGHT = 0x1b2239;
const RIM = 0xfff3d6;
const RIM_PX = 5;
/** The big-kid mark: this much of the animal's size, this far from the badge's middle (of the touch circle). */
const MARK = { size: 0.4, off: 0.335 };

/** Motion, in ms (.pHive/design/who-is-playing/brief.md). */
const ROOM_IN = 380;
const BADGE_IN = 260;
const BADGE_STEP = 40;
const FADE_IN = 200;
const PICK_AFTER = 180;
const LEAVE = 220;

/**
 * The picker's own pictures, asked for by the boot scene only when there is somebody to ask: the cabin, the felt ring,
 * and the children's badges drawn big (the ones every screen shares are 120 px and would blur at this size).
 */
export function loadWhoArt(scene: Phaser.Scene, children: readonly Child[]): void {
  for (const art of [WHO_ROOM, WHO_RING]) scene.load.image(art.key, LANTERN_ASSET_ROOT + art.file);
  const px = Math.round(whoRow(children.length).animal * Math.min(2, Math.max(1, DPR)));
  for (const child of children) scene.load.svg(badgeKey(child), artUrl(badgeTex(child.badge)), { width: px, height: px });
  if (children.some((c) => isBigKid(c.band))) scene.load.svg(BIG_KID, artUrl(Tex.BigKid), { width: Math.round(px * MARK.size), height: Math.round(px * MARK.size) });
}

interface Badge {
  readonly view: Phaser.GameObjects.Container;
  readonly glow: Phaser.GameObjects.Image;
  readonly hit: Phaser.GameObjects.Zone;
}

/**
 * "Who is playing?" (plan section 3; painted in t-129): shown at launch when more than one child plays on this
 * tablet. A dim cabin, the guide on the little chair, and one big badge per child on the rug; a child taps their own
 * animal. No words. With one child it never shows.
 */
export class WhoScene extends Phaser.Scene {
  private room!: Phaser.GameObjects.Container;
  private guide: PuppetView | null = null;
  private badges: Badge[] = [];
  /** A badge was tapped and its child is about to be picked (set back when the picker opens again). */
  private picking = false;
  private chosen: Badge | null = null;
  /** The device asks for less motion, or any child here has Calm on: nobody is chosen yet, so the calmest wins. */
  private still = false;
  /** What `data-who-guide` says now, and the different pictures of the guide drawn while it waved (`markGuide`). */
  private guideDoing = '';
  private readonly wavePoses = new Set<string>();

  constructor() {
    super(SceneKey.Who);
  }

  create(): void {
    this.picking = false;
    this.chosen = null;
    this.guideDoing = '';
    this.wavePoses.clear();
    const { progress, lines, sound } = services(this);
    const kids = progress.children;
    this.still = reducedMotion(kids.some((c) => c.calm));
    paintGuide(this);
    if (this.scene.isActive(SceneKey.Hub)) this.scene.pause(SceneKey.Hub);

    // Covers the hub and the top bar and catches every tap.
    this.add.zone(0, 0, GAME_WIDTH, GAME_HEIGHT).setOrigin(0).setInteractive();
    this.makeRoom();

    const row = whoRow(kids.length);
    this.badges = kids.map((child, i) => {
      const badge = this.makeBadge(child, row, i);
      badge.hit.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        if (this.picking && this.chosen !== badge) return; // the first badge tapped is the one: no other lights up
        this.chosen = badge;
        sound.play(Tones.tap);
        this.press(badge);
        // The pick follows the first tap by one bounce, whatever the taps after it do: a child who keeps
        // tapping her badge restarts the bounce each time, and must not wait for it to end.
        if (this.picking) return;
        this.picking = true;
        this.time.delayedCall(PICK_AFTER, () => this.pick(child.id, badge));
      });
      mirror(this, badge.hit, { label: child.name?.trim() || BADGE_NAME[child.badge] || `Player ${i + 1}`, order: FOCUS.modal, modal: true });
      return badge;
    });

    // The boot screen goes once this is drawn; the room moves, and the guide asks, when a child can see it.
    this.enterFrom();
    const callOff = whenBootLeaves(() => {
      this.enter();
      if (this.picking) return; // answered already, through the loading screen
      this.guide?.puppet.play('wave');
      lines.say(line('guide.who.pick'));
    });
    this.game.events.once(Phaser.Core.Events.POST_RENDER, releaseBoot);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      callOff();
      opening.answered();
      markState('who', '0');
      this.guide = null;
      this.badges = [];
      this.forgetArt();
    });
    markState('who', '1');
  }

  override update(_time: number, deltaMs: number): void {
    if (!this.still) this.guide?.tick(Math.min(deltaMs / 1000, 1 / 20));
    this.markGuide();
  }

  /**
   * Says what the guide is doing, for the tests (it once stood frozen here and nobody noticed): `data-who-guide` is
   * 'wave' while it waves, 'rest' between waves, 'still' where nothing may move (Calm, or a device that asks for
   * less motion) and 'picture' where it is the flat look's still picture. `data-who-guide-wave` counts the different
   * pictures of it drawn while it waved: a wave that is only asked for, and never drawn, stays at 1.
   */
  private markGuide(): void {
    const guide = this.guide;
    const doing = !guide ? 'picture' : this.still ? 'still' : guide.puppet.currentAction?.clip === 'wave' ? 'wave' : 'rest';
    if (doing !== this.guideDoing) markState('whoGuide', (this.guideDoing = doing));
    if (!guide || doing !== 'wave') return;
    const seen = this.wavePoses.size;
    this.wavePoses.add(guide.shown());
    if (this.wavePoses.size !== seen) markState('whoGuideWave', this.wavePoses.size);
  }

  /** The cabin with the guide in it. It scales round its own window. */
  private makeRoom(): void {
    ensureSoftRadialTex(this, GLOW, [
      [0, 'rgba(255, 202, 106, 0.5)'],
      [0.55, 'rgba(255, 181, 46, 0.18)'],
      [1, 'rgba(255, 181, 46, 0)'],
    ]);
    ensureSoftRadialTex(this, SHADOW, [
      [0, 'rgba(26, 10, 6, 0.8)'],
      [1, 'rgba(26, 10, 6, 0)'],
    ]);
    const { x, y } = WHO_WINDOW;
    this.room = this.add.container(x, y).setName('who-room');
    // Wider than the screen, so nothing shows round the room whatever its size; and the whole room if its picture did not come.
    this.room.add(this.add.rectangle(GAME_WIDTH / 2 - x, GAME_HEIGHT / 2 - y, GAME_WIDTH * 1.2, GAME_HEIGHT * 1.2, WOOD));
    if (this.textures.exists(WHO_ROOM.key)) this.room.add(this.add.image(-x, -y, WHO_ROOM.key).setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT));
    this.room.add([
      this.add.rectangle(-x, -y, GAME_WIDTH, GAME_HEIGHT, NIGHT, 0.24).setOrigin(0),
      this.add.image(603 - x, 330 - y, GLOW).setDisplaySize(760, 560),
      this.add.image(WHO_GUIDE.x - x, WHO_GUIDE.y - y, SHADOW).setDisplaySize(92, 14).setAlpha(0.6),
      this.makeGuide(WHO_GUIDE.x - x, WHO_GUIDE.y - y),
    ]);
  }

  /** The guide itself, so it can wave; its still picture where the painted character is not loaded (the flat look). */
  private makeGuide(x: number, y: number): Phaser.GameObjects.GameObject {
    const { progress } = services(this);
    const view = new PuppetView(this, 0, 0, new Puppet(parseRig(roundCreature), progress.walker, { seed: 11 }), {
      interactive: false,
      shadow: false,
      bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    });
    dressWorn(this, view.puppet, progress.outfitOf(view.puppet.skin));
    view.freeze(0);
    const box = view.partBounds();
    // Its own tap target lies in the scene, not in the room that moves: the guide only asks here.
    view.zone.disableInteractive();
    if (!box || box.height <= 0) {
      view.destroy();
      this.guide = null;
      return this.add.image(x, y, Tex.Guide).setOrigin(0.5, 0.98).setScale(guideScale(this) * (WHO_GUIDE.height / 170)).setName('who-guide');
    }
    const holder = this.add.container(x, y, [view]).setScale(WHO_GUIDE.height / box.height);
    this.guide = view.setName('who-guide') as PuppetView;
    if (!this.still) view.thaw();
    return holder;
  }

  private makeBadge(child: Child, row: WhoRow, i: number): Badge {
    const { x, y } = row.at[i];
    const { touch, ring, animal } = row;
    const glow = this.add.image(0, 0, GLOW).setDisplaySize(touch * 1.75, touch * 1.75).setAlpha(0);
    const own = badgeKey(child);
    const parts: Phaser.GameObjects.GameObject[] = [
      glow,
      this.add.image(0, touch * 0.48, SHADOW).setDisplaySize(touch * 0.88, touch * 0.2),
      this.add.circle(0, 0, touch / 2 + RIM_PX, RIM).setIterations(0.005),
      this.add.image(0, 0, this.textures.exists(own) ? own : badgeTex(child.badge)).setDisplaySize(animal, animal),
    ];
    if (this.textures.exists(WHO_RING.key)) parts.push(this.add.image(0, 0, WHO_RING.key).setDisplaySize(ring, ring));
    // A big-kid (band D or E) child's badge wears the wordless big-kid mark, on the badge's lower-right.
    if (isBigKid(child.band)) {
      const key = this.textures.exists(BIG_KID) ? BIG_KID : Tex.BigKid;
      parts.push(this.add.image(touch * MARK.off, touch * MARK.off, key).setDisplaySize(animal * MARK.size, animal * MARK.size).setName(`who-big-kid-${child.id}`));
    }
    const view = this.add.container(x, y, parts).setName(`who-badge-${child.id}`);
    // What takes the tap never moves, so a tap while the badges come in lands.
    const hit = this.add
      .zone(x, y, touch, touch)
      .setName(`who-${child.id}`)
      .setInteractive({ hitArea: new Phaser.Geom.Circle(touch / 2, touch / 2, touch / 2), hitAreaCallback: Phaser.Geom.Circle.Contains, useHandCursor: true });
    return { view, glow, hit };
  }

  /** Before the entrance: stepped up to the window, the badges not there yet. */
  private enterFrom(): void {
    if (!this.still) this.room.setScale(2.1);
    for (const b of this.badges) b.view.setAlpha(0).setScale(this.still ? 1 : 0.7);
  }

  private enter(): void {
    if (this.picking) {
      // Tapped through the loading screen: everything stands where it belongs at once.
      this.room.setScale(1);
      for (const b of this.badges) b.view.setAlpha(1).setScale(1);
      return;
    }
    if (this.still) {
      this.tweens.add({ targets: this.badges.map((b) => b.view), alpha: 1, duration: FADE_IN });
      return;
    }
    this.tweens.add({ targets: this.room, scale: 1, duration: ROOM_IN, ease: 'Cubic.easeOut' });
    this.badges.forEach(({ view }, i) => {
      this.tweens.add({ targets: view, alpha: 1, duration: BADGE_IN / 2, delay: i * BADGE_STEP });
      this.tweens.add({ targets: view, scale: 1, duration: BADGE_IN, delay: i * BADGE_STEP, ease: 'Back.easeOut' });
    });
  }

  private press({ view, glow }: Badge): void {
    glow.setAlpha(1);
    if (this.still) return;
    // Its entrance may still be on: the bounce starts from, and comes back to, its full size.
    this.tweens.killTweensOf(view);
    thereAndBack(this, view.setAlpha(1).setScale(1), { scale: 1.12 }, { duration: 90 });
  }

  /**
   * Redraw the map for this child (their stars on the doors, their calm setting), then give way to it: this screen
   * stays on top until the map is made and, if the opening flight comes first, until that shows. A finger still down
   * then lifts on nothing: the map answers only presses it heard land (src/scenes/ownLifts.ts).
   */
  private pick(id: string, chosen: Badge): void {
    for (const b of this.badges) b.hit.disableInteractive();
    services(this).progress.selectChild(id);
    opening.answered();
    const hub = this.scene.get(SceneKey.Hub);
    hub.events.once(Phaser.Scenes.Events.CREATE, () => opening.afterFlight(() => this.leave(chosen)));
    hub.scene.restart();
  }

  private leave(chosen: Badge): void {
    if (!this.sys.isActive()) return;
    const others = this.badges.filter((b) => b !== chosen).map((b) => b.view);
    this.tweens.add({ targets: others, alpha: 0, duration: LEAVE * 0.55 });
    this.tweens.add({ targets: this.room, alpha: 0, ...(this.still ? {} : { scale: 1.5 }), duration: LEAVE, ease: 'Quad.easeIn' });
    this.tweens.add({ targets: chosen.view, alpha: 0, delay: LEAVE / 2, duration: LEAVE / 2, onComplete: () => this.scene.stop() });
  }

  /** It shows once a visit: its pictures go with it (after the frame, when nothing draws them any more). */
  private forgetArt(): void {
    const { textures } = this;
    this.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
      for (const key of textures.getTextureKeys()) if (key.startsWith('who.')) textures.remove(key);
    });
  }
}
