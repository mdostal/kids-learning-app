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
import { HALO_PAD, paintedPlace, pinAt, PLAQUE, plaqueAt, PREVIEW_PLACES, previewPlaceId, type Hotspot, type PaintedPlace } from '../../core/lantern/places';
import { CLAY_HUT_OPEN } from '../../core/lantern/clay';
import { studioOpen } from '../../core/lantern/studios';
import { currentQualityTier, detectDeviceFacts, type QualityTier } from '../../core/lantern/quality';
import { GAME_HEIGHT, GAME_WIDTH } from '../../core/layout';
import { Tones } from '../../core/sound';
import type { Line } from '../../core/lines';
import { clampToArea, type Point, type Rect } from '../../core/walk';
import { SceneKey, signLook, SPOT_SIGN, type ActivitySpot } from '../../core/worlds';
import { itemsIn } from '../../core/economy/catalog';
import type { SkillLabelSpot } from '../skillLabel';
import type { CritterSpot } from '../../core/activities/finds/everywhere';
import { roundCreature } from '../../lantern/rig';
import { swapLayers, wornLabel } from '../../core/lantern/outfits';
import { isPlushSkin, plushHasMittens, wornOn } from '../../core/lantern/plushSprites';
import { addBandSign } from './bandSign';
import { addKitchenSign } from './kitchenSign';
import { addMailroomSign } from './mailroomSign';
import { addGreenhouseSign } from './greenhouseSign';
import { addOrigamiSign } from './origamiSign';
import { addJewelerSign } from './jewelerSign';
import { addKiteSign } from './kiteSign';
import { addToymakerSign } from './toymakerSign';
import { addTheaterSign } from './theaterSign';
import { PuppetView } from '../../puppet/phaser/PuppetView';
import { Puppet } from '../../puppet/puppet';
import { parseRig } from '../../puppet/schema';
import { markState } from '../../services';
import { tapNudge } from '../tapNudge';
import { signTexture } from '../spotSign';
import type { ShopLaunch } from '../ShopScene';
import { shopPicture } from '../shopArt';
import { Tex } from '../textures';
import { WorldScene, type SpotSign, type TapSpot } from '../WorldScene';
import { haloTexture, paceWords } from './shared';
import { paintGuide } from './guidePortrait';
import { addWalkerSwitcher } from './walkerSwitch';
import { drawLayers, MEDALLION_SIZE, medallionTexture, placeFiles, tuftTexture } from './layeredPlace';
import { dressWorn } from './wool';
import { PlaceFx } from './placeFx';
import { SkyBounce } from './skyBounce';
import { tumbledStar } from './tumbledStar';
import { openClayHut } from '../../ui/clay';
import { openTrainTable } from '../../ui/train';
import { openLanternCraft } from '../../ui/lanternCraft';
import { openQuiltStudio } from '../../ui/quilt';
import { addWeatherSign } from './weatherSign';

/** The light round a game's thing breathes between these, and rests once its star is earned. */
const HALO_BRIGHT = 0.48;
const HALO_DIM = 0.2;
const HALO_EARNED = 0.12;
const HALO_HOVER = 0.85;
/** The ways out are lit too, but still and fainter: the games are what the room is for. */
const HALO_WAY = 0.22;
/** A walk shorter than this is not worth starting (a finger dragged slowly just ahead of the guide). */
const SHORT_WALK = 30;

/**
 * A world in the lantern look. A zone with a painted place
 * (`core/lantern/places.ts`) is shown as that place: the painting fills the
 * screen, each game is a thing in it with a soft light round it and its star
 * pinned to its corner, the door and the archway are the ways out, and the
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
  private buddyId: FriendId | null = null;
  private markedAt = '';
  private tier: QualityTier = 'rich';
  /** Cloud prints and tuft bounces, only in places that have them (PANT-2656). */
  private fx: PlaceFx | null = null;
  private sky: SkyBounce | null = null;
  private pendingTufts: [string, Phaser.GameObjects.Image, Hotspot][] = [];

  private reducedSkyMotion = false;

  protected override get calm(): boolean {
    return super.calm || this.reducedSkyMotion;
  }

  override init(data: { worldId?: string; zone?: number; open?: string }): void {
    super.init(data);
    this.place = paintedPlace(this.world.id, this.zone.id, previewPlaceId()) ?? null;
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
    for (const asset of [...LANTERN_ASSETS, ...placeFiles(place, this.tier)]) {
      if (!this.textures.exists(asset.key)) loadPaintedFile(this.load, asset);
    }
    // No painting, no place: the flat view still works. A preview place draws placeholders instead.
    const failed = (file: Phaser.Loader.File): void => {
      if (file.key === place.texture && !PREVIEW_PLACES.includes(place)) this.place = null;
    };
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, failed);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, failed));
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

  protected override buildPlace(): void {
    markState('place', this.place?.id ?? 'none');
    markState('quality', this.tier);
    // Marks the room's welcome as spoken, so the line catalog keeps it (friends are not here yet).
    if (this.place?.id === 'dress-up-house') line('lantern.house.arrive');
    super.buildPlace();
    const place = this.place;
    if (!place) return;
    if (place.id === 'dress-up-house') {
      // Above the window seat, clear of the salon mirror, Plum and the shop.
      const kit = this.add.circle(873, 172, 68, 0xfffae6).setStrokeStyle(6, 0xae6258).setDepth(2);
      this.add.text(kit.x, kit.y, '💗🩺', { fontSize: '50px' }).setOrigin(0.5).setDepth(3);
      kit.setInteractive({ useHandCursor: true }).on('pointerup', () => {
        if (this.leaving || document.querySelector('.clinic')) return;
        this.scene.pause();
        const dismiss = openClinic(this.svc, () => {
          this.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
          if (this.scene.isPaused()) this.scene.resume();
        });
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      });
    }
    // The Chime Bridge Pavilion's band jam studio (PANT-2833).
    if (place.id === 'music-pond') addBandSign(this, this.svc, (img, standAt, action) => this.addSpot(img, standAt, action));
    // The Tide Pools beach hut's charm jeweler (PANT-2840).
    if (studioOpen('jeweler') && place.id === 'tide-pools-hut') addJewelerSign(this, this.svc, (img, standAt, action) => this.addSpot(img, standAt, action));
    // The Sprout Patch potting shed's greenhouse and kitchen studios.
    if (place.id === 'sprout-patch-shed') {
      addGreenhouseSign(this, this.svc, (img, standAt, action) => this.addSpot(img, standAt, action));
      if (studioOpen('kitchen')) addKitchenSign(this, this.svc, (img, standAt, action) => this.addSpot(img, standAt, action));
    }
    // The Brookside Pavilion's origami folding bench on Hop Dock (PANT-2847).
    if (place.id === 'hop-dock') addOrigamiSign(this, this.svc, (img, standAt, action) => this.addSpot(img, standAt, action));
    // The Pine Woods carpenter shed's wooden toymaker bench (PANT-2839).
    if (studioOpen('toymaker') && place.id === 'leafy-trail') addToymakerSign(this, this.svc, (img, standAt, action) => this.addSpot(img, standAt, action));
    // The Reading Cabin's puppet theater (PANT-2841).
    if (studioOpen('theater') && place.id === 'reading-cabin') addTheaterSign(this, this.svc, (img, standAt, action) => this.addSpot(img, standAt, action));
    for (const at of Object.values(place.seats ?? {})) {
      this.addSpot(this.halo(at, HALO_WAY), at.standAt, () => this.svc.sound.play(Tones.tap));
    }
    for (const [id, at] of Object.entries(place.props ?? {})) {
      const house = place.id === 'dress-up-house';
      if (house && id === 'salon') {
        this.salonSign(at);
        this.addSpot(this.halo(at, HALO_WAY), at.standAt, () => this.salon());
        continue;
      }
      // The Cozy Shop counter is not in the painting: the stall picture stands on its spot (PANT-2640).
      if (house && id === 'atelier') this.add.image(at.x, at.y + at.height / 2, Tex.ShopStall).setOrigin(0.5, 1).setScale(at.width / 300).setDepth(0.5).setName('atelier');
      const action = house && id === 'outfits' ? () => this.dressUp() : house && id === 'atelier' ? () => this.openShop() : () => this.svc.sound.play(Tones.tap);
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
    // The Paper Porch's Village Post Office mailroom (PANT-2848).
    if (studioOpen('mailroom') && place.id === 'paper-porch') addMailroomSign(this, this.svc, (img, standAt, action) => this.addSpot(img, standAt, action));
    if (CLAY_HUT_OPEN && place.id === 'picture-pond-clearing') this.addClaySign();
    if (place.id === 'cloud-meadow-sky') {
      this.addTrainSign();
      if (studioOpen('weather')) addWeatherSign(this, this.svc, (img, standAt, action) => this.addSpot(img, standAt, action));
      // Breeze Ridge's kite workshop (PANT-2846).
      if (studioOpen('kites')) addKiteSign(this, this.svc, (img, standAt, action) => this.addSpot(img, standAt, action));
    }
    if (place.id === 'firefly-glen') this.addLanternCraftSign();
    if (studioOpen('quilt') && place.id === 'reading-cabin') this.addQuiltSign();
  }

  /** The Riverbank Clay Hut (PANT-2835): a painted sign above the pond's bank opens the pottery wheel and kiln. */
  private addClaySign(): void {
    const key = 'lantern.clay-sign';
    const w = 170;
    const h = 130;
    if (!this.textures.exists(key)) {
      const tex = createCanvasTexture(this, key, w, h);
      if (tex) {
        const g = tex.getContext();
        g.fillStyle = '#7a4a2a';
        g.fillRect(78, 90, 14, 40);
        g.fillStyle = '#e8b48a';
        g.strokeStyle = '#8a5a35';
        g.lineWidth = 6;
        g.beginPath();
        g.roundRect(5, 5, w - 10, 92, 22);
        g.fill();
        g.stroke();
        g.font = '58px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('🏺🔥', w / 2, 54);
        tex.refresh();
      }
    }
    // On the snowy far bank behind the pond, between the bubble and the lily pad, clear of every game's box.
    const sign = this.add.image(680, 255, key).setDepth(1).setName('clay-hut');
    this.addSpot(sign, { x: 680, y: 760 }, () => {
      // The HUD runs in its own scene; keep its buttons from answering taps through the hut.
      const hud = this.scene.manager.getScene(SceneKey.Ui)?.input;
      const enabled = hud?.enabled ?? false;
      if (hud) hud.enabled = false;
      this.svc.sound.play(Tones.tap);
      this.scene.pause();
      markState('studio', 'clay');
      const dismiss = openClayHut(this.svc, () => {
        this.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
        markState('studio', 'none');
        if (hud) hud.enabled = enabled;
        if (this.scene.isPaused()) this.scene.resume();
      });
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
    });
  }

  /** The Meadow Overlook train table (PANT-2831): a painted sign at the top left opens it over the meadow. */
  private addTrainSign(): void {
    const key = 'lantern.train-sign';
    const w = 170;
    const h = 130;
    if (!this.textures.exists(key)) {
      const tex = createCanvasTexture(this, key, w, h);
      if (tex) {
        const g = tex.getContext();
        g.fillStyle = '#7a4a2a';
        g.fillRect(78, 90, 14, 40);
        g.fillStyle = '#e2ab6c';
        g.strokeStyle = '#8a5a35';
        g.lineWidth = 6;
        g.beginPath();
        g.roundRect(5, 5, w - 10, 92, 22);
        g.fill();
        g.stroke();
        g.font = '58px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('🚂🛤️', w / 2, 54);
        tex.refresh();
      }
    }
    const sign = this.add.image(200, 230, key).setDepth(1).setName('train-table');
    this.addSpot(sign, { x: 200, y: 660 }, () => {
      // The HUD runs in its own scene; keep its buttons from answering taps through the table.
      const hud = this.scene.manager.getScene(SceneKey.Ui)?.input;
      const enabled = hud?.enabled ?? false;
      if (hud) hud.enabled = false;
      this.svc.sound.play(Tones.tap);
      this.scene.pause();
      markState('studio', 'train');
      const dismiss = openTrainTable(this.svc, () => {
        this.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
        markState('studio', 'none');
        if (hud) hud.enabled = enabled;
        if (this.scene.isPaused()) this.scene.resume();
      });
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
    });
  }

  /**
   * The Patchwork Quilt studio (PANT-2837): a little quilt hangs on the Reading Cabin's upper
   * wall above the right window, the warm cabin's loom corner, clear of every game's box.
   */
  private addQuiltSign(): void {
    const key = 'lantern.quilt-sign';
    const w = 150;
    const h = 150;
    if (!this.textures.exists(key)) {
      const tex = createCanvasTexture(this, key, w, h);
      if (tex) {
        const g = tex.getContext();
        g.fillStyle = '#6d4426';
        g.fillRect(10, 6, w - 20, 12);
        const fabric = ['#e8574c', '#f6cf45', '#4f9be6', '#56b878'];
        const side = (w - 30) / 4;
        for (let row = 0; row < 4; row++) {
          for (let col = 0; col < 4; col++) {
            g.fillStyle = fabric[(row + col) % 4];
            g.fillRect(15 + col * side, 20 + row * side, side, side);
          }
        }
        g.strokeStyle = '#fff4dc';
        g.lineWidth = 3;
        g.setLineDash([6, 5]);
        g.strokeRect(19, 24, w - 38, 4 * side - 8);
        g.setLineDash([]);
        g.font = '44px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('🧵', w / 2, 20 + 2 * side);
        tex.refresh();
      }
    }
    const sign = this.add.image(775, 190, key).setDepth(1).setName('quilt-studio');
    this.addSpot(sign, { x: 760, y: 700 }, () => {
      // The HUD runs in its own scene; keep its buttons from answering taps through the studio.
      const hud = this.scene.manager.getScene(SceneKey.Ui)?.input;
      const enabled = hud?.enabled ?? false;
      if (hud) hud.enabled = false;
      this.svc.sound.play(Tones.tap);
      this.scene.pause();
      markState('studio', 'quilt');
      const dismiss = openQuiltStudio(this.svc, () => {
        this.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
        markState('studio', 'none');
        if (hud) hud.enabled = enabled;
        if (this.scene.isPaused()) this.scene.resume();
      });
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
    });
  }

  /**
   * The Lantern Craft workshop (PANT-2836): a painted paper lantern hangs in the glen's empty
   * upper right, clear of the clipboard, and opens the workshop over the glen.
   */
  private addLanternCraftSign(): void {
    const key = 'lantern.craft-sign';
    const w = 150;
    const h = 170;
    if (!this.textures.exists(key)) {
      const tex = createCanvasTexture(this, key, w, h);
      if (tex) {
        const g = tex.getContext();
        g.strokeStyle = '#6d4426';
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(w / 2, 0);
        g.lineTo(w / 2, 24);
        g.stroke();
        g.fillStyle = '#ffd27a';
        g.beginPath();
        g.ellipse(w / 2, 90, 66, 64, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = '#6d4426';
        g.fillRect(w / 2 - 34, 20, 68, 12);
        g.fillRect(w / 2 - 34, 150, 68, 12);
        g.font = '56px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('✂️', w / 2, 92);
        tex.refresh();
      }
    }
    const sign = this.add.image(1060, 250, key).setDepth(1).setName('lantern-craft');
    this.addSpot(sign, { x: 1050, y: 780 }, () => {
      // The HUD runs in its own scene; keep its buttons from answering taps through the workshop.
      const hud = this.scene.manager.getScene(SceneKey.Ui)?.input;
      const enabled = hud?.enabled ?? false;
      if (hud) hud.enabled = false;
      this.svc.sound.play(Tones.tap);
      this.scene.pause();
      markState('studio', 'lantern-craft');
      const dismiss = openLanternCraft(this.svc, () => {
        this.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
        markState('studio', 'none');
        if (hud) hud.enabled = enabled;
        if (this.scene.isPaused()) this.scene.resume();
      });
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
    });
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
  }

  protected override homeDoor(): TapSpot {
    if (!this.place) return super.homeDoor();
    return { img: this.halo(this.place.wayBack, HALO_WAY), standAt: this.place.wayBack.standAt };
  }

  /** The medallion is not in the painting: its picture stands in the place's medallion box. */
  protected override medallionSpot(): TapSpot | null {
    const at = this.place?.medallion;
    if (!this.place) return super.medallionSpot();
    if (!at || !this.zone.medallion) return null;
    const img = this.add.image(at.x, at.y + at.height / 2, Tex.ReadingMedallion).setOrigin(0.5, 1).setDisplaySize(at.width, at.height).setDepth(1);
    return { img, standAt: at.standAt };
  }

  protected override zoneSign(side: 'next' | 'back'): TapSpot {
    const at = side === 'next' ? this.place?.wayOn : this.place?.wayBack;
    if (!at) return super.zoneSign(side);
    return { img: this.halo(at, HALO_WAY), standAt: at.standAt };
  }

  protected override spotSign(spot: ActivitySpot): SpotSign {
    const at = this.place?.spots[spot.id];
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
    const at = this.place?.spots[spot.id];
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
    if (this.place.medallions) {
      const m = MEDALLION_SIZE / 2;
      return Object.values(this.place.spots).map((at) => ({ x: at.x - m, y: at.y - m, width: m * 2, height: m * 2 }));
    }
    const r = (SPOT_SIGN.size / 2) * PLAQUE.scale;
    return Object.values(this.place.spots).map((at) => {
      const tag = plaqueAt(at);
      return { x: tag.x - r, y: tag.y - r, width: r * 2, height: r * 2 };
    });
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
    const id = saved === 'nubbin' && sewingOpen(this.svc.progress.child.stories ?? {}, dayOf(new Date())) ? null : saved ?? null;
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
    if (id === this.buddyId) return showBuddy();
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
    const buddy = new PuppetView(this, start.x, start.y, new Puppet(parseRig(roundCreature), id, { seed: 19 + id.length }), { interactive: false, bounds });
    buddy.facing = this.hero.facing;
    buddy.setDepth(buddy.y);
    buddy.setName('buddy');
    dressWorn(this, buddy.puppet, this.svc.progress.outfitOf(buddy.puppet.skin));
    buddy.zone.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.leaving) return;
      this.svc.sound.play(FRIEND_GREET_TONES[id]);
      buddy.puppet.play('cheer');
    });
    this.buddyView = buddy;
    showBuddy();
  }

  /** Swap the walker's outfit layers and keep the choice on this device. */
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
    const hud = this.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    this.scene.pause();
    const shutdown = Phaser.Scenes.Events.SHUTDOWN;
    const dismiss = openSalon(this.svc, () => {
      this.events.off(shutdown, dismiss);
      if (hud) hud.enabled = enabled;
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
    this.scene.pause();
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
