import { HUB_ID, HUB_STICKERS } from './activities/finds/everywhere';
import { findPlace } from './places';
import { stickerSlots, WORLDS, type StickerSlot } from './worlds';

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
