/**
 * The sticker playscape (sticker-playscape epic): free-play stickers a child
 * peels out of a tray and places on painted pages, and the themed sticker
 * each game gives. Plain TypeScript, no Phaser.
 *
 * - Every game has its own themed sticker (content/stickers.json: `place` and
 *   `game`), so earning a game's star gives exactly one sticker, and a place
 *   with many games (the Letter Garden has 28) has as many different ones.
 * - A few starters (`starter: true`) are every child's from the first visit.
 * - A page keeps placements: a sticker id, where it sits (0..1 across and
 *   down the page, so a change of page size keeps the picture), a tilt and
 *   the order. They live in the child's progress (src/core/progress.ts).
 * - A sticker's id is what a page saves, so it never changes. If one must be
 *   renamed, RENAMES maps the old id to the new one when progress loads. A
 *   saved id this version does not know is kept in storage but not drawn and
 *   not counted (an older or newer version of the app may know it).
 */

import CATALOG from '../../content/stickers.json';

export interface PlaySticker {
  id: string;
  /** A world id, or "hub" for home. */
  place: string;
  /** The activity whose star gives it (absent for a starter). */
  game?: string;
  starter?: true;
}

/** A sticker placed on a play page, as saved. */
export interface Placement {
  /** Its number on this child's pages (unique among the saved ones: one past the highest), so a move or a removal names it. */
  n: number;
  /** The sticker id. */
  s: string;
  /** The page (an index into PLAY_PAGES). */
  p: number;
  /** Its middle, 0..1 across and down the page. */
  x: number;
  y: number;
  /** Its tilt in whole degrees. */
  r: number;
}

export const PLAY_STICKERS: readonly PlaySticker[] = CATALOG.stickers.map((s) => {
  const out: PlaySticker = { id: s.id, place: s.place };
  if ('game' in s && s.game) out.game = s.game;
  if ('starter' in s && s.starter) out.starter = true;
  return out;
});

/** The play pages, in the book's order (their painted backdrops are sticker-play/pages/<id>.webp). */
export const PLAY_PAGES: readonly string[] = CATALOG.pages.map((p) => p.id);

/** At most this many stickers on one page, so it stays smooth on a slow tablet. */
export const PAGE_CAP = 40;

/** Everything one child may keep saved, known or not (a guard against a broken store growing without end). */
export const SAVED_CAP = PAGE_CAP * 5;

/** The most a sticker leans either way, in degrees. */
export const MAX_TILT = 12;

/** Old sticker id -> new one. Add a line here when an id must change; never reuse an old id for another picture. */
export const RENAMES: Readonly<Record<string, string>> = {};

const BY_ID = new Map(PLAY_STICKERS.map((s) => [s.id, s]));
const BY_GAME = new Map(PLAY_STICKERS.filter((s) => s.game).map((s) => [`${s.place}/${s.game}`, s]));
const ID_RE = /^[a-z0-9-]{1,40}$/;

export function findPlaySticker(id: string): PlaySticker | undefined {
  return BY_ID.get(id);
}

/** The themed sticker a game gives (undefined for a game with none yet). */
export function themedSticker(worldId: string, activityId: string): PlaySticker | undefined {
  return BY_GAME.get(`${worldId}/${activityId}`);
}

export const STARTERS: readonly PlaySticker[] = PLAY_STICKERS.filter((s) => s.starter);

/** The spoken name of a sticker (content/lines/stickers.json). */
export function stickerNameLine(id: string): string {
  return `stickers.name.${id}`;
}

/** A sticker sheet's cells are this many px square (tools/stickers/pack.py). */
export const STICKER_CELL = 256;

/** No sheet is wider than this many cells (2048 px). */
const SHEET_MAX_COLS = 8;

/**
 * The grid of a place's sheet for `count` stickers: rows = ceil(count / 8), cols = ceil(count / rows).
 * tools/stickers/pack.py packs with the same rule, and the unit tests check every sheet's size against it.
 */
export function sheetGrid(count: number): { cols: number; rows: number } {
  const rows = Math.ceil(count / SHEET_MAX_COLS);
  return { cols: Math.ceil(count / rows), rows };
}

/** Each place's stickers in catalog order: a sticker's frame on its place's sheet is its index here. */
const BY_PLACE = new Map<string, PlaySticker[]>();
for (const s of PLAY_STICKERS) BY_PLACE.set(s.place, [...(BY_PLACE.get(s.place) ?? []), s]);

/** The places that have a sticker sheet, in catalog order. */
export const STICKER_PLACES: readonly string[] = [...BY_PLACE.keys()];

/** How many stickers a place's sheet holds. */
export function sheetCount(place: string): number {
  return BY_PLACE.get(place)?.length ?? 0;
}

/** The texture key of a place's sticker sheet. */
export function sheetTexture(place: string): string {
  return `play.sheet.${place}`;
}

/** What a scene loads: a picture, or (with `cell`) a sprite sheet of cell x cell frames. */
export interface PlayAsset {
  key: string;
  /** Under public/assets/lantern/. */
  file: string;
  cell?: number;
}

/** A place's sticker sheet as an asset (one webp; tools/stickers/pack.py). */
export function sheetAsset(place: string): PlayAsset {
  return { key: sheetTexture(place), file: `sticker-play/sheets/${place}.webp`, cell: STICKER_CELL };
}

/** Where a sticker's picture is: its place's sheet and its frame there (undefined for an id this version does not know). */
export function stickerFrame(id: string): { key: string; frame: number } | undefined {
  const s = BY_ID.get(id);
  if (!s) return undefined;
  return { key: sheetTexture(s.place), frame: BY_PLACE.get(s.place)!.indexOf(s) };
}

/** The sheets that hold these sticker ids (unknown ids need none), each once. */
export function sheetsFor(ids: Iterable<string>): PlayAsset[] {
  const places = new Set<string>();
  for (const id of ids) {
    const s = BY_ID.get(id);
    if (s) places.add(s.place);
  }
  return [...places].map(sheetAsset);
}

export function pageTexture(id: string): string {
  return `play.page.${id}`;
}

/** A play page's painted backdrop as an asset. */
export function pageAsset(id: string): PlayAsset {
  return { key: pageTexture(id), file: `sticker-play/pages/${id}.webp` };
}

/** Every file the playscape loads (paths under public/assets/lantern/), with its texture key: a sheet per place, and the pages. */
export const STICKER_PLAY_ASSETS: readonly PlayAsset[] = [...STICKER_PLACES.map(sheetAsset), ...PLAY_PAGES.map(pageAsset)];

/**
 * The stickers a child has, grouped by place in `order` (the book's place order), each place's in
 * catalog order: the starters, and the themed sticker of every game finished.
 */
export function ownedByPlace(isDone: (worldId: string, activityId: string) => boolean, order: readonly string[]): { place: string; stickers: PlaySticker[] }[] {
  const owned = PLAY_STICKERS.filter((s) => s.starter || (s.game !== undefined && isDone(s.place, s.game)));
  return order.map((place) => ({ place, stickers: owned.filter((s) => s.place === place) })).filter((g) => g.stickers.length > 0);
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A spot on the page as saved: inside 0..1, four places after the point. */
export function pageSpot(v: number): number {
  return Math.round(clamp(Number.isFinite(v) ? v : 0.5, 0, 1) * 10000) / 10000;
}

/** A tilt as saved: whole degrees within MAX_TILT. */
export function pageTilt(v: number): number {
  return Math.round(clamp(Number.isFinite(v) ? v : 0, -MAX_TILT, MAX_TILT));
}

/** How many of `list` sit on `page` and are drawn (known stickers). */
export function onPage(list: readonly Placement[], page: number): Placement[] {
  return list.filter((pl) => pl.p === page && BY_ID.has(pl.s));
}

/**
 * Saved placements, as far as they still make sense: renamed ids follow RENAMES, unknown ids are kept
 * (not drawn), bad entries and repeats of a number go, and each page keeps at most PAGE_CAP known
 * stickers (the first ones, which sit underneath).
 */
export function parsePlacements(v: unknown, renames: Readonly<Record<string, string>> = RENAMES): Placement[] {
  if (!Array.isArray(v)) return [];
  const out: Placement[] = [];
  const seen = new Set<number>();
  const perPage = new Map<number, number>();
  for (const raw of v) {
    if (out.length >= SAVED_CAP) break;
    if (!raw || typeof raw !== 'object') continue;
    const o = raw as Record<string, unknown>;
    if (typeof o.s !== 'string' || !ID_RE.test(o.s)) continue;
    if (typeof o.n !== 'number' || !Number.isInteger(o.n) || o.n < 0 || seen.has(o.n)) continue;
    if (typeof o.p !== 'number' || !Number.isInteger(o.p) || o.p < 0 || o.p >= PLAY_PAGES.length) continue;
    if (typeof o.x !== 'number' || typeof o.y !== 'number') continue;
    const s = renames[o.s] ?? o.s;
    if (BY_ID.has(s)) {
      const n = perPage.get(o.p) ?? 0;
      if (n >= PAGE_CAP) continue;
      perPage.set(o.p, n + 1);
    }
    seen.add(o.n);
    out.push({ n: o.n, s, p: o.p, x: pageSpot(o.x), y: pageSpot(o.y), r: pageTilt(typeof o.r === 'number' ? o.r : 0) });
  }
  return out;
}

/**
 * A free spot on a page for a sticker put on without dragging (the book's
 * accessible "put it on the page" button, ui-redo slice 5): of a grid of
 * candidate spots (0..1 across and down, kept off the edges), the one
 * farthest from every sticker already there, reading order breaking ties. The
 * page is wider than tall, so distances across count by `aspect`.
 */
export function freeSpot(placed: readonly { x: number; y: number }[], aspect = 1.6, cols = 7, rows = 4): { x: number; y: number } {
  let best = { x: 0.5, y: 0.5 };
  let bestD = -1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = pageSpot(0.12 + (0.76 * c) / (cols - 1));
      const y = pageSpot(0.18 + (0.64 * r) / (rows - 1));
      const d = placed.length === 0 ? Math.hypot((x - 0.5) * aspect, y - 0.5) * -1 : Math.min(...placed.map((p) => Math.hypot((p.x - x) * aspect, p.y - y)));
      if (d > bestD + 1e-9) {
        bestD = d;
        best = { x, y };
      }
    }
  }
  return best;
}

/** Move a placed sticker one keyboard step (arrow keys on its mirror): `step` of the page, kept on the page. */
export function nudgeSpot(at: { x: number; y: number }, dx: -1 | 0 | 1, dy: -1 | 0 | 1, step = 0.05): { x: number; y: number } {
  return { x: pageSpot(Math.min(0.94, Math.max(0.06, at.x + dx * step))), y: pageSpot(Math.min(0.92, Math.max(0.08, at.y + dy * step))) };
}
