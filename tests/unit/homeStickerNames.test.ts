import { describe, expect, it } from 'vitest';
import { HUB_STICKERS } from '../../src/core/activities/finds/everywhere';
import { stickerNameLine } from '../../src/core/book';
import { LINES } from '../../src/content';
import { stickerSlots } from '../../src/core/worlds';

describe("the sticker book names every sticker's game (ui-redo slice 2 follow-up)", () => {
  const catalog = LINES;
  const has = (id: string) => catalog.has(id);

  it('home stickers (today finds, the peek-a-boo friends, the season trees) have their own name lines', () => {
    for (const slot of HUB_STICKERS) {
      const id = stickerNameLine(slot, has);
      expect(id, slot.activityId).toBe(slot.activityId.startsWith('season-tree-') ? 'games.name.season-tree' : `finds.home.${slot.activityId}`);
      expect(catalog.get(id!)!.text.length).toBeGreaterThan(0);
    }
  });

  it("world stickers say their game's name", () => {
    for (const slot of stickerSlots()) expect(stickerNameLine(slot, has), `${slot.worldId}/${slot.activityId}`).toMatch(/^games\.name\./);
  });
});
