import Phaser from 'phaser';
import { line } from '../content';
import { zoneLabel } from '../core/areaLock';
import { gameCard } from '../core/gameList';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { paintGuide, guideScale } from './lantern/guidePortrait';
import { allActivities, findWorld, SceneKey, zonesOf, type WorldDef } from '../core/worlds';
import { GEO } from '../core/geography';
import { findPlace, isOpen, MAP, mapSpot, PLACES, starTotal, type PlaceDef } from '../core/places';
import { Palette, PaletteHex } from '../core/palette';
import { LANTERN_ASSET_ROOT, SIGN_BOARD, signKey } from '../core/lantern/assets';
import { HOME_MAP, playedAtHome, spotForPlace, type Pt } from '../core/lantern/homeMap';
import { paintedPlace, type PaintedPlace } from '../core/lantern/places';
import { blockTiles, findTile, LAUNCH_BLOCK, type WorldTile } from '../core/lantern/worldMap';
import { Tones } from '../core/sound';
import { markState, services } from '../services';
import { Tex } from './textures';
import { addPlacePicture } from './placePicture';

/** Scenes the map opens over; they pause while it is open. */
const WALK_SCENES = [SceneKey.Hub, SceneKey.World, SceneKey.Activity] as const;

interface MapHub extends Phaser.Scene {
  goToPlace(id: string): void;
  currentMapPt?: () => Pt;
  hopToMapPoint?: (mapPt: Pt) => void;
  openHomeActivity?: (placeId: string, activityId: string) => boolean;
}

/** Total pixel span of the 3x3 launch world (`col -1..1`, `row -1..1`). */
const WORLD_ORIGIN_X = -HOME_MAP.image.width;
const WORLD_ORIGIN_Y = -HOME_MAP.image.height;
const WORLD_SPAN_W = HOME_MAP.image.width * 3;
const WORLD_SPAN_H = HOME_MAP.image.height * 3;

/** Dress-up House pin on the sunny southeast farm tile (only shown on the painted lantern map). */
const HOUSE_PIN = { x: 975, y: 585, r: 32 } as const;

/** Dotted trail connectors drawn gently over the world map between neighbouring hubs. */
const TRAIL_LINKS: ReadonlyArray<readonly [string, string]> = [
  ['woods', 'hanukkah'],
  ['hanukkah', 'christmas'],
  ['hanukkah', 'kwanzaa'],
  ['christmas', 'writing'],
  ['writing', 'calm'],
  ['writing', 'letters'],
  ['christmas', 'numbers'],
  ['numbers', 'maker'],
  ['kwanzaa', 'maker'],
  ['kwanzaa', 'shore'],
];

/** Bottom quick-hop rooms into Clarabel's Reading, Phonics, Letter Blocks & Word games. */
const READING_QUICK_HOPS = [
  { zoneId: 'main', label: 'Reading Cabin', color: Palette.berry, icon: 'book' },
  { zoneId: 'sprout-patch', label: 'Sprout Patch', color: Palette.coral, icon: 'abc' },
  { zoneId: 'block-bridge', label: 'Block Bridge', color: Palette.gold, icon: 'blocks' },
  { zoneId: 'picture-pond', label: 'Picture Pond', color: Palette.skyHigh, icon: 'phonics' },
  { zoneId: 'word-tree', label: 'Word Tree', color: Palette.leaf, icon: 'book' },
] as const;

/** Project a home painting pixel (`Pt`) into `MAP.world` screen coordinates. */
function paintingToMap(pt: Pt): Pt {
  const { x, y, width, height } = MAP.world;
  return {
    x: x + ((pt.x - WORLD_ORIGIN_X) / WORLD_SPAN_W) * width,
    y: y + ((pt.y - WORLD_ORIGIN_Y) / WORLD_SPAN_H) * height,
  };
}

/** Project a tap inside `MAP.world` back into home painting pixels (`Pt`). */
function mapToPainting(pt: Pt): Pt {
  const { x, y, width, height } = MAP.world;
  return {
    x: ((pt.x - x) / width) * WORLD_SPAN_W + WORLD_ORIGIN_X,
    y: ((pt.y - y) / height) * WORLD_SPAN_H + WORLD_ORIGIN_Y,
  };
}

/** Friendly names for each world's first (`main`) room in the mini interior peek. */
const MAIN_ROOM_NAMES: Readonly<Record<string, string>> = {
  letters: 'Reading Cabin',
  writing: 'Big Letters Cabin',
  numbers: 'Tide Pools Hut',
  woods: 'Leafy Trail',
  shore: 'Shell Shore',
  maker: 'Maker Barn',
  calm: 'Crayon Hill Art Room',
  christmas: 'Christmas Living Room',
  hanukkah: 'Hanukkah Dining Room',
  kwanzaa: 'Kwanzaa Family Room',
  house: 'Dress-Up House',
};

/** Compact world tab labels so all places fit cleanly on one row. */
const WORLD_TAB_LABELS: Readonly<Record<string, string>> = {
  letters: 'Letters',
  writing: 'Writing',
  numbers: 'Counting',
  woods: 'Woods',
  shore: 'Shore',
  maker: 'Maker',
  calm: 'Clouds',
  christmas: 'Christmas',
  hanukkah: 'Hanukkah',
  kwanzaa: 'Kwanzaa',
  house: 'House',
};

/** Outdoor home-map worlds use their painted world tile as their mini interior backdrop. */
const OUTDOOR_PREVIEW_TILE: Readonly<Record<string, readonly [number, number]>> = {
  maker: [0, 1],
  shore: [1, 0],
};

function roomTitle(worldId: string, zoneId: string): string {
  if (zoneId === 'main') return MAIN_ROOM_NAMES[worldId] ?? 'Main Room';
  return zoneLabel(zoneId);
}

/**
 * The interactive World Map (HUD map button): shows the real painted 3x3 Ramble
 * Hollow world inside a wooden storybook frame with every place pinned directly
 * to its landmark, a live "You Are Here" walker portrait, tap-anywhere hopping,
 * a quick-hop ribbon for the Reading & Phonics rooms, and a live Mini Interior
 * Peek on every place so you can see inside each room and jump straight to any
 * room or game.
 */
export class MapScene extends Phaser.Scene {
  private paused: string[] = [];
  /** What the finger went down on (see `onTap`). */
  private pressed?: Phaser.GameObjects.GameObject;
  private downPt?: Pt;
  private readonly loadedMapTiles = new Map<string, WorldTile>();
  private roomsPanel?: Phaser.GameObjects.Container;
  private roomsPanelCleanups: Array<() => void> = [];
  private breakdownZoneId = 'main';
  private closeBtn?: Phaser.GameObjects.Image;
  private closeFrame?: Phaser.GameObjects.Graphics;

  constructor() {
    super(SceneKey.Map);
  }

  create(): void {
    const { lines, nav, sound } = services(this);
    paintGuide(this);
    this.paused = WALK_SCENES.filter((key) => this.scene.isActive(key));
    for (const key of this.paused) this.scene.pause(key);

    // Dim the scene behind and catch taps outside the frame to close.
    this.pressed = undefined;
    this.downPt = undefined;
    const letGo = (): void => {
      this.pressed = undefined;
      this.downPt = undefined;
    };
    this.input.on(Phaser.Input.Events.POINTER_UP, letGo);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, letGo);
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.ink, 0.5).setOrigin(0).setInteractive();
    this.onTap(shade, () => this.close());

    // Wooden storybook frame.
    const { x, y, width, height } = MAP.page;
    const left = x - width / 2;
    const top = y - height / 2;
    const frame = this.add.graphics();
    frame.fillStyle(0x3a2415, 0.32).fillRoundedRect(left - 10, top - 6, width + 24, height + 26, 42);
    frame.fillStyle(Palette.wood, 1).fillRoundedRect(left - 14, top - 14, width + 28, height + 28, 40);
    frame.lineStyle(4, Palette.ink, 0.55).strokeRoundedRect(left - 14, top - 14, width + 28, height + 28, 40);
    frame.fillStyle(Palette.cream, 1).fillRoundedRect(left, top, width, height, 30);
    // Swallow taps on the wooden/cream border so they do not accidentally dismiss the map.
    this.add.zone(x, y, width, height).setInteractive();

    const painted = this.textures.exists(HOME_MAP.texture);
    this.drawWorldCanvas(painted);

    // Tap-anywhere open painted terrain to fast-hop right there (when on the home map).
    const inHub = nav.place.scene === SceneKey.Hub;
    if (painted && inHub) {
      const worldZone = this.add
        .zone(MAP.world.x + MAP.world.width / 2, MAP.world.y + MAP.world.height / 2, MAP.world.width, MAP.world.height)
        .setName('map-world-tap')
        .setInteractive({ useHandCursor: true });
      this.onTap(worldZone, (pointer) => {
        if (this.downPt && Phaser.Math.Distance.Between(this.downPt.x, this.downPt.y, pointer.x, pointer.y) > 28) return;
        sound.play(Tones.tap);
        this.hopToPoint(mapToPainting({ x: pointer.x, y: pointer.y }));
      });
    }

    this.drawTrailConnectors(painted);
    this.drawCompassRose();

    // Place pins anchored to their geographic landmarks.
    const here = nav.place;
    const hereId = here.scene === SceneKey.World ? here.worldId : null;
    for (const place of PLACES) this.addPlace(place, place.id === hereId);

    // Extra Dress-up House pin in the sunny southeast farm corner (painted lantern map).
    if (painted) this.addHousePin();

    // Live bouncing "You Are Here" guide portrait when standing on the home map.
    if (painted && inHub) this.addGuideMarker();

    // Bottom Quick-Hop ribbon for Clarabel's Reading & Phonics rooms.
    this.addQuickHopBar();

    // World Globe button (GeographyScene + 8 procedural country villages): hidden from kids until painted;
    // pass `?globe=1` to inspect or test the cultural towns directly.
    const showGlobe = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('globe') === '1';
    if (showGlobe) {
      const gx = GEO.open.x;
      const gy = GEO.open.y;
      const gr = GEO.open.r;
      const globeHalo = this.add.graphics();
      globeHalo.fillStyle(Palette.cream, 0.92).fillCircle(gx, gy, gr + 6);
      const globe = this.add
        .circle(gx, gy, gr, Palette.skyHigh)
        .setStrokeStyle(4, Palette.ink)
        .setName('map-world')
        .setInteractive({ useHandCursor: true });
      const globeArt = this.add.graphics().setName('map-world-land');
      globeArt.fillStyle(Palette.grass, 1);
      globeArt.fillEllipse(gx - 11, gy - 8, 18, 22);
      globeArt.fillEllipse(gx + 11, gy - 6, 20, 16);
      globeArt.fillEllipse(gx + 6, gy + 12, 16, 14);
      globeArt.fillEllipse(gx - 8, gy + 12, 12, 10);
      globeArt.lineStyle(2, Palette.ink, 0.45);
      globeArt.lineBetween(gx - gr + 4, gy, gx + gr - 4, gy);
      globeArt.strokeEllipse(gx, gy, gr * 0.95, gr * 1.9);
      this.onTap(globe, () => {
        if (this.scene.isActive(SceneKey.Geo)) return;
        this.scene.launch(SceneKey.Geo);
        this.scene.bringToTop(SceneKey.Ui);
      });
    }

    // 1-tap Adaptive Learning Trail pill in top-left of map frame (clear of all MAP_SPOTS).
    const { areaLock, openTrail } = services(this);
    if (openTrail && !areaLock.locked) {
      const trailX = 400;
      const trailY = 190;
      const trailW = 212;
      const trailH = 48;
      const trailBg = this.add.graphics();
      trailBg.fillStyle(Palette.ink, 0.2).fillRoundedRect(trailX - trailW / 2, trailY - trailH / 2 + 3, trailW, trailH, 24);
      trailBg.fillStyle(Palette.gold, 0.98).fillRoundedRect(trailX - trailW / 2, trailY - trailH / 2, trailW, trailH, 24);
      trailBg.lineStyle(3.5, Palette.wood, 0.95).strokeRoundedRect(trailX - trailW / 2, trailY - trailH / 2, trailW, trailH, 24);
      this.add
        .text(trailX, trailY, '🏮 Learning Trail', {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '19px',
          fontStyle: 'bold',
          color: PaletteHex.ink,
        })
        .setOrigin(0.5);
      const trailHit = this.add
        .zone(trailX, trailY, trailW, 112)
        .setName('map-trail-btn')
        .setInteractive({ useHandCursor: true });
      this.onTap(trailHit, () => {
        sound.play(Tones.tap);
        this.close();
        openTrail();
      });
    }

    // Room-by-Room Breakdown toggle pill in top-right (clear of MAP_SPOTS and close button).
    const roomsBtnX = 932;
    const roomsBtnY = 134;
    const roomsBtnW = 148;
    const roomsBtnH = 48;
    const roomsBg = this.add.graphics();
    roomsBg.fillStyle(Palette.ink, 0.2).fillRoundedRect(roomsBtnX - roomsBtnW / 2, roomsBtnY - roomsBtnH / 2 + 3, roomsBtnW, roomsBtnH, 24);
    roomsBg.fillStyle(Palette.cream, 0.98).fillRoundedRect(roomsBtnX - roomsBtnW / 2, roomsBtnY - roomsBtnH / 2, roomsBtnW, roomsBtnH, 24);
    roomsBg.lineStyle(3.5, Palette.berry, 0.95).strokeRoundedRect(roomsBtnX - roomsBtnW / 2, roomsBtnY - roomsBtnH / 2, roomsBtnW, roomsBtnH, 24);
    this.add
      .text(roomsBtnX, roomsBtnY, 'Rooms ▾', {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '19px',
        fontStyle: 'bold',
        color: PaletteHex.ink,
      })
      .setOrigin(0.5);
    const roomsHit = this.add
      .zone(roomsBtnX, roomsBtnY, roomsBtnW, roomsBtnH)
      .setName('map-rooms-btn')
      .setInteractive({ useHandCursor: true });
    this.onTap(roomsHit, () => {
      sound.play(Tones.tap);
      const curWorld = hereId ?? 'letters';
      const curZone =
        here.scene === SceneKey.World
          ? (zonesOf(findWorld(here.worldId)!)[here.zone]?.id ?? 'main')
          : 'main';
      this.openRoomsBreakdown(curWorld, curZone);
    });

    // Close button in top-right corner (`1066, 188` = `SPOTS.mapClose`).
    const closeX = 1066;
    const closeY = 188;
    this.closeFrame = this.add.graphics().setDepth(200);
    this.closeFrame.fillStyle(Palette.cream, 0.98).fillCircle(closeX, closeY, 58);
    this.closeFrame.lineStyle(4, Palette.wood, 0.85).strokeCircle(closeX, closeY, 58);
    this.closeBtn = this.add
      .image(closeX, closeY, Tex.Close)
      .setDisplaySize(112, 112)
      .setDepth(201)
      .setName('map-close')
      .setInteractive({ useHandCursor: true });
    this.onTap(this.closeBtn, () => this.close());

    lines.say(line('guide.map.open'));
    markState('map', '1');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.closeRoomsBreakdown();
      this.loadedMapTiles.clear();
      markState('map', '0');
    });
  }

  /** Render the 3x3 painted Ramble Hollow map (or an illustrated storybook fallback in classic look). */
  private drawWorldCanvas(painted: boolean): void {
    const { x, y, width, height } = MAP.world;
    const bg = this.add.graphics();
    bg.fillStyle(painted ? 0xdbe6d5 : Palette.grassLight, 1).fillRoundedRect(x, y, width, height, 22);

    if (painted) {
      const worldGroup = this.add.container(0, 0).setName('map-painted-world');
      const maskShape = this.make.graphics({}, false).fillStyle(0xffffff).fillRoundedRect(x, y, width, height, 22);
      worldGroup.setMask(maskShape.createGeometryMask());
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => maskShape.destroy());

      const tileW = width / 3;
      const tileH = height / 3;
      const placeTile = (tile: WorldTile, fadeIn: boolean): void => {
        if (!this.textures.exists(tile.texture)) return;
        const tx = x + (tile.col + 1) * tileW;
        const ty = y + (tile.row + 1) * tileH;
        const img = this.add
          .image(tx, ty, tile.texture)
          .setOrigin(0, 0)
          .setDisplaySize(tileW + 0.6, tileH + 0.6);
        worldGroup.add(img);
        if (fadeIn) {
          img.setAlpha(0);
          this.tweens.add({ targets: img, alpha: 1, duration: 180, ease: 'Sine.easeOut' });
        }
      };

      let queued = false;
      this.loadedMapTiles.clear();
      for (const tile of blockTiles(LAUNCH_BLOCK)) {
        if (this.textures.exists(tile.texture)) {
          placeTile(tile, false);
        } else {
          this.loadedMapTiles.set(tile.texture, tile);
          this.load.image(tile.texture, LANTERN_ASSET_ROOT + tile.file);
          queued = true;
        }
      }
      if (queued) {
        const onFile = (key: string): void => {
          const tile = this.loadedMapTiles.get(key);
          if (!tile) return;
          this.loadedMapTiles.delete(key);
          placeTile(tile, true);
        };
        this.load.on(Phaser.Loader.Events.FILE_COMPLETE, onFile);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
          this.load.off(Phaser.Loader.Events.FILE_COMPLETE, onFile);
        });
        this.load.start();
      }
    } else {
      // Illustrated biome backdrop for the classic look (`?look=classic`), clipped to MAP.world.
      const art = this.add.graphics();
      const maskShape = this.make.graphics({}, false).fillStyle(0xffffff).fillRoundedRect(x, y, width, height, 22);
      art.setMask(maskShape.createGeometryMask());
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => maskShape.destroy());
      // Snowy winter northern uplands
      art.fillStyle(Palette.snow, 1).fillRoundedRect(x, y, width, height * 0.56, { tl: 22, tr: 22, bl: 0, br: 0 });
      // Rolling green southern meadow
      art.fillStyle(Palette.grassLight, 1).fillRoundedRect(x, y + height * 0.48, width, height * 0.52, { tl: 0, tr: 0, bl: 22, br: 22 });
      art.fillStyle(Palette.snow, 1).fillEllipse(x + width * 0.35, y + height * 0.48, width * 0.55, 110);
      art.fillStyle(Palette.grassLight, 1).fillEllipse(x + width * 0.68, y + height * 0.55, width * 0.48, 95);
      // Sunny sandy eastern cove & turquoise water
      art.fillStyle(0xf2d9a0, 1).fillEllipse(x + width - 90, y + height * 0.47, 250, 290);
      art.fillStyle(Palette.skyHigh, 0.72).fillRoundedRect(x + width - 68, y + 60, 68, height - 130, { tl: 36, tr: 0, bl: 36, br: 0 });
    }

    // Crisp wooden inner rim framing the world canvas.
    const rim = this.add.graphics();
    rim.lineStyle(4, Palette.wood, 0.75).strokeRoundedRect(x, y, width, height, 22);
  }

  /** Subtle golden dotted walking trails connecting neighbouring landmarks. */
  private drawTrailConnectors(painted: boolean): void {
    const g = this.add.graphics();
    const dotColor = painted ? 0xfff5d6 : Palette.wood;
    const dotAlpha = painted ? 0.78 : 0.45;
    const shadowAlpha = painted ? 0.35 : 0;
    const links: Array<readonly [Pt, Pt]> = TRAIL_LINKS.map(([a, b]) => [mapSpot(a), mapSpot(b)]);
    if (painted) links.push([mapSpot('maker'), { x: HOUSE_PIN.x, y: HOUSE_PIN.y }]);

    for (const [a, b] of links) {
      const dist = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
      const steps = Math.max(2, Math.floor(dist / 20));
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        if (shadowAlpha > 0) g.fillStyle(Palette.ink, shadowAlpha).fillCircle(px, py + 1.5, 4);
        g.fillStyle(dotColor, dotAlpha).fillCircle(px, py, 3.2);
      }
    }
  }

  /** Small storybook compass rose tucked into the bottom-left corner of the map. */
  private drawCompassRose(): void {
    const cx = MAP.world.x + 42;
    const cy = MAP.world.y + MAP.world.height - 40;
    const g = this.add.graphics();
    g.fillStyle(Palette.cream, 0.9).fillCircle(cx, cy, 24);
    g.lineStyle(2.5, Palette.wood, 0.85).strokeCircle(cx, cy, 24);
    // North pointer (berry) and South pointer (wood)
    g.fillStyle(Palette.berry, 1).fillTriangle(cx, cy - 17, cx - 5, cy, cx + 5, cy);
    g.fillStyle(Palette.wood, 0.85).fillTriangle(cx, cy + 17, cx - 5, cy, cx + 5, cy);
    g.fillStyle(Palette.gold, 1).fillCircle(cx, cy, 3.5);
    this.add
      .text(cx, cy - 30, 'N', {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: PaletteHex.ink,
      })
      .setOrigin(0.5);
  }

  /**
   * The place's own picture on a white disc inside its colored ring, so the
   * ten places can be told apart. In the lantern look it is the board of the
   * place's signpost; otherwise a sticker of the place, or a numeral.
   */
  private addPicture(place: PlaceDef, at: { x: number; y: number }): void {
    const inner = MAP.radius - MAP.pictureInset;
    const spot = spotForPlace(place.id);
    const sign = spot ? signKey(spot.id) : '';
    if (sign && this.textures.exists(sign)) {
      this.add.circle(at.x, at.y, inner, Palette.white).setName(`map-picture-${place.id}`);
      const img = this.add.image(at.x, at.y, sign).setOrigin(0.5, SIGN_BOARD / 2);
      img.setScale((inner * 2.1) / img.width);
      const clip = this.make.graphics({}, false).fillStyle(0xffffff).fillCircle(at.x, at.y, inner);
      img.setMask(clip.createGeometryMask());
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => clip.destroy());
      markState('mapPictures', 'signs');
      return;
    }
    markState('mapPictures', 'stickers');
    addPlacePicture(this, place, at, inner)[0].setName(`map-picture-${place.id}`);
  }

  private addPlace(place: PlaceDef, here: boolean): void {
    const { progress, sound } = services(this);
    const at = mapSpot(place.id);
    const open = isOpen(place);

    // Soft drop shadow + crisp white halo so pins pop clearly over painted terrain.
    const backing = this.add.graphics();
    backing.fillStyle(Palette.ink, 0.28).fillEllipse(at.x, at.y + MAP.radius + 3, MAP.radius * 1.45, 16);
    backing.fillStyle(Palette.cream, 0.95).fillCircle(at.x, at.y, MAP.radius + 4);

    const disc = this.add
      .circle(at.x, at.y, MAP.radius, place.color, open ? 1 : 0.55)
      .setStrokeStyle(4.5, Palette.ink)
      .setName(`map-${place.id}`)
      .setInteractive({ useHandCursor: true });
    if (open) this.addPicture(place, at);
    else this.add.image(at.x, at.y + 6, Tex.DoorClosed).setScale(0.32).setAlpha(0.8);

    if (here) {
      const marker = this.add
        .image(at.x + MAP.radius - 4, at.y - MAP.radius + 2, Tex.Guide)
        .setScale(0.34 * guideScale(this))
        .setName('map-guide-here');
      this.tweens.add({ targets: marker, y: marker.y - 6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    // Compact golden progress arc + single star counter pill.
    const total = starTotal(place);
    const found = Math.min(progress.starsIn(place.id), total);
    if (total > 0) {
      if (found > 0) {
        const ring = this.add.graphics().setName(`map-progress-${place.id}`);
        const frac = found / total;
        ring.lineStyle(6, Palette.gold, 1);
        ring.beginPath();
        ring.arc(at.x, at.y, MAP.radius + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac, false);
        ring.strokePath();
      }
      const badgeY = at.y + MAP.radius + 16;
      const doneAll = found >= total;
      const pill = this.add.graphics().setName(`map-stars-pill-${place.id}`);
      const pillW = doneAll ? 76 : 70;
      const pillH = 24;
      pill.fillStyle(doneAll ? Palette.gold : Palette.cream, 0.97).fillRoundedRect(at.x - pillW / 2, badgeY - pillH / 2, pillW, pillH, 12);
      pill.lineStyle(2, Palette.ink, 0.85).strokeRoundedRect(at.x - pillW / 2, badgeY - pillH / 2, pillW, pillH, 12);
      this.add
        .text(at.x, badgeY, `★ ${found}/${total}`, {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '14px',
          fontStyle: 'bold',
          color: PaletteHex.ink,
        })
        .setOrigin(0.5)
        .setName(`map-stars-${place.id}`);
    }

    this.onTap(disc, () => {
      sound.play(Tones.tap);
      if (open) this.openRoomsBreakdown(place.id);
      else this.go(place.id);
    });
  }

  /** Cozy Dress-up House pin on the southeast sunny farm tile. */
  private addHousePin(): void {
    const { sound } = services(this);
    const { x, y, r } = HOUSE_PIN;
    const backing = this.add.graphics();
    backing.fillStyle(Palette.ink, 0.25).fillEllipse(x, y + r + 2, r * 1.4, 12);
    backing.fillStyle(Palette.cream, 0.95).fillCircle(x, y, r + 3);
    const disc = this.add
      .circle(x, y, r, Palette.wood)
      .setStrokeStyle(4, Palette.ink)
      .setName('map-house')
      .setInteractive({ useHandCursor: true });
    const inner = r - 6;
    const sign = signKey('house');
    if (this.textures.exists(sign)) {
      this.add.circle(x, y, inner, Palette.white);
      const img = this.add.image(x, y, sign).setOrigin(0.5, SIGN_BOARD / 2);
      img.setScale((inner * 2.1) / img.width);
      const clip = this.make.graphics({}, false).fillStyle(0xffffff).fillCircle(x, y, inner);
      img.setMask(clip.createGeometryMask());
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => clip.destroy());
    } else {
      const icon = this.add.graphics();
      icon.fillStyle(Palette.cream, 1).fillRect(x - 10, y - 2, 20, 14);
      icon.fillStyle(Palette.berry, 1).fillTriangle(x, y - 15, x - 14, y - 2, x + 14, y - 2);
    }
    this.onTap(disc, () => {
      sound.play(Tones.tap);
      this.openRoomsBreakdown('house');
    });
  }

  /** Live bouncing guide portrait showing where the player currently stands in Ramble Hollow. */
  private addGuideMarker(): void {
    const hub = this.scene.get(SceneKey.Hub) as MapHub | undefined;
    const pt = hub?.currentMapPt?.();
    if (!pt) return;
    const raw = paintingToMap(pt);
    const pad = 26;
    const mx = Phaser.Math.Clamp(raw.x, MAP.world.x + pad, MAP.world.x + MAP.world.width - pad);
    const my = Phaser.Math.Clamp(raw.y, MAP.world.y + pad, MAP.world.y + MAP.world.height - pad);

    const pulse = this.add.circle(mx, my, 24, Palette.gold, 0.35).setStrokeStyle(3, Palette.gold);
    this.tweens.add({ targets: pulse, scale: 1.32, alpha: 0.12, duration: 950, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const guide = this.add
      .image(mx, my - 4, Tex.Guide)
      .setScale(0.36 * guideScale(this))
      .setName('map-guide-here');
    this.tweens.add({ targets: guide, y: my - 11, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** Bottom ribbon for 1-tap hops directly into Clarabel's Reading, Phonics, Letter Blocks & Word Tree rooms. */
  private addQuickHopBar(): void {
    const { sound } = services(this);
    const barY = MAP.quickBarY;
    const count = READING_QUICK_HOPS.length;
    const gap = 18;
    const totalW = MAP.world.width;
    const btnW = (totalW - gap * (count - 1)) / count;
    const btnH = 54;
    const startX = MAP.world.x + btnW / 2;

    READING_QUICK_HOPS.forEach((item, idx) => {
      const cx = startX + idx * (btnW + gap);
      const pill = this.add.graphics();
      pill.fillStyle(Palette.ink, 0.14).fillRoundedRect(cx - btnW / 2, barY - btnH / 2 + 3, btnW, btnH, 27);
      pill.fillStyle(Palette.white, 0.98).fillRoundedRect(cx - btnW / 2, barY - btnH / 2, btnW, btnH, 27);
      pill.lineStyle(3.5, item.color, 1).strokeRoundedRect(cx - btnW / 2, barY - btnH / 2, btnW, btnH, 27);

      // Left colored icon disc inside the pill.
      const iconX = cx - btnW / 2 + 28;
      pill.fillStyle(item.color, 1).fillCircle(iconX, barY, 18);
      this.drawQuickIcon(item.icon, iconX, barY);

      this.add
        .text(cx + 16, barY, item.label, {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '18px',
          fontStyle: 'bold',
          color: PaletteHex.ink,
        })
        .setOrigin(0.5);

      const hit = this.add
        .zone(cx, barY, btnW, btnH)
        .setName(`map-quick-${item.zoneId}`)
        .setInteractive({ useHandCursor: true });
      this.onTap(hit, () => {
        sound.play(Tones.tap);
        this.openRoomsBreakdown('letters', item.zoneId);
      });
    });
  }

  /**
   * Open (or re-render) the in-map Mini Interior Peek & Room-by-Room Breakdown
   * inside the wooden map frame so kids/grown-ups can peek inside any place's
   * real painted rooms, click pins right inside the mini room or pick any game
   * card below to jump straight into a game, enter the room, or walk there.
   */
  private openRoomsBreakdown(worldId: string, zoneId?: string): void {
    const { nav, progress, sound } = services(this);
    const world: WorldDef | undefined = findWorld(worldId) ?? findWorld('letters');
    if (!world) return;
    const isHouse = world.id === 'house';
    const zones = zonesOf(world);
    const selectedZone = zones.find((z) => z.id === zoneId) ?? zones[0]!;
    this.breakdownZoneId = selectedZone.id;

    this.closeRoomsBreakdown();

    const panel = this.add.container(0, 0).setDepth(100).setName('map-rooms-panel');
    this.roomsPanel = panel;
    const paintedWorld = this.textures.exists(HOME_MAP.texture);
    const inHub = nav.place.scene === SceneKey.Hub;

    const { x, y, width, height } = MAP.page;
    const left = x - width / 2;
    const top = y - height / 2;
    const innerLeft = left + 20;
    const innerRight = left + width - 20;
    const innerW = innerRight - innerLeft;

    // Warm cream panel covering the map viewport inside the wooden storybook frame.
    const bg = this.add.graphics();
    bg.fillStyle(Palette.cream, 1).fillRoundedRect(left + 4, top + 4, width - 8, height - 8, 28);
    bg.lineStyle(2, Palette.wood, 0.25).strokeRoundedRect(left + 4, top + 4, width - 8, height - 8, 28);
    panel.add(bg);
    // Catch taps on the breakdown backdrop so they never fall through to map pins behind.
    const swallow = this.add.zone(x, y, width - 8, height - 8).setInteractive();
    panel.add(swallow);

    // ── Header row: Back to Map + Place title + total stars ──
    const headerY = top + 36;
    const backX = innerLeft + 84;
    const backW = 164;
    const backH = 40;
    const backG = this.add.graphics();
    backG.fillStyle(Palette.white, 1).fillRoundedRect(backX - backW / 2, headerY - backH / 2, backW, backH, 20);
    backG.lineStyle(3, Palette.wood, 0.9).strokeRoundedRect(backX - backW / 2, headerY - backH / 2, backW, backH, 20);
    const backLbl = this.add
      .text(backX, headerY, '← World Map', {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '16.5px',
        fontStyle: 'bold',
        color: PaletteHex.ink,
      })
      .setOrigin(0.5);
    const backHit = this.add
      .zone(backX, headerY, backW, backH)
      .setName('map-rooms-back')
      .setInteractive({ useHandCursor: true });
    this.onTap(backHit, () => {
      sound.play(Tones.tap);
      this.closeRoomsBreakdown();
    });
    panel.add([backG, backLbl, backHit]);

    const place = findPlace(world.id);
    const totalStars = allActivities(world).length;
    const earnedStars = Math.min(progress.starsIn(world.id), totalStars);
    const headingLabel = isHouse
      ? 'Dress-Up House  ·  Cozy Wardrobe'
      : `${place?.name ?? world.id}  ·  ★ ${earnedStars}/${totalStars}`;
    const titleText = this.add
      .text(x - 16, headerY - 5, headingLabel, {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '22px',
        fontStyle: 'bold',
        color: PaletteHex.ink,
      })
      .setOrigin(0.5);
    const subText = this.add
      .text(
        x - 16,
        headerY + 16,
        isHouse
          ? 'Peek inside the Dress-Up House or step in to dress your friends'
          : 'Peek inside a room, tap a glowing pin, or pick any game below to jump right in',
        {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '13px',
          color: '#5f5247',
        },
      )
      .setOrigin(0.5);
    panel.add([titleText, subText]);

    // ── Place selector tabs strip (all open places + House on lantern map) ──
    const tabItems: Array<{ id: string; label: string; color: number }> = PLACES.filter((p) => isOpen(p)).map((p) => ({
      id: p.id,
      label: WORLD_TAB_LABELS[p.id] ?? p.name,
      color: p.color,
    }));
    if (paintedWorld) tabItems.push({ id: 'house', label: WORLD_TAB_LABELS.house ?? 'House', color: Palette.wood });

    const tabY = top + 96;
    const tabGap = 5;
    const tabH = 30;
    const tabW = (innerW - tabGap * (tabItems.length - 1)) / tabItems.length;
    tabItems.forEach((p, idx) => {
      const tx = innerLeft + tabW / 2 + idx * (tabW + tabGap);
      const isSelected = p.id === world.id;
      const tg = this.add.graphics();
      tg.fillStyle(isSelected ? p.color : Palette.white, 1).fillRoundedRect(tx - tabW / 2, tabY - tabH / 2, tabW, tabH, 15);
      tg.lineStyle(isSelected ? 3 : 2, isSelected ? Palette.ink : p.color, isSelected ? 0.9 : 0.85).strokeRoundedRect(
        tx - tabW / 2,
        tabY - tabH / 2,
        tabW,
        tabH,
        15,
      );
      const tlbl = this.add
        .text(tx, tabY, p.label, {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: isSelected ? PaletteHex.white : PaletteHex.ink,
        })
        .setOrigin(0.5);
      const thit = this.add
        .zone(tx, tabY, tabW, tabH)
        .setName(`map-world-tab-${p.id}`)
        .setInteractive({ useHandCursor: true });
      this.onTap(thit, () => {
        sound.play(Tones.tap);
        this.openRoomsBreakdown(p.id);
      });
      panel.add([tg, tlbl, thit]);
    });

    // ── Body layout ──
    const bodyTop = top + 122;
    const bodyH = top + height - 18 - bodyTop;
    const accent = place?.color ?? Palette.wood;
    const showRoomSidebar = !isHouse;
    const roomColW = showRoomSidebar ? 248 : 0;
    const roomX = innerLeft;
    const roomGap = 10;

    if (showRoomSidebar) {
      const roomCardH = Math.min(96, (bodyH - roomGap * Math.max(0, zones.length - 1)) / Math.max(1, zones.length));
      zones.forEach((z, idx) => {
        const ry = bodyTop + idx * (roomCardH + roomGap);
        const cy = ry + roomCardH / 2;
        const active = z.id === selectedZone.id;
        const doneCount = z.activities.filter((a) => progress.isDone(world.id, a.id)).length;

        const rg = this.add.graphics();
        if (active) rg.fillStyle(Palette.ink, 0.14).fillRoundedRect(roomX, ry + 3, roomColW, roomCardH, 16);
        rg.fillStyle(active ? 0xfff4d6 : Palette.white, 1).fillRoundedRect(roomX, ry, roomColW, roomCardH, 16);
        rg.lineStyle(active ? 4 : 2.5, active ? accent : Palette.wood, active ? 1 : 0.45).strokeRoundedRect(
          roomX,
          ry,
          roomColW,
          roomCardH,
          16,
        );
        rg.fillStyle(accent, active ? 1 : 0.55).fillRoundedRect(roomX + 8, ry + 12, 8, roomCardH - 24, 4);

        const rTitle = this.add
          .text(roomX + 24, cy - 12, roomTitle(world.id, z.id), {
            fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
            fontSize: '16.5px',
            fontStyle: 'bold',
            color: PaletteHex.ink,
            wordWrap: { width: roomColW - 34 },
          })
          .setOrigin(0, 0.5);

        const rMeta = this.add
          .text(roomX + 24, cy + 14, `${z.activities.length} games  ·  ★ ${doneCount}/${z.activities.length}`, {
            fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
            fontSize: '13px',
            fontStyle: active ? 'bold' : 'normal',
            color: '#5f5247',
          })
          .setOrigin(0, 0.5);

        const rHit = this.add
          .zone(roomX + roomColW / 2, cy, roomColW, roomCardH)
          .setName(`map-room-item-${world.id}-${z.id}`)
          .setInteractive({ useHandCursor: true });
        this.onTap(rHit, () => {
          sound.play(Tones.tap);
          if (z.id !== this.breakdownZoneId) this.openRoomsBreakdown(world.id, z.id);
        });
        panel.add([rg, rTitle, rMeta, rHit]);
      });
    }

    // ── Right pane (or full pane for Dress-Up House): Mini Interior Window + Activity Grid ──
    const detailX = showRoomSidebar ? innerLeft + roomColW + 16 : innerLeft;
    const detailW = innerRight - detailX;
    const detailBg = this.add.graphics();
    detailBg.fillStyle(0xfffaf0, 1).fillRoundedRect(detailX, bodyTop, detailW, bodyH, 20);
    detailBg.lineStyle(2.5, Palette.wood, 0.35).strokeRoundedRect(detailX, bodyTop, detailW, bodyH, 20);
    panel.add(detailBg);

    const winX = detailX + 14;
    const winY = bodyTop + 12;
    const winW = detailW - 28;
    const winH = isHouse ? 330 : 188;
    const painted = paintedPlace(world.id, selectedZone.id);

    this.addMiniInteriorWindow(panel, {
      world,
      zoneId: selectedZone.id,
      acts: selectedZone.activities,
      painted,
      accent,
      inHub,
      isHouse,
      x: winX,
      y: winY,
      w: winW,
      h: winH,
    });

    if (isHouse) {
      // Cozy Dress-Up House action footer below the big painted interior peek.
      const cardY = winY + winH + 16;
      const cardH = bodyTop + bodyH - 16 - cardY;
      const fg = this.add.graphics();
      fg.fillStyle(Palette.white, 1).fillRoundedRect(winX, cardY, winW, cardH, 16);
      fg.lineStyle(2.5, Palette.wood, 0.45).strokeRoundedRect(winX, cardY, winW, cardH, 16);
      const desc = this.add
        .text(winX + 24, cardY + cardH / 2 - 12, 'Dress-Up Wardrobe', {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '21px',
          fontStyle: 'bold',
          color: PaletteHex.ink,
        })
        .setOrigin(0, 0.5);
      const sub = this.add
        .text(winX + 24, cardY + cardH / 2 + 16, 'Try on cozy hats, scarves, boots & festive outfits for your plushie friends!', {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '15px',
          color: '#5f5247',
        })
        .setOrigin(0, 0.5);
      const btnW = 210;
      const btnH = 48;
      const bx = winX + winW - btnW / 2 - 22;
      const by = cardY + cardH / 2;
      const bgBtn = this.add.graphics();
      bgBtn.fillStyle(Palette.ink, 0.18).fillRoundedRect(bx - btnW / 2, by - btnH / 2 + 3, btnW, btnH, 24);
      bgBtn.fillStyle(Palette.berry, 1).fillRoundedRect(bx - btnW / 2, by - btnH / 2, btnW, btnH, 24);
      bgBtn.lineStyle(3, Palette.ink, 0.85).strokeRoundedRect(bx - btnW / 2, by - btnH / 2, btnW, btnH, 24);
      const btnLbl = this.add
        .text(bx, by, 'Open Wardrobe →', {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '18px',
          fontStyle: 'bold',
          color: PaletteHex.white,
        })
        .setOrigin(0.5);
      const btnHit = this.add
        .zone(bx, by, btnW, btnH)
        .setName('map-enter-house-wardrobe')
        .setInteractive({ useHandCursor: true });
      this.onTap(btnHit, () => {
        sound.play(Tones.tap);
        this.goZone('house', 'main');
      });
      panel.add([fg, desc, sub, bgBtn, btnLbl, btnHit]);
    } else {
      // 2-column Activity cards inside this room
      const acts = selectedZone.activities;
      const cols = 2;
      const rows = Math.max(1, Math.ceil(acts.length / cols));
      const gridPadX = 14;
      const gridTop = winY + winH + 12;
      const gridGapX = 12;
      const gridGapY = 10;
      const cardW = (detailW - gridPadX * 2 - gridGapX) / cols;
      const availH = bodyTop + bodyH - 14 - gridTop;
      const cardH = Math.min(126, (availH - gridGapY * (rows - 1)) / rows);

      acts.forEach((spot, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cx = detailX + gridPadX + col * (cardW + gridGapX);
        const cy = gridTop + row * (cardH + gridGapY);
        const earned = progress.isDone(world.id, spot.id);
        const cardInfo = spot.kind ? gameCard(spot.kind, world.id) : null;
        const label = cardInfo?.name ?? zoneLabel(spot.id);
        const ask = cardInfo?.ask ?? 'Tap to play';
        const artKey = cardInfo?.picture ?? spot.sticker;

        const cg = this.add.graphics();
        cg.fillStyle(Palette.ink, 0.1).fillRoundedRect(cx, cy + 3, cardW, cardH, 14);
        cg.fillStyle(Palette.white, 1).fillRoundedRect(cx, cy, cardW, cardH, 14);
        cg.lineStyle(2.5, earned ? Palette.gold : Palette.wood, earned ? 0.95 : 0.4).strokeRoundedRect(cx, cy, cardW, cardH, 14);

        const iconR = Math.min(28, cardH * 0.34);
        const iconX = cx + 14 + iconR;
        const iconY = cy + cardH / 2;
        cg.fillStyle(Palette.cream, 1).fillCircle(iconX, iconY, iconR);
        cg.lineStyle(2, accent, 0.45).strokeCircle(iconX, iconY, iconR);
        panel.add(cg);

        if (this.textures.exists(artKey)) {
          const img = this.add.image(iconX, iconY, artKey);
          const maxDim = iconR * 1.45;
          const sc = Math.min(maxDim / Math.max(1, img.width), maxDim / Math.max(1, img.height));
          img.setScale(sc);
          panel.add(img);
        }

        const textX = iconX + iconR + 12;
        const textMaxW = cardW - (textX - cx) - 12;
        const nameTxt = this.add
          .text(textX, cy + cardH * 0.36, label, {
            fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
            fontSize: cardH < 100 ? '16px' : '17.5px',
            fontStyle: 'bold',
            color: PaletteHex.ink,
            wordWrap: { width: textMaxW - 58 },
          })
          .setOrigin(0, 0.5);
        const askTxt = this.add
          .text(textX, cy + cardH * 0.7, ask, {
            fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
            fontSize: '12.5px',
            color: '#63564b',
            wordWrap: { width: textMaxW },
          })
          .setOrigin(0, 0.5);

        const starBadgeW = 58;
        const starBadgeH = 21;
        const sbx = cx + cardW - starBadgeW / 2 - 9;
        const sby = cy + 17;
        const sbG = this.add.graphics();
        sbG.fillStyle(earned ? Palette.gold : Palette.cream, 1).fillRoundedRect(sbx - starBadgeW / 2, sby - starBadgeH / 2, starBadgeW, starBadgeH, 10);
        sbG.lineStyle(1.5, Palette.ink, 0.55).strokeRoundedRect(sbx - starBadgeW / 2, sby - starBadgeH / 2, starBadgeW, starBadgeH, 10);
        const sbTxt = this.add
          .text(sbx, sby, earned ? '★ Done' : '☆ Play', {
            fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
            fontSize: '11.5px',
            fontStyle: 'bold',
            color: PaletteHex.ink,
          })
          .setOrigin(0.5);

        const actHit = this.add
          .zone(cx + cardW / 2, cy + cardH / 2, cardW, cardH)
          .setName(`map-activity-${world.id}-${spot.id}`)
          .setInteractive({ useHandCursor: true });
        this.onTap(actHit, () => {
          sound.play(Tones.tap);
          this.goActivity(world.id, spot.id);
        });
        panel.add([nameTxt, askTxt, sbG, sbTxt, actHit]);
      });
    }

    markState('mapRooms', `${world.id}:${selectedZone.id}`);
  }

  /**
   * Render a live, rounded storybook Mini Interior Peek window inside the map
   * drawer: shows the actual painted room (or outdoor tile / cozy cabin art),
   * overlays interactive glowing pins for every hotspot inside the room, and
   * offers direct "Enter Room" + "Walk Here" buttons.
   */
  private addMiniInteriorWindow(
    panel: Phaser.GameObjects.Container,
    opts: {
      world: WorldDef;
      zoneId: string;
      acts: WorldDef['activities'];
      painted?: PaintedPlace;
      accent: number;
      inHub: boolean;
      isHouse: boolean;
      x: number;
      y: number;
      w: number;
      h: number;
    },
  ): void {
    const { progress, sound } = services(this);
    const { world, zoneId, acts, painted, accent, inHub, isHouse, x, y, w, h } = opts;

    // Clipped interior art container.
    const artGroup = this.add.container(0, 0).setName(`map-mini-interior-${world.id}-${zoneId}`);
    const clip = this.make.graphics({}, false).fillStyle(0xffffff).fillRoundedRect(x, y, w, h, 16);
    artGroup.setMask(clip.createGeometryMask());
    this.roomsPanelCleanups.push(() => clip.destroy());

    // Warm base fill behind the loading image (or cozy cabin interior fallback).
    const fallback = this.add.graphics();
    this.drawCozyFallbackInterior(fallback, x, y, w, h, accent);
    artGroup.add(fallback);

    const placePhoto = (texKey: string, fadeIn: boolean): void => {
      if (!this.roomsPanel || !artGroup.scene || !this.textures.exists(texKey)) return;
      const img = this.add.image(x + w / 2, y + h / 2, texKey);
      const sc = Math.max(w / Math.max(1, img.width), h / Math.max(1, img.height));
      img.setScale(sc);
      artGroup.add(img);
      if (fadeIn) {
        img.setAlpha(0);
        this.tweens.add({ targets: img, alpha: 1, duration: 200, ease: 'Sine.easeOut' });
      }
    };

    // Determine which real painted asset backs this room's mini interior.
    let targetKey: string | null = null;
    let targetFile: string | null = null;
    if (painted) {
      targetKey = painted.texture;
      targetFile = painted.file;
    } else if (OUTDOOR_PREVIEW_TILE[world.id]) {
      const [col, row] = OUTDOOR_PREVIEW_TILE[world.id]!;
      const tile = findTile(col, row);
      if (tile) {
        targetKey = tile.texture;
        targetFile = tile.file;
      }
    }

    if (targetKey && targetFile) {
      const peekKey = this.textures.exists(targetKey) ? targetKey : `map-peek:${targetKey}`;
      if (this.textures.exists(peekKey)) {
        placePhoto(peekKey, false);
      } else {
        const expected = peekKey;
        const onLoaded = (loadedKey: string): void => {
          if (loadedKey !== expected) return;
          this.load.off(Phaser.Loader.Events.FILE_COMPLETE, onLoaded);
          placePhoto(expected, true);
        };
        this.load.on(Phaser.Loader.Events.FILE_COMPLETE, onLoaded);
        this.roomsPanelCleanups.push(() => {
          this.load.off(Phaser.Loader.Events.FILE_COMPLETE, onLoaded);
        });
        const alreadyQueued = this.load.list.entries.some((f) => f.key === expected);
        if (!alreadyQueued) {
          this.load.image(expected, LANTERN_ASSET_ROOT + targetFile);
          this.load.start();
        }
      }
    }
    panel.add(artGroup);

    // Interactive glowing game pins mapped directly onto the mini interior picture!
    const scrimH = 50;
    if (acts.length > 0) {
      const pinTop = y + 24;
      const pinBottom = y + h - scrimH - 20;
      acts.forEach((spot, idx) => {
        const hspot = painted?.spots[spot.id];
        const rawX = hspot ? hspot.x : spot.x || ((idx + 1) / (acts.length + 1)) * GAME_WIDTH;
        const rawY = hspot ? hspot.y : spot.y || GAME_HEIGHT * 0.56;
        const px = Phaser.Math.Clamp(x + (rawX / GAME_WIDTH) * w, x + 28, x + w - 28);
        const py = Phaser.Math.Clamp(y + (rawY / GAME_HEIGHT) * (h - scrimH + 10), pinTop, pinBottom);
        const earned = progress.isDone(world.id, spot.id);
        const cardInfo = spot.kind ? gameCard(spot.kind, world.id) : null;
        const artKey = cardInfo?.picture ?? spot.sticker;

        const pinG = this.add.graphics();
        pinG.fillStyle(Palette.ink, 0.35).fillCircle(px, py + 2, 18);
        pinG.fillStyle(earned ? Palette.gold : Palette.cream, 0.96).fillCircle(px, py, 16);
        pinG.lineStyle(2.5, Palette.ink, 0.9).strokeCircle(px, py, 16);
        panel.add(pinG);

        if (this.textures.exists(artKey)) {
          const icon = this.add.image(px, py, artKey);
          const sc = Math.min(22 / Math.max(1, icon.width), 22 / Math.max(1, icon.height));
          icon.setScale(sc);
          panel.add(icon);
        }

        const pinHit = this.add
          .zone(px, py, 38, 38)
          .setName(`map-interior-pin-${world.id}-${spot.id}`)
          .setInteractive({ useHandCursor: true });
        this.onTap(pinHit, () => {
          sound.play(Tones.tap);
          this.goActivity(world.id, spot.id);
        });
        panel.add(pinHit);
      });
    }

    // Bottom warm translucent scrim bar inside the Mini Interior Window.
    const scrim = this.add.graphics();
    scrim.fillStyle(0x231810, 0.76).fillRoundedRect(x, y + h - scrimH, w, scrimH, { tl: 0, tr: 0, bl: 16, br: 16 });
    scrim.lineStyle(3.5, Palette.wood, 0.9).strokeRoundedRect(x, y, w, h, 16);
    panel.add(scrim);

    const barMidY = y + h - scrimH / 2;
    const zoneDone = acts.filter((a) => progress.isDone(world.id, a.id)).length;
    const badgeLabel = isHouse
      ? 'Inside Dress-Up House'
      : `Inside ${roomTitle(world.id, zoneId)}  ·  ★ ${zoneDone}/${acts.length}`;
    const roomBadge = this.add
      .text(x + 16, barMidY, badgeLabel, {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '16.5px',
        fontStyle: 'bold',
        color: PaletteHex.white,
      })
      .setOrigin(0, 0.5);
    panel.add(roomBadge);

    // Primary CTA: "Enter Room →" (or "Go to Area →" / "Enter House →")
    const enterW = 158;
    const enterH = 34;
    const enterX = x + w - enterW / 2 - 12;
    const enterY = barMidY;
    const enterG = this.add.graphics();
    enterG.fillStyle(accent, 1).fillRoundedRect(enterX - enterW / 2, enterY - enterH / 2, enterW, enterH, 17);
    enterG.lineStyle(2.5, Palette.white, 0.9).strokeRoundedRect(enterX - enterW / 2, enterY - enterH / 2, enterW, enterH, 17);
    const enterText = isHouse ? 'Enter House →' : playedAtHome(world.id) ? 'Go to Area →' : 'Enter Room →';
    const enterLbl = this.add
      .text(enterX, enterY, enterText, {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '15px',
        fontStyle: 'bold',
        color: PaletteHex.white,
      })
      .setOrigin(0.5);
    const enterHit = this.add
      .zone(enterX, enterY, enterW, enterH)
      .setName(`map-enter-room-${world.id}-${zoneId}`)
      .setInteractive({ useHandCursor: true });
    this.onTap(enterHit, () => {
      sound.play(Tones.tap);
      this.goZone(world.id, zoneId);
    });
    panel.add([enterG, enterLbl, enterHit]);
    markState('mapPeekGo', `${Math.round(enterX)},${Math.round(enterY)}`);

    // Secondary CTA when on the Home Map: "Walk Here" (hops guide outside the place's door on the snow map).
    if (inHub) {
      const walkW = 112;
      const walkH = 34;
      const walkX = enterX - enterW / 2 - 10 - walkW / 2;
      const walkY = barMidY;
      const walkG = this.add.graphics();
      walkG.fillStyle(Palette.cream, 0.96).fillRoundedRect(walkX - walkW / 2, walkY - walkH / 2, walkW, walkH, 17);
      walkG.lineStyle(2, Palette.ink, 0.75).strokeRoundedRect(walkX - walkW / 2, walkY - walkH / 2, walkW, walkH, 17);
      const walkLbl = this.add
        .text(walkX, walkY, 'Walk Here', {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '14px',
          fontStyle: 'bold',
          color: PaletteHex.ink,
        })
        .setOrigin(0.5);
      const walkHit = this.add
        .zone(walkX, walkY, walkW, walkH)
        .setName(`map-walk-here-${world.id}`)
        .setInteractive({ useHandCursor: true });
      this.onTap(walkHit, () => {
        sound.play(Tones.tap);
        this.go(world.id);
      });
      panel.add([walkG, walkLbl, walkHit]);
      markState('mapPeekVisit', `${Math.round(walkX)},${Math.round(walkY)}`);
    } else {
      markState('mapPeekVisit', `${Math.round(enterX)},${Math.round(enterY)}`);
    }
  }

  /** Warm cozy storybook cabin interior drawn beneath loading photos (or for rooms awaiting painted art). */
  private drawCozyFallbackInterior(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, accent: number): void {
    // Timber wall + warm floor planks
    g.fillStyle(0xf3dfc1, 1).fillRect(x, y, w, h);
    g.fillStyle(0xd9b382, 1).fillRect(x, y + h * 0.62, w, h * 0.38);
    g.lineStyle(2, 0xb88b58, 0.45);
    for (let row = 1; row <= 4; row++) g.lineBetween(x, y + row * 24, x + w, y + row * 24);
    // Arched snowy window in center
    const wx = x + w * 0.5;
    const wy = y + h * 0.34;
    g.fillStyle(0x9bd0f5, 1).fillRoundedRect(wx - 58, wy - 44, 116, 78, { tl: 44, tr: 44, bl: 8, br: 8 });
    g.fillStyle(0xffffff, 0.9).fillEllipse(wx, wy + 24, 108, 22);
    g.lineStyle(4, Palette.wood, 0.9).strokeRoundedRect(wx - 58, wy - 44, 116, 78, { tl: 44, tr: 44, bl: 8, br: 8 });
    g.lineBetween(wx, wy - 44, wx, wy + 34);
    g.lineBetween(wx - 58, wy - 4, wx + 58, wy - 4);
    // Bookshelf on left with colorful storybooks
    const bx = x + 36;
    const by = y + 20;
    g.fillStyle(0x8b5a2b, 1).fillRoundedRect(bx, by, 132, 92, 8);
    g.fillStyle(0x5e3b1b, 1).fillRect(bx + 8, by + 10, 116, 32);
    g.fillRect(bx + 8, by + 50, 116, 32);
    const colors = [Palette.berry, Palette.gold, Palette.skyHigh, Palette.leaf, Palette.coral, accent];
    for (let i = 0; i < 6; i++) {
      g.fillStyle(colors[i % colors.length]!, 1).fillRect(bx + 14 + i * 17, by + 15, 12, 26);
      g.fillStyle(colors[(i + 2) % colors.length]!, 1).fillRect(bx + 16 + i * 17, by + 55, 12, 26);
    }
    // Cozy woven rug on floor
    g.fillStyle(accent, 0.4).fillEllipse(wx, y + h * 0.74, 240, 44);
    g.lineStyle(3, Palette.gold, 0.65).strokeEllipse(wx, y + h * 0.74, 210, 32);
  }

  private closeRoomsBreakdown(): void {
    for (const cleanup of this.roomsPanelCleanups) cleanup();
    this.roomsPanelCleanups = [];
    if (this.roomsPanel) {
      this.roomsPanel.destroy(true);
      this.roomsPanel = undefined;
    }
    markState('mapRooms', '0');
    markState('mapPeekGo', 'none');
    markState('mapPeekVisit', 'none');
  }

  private drawQuickIcon(kind: (typeof READING_QUICK_HOPS)[number]['icon'], x: number, y: number): void {
    const g = this.add.graphics();
    if (kind === 'abc') {
      this.add
        .text(x, y, 'A', {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '19px',
          fontStyle: 'bold',
          color: PaletteHex.white,
        })
        .setOrigin(0.5);
    } else if (kind === 'blocks') {
      g.fillStyle(Palette.white, 0.95);
      g.fillRoundedRect(x - 10, y + 1, 9, 9, 2);
      g.fillRoundedRect(x + 1, y + 1, 9, 9, 2);
      g.fillRoundedRect(x - 4.5, y - 10, 9, 9, 2);
    } else if (kind === 'phonics') {
      g.fillStyle(Palette.white, 0.95).fillTriangle(x - 9, y, x - 1, y - 7, x - 1, y + 7);
      g.fillRect(x - 10, y - 3, 5, 6);
      g.lineStyle(2.2, Palette.white, 0.95);
      g.beginPath();
      g.arc(x + 1, y, 5, -0.7, 0.7);
      g.strokePath();
      g.beginPath();
      g.arc(x + 1, y, 9.5, -0.7, 0.7);
      g.strokePath();
    } else {
      g.fillStyle(Palette.white, 0.95);
      g.fillRoundedRect(x - 10, y - 7, 9, 14, 2);
      g.fillRoundedRect(x + 1, y - 7, 9, 14, 2);
    }
  }

  /**
   * A tap is a press and a release on the same thing. Acting on the press alone
   * closed the map while the finger was still down, and the release then landed
   * on whatever was under it in the place behind.
   */
  private onTap(target: Phaser.GameObjects.GameObject, act: (pointer: Phaser.Input.Pointer) => void): void {
    target.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      this.pressed = target;
      this.downPt = { x: pointer.x, y: pointer.y };
    });
    target.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (pointer: Phaser.Input.Pointer) => {
      const tapped = this.pressed === target;
      this.pressed = undefined;
      if (tapped) act(pointer);
      this.downPt = undefined;
    });
  }

  /** Close the map, then fast-hop to the place (hub) or jump there (anywhere else). */
  private go(id: string): void {
    const { nav } = services(this);
    const inHub = nav.place.scene === SceneKey.Hub;
    if (inHub) {
      const overHub = this.paused.includes(SceneKey.Activity);
      this.close(!overHub);
      if (overHub) {
        this.scene.stop(SceneKey.Activity);
        this.scene.resume(SceneKey.Hub);
      }
      (this.scene.get(SceneKey.Hub) as MapHub).goToPlace(id);
      return;
    }
    const moved = nav.jumpTo(id);
    this.close(!moved);
  }

  /** Close the map and fast-hop to any tapped open point on the home map. */
  private hopToPoint(mapPt: Pt): void {
    const { nav } = services(this);
    const inHub = nav.place.scene === SceneKey.Hub;
    const overHub = inHub && this.paused.includes(SceneKey.Activity);
    this.close(!overHub);
    if (overHub) {
      this.scene.stop(SceneKey.Activity);
      this.scene.resume(SceneKey.Hub);
    }
    if (inHub) (this.scene.get(SceneKey.Hub) as MapHub).hopToMapPoint?.(mapPt);
  }

  /** Close the map and jump straight into a world zone (e.g. Reading Cabin, Block Bridge, Picture Pond). */
  private goZone(worldId: string, zoneId: string): void {
    const { nav } = services(this);
    if (worldId === 'house') {
      const moved = nav.enterWorld('house');
      this.close(!moved);
      return;
    }
    if (playedAtHome(worldId)) {
      this.go(worldId);
      return;
    }
    if (this.paused.includes(SceneKey.Activity)) this.scene.stop(SceneKey.Activity);
    const moved = nav.enterZone(worldId, zoneId);
    this.close(!moved);
  }

  /** Close the map and jump straight into one specific activity inside its room (or over the home map). */
  private goActivity(worldId: string, activityId: string): void {
    const { nav } = services(this);
    const inHub = nav.place.scene === SceneKey.Hub;
    if (playedAtHome(worldId)) {
      if (inHub) {
        const hub = this.scene.get(SceneKey.Hub) as MapHub | undefined;
        if (hub?.openHomeActivity) {
          const overHub = this.paused.includes(SceneKey.Activity);
          this.close(!overHub);
          if (overHub) {
            this.scene.stop(SceneKey.Activity);
            this.scene.resume(SceneKey.Hub);
          }
          if (hub.openHomeActivity(worldId, activityId)) return;
        }
        this.go(worldId);
        return;
      }
      if (this.paused.includes(SceneKey.Activity)) this.scene.stop(SceneKey.Activity);
      const moved = nav.openHomeActivity(worldId, activityId);
      this.close(!moved);
      return;
    }
    if (this.paused.includes(SceneKey.Activity)) this.scene.stop(SceneKey.Activity);
    const moved = nav.openActivity(worldId, activityId, true);
    this.close(!moved);
  }

  private close(resumePaused = true): void {
    this.closeRoomsBreakdown();
    if (this.scene.isActive(SceneKey.Geo) || this.scene.isPaused(SceneKey.Geo)) this.scene.stop(SceneKey.Geo);
    if (resumePaused) {
      for (const key of this.paused) this.scene.resume(key);
    }
    this.paused = [];
    markState('map', '0');
    this.scene.stop();
  }
}
