import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { HUB_STICKERS } from '../../src/core/activities/finds/everywhere';
import { bookPlaces } from '../../src/core/book';
import { BOOK, MIN_TOUCH_TARGET, PLAY_PAGE_COUNT } from '../../src/core/layout';
import { Progress, PROGRESS_KEY, type ProgressData } from '../../src/core/progress';
import type { KeyValueStore } from '../../src/core/sound';
import {
  findPlaySticker,
  MAX_TILT,
  ownedByPlace,
  PAGE_CAP,
  parsePlacements,
  PLAY_PAGES,
  PLAY_STICKERS,
  STARTERS,
  STICKER_PLAY_ASSETS,
  stickerNameLine,
  themedSticker,
} from '../../src/core/stickerPlay';
import { stickerSlots } from '../../src/core/worlds';
import CATALOG from '../../content/stickers.json';

/*
 * The sticker playscape (.pHive/epics/sticker-playscape): themed stickers per
 * place, a starter set, and placements on the play pages kept in progress.
 */
function memoryStore(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) } satisfies KeyValueStore & { data: Map<string, string> };
}
const saved = (store: ReturnType<typeof memoryStore>) => JSON.parse(store.data.get(PROGRESS_KEY)!) as ProgressData;
const ORDER = bookPlaces().map((p) => p.id);
const GAMES = [...stickerSlots(), ...HUB_STICKERS];

describe('themed stickers', () => {
  it('every game gives exactly one themed sticker of its own place, and no two games share one', () => {
    const given = GAMES.map((g) => themedSticker(g.worldId, g.activityId));
    for (const [i, t] of given.entries()) {
      expect(t, `${GAMES[i]!.worldId}/${GAMES[i]!.activityId}`).toBeDefined();
      expect(t!.place).toBe(GAMES[i]!.worldId);
    }
    expect(new Set(given.map((t) => t!.id)).size).toBe(GAMES.length);
    // Nothing in the catalog names a game that does not exist.
    const games = new Set(GAMES.map((g) => `${g.worldId}/${g.activityId}`));
    for (const s of PLAY_STICKERS.filter((s) => s.game)) expect(games.has(`${s.place}/${s.game}`), s.id).toBe(true);
  });

  it('has about six starters, from different places, that no game gives', () => {
    expect(STARTERS.length).toBeGreaterThanOrEqual(5);
    expect(STARTERS.length).toBeLessThanOrEqual(8);
    expect(new Set(STARTERS.map((s) => s.place)).size).toBe(STARTERS.length);
    for (const s of STARTERS) expect(s.game, s.id).toBeUndefined();
  });

  it('every sticker and page has its picture, a record of where it came from, and a spoken name', () => {
    const manifest = JSON.parse(readFileSync('public/assets/lantern/manifest.json', 'utf8')) as { files: Record<string, unknown> };
    for (const a of STICKER_PLAY_ASSETS) {
      const file = `public/assets/lantern/${a.file}`;
      expect(existsSync(file), file).toBe(true);
      const head = readFileSync(file).subarray(0, 12);
      expect(head.toString('latin1', 0, 4) + head.toString('latin1', 8, 12), file).toBe('RIFFWEBP');
      expect(manifest.files[a.file], a.file).toBeDefined();
    }
    const ids = PLAY_STICKERS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(LINES.has(stickerNameLine(id)), id).toBe(true);
      expect(LINES.get(stickerNameLine(id))!.text.split(/\s+/).length, id).toBeLessThanOrEqual(6);
    }
    for (const p of PLAY_PAGES) expect(LINES.has(`stickers.page.${p}`), p).toBe(true);
    // Each sticker comes from its own cell of a painted sheet.
    const cells = CATALOG.stickers.map((s) => `${s.sheet}/${s.cell}`);
    expect(new Set(cells).size).toBe(cells.length);
  });

  it('a sticker picture is small: 256 px, and the whole set stays under 2.5 MB', () => {
    let bytes = 0;
    for (const a of STICKER_PLAY_ASSETS) bytes += readFileSync(`public/assets/lantern/${a.file}`).length;
    expect(bytes).toBeLessThan(2.5 * 1024 * 1024);
  });
});

describe('the tray: what a child has', () => {
  it('a new child has the starters, grouped by place in the book\'s order', () => {
    const p = new Progress(memoryStore());
    const groups = ownedByPlace((w, a) => p.isDone(w, a), ORDER);
    expect(groups.flatMap((g) => g.stickers.map((s) => s.id)).sort()).toEqual(STARTERS.map((s) => s.id).sort());
    const order = groups.map((g) => ORDER.indexOf(g.place));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('finishing a game adds its themed sticker to its place', () => {
    const p = new Progress(memoryStore());
    p.complete('shore', 'tide-pool-count');
    const shore = ownedByPlace((w, a) => p.isDone(w, a), ORDER).find((g) => g.place === 'shore')!;
    expect(shore.stickers.map((s) => s.id)).toContain('shore-mermaid');
    expect(shore.stickers.map((s) => s.id)).toContain('shore-conch'); // the starter stays
  });
});

describe('placements', () => {
  it('a placed sticker is saved per child and comes back exactly after a reload', () => {
    const store = memoryStore();
    const p = new Progress(store);
    const n = p.placeSticker(1, 'cove-seahorse', 0.25, 0.5, 7)!;
    expect(n).toBe(0);
    expect(new Progress(store).placements(1)).toEqual([{ n: 0, s: 'cove-seahorse', p: 1, x: 0.25, y: 0.5, r: 7 }]);
    expect(new Progress(store).placements(0)).toEqual([]);
    // Another child has their own pages.
    const id = p.addChild('owl')!;
    p.selectChild(id);
    expect(p.placements(1)).toEqual([]);
  });

  it('keeps a spot inside the page and a tilt within its limit, and refuses unknown stickers and pages', () => {
    const p = new Progress(memoryStore());
    const n = p.placeSticker(0, 'home-cocoa', 1.7, -3, 99)!;
    expect(p.placements(0).find((x) => x.n === n)).toMatchObject({ x: 1, y: 0, r: MAX_TILT });
    expect(p.placeSticker(0, 'not-a-sticker', 0.5, 0.5)).toBeNull();
    expect(p.placeSticker(PLAY_PAGES.length, 'home-cocoa', 0.5, 0.5)).toBeNull();
  });

  it('moving a sticker brings it to the top; taking it off removes only it', () => {
    const p = new Progress(memoryStore());
    const a = p.placeSticker(0, 'home-cocoa', 0.1, 0.1)!;
    const b = p.placeSticker(0, 'xmas-mitten', 0.2, 0.2)!;
    expect(p.moveSticker(a, 0.5, 0.6)).toBe(true);
    expect(p.placements(0).map((x) => x.n)).toEqual([b, a]);
    expect(p.placements(0)[1]).toMatchObject({ x: 0.5, y: 0.6 });
    expect(p.removeSticker(b)).toBe(true);
    expect(p.placements(0).map((x) => x.n)).toEqual([a]);
    expect(p.removeSticker(b)).toBe(false);
    // A new sticker's number is one past the highest saved one.
    expect(p.placeSticker(0, 'xmas-mitten', 0.3, 0.3)).toBe(a + 1);
  });

  it(`holds at most ${PAGE_CAP} stickers on a page; the other pages still take more`, () => {
    const p = new Progress(memoryStore());
    for (let i = 0; i < PAGE_CAP; i++) expect(p.placeSticker(2, 'calm-shooting-star', (i % 10) / 10, 0.5)).not.toBeNull();
    expect(p.pageFull(2)).toBe(true);
    expect(p.placeSticker(2, 'calm-shooting-star', 0.5, 0.5)).toBeNull();
    expect(p.placements(2)).toHaveLength(PAGE_CAP);
    expect(p.placeSticker(0, 'calm-shooting-star', 0.5, 0.5)).not.toBeNull();
    // Taking one off makes room again.
    p.removeSticker(p.placements(2)[0]!.n);
    expect(p.pageFull(2)).toBe(false);
  });

  it('the grown-ups\' reset clears the pages, and only for that child', () => {
    const store = memoryStore();
    const p = new Progress(store);
    p.placeSticker(0, 'home-cocoa', 0.5, 0.5);
    const other = p.addChild('owl')!;
    p.selectChild(other);
    p.placeSticker(0, 'xmas-mitten', 0.5, 0.5);
    p.reset();
    expect(p.placements(0)).toEqual([]);
    expect(saved(store).children.find((c) => c.id === other)!.playPages).toBeUndefined();
    p.selectChild('c1');
    expect(p.placements(0).map((x) => x.s)).toEqual(['home-cocoa']);
    // A reset with only placements still clears them.
    p.reset();
    expect(p.placements(0)).toEqual([]);
  });

  it('a sticker this version does not know is kept but not drawn or counted; a renamed one follows its new id', () => {
    const raw = [
      { n: 0, s: 'from-a-newer-app', p: 0, x: 0.5, y: 0.5, r: 0 },
      { n: 1, s: 'old-crab', p: 0, x: 0.2, y: 0.3, r: 4 },
      { n: 1, s: 'home-cocoa', p: 0, x: 0.2, y: 0.3, r: 4 }, // a repeated number
      { n: 2, s: 'home-cocoa', p: 9, x: 0.2, y: 0.3, r: 4 }, // no such page
      { n: 3, s: 'Bad Id!', p: 0, x: 0.2, y: 0.3, r: 4 },
      'junk',
    ];
    const list = parsePlacements(raw, { 'old-crab': 'shore-crab' });
    expect(list.map((x) => x.s)).toEqual(['from-a-newer-app', 'shore-crab']);
    expect(findPlaySticker('from-a-newer-app')).toBeUndefined();

    const store = memoryStore();
    const p = new Progress(store);
    p.placeSticker(0, 'home-cocoa', 0.5, 0.5);
    const data = saved(store);
    data.children[0]!.playPages = [{ n: 7, s: 'from-a-newer-app', p: 0, x: 0.1, y: 0.1, r: 0 }, ...data.children[0]!.playPages!];
    store.data.set(PROGRESS_KEY, JSON.stringify(data));
    const again = new Progress(store);
    expect(again.placements(0).map((x) => x.s)).toEqual(['home-cocoa']);
    // A new sticker gets a number past the unknown one's, and the unknown one is still saved.
    expect(again.placeSticker(0, 'xmas-mitten', 0.5, 0.5)).toBe(8);
    expect(saved(store).children[0]!.playPages!.map((x) => x.s)).toContain('from-a-newer-app');
  });

  it('a page saved over the cap loads its first stickers only', () => {
    const raw = Array.from({ length: PAGE_CAP + 5 }, (_, n) => ({ n, s: 'home-cocoa', p: 0, x: 0.5, y: 0.5, r: 0 }));
    expect(parsePlacements(raw)).toHaveLength(PAGE_CAP);
    expect(parsePlacements('nonsense')).toEqual([]);
  });
});

describe('the play pages\' layout', () => {
  const P = BOOK.play;
  type Box = { left: number; right: number; top: number; bottom: number };
  const touch = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const around = (p: { x: number; y: number }, w: number, h = w): Box => ({ left: p.x - w / 2, right: p.x + w / 2, top: p.y - h / 2, bottom: p.y + h / 2 });

  it('the column of tabs (play pages, each page, my stickers) is big, apart, and starts at the strip\'s play tab', () => {
    expect(P.columnTab(0)).toEqual(BOOK.playTab);
    expect(PLAY_PAGES.length).toBe(PLAY_PAGE_COUNT);
    expect(BOOK.mineTab).toEqual(P.columnTab(PLAY_PAGES.length + 1));
    expect(BOOK.findsTab).toEqual(BOOK.tabAt(BOOK.tab.count - 2));
    expect(BOOK.homeTab).toEqual(BOOK.tabAt(bookPlaces().length - 1));
    const tabs = Array.from({ length: PLAY_PAGES.length + 2 }, (_, i) => around(P.columnTab(i), BOOK.tab.width, BOOK.tab.height));
    for (const [i, t] of tabs.entries()) {
      expect(t.right, `tab ${i}`).toBeLessThan(P.page.left);
      expect(t.bottom, `tab ${i}`).toBeLessThan(P.page.bottom);
      if (i > 0) expect(touch(t, tabs[i - 1]!)).toBe(false);
    }
    expect(Math.min(BOOK.tab.width, BOOK.tab.height)).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  it('the page, the tray and its tabs fit the sheet and keep clear of the close chevron on either hand', () => {
    for (const hand of ['left', 'right'] as const) {
      const x = P.tray.x[hand];
      const tray = { left: x.left, right: x.right, top: P.tray.top, bottom: P.tray.bottom };
      const close = around(BOOK.close[hand], BOOK.close.size);
      expect(touch(tray, close), hand).toBe(false);
      expect(tray.bottom).toBeLessThanOrEqual(BOOK.paper.bottom);
      expect(tray.top).toBeGreaterThan(P.page.bottom);
      // Eleven place tabs fit along the tray's top edge.
      expect(x.left + 12 + 11 * P.trayTab.pitch).toBeLessThanOrEqual(x.right);
    }
    expect(P.tray.cell).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    expect(P.trayTab.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    expect(P.sticker).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    expect(P.page.right).toBeLessThanOrEqual(BOOK.paper.right);
  });
});
