import Phaser from 'phaser';
import { line } from '../content';
import { BOOK, BOOK_PAGE_HEADER, bookCell, bookGrid, FINDS_SHELF, GAME_HEIGHT, GAME_WIDTH, touchTargetSize } from '../core/layout';
import { reducedMotion } from '../core/motion';
import { Palette, PaletteHex } from '../core/palette';
import { findPlace } from '../core/places';
import { Tones } from '../core/sound';
import { SceneKey, stickerSlots, WORLDS, zonesOf, type StickerSlot } from '../core/worlds';
import { DAILY_SHELF, SHELF, type ShelfRow } from '../core/finds';
import { TREASURE_KINDS, WORLD_TREASURES } from '../core/lantern/worldTreasures';
import { ERRANDS } from '../core/lantern/errands';
import { heldProp, STORIES } from '../core/lantern/stories';
import { signKey } from '../core/lantern/assets';
import { spotFor } from '../core/lantern/homeMap';
import { spotForActivity } from '../core/lantern/signRooms';
import { treasureArt } from './treasureArt';
import { errandKeepsakeArt, storyKeepsakeArt } from './storyArt';
import { drawLeaf, drawThing } from './activities/WoodsShoreViews';
import type { LeafShape } from '../core/activities/finds/woods';
import type { HUNT_THINGS } from '../core/activities/finds/shore';
import { critterSpots, DAILY_ITEMS, HUB_ID, HUB_STICKERS } from '../core/activities/finds/everywhere';
import type { XmasColor } from '../core/activities/rules';
import { COLOR, drawOrnament } from './activities/shapes';
import { markState, services } from '../services';
import { tapNudge } from './tapNudge';
import { bookPlaces, stickerNameLine, type PlaceTab } from '../core/book';
import { HudTex } from './hudArt';
import { addPlacePicture } from './placePicture';
import { artSize, Tex } from './textures';
import { STICKER_TEX } from './stickers';
import { addStickerImage, ensureLoaded, hasStickerPicture, PlayPages } from './stickerPlay';
import { sheetsFor, themedSticker } from '../core/stickerPlay';
import { FOCUS } from '../core/mirrorLayout';
import { mirror } from '../ui/a11yMirrors';
import { thereAndBack } from './steady';

/** A find's or keepsake's id as a few spoken-style words for its mirror ("leaf-oak" reads "leaf oak"). */
function idWords(id: string): string {
  return id.replace(/^(critter|toy|leaf|ornament|story|errand)-/, '$1 ').replace(/[-_]+/g, ' ');
}

/** The finds side keeps its old page frame inside the sheet (BOOK.finds). */
const PAGE = { width: BOOK.finds.width, height: BOOK.finds.height };
/** The play pages (where it opens), a place's earned stickers ("my stickers"), or the finds. */
type BookPage = 'play' | 'stickers' | 'finds';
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
/** The art inside a sticker fits this box (the sticker backing is 128 px). */
const ART_BOX = 84;
/** Shelves on one page of the "My finds" side. */
const SHELVES_PER_PAGE = 3;
const FONT = '"Baloo 2", "Nunito", ui-rounded, system-ui, sans-serif';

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
 * The sticker book (ui-redo slice 2): a paper sheet with a wooden rim that
 * slides up under the top bar. Across its top, a tab per place (its signpost),
 * then home, then the finds basket. A place's spread shows the place on the
 * left (its sign, its name, what it teaches, and the next sticker to earn,
 * big) and every one of its stickers on the right, at one size: earned ones
 * are shiny and wiggle and say their game's name when tapped; the rest are a
 * faint copy of their own picture, so a child can see what is still to
 * find; the next one glows. No reading needed. The basket tab opens the
 * "My finds" pages. The book is a collection: it has no play buttons.
 */
export class StickerBookScene extends Phaser.Scene {
  /** Only the scenes this book paused get resumed (a world under an open activity stays paused). */
  private paused: string[] = [];
  private page: BookPage = 'stickers';
  /** The open place's tab (an index into bookPlaces()). */
  private place = 0;
  private places: PlaceTab[] = [];
  /** Everything on the sheet: it slides in and out as one. */
  private sheet: Phaser.GameObjects.Container | null = null;
  private content: Phaser.GameObjects.Container | null = null;
  private frame = { left: 0, top: 0 };
  private tabs: Phaser.GameObjects.Container[] = [];
  /** Which page of the finds side is showing (the arrows turn it). */
  private sub = 0;
  private arrows = {} as Record<'prev' | 'next', Phaser.GameObjects.Container>;
  private closing = false;
  /** The play pages, while they show. */
  private play: PlayPages | null = null;
  /** The strip's first tab: back to the play pages. */
  private playTab: Phaser.GameObjects.Container | null = null;
  /** Bumped on every page drawn, so a texture load that finishes late draws nothing over a newer page. */
  private drawn = 0;

  constructor() {
    super(SceneKey.Book);
  }

  /** True while the book slides away after a close: it is going, so the top bar treats it as gone (as the map's). */
  get isClosing(): boolean {
    return this.closing;
  }

  private still(): boolean {
    return reducedMotion(services(this).progress.child.calm);
  }

  create(): void {
    const { progress } = services(this);
    this.paused = WALK_SCENES.filter((key) => this.scene.isActive(key));
    for (const key of this.paused) this.scene.pause(key);
    this.closing = false;
    this.sub = 0;
    this.page = 'play';
    this.play = null;
    this.places = bookPlaces();
    this.place = this.firstEarnedPlace();

    const S = BOOK.sheet;
    const onSheet = new Phaser.Geom.Rectangle(S.left, S.top, S.right - S.left, S.bottom - S.top);
    // Dim the place behind and catch every tap, so nothing reaches the walk scene.
    this.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.ink, 0.45)
      .setOrigin(0)
      .setInteractive()
      // Only a tap outside the sheet closes the book. Phaser picks the top thing under a finger from what the
      // camera last drew, and this camera has drawn nothing in its first moment (it fades in from clear), so
      // a tap on the sheet then reaches this shade instead of the sheet; the place of the tap is what decides.
      .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => {
        if (!onSheet.contains(p.worldX, p.worldY)) this.close();
      });

    const sheet = (this.sheet = this.add.container(0, 0).setName('book-sheet'));
    const P = BOOK.paper;
    const g = this.add.graphics();
    g.fillStyle(Palette.woodDark, 0.35).fillRoundedRect(S.left, S.top + 8, S.right - S.left, S.bottom - S.top, S.radius);
    g.fillStyle(Palette.wood, 1).fillRoundedRect(S.left, S.top, S.right - S.left, S.bottom - S.top, S.radius);
    g.fillStyle(Palette.cream, 1).fillRoundedRect(P.left, P.top, P.right - P.left, P.bottom - P.top, S.radius - S.rim);
    g.lineStyle(4, Palette.potato, 1).strokeRoundedRect(P.left + 2, P.top + 2, P.right - P.left - 4, P.bottom - P.top - 4, S.radius - S.rim - 2);
    sheet.add(g);
    // The sheet itself swallows taps (tapping outside it closes the book).
    sheet.add(this.add.zone((S.left + S.right) / 2, (S.top + S.bottom) / 2, S.right - S.left, S.bottom - S.top).setInteractive());

    this.content = this.add.container(0, 0);
    sheet.add(this.content);
    this.playTab = this.addPlayTab();
    this.tabs = this.places.map((p, i) => this.addTab(i, p));
    this.tabs.push(this.addTab(this.places.length, null));
    this.arrows = { prev: this.addArrow(BOOK.prev.x, BOOK.prev.y, -1), next: this.addArrow(BOOK.next.x, BOOK.next.y, 1) };
    this.addClose();
    // The book opens on the play pages (sticker-playscape).
    this.showPage('play');

    // Slide up from below with a little overshoot (the mockup's sheet), or fade in under reduced motion.
    // data-book says "opening" while it moves and "open" once it has settled, so a tap (or a test) waits for it.
    const settled = () => {
      if (this.sys.isActive() && !this.closing) markState('book', 'open');
    };
    if (this.still()) {
      this.cameras.main.setAlpha(0);
      this.tweens.add({ targets: this.cameras.main, alpha: 1, duration: 120, onComplete: settled });
    } else {
      sheet.setY(GAME_HEIGHT - S.top);
      this.tweens.add({ targets: sheet, y: 0, duration: 380, ease: 'Back.easeOut', easeParams: [1.1], onComplete: settled });
    }
    // The book button (UiScene) asks the open book to close.
    this.events.on('close-request', () => this.close());

    // Every sticker earned, on all pages (the tests and the grown-up read this).
    markState('stickers', [...stickerSlots(), ...HUB_STICKERS].filter((sl) => progress.isDone(sl.worldId, sl.activityId)).length);
    markState('book', 'opening');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off('close-request');
      this.play?.destroy();
      this.play = null;
      markState('book', 'closed');
    });
  }

  /**
   * A picture a child will tap that has nothing else to do (a page's sign, its star, a shelf's empty spot): it answers with a bounce
   * and the tap sound (tapNudge), with a hit area at least a finger wide (it looked tappable and did nothing, t-017).
   */
  private answerTap(img: Phaser.GameObjects.Image | undefined, name: string): void {
    if (!img) return;
    const size = touchTargetSize({ width: img.displayWidth, height: img.displayHeight });
    const sx = img.scaleX || 1;
    const sy = img.scaleY || 1;
    img.setName(name).setInteractive({
      hitArea: new Phaser.Geom.Rectangle((img.width - size.width / sx) / 2, (img.height - size.height / sy) / 2, size.width / sx, size.height / sy),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    img.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => tapNudge(this, img));
  }

  /** The first place with a sticker earned, or the first place. */
  private firstEarnedPlace(): number {
    const { progress } = services(this);
    return Math.max(0, this.places.findIndex((p) => p.slots.some((sl) => progress.isDone(sl.worldId, sl.activityId))));
  }

  /** The strip's first tab, and the play pages' column's first: a little painted page with a sticker on it. */
  private addPlayTab(): Phaser.GameObjects.Container {
    const T = BOOK.tab;
    const at = BOOK.playTab;
    const back = this.add.graphics();
    const pic = this.add.container(0, 2);
    const tab = this.add.container(at.x, at.y, [back, pic]).setSize(T.width, T.height).setName('book-tab-play').setInteractive({ useHandCursor: true });
    tab.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      // Its page is open already: the tab still answers (t-017).
      if (this.page === 'play') return tapNudge(this, tab);
      services(this).sound.play(Tones.tap);
      this.showPage('play');
    });
    this.sheet!.add(tab);
    mirror(this, tab, { label: 'Sticker pages', order: FOCUS.sheet });
    return tab;
  }

  /** The play tab's picture: the meadow page, with a starter sticker on it (drawn once its pictures are loaded). */
  private drawPlayTabPicture(): void {
    const pic = this.playTab?.getAt(1) as Phaser.GameObjects.Container | undefined;
    if (!pic || pic.length > 0) return;
    const page = this.textures.exists('play.page.meadow') ? this.add.image(0, 0, 'play.page.meadow') : null;
    if (page) {
      const w = page.width;
      const h = page.height;
      const cw = (h * (BOOK.tab.width - 16)) / (BOOK.tab.height - 16);
      page.setCrop((w - cw) / 2, 0, cw, h).setScale((BOOK.tab.height - 16) / h);
      pic.add(page);
    }
    if (hasStickerPicture(this, 'cove-seahorse')) pic.add(addStickerImage(this, 8, 6, 'cove-seahorse').setScale(44 / 256).setAngle(-8));
  }

  /**
   * A place's signpost picture (with `activityId`, the sign that game is behind), or the place's own picture
   * when the painted signs are not loaded (the classic look).
   */
  private placePicture(id: string, x: number, y: number, size: number, activityId?: string): Phaser.GameObjects.GameObject[] {
    const spot = id === HUB_ID ? undefined : activityId ? spotForActivity(id, activityId, services(this).visitor()) : spotFor(id);
    const key = id === HUB_ID ? signKey('house') : spot ? signKey(spot.id) : '';
    if (key && this.textures.exists(key)) {
      const img = this.add.image(x, y, key);
      img.setScale(Math.min(size / img.width, size / img.height));
      return [img];
    }
    const place = findPlace(id);
    if (place) return addPlacePicture(this, place, { x, y }, size * 0.42);
    const img = this.add.image(x, y, HudTex.Star);
    img.setScale((size * 0.7) / Math.max(img.width, img.height));
    return [img];
  }

  /** A tab on the strip across the sheet's top: a place's signpost (`place`), or the finds basket (null). */
  private addTab(i: number, place: PlaceTab | null): Phaser.GameObjects.Container {
    const T = BOOK.tab;
    const at = BOOK.tabAt(i);
    const back = this.add.graphics();
    const picture = place ? this.placePicture(place.id, 0, 2, T.height - 14) : [this.add.image(0, 2, Tex.CollectBasket)];
    if (!place) {
      const img = picture[0] as Phaser.GameObjects.Image;
      img.setScale(Math.min((T.width - 22) / img.width, (T.height - 22) / img.height));
    }
    const name = place ? `book-tab-${place.id}` : 'book-tab-finds';
    const tab = this.add
      .container(at.x, at.y, [back, ...picture])
      .setSize(T.width, T.height)
      .setName(name)
      .setInteractive({ useHandCursor: true });
    tab.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      const { sound, lines, progress } = services(this);
      if (!place) {
        if (this.page === 'finds') return tapNudge(this, tab);
        sound.play(Tones.tap);
        this.sub = 0;
        this.showPage('finds');
        lines.say(progress.findCount > 0 ? line('guide.finds.open') : line('guide.finds.empty'));
        return;
      }
      if (this.page === 'stickers' && this.place === i) return tapNudge(this, tab);
      sound.play(Tones.tap);
      this.place = i;
      this.showPage('stickers');
    });
    this.sheet!.add(tab);
    mirror(this, tab, { label: place ? place.name : 'My finds', order: FOCUS.sheet });
    return tab;
  }

  /** Light the open tab: it comes forward in the page's own paper colour, the rest wait behind in tan. */
  private lightTabs(): void {
    const T = BOOK.tab;
    // The play tab: on the play pages it heads the column (white, no gold ring: the open page's own
    // tab below carries the ring, so only one tab ever looks chosen); the strip's other tabs step aside.
    if (this.playTab) {
      const back = this.playTab.getAt(0) as Phaser.GameObjects.Graphics;
      const open = this.page === 'play';
      back.clear();
      back.fillStyle(open ? Palette.white : Palette.potato, open ? 0.92 : 0.55).fillRoundedRect(-T.width / 2, -T.height / 2, T.width, T.height, 18);
      this.playTab.setX(BOOK.playTab.x).setAlpha(open ? 1 : 0.85);
      this.drawPlayTabPicture();
    }
    this.tabs.forEach((tab, i) => {
      tab.setVisible(this.page !== 'play');
      const open = this.page === 'finds' ? i === this.tabs.length - 1 : i === this.place;
      const back = tab.getAt(0) as Phaser.GameObjects.Graphics;
      back.clear();
      const h = open ? T.height + 8 : T.height;
      back.fillStyle(open ? Palette.white : Palette.potato, open ? 0.9 : 0.55).fillRoundedRect(-T.width / 2, -T.height / 2, T.width, h, { tl: 18, tr: 18, bl: open ? 0 : 18, br: open ? 0 : 18 });
      if (open) back.lineStyle(4, Palette.sunDark, 1).strokeRoundedRect(-T.width / 2, -T.height / 2, T.width, T.height, 18);
      tab.setAlpha(open ? 1 : 0.85);
      tab.setY(BOOK.tabAt(i).y - (open ? 4 : 0));
    });
  }

  /** A round arrow button on the sheet's edge that turns to the next (or last) page of the finds side. */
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
      if (this.page !== 'finds' || next < 0 || next >= this.shelfPages().length) return;
      services(this).sound.play(Tones.tap);
      this.sub = next;
      this.showPage('finds');
    });
    this.sheet!.add(btn);
    mirror(this, btn, { label: dir > 0 ? 'Next page' : 'Page before', order: FOCUS.sheetTray, when: () => this.page === 'finds' });
    return btn;
  }

  /** The cream "put it away" chevron (the mockup's close), on the lower corner of the child's hand side. */
  private addClose(): void {
    const hand = services(this).progress.child.hand === 'left' ? 'left' : 'right';
    const at = BOOK.close[hand];
    const r = BOOK.close.size / 2;
    const disc = this.add.graphics();
    disc.fillStyle(Palette.woodDark, 0.3).fillCircle(0, 5, r);
    disc.fillStyle(Palette.cream, 1).fillCircle(0, 0, r);
    disc.lineStyle(6, Palette.wood, 1).strokeCircle(0, 0, r - 3);
    disc.lineStyle(9, Palette.woodDark, 1).beginPath();
    disc.moveTo(-17, -6).lineTo(0, 11).lineTo(17, -6).strokePath();
    const btn = this.add.container(at.x, at.y, [disc]).setSize(BOOK.close.size, BOOK.close.size).setName('book-close').setInteractive({ useHandCursor: true });
    btn.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.close());
    this.sheet!.add(btn);
    mirror(this, btn, { label: 'Back to play', order: FOCUS.back });
    markState('bookClose', hand);
  }

  private shelfPages(): ShelfPage[] {
    return [...chunk(SHELF, SHELVES_PER_PAGE).map((rows): ShelfPage => ({ kind: 'shelves', rows })), { kind: 'daily' }, { kind: 'critters' }, { kind: 'treasures' }, { kind: 'stories' }];
  }

  /** Draw one page (the old one goes away); the tab of the page on show is lit. */
  private showPage(page: BookPage): void {
    const { lines, progress } = services(this);
    this.page = page;
    this.drawn++;
    this.play?.destroy();
    this.play = null;
    this.content?.destroy();
    this.content = this.add.container(0, 0);
    this.sheet!.addAt(this.content, 2);
    this.lightTabs();
    if (page === 'play') {
      this.arrows.prev.setVisible(false);
      this.arrows.next.setVisible(false);
      this.play = new PlayPages({
        scene: this,
        content: this.content,
        sheet: this.sheet!,
        still: () => this.still(),
        hand: progress.child.hand === 'left' ? 'left' : 'right',
        placeOrder: this.places.map((p) => p.id),
        placePicture: (id, x, y, size) => this.placePicture(id, x, y, size),
        // The play tab's picture needs the page and starter pictures, which the play pages load.
        onReady: () => this.lightTabs(),
        showMine: () => {
          this.place = this.firstEarnedPlace();
          this.showPage('stickers');
          lines.say(progress.totalStars > 0 ? line('guide.book.open') : line('guide.book.empty'));
        },
      });
      this.play.draw();
      markState('bookPlace', 'none');
      markState('bookKind', 'play');
    } else if (page === 'stickers') {
      this.sub = 0;
      this.arrows.prev.setVisible(false);
      this.arrows.next.setVisible(false);
      // A place's themed stickers load the first time its page opens; a later page drawn meanwhile wins.
      const place = this.places[this.place];
      const drawn = this.drawn;
      const assets = sheetsFor(place.slots.flatMap((sl) => themedSticker(sl.worldId, sl.activityId)?.id ?? []));
      ensureLoaded(this, assets, () => {
        if (drawn !== this.drawn || this.page !== 'stickers') return;
        this.drawPlace(place);
        markState('bookPlace', place.id);
      });
    } else {
      const pages = this.shelfPages();
      this.sub = Math.min(this.sub, pages.length - 1);
      this.frame = { left: BOOK.finds.left, top: BOOK.finds.top };
      const p = pages[this.sub];
      if (p.kind === 'shelves') this.drawShelf(p.rows);
      else if (p.kind === 'daily') this.drawDaily();
      else if (p.kind === 'critters') this.drawCritters();
      else if (p.kind === 'treasures') this.drawTreasures();
      else this.drawStories();
      markState('finds', services(this).progress.findCount);
      markState('bookKind', p.kind);
      this.arrows.prev.setVisible(this.sub > 0);
      this.arrows.next.setVisible(this.sub < pages.length - 1);
      this.drawPageDots(pages.length);
      markState('bookPlace', 'none');
    }
    markState('bookPage', page);
    markState('bookSub', this.sub);
  }

  /** Little dots at the finds side's foot, one per page, the one showing filled. */
  private drawPageDots(count: number): void {
    if (count < 2) return;
    const y = BOOK.pages.bottom - 4;
    for (let i = 0; i < count; i++) {
      const x = GAME_WIDTH / 2 + (i - (count - 1) / 2) * 30;
      this.content!.add(this.add.circle(x, y, 9, i === this.sub ? Palette.sunDark : Palette.snowShade));
    }
  }

  /**
   * A place's spread. Left: its signpost, its name and what it teaches (the
   * words are for grown-ups and children who read or can't hear; nothing
   * needs them), and its next sticker, big. Right: every sticker of the
   * place at one size.
   */
  private drawPlace(place: PlaceTab): void {
    const c = this.content!;
    const { progress } = services(this);
    const done = (sl: StickerSlot) => progress.isDone(sl.worldId, sl.activityId);
    const pg = BOOK.pages;
    const L = BOOK.left;
    const R = BOOK.right;

    // The two pages: lighter paper, with the fold between them.
    const leaves = this.add.graphics();
    leaves.fillStyle(Palette.white, 0.55).fillRoundedRect(pg.left, pg.top, pg.right - pg.left, pg.bottom - pg.top, 18);
    leaves.fillStyle(Palette.potato, 0.8).fillRect(BOOK.middle - 2, pg.top + 10, 4, pg.bottom - pg.top - 20);
    c.add(leaves);

    // The spotlight's sticker: the next one to earn, or the last one with every one earned.
    const next = place.slots.find((sl) => !done(sl));
    const spot = next ?? place.slots[place.slots.length - 1];

    // Left page header: the sign (the one the spotlight's game is behind, so it says where to go), the name, and the skill line.
    const sign = this.placePicture(place.id, L.left + 34, pg.top + 36, 64, spot?.activityId);
    c.add(sign);
    this.answerTap(sign.find((o): o is Phaser.GameObjects.Image => o instanceof Phaser.GameObjects.Image), 'book-place-sign');
    c.add(
      this.add
        .text(L.left + 76, pg.top + 22, place.name, { fontFamily: FONT, fontSize: '30px', fontStyle: 'bold', color: PaletteHex.ink })
        .setOrigin(0, 0.5)
        .setName('book-place-name'),
    );
    if (place.skill)
      c.add(
        this.add
          .text(L.left + 78, pg.top + 54, place.skill, { fontFamily: FONT, fontSize: '19px', fontStyle: 'bold', color: PaletteHex.woodDark })
          .setOrigin(0, 0.5)
          .setName('book-place-skill'),
      );

    // How many stickers this place has given: a star and a number, never a fraction.
    const got = place.slots.filter(done).length;
    const jar = this.add.image(R.right - 64, pg.top + 30, HudTex.Star);
    jar.setScale(40 / Math.max(jar.width, jar.height));
    c.add(jar);
    this.answerTap(jar, 'book-place-stars');
    c.add(this.add.text(R.right - 38, pg.top + 32, String(got), { fontFamily: FONT, fontSize: '30px', fontStyle: 'bold', color: PaletteHex.ink }).setOrigin(0, 0.5).setName('book-place-count'));

    // The spotlight: the next sticker to earn, big, with its game's name under it; or, with every one earned, the last one, shining.
    if (spot) {
      const sx = (L.left + L.right) / 2;
      const sy = pg.top + 64 + (pg.bottom - pg.top - 64) / 2 - 24;
      this.addSticker(spot, sx, sy, 220, !!next, !next);
      // The game's own picture stays by the spotlight, so a child still knows which game gives it.
      if (themedSticker(spot.worldId, spot.activityId)) {
        const badge = this.add.circle(0, 0, 40, Palette.cream).setStrokeStyle(5, Palette.potato);
        const tex = STICKER_TEX[spot.art];
        const { width, height } = artSize(tex);
        const art = this.add.image(0, 0, tex).setScale(Math.min(58 / width, 58 / height));
        c.add(this.add.container(sx + 112, sy + 78, [badge, art]).setName('book-spotlight-game'));
      }
      const nameLine = stickerNameLine(spot, (id) => services(this).lines.has(id));
      if (nameLine)
        c.add(
          this.add
            .text(sx, sy + 136, services(this).lines.get(nameLine).text.replace(/\.$/, ''), {
              fontFamily: FONT,
              fontSize: '24px',
              fontStyle: 'bold',
              color: PaletteHex.ink,
              align: 'center',
              wordWrap: { width: L.right - L.left - 40 },
            })
            .setOrigin(0.5, 0)
            .setName('book-spotlight-name'),
        );
    }

    // Right page: every sticker of the place, at the biggest size whose grid fits.
    const cell = bookCell(place.slots.length);
    const { cols } = bookGrid(place.slots.length, cell);
    const top = pg.top + BOOK_PAGE_HEADER;
    place.slots.forEach((slot, i) => {
      const x = R.left + cell * ((i % cols) + 0.5);
      const y = top + cell * (Math.floor(i / cols) + 0.5);
      this.addSticker(slot, x, y, cell - 8, slot === next, false, i);
    });
    markState('bookCell', cell);
  }

  /**
   * One sticker at (x, y), `size` across. Earned: its picture on the shiny
   * backing, tilted, and it wiggles and says its game's name when tapped.
   * Not yet: its own picture, faint, on a pale disc. The
   * next one to earn wears a glowing gold ring (a still ring under reduced motion).
   */
  private addSticker(slot: StickerSlot, x: number, y: number, size: number, isNext: boolean, shine: boolean, col = 0): void {
    const { progress, lines, sound } = services(this);
    const c = this.content!;
    const earned = progress.isDone(slot.worldId, slot.activityId);
    // The game's themed sticker (sticker-playscape) once its picture is loaded; the game's own picture otherwise.
    const themed = themedSticker(slot.worldId, slot.activityId);
    const themedId = themed && hasStickerPicture(this, themed.id) ? themed.id : null;
    const texKey = STICKER_TEX[slot.art];
    const { width, height } = artSize(texKey);
    const parts: Phaser.GameObjects.GameObject[] = [];
    if (isNext) {
      const glow = this.add.circle(0, 0, size / 2 + 6, Palette.gold, 0.35);
      parts.push(glow, this.add.circle(0, 0, size / 2 + 1).setStrokeStyle(5, Palette.goldDark));
      if (!this.still()) this.tweens.add({ targets: glow, scale: 1.12, alpha: 0.12, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    const scale = size / 128;
    if (themedId && earned) {
      // A themed sticker has its own die-cut edge, so it needs no backing.
      parts.push(addStickerImage(this, 0, 0, themedId).setScale((size * 1.08) / 256));
    } else if (themedId) {
      parts.push(this.add.circle(0, 0, size / 2 - 2, Palette.potato, 0.28));
      // Faint, the same on both renderers (no tints: tests/unit/art.test.ts), so it reads as "still to find".
      parts.push(addStickerImage(this, 0, 0, themedId).setScale((size * 0.92) / 256).setAlpha(0.3).setName('faint'));
    } else if (earned) {
      const backing = this.add.image(0, 0, Tex.Sticker).setScale(scale);
      const art = this.add.image(0, 0, texKey).setScale(Math.min(ART_BOX / width, ART_BOX / height) * scale);
      parts.push(backing, art);
    } else {
      parts.push(this.add.circle(0, 0, size / 2 - 2, Palette.potato, 0.28));
      // Faint, the same on both renderers (no tints: tests/unit/art.test.ts), so it reads as "still to find".
      parts.push(this.add.image(0, 0, texKey).setScale(Math.min(ART_BOX / width, ART_BOX / height) * scale).setAlpha(0.3).setName('faint'));
    }
    const name = `${earned ? 'sticker' : 'slot'}-${slot.worldId}-${slot.activityId}${shine || (isNext && size > 160) ? '-big' : ''}`;
    const sticker = this.add
      .container(x, y, parts)
      .setSize(Math.max(size, 64), Math.max(size, 64))
      .setAngle(earned ? (col % 2 ? 5 : -5) : 0)
      .setName(name)
      .setInteractive({ useHandCursor: true });
    sticker.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      const nameLine = stickerNameLine(slot, (id) => lines.has(id));
      if (earned) sound.play(Tones.sparkle);
      else sound.play(Tones.tap);
      // Say what the sticker is for: its game's name (home stickers say the sticker line).
      lines.say(nameLine ?? line('guide.sticker.tap'));
      if (this.still() || this.tweens.isTweening(sticker)) return;
      // steady-ok: the isTweening check above keeps a second one from starting; the angle's ends are fixed and onComplete puts angle and size back
      if (earned) this.tweens.add({ targets: sticker, angle: { from: -12, to: 12 }, scale: 1.15, duration: 120, yoyo: true, repeat: 1, onComplete: () => sticker.setAngle(col % 2 ? 5 : -5).setScale(1) });
      else thereAndBack(this, sticker, { x: x + 6 }, { duration: 60, repeat: 2 });
    });
    c.add(sticker);
    const nameId = stickerNameLine(slot, (id) => lines.has(id));
    const words = nameId ? lines.get(nameId).text : 'A sticker';
    mirror(this, sticker, { label: earned ? words : `${words.replace(/[.!]+$/, '')}, still to win`, order: FOCUS.sheetBody });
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
      // The world's signpost starts its shelf (a colour dot alone told two greens apart badly).
      if (world) {
        const sign = this.placePicture(world.id, left + FINDS_SHELF.sign, base - 50, 72);
        c.add(sign);
        this.answerTap(sign.find((o): o is Phaser.GameObjects.Image => o instanceof Phaser.GameObjects.Image), `book-shelf-sign-${world.id}`);
      }
      this.drawPlank(left + FINDS_SHELF.plank.left, base, FINDS_SHELF.plank.width);
      row.items.forEach((id, k) => this.addShelfItem(id, left + FINDS_SHELF.itemX(k, row.items.length), base - SHELF_ITEM / 2 - 4, 1));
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
      // A spot still to fill answers a tap as an empty sticker spot does (it looked tappable and did nothing, t-017).
      const spot = this.add.image(x, y, Tex.StickerSlot).setScale(0.62 * size);
      c.add(spot);
      this.answerTap(spot, `find-slot-${id}`);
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
      if (this.still() || this.tweens.isTweening(item)) return;
      this.tweens.add({
        targets: item,
        y: y - 30,
        angle: { from: -8, to: 8 },
        duration: 160,
        // steady-ok: the isTweening check above keeps a second one from starting; the angle's ends are fixed and it lands on 0
        yoyo: true,
        ease: 'Quad.easeOut',
        onComplete: () => item.setAngle(0),
      });
    });
    c.add(item);
    mirror(this, item, { label: idWords(id), order: FOCUS.sheetBody });
  }

  /** The hub's daily finds: thirty places on three sunny shelves. */
  private drawDaily(): void {
    const { left, top } = this.frame;
    const sign = this.placePicture(HUB_ID, left + FINDS_SHELF.sign, top + 200, 72);
    this.content!.add(sign);
    this.answerTap(sign.find((o): o is Phaser.GameObjects.Image => o instanceof Phaser.GameObjects.Image), 'book-shelf-sign-hub');
    chunk(DAILY_SHELF, 10).forEach((items, r) => {
      const base = top + 250 + r * SHELF_GAP;
      this.drawPlank(left + FINDS_SHELF.plank.left, base, FINDS_SHELF.plank.width);
      items.forEach((id, k) => this.addShelfItem(id, left + FINDS_SHELF.itemX(k, items.length), base - 40, 0.75));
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
    c.add(this.add.circle(left + FINDS_SHELF.sign, top + 200, 30, Palette.sun).setStrokeStyle(6, Palette.white));
    TREASURE_KINDS.forEach((kind, r) => {
      const items = WORLD_TREASURES.filter((t) => t.kind === kind);
      const base = top + 250 + r * SHELF_GAP;
      this.drawPlank(left + FINDS_SHELF.plank.left, base, FINDS_SHELF.plank.width);
      items.forEach((t, k) => {
        const x = left + FINDS_SHELF.itemX(k, items.length);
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
          if (this.still() || this.tweens.isTweening(item)) return;
          this.tweens.add({
            targets: item,
            y: y - 30,
            angle: { from: -8, to: 8 },
            duration: 160,
            // steady-ok: the isTweening check above keeps a second one from starting; the angle's ends are fixed and it lands on 0
            yoyo: true,
            ease: 'Quad.easeOut',
            onComplete: () => item.setAngle(0),
          });
        });
        c.add(item);
        mirror(this, item, { label: idWords(kind), order: FOCUS.sheetBody });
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
    c.add(this.add.circle(left + FINDS_SHELF.sign, top + 200, 30, Palette.berry).setStrokeStyle(6, Palette.white));
    const base = top + 250;
    this.drawPlank(left + FINDS_SHELF.plank.left, base, FINDS_SHELF.plank.width);
    // Story keepsakes first, then the errands' (PANT-2651).
    let play: Phaser.GameObjects.Container | undefined;
    const storyEarned = new Set(progress.storyKeepsakes);
    const errandEarned = new Set(progress.errandKeepsakes);
    const items = [
      ...STORIES.map((s) => ({ id: s.id, earned: storyEarned.has(s.id), art: () => storyKeepsakeArt(this, s.keepsake, ART_BOX * 0.9) })),
      ...ERRANDS.map((e) => ({ id: e.id, earned: errandEarned.has(e.id), art: () => errandKeepsakeArt(this, e.keepsake, ART_BOX * 0.9) })),
    ];
    items.forEach((item, k) => {
      // A lone keepsake starts the shelf; more are spread over the plank, centred on it.
      const x = items.length === 1 ? left + 220 : left + FINDS_SHELF.itemX(k, items.length);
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
          mirror(this, play, { label: 'Play the story again', order: FOCUS.sheetBody });
        }
        lines.say(line('guide.sticker.tap'));
        if (this.still() || this.tweens.isTweening(sticker)) return;
        const tilt = sticker.angle;
        this.tweens.add({
          targets: sticker,
          angle: { from: -12, to: 12 },
          scale: 1.15,
          duration: 120,
          // steady-ok: the isTweening check above keeps a second one from starting; the sticker goes back to its own tilt at the end
          yoyo: true,
          repeat: 1,
          onComplete: () => sticker.setAngle(tilt),
        });
      });
      c.add(sticker);
      mirror(this, sticker, { label: idWords(item.id), order: FOCUS.sheetBody });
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

  /** Put the book away: it slides down (or just goes, under reduced motion) and the paused scenes go on. */
  close(): void {
    if (this.closing) return;
    this.closing = true;
    services(this).sound.play(Tones.tap);
    for (const key of this.paused) if (this.scene.isPaused(key)) this.scene.resume(key);
    this.paused = [];
    if (this.still() || !this.sheet) {
      this.scene.stop();
      return;
    }
    this.tweens.add({ targets: this.sheet, y: GAME_HEIGHT - BOOK.sheet.top, duration: 220, ease: 'Cubic.easeIn', onComplete: () => this.scene.stop() });
    this.tweens.add({ targets: this.cameras.main, alpha: 0, duration: 220 });
  }
}
