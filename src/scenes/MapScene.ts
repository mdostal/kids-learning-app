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
import { blockTiles, LAUNCH_BLOCK, type WorldTile } from '../core/lantern/worldMap';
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

/** Friendly names for each world's first (`main`) room in the room-by-room breakdown. */
const MAIN_ROOM_NAMES: Readonly<Record<string, string>> = {
  letters: 'Reading Cabin',
  writing: 'Paper Porch',
  numbers: 'Counting Cove',
  woods: 'Whisper Woods',
  shore: 'Shell Shore',
  maker: 'Maker Barn',
  calm: 'Cloud Meadow',
  christmas: 'Christmas Cabin',
  hanukkah: 'Hanukkah Cabin',
  kwanzaa: 'Kwanzaa Cabin',
};

/** Compact world tab labels so all 10 worlds fit cleanly on one row. */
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
};

function roomTitle(worldId: string, zoneId: string): string {
  if (zoneId === 'main') return MAIN_ROOM_NAMES[worldId] ?? 'Main Room';
  return zoneLabel(zoneId);
}

/**
 * The interactive World Map (HUD map button): shows the real painted 3x3 Ramble
 * Hollow world inside a wooden storybook frame with every place pinned directly
 * to its landmark, a live "You Are Here" walker portrait, tap-anywhere hopping,
 * a quick-hop ribbon for the Reading & Phonics rooms, and a room-by-room
 * breakdown picker so you can inspect every room and jump straight to any room
 * or activity.
 */
export class MapScene extends Phaser.Scene {
  private paused: string[] = [];
  /** What the finger went down on (see `onTap`). */
  private pressed?: Phaser.GameObjects.GameObject;
  private downPt?: Pt;
  private readonly loadedMapTiles = new Map<string, WorldTile>();
  private roomsPanel?: Phaser.GameObjects.Container;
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

    // World Globe button (top-left of the map viewport, preserves GEO.open coords).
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

    // Close button in top-right corner (`1066, 134` = `SPOTS.mapClose`).
    const closeX = 1066;
    const closeY = 134;
    this.closeFrame = this.add.graphics().setDepth(200);
    this.closeFrame.fillStyle(Palette.cream, 0.98).fillCircle(closeX, closeY, 44);
    this.closeFrame.lineStyle(4, Palette.wood, 0.85).strokeCircle(closeX, closeY, 44);
    this.closeBtn = this.add
      .image(closeX, closeY, Tex.Close)
      .setScale(0.9)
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
      this.go(place.id);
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
      this.go('house');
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
   * Open (or re-render) the in-map Room-by-Room Breakdown view inside the
   * wooden map frame so kids/grown-ups can browse every world, see each room
   * and every activity inside it with pictures & star progress, and jump
   * directly into either a room or a specific game.
   */
  private openRoomsBreakdown(worldId: string, zoneId?: string): void {
    const { progress, sound } = services(this);
    const world: WorldDef | undefined = findWorld(worldId) ?? findWorld('letters');
    if (!world) return;
    const zones = zonesOf(world);
    const selectedZone = zones.find((z) => z.id === zoneId) ?? zones[0]!;
    this.breakdownZoneId = selectedZone.id;

    this.closeRoomsBreakdown();

    const panel = this.add.container(0, 0).setDepth(100).setName('map-rooms-panel');
    this.roomsPanel = panel;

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

    // ── Header row: Back to Map + World title + total stars ──
    const headerY = top + 40;
    const backX = innerLeft + 84;
    const backW = 164;
    const backH = 42;
    const backG = this.add.graphics();
    backG.fillStyle(Palette.white, 1).fillRoundedRect(backX - backW / 2, headerY - backH / 2, backW, backH, 21);
    backG.lineStyle(3, Palette.wood, 0.9).strokeRoundedRect(backX - backW / 2, headerY - backH / 2, backW, backH, 21);
    const backLbl = this.add
      .text(backX, headerY, '← World Map', {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '17px',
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
    const titleText = this.add
      .text(x - 20, headerY - 4, `${place?.name ?? world.id}  ·  ★ ${earnedStars}/${totalStars}`, {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '23px',
        fontStyle: 'bold',
        color: PaletteHex.ink,
      })
      .setOrigin(0.5);
    const subText = this.add
      .text(x - 20, headerY + 18, 'Pick a room on the left or tap any activity to jump right in', {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '13.5px',
        color: '#5f5247',
      })
      .setOrigin(0.5);
    panel.add([titleText, subText]);

    // ── World selector tabs strip ──
    const openPlaces = PLACES.filter((p) => isOpen(p));
    const tabY = top + 92;
    const tabGap = 6;
    const tabH = 34;
    const tabW = (innerW - tabGap * (openPlaces.length - 1)) / openPlaces.length;
    openPlaces.forEach((p, idx) => {
      const tx = innerLeft + tabW / 2 + idx * (tabW + tabGap);
      const isSelected = p.id === world.id;
      const tg = this.add.graphics();
      tg.fillStyle(isSelected ? p.color : Palette.white, 1).fillRoundedRect(tx - tabW / 2, tabY - tabH / 2, tabW, tabH, 17);
      tg.lineStyle(isSelected ? 3 : 2, isSelected ? Palette.ink : p.color, isSelected ? 0.9 : 0.85).strokeRoundedRect(
        tx - tabW / 2,
        tabY - tabH / 2,
        tabW,
        tabH,
        17,
      );
      const tlbl = this.add
        .text(tx, tabY, WORLD_TAB_LABELS[p.id] ?? p.name, {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '14px',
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

    // ── Left column: Rooms list ──
    const bodyTop = top + 122;
    const bodyH = top + height - 22 - bodyTop;
    const roomColW = 266;
    const roomX = innerLeft;
    const roomGap = 10;
    const roomCardH = Math.min(98, (bodyH - roomGap * Math.max(0, zones.length - 1)) / Math.max(1, zones.length));

    zones.forEach((z, idx) => {
      const ry = bodyTop + idx * (roomCardH + roomGap);
      const cy = ry + roomCardH / 2;
      const active = z.id === selectedZone.id;
      const doneCount = z.activities.filter((a) => progress.isDone(world.id, a.id)).length;
      const accent = place?.color ?? Palette.berry;

      const rg = this.add.graphics();
      if (active) {
        rg.fillStyle(Palette.ink, 0.14).fillRoundedRect(roomX, ry + 3, roomColW, roomCardH, 16);
      }
      rg.fillStyle(active ? 0xfff4d6 : Palette.white, 1).fillRoundedRect(roomX, ry, roomColW, roomCardH, 16);
      rg.lineStyle(active ? 4 : 2.5, active ? accent : Palette.wood, active ? 1 : 0.45).strokeRoundedRect(
        roomX,
        ry,
        roomColW,
        roomCardH,
        16,
      );

      // Left color tab accent
      rg.fillStyle(accent, active ? 1 : 0.55).fillRoundedRect(roomX + 8, ry + 12, 8, roomCardH - 24, 4);

      const rTitle = this.add
        .text(roomX + 26, cy - 12, roomTitle(world.id, z.id), {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '18px',
          fontStyle: 'bold',
          color: PaletteHex.ink,
        })
        .setOrigin(0, 0.5);

      const rMeta = this.add
        .text(roomX + 26, cy + 14, `${z.activities.length} games  ·  ★ ${doneCount}/${z.activities.length}`, {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '14px',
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

    // ── Right column: Selected Room details + Enter Room + Activity grid ──
    const detailX = innerLeft + roomColW + 18;
    const detailW = innerRight - detailX;
    const detailBg = this.add.graphics();
    detailBg.fillStyle(0xfffaf0, 1).fillRoundedRect(detailX, bodyTop, detailW, bodyH, 20);
    detailBg.lineStyle(2.5, Palette.wood, 0.35).strokeRoundedRect(detailX, bodyTop, detailW, bodyH, 20);
    panel.add(detailBg);

    const accent = place?.color ?? Palette.berry;
    const zoneDone = selectedZone.activities.filter((a) => progress.isDone(world.id, a.id)).length;
    const roomHeaderY = bodyTop + 36;
    const roomHeading = this.add
      .text(detailX + 22, roomHeaderY - 8, roomTitle(world.id, selectedZone.id), {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '24px',
        fontStyle: 'bold',
        color: PaletteHex.ink,
      })
      .setOrigin(0, 0.5);
    const roomSub = this.add
      .text(detailX + 22, roomHeaderY + 17, `${selectedZone.activities.length} activities  ·  ★ ${zoneDone}/${selectedZone.activities.length} stars earned`, {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '14px',
        color: '#63564b',
      })
      .setOrigin(0, 0.5);
    panel.add([roomHeading, roomSub]);

    // Big "Enter Room →" CTA button
    const enterW = 190;
    const enterH = 44;
    const enterX = detailX + detailW - enterW / 2 - 18;
    const enterY = roomHeaderY;
    const enterG = this.add.graphics();
    enterG.fillStyle(Palette.ink, 0.2).fillRoundedRect(enterX - enterW / 2, enterY - enterH / 2 + 3, enterW, enterH, 22);
    enterG.fillStyle(accent, 1).fillRoundedRect(enterX - enterW / 2, enterY - enterH / 2, enterW, enterH, 22);
    enterG.lineStyle(3, Palette.ink, 0.85).strokeRoundedRect(enterX - enterW / 2, enterY - enterH / 2, enterW, enterH, 22);
    const enterLbl = this.add
      .text(enterX, enterY, playedAtHome(world.id) ? 'Go to Area →' : 'Enter Room →', {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color: PaletteHex.white,
      })
      .setOrigin(0.5);
    const enterHit = this.add
      .zone(enterX, enterY, enterW, enterH)
      .setName(`map-enter-room-${world.id}-${selectedZone.id}`)
      .setInteractive({ useHandCursor: true });
    this.onTap(enterHit, () => {
      sound.play(Tones.tap);
      this.goZone(world.id, selectedZone.id);
    });
    panel.add([enterG, enterLbl, enterHit]);

    // Divider line
    const divG = this.add.graphics();
    divG.lineStyle(2, Palette.wood, 0.18).lineBetween(detailX + 18, bodyTop + 74, detailX + detailW - 18, bodyTop + 74);
    panel.add(divG);

    // 2-column Activity cards inside this room
    const acts = selectedZone.activities;
    const cols = 2;
    const rows = Math.max(1, Math.ceil(acts.length / cols));
    const gridPadX = 18;
    const gridTop = bodyTop + 88;
    const gridGapX = 14;
    const gridGapY = 12;
    const cardW = (detailW - gridPadX * 2 - gridGapX) / cols;
    const availH = bodyTop + bodyH - 18 - gridTop;
    const cardH = Math.min(138, (availH - gridGapY * (rows - 1)) / rows);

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
      cg.fillStyle(Palette.ink, 0.1).fillRoundedRect(cx, cy + 3, cardW, cardH, 16);
      cg.fillStyle(Palette.white, 1).fillRoundedRect(cx, cy, cardW, cardH, 16);
      cg.lineStyle(2.5, earned ? Palette.gold : Palette.wood, earned ? 0.95 : 0.4).strokeRoundedRect(cx, cy, cardW, cardH, 16);

      // Picture thumbnail circle on the left of the card
      const iconR = Math.min(34, cardH * 0.34);
      const iconX = cx + 16 + iconR;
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

      // Text content
      const textX = iconX + iconR + 14;
      const textMaxW = cardW - (textX - cx) - 14;
      const nameTxt = this.add
        .text(textX, cy + cardH * 0.38, label, {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '18px',
          fontStyle: 'bold',
          color: PaletteHex.ink,
          wordWrap: { width: textMaxW },
        })
        .setOrigin(0, 0.5);
      const askTxt = this.add
        .text(textX, cy + cardH * 0.68, ask, {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '13.5px',
          color: '#63564b',
          wordWrap: { width: textMaxW },
        })
        .setOrigin(0, 0.5);

      // Star badge in top-right corner of the card
      const starBadgeW = 62;
      const starBadgeH = 22;
      const sbx = cx + cardW - starBadgeW / 2 - 10;
      const sby = cy + 18;
      const sbG = this.add.graphics();
      sbG.fillStyle(earned ? Palette.gold : Palette.cream, 1).fillRoundedRect(sbx - starBadgeW / 2, sby - starBadgeH / 2, starBadgeW, starBadgeH, 11);
      sbG.lineStyle(1.5, Palette.ink, 0.55).strokeRoundedRect(sbx - starBadgeW / 2, sby - starBadgeH / 2, starBadgeW, starBadgeH, 11);
      const sbTxt = this.add
        .text(sbx, sby, earned ? '★ Done' : '☆ Play', {
          fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
          fontSize: '12px',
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

    markState('mapRooms', `${world.id}:${selectedZone.id}`);
  }

  private closeRoomsBreakdown(): void {
    if (this.roomsPanel) {
      this.roomsPanel.destroy(true);
      this.roomsPanel = undefined;
    }
    markState('mapRooms', '0');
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
    if (nav.place.scene === SceneKey.Hub && playedAtHome(worldId)) {
      this.go(worldId);
      return;
    }
    const moved = nav.enterZone(worldId, zoneId);
    this.close(!moved);
  }

  /** Close the map and jump straight into one specific activity inside its room. */
  private goActivity(worldId: string, activityId: string): void {
    const { nav } = services(this);
    if (nav.place.scene === SceneKey.Hub && playedAtHome(worldId)) {
      this.go(worldId);
      return;
    }
    const moved = nav.openActivity(worldId, activityId);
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
