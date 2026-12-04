import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { ACTIVITY_AREA, ACTIVITY_BAR, ACTIVITY_NAME, HUD, QUESTION_NOTE } from '../../src/core/layout';
import { POINTS } from '../../src/scenes/activities/letters/layout';
import { ACTIVITY_KINDS, gameArt, gameAskLine, gameNameLine, WORLDS, zonesOf } from '../../src/core/worlds';

const nameOf = (kind: (typeof ACTIVITY_KINDS)[number]) => LINES.get(gameNameLine(kind))?.text;

describe('game names (W21b)', () => {
  it('every game has a name, and every name belongs to a game', () => {
    for (const kind of ACTIVITY_KINDS) expect(nameOf(kind), kind).toBeTruthy();
    const named = [...LINES.keys()].filter((id) => id.startsWith('games.name.')).map((id) => id.slice('games.name.'.length));
    expect(named.sort()).toEqual([...ACTIVITY_KINDS].sort());
  });

  it('every game says what it asks: two to five words, not just its name again, and it fits the plate', () => {
    const n = ACTIVITY_NAME;
    const room = n.maxWidth - n.art - 56;
    const asked = [...LINES.keys()].filter((id) => id.startsWith('games.ask.')).map((id) => id.slice('games.ask.'.length));
    expect(asked.sort()).toEqual([...ACTIVITY_KINDS].sort());
    for (const kind of ACTIVITY_KINDS) {
      const ask = LINES.get(gameAskLine(kind))!.text;
      expect(ask, kind).toMatch(/^[A-Z][A-Za-z', -]*[.?]$/);
      expect(ask.split(' ').length, ask).toBeGreaterThanOrEqual(2);
      expect(ask.split(' ').length, ask).toBeLessThanOrEqual(5);
      // Not the name again, even with "a" and "the" put in or left out.
      const bare = (t: string) => t.replace(/[.?]$/, '').toLowerCase().split(' ').filter((w) => w !== 'a' && w !== 'the').join(' ');
      expect(bare(ask), kind).not.toBe(bare(nameOf(kind)!));
      expect(room / (ask.length * n.askFont * 0.56), ask).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('a name is one to four words, starts with a capital and ends with a full stop', () => {
    for (const kind of ACTIVITY_KINDS) {
      const name = nameOf(kind)!;
      expect(name, kind).toMatch(/^[A-Z][A-Za-z' -]*\.$/);
      expect(name.split(' ').length, name).toBeLessThanOrEqual(4);
    }
  });

  it('the name plate at its widest stays clear of the map button and the lock, and no name has to shrink much to fit', () => {
    const n = ACTIVITY_NAME;
    const button = 48; // half a top bar button
    expect(n.x - n.maxWidth / 2 - n.border).toBeGreaterThanOrEqual(HUD.map.x + button);
    expect(n.x + n.maxWidth / 2 + n.border).toBeLessThanOrEqual(HUD.grownUp.x - button);
    // Below it is the panel's bar row (88 px buttons, and some games' own tools 96 px high).
    expect(n.y + n.height / 2 + n.border).toBeLessThanOrEqual(ACTIVITY_BAR.easy.y - 48);
    // In the hub the cloud button is there too.
    expect(n.hubX - n.maxWidth / 2 - n.border).toBeGreaterThanOrEqual(HUD.breathe.x + button);
    expect(n.hubX + n.maxWidth / 2 + n.border).toBeLessThanOrEqual(HUD.grownUp.x - button);
    // About 0.56 of the font size per letter, bold; a wider font is drawn smaller (ActivityScene.addNamePlate).
    const room = n.maxWidth - n.art - 56;
    for (const kind of ACTIVITY_KINDS) {
      const name = nameOf(kind)!.replace(/\.$/, '');
      expect(room / (name.length * n.font * 0.56), name).toBeGreaterThanOrEqual(0.85);
    }
  });

  it('no two games on one screen share a name', () => {
    for (const w of WORLDS)
      for (const z of zonesOf(w)) {
        const names = z.activities.filter((a) => a.kind).map((a) => nameOf(a.kind!));
        expect(new Set(names).size, `${w.id}/${z.id}: ${names.join(' | ')}`).toBe(names.length);
      }
  });

  it("a game's picture is the art of the sticker its spot gives", () => {
    for (const w of WORLDS) for (const z of zonesOf(w)) for (const a of z.activities) expect(gameArt(w.id, a.id), `${w.id}/${a.id}`).toBe(a.sticker);
    expect(gameArt('nowhere', 'nothing')).toBeUndefined();
    expect(gameArt('writing', 'nothing')).toBeUndefined();
  });
});

describe('the "how many?" note in the bar row', () => {
  const { bar, barAt, border } = QUESTION_NOTE;
  const edge = border / 2;

  it('sits between Easy / Hard and the points, clear of both', () => {
    expect(barAt.x - bar.w / 2 - edge).toBeGreaterThanOrEqual(ACTIVITY_BAR.hard.x + 48 + 24);
    // The points are a star (about 30 px to each side of its middle) and a number to its right.
    expect(barAt.x + bar.w / 2 + edge).toBeLessThanOrEqual(POINTS.x - 30 - 24);
  });

  it("sits under the game's name plate and above the play area", () => {
    const n = ACTIVITY_NAME;
    expect(barAt.y - bar.h / 2 - edge).toBeGreaterThan(n.y + n.height / 2 + n.border);
    expect(barAt.y + bar.h / 2 + edge).toBeLessThanOrEqual(ACTIVITY_AREA.top);
  });

  it('has a picture, an "is" sign and an answer box that sit side by side inside the card, in both sizes', () => {
    const N = QUESTION_NOTE;
    for (const size of [N.big, bar]) {
      const k = size.w / N.big.w;
      const picture = Math.min(size.h - 32, N.picture * k);
      // Left to right: card edge, picture, bars, box, card edge, with a little air between each.
      expect(-N.pictureDx * k - picture / 2).toBeGreaterThanOrEqual(-size.w / 2 + 8);
      expect(-N.pictureDx * k + picture / 2).toBeLessThanOrEqual(-N.barsDx * k - 4);
      expect((-N.barsDx + N.barsW) * k).toBeLessThanOrEqual(N.boxDx * k - size.box / 2 - 4);
      expect(N.boxDx * k + size.box / 2).toBeLessThanOrEqual(size.w / 2 - 8);
      expect(size.box).toBeLessThanOrEqual(size.h - 16);
    }
  });
});
