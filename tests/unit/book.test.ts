import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bookPlaces } from '../../src/core/book';
import { HUB_STICKERS } from '../../src/core/activities/finds/everywhere';
import { BOOK, BOOK_PAGE_HEADER, bookCell, bookGrid, GAME_HEIGHT, GAME_WIDTH, HUD_BUTTONS, hudBox, hudChipBox, MIN_TOUCH_TARGET } from '../../src/core/layout';
import { stickerSlots } from '../../src/core/worlds';

/*
 * The sticker book after the interface redo (ui-redo slice 2,
 * .pHive/epics/ui-redo/stories/ui-redo-2-book.yaml): a sheet under the top
 * bar, a tab per place across its top, and a place's stickers at one size.
 */
const SCENE = readFileSync('src/scenes/StickerBookScene.ts', 'utf8');
type Box = { left: number; right: number; top: number; bottom: number };
const touch = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const around = (p: { x: number; y: number }, w: number, h = w): Box => ({ left: p.x - w / 2, right: p.x + w / 2, top: p.y - h / 2, bottom: p.y + h / 2 });

describe('the sticker book (ui-redo slice 2)', () => {
  it('lies inside the stage and under the top bar, so the bar and its jars stay readable', () => {
    const S = BOOK.sheet;
    expect(S.left).toBeGreaterThanOrEqual(0);
    expect(S.right).toBeLessThanOrEqual(GAME_WIDTH);
    expect(S.bottom).toBeLessThanOrEqual(GAME_HEIGHT);
    const bar = Math.max(...HUD_BUTTONS.map((k) => hudBox(k).bottom), hudChipBox('stars', 3).bottom, hudChipBox('hearts', 2).bottom);
    expect(S.top).toBeGreaterThanOrEqual(bar);
  });

  it('has the play pages\' tab, then one tab per place, then home, then the finds basket, each big enough and none touching', () => {
    const places = bookPlaces();
    // The play pages' tab (sticker-playscape), the places with home last, and the basket.
    expect(BOOK.tab.count).toBe(1 + places.length + 1);
    expect(places[places.length - 1]!.id).toBe('hub');
    expect(BOOK.tab.width).toBeGreaterThanOrEqual(84);
    expect(BOOK.tab.height).toBeGreaterThanOrEqual(72);
    const tabs = [BOOK.playTab, ...Array.from({ length: BOOK.tab.count - 1 }, (_, i) => BOOK.tabAt(i))].map((at) => around(at, BOOK.tab.width, BOOK.tab.height));
    for (const [i, t] of tabs.entries()) {
      expect(t.left, `tab ${i}`).toBeGreaterThanOrEqual(BOOK.paper.left);
      expect(t.right, `tab ${i}`).toBeLessThanOrEqual(BOOK.paper.right);
      expect(t.top, `tab ${i}`).toBeGreaterThanOrEqual(BOOK.paper.top);
      expect(t.bottom, `tab ${i}`).toBeLessThanOrEqual(BOOK.pages.top);
      if (i > 0) expect(touch(t, tabs[i - 1]!), `tab ${i}`).toBe(false);
    }
  });

  it('gives every sticker one place, and every place its name; home has its own tab', () => {
    const places = bookPlaces();
    const all = places.flatMap((p) => p.slots.map((s) => `${s.worldId}/${s.activityId}`));
    const want = [...stickerSlots(), ...HUB_STICKERS].map((s) => `${s.worldId}/${s.activityId}`);
    expect(all.sort()).toEqual(want.sort());
    expect(new Set(all).size).toBe(all.length);
    for (const p of places) {
      expect(p.name, p.id).not.toBe(p.id); // a real name, not an id
      expect(p.skill.length, p.id).toBeGreaterThan(0); // the grown-ups' line
    }
  });

  it('fits every place on one page at one sticker size of at least 76 px, clear of the close chevron on either hand', () => {
    for (const p of bookPlaces()) {
      const cell = bookCell(p.slots.length);
      expect(cell, p.id).toBeGreaterThanOrEqual(80);
      const { cols, fits } = bookGrid(p.slots.length, cell);
      expect(fits, p.id).toBe(true);
      expect(cell - 8, p.id).toBeGreaterThanOrEqual(76); // the sticker drawn in its cell
      const top = BOOK.pages.top + BOOK_PAGE_HEADER;
      for (let i = 0; i < p.slots.length; i++) {
        const at = { x: BOOK.right.left + cell * ((i % cols) + 0.5), y: top + cell * (Math.floor(i / cols) + 0.5) };
        const box = around(at, cell - 8);
        expect(box.right, `${p.id} ${i}`).toBeLessThanOrEqual(BOOK.right.right);
        expect(box.bottom, `${p.id} ${i}`).toBeLessThanOrEqual(BOOK.pages.bottom);
        for (const hand of ['right', 'left'] as const) expect(touch(box, around(BOOK.close[hand], BOOK.close.size)), `${p.id} ${i} ${hand}`).toBe(false);
      }
    }
    // The biggest place still gets a sticker bigger than the old book's 20 px rings.
    expect(bookCell(28)).toBeGreaterThanOrEqual(80);
  });

  it('puts the close chevron in thumb reach: big, near the bottom, on the child\'s hand side', () => {
    expect(BOOK.close.size).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    for (const hand of ['right', 'left'] as const) {
      const at = BOOK.close[hand];
      expect(GAME_HEIGHT - at.y, hand).toBeLessThanOrEqual(100);
      expect(hand === 'right' ? at.x > GAME_WIDTH / 2 : at.x < GAME_WIDTH / 2, hand).toBe(true);
    }
    expect(SCENE).toMatch(/progress\.child\.hand === 'left' \? 'left' : 'right'/);
    // The red X is gone: the chevron is drawn in the sheet's cream and wood.
    expect(SCENE).not.toMatch(/Tex\.Close/);
  });

  it('keeps the finds pages, arrows and the open place inside the sheet', () => {
    const F = BOOK.finds;
    expect(F.left).toBeGreaterThanOrEqual(BOOK.paper.left);
    expect(F.left + F.width).toBeLessThanOrEqual(BOOK.paper.right);
    for (const a of [BOOK.prev, BOOK.next]) {
      const box = around(a, 96);
      expect(box.left).toBeGreaterThanOrEqual(BOOK.sheet.left);
      expect(box.right).toBeLessThanOrEqual(BOOK.sheet.right);
      expect(box.top).toBeGreaterThan(BOOK.pages.top);
    }
    // The shelves' first and last things (96 px, from left + 175 to left + width - 55) stay clear of the page arrows.
    expect(F.left + 175 - 48).toBeGreaterThan(BOOK.prev.x + 48);
    expect(F.left + F.width - 55 + 48).toBeLessThan(BOOK.next.x - 48);
  });

  it('is a collection, not a menu: no play buttons for games, faint pictures of stickers to come, and a still version of every motion', () => {
    expect(SCENE).not.toMatch(/SceneKey\.Activity\b.*launch|scene\.launch\(SceneKey\.Activity/);
    expect(SCENE).toMatch(/setAlpha\(0\.3\)\.setName\('faint'\)/); // the faint picture of the sticker to come
    expect(SCENE).toMatch(/if \(!this\.still\(\)\) this\.tweens\.add\(\{ targets: glow/); // the next sticker's glow
    expect(SCENE).toMatch(/if \(this\.still\(\)\) \{\n\s+this\.cameras\.main\.setAlpha\(0\)/); // the sheet fades instead of sliding
    expect(SCENE).not.toMatch(/Tex\.StickerSlot\)\.setScale\(size\)/); // the old dashed rings on the sticker side
  });
});
