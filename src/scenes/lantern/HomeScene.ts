import Phaser from 'phaser';
import { line, lineGroup } from '../../content';
import { LANTERN_ASSET_ROOT, LANTERN_ASSETS, signKey } from '../../core/lantern/assets';
import { critterSpots, HUB_ID, Peekaboo, PEEKABOO_ID, type CritterSpot } from '../../core/activities/finds/everywhere';
import { critterStop, HOME_CARD, HOME_GAME_SIGN, HOME_HOUSES, HOME_MAP, HOME_MAP_HEIGHT, HOME_PLAYS, HOME_SPOTS, HOME_START, nearestNode, placeCard, playedAtHome, restNode, spotForPlace, spotNode, toScreen, TRAIL_NODES, trailNode, walkTo, type HomePlay, type HomeSpot, type Pt, type TrailNode } from '../../core/lantern/homeMap';
import { snowfallAt } from '../../core/lantern/worldSnow';
import { findTile, HOME_TILE_ID, PAINTED_BOUNDS, tileAt, tilePlan, tileRect, WORLD_BACKDROP, WORLD_TILES, worldScreenBounds, type WorldTile } from '../../core/lantern/worldMap';
import { GAME_HEIGHT, GAME_WIDTH, HUD } from '../../core/layout';
import type { Line } from '../../core/lines';
import { findPlace, isOpen, starTotal } from '../../core/places';
import { Tones } from '../../core/sound';
import { allActivities, findWorld, gameArt, gameNameLine, SceneKey, SPOT_SIGN, WORLDS, type ActivitySpot, type WorldDef } from '../../core/worlds';
import { CAST_SKINS, DEFAULT_SKIN, roundCreature } from '../../lantern/rig';
import { PuppetView, type WalkBounds } from '../../puppet/phaser/PuppetView';
import { Puppet } from '../../puppet/puppet';
import { parseRig } from '../../puppet/schema';
import { ACTIVITY_DONE, type ActivityDone, type ActivityLaunch } from '../activities/ActivityScene';
import { emptyStar, signTexture } from '../spotSign';
import { Tex } from '../textures';
import { paceWords } from './shared';
import { FIRST_TAP, markScene, markState, services, type Services } from '../../services';
import { viewSetting, type View } from '../../core/viewTools';

const FONT = '"Baloo 2", "Nunito", "Trebuchet MS", system-ui, sans-serif';
const INK = '#3b2a1c';
const CREAM = 0xfff6e2;
const WOOD = 0x9a6a3c;
const GO_GREEN = 0x3fae5a;
const STAY_BLUE = 0x7f9bb8;

const WORLD_SCREEN = worldScreenBounds();
/** The backdrop is a picture of every painted tile, so it covers the painted block even when only the launch block is shown. */
const BACKDROP_SCREEN = worldScreenBounds(PAINTED_BOUNDS);
const TILE_BY_ID = new Map(WORLD_TILES.map((t) => [t.id, t]));
const TILE_BY_TEXTURE = new Map(WORLD_TILES.map((t) => [t.texture, t]));
/** Things on the map sort by their y, which is negative north of the village: the ground goes under all of it. */
const TILE_DEPTH = -1_000_000;
const BACKDROP_DEPTH = TILE_DEPTH - 10;
/** Fade a world tile in over this long (ms) when it finishes loading at run time. */
const TILE_FADE = 250;

/**
 * Where the walker and friends may be on the map, and how big they are. The size is the same
 * everywhere: the paintings are drawn without perspective, and a size that grew down the map
 * would make the guide tiny in the north of a tall world and huge in the south.
 */
const WALK_BOUNDS: WalkBounds = {
  minX: WORLD_SCREEN.x + 60,
  maxX: WORLD_SCREEN.x + WORLD_SCREEN.width - 60,
  minY: WORLD_SCREEN.y + HOME_MAP_HEIGHT * 0.22,
  maxY: WORLD_SCREEN.y + WORLD_SCREEN.height - 20,
  scaleRange: [0.63, 0.63],
};
const SIGN_HEIGHT = 166;
/** Each sign hops this often (ms), one after another. */
const SIGN_HOP_EVERY = 6500;
/** How quickly the camera catches up with the guide (0 to 1 a frame). */
const CAM_LERP = 0.08;
const CARD_DEPTH = 50_000;
const CARD_W = HOME_CARD.width;
const CARD_H = HOME_CARD.height;
/** Soft-edged light and shade, painted once and reused under every sign. */
const FX_GLOW = 'lantern.fx.glow';
const FX_SHADE = 'lantern.fx.shade';
const FX_BAND = 'lantern.fx.band';
/** The light behind a sign breathes between these (it rests at the bright one with fewer animations). */
const GLOW_BRIGHT = 0.68;
const GLOW_DIM = 0.36;
/** Height of the band behind the top bar (design px). */
const TOP_BAND = 118;
/** A game on the map opens once its name has been heard, at most this long after the guide arrives (ms). */
const NAME_HOLD = 1400;
/** Nearer than this to a game's standing spot (screen px), the guide walks straight over, not back to the trail first. */
const STRAIGHT_WALK = 320;

/** The guide has come to rest after standing still this long (s); where it rests is where the child starts next time. */
const REST = 0.6;

interface Flake {
  x: number;
  y: number;
  r: number;
  v: number;
  sway: number;
}

/**
 * Home base in the lantern look. It takes the hub's place (same scene key),
 * so the top bar, the map button, the sticker book and "who is playing?"
 * work with it unchanged.
 *
 * Tap a sign: the guide walks the trail there and a card asks before going
 * in. A small place has no card: its games stand on the map as round picture
 * signs and open over it (`HOME_PLAYS`). Tap the snow, or hold and drag: the guide follows along the trails and
 * the map scrolls with it. Tap the guide for a cheer, or pick it up and let
 * it dangle.
 */
export class LanternHomeScene extends Phaser.Scene {
  private svc!: Services;
  private hero!: PuppetView;
  private friend!: PuppetView;
  private at: string | undefined;
  private walkToken = 0;
  private leaving = false;
  private card: Phaser.GameObjects.Container | null = null;
  private flakes: Flake[] = [];
  private snow: Phaser.GameObjects.Graphics | null = null;
  private markedSnow = '';
  private markedAt = '';
  private markedYaw = '';
  private dragging = false;
  /** The guide was carried and let go; it walks back to a trail when it lands. */
  private setDown = false;
  private dragNode: keyof typeof TRAIL_NODES | null = null;
  private markedCamX = Number.NaN;
  private markedCamY = Number.NaN;
  /** World tiles whose picture is currently on screen, keyed by tile id. */
  private readonly tileImages = new Map<string, Phaser.GameObjects.Image>();
  /** World tiles currently queued in the scene loader, keyed by tile id. */
  private readonly loadingTiles = new Set<string>();
  private tileCol = Number.NaN;
  private tileRow = Number.NaN;
  /** Where the guide stood when the tiles were last planned (painting px). */
  private plannedAt: Pt = { x: 0, y: 0 };
  private markedWorldTiles = '';
  private markedWorldTile = '';
  /** A game is open over the map (this scene is paused under it). */
  private playing = false;
  /** Seconds the guide has stood still, the junction it last rested at (at the start: where it was put), and whose map this is. */
  private still = 0;
  private restedAt: TrailNode = HOME_START;
  /** View tools (?tools=1): a second camera for the on-screen parts, so only the world zooms. Made the first time the view leaves normal. */
  private uiCam: Phaser.Cameras.Scene2D.Camera | null = null;
  private childId = '';
  /** Games on the map whose star is earned, for the tests. */
  private earned: string[] = [];
  private critters: string[] = [];
  private readonly showEarned = new Map<string, () => void>();

  constructor() {
    super(SceneKey.Hub);
  }

  init(data: { at?: string } = {}): void {
    // "Out of this place" is used once. Phaser hands the same data object back on a restart with
    // no data (the grown-up area restarts the scene for a child switch, a reset or a changed
    // setting), and the guide must then stand where that child left it, not by the last place.
    this.at = data.at;
    delete data.at;
  }

  preload(): void {
    for (const asset of LANTERN_ASSETS) {
      if (!this.textures.exists(asset.key)) this.load.image(asset.key, LANTERN_ASSET_ROOT + asset.file);
    }
    // The tiles round where the guide will stand come with the scene, so the first frame is whole
    // wherever the guide was left.
    for (const tile of tilePlan(TRAIL_NODES[this.startNode()], new Set()).load) {
      if (!this.textures.exists(tile.texture)) this.load.image(tile.texture, LANTERN_ASSET_ROOT + tile.file);
    }
  }

  /** Out of a place (or sent to one played on the map): its node. Otherwise where this child left the guide last time. */
  private startNode(): TrailNode {
    const spot = this.at ? spotForPlace(this.at) : undefined;
    return (spot ? spotNode(spot) : undefined) ?? trailNode(services(this).progress.homeAt) ?? HOME_START;
  }

  create(): void {
    this.svc = services(this);
    this.leaving = false;
    this.card = null;
    this.walkToken = 0;
    this.dragging = false;
    this.setDown = false;
    this.playing = false;
    this.earned = [];
    this.critters = [];
    this.showEarned.clear();
    this.markedCamX = Number.NaN;
    this.markedCamY = Number.NaN;
    this.tileImages.clear();
    this.loadingTiles.clear();
    this.tileCol = Number.NaN;
    this.tileRow = Number.NaN;
    this.markedWorldTiles = '';
    this.markedWorldTile = '';

    // Blurred world backdrop under the tiles so an unloaded cell never shows a hole or a load screen.
    this.add.image(BACKDROP_SCREEN.x, BACKDROP_SCREEN.y, WORLD_BACKDROP.texture).setOrigin(0).setDisplaySize(BACKDROP_SCREEN.width, BACKDROP_SCREEN.height).setDepth(BACKDROP_DEPTH);
    const homeTile = TILE_BY_ID.get(HOME_TILE_ID);
    if (homeTile) this.showTile(homeTile, false);
    this.makeSoftTextures();
    HOME_SPOTS.forEach((spot, i) => this.addSign(spot, i));
    this.addHouses();
    this.addTopBand();
    this.addFriend();
    this.addHero();
    this.addGames();
    this.addSnow();

    const onTileLoaded = (key: string): void => {
      if (!this.sys.isActive()) return;
      const tile = TILE_BY_TEXTURE.get(key);
      if (!tile) return;
      this.loadingTiles.delete(tile.id);
      if (this.tileImages.has(tile.id)) return;
      const plan = tilePlan(this.guideMapPt(), new Set([...this.tileImages.keys(), tile.id]));
      if (plan.drop.includes(tile.id)) {
        if (tile.id !== HOME_TILE_ID && this.textures.exists(tile.texture)) this.textures.remove(tile.texture);
        return;
      }
      this.showTile(tile, !this.calm);
    };
    const onTileError = (file: Phaser.Loader.File): void => {
      const tile = TILE_BY_TEXTURE.get(file.key);
      // Leave the backdrop in place; the tile will be requested again the next time the plan wants it.
      if (tile) this.loadingTiles.delete(tile.id);
    };
    this.load.on(Phaser.Loader.Events.FILE_COMPLETE, onTileLoaded);
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onTileError);
    this.syncTiles();
    // Pictures an earlier run of this scene left decoded, and this one does not show, are let go.
    for (const tile of WORLD_TILES) {
      if (tile.id !== HOME_TILE_ID && !this.tileImages.has(tile.id) && this.textures.exists(tile.texture)) this.textures.remove(tile.texture);
    }

    const cam = this.cameras.main;
    cam.setBounds(WORLD_SCREEN.x, WORLD_SCREEN.y, WORLD_SCREEN.width, WORLD_SCREEN.height);
    cam.startFollow(this.hero, true, CAM_LERP, CAM_LERP);
    cam.fadeIn(250, 255, 255, 255);
    // View tools (zoom and tilt); normal unless someone changed them with ?tools=1.
    const view = viewSetting();
    this.applyView(view.get());
    const offView = view.onChange((v) => this.applyView(v));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offView();
      this.uiCam = null;
    });

    // Tap open snow, or hold a finger down and drag: the guide follows along the trails, junction
    // by junction, and the camera follows the guide. That is how a child scrolls the world.
    const follow = (p: Phaser.Input.Pointer): void => {
      // The world point under the finger as the world camera sees it (the view tools' second camera, when there is one, would give screen points).
      const at = this.cameras.main.getWorldPoint(p.x, p.y);
      const node = nearestNode({ x: at.x / HOME_MAP.scale, y: at.y / HOME_MAP.scale });
      if (node === this.dragNode) return;
      this.dragNode = node;
      this.walkAlong(node);
    };
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0 || this.card || this.leaving || this.playing) return;
      this.dragging = true;
      this.dragNode = null;
      follow(p);
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (this.dragging && p.isDown && !this.card && !this.leaving && !this.playing) follow(p);
    });
    this.input.on(Phaser.Input.Events.POINTER_UP, () => {
      this.dragging = false;
    });

    const welcome = () => this.say(line('lantern.welcome'));
    const arrivedFrom = this.at ? spotForPlace(this.at) : undefined;
    if (arrivedFrom) {
      const here = arrivedFrom.placeId !== undefined && playedAtHome(arrivedFrom.placeId);
      this.time.delayedCall(350, () => (here ? this.ask(arrivedFrom) : this.say(line('lantern.home.back'))));
    }
    else if (!this.svc.sound.unlocked) {
      this.game.events.once(FIRST_TAP, welcome);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(FIRST_TAP, welcome));
    }

    // The guide's mouth and arm move while any line is spoken.
    const off = this.svc.lines.onSpeak((spoken, speaking) => this.showTalking(spoken, speaking));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      off();
      this.load.off(Phaser.Loader.Events.FILE_COMPLETE, onTileLoaded);
      this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onTileError);
      this.tileImages.clear();
      this.loadingTiles.clear();
      markState('card', 'none');
    });

    markScene('home');
    markState('look', 'lantern');
    markState('card', 'none');
    markState('signs', HOME_SPOTS.map((s) => `${s.id}:${Math.round(toScreen(s.sign).x)},${Math.round(toScreen(s.sign).y - SIGN_HEIGHT / 2)}`).join(' '));
    this.svc.nav.arrived();
  }

  /** Zoom the world camera; the on-screen parts (fixed to the screen) move to a camera that never zooms. */
  private applyView(v: View): void {
    const cam = this.cameras.main;
    if (v.zoom === 1 && v.tilt === 1 && !this.uiCam) return;
    if (!this.uiCam) {
      this.uiCam = this.cameras.add(0, 0, GAME_WIDTH, GAME_HEIGHT, false, 'view-tools-ui');
      this.routeToCameras();
    }
    cam.setZoom(v.zoom, v.zoom * v.tilt);
    markState('view', `${v.zoom},${v.tilt}`);
  }

  /** Each object is drawn by one camera: fixed-to-screen parts by the UI camera, the world by the main one. */
  private routeToCameras(): void {
    const ui = this.uiCam;
    if (!ui) return;
    const main = this.cameras.main;
    for (const obj of this.children.list) {
      const fixed = (obj as unknown as { scrollFactorX?: number }).scrollFactorX === 0;
      obj.cameraFilter = fixed ? main.id : ui.id;
    }
  }

  override update(_time: number, deltaMs: number): void {
    // Leaving happens in the middle of a frame (the fade ends, the navigator stops this scene and
    // everything in it is destroyed), and Phaser still calls update once more for that frame.
    if (!this.sys.isActive()) return;
    const dt = Math.min(deltaMs / 1000, 1 / 20);
    if (this.uiCam) this.routeToCameras();
    this.hero.tick(dt);
    this.friend.tick(dt);
    if (this.setDown && !this.hero.airborne && !this.card && !this.leaving) {
      this.setDown = false;
      this.cameras.main.setLerp(CAM_LERP, CAM_LERP);
      this.walkAlong(nearestNode({ x: this.hero.x / HOME_MAP.scale, y: this.hero.y / HOME_MAP.scale }));
    }
    const at = `${Math.round(this.hero.x)},${Math.round(this.hero.y)}`;
    if (at !== this.markedAt) {
      markState('guideAt', (this.markedAt = at));
      this.still = 0;
    } else if (this.hero.airborne) {
      this.still = 0; // held in the air is not a rest; the count starts when it lands
    } else if (this.still < REST && (this.still += dt) >= REST) {
      this.rested();
    }
    // Which way the guide's body is turned, to one decimal: -1 left, 0 to the child, 1 right.
    const yaw = this.hero.puppet.yaw.toFixed(1);
    if (yaw !== this.markedYaw) markState('guideYaw', (this.markedYaw = yaw));
    const camX = Math.round(this.cameras.main.scrollX);
    const camY = Math.round(this.cameras.main.scrollY);
    if (camX !== this.markedCamX) markState('camX', (this.markedCamX = camX));
    if (camY !== this.markedCamY) markState('camY', (this.markedCamY = camY));
    this.syncTiles();
    this.tickSnow(dt);
  }

  /**
   * The guide has come to rest (or is about to leave from where it stands): remember the nearest
   * junction, so the child starts here next time. Not if another child has been picked in the
   * grown-up area since this map was drawn: the spot would go into the wrong child's record.
   */
  private rested(): void {
    if (this.svc.progress.childId !== this.childId || this.hero.airborne) return;
    const node = restNode({ x: this.hero.x / HOME_MAP.scale, y: this.hero.y / HOME_MAP.scale });
    if (node === this.restedAt) return;
    this.restedAt = node;
    this.svc.progress.setHomeAt(node);
  }

  private guideMapPt(): Pt {
    return { x: this.hero.x / HOME_MAP.scale, y: this.hero.y / HOME_MAP.scale };
  }

  /** Draw a loaded tile at its world position and fade it in over the blurred backdrop. */
  private showTile(tile: WorldTile, fade: boolean): void {
    if (this.tileImages.has(tile.id) || !this.textures.exists(tile.texture)) return;
    const rect = tileRect(tile);
    const img = this.add.image(rect.x * HOME_MAP.scale, rect.y * HOME_MAP.scale, tile.texture).setOrigin(0).setScale(HOME_MAP.scale).setDepth(TILE_DEPTH);
    this.tileImages.set(tile.id, img);
    if (fade) {
      img.setAlpha(0);
      this.tweens.add({ targets: img, alpha: 1, duration: TILE_FADE });
    }
    this.markWorldTiles();
  }

  /**
   * Recompute which world tiles should be loaded or dropped when the guide
   * enters a different cell. Cheap to call every frame: returns immediately
   * when the cell has not changed.
   */
  private syncTiles(): void {
    const p = this.guideMapPt();
    const cell = tileAt(p);
    // A new plan on a new cell, and every half tile walked inside one (so far tiles are let go on the way).
    const walked = Math.max(Math.abs(p.x - this.plannedAt.x) / HOME_MAP.image.width, Math.abs(p.y - this.plannedAt.y) / HOME_MAP.image.height);
    if (cell.col === this.tileCol && cell.row === this.tileRow && walked < 0.5) return;
    this.tileCol = cell.col;
    this.tileRow = cell.row;
    this.plannedAt = p;

    const current = findTile(cell.col, cell.row)?.id ?? 'none';
    if (current !== this.markedWorldTile) markState('worldTile', (this.markedWorldTile = current));

    const plan = tilePlan(p, new Set(this.tileImages.keys()));
    let queued = false;
    for (const tile of plan.load) {
      if (this.textures.exists(tile.texture)) {
        this.loadingTiles.delete(tile.id);
        this.showTile(tile, false);
      } else if (!this.loadingTiles.has(tile.id)) {
        this.loadingTiles.add(tile.id);
        this.load.image(tile.texture, LANTERN_ASSET_ROOT + tile.file);
        queued = true;
      }
    }
    let dropped = false;
    for (const id of plan.drop) {
      const img = this.tileImages.get(id);
      if (img) {
        this.tweens.killTweensOf(img);
        img.destroy();
        this.tileImages.delete(id);
        dropped = true;
      }
      const tile = TILE_BY_ID.get(id);
      if (tile && tile.id !== HOME_TILE_ID && this.textures.exists(tile.texture)) {
        this.textures.remove(tile.texture);
      }
    }
    if (dropped) this.markWorldTiles();
    if (queued) this.load.start();
  }

  private markWorldTiles(): void {
    const shown = [...this.tileImages.keys()].sort().join(' ');
    if (shown !== this.markedWorldTiles) markState('worldTiles', (this.markedWorldTiles = shown));
  }

  /** The map button, while at home: walk to the place's sign (or its games, if played on the map) and ask or greet there. */
  goToPlace(id: string): void {
    const spot = spotForPlace(id);
    if (spot) this.visit(spot);
  }

  private get calm(): boolean {
    return this.svc.progress.child.calm;
  }

  private say(id: string): void {
    this.svc.lines.say(id);
  }

  private showTalking(spoken: Line, speaking: boolean): void {
    const puppet = this.hero.puppet;
    if (speaking) {
      puppet.say(paceWords(spoken.text));
      puppet.play('talk');
    } else {
      puppet.stop('talk');
    }
  }

  private addHero(): void {
    const spot = this.at ? spotForPlace(this.at) : undefined;
    const node = this.startNode();
    const start = toScreen(TRAIL_NODES[node]);
    this.childId = this.svc.progress.childId;
    if (spot) this.svc.progress.setHomeAt(node);
    this.restedAt = node;
    this.still = 0;
    const rig = parseRig(roundCreature);
    this.hero = new PuppetView(this, start.x, start.y, new Puppet(rig, DEFAULT_SKIN, { seed: 11 }), { bounds: WALK_BOUNDS });
    this.hero.setDepth(this.hero.y);
    this.hero.setName('guide');
    const hello = lineGroup('lantern.hello.');
    this.hero.zone.on(Phaser.Input.Events.POINTER_UP, () => {
      if (!this.card && !this.svc.lines.speaking) this.say(Phaser.Utils.Array.GetRandom(hello));
    });
    // Picked up and set down anywhere: once it lands, the guide strolls back to the nearest trail.
    // The map holds still while the guide is in the air, so it stays under the finger.
    this.hero.zone.on(Phaser.Input.Events.GAMEOBJECT_DRAG_START, () => {
      this.walkToken++;
      this.setDown = true;
      this.cameras.main.setLerp(0, 0);
    });
  }

  /** Bramble the fox waits by the trail to the woods and waves when tapped. */
  private addFriend(): void {
    const at = toScreen({ x: 668, y: 350 });
    const rig = parseRig(roundCreature);
    this.friend = new PuppetView(this, at.x, at.y, new Puppet(rig, CAST_SKINS[1], { seed: 5 }), { interactive: false, bounds: WALK_BOUNDS });
    this.friend.facing = -1;
    this.friend.setDepth(this.friend.y);
    this.friend.setName('friend-bramble');
    this.friend.zone.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.card) return;
      this.svc.sound.play(Tones.sparkle);
      this.say(line('lantern.friend.bramble'));
    });
  }

  /** A feathered warm light and a feathered cool shade: round gradients that fade to nothing at the rim. */
  private makeSoftTextures(): void {
    const soft = (key: string, rgb: string, stops: [number, number][]): void => {
      if (this.textures.exists(key)) return;
      const size = 128;
      const tex = this.textures.createCanvas(key, size, size);
      if (!tex) return;
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      for (const [at, alpha] of stops) grad.addColorStop(at, `rgba(${rgb}, ${alpha})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      tex.refresh();
    };
    // The band behind the top bar: white that fades out downward. (Painted here because gradient
    // fills on a Graphics object only draw on WebGL.)
    if (!this.textures.exists(FX_BAND)) {
      const tex = this.textures.createCanvas(FX_BAND, 4, 64);
      if (tex) {
        const ctx = tex.getContext();
        const grad = ctx.createLinearGradient(0, 0, 0, 64);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.94)');
        grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.8)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 4, 64);
        tex.refresh();
      }
    }
    // Lantern amber, strongest in a ring just past the board so it shows on white snow.
    soft(FX_GLOW, '255, 204, 112', [
      [0, 0.75],
      [0.55, 0.6],
      [0.8, 0.22],
      [1, 0],
    ]);
    soft(FX_SHADE, '52, 78, 120', [
      [0, 0.8],
      [0.55, 0.36],
      [1, 0],
    ]);
  }

  /**
   * A signpost: the symbol only. Its word shows on the card after a tap, so the
   * map stays a picture. Every sign sways a little and takes a small hop now
   * and then, so a child can see it is something to tap.
   */
  private addSign(spot: HomeSpot, index: number): void {
    const foot = toScreen(spot.sign);
    const sign = this.add.image(foot.x, foot.y, signKey(spot.id)).setOrigin(0.5, 1).setDepth(foot.y).setName(`sign-${spot.id}`);
    const scale = SIGN_HEIGHT / sign.height;
    sign.setScale(scale);
    // The "you can tap this" cue that does not depend on movement, so it is still there with fewer
    // animations: a soft warm light behind the board and a soft shadow at its foot. Both fade to
    // nothing at the rim, so trees and houses next to a sign show through instead of being
    // covered by a disc. (Plain transparency, no blend modes: it looks the same on every renderer.)
    const glow = this.add
      .image(foot.x, foot.y - SIGN_HEIGHT * 0.62, FX_GLOW)
      .setDisplaySize(sign.displayWidth + 190, SIGN_HEIGHT * 1.7)
      .setAlpha(GLOW_BRIGHT)
      .setDepth(foot.y - 2);
    this.add
      .image(foot.x + 12, foot.y - 2, FX_SHADE)
      .setDisplaySize(sign.displayWidth + 56, 46)
      .setAlpha(0.5)
      .setDepth(foot.y - 1);
    if (!this.calm) this.tweens.add({ targets: glow, alpha: { from: GLOW_BRIGHT, to: GLOW_DIM }, duration: 1500 + index * 110, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const hit = this.add.zone(foot.x, foot.y - SIGN_HEIGHT / 2, Math.max(170, sign.displayWidth + 34), SIGN_HEIGHT + 30).setInteractive({ useHandCursor: true });
    hit.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.card || this.leaving) return;
      this.svc.sound.play(Tones.tap);
      this.tweens.add({ targets: sign, scaleX: { from: scale, to: scale * 1.12 }, scaleY: { from: scale, to: scale * 0.9 }, duration: 90, yoyo: true });
      this.visit(spot);
    });
    if (this.calm) return;
    this.tweens.add({ targets: sign, angle: { from: -2, to: 2 }, duration: 1700 + index * 130, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // One sign after another takes a hop, like a wave going round the map.
    this.time.addEvent({
      delay: SIGN_HOP_EVERY,
      startAt: SIGN_HOP_EVERY - 900 - index * 450,
      loop: true,
      callback: () => {
        if (this.card || this.leaving) return;
        this.tweens.add({ targets: sign, y: foot.y - 14, scaleX: scale * 0.95, scaleY: scale * 1.07, duration: 170, yoyo: true, ease: 'Quad.easeOut' });
      },
    });
  }

  /**
   * The three painted houses are the biggest, warmest things on the map, so a small child taps
   * them first. A tap on a house does the same as a tap on its sign.
   */
  private addHouses(): void {
    for (const house of HOME_HOUSES) {
      const spot = HOME_SPOTS.find((s) => s.id === house.id);
      if (!spot) continue;
      const at = toScreen(house);
      const zone = this.add.zone(at.x, at.y, house.width * HOME_MAP.scale, house.height * HOME_MAP.scale).setInteractive({ useHandCursor: true }).setName(`house-${house.id}`);
      zone.on(Phaser.Input.Events.POINTER_UP, () => {
        if (this.card || this.leaving) return;
        this.svc.sound.play(Tones.tap);
        this.visit(spot);
      });
    }
  }

  /**
   * A soft band of snow light behind the top bar. The map scrolls under the bar, so without it
   * the bar's buttons sit on top of signs and friends; the band also swallows taps there.
   */
  private addTopBand(): void {
    this.add.image(0, 0, FX_BAND).setOrigin(0).setDisplaySize(GAME_WIDTH, TOP_BAND + 40).setScrollFactor(0).setDepth(45_000);
    this.add.zone(GAME_WIDTH / 2, TOP_BAND / 2, GAME_WIDTH, TOP_BAND).setScrollFactor(0).setDepth(45_000).setInteractive();
  }

  /** Walk the trail to a sign (or to its games, for a place played on the map), then ask or greet there. */
  private visit(spot: HomeSpot): void {
    this.walkAlong(spotNode(spot), () => this.ask(spot));
  }

  private walkAlong(to: keyof typeof TRAIL_NODES, done?: () => void): void {
    const token = ++this.walkToken;
    const from = { x: this.hero.x / HOME_MAP.scale, y: this.hero.y / HOME_MAP.scale };
    const points = walkTo(from, to).map(toScreen);
    const step = (i: number): void => {
      if (token !== this.walkToken) return;
      const next: Pt | undefined = points[i];
      if (!next) {
        done?.();
        return;
      }
      this.hero.walkTo(next.x, next.y, () => step(i + 1));
    };
    step(0);
  }

  /**
   * The "go in?" card: the sign's picture, its word, any stars this child has
   * earned there, and two buttons. It waits as long as the child likes; nothing is on a
   * timer, and tapping outside it means stay.
   */
  private ask(spot: HomeSpot): void {
    if (this.card || this.leaving) return;
    const place = spot.placeId ? findPlace(spot.placeId) : undefined;
    const open = place !== undefined && isOpen(place);
    if (!open) {
      this.hero.puppet.play('wave');
      this.say(line('lantern.soon'));
      return;
    }

    // A place played on the map has no card: the guide greets the child where its games stand.
    if (playedAtHome(place.id)) {
      this.hero.puppet.play('wave');
      const hereId = `lantern.here.${spot.id}`;
      this.say(lineGroup('lantern.here.').includes(hereId) ? hereId : line('lantern.here.any'));
      return;
    }

    const asks = lineGroup('lantern.ask.');
    const askId = `lantern.ask.${spot.id}`;
    this.say(asks.includes(askId) ? askId : line('lantern.ask.any'));

    // The card sits on the side away from the guide, and the camera slides the guide into the
    // middle of the open side, so the child still sees who is talking.
    const minScroll = WORLD_SCREEN.x;
    const maxScroll = Math.max(minScroll, WORLD_SCREEN.x + WORLD_SCREEN.width - GAME_WIDTH);
    const placed = placeCard(this.hero.x, this.cameras.main.scrollX, GAME_WIDTH, minScroll, maxScroll);
    this.cameras.main.setFollowOffset(placed.guideX - GAME_WIDTH / 2, 0);
    const cx = placed.cardX;
    const cy = GAME_HEIGHT / 2 + 44;
    const card = this.add.container(0, 0).setDepth(CARD_DEPTH);
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x1d2b3a, 0.28).setOrigin(0).setInteractive();
    shade.on(Phaser.Input.Events.POINTER_UP, () => this.closeCard('stay'));
    const panel = this.add.graphics();
    panel.fillStyle(0x000000, 0.18).fillRoundedRect(cx - CARD_W / 2 - 14, cy - CARD_H / 2 - 4, CARD_W + 28, CARD_H + 28, 50);
    panel.fillStyle(WOOD, 1).fillRoundedRect(cx - CARD_W / 2 - 14, cy - CARD_H / 2 - 14, CARD_W + 28, CARD_H + 28, 50);
    panel.fillStyle(CREAM, 1).fillRoundedRect(cx - CARD_W / 2, cy - CARD_H / 2, CARD_W, CARD_H, 38);
    const block = this.add.zone(cx, cy, CARD_W + 28, CARD_H + 28).setInteractive();
    const picture = this.add.image(cx, cy - 150, signKey(spot.id));
    picture.setScale(236 / picture.height);
    const word = this.add.text(cx, cy - 24, spot.word, { fontFamily: FONT, fontSize: '52px', fontStyle: 'bold', color: INK }).setOrigin(0.5, 0);
    card.add([shade, panel, block, picture, word]);

    // Stars this child has earned there. Only earned ones are drawn: a row of empty marks reads as "disabled".
    const found = Math.min(this.svc.progress.starsIn(place.id), starTotal(place));
    if (found > 0) {
      const stars = this.add.text(cx, cy + 44, '★'.repeat(Math.min(found, 12)), { fontFamily: FONT, fontSize: '30px', color: '#e0a21a' }).setOrigin(0.5, 0);
      card.add(stars);
    }

    const goAt = { x: cx + 62, y: cy + 150 };
    const stayAt = { x: cx - 122, y: cy + 166 };
    const go = this.cardButton(goAt.x, goAt.y, 82, GO_GREEN, 'go', () => this.closeCard('go', place.id));
    card.add(go);
    if (!this.calm) this.tweens.add({ targets: go[0], alpha: { from: 1, to: 0.86 }, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    card.add(this.cardButton(stayAt.x, stayAt.y, 50, STAY_BLUE, 'stay', () => this.closeCard('stay')));

    // The card stays put while the map scrolls. Each child is pinned by hand: Phaser hit-tests a
    // child by its own scroll factor (so unpinned buttons drift away from their pictures), and
    // the container's own "update children" switch skips objects that still hold the default.
    card.setScrollFactor(0);
    for (const child of card.list) (child as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0);
    card.setAlpha(0);
    this.tweens.add({ targets: card, alpha: 1, duration: 160 });
    this.card = card;
    markState('cardGo', `${goAt.x},${goAt.y}`);
    markState('cardStay', `${stayAt.x},${stayAt.y}`);
    markState('cardSide', placed.side);
    markState('card', spot.id);
  }

  /**
   * A round button with a picture and no words: a forward arrow for go, a turn-back arrow for
   * stay (not a cross, which children read as "wrong"). They differ by size, shape and place,
   * not only by color.
   */
  private cardButton(x: number, y: number, r: number, color: number, kind: 'go' | 'stay', action: () => void): Phaser.GameObjects.GameObject[] {
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.18).fillCircle(x, y + 6, r);
    g.fillStyle(color, 1).fillCircle(x, y, r);
    g.lineStyle(6, 0xffffff, 0.95).strokeCircle(x, y, r - 6);
    g.fillStyle(0xffffff, 1);
    if (kind === 'go') {
      g.fillTriangle(x - r * 0.26, y - r * 0.42, x - r * 0.26, y + r * 0.42, x + r * 0.46, y);
    } else {
      // A U-turn: an arc open to the left with an arrowhead on its lower end.
      g.lineStyle(9, 0xffffff, 1);
      g.beginPath();
      g.arc(x + r * 0.04, y, r * 0.34, -Math.PI / 2, Math.PI / 2, false);
      g.strokePath();
      g.lineBetween(x + r * 0.04, y - r * 0.34, x - r * 0.3, y - r * 0.34);
      g.fillTriangle(x - r * 0.42, y + r * 0.34, x + r * 0.06, y + r * 0.08, x + r * 0.06, y + r * 0.6);
    }
    const hit = this.add.zone(x, y, Math.max(2 * r, 112), Math.max(2 * r, 112)).setInteractive({ useHandCursor: true }).setName(`card-${kind}`);
    hit.on(Phaser.Input.Events.POINTER_UP, () => {
      this.svc.sound.play(Tones.tap);
      action();
    });
    return [g, hit];
  }

  private closeCard(answer: 'go' | 'stay', placeId?: string): void {
    const card = this.card;
    if (!card) return;
    this.card = null;
    card.destroy(true);
    this.cameras.main.setFollowOffset(0, 0);
    markState('card', 'none');
    if (answer === 'stay' || !placeId) {
      this.say(line('lantern.stay'));
      return;
    }
    this.rested();
    this.leaving = true;
    this.svc.sound.play(Tones.door);
    this.say(line('lantern.go'));
    this.hero.puppet.play('cheer');
    const cam = this.cameras.main;
    cam.fadeOut(350, 255, 255, 255);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (!this.svc.nav.enterWorld(placeId)) this.leaving = false;
    });
  }

  // Games played on the map itself ------------------------------------------------

  /**
   * A played-on-the-map place's games stand at its `HomePlay.node` (`HOME_PLAYS`)
   * and open over the map: no "go in?" card and no flat screen in between.
   * Stars, stickers and levels are saved under the same place and game as before.
   */
  private addGames(): void {
    markState('homeGame', 'none');
    const at: string[] = [];
    // One parade for the whole map: the last critter found, at whichever place, earns its star.
    const critters = critterSpots(WORLDS);
    const parade = new Peekaboo(this.svc.progress.mode, critters, (id) => this.svc.progress.hasFind(id));
    for (const play of HOME_PLAYS) {
      const world = findWorld(play.placeId);
      if (!world) continue;
      play.games.forEach((g, i) => {
        const spot = allActivities(world).find((a) => a.id === g.activityId);
        if (!spot?.kind) return;
        this.addGame(play, g, spot, i);
        at.push(`${play.placeId}/${spot.id}:${Math.round(toScreen(g.at).x)},${Math.round(toScreen(g.at).y)}`);
      });
      this.addCritters(play, parade, critters);
    }
    markState('homeCritter', this.critters.join(' ') || 'none');
    markState('homeGames', at.join(' '));
    markState('homeEarned', this.earned.join(' '));

    // A finished game reports back; the reward happens here on the map.
    const onDone = (d: ActivityDone): void => {
      const world = findWorld(d.worldId);
      const spot = world && playedAtHome(world.id) ? allActivities(world).find((a) => a.id === d.activityId) : undefined;
      if (world && spot) this.reward(world, spot);
    };
    const onResume = (): void => {
      this.playing = false;
      markState('homeGame', 'none');
      this.tileCol = Number.NaN;
      this.syncTiles();
    };
    this.game.events.on(ACTIVITY_DONE, onDone);
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(ACTIVITY_DONE, onDone);
      this.events.off(Phaser.Scenes.Events.RESUME, onResume);
    });
  }

  /** One game's round picture sign, with its star pinned to the corner (pale until earned). */
  private addGame(play: HomePlay, g: HomePlay['games'][number], spot: ActivitySpot, index: number): void {
    const S = HOME_GAME_SIGN;
    const at = toScreen(g.at);
    const foot = at.y + S.size / 2;
    const scale = S.size / (SPOT_SIGN.r * 2);
    this.add
      .image(at.x + 8, foot, FX_SHADE)
      .setDisplaySize(S.size + 34, 36)
      .setAlpha(0.5)
      .setDepth(foot - 1);
    const sign = this.add.image(at.x, at.y, signTexture(this, gameArt(play.placeId, spot.id) ?? spot.sticker)).setScale(scale).setDepth(foot).setName(`game-${play.placeId}/${spot.id}`);
    const pin = this.add
      .image(at.x + S.pin.dx, at.y + S.pin.dy, emptyStar(this))
      .setScale(S.pin.scale)
      .setDepth(foot + 1)
      .setName(`game-star-${play.placeId}/${spot.id}`);
    const bob = this.calm ? null : this.tweens.add({ targets: [sign, pin], y: '-=8', duration: 1000 + index * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const key = `${play.placeId}/${spot.id}`;
    this.showEarned.set(key, () => {
      bob?.stop();
      sign.setY(at.y);
      pin.setY(at.y + S.pin.dy).setTexture(Tex.Star);
      this.earned.push(key);
      markState('homeEarned', this.earned.join(' '));
    });
    if (this.svc.progress.isDone(play.placeId, spot.id)) this.showEarned.get(key)!();

    const kind = spot.kind!;
    const hit = this.add.zone(at.x, at.y, S.touch, S.touch).setInteractive({ useHandCursor: true }).setName(`game-hit-${key}`);
    hit.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.card || this.leaving || this.playing) return;
      this.svc.sound.play(Tones.tap);
      this.tweens.add({ targets: sign, scaleX: { from: scale, to: scale * 1.12 }, scaleY: { from: scale, to: scale * 0.9 }, duration: 90, yoyo: true });
      // The guide says the game's name on the way over, so the child hears what the picture is.
      const name = gameNameLine(kind);
      if (this.svc.lines.speaking?.id !== name) this.say(name);
      this.walkBeside(play, g.stand, () => this.afterLine(name, () => this.open(play.placeId, spot)));
    });
  }

  /** Walk to a spot among a place's games: straight there from close by, otherwise along the trail to the place first. */
  private walkBeside(play: HomePlay, spot: Pt, done: () => void): void {
    const to = toScreen(spot);
    const last = (): void => {
      const token = this.walkToken;
      this.hero.walkTo(to.x, to.y, () => token === this.walkToken && done());
    };
    if (Phaser.Math.Distance.Between(this.hero.x, this.hero.y, to.x, to.y) < STRAIGHT_WALK) {
      this.walkToken++;
      last();
    } else this.walkAlong(play.node, last);
  }

  /**
   * Run `go` once a line has been heard: a game's first line would cut its
   * name off. Waits for the line to end, at most NAME_HOLD; a tap that sends
   * the guide somewhere else calls it off.
   */
  private afterLine(id: string, go: () => void): void {
    const lines = this.svc.lines;
    if (lines.speaking?.id !== id) return go();
    const token = this.walkToken;
    let over = false;
    const done = (): void => {
      if (over) return;
      over = true;
      off();
      timer.remove();
      // On the scene's own clock, which stops while the map is paused: a name cut off by the picture
      // map, the sticker book or the grown-up gate must not open the game underneath them. It opens
      // when they close, unless the child picked somewhere else to go (a new walk, a new token).
      this.time.delayedCall(0, () => {
        if (token === this.walkToken && !this.card && !this.leaving && !this.playing) go();
      });
    };
    const off = lines.onSpeak((spoken, speaking) => {
      if (!speaking && spoken.id === id) done();
    });
    const timer = this.time.delayedCall(NAME_HOLD, done);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  }

  /** The game's panel opens over the map, which waits under it until the panel closes. */
  private open(placeId: string, spot: ActivitySpot): void {
    if (!spot.kind || this.playing) return;
    this.rested(); // the map stops under the game before the guide has stood still long enough
    this.playing = true;
    this.dragging = false;
    markState('homeGame', `${placeId}/${spot.id}`);
    const launch: ActivityLaunch = { worldId: placeId, activityId: spot.id, kind: spot.kind, from: SceneKey.Hub, noCloud: true };
    this.scene.launch(SceneKey.Activity, launch);
    this.scene.pause();
  }

  /** A game on the map is finished: a new star (with its sticker), or the place's "again" line if it was already earned. */
  private reward(world: WorldDef, spot: ActivitySpot): void {
    const { progress } = this.svc;
    if (!progress.complete(world.id, spot.id)) {
      this.say(world.againLine);
      return;
    }
    this.svc.sound.play(Tones.sparkle);
    this.showEarned.get(`${world.id}/${spot.id}`)?.();
    const pin = this.children.getByName(`game-star-${world.id}/${spot.id}`) as Phaser.GameObjects.Image | null;
    if (pin) {
      // A copy of the star lifts off the sign and flies up to the star counter (which stays put while the map scrolls).
      const cam = this.cameras.main;
      const flyer = this.add
        .image(pin.x - cam.scrollX, pin.y - cam.scrollY, Tex.Star)
        .setScale(pin.scale)
        .setScrollFactor(0)
        .setDepth(CARD_DEPTH);
      this.tweens.add({ targets: flyer, x: HUD.stars.x, y: HUD.stars.y, scale: 0.4, duration: 700, ease: 'Cubic.easeIn', onComplete: () => flyer.destroy() });
    }
    this.hero.puppet.play('cheer');
    const allDone = allActivities(world).every((a) => progress.isDone(world.id, a.id));
    this.say(allDone ? world.allDoneLine : world.starLine);
  }

  /**
   * The place's shy critters (peek-a-boo) peek out on the map too, one for each
   * of its flat screens, since those are not visited in this look. Tapping one
   * puts it in the parade.
   */
  private addCritters(play: HomePlay, parade: Peekaboo, all: readonly CritterSpot[]): void {
    all.filter((s) => s.worldId === play.placeId).forEach((c, i) => {
      const spot = play.critters[i];
      if (spot && !parade.isFound(c.id)) this.addCritter(play, parade, c, spot, critterStop(play, i));
    });
  }

  private addCritter(play: HomePlay, parade: Peekaboo, c: CritterSpot, spot: Pt, stop: Pt): void {
    const { progress } = this.svc;
    const at = toScreen(spot);
    const img = this.add.image(at.x, at.y, `critter-${c.art}`).setDepth(at.y).setName(c.id);
    img.setScale(Math.min(HOME_GAME_SIGN.critter / img.width, HOME_GAME_SIGN.critter / img.height));
    if (!this.calm) this.tweens.add({ targets: img, y: at.y - 12, duration: 500, hold: 900, repeatDelay: 1600, yoyo: true, repeat: -1, ease: 'Back.easeOut' });
    const mark = `${c.id}:${Math.round(at.x)},${Math.round(at.y)}`;
    this.critters.push(mark);
    const hit = this.add.zone(at.x, at.y, HOME_GAME_SIGN.critterTouch, HOME_GAME_SIGN.critterTouch).setInteractive({ useHandCursor: true });
    hit.on(Phaser.Input.Events.POINTER_UP, () => {
      if (this.card || this.leaving || this.playing || !hit.input?.enabled) return;
      this.svc.sound.play(Tones.tap);
      // The guide comes over to where the critter can be seen, and then it is found.
      this.walkBeside(play, stop, () => {
        if (parade.find(c.id).verdict !== 'right') return;
        hit.disableInteractive();
        progress.addFind(c.id);
        this.critters = this.critters.filter((m) => m !== mark);
        markState('homeCritter', this.critters.join(' ') || 'none');
        this.svc.sound.play(Tones.sparkle);
        this.tweens.killTweensOf(img);
        // Into the sticker book (which stays put while the map scrolls).
        const cam = this.cameras.main;
        img.setPosition(img.x - cam.scrollX, img.y - cam.scrollY).setScrollFactor(0).setDepth(CARD_DEPTH);
        this.tweens.chain({
          targets: img,
          tweens: [
            { y: img.y - 60, duration: 220, ease: 'Quad.easeOut' },
            { x: HUD.book.x, y: HUD.book.y, scale: img.scale * 0.3, duration: 650, ease: 'Cubic.easeIn' },
          ],
          onComplete: () => img.destroy(),
        });
        const star = parade.done && progress.complete(HUB_ID, PEEKABOO_ID);
        if (star) this.hero.puppet.play('cheer');
        this.say(star ? line('finds.peekaboo.star') : line('finds.peekaboo.found'));
      });
    });
  }

  private addSnow(): void {
    this.flakes = [];
    this.snow = null;
    this.markedSnow = '';
    markState('snowfall', 'none');
    if (this.calm) return;
    this.snow = this.add.graphics().setDepth(40_000).setScrollFactor(0);
    for (let i = 0; i < 70; i++) this.flakes.push(this.newFlake(Math.random() * GAME_HEIGHT));
  }

  private newFlake(y = -10): Flake {
    return { x: Math.random() * GAME_WIDTH, y, r: 1.5 + Math.random() * 3, v: 24 + Math.random() * 40, sway: Math.random() * Math.PI * 2 };
  }

  private tickSnow(dt: number): void {
    if (!this.snow) return;
    this.snow.clear();
    // Snow falls over the snow only: each flake shows as strongly as the ground under it is snowy,
    // so walking onto the sand or the meadow the snowfall thins out and stops.
    const cam = this.cameras.main;
    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i]!;
      f.y += f.v * dt;
      f.sway += dt;
      if (f.y > GAME_HEIGHT + 10) this.flakes[i] = this.newFlake();
      const x = f.x + Math.sin(f.sway) * 12;
      const fall = snowfallAt({ x: (cam.scrollX + x) / HOME_MAP.scale, y: (cam.scrollY + f.y) / HOME_MAP.scale });
      if (fall < 0.05) continue;
      this.snow.fillStyle(0xffffff, 0.85 * fall);
      this.snow.fillCircle(x, f.y, f.r);
    }
    // For the tests: how strongly it snows in the middle of the screen, in tenths.
    const mid = snowfallAt({ x: (cam.scrollX + GAME_WIDTH / 2) / HOME_MAP.scale, y: (cam.scrollY + GAME_HEIGHT / 2) / HOME_MAP.scale });
    const tenths = String(Math.round(mid * 10));
    if (tenths !== this.markedSnow) markState('snowfall', (this.markedSnow = tenths));
  }
}
