import { openRunway } from '../../ui/runway';
import { cutout } from '../../ui/runwayArt';
import { openTailor } from './tailor';
import { fitPattern } from './tailorArt';
import { loomDoor } from '../../ui/loom';
import { miniature } from '../glasshouse/art';
import { openGlasshouse } from '../glasshouse/studio';
import { openCobbler } from '../../ui/cobbler';
import { starter } from '../../core/cobbler';
import { shoeArt } from '../../ui/shoeArt';
import { openClinic } from '../../ui/clinic';
import { dayOf } from '../../core/progress';
import { openSalon } from '../../ui/salon';
import { createCanvasTexture } from '../canvasTexture';
import { sewingNook } from './sewingNook';
import { heldProp, sewingOpen } from '../../core/lantern/stories';
import { storyPropArt } from '../storyArt';
import Phaser from 'phaser';
import { line, lineGroup } from '../../content';
import { critterKey, LANTERN_ASSETS, loadPaintedFile } from '../../core/lantern/assets';
import { buddyTarget, FRIEND_GREET_TONES, friendsInPlace, type FriendId } from '../../core/lantern/friends';
import { ARCH_FRAME, enterPlaceAt, HALO_PAD, paintedPlace, pinAt, PLAQUE, plaqueAt, PREVIEW_PLACES, previewPlaceId, spotsFor, type Hotspot, type PaintedPlace } from '../../core/lantern/places';
import { currentQualityTier, detectDeviceFacts, type QualityTier } from '../../core/lantern/quality';
import { GAME_HEIGHT, GAME_WIDTH, type ENTER_AT } from '../../core/layout';
import { Tones } from '../../core/sound';
import type { Line } from '../../core/lines';
import { clampToArea, covers, type Point, type Rect } from '../../core/walk';
import { archway, roomWays, wayBackTo, type Archway, type RoomWay } from '../../core/navigation';
import { SceneKey, signLook, SPOT_SIGN, type ActivitySpot } from '../../core/worlds';
import { itemsIn } from '../../core/economy/catalog';
import type { SkillLabelSpot } from '../skillLabel';
import type { CritterSpot } from '../../core/activities/finds/everywhere';
import { roundCreature } from '../../lantern/rig';
import { swapLayers, wornLabel } from '../../core/lantern/outfits';
import { isPlushSkin, plushHasMittens, wornOn } from '../../core/lantern/plushSprites';
import { addFloatCartSign } from './floatCartSign';
import { PuppetView } from '../../puppet/phaser/PuppetView';
import { Puppet } from '../../puppet/puppet';
import { parseRig } from '../../puppet/schema';
import { markState, services } from '../../services';
import { bounce } from '../steady';
import { tapNudge } from '../tapNudge';
import { signTexture } from '../spotSign';
import type { ShopLaunch } from '../ShopScene';
import { shopPicture } from '../shopArt';
import { Tex } from '../textures';
import { WorldScene, type SpotSign, type TapSpot } from '../WorldScene';
import { archTexture } from './archPicture';
import { haloTexture, paceWords } from './shared';
import { paintGuide } from './guidePortrait';
import { addWalkerSwitcher } from './walkerSwitch';
import { drawLayers, MEDALLION_SIZE, medallionTexture, placeFiles, tuftTexture } from './layeredPlace';
import { dressWorn } from './wool';
import { drawDollhouse } from './dollhouseArt';
import { openDollhouse } from '../../ui/dollhouse';
import { PlaceFx } from './placeFx';
import { SkyBounce } from './skyBounce';
import { tumbledStar } from './tumbledStar';
import { isCovered } from '../../core/domCover';
import { studiosIn } from '../../core/lantern/studioList';
import { addStudioSign, restHud } from './studioSign';
import { STUDIO_SIGNS } from './studioSigns';
import { pauseNow } from '../pauseNow';

/** The light round a game's thing breathes between these, and rests once its star is earned. */
const HALO_BRIGHT = 0.48;
const HALO_DIM = 0.2;
const HALO_EARNED = 0.12;
const HALO_HOVER = 0.85;
/** The ways out are lit too, but still and fainter: the games are what the room is for. */
const HALO_WAY = 0.22;
/** The big door that leads outside is lit a little more than the other ways (ow-06). */
const HALO_DOOR = 0.4;
/** How long a shut door stays lit after a tap: long enough to be seen with the sound off. */
const SHUT_LIT_MS = 700;
/** What the world scene calls its ways out (WorldScene.buildPlace). */
const WAY_NAMES: ReadonlySet<string> = new Set(['home', 'way-out', 'zone-back', 'zone-next', 'medallion']);
/** A walk shorter than this is not worth starting (a finger dragged slowly just ahead of the guide). */
const SHORT_WALK = 30;
/** A studio the child was sent straight to opens this long after the place shows: its fade-in is over (a game waits as long). */
const STUDIO_ARRIVE_MS = 400;

/**
 * A world in the lantern look. A zone with a painted place
 * (`core/lantern/places.ts`) is shown as that place: the painting fills the
 * screen, each game is a thing in it with a soft light round it and its star
 * pinned to its corner, the door leads outside and an arch shows the room next door, and the
 * guide is the lantern puppet. Everything else (stars, names, the game panel,
 * the critter, the top bar) is the world scene's own.
 *
 * A zone with no painting yet shows the flat view unchanged.
 */
export class LanternWorldScene extends WorldScene {
  private place: PaintedPlace | null = null;
  private carried?: ReturnType<typeof storyPropArt>;
  private hero: PuppetView | null = null;
  private placeFriends = new Map<FriendId, PuppetView>();
  private buddyView: PuppetView | null = null;
  private buddyId: FriendId | 'tailored' | null = null;
  private markedAt = '';
  private tier: QualityTier = 'rich';
  /** Cloud prints and tuft bounces, only in places that have them (PANT-2656). */
  private fx: PlaceFx | null = null;
  private sky: SkyBounce | null = null;
  private pendingTufts: [string, Phaser.GameObjects.Image, Hotspot][] = [];
  /** This look's places put up studio signs, so the map's card may show them (MapScene). */
  readonly opensStudios = true;
  /** What each studio's sign in this place does once the walker is there, by the studio's id. */
  private readonly studioOpeners = new Map<string, () => void>();
  /** A studio to open as soon as the place shows (the map's card, the grown-ups' Jump list). */
  private studioOnArrive: string | null = null;

  private reducedSkyMotion = false;
  /** The boxes of the ways out on show: doors, archways and the medallion (design px). */
  private ways: Rect[] = [];

  protected override get calm(): boolean {
    return super.calm || this.reducedSkyMotion;
  }

  /** The painted place this zone shows (asked for before `place` is set, too: the guide's way in depends on it). */
  private paintedHere(): PaintedPlace | null {
    return paintedPlace(this.world.id, this.zone.id, previewPlaceId()) ?? null;
  }

  protected override enterFrom(side: keyof typeof ENTER_AT): Point {
    const place = this.paintedHere();
    if (!place) return super.enterFrom(side);
    // Beside the way that leads back to the room the child came from, wherever in this room it is.
    const from = this.zoneIndex + (side === 'fromLeft' ? -1 : 1);
    return enterPlaceAt(place, wayBackTo(this.world.id, this.zoneIndex, from, services(this).areaLock.lock));
  }

  /** Every way out of this room for this child. (Asked for before the scene has its services, too: the guide's way in depends on it.) */
  private waysHere(): RoomWay[] {
    return roomWays(this.world.id, this.zoneIndex, services(this).areaLock.lock);
  }

  override init(data: { worldId?: string; zone?: number; open?: string; studio?: string }): void {
    super.init(data);
    this.ways = [];
    // Once only, as the game to open is (WorldScene.init): a restart keeps the scene's data and must not reopen it.
    this.studioOnArrive = data.studio ?? null;
    delete data.studio;
    this.studioOpeners.clear();
    this.place = this.paintedHere();
    this.reducedSkyMotion = !!this.place?.tufts && detectDeviceFacts().reducedMotion === true;
    this.tier = currentQualityTier();
    this.hero = null;
    this.placeFriends.clear();
    this.buddyView = null;
    this.buddyId = null;
    this.markedAt = '';
    this.fx = null;
    this.sky = null;
    this.pendingTufts = [];
  }

  preload(): void {
    const place = this.place;
    if (!place) return;
    for (const asset of [...LANTERN_ASSETS, ...placeFiles(place, this.tier), ...this.wayFiles()]) {
      if (!this.textures.exists(asset.key)) loadPaintedFile(this.load, asset);
    }
    // No painting, no place: the flat view still works. A preview place draws placeholders instead.
    const failed = (file: Phaser.Loader.File): void => {
      if (file.key === place.texture && !PREVIEW_PLACES.includes(place)) this.place = null;
    };
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, failed);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, failed));
  }

  /** What stands in this room's ways out: pictures of the rooms next door only. */
  private wayFiles(): { key: string; file: string }[] {
    const drawn = this.waysHere().flatMap((w) => w.picture ?? w.view ?? []);
    // Two rooms next door have their pictures on one sheet: asked for once.
    const files = new Map([...drawn, ...(drawn.some((d) => d.framed) ? [ARCH_FRAME] : [])].map(({ texture, file }) => [texture, file]));
    return [...files].map(([key, file]) => ({ key, file }));
  }

  protected override get walkArea(): Rect {
    return this.place ? this.place.floor : super.walkArea;
  }

  protected override guideStart(): Point | null {
    return super.guideStart() ?? this.place?.start ?? null;
  }

  protected override drawBackground(): void {
    if (!this.place) return super.drawBackground();
    if (this.place.layers && (this.tier === 'rich' || !this.textures.exists(this.place.texture))) {
      drawLayers(this, this.place, { moving: this.tier === 'rich' && !this.calm, front: this.tier === 'rich' });
      return;
    }
    this.add.image(0, 0, this.place.texture).setOrigin(0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(-10);
  }

  protected override opensOnArrival(): boolean {
    const id = this.studioOnArrive;
    return id !== null && !!this.place && !!STUDIO_SIGNS[id] && studiosIn(this.place.id).some((s) => s.id === id);
  }

  protected override buildPlace(): void {
    markState('place', this.place?.id ?? 'none');
    markState('quality', this.tier);
    // Marks the room's welcome as spoken, so the line catalog keeps it (friends are not here yet).
    if (this.place?.id === 'dress-up-house') line('lantern.house.arrive');
    super.buildPlace();
    if (this.place?.id === 'cloud-meadow-sky' && this.svc.areaLock.allowsZoneChange('calm', 'main')) {
      const sign = miniature(this, 'glasshouse-door', [{ piece: 'pine', x: 0, y: 0 }], 600, 206).setDepth(2);
      this.addSpot(sign, { x: 600, y: 635 }, () => openGlasshouse(this, this.calm, restHud(this)));
    }
    const place = this.place;
    if (!place) return;
    if (place.id === 'dress-up-house') {
      // Above the window seat, clear of the salon mirror, Plum and the shop.
      const kit = this.add.circle(873, 172, 68, 0xfffae6).setStrokeStyle(6, 0xae6258).setDepth(2);
      this.add.text(kit.x, kit.y, '💗🩺', { fontSize: '50px' }).setOrigin(0.5).setDepth(3);
      kit.setInteractive({ useHandCursor: true }).on('pointerup', () => {
        if (this.leaving || document.querySelector('.clinic')) return;
        const wakeHud = restHud(this);
        pauseNow(this);
        const dismiss = openClinic(this.svc, () => {
          this.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
          wakeHud();
          if (this.scene.isPaused()) this.scene.resume();
        });
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      });
    }
    // The Shape Shop wall's ice cream & hot cocoa float cart (PANT-2842).
    if (place.id === 'shape-shop') addFloatCartSign(this, this.svc, (img, standAt, action) => this.addSpot(img, standAt, action));
    for (const at of Object.values(place.seats ?? {})) {
      this.addSpot(this.halo(at, HALO_WAY), at.standAt, () => this.svc.sound.play(Tones.tap));
    }
    for (const [id, at] of Object.entries(place.props ?? {})) {
      const house = place.id === 'dress-up-house';
      if (house && id === 'runway') {
        const key = 'runway-sign';
        const sign = createCanvasTexture(this, key, 120, 120);
        if (sign) {
          const c = sign.context;
          c.fillStyle = '#fff0cb';
          c.beginPath();
          c.arc(60,60,57,0,Math.PI*2);
          c.fill();
          c.strokeStyle = '#974365';
          c.lineWidth = 5;
          c.stroke();
          c.translate(10,10);
          cutout(c,{piece:'dress',dye:'rose',print:'dots'});
          sign.refresh();
          this.add.image(at.x,at.y,key).setDisplaySize(100,100).setDepth(.5);
          this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.textures.remove(key));
        }
        this.addSpot(this.halo(at,HALO_WAY), at.standAt, () => this.runway());
        continue;
      }
      if (house && id === 'cobbler') {
        this.addCobbler(at);
        continue;
      }
      if (house && id === 'salon') {
        this.salonSign(at);
        this.addSpot(this.halo(at, HALO_WAY), at.standAt, () => this.salon());
        continue;
      }
      // The Cozy Shop counter is not in the painting: the stall picture stands on its spot (PANT-2640).
      if (house && id === 'atelier') this.add.image(at.x, at.y + at.height / 2, Tex.ShopStall).setOrigin(0.5, 1).setScale(at.width / 300).setDepth(0.5).setName('atelier');
      if (house && id === 'dollhouse') drawDollhouse(this, at, this.svc.progress.dollhouse);
      const action = house && id === 'toy-box' ? () => openTailor(this, this.calm, () => this.syncBuddy(place))
        : house && id === 'outfits' ? () => this.dressUp() : house && id === 'atelier' ? () => this.openShop()
        : house && id === 'dollhouse' ? () => this.openDollhouse(at) : () => this.svc.sound.play(Tones.tap);
      this.addSpot(this.halo(at, HALO_WAY), at.standAt, action);
    }
    // Bounce pads: drawn over the walk deck so they can squash; tapping one walks the guide onto
    // it and bounces (plan §3.5). The bounce needs the guide, so the tufts join it in addGuide.
    for (const [id, at] of Object.entries(place.tufts ?? {})) {
      const tuft = this.add.image(at.x, at.y, tuftTexture(this)).setDepth(0).setName(id);
      tuft.setScale(at.width / tuft.width);
      this.pendingTufts.push([id, tuft, at]);
      this.addSpot(this.halo(at, HALO_WAY), at.standAt, () => this.sky?.bounceOn(id));
    }
    // The place's studios, from the one list of them (src/core/lantern/studioList.ts): each sign goes up
    // and what it does is kept, so a child sent straight to a studio has it opened the sign's own way.
    for (const studio of studiosIn(place.id)) {
      const sign = STUDIO_SIGNS[studio.id];
      if (sign) this.studioOpeners.set(studio.id, addStudioSign(this, this.svc, (img, standAt, action) => this.addSpot(img, standAt, action), studio, sign));
    }
    // Sent here to one studio (the map's card, the grown-ups' Jump list): open it once the place has faded in.
    const open = this.studioOnArrive ? this.studioOpeners.get(this.studioOnArrive) : undefined;
    this.studioOnArrive = null;
    if (open) {
      // Taps wait until it is open, as for a game (WorldScene.buildPlace). Nothing opens over a sheet
      // that came up meanwhile (the grown-ups' gate, today's path): the studio would lie on top of it.
      this.input.enabled = false;
      this.time.delayedCall(STUDIO_ARRIVE_MS, () => {
        this.input.enabled = true;
        if (!this.leaving && !isCovered()) open();
      });
    }
  }

  /**
   * A soft band of light round a thing in the painting. The thing itself is
   * what a child taps: the tap area is the thing's box, not the light round it
   * (see addSpot below).
   */
  private halo(at: Hotspot, alpha: number): Phaser.GameObjects.Image {
    return this.add.image(at.x, at.y, haloTexture(this, at.width, at.height, HALO_PAD)).setDepth(1).setAlpha(alpha).setData('box', at);
  }

  protected override addSpot(img: Phaser.GameObjects.Image, standAt: Point, action: () => void, opts: { underGuide?: boolean } = {}): void {
    super.addSpot(img, standAt, action, opts);
    const box = img.getData('box') as Hotspot | undefined;
    if (box) (img.input!.hitArea as Phaser.Geom.Rectangle).setTo(HALO_PAD, HALO_PAD, box.width, box.height);
    if (this.place && WAY_NAMES.has(img.name)) {
      const { x, y, width, height } = box ? { ...box, x: box.x - box.width / 2, y: box.y - box.height / 2 } : img.getBounds();
      this.ways.push({ x, y, width, height });
    }
  }

  /**
   * A way out is never lost under someone standing in front of it: where the guide (or the friend who follows)
   * overlaps a door, an archway or the medallion, the tap is that way's. Everywhere else on them it is still a hello.
   */
  private waysFirst(view: PuppetView): void {
    const { zone } = view;
    const inside = zone.input!.hitAreaCallback;
    // The tap comes in the zone's own px, from its top left corner.
    zone.input!.hitAreaCallback = (area: unknown, x: number, y: number, object: Phaser.GameObjects.GameObject) => {
      const at = { x: zone.x - zone.displayOriginX + x, y: zone.y - zone.displayOriginY + y };
      return inside(area, x, y, object) && !this.ways.some((way) => covers(way, at));
    };
  }

  /** The medallion is not in the painting: its picture stands in the place's medallion box. */
  protected override medallionSpot(): TapSpot | null {
    const at = this.place?.medallion;
    if (!this.place) return super.medallionSpot();
    if (!at || !this.zone.medallion) return null;
    const img = this.add.image(at.x, at.y + at.height / 2, Tex.ReadingMedallion).setOrigin(0.5, 1).setDisplaySize(at.width, at.height).setDepth(1);
    return { img, standAt: at.standAt };
  }

  /** The rooms are joined or cut by the signs on the home map (ow-02). */
  protected override archway(side: 'back' | 'next'): Archway | null {
    return archway(this.world.id, this.zoneIndex, side, this.svc.areaLock.lock);
  }

  /**
   * The painted room's ways out (`roomWays` says which leads where, ow-06): the big door leads outside, and an arch
   * with a picture of the room behind it leads to that room. A door that is shut for a locked child answers and stays shut.
   */
  protected override buildWays(): void {
    if (!this.place) return super.buildWays();
    const arches: string[] = [];
    for (const { to, way, at, marked, picture, view } of this.waysHere()) {
      const drawn = picture ?? view;
      const { img, shown } = drawn ? this.addArch(drawn) : { img: null, shown: false };
      const light = this.halo(at, marked ? HALO_DOOR : to.to === 'room' ? HALO_WAY : HALO_EARNED);
      const spot = { img: light, standAt: at.standAt };
      if (to.to === 'map') this.addWayOut(spot, marked ? 'home' : 'way-out');
      else if (to.to === 'room') this.addZoneSign(to.zone < this.zoneIndex ? 'back' : 'next', to.zone, spot);
      else this.addShut(light.setName(`shut-door-${way}`), at);
      // What is really there: a picture that did not load is an empty frame, or nothing in a painted opening.
      if (picture && img) arches.push(`${shown ? picture.of : 'empty'}@${Math.round(picture.x)},${Math.round(picture.y)}`);
      // The small arch is a thing of its own, so it answers the finger with its light.
      if (img && drawn?.framed) light.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => !this.leaving && bounce(this, [img], 1.06, { duration: 90, ease: 'Quad.easeOut' }));
    }
    markState('arches', arches.join(' ') || 'none');
  }

  /**
   * What is seen through a way: it fills a painted opening, or stands on the floor in its own small arch. `shown` is
   * whether the picture is in it: one that did not load leaves the arch standing empty, and a painted opening as it is.
   */
  private addArch(at: NonNullable<RoomWay['picture'] | RoomWay['view']>): { img: Phaser.GameObjects.Image | null; shown: boolean } {
    const drawn = archTexture(this, at);
    if (!drawn) return { img: null, shown: false };
    if (at.framed) {
      const foot = at.y + at.height / 2;
      // In the sky there is no floor: it stands on a cloud of its own.
      if (this.place?.tufts && at.y < this.place.floor.y - at.height) this.add.image(at.x, foot + 14, tuftTexture(this)).setDisplaySize(at.width * 1.3, 58).setDepth(0.8);
      else this.add.ellipse(at.x, foot - 1, at.width * 1.12, 20, 0x2a160c, 0.35).setDepth(0.6);
    }
    return { img: this.add.image(at.x, at.y, drawn.key).setDisplaySize(at.width, at.height).setDepth(0.7).setName('arch-picture'), shown: drawn.shown };
  }

  /**
   * A door with nowhere to go for a child who is locked in: it answers at once and stays shut. The answer is seen as
   * well as heard: the whole door is lit for a moment. It does not move, so it is the same in Calm.
   */
  private addShut(light: Phaser.GameObjects.Image, at: Hotspot): void {
    light.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(HALO_PAD, HALO_PAD, at.width, at.height),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    const lit = this.add.graphics().setDepth(1).setName('shut-door-lit').setVisible(false);
    lit.fillStyle(0xffe9a8, 0.42).fillRoundedRect(at.x - at.width / 2, at.y - at.height / 2, at.width, at.height, 28);
    const rest = light.alpha;
    let dark: Phaser.Time.TimerEvent | null = null;
    light.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (this.leaving) return;
      tapNudge(this, light);
      lit.setVisible(true);
      light.setAlpha(1);
      dark?.remove();
      dark = this.time.delayedCall(SHUT_LIT_MS, () => {
        lit.setVisible(false);
        light.setAlpha(rest);
      });
    });
    this.ways.push({ x: at.x - at.width / 2, y: at.y - at.height / 2, width: at.width, height: at.height });
  }

  /** Where the sign of each game in this room stands: only the games that are in it, spread where some have left (ow-14). */
  private spots(): Readonly<Record<string, Hotspot>> {
    return this.place ? spotsFor(this.place, this.games().map((a) => a.id)) : {};
  }

  /** The Reading Cabin is a place of its own on this map, with its own sign: it welcomes a child to itself, not to the Letter Garden. */
  protected override arriveLine(): string {
    return this.place?.id === 'reading-cabin' ? line('lantern.sounds.arrive') : super.arriveLine();
  }

  protected override spotSign(spot: ActivitySpot): SpotSign {
    const at = this.spots()[spot.id];
    if (!at) return super.spotSign(spot);
    const sign = this.halo(at, HALO_BRIGHT);
    const breathe = 1300 + this.zone.activities.indexOf(spot) * 120;
    if (!this.calm) this.tweens.add({ targets: sign, alpha: { from: HALO_BRIGHT, to: HALO_DIM }, duration: breathe, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (this.place?.medallions) this.addMedallion(spot, at);
    else {
      // The painted thing is the room's decor; the little picture sign on it says which game it opens (PANT-2044).
      const tag = plaqueAt(at);
      this.add.image(tag.x, tag.y, signTexture(this, signLook(this.world.id, spot))).setDepth(2).setScale(PLAQUE.scale).setName(`plaque-${spot.id}`);
    }
    const corner = pinAt(at);
    const pin = this.add.image(corner.x, corner.y, this.emptyStar()).setDepth(2).setScale(SPOT_SIGN.pin.scale);
    const hop = this.calm ? null : this.tweens.add({ targets: pin, y: '-=8', duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    let earned = false;
    const rest = () => {
      earned = true;
      hop?.stop();
      pin.setY(corner.y);
      this.tweens.killTweensOf(sign);
      sign.setAlpha(HALO_EARNED);
    };
    // Subtle hover reveal keeps the painted room calm at rest while clarifying interactive props.
    sign.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => {
      sign.setAlpha(HALO_HOVER);
      const lbl = this.children.getByName(`skill-label-${spot.id}`) as Phaser.GameObjects.Container | null;
      if (lbl) lbl.setAlpha(0.96);
    });
    sign.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => {
      sign.setAlpha(earned ? HALO_EARNED : HALO_BRIGHT);
      const lbl = this.children.getByName(`skill-label-${spot.id}`) as Phaser.GameObjects.Container | null;
      if (lbl && lbl.getData('restAlpha') !== undefined) lbl.setAlpha(lbl.getData('restAlpha') as number);
    });
    return { sign, pin, standAt: at.standAt, rest };
  }

  /**
   * A game as a felt medallion hung on its landmark, showing the game's own
   * picture sign (PANT-2656, plan §2.5). Unless calm it bobs (gentler on Lite), and on
   * Rich a hotspot marked `sway` also rocks a few degrees. Its tap box is the hotspot at
   * rest, so a moving medallion is never missed.
   */
  private addMedallion(spot: ActivitySpot, at: Hotspot): void {
    const disc = this.add.image(at.x, at.y, medallionTexture(this)).setDepth(2).setName(`medallion-${spot.id}`);
    disc.setScale(MEDALLION_SIZE / disc.width);
    const sign = this.add.image(at.x, at.y, signTexture(this, signLook(this.world.id, spot))).setDepth(2);
    sign.setScale((MEDALLION_SIZE * 0.72) / sign.width);
    if (this.calm) return;
    const rich = this.tier === 'rich';
    const i = this.zone.activities.indexOf(spot);
    const duration = rich ? 2400 : 3200;
    this.tweens.add({ targets: [disc, sign], y: at.y - (rich ? 8 : 5), duration, delay: (i * 370) % duration, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (rich && at.sway) this.tweens.add({ targets: [disc, sign], angle: { from: -3, to: 3 }, duration: duration * 1.3, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /**
   * Round the thing in the room: over it, under it, or just inside its top or
   * bottom edge, so things close together in the painting keep their words apart.
   */
  protected override skillLabelSpots(spot: ActivitySpot): SkillLabelSpot[] {
    const at = this.spots()[spot.id];
    if (!at) return super.skillLabelSpots(spot);
    const top = at.y - at.height / 2;
    const bottom = at.y + at.height / 2;
    const left = at.x - at.width / 2;
    const right = at.x + at.width / 2;
    return [
      { x: at.x, y: top - 8, side: 'over' },
      { x: at.x, y: bottom + 8, side: 'under' },
      { x: at.x, y: top + 8, side: 'under' },
      { x: at.x, y: bottom - 8, side: 'over' },
      { x: left - 110, y: Math.max(128, at.y - 34), side: 'under' },
      { x: right + 110, y: Math.max(128, at.y - 34), side: 'under' },
    ];
  }

  /**
   * In painted rooms (PANT-2486), deduplicate repeating skill pills (e.g. 3× "Writing capitals")
   * by keeping only the first pill per skill visible at rest and revealing repeats on hover.
   */
  protected override styleSkillLabel(label: Phaser.GameObjects.Container, duplicate: boolean): void {
    if (!this.place) return;
    const restAlpha = duplicate ? 0 : 0.86;
    label.setData('restAlpha', restAlpha);
    label.setAlpha(restAlpha);
  }

  protected override skillLabelAvoid(): Rect[] {
    if (!this.place) return [];
    const arches = this.waysHere().flatMap(({ picture: a }) => (a ? [{ x: a.x - a.width / 2, y: a.y - a.height / 2, width: a.width, height: a.height }] : []));
    if (this.place.medallions) {
      const m = MEDALLION_SIZE / 2;
      return [...arches, ...Object.values(this.spots()).map((at) => ({ x: at.x - m, y: at.y - m, width: m * 2, height: m * 2 }))];
    }
    const r = (SPOT_SIGN.size / 2) * PLAQUE.scale;
    const plaques = Object.values(this.spots()).map((at) => {
      const tag = plaqueAt(at);
      return { x: tag.x - r, y: tag.y - r, width: r * 2, height: r * 2 };
    });
    return [...plaques, ...arches];
  }

  /**
   * A painted room keeps its own look: the gold star on the thing is what a
   * finished game leaves, with no flat decorations popping up out of the floor.
   * (Something lasting in the room itself needs painted art; docs/lantern/README.md.)
   */
  protected override addSurprise(spot: ActivitySpot, pop: boolean): void {
    if (!this.place) super.addSurprise(spot, pop);
  }

  /** The shy critter peeks up from under the bottom edge of the screen. */
  protected override critterImage(c: CritterSpot): Phaser.GameObjects.Image {
    if (!this.place) return super.critterImage(c);
    const at = this.place.critter;
    const img = this.add.image(at.x, at.y, critterKey(c.art)).setDepth(2000);
    img.setScale(Math.min(96 / img.width, 96 / img.height));
    if (!this.calm) this.tweens.add({ targets: img, y: at.y - 16, duration: 500, hold: 900, repeatDelay: 1600, yoyo: true, repeat: -1, ease: 'Back.easeOut' });
    return img;
  }

  /** The lantern puppet walks the floor; the flat guide picture stays as its unseen anchor, so the world scene's own code still knows where the guide is. */
  protected override addGuide(): void {
    paintGuide(this, true);
    super.addGuide();
    const place = this.place;
    if (!place) return;
    this.guide.setVisible(false).disableInteractive().setName('guide-anchor');
    const { floor } = place;
    const bounds = { minX: floor.x, maxX: floor.x + floor.width, minY: floor.y, maxY: floor.y + floor.height, scaleRange: place.guideScale };
    const sky = Object.keys(place.tufts ?? {}).length > 0 || place.fx?.prints === 'cloud';
    // In the sky the guide's shadow is the place's own sky-blue one (plan §3.3), not the snow one.
    const hero = new PuppetView(this, this.guide.x, this.guide.y, new Puppet(parseRig(roundCreature), this.svc.progress.walker, { seed: 11 }), { interactive: false, bounds, shadow: !sky });
    hero.setDepth(hero.y).setName('guide');
    this.waysFirst(hero);
    if (place.fx?.prints === 'cloud') {
      const fx = (this.fx = new PlaceFx(this, this.tier));
      hero.onStep = (x, y, _foot, dirX, dirY) => fx.print(x, y, dirX, dirY, hero.scaleX || 1);
    }
    if (sky) {
      this.sky = new SkyBounce(this, {
        place,
        hero,
        tier: this.tier,
        calm: this.calm,
        fx: this.fx,
        clamp: (p) => clampToArea(p, this.walkArea),
        // Hero only, never in calm, never before the first tap unlocks audio (plan §3.4).
        fwump: (tones) => {
          if (!this.calm && this.svc.sound.unlocked) this.svc.sound.play(tones);
        },
      });
      for (const [id, img, at] of this.pendingTufts) this.sky.addTuft(id, img, at);
    }
    this.pendingTufts = [];
    // Tap the guide: a wave and a hello. Only a press that began on the guide counts, so a finger
    // dragged across the floor and lifted where the guide caught it up says nothing.
    const hello = lineGroup('lantern.hello.');
    let pressed = false;
    hero.zone.removeAllListeners(Phaser.Input.Events.POINTER_UP);
    hero.zone.on(Phaser.Input.Events.POINTER_DOWN, () => (pressed = true));
    hero.zone.on(Phaser.Input.Events.POINTER_OUT, () => (pressed = false));
    hero.zone.on(Phaser.Input.Events.POINTER_UP, () => {
      if (!pressed || this.leaving) return;
      pressed = false;
      // While a line is playing there is no hello, and a wave alone is a sway too small to see: a hop then.
      // The tap sound either way, so the tap always answers (the tap sweep found it silent, t-017).
      const talking = !!this.svc.lines.speaking;
      hero.puppet.play(talking ? 'cheer' : 'wave');
      if (!talking) this.say(Phaser.Utils.Array.GetRandom(hello));
      tapNudge(this, hero, 'guide', { bounce: false });
    });
    this.hero = hero;
    this.carried = undefined;
    const refreshPaw = () => {
      this.carried?.destroy();
      const held = heldProp(this.svc.progress.child.stories ?? {});
      this.carried = held ? storyPropArt(this, held.key, 54) : undefined;
      markState('storyCarry', held?.key ?? '');
    };
    if (place.id === 'dress-up-house' && place.storySpots && sewingOpen(this.svc.progress.child.stories ?? {}, dayOf(new Date()))) {
      sewingNook(this, place.storySpots, refreshPaw);
    } else if (place.id === 'cloud-meadow-sky' && place.storySpots) {
      tumbledStar(this, place.storySpots, this.sky, refreshPaw);
    } else {
      refreshPaw();
    }
    // After a switch the new walker wears its own outfit (the peg goes on from it), and a friend seated here who now walks leaves its seat.
    addWalkerSwitcher(this, hero, undefined, () => {
      this.applyOutfit();
      this.syncBuddy(place);
    });
    if (place.id === 'dress-up-house') {
      const loom = loomDoor(this.svc, () => hero.puppet.skin, () => pauseNow(this), () => {
        this.scene.resume();
        this.applyOutfit();
      });
      this.events.on(Phaser.Scenes.Events.PAUSE, loom.hide);
      this.events.on(Phaser.Scenes.Events.RESUME, loom.show);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        this.events.off(Phaser.Scenes.Events.PAUSE, loom.hide);
        this.events.off(Phaser.Scenes.Events.RESUME, loom.show);
        loom.remove();
      });
    }
    this.applyOutfit();
    this.addPlaceFriends(place);
    // The puppet's own mouth moves while a line is spoken; the flat guide's picture bubble stays away.
    this.bubble.setAlpha(0);
    const talk = (spoken: Line | null, speaking: boolean): void => {
      if (speaking && spoken) {
        hero.puppet.say(paceWords(spoken.text));
        hero.puppet.play('talk');
      } else {
        hero.puppet.stop('talk');
      }
    };
    talk(this.svc.lines.speaking, this.svc.lines.speaking !== null);
    const off = this.svc.lines.onSpeak(talk);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      off();
      this.hero = null;
      this.fx = null;
      this.sky = null;
      this.placeFriends.clear();
      this.buddyView = null;
      this.buddyId = null;
    });
  }

  private addPlaceFriends(place: PaintedPlace): void {
    this.placeFriends.clear();
    this.buddyView = null;
    this.buddyId = null;
    const { floor } = place;
    const bounds = { minX: floor.x, maxX: floor.x + floor.width, minY: floor.y, maxY: floor.y + floor.height, scaleRange: place.guideScale };
    const rig = parseRig(roundCreature);
    for (const spot of friendsInPlace(place.id)) {
      const seat = place.seats?.[spot.seatId];
      if (!seat) continue;
      const view = new PuppetView(this, seat.x, seat.y + seat.height * 0.35, new Puppet(rig, spot.id, { seed: 7 + spot.id.length }), {
        interactive: false,
        bounds: { ...bounds, minY: 0, maxY: GAME_HEIGHT },
      });
      view.facing = spot.facing;
      view.setScale(place.guideScale[0]);
      view.setDepth(seat.y);
      view.setName(`friend-${spot.id}`);
      dressWorn(this, view.puppet, this.svc.progress.outfitOf(view.puppet.skin));
      view.zone.on(Phaser.Input.Events.POINTER_UP, () => {
        if (this.leaving) return;
        this.svc.sound.play(FRIEND_GREET_TONES[spot.id]);
        view.puppet.play('wave');
        this.svc.progress.meetFriend(spot.id);
        this.giveTreat(spot.id, view);
        this.svc.progress.setBuddy(spot.id);
        this.syncBuddy(place);
      });
      this.placeFriends.set(spot.id, view);
    }
    this.syncBuddy(place);
  }

  private syncBuddy(place: PaintedPlace): void {
    const saved = this.svc.progress.buddy;
    const tailor = this.svc.progress.child.tailor;
    const id = tailor?.following ? 'tailored' : saved === 'nubbin' && sewingOpen(this.svc.progress.child.stories ?? {}, dayOf(new Date())) ? null : saved ?? null;
    markState('metFriends', this.svc.progress.metFriends.join(','));
    markState('buddy', id ?? '');
    // A friend is shown once: the walker wins, then the buddy (t-046).
    const walker: string = this.hero?.puppet.skin ?? this.svc.progress.walker;
    for (const [fid, view] of this.placeFriends) {
      const away = fid === id || fid === walker;
      view.setVisible(!away);
      if (view.zone.input) view.zone.input.enabled = !away;
    }
    const showBuddy = (): void => {
      const away = this.buddyId === walker;
      this.buddyView?.setVisible(!away);
      if (this.buddyView?.zone.input) this.buddyView.zone.input.enabled = !away;
    };
    if (id === this.buddyId && id !== 'tailored') return showBuddy();
    this.buddyView?.destroy();
    this.buddyView = null;
    this.buddyId = id;
    if (!id || !this.hero) return;
    const { floor } = place;
    const bounds = { minX: floor.x, maxX: floor.x + floor.width, minY: floor.y, maxY: floor.y + floor.height, scaleRange: place.guideScale };
    const start = buddyTarget(
      { x: this.hero.x, y: this.hero.y },
      this.hero.facing,
      { x: -10_000, y: -10_000 },
      bounds,
    ) ?? { x: this.hero.x, y: this.hero.y };
    const buddy = new PuppetView(this, start.x, start.y, new Puppet(parseRig(roundCreature), id === 'tailored' ? 'sprout' : id, { seed: 19 + id.length }), { interactive: false, bounds });
    buddy.facing = this.hero.facing;
    buddy.setDepth(buddy.y);
    buddy.setName('buddy');
    this.waysFirst(buddy);
    if (id === 'tailored' && tailor) fitPattern(buddy, tailor.pattern);
    else dressWorn(this, buddy.puppet, this.svc.progress.outfitOf(buddy.puppet.skin));
    buddy.zone.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.leaving) return;
      this.svc.sound.play(FRIEND_GREET_TONES[id === 'tailored' ? 'sprout' : id]);
      buddy.puppet.play('cheer');
    });
    this.buddyView = buddy;
    showBuddy();
  }

  private addCobbler(at: Hotspot): void {
    const key = 'cobbler-shelf';
    const tex = createCanvasTexture(this, key, 400, 260);
    if (!tex) return;
    const paint = () => {
      const pair = this.svc.progress.child.cobbler ?? starter('rain');
      const c = tex.context;
      c.clearRect(0, 0, 400, 260);
      c.fillStyle = '#fff2cb';
      c.beginPath();
      c.roundRect(8, 8, 384, 234, 52);
      c.fill();
      c.strokeStyle = '#834c36';
      c.lineWidth = 12;
      c.stroke();
      c.fillStyle = '#955331';
      c.fillRect(0, 211, 400, 40);
      c.save();
      c.translate(10, 40);
      shoeArt(c, pair.left, true);
      c.translate(190, 0);
      shoeArt(c, pair.right);
      c.restore();
      tex.refresh();
    };
    paint();
    this.add.image(at.x, at.y, key).setDisplaySize(at.width, at.width * .65).setDepth(.5);
    const shutdown = Phaser.Scenes.Events.SHUTDOWN;
    this.events.once(shutdown, () => this.textures.remove(key));
    this.addSpot(this.halo(at, HALO_WAY), at.standAt, () => {
      if (this.leaving) return;
      const wakeHud = restHud(this);
      pauseNow(this);
      const dispose = openCobbler(this.svc, () => {
        this.events.off(shutdown, dispose);
        wakeHud();
        paint();
        this.scene.resume();
      });
      this.events.once(shutdown, dispose);
    });
  }

  /** Swap the walker's outfit layers and keep the choice on this device. */
  private runway(): void {
    const hero = this.hero;
    if (!hero || this.leaving) return;
    pauseNow(this);
    const shutdown = Phaser.Scenes.Events.SHUTDOWN;
    const dispose = openRunway(this, this.svc, skin => {
      this.events.off(shutdown, dispose);
      const p = this.svc.progress;
      if (p.child.runway?.looks[skin]?.length) {
        p.meetFriend(skin);
        if (p.setWalker(skin,p.metFriends)) hero.setSkin(skin);
      }
      this.applyOutfit();
      this.scene.resume();
    });
    this.events.once(shutdown,dispose);
  }

  private dressUp(): void {
    const hero = this.hero;
    if (!hero || this.leaving) return;
    const skin = hero.puppet.skin;
    // A skin with no mitten art leaves mittens out of the cycle, so no tap is a dead tap (plushHasMittens)
    const next = swapLayers(this.svc.progress.outfitOf(skin), isPlushSkin(skin), plushHasMittens(skin));
    this.svc.progress.setOutfit(skin, next);
    dressWorn(this, hero.puppet, next);
    hero.puppet.play('cheer');
    this.svc.sound.play(Tones.tap);
    markState('outfit', wornLabel(wornOn(skin, next)));
  }

  /** The Plushie Salon's painted sign: a round mirror with a polish bottle and a bow (PANT-2832). */
  private salonSign(at: Hotspot): void {
    const key = 'salon-sign';
    const sign = this.textures.exists(key) ? null : createCanvasTexture(this, key, 128, 128);
    if (sign) {
      const c = sign.context;
      c.fillStyle = '#d99c3d';
      c.beginPath();
      c.ellipse(64, 64, 58, 62, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#eaf8ff';
      c.beginPath();
      c.ellipse(64, 64, 48, 52, 0, 0, Math.PI * 2);
      c.fill();
      c.font = '44px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('💅', 46, 76);
      c.fillText('🎀', 80, 44);
      sign.refresh();
    }
    if (this.textures.exists(key)) this.add.image(at.x, at.y, key).setDisplaySize(at.height, at.height).setDepth(0.5).setName('salon');
  }

  /** Open the Plushie Salon over the room: the room and the HUD's input wait until it closes. */
  private salon(): void {
    if (!this.hero || this.leaving) return;
    this.svc.sound.play(Tones.tap);
    const wakeHud = restHud(this);
    pauseNow(this);
    const shutdown = Phaser.Scenes.Events.SHUTDOWN;
    const dismiss = openSalon(this.svc, () => {
      this.events.off(shutdown, dismiss);
      wakeHud();
      if (this.scene.isPaused()) this.scene.resume();
    });
    this.events.once(shutdown, dismiss);
  }

  /** Open the Cozy Shop over the room (it pauses the room until it closes). */
  private openShop(): void {
    const hero = this.hero;
    if (!hero || this.leaving) return;
    this.svc.sound.play(Tones.tap);
    this.scene.launch(SceneKey.Shop, { from: this.scene.key as SceneKey, skin: hero.puppet.skin, onWear: () => this.applyOutfit() } satisfies ShopLaunch);
    pauseNow(this);
  }

  /** Open the Dollhouse Decorator over the room (PANT-2823); the room waits, then shows the child's rooms. */
  private openDollhouse(at: Hotspot): void {
    if (!this.hero || this.leaving) return;
    this.svc.sound.play(Tones.tap);
    pauseNow(this);
    markState('dollhouse', 'open');
    const dismiss = openDollhouse(this.svc, () => {
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      if (!this.sys.isPaused()) return; // the room is closing anyway
      drawDollhouse(this, at, this.svc.progress.dollhouse);
      markState('dollhouse', 'closed');
      this.scene.resume();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  }

  /** A treat from the pocket, if there is one: it hops to the friend, who munches it and says thank you. */
  private giveTreat(to: FriendId, view: PuppetView): void {
    const treat = itemsIn('treat').find((it) => this.svc.progress.pocketCount(it.id) > 0);
    if (!treat || !this.hero || !this.svc.progress.giveTreat(treat.id, to)) return;
    const pic = shopPicture(this, treat, this.hero.x, this.hero.y - 120, 64).setDepth(view.depth + 1);
    this.tweens.add({
      targets: pic,
      x: view.x,
      y: view.y - 90,
      duration: 500,
      ease: 'Sine.easeInOut',
      onComplete: () => this.tweens.add({ targets: pic, scale: 0, duration: 400, ease: 'Back.easeIn', onComplete: () => pic.destroy() }),
    });
    this.time.delayedCall(700, () => {
      view.puppet.play('cheer');
      this.svc.lines.sayAs(to, line('shop.treat.thanks'));
    });
    markState('pocket', this.svc.progress.pocketCount(treat.id));
  }

  private applyOutfit(): void {
    const hero = this.hero;
    if (!hero) return;
    const worn = this.svc.progress.outfitOf(hero.puppet.skin);
    dressWorn(this, hero.puppet, worn);
    hero.wearRunway(this.svc.progress.child.runway?.looks[this.svc.progress.walker]);
    markState('outfit', wornLabel(wornOn(hero.puppet.skin, worn)));
  }

  protected override dance(): void {
    if (!this.hero) return super.dance();
    this.hero.puppet.play('cheer');
  }

  protected override walkTo(p: Point, onArrive?: () => void): void {
    if (!this.hero) return super.walkTo(p, onArrive);
    if (this.leaving) return;
    const to = clampToArea(p, this.walkArea);
    // Mid-bounce a walk waits for the touchdown; on a tuft, a tap on the next tuft hops across.
    if (this.sky?.intercept(to, () => this.walkTo(p, onArrive))) return;
    // Open floor a step away: stay put, or a slow drag makes the guide start and stop without end.
    if (!onArrive && Math.hypot(to.x - this.hero.x, to.y - this.hero.y) < SHORT_WALK) return;
    this.hero.walkTo(to.x, to.y, onArrive);
  }

  override update(time: number, delta: number): void {
    // Leaving happens mid-frame (everything is destroyed), and Phaser still calls update once more.
    if (!this.sys.isActive()) return;
    const dt = Math.min(delta / 1000, 1 / 20);
    if (this.hero) {
      this.fx?.tick(delta);
      this.sky?.tick(dt);
      this.hero.tick(dt);
      this.carried?.setPosition(this.hero.x + this.hero.facing * 34, this.hero.y - 46).setDepth(this.hero.y+6);
      // In the air the guide's anchor is the point on the deck under it, so taps and walks measure from there.
      const ground = this.sky?.ground ?? this.hero;
      this.guide.setPosition(ground.x, ground.y);
      const at = `${Math.round(ground.x)},${Math.round(ground.y)}`;
      if (at !== this.markedAt) markState('guideAt', (this.markedAt = at));
    }
    for (const f of this.placeFriends.values()) {
      if (f.visible) f.tick(dt);
    }
    if (this.buddyView && this.hero && this.place) {
      this.buddyView.tick(dt);
      const { floor } = this.place;
      const target = buddyTarget(
        { x: this.hero.x, y: this.hero.y },
        this.hero.facing,
        { x: this.buddyView.x, y: this.buddyView.y },
        { minX: floor.x, maxX: floor.x + floor.width, minY: floor.y, maxY: floor.y + floor.height },
      );
      if (target) this.buddyView.walkTo(target.x, target.y);
    }
    super.update(time, delta);
  }
}
