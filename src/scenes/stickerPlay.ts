import Phaser from 'phaser';
import { line, lineGroup } from '../content';
import { BOOK } from '../core/layout';
import { LANTERN_ASSET_ROOT } from '../core/lantern/assets';
import { Palette } from '../core/palette';
import { Tones } from '../core/sound';
import { HUB_ID } from '../core/activities/finds/everywhere';
import { freeSpot, MAX_TILT, nudgeSpot, ownedByPlace, PAGE_CAP, pageAsset, pageTexture, PLAY_PAGES, sheetsFor, stickerFrame, stickerNameLine, type Placement, type PlayAsset, type PlaySticker } from '../core/stickerPlay';
import { FOCUS } from '../core/mirrorLayout';
import { placeCaption } from '../core/places';
import { mirror } from '../ui/a11yMirrors';
import { markState, services } from '../services';
import { HudTex } from './hudArt';
import { tapNudge } from './tapNudge';
import { thereAndBack } from './steady';

const P = BOOK.play;
/** A drag starts after the finger moves this far, so a tap stays a tap. */
const DRAG_START = 10;
/** A sticker stays at least this far inside the page's edge. */
const INSET = 34;
/** Scale of a sticker's 256 px picture on the page and in the tray. */
const ON_PAGE = P.sticker / 256;
const IN_TRAY = P.tray.sticker / 256;
/** Each page's spoken name. */
const PAGE_LINES: Record<string, string> = { meadow: line('stickers.page.meadow'), seashore: line('stickers.page.seashore'), night: line('stickers.page.night') };
/** Every sticker's spoken name (a sticker with none says the book's "Ooh, shiny!"). */
const NAMED = new Set(lineGroup('stickers.name.'));
function nameLine(id: string): string {
  return NAMED.has(stickerNameLine(id)) ? stickerNameLine(id) : line('guide.sticker.tap');
}

/** Load the textures in `assets` that are not loaded yet (a sticker sheet as a sprite sheet), then call `done` (at once when all are). */
export function ensureLoaded(scene: Phaser.Scene, assets: readonly PlayAsset[], done: () => void): void {
  const missing = assets.filter((a) => !scene.textures.exists(a.key));
  if (missing.length === 0) {
    done();
    return;
  }
  for (const a of missing) {
    if (a.cell) scene.load.spritesheet(a.key, LANTERN_ASSET_ROOT + a.file, { frameWidth: a.cell, frameHeight: a.cell });
    else scene.load.image(a.key, LANTERN_ASSET_ROOT + a.file);
  }
  scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
    if (scene.sys.isActive()) done();
  });
  scene.load.start();
}

/** Whether a sticker's picture is ready: its place's sheet is loaded and has its frame. */
export function hasStickerPicture(scene: Phaser.Scene, id: string): boolean {
  const at = stickerFrame(id);
  return !!at && scene.textures.exists(at.key) && scene.textures.get(at.key).has(String(at.frame));
}

/** A sticker's picture (its frame of its place's sheet), 256 px before scaling. Draw only a sticker hasStickerPicture says is ready. */
export function addStickerImage(scene: Phaser.Scene, x: number, y: number, id: string): Phaser.GameObjects.Image {
  const at = stickerFrame(id);
  return at ? scene.add.image(x, y, at.key, at.frame) : scene.add.image(x, y, '__MISSING');
}

/** What the finger is doing: nothing, holding a tray sticker, or holding a placed one. */
/** A press being followed. `id` is the pointer (finger) that made it: other fingers are ignored, so a second finger can't move or drop it. */
type Hold = { id: number } & (
  | { kind: 'tray'; sticker: PlaySticker; item: Phaser.GameObjects.Image; x0: number; y0: number; mode: 'wait' | 'scroll' | 'peel'; scroll0: number; ghost?: Phaser.GameObjects.Image }
  | { kind: 'placed'; n: number; obj: Phaser.GameObjects.Image; x0: number; y0: number; dx: number; dy: number; mode: 'wait' | 'move' }
  | { kind: 'swipe'; x0: number; y0: number; mode: 'scroll'; scroll0: number }
);

/** The page the book opened on last, so a child comes back to the page they were making. */
let lastPage = 0;

export interface PlayHost {
  scene: Phaser.Scene;
  /** The container the play pages draw into (destroyed when the book shows another page). */
  content: Phaser.GameObjects.Container;
  /** The sheet (slides as one); the held sticker is drawn on its top. */
  sheet: Phaser.GameObjects.Container;
  still: () => boolean;
  hand: 'left' | 'right';
  /** The book's place order (bookPlaces() ids). */
  placeOrder: readonly string[];
  placePicture: (id: string, x: number, y: number, size: number) => Phaser.GameObjects.GameObject[];
  /** The child asked for "my stickers". */
  showMine: () => void;
  /** The pictures are loaded and drawn. */
  onReady?: () => void;
}

/**
 * The sticker book's play pages (sticker-playscape epic). A painted page, a
 * column of tabs (the play pages, each page, "my stickers"), and a tray of
 * every sticker the child has, grouped by place, along the bottom. Pull a
 * sticker up out of the tray to peel off a copy (as many as you like), drop
 * it anywhere on the page; drag a placed one to move it, or back onto the
 * tray to take it off. Each drop settles with a small tilt and a soft pop,
 * and a new sticker says its name; a tap wiggles it and says it again. No
 * scores and no wrong moves. Placements are saved in the child's progress.
 */
export class PlayPages {
  private page = lastPage;
  private layer!: Phaser.GameObjects.Container;
  private tray!: Phaser.GameObjects.Container;
  private trayX = 0;
  private trayWidth = 0;
  private groupStart = new Map<string, number>();
  private trayTabs = new Map<string, Phaser.GameObjects.Container>();
  private hold: Hold | null = null;
  private placed = new Map<number, Phaser.GameObjects.Image>();
  private readonly bounds: { left: number; right: number };
  private destroyed = false;
  private maskShape: Phaser.GameObjects.Graphics | null = null;

  constructor(private readonly host: PlayHost) {
    this.bounds = P.tray.x[host.hand];
    const input = host.scene.input;
    input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
    host.scene.events.on(Phaser.Scenes.Events.UPDATE, this.followSheet, this);
  }

  /** The tray's mask is not on the sheet, so it follows the sheet as it slides. */
  private followSheet(): void {
    this.maskShape?.setPosition(this.host.sheet.x, this.host.sheet.y);
  }

  /** Stop listening (the book shows another page or closes). */
  destroy(): void {
    this.destroyed = true;
    if (this.hold?.kind === 'tray') this.hold.ghost?.destroy();
    this.hold = null;
    this.maskShape?.destroy();
    this.maskShape = null;
    this.host.scene.events.off(Phaser.Scenes.Events.UPDATE, this.followSheet, this);
    const input = this.host.scene.input;
    input.off(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    input.off(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
  }

  private get progress() {
    return services(this.host.scene).progress;
  }

  private owned() {
    return ownedByPlace((w, a) => this.progress.isDone(w, a), this.host.placeOrder);
  }

  /** Draw everything (after loading the page and every sticker the child has or has placed). */
  draw(said = true): void {
    const { scene } = this.host;
    this.page = Math.min(Math.max(0, this.page), PLAY_PAGES.length - 1);
    const groups = this.owned();
    const ids = new Set<string>([...groups.flatMap((g) => g.stickers.map((s) => s.id)), ...PLAY_PAGES.flatMap((_, p) => this.progress.placements(p).map((pl) => pl.s))]);
    // The pages, and the sheet of each place the child has or has placed stickers from.
    const assets = [...PLAY_PAGES.map(pageAsset), ...sheetsFor(ids)];
    markState('playReady', 'no');
    ensureLoaded(scene, assets, () => {
      if (this.destroyed) return;
      this.drawColumn();
      this.drawPage();
      this.drawTray(groups);
      markState('playReady', 'yes');
      this.host.onReady?.();
      if (said) services(scene).lines.say(line('stickers.play.open'));
    });
  }

  // The column of tabs -----------------------------------------------------------------

  private tab(i: number, name: string, label: string, lit: boolean, picture: Phaser.GameObjects.GameObject[], onTap: () => void): Phaser.GameObjects.Container {
    const { scene } = this.host;
    const T = BOOK.tab;
    const at = P.columnTab(i);
    const back = scene.add.graphics();
    back.fillStyle(lit ? Palette.white : Palette.potato, lit ? 0.92 : 0.55).fillRoundedRect(-T.width / 2, -T.height / 2, T.width, T.height, 18);
    if (lit) back.lineStyle(4, Palette.sunDark, 1).strokeRoundedRect(-T.width / 2, -T.height / 2, T.width, T.height, 18);
    const tab = scene.add.container(at.x + (lit ? 4 : 0), at.y, [back, ...picture]).setSize(T.width, T.height).setName(name).setInteractive({ useHandCursor: true });
    tab.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, onTap);
    this.host.content.add(tab);
    mirror(this.host.scene, tab, { label, order: FOCUS.sheet, pressed: lit ? () => true : undefined });
    return tab;
  }

  /** A small picture of a page for its tab: the middle of its painting. */
  private pageThumb(p: number): Phaser.GameObjects.Image {
    const img = this.host.scene.add.image(0, 0, pageTexture(PLAY_PAGES[p]));
    const w = img.width;
    const h = img.height;
    const cw = h * (BOOK.tab.width - 14) / (BOOK.tab.height - 14);
    img.setCrop((w - cw) / 2, 0, cw, h);
    img.setScale((BOOK.tab.height - 14) / h);
    return img;
  }

  private drawColumn(): void {
    const { scene, content } = this.host;
    // (The play pages' own tab heads the column: the book draws it, the strip's first tab, at the same spot.)
    PLAY_PAGES.forEach((id, p) => {
      const said = PAGE_LINES[id] ? services(scene).lines.get(PAGE_LINES[id]!).text : `Page ${p + 1}`;
      const tab = this.tab(p + 1, `play-page-tab-${p}`, said, p === this.page, [this.pageThumb(p)], () => {
        // The page that is open: its tab still answers, and the page's name is said again (t-017).
        if (p === this.page) {
          tapNudge(scene, tab);
          services(scene).lines.say(PAGE_LINES[id] ?? line('guide.sticker.tap'));
          return;
        }
        services(scene).sound.play(Tones.tap);
        this.page = lastPage = p;
        this.redraw();
        services(scene).lines.say(PAGE_LINES[id] ?? line('guide.sticker.tap'));
      });
    });
    const mine = scene.add.image(0, 0, HudTex.Star);
    mine.setScale(56 / Math.max(mine.width, mine.height));
    this.tab(PLAY_PAGES.length + 1, 'book-mine-tab', 'My stickers', false, [mine], () => {
      services(scene).sound.play(Tones.tap);
      this.host.showMine();
    });
    content.bringToTop(content.getByName('book-mine-tab') as Phaser.GameObjects.Container);
  }

  /** Draw the column, page and tray again (another page was picked). */
  private redraw(): void {
    this.host.content.removeAll(true);
    this.maskShape?.destroy();
    this.maskShape = null;
    this.placed.clear();
    this.trayTabs.clear();
    this.drawColumn();
    this.drawPage();
    this.drawTray(this.owned());
  }

  // The page ---------------------------------------------------------------------------

  private drawPage(): void {
    const { scene, content } = this.host;
    const pg = P.page;
    const w = pg.right - pg.left;
    const h = pg.bottom - pg.top;
    const frame = scene.add.graphics();
    frame.fillStyle(Palette.woodDark, 0.25).fillRoundedRect(pg.left - 2, pg.top + 4, w + 4, h + 4, 16);
    content.add(frame);
    const paint = scene.add.image((pg.left + pg.right) / 2, (pg.top + pg.bottom) / 2, pageTexture(PLAY_PAGES[this.page])).setName('play-page');
    paint.setScale(Math.max(w / paint.width, h / paint.height));
    content.add(paint);
    const edge = scene.add.graphics();
    edge.lineStyle(6, Palette.cream, 1).strokeRoundedRect(pg.left, pg.top, w, h, 14);
    content.add(edge);
    this.layer = scene.add.container(0, 0).setName('play-layer');
    content.add(this.layer);
    for (const pl of this.progress.placements(this.page)) this.addPlaced(pl, false);
    this.markPage();
  }

  /** A placed sticker on the page: drag it to move it, tap it to hear its name. */
  private addPlaced(pl: Placement, settle: boolean): Phaser.GameObjects.Image {
    const { scene } = this.host;
    const pg = P.page;
    const x = pg.left + pl.x * (pg.right - pg.left);
    const y = pg.top + pl.y * (pg.bottom - pg.top);
    const img = addStickerImage(scene, x, y, pl.s).setScale(ON_PAGE).setAngle(pl.r).setName(`placed-${pl.n}`);
    img.setData('sticker', pl.s);
    // A round target a little inside the die-cut edge (about 106 px across on the page).
    img.setInteractive({ hitArea: new Phaser.Geom.Circle(128, 128, 116), hitAreaCallback: Phaser.Geom.Circle.Contains, useHandCursor: true });
    img.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      if (this.hold) return;
      this.hold = { id: p.id, kind: 'placed', n: pl.n, obj: img, x0: p.worldX, y0: p.worldY, dx: img.x - this.local(p).x, dy: img.y - this.local(p).y, mode: 'wait' };
    });
    this.layer.add(img);
    this.placed.set(pl.n, img);
    if (settle) this.settle(img, pl.r);
    // Its mirror: activating it does what a tap does (its name and a wiggle); arrow keys move it and Delete takes it off.
    mirror(scene, img, {
      label: `${this.stickerWords(pl.s)} on the page`,
      order: FOCUS.sheetBody,
      hint: 'Arrow keys move it. Delete takes it off the page.',
      onKey: (key) => this.keyPlaced(pl.n, img, key),
    });
    return img;
  }

  /** The soft landing: a little big and straight, then down to size with its tilt, and a pop. */
  private settle(img: Phaser.GameObjects.Image, tilt: number): void {
    const { scene } = this.host;
    services(scene).sound.play(Tones.pick);
    if (this.host.still()) {
      img.setScale(ON_PAGE).setAngle(tilt);
      return;
    }
    img.setScale(ON_PAGE * 1.18).setAngle(0);
    scene.tweens.add({ targets: img, scale: ON_PAGE, angle: tilt, duration: 240, ease: 'Back.easeOut' });
  }

  private wiggle(target: Phaser.GameObjects.Image, base: number, scale: number): void {
    const { scene } = this.host;
    if (this.host.still() || scene.tweens.isTweening(target)) return;
    scene.tweens.add({
      targets: target,
      angle: { from: base - 10, to: base + 10 },
      scale: scale * 1.12,
      duration: 110,
      // steady-ok: the isTweening check above keeps a second one from starting; rest angle and size come in as `base` and `scale` and are put back
      yoyo: true,
      repeat: 1,
      onComplete: () => target.setAngle(base).setScale(scale),
    });
  }

  private markPage(): void {
    const list = this.progress.placements(this.page);
    markState('playPage', this.page);
    markState('playCount', list.length);
    markState('playPlaced', list.map((pl) => pl.s).join(' ') || 'none');
    markState('playFull', list.length >= PAGE_CAP ? 'yes' : 'no');
  }

  // The tray ---------------------------------------------------------------------------

  private drawTray(groups: { place: string; stickers: PlaySticker[] }[]): void {
    const { scene, content } = this.host;
    const { left, right } = this.bounds;
    const T = P.tray;
    const back = scene.add.graphics();
    back.fillStyle(Palette.woodDark, 0.3).fillRoundedRect(left, T.top + 4, right - left, T.bottom - T.top, 22);
    back.fillStyle(Palette.wood, 1).fillRoundedRect(left, T.top, right - left, T.bottom - T.top, 22);
    back.fillStyle(Palette.cream, 0.5).fillRoundedRect(left + 6, T.top + 6, right - left - 12, T.bottom - T.top - 12, 18);
    content.add(back);

    this.tray = scene.add.container(0, 0).setName('play-tray');
    this.maskShape = scene.make.graphics({}, false).fillStyle(0xffffff).fillRect(left + 6, T.top, right - left - 12, T.bottom - T.top);
    this.followSheet();
    this.tray.setMask(this.maskShape.createGeometryMask());
    // The tray's whole width catches a swipe that starts between stickers.
    const swipe = scene.add.zone((left + right) / 2, (T.top + T.bottom) / 2, right - left, T.bottom - T.top).setInteractive().setName('play-tray-swipe');
    swipe.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      if (!this.hold) this.hold = { id: p.id, kind: 'swipe', x0: p.worldX, y0: p.worldY, mode: 'scroll', scroll0: this.trayX };
    });
    content.add(swipe);
    content.add(this.tray);

    this.groupStart.clear();
    let i = 0;
    const order: string[] = [];
    for (const g of groups) {
      this.groupStart.set(g.place, i);
      for (const s of g.stickers) {
        this.addTrayItem(s, i);
        order.push(s.id);
        i++;
      }
    }
    this.trayWidth = i * T.cell + 24;
    this.trayX = 0;
    this.layoutTray();
    this.drawTrayTabs(groups);
    markState('playOwned', i);
    markState('playTray', order.join(' ') || 'none');
  }

  private addTrayItem(s: PlaySticker, i: number): void {
    const { scene } = this.host;
    const T = P.tray;
    const x = this.bounds.left + 12 + T.cell * (i + 0.5);
    const y = (T.top + T.bottom) / 2;
    const img = addStickerImage(scene, x, y, s.id).setScale(IN_TRAY).setName(`tray-${s.id}`);
    img.setInteractive({ hitArea: new Phaser.Geom.Circle(128, 128, 124), hitAreaCallback: Phaser.Geom.Circle.Contains, useHandCursor: true });
    img.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      if (this.hold) return;
      this.hold = { id: p.id, kind: 'tray', sticker: s, item: img, x0: p.worldX, y0: p.worldY, mode: 'wait', scroll0: this.trayX };
    });
    this.tray.add(img);
    // Dragging needs a finger: the mirror puts a copy on a free spot of the page instead (ui-redo slice 5).
    mirror(scene, img, {
      label: `Put ${this.stickerWords(s.id).replace(/^(A|An|The) /, (a) => a.toLowerCase())} on the page`,
      order: FOCUS.sheetTray,
      activate: () => this.putOnPage(s),
      onFocus: () => this.scrollTo(i, true),
    });
  }

  /** A sticker's spoken name as words for its mirror ("The seahorse." reads "The seahorse"). */
  private stickerWords(id: string): string {
    return services(this.host.scene).lines.get(nameLine(id)).text.replace(/[.!]+$/, '');
  }

  /** Put a copy of a tray sticker on the page at a free spot, as a drop there would (the mirror's action). */
  private putOnPage(s: PlaySticker): void {
    const { scene } = this.host;
    const { lines } = services(scene);
    if (this.progress.pageFull(this.page)) {
      lines.say(line('stickers.play.full'));
      markState('playLast', 'full');
      return;
    }
    const at = freeSpot(this.progress.placements(this.page));
    const tilt = (Math.random() < 0.5 ? -1 : 1) * Phaser.Math.Between(3, MAX_TILT - 4);
    const n = this.progress.placeSticker(this.page, s.id, at.x, at.y, tilt);
    if (n === null) return;
    const pl = this.progress.placements(this.page).find((x) => x.n === n)!;
    this.addPlaced(pl, true);
    lines.say(nameLine(s.id));
    markState('playLast', 'placed');
    this.markPage();
  }

  /** A key on a placed sticker's mirror: arrows move it a step, Delete or Backspace take it off the page. */
  private keyPlaced(n: number, img: Phaser.GameObjects.Image, key: string): boolean {
    const pl = this.progress.placements(this.page).find((x) => x.n === n);
    if (!pl) return false;
    const { sound } = services(this.host.scene);
    if (key === 'Delete' || key === 'Backspace') {
      this.progress.removeSticker(n);
      this.placed.delete(n);
      sound.play(Tones.tap);
      this.dropBack(img);
      markState('playLast', 'removed');
      this.markPage();
      return true;
    }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key] as [-1 | 0 | 1, -1 | 0 | 1] | undefined;
    if (!step) return false;
    const to = nudgeSpot(pl, step[0], step[1]);
    this.progress.moveSticker(n, to.x, to.y);
    const pg = P.page;
    img.setPosition(pg.left + to.x * (pg.right - pg.left), pg.top + to.y * (pg.bottom - pg.top));
    markState('playLast', 'moved');
    this.markPage();
    return true;
  }

  /** The place tabs on the tray's top edge: tap one to slide its stickers into view. */
  private drawTrayTabs(groups: { place: string; stickers: PlaySticker[] }[]): void {
    const { scene, content } = this.host;
    const TT = P.trayTab;
    groups.forEach((g, k) => {
      const x = this.bounds.left + 12 + TT.width / 2 + k * TT.pitch;
      const back = scene.add.graphics();
      back.fillStyle(Palette.wood, 1).fillRoundedRect(-TT.width / 2, -TT.height / 2, TT.width, TT.height + 10, { tl: 16, tr: 16, bl: 0, br: 0 });
      const pic = this.host.placePicture(g.place === HUB_ID ? HUB_ID : g.place, 0, 2, TT.height - 10);
      const tab = scene.add.container(x, TT.y, [back, ...pic]).setSize(TT.width, TT.height).setName(`tray-tab-${g.place}`).setInteractive({ useHandCursor: true });
      tab.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        services(scene).sound.play(Tones.tap);
        this.scrollTo(this.groupStart.get(g.place) ?? 0);
      });
      content.add(tab);
      this.trayTabs.set(g.place, tab);
      mirror(scene, tab, { label: `${g.place === HUB_ID ? 'Home' : placeCaption(g.place)} stickers`, order: FOCUS.sheetTray - 5 });
    });
    this.lightTrayTab();
  }

  /** The tab of the place whose stickers start the visible part of the tray stands up. */
  private lightTrayTab(): void {
    const T = P.tray;
    const first = Math.floor(-this.trayX / T.cell + 0.5);
    let current = '';
    for (const [place, start] of this.groupStart) if (start <= first) current = place;
    for (const [place, tab] of this.trayTabs) tab.setY(P.trayTab.y - (place === current ? 6 : 0)).setAlpha(place === current ? 1 : 0.8);
    markState('playTrayPlace', current || 'none');
  }

  private maxScroll(): number {
    return Math.max(0, this.trayWidth - (this.bounds.right - this.bounds.left));
  }

  private layoutTray(): void {
    this.trayX = Math.min(0, Math.max(-this.maxScroll(), this.trayX));
    this.tray.setX(this.trayX);
    markState('playTrayScroll', Math.round(-this.trayX));
  }

  private scrollTo(index: number, inView = false): void {
    const T = P.tray;
    const view = this.bounds.right - this.bounds.left - 24;
    // inView: scroll only as far as it takes to show sticker `index` whole (a keyboard reaching it).
    const want = inView ? Math.min(-((index + 1) * T.cell - view), Math.max(this.trayX, -index * T.cell)) : -index * T.cell;
    const target = Math.min(0, Math.max(-this.maxScroll(), want));
    if (inView && Math.abs(target - this.trayX) < 1) return;
    const { scene } = this.host;
    if (this.host.still() || inView) {
      this.trayX = target;
      this.layoutTray();
      this.lightTrayTab();
      return;
    }
    const from = { x: this.trayX };
    scene.tweens.add({
      targets: from,
      x: target,
      duration: 260,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        this.trayX = from.x;
        this.layoutTray();
      },
      onComplete: () => this.lightTrayTab(),
    });
  }

  // Holding and dropping ---------------------------------------------------------------

  /** A pointer's spot on the sheet (the sheet slides in from below; it is at 0 once open). */
  private local(p: Phaser.Input.Pointer): { x: number; y: number } {
    return { x: p.worldX - this.host.sheet.x, y: p.worldY - this.host.sheet.y };
  }

  private overPage(x: number, y: number, slack = 40): boolean {
    const pg = P.page;
    return x > pg.left - slack && x < pg.right + slack && y > pg.top - slack && y < pg.bottom + slack;
  }

  private overTray(x: number, y: number): boolean {
    return y > P.page.bottom + 4 && x > this.bounds.left && x < this.bounds.right;
  }

  /** A point on the page as saved (0..1), kept INSET px inside its edge. */
  private spot(x: number, y: number): { x: number; y: number } {
    const pg = P.page;
    const cx = Math.min(pg.right - INSET, Math.max(pg.left + INSET, x));
    const cy = Math.min(pg.bottom - INSET, Math.max(pg.top + INSET, y));
    return { x: (cx - pg.left) / (pg.right - pg.left), y: (cy - pg.top) / (pg.bottom - pg.top) };
  }

  /** Peel a copy off the tray under the finger (the tray keeps its own). On a full page nothing peels: the book says so, kindly, and the hold ends. */
  private peel(h: Extract<Hold, { kind: 'tray' }>, at: { x: number; y: number }): boolean {
    const { scene } = this.host;
    if (this.progress.pageFull(this.page)) {
      this.hold = null;
      services(scene).lines.say(line('stickers.play.full'));
      markState('playLast', 'full');
      if (!this.host.still()) thereAndBack(scene, this.tray, { y: 4 }, { duration: 70, repeat: 2 });
      return false;
    }
    h.mode = 'peel';
    h.ghost = addStickerImage(scene, at.x, at.y, h.sticker.id).setScale(this.host.still() ? ON_PAGE : ON_PAGE * 1.1).setName('play-held');
    this.host.sheet.add(h.ghost);
    services(scene).sound.play(Tones.tap);
    return true;
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const h = this.hold;
    if (!h || !p.isDown || p.id !== h.id) return;
    const at = this.local(p);
    const dx = p.worldX - h.x0;
    const dy = p.worldY - h.y0;
    if (h.mode === 'wait') {
      if (Math.hypot(dx, dy) < DRAG_START) return;
      if (h.kind === 'placed') {
        h.mode = 'move';
        this.layer.bringToTop(h.obj);
        if (!this.host.still()) h.obj.setScale(ON_PAGE * 1.08);
      } else if (Math.abs(dx) > Math.abs(dy) * 1.2) {
        h.mode = 'scroll';
      } else if (!this.peel(h, at)) {
        return;
      }
    }
    // A sideways start that then leaves the tray upward was a pull toward the page, not a swipe
    // (small children drag on a slant): the tray goes back where it was and the sticker peels off.
    if (h.kind === 'tray' && h.mode === 'scroll' && at.y < P.tray.top - 12) {
      this.trayX = h.scroll0;
      this.layoutTray();
      if (!this.peel(h, at)) return;
    }
    if (h.kind === 'swipe') {
      this.trayX = h.scroll0 + dx;
      this.layoutTray();
    } else if (h.kind === 'placed' && h.mode === 'move') {
      h.obj.setPosition(at.x + h.dx, at.y + h.dy);
    } else if (h.kind === 'tray' && h.mode === 'scroll') {
      this.trayX = h.scroll0 + dx;
      this.layoutTray();
    } else if (h.kind === 'tray' && h.mode === 'peel' && h.ghost) {
      h.ghost.setPosition(at.x, at.y);
    }
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const h = this.hold;
    if (!h || p.id !== h.id) return;
    this.hold = null;
    const { scene } = this.host;
    const { lines, sound } = services(scene);
    const at = this.local(p);
    if (h.kind === 'swipe') {
      this.lightTrayTab();
      return;
    }
    if (h.kind === 'tray') {
      if (h.mode === 'wait') {
        // A tap: its name, and a wiggle.
        sound.play(Tones.sparkle);
        lines.say(nameLine(h.sticker.id));
        this.wiggle(h.item, 0, IN_TRAY);
        markState('playLast', 'tap');
      } else if (h.mode === 'scroll') {
        this.lightTrayTab();
      } else if (h.ghost) {
        const ghost = h.ghost;
        if (this.overPage(at.x, at.y) && !this.overTray(at.x, at.y)) {
          const s = this.spot(at.x, at.y);
          const tilt = (Math.random() < 0.5 ? -1 : 1) * Phaser.Math.Between(3, MAX_TILT - 4);
          const n = this.progress.placeSticker(this.page, h.sticker.id, s.x, s.y, tilt);
          ghost.destroy();
          if (n !== null) {
            const pl = this.progress.placements(this.page).find((x) => x.n === n)!;
            this.addPlaced(pl, true);
            lines.say(nameLine(h.sticker.id));
            markState('playLast', 'placed');
          }
          this.markPage();
        } else {
          // Let go off the page: the copy goes back into the tray.
          this.dropBack(ghost);
          markState('playLast', 'back');
        }
      }
      return;
    }
    if (h.mode === 'wait') {
      sound.play(Tones.sparkle);
      lines.say(nameLine(h.obj.getData('sticker') as string));
      this.wiggle(h.obj, h.obj.angle, ON_PAGE);
      markState('playLast', 'tap');
      return;
    }
    if (this.overTray(at.x, at.y)) {
      // Back onto the tray: off the page.
      this.progress.removeSticker(h.n);
      this.placed.delete(h.n);
      sound.play(Tones.tap);
      this.dropBack(h.obj);
      markState('playLast', 'removed');
    } else {
      const s = this.spot(h.obj.x, h.obj.y);
      this.progress.moveSticker(h.n, s.x, s.y);
      const pg = P.page;
      h.obj.setPosition(pg.left + s.x * (pg.right - pg.left), pg.top + s.y * (pg.bottom - pg.top));
      const pl = this.progress.placements(this.page).find((x) => x.n === h.n);
      this.settle(h.obj, pl?.r ?? h.obj.angle);
      markState('playLast', 'moved');
    }
    this.markPage();
  }

  /** A sticker going back into the tray: it shrinks away (or just goes, under reduced motion). */
  private dropBack(obj: Phaser.GameObjects.Image): void {
    obj.disableInteractive();
    if (this.host.still()) {
      obj.destroy();
      return;
    }
    this.host.scene.tweens.add({ targets: obj, scale: 0.05, alpha: 0, duration: 180, ease: 'Cubic.easeIn', onComplete: () => obj.destroy() });
  }
}
