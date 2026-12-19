import { HUB_ID, HUB_STICKERS, SEASON_TREE_ID } from './activities/finds/everywhere';
import { findPlace } from './places';
import { allActivities, findWorld, gameNameLine, stickerSlots, WORLDS, type StickerSlot } from './worlds';

/**
 * The sticker book's places (ui-redo slice 2): one tab per world, in the
 * worlds' order, then home. Each holds its own stickers and what its page
 * header says. Plain TypeScript, no Phaser.
 */
export interface PlaceTab {
  id: string;
  name: string;
  /** What it teaches, for grown-ups (the page's small second line). */
  skill: string;
  slots: readonly StickerSlot[];
}

/** Every place's tab, in the book's order: the worlds, then home. */
export function bookPlaces(): PlaceTab[] {
  const slots = stickerSlots();
  const tabs: PlaceTab[] = WORLDS.map((w) => {
    const place = findPlace(w.id);
    return { id: w.id, name: place?.name ?? w.id, skill: place?.skill ?? '', slots: slots.filter((s) => s.worldId === w.id) };
  });
  tabs.push({ id: HUB_ID, name: 'Home', skill: 'Finding things around home', slots: HUB_STICKERS });
  return tabs;
}

/** The name lines of home's stickers that are not a world's game (content/lines/finds.json `home.*`). */
export const HOME_NAME_LINES: Readonly<Record<string, string>> = {
  'daily-finds': 'finds.home.daily-finds',
  peekaboo: 'finds.home.peekaboo',
};

/**
 * The line that names the game a sticker comes from, or undefined: a world's
 * game says its name (`games.name.<kind>`), a home sticker its own (today's
 * finds, the peek-a-boo friends; a season tree's badge says the season tree's game).
 */
export function stickerNameLine(slot: StickerSlot, has: (id: string) => boolean): string | undefined {
  if (slot.worldId === HUB_ID) {
    const id = slot.activityId.startsWith(`${SEASON_TREE_ID}-`) ? gameNameLine('season-tree') : HOME_NAME_LINES[slot.activityId];
    return id && has(id) ? id : undefined;
  }
  const world = findWorld(slot.worldId);
  const kind = world ? allActivities(world).find((a) => a.id === slot.activityId)?.kind : undefined;
  return kind && has(gameNameLine(kind)) ? gameNameLine(kind) : undefined;
}
