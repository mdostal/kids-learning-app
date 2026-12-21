import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANTERN_ASSETS } from '../../src/core/lantern/assets';
import type { PlushHatAnchor } from '../../src/core/lantern/plushAnchors';
import {
  PLUSH_CELL,
  PLUSH_OVER_HAT_ASSET,
  PLUSH_SKINS,
  plushHatPlacement,
  type PlushSkinSpec,
} from '../../src/core/lantern/plushSprites';

const ROOT = join(__dirname, '../../public/assets/lantern');

/** Width and height of a VP8X (extended, with alpha) WebP. */
function webpSize(file: string): { w: number; h: number } {
  const b = readFileSync(join(ROOT, file));
  expect(b.toString('ascii', 12, 16)).toBe('VP8X');
  return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
}

/** Every cell that can wear the Dress-up hat: the 8 atlas frames, the walk strip, and the base-look seat cells. */
function hatCells(spec: PlushSkinSpec): { cell: string; anchor: PlushHatAnchor }[] {
  const out = spec.hatAnchor.map((anchor, f) => ({ cell: `${spec.skin} frame ${f}`, anchor }));
  (spec.walkHatAnchor ?? []).forEach((anchor, f) => out.push({ cell: `${spec.skin} walk ${f}`, anchor }));
  spec.seat?.looks.forEach((look, i) => {
    const anchor = spec.seatHatAnchor?.[i];
    if (look === null) {
      expect(anchor, `${spec.skin} seat ${i}`).toBeTruthy();
      out.push({ cell: `${spec.skin} seat ${i}`, anchor: anchor! });
    }
  });
  return out;
}

// Founder, 2026-12-20: "floating hats that dont fit and actually align OVER the characters".
describe('the Dress-up hat fits every plush head', () => {
  const all = PLUSH_SKINS.flatMap(hatCells);

  it('has a fit for every frame, walk frame and base-look seat cell of every skin', () => {
    for (const spec of PLUSH_SKINS) expect(spec.hatAnchor, spec.skin).toHaveLength(8);
    expect(PLUSH_SKINS.find((s) => s.skin === 'lantern')!.walkHatAnchor).toHaveLength(4);
    expect(all.length).toBeGreaterThanOrEqual(12 * 9);
  });

  it('is as wide as the head at the brim (0.9 to 1.15 of the measured head width)', () => {
    for (const { cell, anchor } of all) {
      const ratio = plushHatPlacement(anchor).brimWidth / anchor.width;
      expect(ratio, cell).toBeGreaterThanOrEqual(0.9);
      expect(ratio, cell).toBeLessThanOrEqual(1.15);
    }
  });

  it('sits on the head: the brim at or below the skull top, the crown covered, no gap', () => {
    for (const { cell, anchor } of all) {
      const hat = plushHatPlacement(anchor);
      expect(hat.brimY, cell).toBeGreaterThanOrEqual(anchor.skullTop);
      expect(hat.top, cell).toBeLessThan(anchor.skullTop);
    }
  });

  it('stays above the eyes', () => {
    for (const { cell, anchor } of all) {
      expect(plushHatPlacement(anchor).bottom, cell).toBeLessThanOrEqual(anchor.eyeTop);
      expect(anchor.skullTop, cell).toBeLessThan(anchor.eyeTop);
    }
  });

  it('is sized to each head, not one size for all', () => {
    const widths = all.map(({ anchor }) => Math.round(anchor.width));
    expect(Math.max(...widths) - Math.min(...widths)).toBeGreaterThan(20);
    for (const { cell, anchor } of all) {
      // A head, not a head plus its ears: well inside the cell and about a plush head wide.
      expect(anchor.width, cell).toBeGreaterThan(60);
      expect(anchor.width, cell).toBeLessThan(140);
      expect(Math.abs(anchor.x), cell).toBeLessThan(PLUSH_CELL.width / 4);
    }
  });

  it('shows the Lantern Kin antennae over the hat in every frame, from pieces inside the over-hat atlas', () => {
    expect(LANTERN_ASSETS.some((a) => a.key === PLUSH_OVER_HAT_ASSET.key && a.file === PLUSH_OVER_HAT_ASSET.file)).toBe(true);
    const atlas = webpSize(PLUSH_OVER_HAT_ASSET.file);
    for (const skin of ['lantern', 'wick', 'glim', 'pipkin']) {
      for (const { cell, anchor } of hatCells(PLUSH_SKINS.find((s) => s.skin === skin)!)) {
        expect(anchor.over, cell).not.toBeNull();
      }
    }
    for (const { cell, anchor } of all) {
      const p = anchor.over;
      if (!p) continue;
      expect(p.ax + p.w, cell).toBeLessThanOrEqual(atlas.w);
      expect(p.ay + p.h, cell).toBeLessThanOrEqual(atlas.h);
      // The piece is the head's top: above the brim (plus the soft overlap), inside the cell.
      expect(p.y, cell).toBeGreaterThanOrEqual(-PLUSH_CELL.footY);
      expect(p.y, cell).toBeLessThan(anchor.y + 4);
      expect(p.x, cell).toBeGreaterThanOrEqual(-PLUSH_CELL.width / 2);
      expect(p.x + p.w, cell).toBeLessThanOrEqual(PLUSH_CELL.width / 2);
    }
  });
});
