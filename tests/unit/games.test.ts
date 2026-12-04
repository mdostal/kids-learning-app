import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { ACTIVITY_NAME, HUD } from '../../src/core/layout';
import { ACTIVITY_KINDS, gameArt, gameNameLine, WORLDS, zonesOf } from '../../src/core/worlds';

const nameOf = (kind: (typeof ACTIVITY_KINDS)[number]) => LINES.get(gameNameLine(kind))?.text;

describe('game names (W21b)', () => {
  it('every game has a name, and every name belongs to a game', () => {
    for (const kind of ACTIVITY_KINDS) expect(nameOf(kind), kind).toBeTruthy();
    const named = [...LINES.keys()].filter((id) => id.startsWith('games.name.')).map((id) => id.slice('games.name.'.length));
    expect(named.sort()).toEqual([...ACTIVITY_KINDS].sort());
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
