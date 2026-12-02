import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { Palette } from '../core/palette';
import { Tones } from '../core/sound';
import { SceneKey, stickerSlots, WORLDS, type StickerArt } from '../core/worlds';
import { markState, services } from '../services';
import { artSize, Tex } from './textures';

const STICKER_TEX: Record<StickerArt, string> = {
  star: Tex.Star,
  flower: Tex.Flower,
  tree: Tex.Tree,
  bush: Tex.Bush,
  door: Tex.Door,
  'home-door': Tex.HomeDoor,
  'fir-tree': Tex.FirTree,
  ornament: Tex.Ornament,
  present: Tex.Present,
  snowman: Tex.Snowman,
  sled: Tex.Sled,
  kinara: Tex.Kinara,
  corn: Tex.Corn,
  basket: Tex.Basket,
  'unity-cup': Tex.UnityCup,
  mkeka: Tex.Mkeka,
  'menorah-lit': Tex.MenorahLit,
  dreidel: Tex.Dreidel,
  'latke-plate': Tex.LatkePlate,
  crayon: Tex.Crayon,
  'ornament-basket': Tex.OrnamentBasket,
  wreath: Tex.Wreath,
  pouch: Tex.Pouch,
  'dreidel-letters': Tex.DreidelLetters,
  mazao: Tex.Mazao,
  muhindi: Tex.Muhindi,
};

const PAGE = { width: 1000, height: 660 };
const CELL = 140;
/** A row's stickers fit between its color dot and the page's right edge; long rows squeeze together and shrink a little. */
const ROW_SPAN = PAGE.width - 190 - 80;
/** The art inside a sticker fits this box (the sticker backing is 128 px). */
const ART_BOX = 84;

/** Scenes the book opens over; they pause while it is open. */
const WALK_SCENES = [SceneKey.Hub, SceneKey.World, SceneKey.Activity] as const;

/**
 * The sticker book: one row per world, one sticker per activity. Earned
 * stickers are shiny and wiggle when tapped; the rest are dashed empty spots,
 * so a child can see what is still to find. No reading needed.
 */
export class StickerBookScene extends Phaser.Scene {
  /** Only the scenes this book paused get resumed (a world under an open activity stays paused). */
  private paused: string[] = [];

  constructor() {
    super(SceneKey.Book);
  }

  create(): void {
    const { progress, lines, sound } = services(this);
    this.paused = WALK_SCENES.filter((key) => this.scene.isActive(key));
    for (const key of this.paused) this.scene.pause(key);

    // Dim the place behind and catch every tap, so nothing reaches the walk scene.
    this.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.ink, 0.45)
      .setOrigin(0)
      .setInteractive()
      .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.close());

    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2 + 30;
    const left = cx - PAGE.width / 2;
    const top = cy - PAGE.height / 2;
    const page = this.add.graphics();
    page.fillStyle(Palette.wood, 1).fillRoundedRect(left - 14, top - 14, PAGE.width + 28, PAGE.height + 28, 40);
    page.fillStyle(Palette.cream, 1).fillRoundedRect(left, top, PAGE.width, PAGE.height, 30);
    // The page itself swallows taps (tapping outside it closes the book).
    this.add.zone(cx, cy, PAGE.width, PAGE.height).setInteractive();
    this.add.image(left + 70, top + 60, Tex.Book).setScale(0.8);

    const slots = stickerSlots();
    let earned = 0;
    WORLDS.forEach((world, row) => {
      const y = top + 170 + row * (CELL + 10);
      // The world's door color starts its row, the same color as its door in the hub.
      this.add.circle(left + 70, y, 30, world.door).setStrokeStyle(6, Palette.white);
      const inRow = slots.filter((s) => s.worldId === world.id);
      const step = inRow.length > 1 ? Math.min(CELL, ROW_SPAN / (inRow.length - 1)) : CELL;
      const size = step / CELL;
      inRow.forEach((slot, col) => {
        const x = left + 190 + col * step;
        if (!progress.isDone(slot.worldId, slot.activityId)) {
          this.add.image(x, y, Tex.StickerSlot).setScale(size).setName(`slot-${slot.worldId}-${slot.activityId}`);
          return;
        }
        earned++;
        const texKey = STICKER_TEX[slot.art];
        const { width, height } = artSize(texKey);
        const art = this.add.image(0, 0, texKey).setScale(Math.min(ART_BOX / width, ART_BOX / height));
        const sticker = this.add
          .container(x, y, [this.add.image(0, 0, Tex.Sticker), art])
          .setSize(128, 128)
          .setAngle(col % 2 ? 4 : -4)
          .setScale(size)
          .setName(`sticker-${slot.worldId}-${slot.activityId}`)
          .setInteractive({ useHandCursor: true });
        sticker.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
          sound.play(Tones.sparkle);
          lines.say(line('guide.sticker.tap'));
          this.tweens.add({ targets: sticker, angle: { from: -12, to: 12 }, scale: 1.15, duration: 120, yoyo: true, repeat: 1 });
        });
      });
    });

    const closeBtn = this.add
      .image(left + PAGE.width - 20, top + 20, Tex.Close)
      .setName('book-close')
      .setInteractive({ useHandCursor: true }); // 88x88
    closeBtn.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.close());

    // Open with a little pop.
    this.cameras.main.setAlpha(0);
    this.tweens.add({ targets: this.cameras.main, alpha: 1, duration: 160 });

    lines.say(earned > 0 ? line('guide.book.open') : line('guide.book.empty'));
    markState('stickers', earned);
    markState('book', 'open');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('book', 'closed'));
  }

  close(): void {
    services(this).sound.play(Tones.tap);
    for (const key of this.paused) if (this.scene.isPaused(key)) this.scene.resume(key);
    this.paused = [];
    this.scene.stop();
  }
}
