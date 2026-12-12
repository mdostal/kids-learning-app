import { guideScale, paintGuide } from './lantern/guidePortrait';
import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { SceneKey } from '../core/worlds';
import { GEO } from '../core/geography';
import { isOpen, LANES, MAP, mapDotAt, mapSpot, PLACES, starTotal, type PlaceDef } from '../core/places';
import { Palette } from '../core/palette';
import { SIGN_BOARD, signKey } from '../core/lantern/assets';
import { spotForPlace } from '../core/lantern/homeMap';
import { Tones } from '../core/sound';
import { markState, services } from '../services';
import type { HubScene } from './HubScene';
import { Tex } from './textures';
import { addPlacePicture } from './placePicture';

/** Scenes the map opens over; they pause while it is open. */
const WALK_SCENES = [SceneKey.Hub, SceneKey.World, SceneKey.Activity] as const;
const LANE_COLOR = { winter: Palette.snow, learning: Palette.grassLight } as const;

/**
 * The picture map (plan section 2), from the map button. Two rows, one per
 * lane; each place is a ring in its door color holding the place's own
 * picture, with a dot under it for each of its stars (bright once found). No
 * words (the counting place's picture is a numeral). Tapping a place walks
 * Nubbin there (in the hub) or jumps there.
 */
export class MapScene extends Phaser.Scene {
  private paused: string[] = [];
  /** What the finger went down on (see `onTap`). */
  private pressed?: Phaser.GameObjects.GameObject;

  constructor() {
    super(SceneKey.Map);
  }

  create(): void {
    const { lines, nav } = services(this);
    paintGuide(this);
    this.paused = WALK_SCENES.filter((key) => this.scene.isActive(key));
    for (const key of this.paused) this.scene.pause(key);

    // Dim the place behind and catch every tap; tapping outside the page closes the map.
    this.pressed = undefined;
    // Let go anywhere (these fire after the thing under the finger has had its say): the press is over.
    const letGo = (): void => {
      this.pressed = undefined;
    };
    this.input.on(Phaser.Input.Events.POINTER_UP, letGo);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, letGo);
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.ink, 0.45).setOrigin(0).setInteractive();
    this.onTap(shade, () => this.close());

    const { x, y, width, height } = MAP.page;
    const left = x - width / 2;
    const top = y - height / 2;
    const g = this.add.graphics();
    g.fillStyle(Palette.wood, 1).fillRoundedRect(left - 14, top - 14, width + 28, height + 28, 40);
    g.fillStyle(Palette.cream, 1).fillRoundedRect(left, top, width, height, 30);
    this.add.zone(x, y, width, height).setInteractive();

    // Each lane is a soft band (snow for Winter Lane, grass for Learning Lane) with a dotted path along it.
    for (const lane of LANES) {
      const row = MAP.rows[lane];
      g.fillStyle(LANE_COLOR[lane], 1).fillRoundedRect(left + 30, row - MAP.radius - 24, width - 60, 2 * MAP.radius + 92, 26);
      const spots = PLACES.filter((p) => p.lane === lane).map((p) => mapSpot(p.id).x);
      g.fillStyle(Palette.wood, 0.6);
      for (let px = spots[0]!; px <= spots[spots.length - 1]!; px += 22) g.fillCircle(px, row, 4);
    }

    const here = nav.place;
    const hereId = here.scene === SceneKey.World ? here.worldId : null;
    for (const place of PLACES) this.addPlace(place, place.id === hereId);

    const globe = this.add.circle(GEO.open.x, GEO.open.y, GEO.open.r, Palette.skyHigh).setName('map-world').setInteractive({ useHandCursor: true });
    this.add.circle(GEO.open.x, GEO.open.y, 16, Palette.grass).setName('map-world-land');
    this.onTap(globe, () => {
      if (this.scene.isActive(SceneKey.Geo)) return;
      this.scene.launch(SceneKey.Geo);
      this.scene.bringToTop(SceneKey.Ui);
    });

    const close = this.add.image(left + width - 24, top + 24, Tex.Close).setName('map-close').setInteractive({ useHandCursor: true }); // 88x88
    this.onTap(close, () => this.close());

    lines.say(line('guide.map.open'));
    markState('map', '1');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('map', '0'));
  }

  /**
   * The place's own picture on a white disc inside its colored ring, so the
   * ten places can be told apart (they used to be ten of the same door). In
   * the lantern look it is the board of the place's signpost, the same symbol
   * as on the home map; otherwise a sticker of the place, or a numeral.
   */
  private addPicture(place: PlaceDef, at: { x: number; y: number }): void {
    const inner = MAP.radius - MAP.pictureInset;
    const spot = spotForPlace(place.id);
    const sign = spot ? signKey(spot.id) : '';
    if (sign && this.textures.exists(sign)) {
      this.add.circle(at.x, at.y, inner, Palette.white).setName(`map-picture-${place.id}`);
      // The board fills the disc and the disc clips it, so the post and the board's corners fall away.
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
    const disc = this.add
      .circle(at.x, at.y, MAP.radius, place.color, open ? 1 : 0.55)
      .setStrokeStyle(5, Palette.ink)
      .setName(`map-${place.id}`)
      .setInteractive({ useHandCursor: true }); // 112 px across
    if (open) this.addPicture(place, at);
    else this.add.image(at.x, at.y + 6, Tex.DoorClosed).setScale(0.36).setAlpha(0.8);
    if (here) this.add.image(at.x + MAP.radius - 6, at.y - MAP.radius + 4, Tex.Guide).setScale(0.38 * guideScale(this));

    const total = starTotal(place);
    const found = Math.min(progress.starsIn(place.id), total);
    for (let i = 0; i < total; i++) {
      const d = mapDotAt(i, total);
      this.add
        .circle(at.x + d.dx, at.y + d.dy, MAP.dot.r, i < found ? Palette.gold : Palette.white)
        .setStrokeStyle(3, Palette.ink, i < found ? 1 : 0.4)
        .setName(`map-dot-${place.id}-${i}`);
    }

    this.onTap(disc, () => {
      sound.play(Tones.tap);
      this.go(place.id);
    });
  }

  /**
   * A tap is a press and a release on the same thing. Acting on the press alone
   * closed the map while the finger was still down, and the release then landed
   * on whatever was under it in the place behind (a signpost, a game sign): the
   * child picked Letters and the guide walked to Counting.
   */
  private onTap(target: Phaser.GameObjects.GameObject, act: () => void): void {
    target.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      this.pressed = target;
    });
    target.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
      const tapped = this.pressed === target;
      this.pressed = undefined;
      if (tapped) act();
    });
  }

  /** Close the map, then walk to the place (hub) or jump there (anywhere else). */
  private go(id: string): void {
    const { nav } = services(this);
    const inHub = nav.place.scene === SceneKey.Hub;
    // A game open over the hub (the season tree; in the lantern look a small place's games) is
    // put away first: the hub was already paused under it, so it is not in `paused`.
    const overHub = inHub && this.paused.includes(SceneKey.Activity);
    this.close();
    if (overHub) {
      this.scene.stop(SceneKey.Activity);
      this.scene.resume(SceneKey.Hub);
    }
    if (inHub) (this.scene.get(SceneKey.Hub) as HubScene).goToPlace(id);
    else nav.jumpTo(id);
  }

  private close(): void {
    if (this.scene.isActive(SceneKey.Geo) || this.scene.isPaused(SceneKey.Geo)) this.scene.stop(SceneKey.Geo);
    for (const key of this.paused) this.scene.resume(key);
    this.paused = [];
    markState('map', '0');
    this.scene.stop();
  }
}
