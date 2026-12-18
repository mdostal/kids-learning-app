import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { Palette } from '../core/palette';
import { Tones } from '../core/sound';
import { SceneKey, stickerSlots, WORLDS, zonesOf, type StickerSlot } from '../core/worlds';
import { DAILY_SHELF, SHELF, type ShelfRow } from '../core/finds';
import { TREASURE_KINDS, WORLD_TREASURES } from '../core/lantern/worldTreasures';
import { ERRANDS } from '../core/lantern/errands';
import { heldProp, STORIES } from '../core/lantern/stories';
import { treasureArt } from './treasureArt';
import { errandKeepsakeArt, storyKeepsakeArt } from './storyArt';
import { drawLeaf, drawThing } from './activities/WoodsShoreViews';
import type { LeafShape } from '../core/activities/finds/woods';
import type { HUNT_THINGS } from '../core/activities/finds/shore';
import { critterSpots, DAILY_ITEMS, HUB_ID, HUB_STICKERS } from '../core/activities/finds/everywhere';
import type { XmasColor } from '../core/activities/rules';
import { COLOR, drawOrnament } from './activities/shapes';
import { markState, services } from '../services';
import { artSize, Tex } from './textures';
import { STICKER_TEX } from './stickers';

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
  firefly: Tex.Firefly,
  'shell-small': Tex.Shell,
  'shell-medium': Tex.Shell,
  'shell-large': Tex.Shell,
  starfish: Tex.Starfish,
  crab: Tex.Crab,
  snail: Tex.Snail,
  // The learning walks (K15) shelve their sticker's picture.
  'letter-leaf': Tex.LetterLeaf,
  'shape-sign': Tex.ShapeSign,
  'sound-basket': Tex.SoundBasket,
  'season-tree': Tex.SeasonTree,
  checklist: Tex.Checklist,
  'rhyme-basket': Tex.RhymeBasket,
  'treasure-chest': Tex.TreasureChest,
  // The hub's daily finds: each one's picture has the item's own name.
  ...Object.fromEntries(DAILY_ITEMS.map((item) => [`daily-${item}`, item])),
};
/** Shells on the shelf are one picture at three sizes. */
const SHELF_SCALE: Record<string, number> = { 'shell-small': 0.5, 'shell-medium': 0.75 };
const CELL = 140;
/** A row's stickers fit between its color dot and the page's right edge; long rows squeeze together and shrink a little. */
const ROW_SPAN = PAGE.width - 190 - 80;
/** The art inside a sticker fits this box (the sticker backing is 128 px). */
const ART_BOX = 84;
/** Sticker rows on one page of the book; more worlds turn over to the next page (the arrows). */
const ROWS_PER_PAGE = 5;
const ROW_STEP = (PAGE.height - 170 - 90) / (ROWS_PER_PAGE - 1);
/** Shelves on one page of the "My finds" side. */
const SHELVES_PER_PAGE = 3;

/** A sticker row: a world (or the hub), its door color, and its sticker slots. */
interface StickerRow {
  id: string;
  color: number;
  slots: readonly StickerSlot[];
}

/** The finds side's pages: the worlds' shelves three to a page, then the hub's daily finds, then the critter parade, then the world's treasures, then stories. */
type ShelfPage = { kind: 'shelves'; rows: readonly ShelfRow[] } | { kind: 'daily' } | { kind: 'critters' } | { kind: 'treasures' } | { kind: 'stories' };

function chunk<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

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
  /** Which page of the current side is showing (the arrows turn it). */
  private sub = 0;
  private arrows = {} as Record<'prev' | 'next', Phaser.GameObjects.Container>;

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
      // Only a tap outside the page closes the book. Phaser picks the top thing under a finger from what the
      // camera last drew, and this camera has drawn nothing in its first moment (it fades in from clear), so
      // a tap on the page then reaches this shade instead of the page; the place of the tap is what decides.
      .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => {
        if (!onPage.contains(p.worldX, p.worldY)) this.close();
      });

    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2 + 30;
    const left = cx - PAGE.width / 2;
    const top = cy - PAGE.height / 2;
    const onPage = new Phaser.Geom.Rectangle(left, top, PAGE.width, PAGE.height);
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
    this.arrows = { prev: this.addArrow(left - 6, cy, -1), next: this.addArrow(left + PAGE.width + 6, cy, 1) };
    this.showPage('stickers');

    const closeBtn = this.add
      .image(left + PAGE.width - 20, top + 78, Tex.Close)
      .setDisplaySize(112, 112)
      .setName('book-close')
      .setInteractive({ useHandCursor: true });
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
      this.sub = 0;
      this.showPage(page);
      const { lines, progress } = services(this);
      if (page === 'finds') lines.say(progress.findCount > 0 ? line('guide.finds.open') : line('guide.finds.empty'));
      else lines.say(progress.totalStars > 0 ? line('guide.book.open') : line('guide.book.empty'));
    });
    return tab;
  }

  /** A round arrow button on the page's edge that turns to the next (or last) page of this side. */
  private addArrow(x: number, y: number, dir: 1 | -1): Phaser.GameObjects.Container {
    const back = this.add.circle(0, 0, 44, Palette.sun).setStrokeStyle(6, Palette.sunDark);
    const tri = this.add.graphics();
    tri.fillStyle(Palette.ink, 1);
    // Optical horizontal nudge (+2 * dir) keeps the triangle visually centered inside the r=44 disc.
    tri.fillTriangle(-12 * dir, -18, -12 * dir, 18, 16 * dir, 0);
    const btn = this.add
      .container(x, y, [back, tri])
      .setSize(96, 96)
      .setName(dir > 0 ? 'book-next' : 'book-prev')
      .setInteractive({ useHandCursor: true }); // 96x96
    btn.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      const next = this.sub + dir;
      if (next < 0 || next >= this.pageCount()) return;
      services(this).sound.play(Tones.tap);
      this.sub = next;
      this.showPage(this.page);
    });
    return btn;
  }

  private stickerPages(): StickerRow[][] {
    const slots = stickerSlots();
    const rows: StickerRow[] = WORLDS.map((w) => ({ id: w.id, color: w.door, slots: slots.filter((s) => s.worldId === w.id) }));
    rows.push({ id: HUB_ID, color: Palette.sun, slots: HUB_STICKERS });
    return chunk(rows, ROWS_PER_PAGE);
  }

  private shelfPages(): ShelfPage[] {
    return [...chunk(SHELF, SHELVES_PER_PAGE).map((rows): ShelfPage => ({ kind: 'shelves', rows })), { kind: 'daily' }, { kind: 'critters' }, { kind: 'treasures' }, { kind: 'stories' }];
  }

  private pageCount(): number {
    return this.page === 'stickers' ? this.stickerPages().length : this.shelfPages().length;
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
    const count = this.pageCount();
    this.sub = Math.min(this.sub, count - 1);
    if (page === 'stickers') this.drawStickers(this.stickerPages()[this.sub]);
    else {
      const p = this.shelfPages()[this.sub];
      if (p.kind === 'shelves') this.drawShelf(p.rows);
      else if (p.kind === 'daily') this.drawDaily();
      else if (p.kind === 'critters') this.drawCritters();
      else if (p.kind === 'treasures') this.drawTreasures();
      else this.drawStories();
      markState('finds', services(this).progress.findCount);
      markState('bookKind', p.kind);
    }
    this.arrows.prev.setVisible(this.sub > 0);
    this.arrows.next.setVisible(this.sub < count - 1);
    this.drawPageDots(count);
    markState('bookPage', page);
    markState('bookSub', this.sub);
  }

  /** Little dots at the page's foot, one per page of this side, the one showing filled. */
  private drawPageDots(count: number): void {
    if (count < 2) return;
    const { left, top } = this.frame;
    for (let i = 0; i < count; i++) {
      const x = left + PAGE.width / 2 + (i - (count - 1) / 2) * 30;
      this.content!.add(this.add.circle(x, top + PAGE.height - 24, 9, i === this.sub ? Palette.sunDark : Palette.snowShade));
    }
  }

  /** One row per world (and the hub's own row last), one sticker per activity: shiny when earned, a dashed spot when not. */
  private drawStickers(rows: readonly StickerRow[]): void {
    const { left, top } = this.frame;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.content!.add(o);
      return o;
    };
    const { progress, lines, sound } = services(this);
    rows.forEach((world, row) => {
      const y = top + 170 + row * ROW_STEP;
      // The world's door color starts its row, the same color as its door in the hub (the hub's row is sunny).
      add(this.add.circle(left + 70, y, Math.min(30, ROW_STEP / 3), world.color).setStrokeStyle(6, Palette.white));
      const inRow = world.slots;
      const step = inRow.length > 1 ? Math.min(CELL, ROW_SPAN / (inRow.length - 1)) : CELL;
      const size = Math.min(step, ROW_STEP - 10) / CELL;
      inRow.forEach((slot, col) => {
        const x = left + 190 + col * step;
        if (!progress.isDone(slot.worldId, slot.activityId)) {
          add(this.add.image(x, y, Tex.StickerSlot).setScale(size).setName(`slot-${slot.worldId}-${slot.activityId}`));
          return;
        }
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
    // Every sticker earned, on all pages (the tests and the grown-up read this).
    markState('stickers', [...stickerSlots(), ...HUB_STICKERS].filter((sl) => progress.isDone(sl.worldId, sl.activityId)).length);
  }

  /**
   * The "My finds" shelf: one wooden shelf per world, with a place for every
   * kind of thing its hunts collect. Found things stand on the shelf and hop
   * when tapped; the rest are dashed spots, like the stickers.
   */
  private drawShelf(rows: readonly ShelfRow[]): void {
    const { left, top } = this.frame;
    const c = this.content!;
    rows.forEach((row, r) => {
      const world = WORLDS.find((w) => w.id === row.worldId);
      const base = top + 250 + r * SHELF_GAP; // the top of the plank: things stand on it
      if (world) c.add(this.add.circle(left + 70, base - 50, 30, world.door).setStrokeStyle(6, Palette.white));
      this.drawPlank(left + 130, base, PAGE.width - 170);
      const step = (PAGE.width - 230) / Math.max(1, row.items.length - 1);
      row.items.forEach((id, k) => this.addShelfItem(id, left + 175 + k * step, base - SHELF_ITEM / 2 - 4, 1));
    });
  }

  private drawPlank(x: number, y: number, width: number): void {
    const plank = this.add.graphics();
    plank.fillStyle(Palette.wood, 1).fillRoundedRect(x, y, width, 22, 10);
    plank.lineStyle(5, Palette.ink, 1).strokeRoundedRect(x, y, width, 22, 10);
    this.content!.add(plank);
  }

  /** A place on the shelf: the find itself (it hops when tapped) once it is found, a dashed spot before. */
  private addShelfItem(id: string, x: number, y: number, size: number): void {
    const { progress, lines, sound } = services(this);
    const c = this.content!;
    if (!progress.hasFind(id)) {
      c.add(this.add.image(x, y, Tex.StickerSlot).setScale(0.62 * size).setName(`find-slot-${id}`));
      return;
    }
    const item = this.add
      .container(x, y, [this.shelfArt(id)])
      .setName(`find-${id}`)
      .setScale(size)
      .setSize(SHELF_ITEM, SHELF_ITEM)
      .setInteractive({ useHandCursor: true }); // 96x96 at full size, never under 72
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
  }

  /** The hub's daily finds: thirty places on three sunny shelves. */
  private drawDaily(): void {
    const { left, top } = this.frame;
    this.content!.add(this.add.circle(left + 70, top + 200, 30, Palette.sun).setStrokeStyle(6, Palette.white));
    chunk(DAILY_SHELF, 10).forEach((items, r) => {
      const base = top + 250 + r * SHELF_GAP;
      this.drawPlank(left + 130, base, PAGE.width - 170);
      const step = (PAGE.width - 230) / (items.length - 1);
      items.forEach((id, k) => this.addShelfItem(id, left + 175 + k * step, base - 40, 0.75));
    });
  }

  /**
   * The critter parade, which doubles as a picture map of the zones: a patch
   * per world in its door color, with a place for the critter of each zone.
   */
  private drawCritters(): void {
    const { left, top } = this.frame;
    const critters = critterSpots(WORLDS);
    const cols = 3;
    const cellW = (PAGE.width - 80) / cols;
    const cellH = 150;
    WORLDS.forEach((w, i) => {
      const x = left + 40 + (i % cols) * cellW;
      const y = top + 130 + Math.floor(i / cols) * (cellH + 15);
      const patch = this.add.graphics();
      patch.fillStyle(w.door, 0.3).fillRoundedRect(x + 6, y, cellW - 12, cellH, 24);
      this.content!.add(patch);
      const mine = critters.filter((c) => c.worldId === w.id);
      const zones = zonesOf(w).length;
      const step = (cellW - 12) / zones;
      mine.forEach((c, k) => this.addShelfItem(c.id, x + 6 + step * (k + 0.5), y + cellH / 2, 0.8));
    });
  }

  /**
   * The world's treasures (W12, PANT-1781): one plank per kind, a place for every
   * coin, ring and star lying across the home world. Picked-up treasures stand on
   * the plank and hop when tapped; the rest are dashed spots, like the finds.
   */
  private drawTreasures(): void {
    const { left, top } = this.frame;
    const { progress, lines, sound } = services(this);
    const c = this.content!;
    c.add(this.add.circle(left + 70, top + 200, 30, Palette.sun).setStrokeStyle(6, Palette.white));
    TREASURE_KINDS.forEach((kind, r) => {
      const items = WORLD_TREASURES.filter((t) => t.kind === kind);
      const base = top + 250 + r * SHELF_GAP;
      this.drawPlank(left + 130, base, PAGE.width - 170);
      const step = (PAGE.width - 230) / Math.max(1, items.length - 1);
      items.forEach((t, k) => {
        const x = left + 175 + k * step;
        const y = base - SHELF_ITEM / 2 - 4;
        if (!progress.hasTreasure(t.id)) {
          c.add(this.add.image(x, y, Tex.StickerSlot).setScale(0.62).setName(`treasure-slot-${t.id}`));
          return;
        }
        const item = this.add
          .container(x, y, [treasureArt(this, kind, SHELF_ITEM * 0.9)])
          .setName(`treasure-${t.id}`)
          .setSize(SHELF_ITEM, SHELF_ITEM)
          .setInteractive({ useHandCursor: true });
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
    markState('treasures', progress.treasureCount);
    markState('treasurePage', WORLD_TREASURES.filter((t) => progress.hasTreasure(t.id)).map((t) => t.id).join(' ') || 'none');
  }

  /**
   * The "Stories" page (PANT-2382): one keepsake sticker per story (Story 1's pair
   * of mittens first), then one per errand (PANT-2651: the firefly lantern). Earned
   * keepsakes shine and wiggle when tapped; the rest are dashed empty spots.
   */
  private drawStories(): void {
    const { left, top } = this.frame;
    const { progress, lines, sound } = services(this);
    const c = this.content!;
    c.add(this.add.circle(left + 70, top + 200, 30, Palette.berry).setStrokeStyle(6, Palette.white));
    const base = top + 250;
    this.drawPlank(left + 130, base, PAGE.width - 170);
    // Story keepsakes first, then the errands' (PANT-2651).
    let play: Phaser.GameObjects.Container | undefined;
    const storyEarned = new Set(progress.storyKeepsakes);
    const errandEarned = new Set(progress.errandKeepsakes);
    const items = [
      ...STORIES.map((s) => ({ id: s.id, earned: storyEarned.has(s.id), art: () => storyKeepsakeArt(this, s.keepsake, ART_BOX * 0.9) })),
      ...ERRANDS.map((e) => ({ id: e.id, earned: errandEarned.has(e.id), art: () => errandKeepsakeArt(this, e.keepsake, ART_BOX * 0.9) })),
    ];
    const step = (PAGE.width - 230) / Math.max(1, items.length - 1);
    items.forEach((item, k) => {
      const x = items.length === 1 ? left + 220 : left + 175 + k * step;
      const y = base - SHELF_ITEM / 2 - 4;
      if (!item.earned) {
        c.add(this.add.image(x, y, Tex.StickerSlot).setScale(0.75).setName(`story-slot-${item.id}`));
        return;
      }
      const sticker = this.add
        .container(x, y, [this.add.image(0, 0, Tex.Sticker).setScale(0.85), item.art()])
        .setName(`story-sticker-${item.id}`)
        .setSize(120, 120)
        .setAngle(k % 2 ? 4 : -4)
        .setInteractive({ useHandCursor: true });
      sticker.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        sound.play(Tones.sparkle);
        play?.destroy();
        const story = STORIES.find(s => s.id === item.id);
        const hub = this.scene.get(SceneKey.Hub);
        if (story && !heldProp(progress.child.stories ?? {}) && progress.storyProgress(item.id)?.beat === story.beats.length &&
            this.paused.includes(SceneKey.Hub) && hub.events.listenerCount('story-replay')) {
          const disc = this.add.circle(0, 0, 46, 0x308977).setStrokeStyle(6, Palette.white);
          const arrow = this.add.triangle(3, 0, 0, 0, 0, 42, 34, 21, Palette.white);
          play = this.add.container(x, y+130, [disc, arrow]).setSize(100,100).setInteractive({useHandCursor:true});
          c.add(play);
          play.once('pointerdown', () => {
            progress.replayStory(item.id);
            this.close();
            hub.events.emit('story-replay', story.beats[0].node);
          });
        }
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
      c.add(sticker);
    });
    markState('storyKeepsakes', progress.storyKeepsakes.join(' ') || 'none');
    markState('errandKeepsakes', progress.errandKeepsakes.join(' ') || 'none');
  }

  /** A shelf item's picture, centred on (0, 0) and about SHELF_ITEM px at its longest. */
  private shelfArt(id: string): Phaser.GameObjects.GameObject {
    if (id.startsWith('ornament-')) {
      const g = this.add.graphics();
      drawOrnament(g, 0, 8, 30, COLOR[id.slice('ornament-'.length) as XmasColor]);
      return g;
    }
    // Leaves and toys are drawn in code, the same as in their activities (a green leaf; a red toy with the red mark).
    if (id.startsWith('leaf-')) return drawLeaf(this.add.graphics(), id.slice('leaf-'.length) as LeafShape, COLOR.green, SHELF_ITEM * 0.9);
    if (id.startsWith('toy-')) return drawThing(this.add.graphics(), id.slice('toy-'.length) as (typeof HUNT_THINGS)[number], 'red', SHELF_ITEM * 0.9);
    if (id.startsWith('critter-')) {
      const c = critterSpots(WORLDS).find((s) => s.id === id)!;
      const img = this.add.image(0, 0, `critter-${c.art}`);
      return img.setScale(Math.min(SHELF_ITEM / img.width, SHELF_ITEM / img.height));
    }
    const img = this.add.image(0, 0, SHELF_TEX[id]);
    return img.setScale(Math.min(SHELF_ITEM / img.width, SHELF_ITEM / img.height) * (SHELF_SCALE[id] ?? 1));
  }

  close(): void {
    services(this).sound.play(Tones.tap);
    for (const key of this.paused) if (this.scene.isPaused(key)) this.scene.resume(key);
    this.paused = [];
    this.scene.stop();
  }
}
