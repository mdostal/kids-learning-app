import { describe, expect, it } from 'vitest';
import { Jigsaw, JIGSAW_BOARD, JIGSAW_LEVELS, LOOSE_AREA, LOOSE_GAP } from '../../src/core/activities/calm/jigsaw';
import { BLOCKS } from '../../src/core/activities/maker/house';
import { STAGE } from '../../src/core/activities/maker/levels';
import { QUILT_COLORS, QUILT_LEVELS } from '../../src/core/activities/maker/quilt';
import { GAME_HEIGHT } from '../../src/core/layout';
import { HUB_DOOR_Y, HUB_WIDTH, NUBBIN_CORNER, PLACES } from '../../src/core/places';
import { seededRng } from '../../src/core/activities/rules';
import { blockAt, K16_GAP, K16_TARGET, QUILT_CARD, QUILT_TARGET, quiltGrid, quiltSquareAt, SLOT_AT, TRAY } from '../../src/scenes/activities/maker/layout';

/*
 * Story K16 layout: band targets (A 96, B 80, C 64) with 24 px between
 * targets, every target inside its area.
 */

const BAND = { A: 96, B: 80, C: 64 } as const;
const GAP = 24;

describe('K16 targets and spacing', () => {
  it('uses the band A target and the 24 px gap', () => {
    expect(K16_TARGET).toBe(BAND.A);
    expect(K16_GAP).toBe(GAP);
  });

  it('BD-06 blocks and BD-09 swatches: 96 px, 24 px apart, inside the tray', () => {
    const n = Math.max(BLOCKS.length, QUILT_COLORS.length);
    for (let i = 0; i < n; i++) {
      const at = blockAt(i);
      expect(at.x - K16_TARGET / 2).toBeGreaterThanOrEqual(TRAY.left);
      expect(at.x + K16_TARGET / 2).toBeLessThanOrEqual(TRAY.right);
      expect(at.y + K16_TARGET / 2).toBeLessThanOrEqual(GAME_HEIGHT);
      if (i > 0) expect(at.y - blockAt(i - 1).y).toBeGreaterThanOrEqual(K16_TARGET + GAP);
    }
  });

  it('BD-06 L3 slots are separate 96 px targets on the stage', () => {
    const slots = Object.values(SLOT_AT);
    for (const s of slots) {
      expect(s.x - K16_TARGET / 2).toBeGreaterThanOrEqual(STAGE.left);
      expect(s.x + K16_TARGET / 2).toBeLessThanOrEqual(STAGE.right);
      expect(s.y + K16_TARGET / 2).toBeLessThanOrEqual(STAGE.bottom);
    }
    for (let i = 0; i < slots.length; i++)
      for (let j = i + 1; j < slots.length; j++) {
        const far = Math.max(Math.abs(slots[i].x - slots[j].x), Math.abs(slots[i].y - slots[j].y));
        expect(far, `${Object.keys(SLOT_AT)[i]} / ${Object.keys(SLOT_AT)[j]}`).toBeGreaterThanOrEqual(K16_TARGET + GAP);
      }
  });

  it('BD-09 quilt squares step through the bands, 24 px apart, inside the stage', () => {
    expect(QUILT_TARGET).toEqual([BAND.A, BAND.B, BAND.C]);
    QUILT_LEVELS.forEach((level, l) => {
      const g = quiltGrid(l, level.size);
      expect(g.cell).toBe(QUILT_TARGET[l]);
      expect(g.pitch - g.cell).toBe(GAP);
      const first = quiltSquareAt(g, 0);
      const last = quiltSquareAt(g, level.size * level.size - 1);
      expect(first.x - g.cell / 2).toBeGreaterThanOrEqual(STAGE.left);
      expect(first.y - g.cell / 2).toBeGreaterThanOrEqual(STAGE.top);
      expect(last.x + g.cell / 2).toBeLessThanOrEqual(STAGE.right);
      expect(last.y + g.cell / 2).toBeLessThanOrEqual(STAGE.bottom);
      // L2's card row sits above the quilt, clear of it.
      if (level.rule === 'copy') expect(g.top - (QUILT_CARD.y + QUILT_CARD.cell / 2)).toBeGreaterThanOrEqual(GAP);
    });
  });

  it('CA-10 jigsaw: board cells and loose pieces are at least 96 px; loose pieces lie 24 px apart, clear of the board', () => {
    expect(LOOSE_AREA.left - (JIGSAW_BOARD.x + JIGSAW_BOARD.size)).toBeGreaterThanOrEqual(GAP);
    for (const level of JIGSAW_LEVELS) {
      const j = new Jigsaw('easy', seededRng(7), level);
      expect(j.cell).toBeGreaterThanOrEqual(BAND.A);
      const shown = j.cell * j.looseScale;
      expect(shown, `grid ${level.grid}`).toBeGreaterThanOrEqual(BAND.A);
      expect(LOOSE_GAP).toBe(GAP);
      for (const p of j.pieces) {
        expect(p.x - shown / 2).toBeGreaterThanOrEqual(LOOSE_AREA.left);
        expect(p.x + shown / 2).toBeLessThanOrEqual(LOOSE_AREA.right);
        expect(p.y - shown / 2).toBeGreaterThanOrEqual(LOOSE_AREA.top);
        expect(p.y + shown / 2).toBeLessThanOrEqual(LOOSE_AREA.bottom);
      }
      for (let a = 0; a < j.pieces.length; a++)
        for (let b = a + 1; b < j.pieces.length; b++) {
          const pa = j.pieces[a];
          const pb = j.pieces[b];
          const far = Math.max(Math.abs(pa.x - pb.x), Math.abs(pa.y - pb.y));
          expect(far).toBeGreaterThanOrEqual(shown + GAP);
        }
    }
  });
});

describe("Nubbin's corner (BD-07 window, BD-10 tree)", () => {
  const { room, window: win, tree } = NUBBIN_CORNER;
  const lastDoor = Math.max(...PLACES.map((p) => p.doorX));

  it('sits past the last door of Learning Lane, inside the hub', () => {
    expect(room.x - room.width / 2).toBeGreaterThan(lastDoor);
    expect(tree.x + 150).toBeLessThanOrEqual(HUB_WIDTH);
    expect(room.y).toBe(HUB_DOOR_Y);
    expect(tree.y).toBe(HUB_DOOR_Y);
  });

  it('the window is a big target inside the house wall, and the tree stands clear of the house', () => {
    expect(win.width).toBeGreaterThanOrEqual(BAND.A);
    expect(win.height).toBeGreaterThanOrEqual(BAND.A);
    expect(win.x - win.width / 2).toBeGreaterThan(room.x - room.width / 2);
    expect(win.x + win.width / 2).toBeLessThan(room.x + room.width / 2);
    expect(win.y - win.height / 2).toBeGreaterThan(room.y - room.height);
    expect(win.y + win.height / 2).toBeLessThan(room.y);
    expect(tree.x - 130 - (room.x + room.width / 2 + 30)).toBeGreaterThanOrEqual(GAP);
  });
});
