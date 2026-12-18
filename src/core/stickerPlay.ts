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

export function stickerTexture(id: string): string {
  return `play.sticker.${id}`;
}

export function pageTexture(id: string): string {
  return `play.page.${id}`;
}

/** Every file the playscape loads (paths under public/assets/lantern/), with its texture key. */
export const STICKER_PLAY_ASSETS: readonly { key: string; file: string }[] = [
  ...PLAY_STICKERS.map((s) => ({ key: stickerTexture(s.id), file: `sticker-play/${s.id}.webp` })),
  ...PLAY_PAGES.map((p) => ({ key: pageTexture(p), file: `sticker-play/pages/${p}.webp` })),
];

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
