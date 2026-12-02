import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { Palette } from '../core/palette';
import { Tones } from '../core/sound';
import { SceneKey, stickerSlots, WORLDS, type StickerArt } from '../core/worlds';
import { SHELF } from '../core/finds';
import type { XmasColor } from '../core/activities/rules';
import { COLOR, drawOrnament } from './activities/shapes';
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
  'letter-flower': Tex.LetterFlower,
  'letter-block': Tex.LetterBlock,
  'letter-wheel': Tex.LetterWheel,
  frog: Tex.Frog,
  'bubble-letter': Tex.BubbleLetter,
  'holiday-block': Tex.HolidayBlock,
  'ornament-basket': Tex.OrnamentBasket,
  wreath: Tex.Wreath,
  pouch: Tex.Pouch,
  'dreidel-letters': Tex.DreidelLetters,
  mazao: Tex.Mazao,
  muhindi: Tex.Muhindi,
};

const PAGE = { width: 1000, height: 660 };
type BookPage = 'stickers' | 'finds';
/** Shelf spacing, and how big a thing on the shelf is. */
const SHELF_GAP = 175;
const SHELF_ITEM = 96;

/** Shelf item -> picture (ornaments are drawn in their color instead, see shelfArt). */
const SHELF_TEX: Record<string, string> = {
  pinecone: Tex.Pinecone,
  holly: Tex.Holly,
  gelt: Tex.Gelt,
  'letter-nun': Tex.LetterNun,
  'letter-gimel': Tex.LetterGimel,
  'letter-hei': Tex.LetterHei,
  'letter-shin': Tex.LetterShin,
  apple: Tex.Apple,
  banana: Tex.Banana,
  carrot: Tex.Carrot,
  greens: Tex.Greens,
  wheat: Tex.Wheat,
  corn: Tex.Corn,
};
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
 * so a child can see what is still to find. No reading needed. A second page,
 * behind the basket tab, is the "My finds" shelf.
 */
export class StickerBookScene extends Phaser.Scene {
  /** Only the scenes this book paused get resumed (a world under an open activity stays paused). */
  private paused: string[] = [];
  private page: BookPage = 'stickers';
  private content: Phaser.GameObjects.Container | null = null;
  private frame = { left: 0, top: 0 };
  private tabs = {} as Record<BookPage, Phaser.GameObjects.Container>;

  constructor() {
    super(SceneKey.Book);
  }

  create(): void {
    const { lines } = services(this);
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

    // Two pages, picked with the tabs at the top: stickers (the book) and the "My finds" shelf (the basket).
    this.frame = { left, top };
    this.tabs = {
      stickers: this.addTab(left + 70, top + 60, Tex.Book, 'stickers'),
      finds: this.addTab(left + 200, top + 60, Tex.CollectBasket, 'finds'),
    };
    this.showPage('stickers');

    const closeBtn = this.add
      .image(left + PAGE.width - 20, top + 20, Tex.Close)
      .setName('book-close')
      .setInteractive({ useHandCursor: true }); // 88x88
    closeBtn.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.close());

    // Open with a little pop.
    this.cameras.main.setAlpha(0);
    this.tweens.add({ targets: this.cameras.main, alpha: 1, duration: 160 });

    lines.say(services(this).progress.totalStars > 0 ? line('guide.book.open') : line('guide.book.empty'));
    markState('book', 'open');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('book', 'closed'));
  }

  private addTab(x: number, y: number, tex: string, page: BookPage): Phaser.GameObjects.Container {
    const back = this.add.circle(0, 0, 50, Palette.sun).setStrokeStyle(6, Palette.sunDark);
    const icon = this.add.image(0, 0, tex);
    icon.setScale(Math.min(80 / icon.width, 80 / icon.height));
    const tab = this.add.container(x, y, [back, icon]).setSize(100, 100).setName(`book-tab-${page}`).setInteractive({ useHandCursor: true }); // 100x100
    tab.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (this.page === page) return;
      services(this).sound.play(Tones.tap);
      this.showPage(page);
      const { lines, progress } = services(this);
      if (page === 'finds') lines.say(progress.findCount > 0 ? line('guide.finds.open') : line('guide.finds.empty'));
      else lines.say(progress.totalStars > 0 ? line('guide.book.open') : line('guide.book.empty'));
    });
    return tab;
  }

  /** Draw one page (the old one goes away); the tab of the page on show is lit. */
  private showPage(page: BookPage): void {
    this.page = page;
    this.content?.destroy();
    this.content = this.add.container(0, 0);
    for (const [key, tab] of Object.entries(this.tabs) as [BookPage, Phaser.GameObjects.Container][]) {
      (tab.getAt(0) as Phaser.GameObjects.Arc).setFillStyle(Palette.sun, key === page ? 1 : 0);
      (tab.getAt(0) as Phaser.GameObjects.Arc).setStrokeStyle(6, key === page ? Palette.sunDark : Palette.snowShade);
      tab.setAlpha(key === page ? 1 : 0.7);
    }
    if (page === 'stickers') this.drawStickers();
    else this.drawShelf();
    markState('bookPage', page);
  }

  /** One row per world, one sticker per activity: shiny when earned, a dashed spot when not. */
  private drawStickers(): void {
    const { left, top } = this.frame;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.content!.add(o);
      return o;
    };
    const { progress, lines, sound } = services(this);
    const slots = stickerSlots();
    let earned = 0;
    WORLDS.forEach((world, row) => {
      const y = top + 170 + row * (CELL + 10);
      // The world's door color starts its row, the same color as its door in the hub.
      add(this.add.circle(left + 70, y, 30, world.door).setStrokeStyle(6, Palette.white));
      const inRow = slots.filter((s) => s.worldId === world.id);
      const step = inRow.length > 1 ? Math.min(CELL, ROW_SPAN / (inRow.length - 1)) : CELL;
      const size = step / CELL;
      inRow.forEach((slot, col) => {
        const x = left + 190 + col * step;
        if (!progress.isDone(slot.worldId, slot.activityId)) {
          add(this.add.image(x, y, Tex.StickerSlot).setScale(size).setName(`slot-${slot.worldId}-${slot.activityId}`));
          return;
        }
        earned++;
        const texKey = STICKER_TEX[slot.art];
        const { width, height } = artSize(texKey);
        const art = this.add.image(0, 0, texKey).setScale(Math.min(ART_BOX / width, ART_BOX / height));
        const sticker = add(
          this.add
            .container(x, y, [this.add.image(0, 0, Tex.Sticker), art])
            .setSize(128, 128)
            .setAngle(col % 2 ? 4 : -4)
            .setScale(size)
            .setName(`sticker-${slot.worldId}-${slot.activityId}`)
            .setInteractive({ useHandCursor: true }),
        );
        sticker.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
          sound.play(Tones.sparkle);
          lines.say(line('guide.sticker.tap'));
          this.tweens.add({
            targets: sticker,
            angle: { from: -12, to: 12 },
            scale: 1.15,
            duration: 120,
            yoyo: true,
            repeat: 1,
          });
        });
      });
    });
    markState('stickers', earned);
  }

  /**
   * The "My finds" shelf: one wooden shelf per world, with a place for every
   * kind of thing its hunts collect. Found things stand on the shelf and hop
   * when tapped; the rest are dashed spots, like the stickers.
   */
  private drawShelf(): void {
    const { left, top } = this.frame;
    const { progress, lines, sound } = services(this);
    const c = this.content!;
    let found = 0;
    SHELF.forEach((row, r) => {
      const world = WORLDS.find((w) => w.id === row.worldId);
      const base = top + 250 + r * SHELF_GAP; // the top of the plank: things stand on it
      if (world) c.add(this.add.circle(left + 70, base - 50, 30, world.door).setStrokeStyle(6, Palette.white));
      const plank = this.add.graphics();
      plank.fillStyle(Palette.wood, 1).fillRoundedRect(left + 130, base, PAGE.width - 170, 22, 10);
      plank.lineStyle(5, Palette.ink, 1).strokeRoundedRect(left + 130, base, PAGE.width - 170, 22, 10);
      c.add(plank);
      const step = (PAGE.width - 230) / Math.max(1, row.items.length - 1);
      row.items.forEach((id, k) => {
        const x = left + 175 + k * step;
        const y = base - SHELF_ITEM / 2 - 4;
        if (!progress.hasFind(id)) {
          c.add(this.add.image(x, y, Tex.StickerSlot).setScale(0.62).setName(`find-slot-${id}`));
          return;
        }
        found++;
        const item = this.add
          .container(x, y, [this.shelfArt(id)])
          .setName(`find-${id}`)
          .setSize(SHELF_ITEM, SHELF_ITEM)
          .setInteractive({ useHandCursor: true }); // 96x96
        item.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
          sound.play(Tones.sparkle);
          lines.say(line('guide.finds.tap'));
          this.tweens.add({
            targets: item,
            y: y - 30,
            angle: { from: -8, to: 8 },
            duration: 160,
            yoyo: true,
            ease: 'Quad.easeOut',
            onComplete: () => item.setAngle(0),
          });
        });
        c.add(item);
      });
    });
    markState('finds', found);
  }

  /** A shelf item's picture, centred on (0, 0) and about SHELF_ITEM px at its longest. */
  private shelfArt(id: string): Phaser.GameObjects.GameObject {
    if (id.startsWith('ornament-')) {
      const g = this.add.graphics();
      drawOrnament(g, 0, 8, 30, COLOR[id.slice('ornament-'.length) as XmasColor]);
      return g;
    }
    const img = this.add.image(0, 0, SHELF_TEX[id]);
    return img.setScale(Math.min(SHELF_ITEM / img.width, SHELF_ITEM / img.height));
  }

  close(): void {
    services(this).sound.play(Tones.tap);
    for (const key of this.paused) if (this.scene.isPaused(key)) this.scene.resume(key);
    this.paused = [];
    this.scene.stop();
  }
}
