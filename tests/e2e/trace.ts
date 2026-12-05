import { waitFor } from './test';
import { expect, type Page } from '@playwright/test';
import { DESIGN, tapDesign } from './helpers';

/* Drawing along the Doodle Path's strokes (data-trace on #game), shared by the e2e and media specs. */

export type Pt = { x: number; y: number };
export const parse = (s: string): Pt[] =>
  s.split(';').map((p) => {
    const [x, y] = p.split(',').map(Number);
    return { x, y };
  });

/** Draw one line through design-pixel points with the mouse, like a finger pulling along. */
export async function drag(page: Page, pts: Pt[], opts: { up?: boolean; down?: boolean } = {}): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = (p: Pt) => ({ x: box.x + (p.x / DESIGN.width) * box.width, y: box.y + (p.y / DESIGN.height) * box.height });
  const first = at(pts[0]);
  // down: false carries on a line whose finger is still down (from a drag with up: false).
  if (opts.down !== false) {
    await page.mouse.move(first.x, first.y);
    await page.mouse.down();
  }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    // A move every ~28 px: the engine fills the gaps a fast finger leaves (densify in src/core/activities/writing/trace.ts),
    // and every move costs a rendered frame, which is slow on a loaded headless box.
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 28));
    for (let k = 1; k <= steps; k++) {
      const p = at({ x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps });
      await page.mouse.move(p.x, p.y);
    }
  }
  if (opts.up !== false) await page.mouse.up();
}

/**
 * Play an open writing activity to the end by drawing what data-trace marks
 * (each free stroke, split by "|"), and tapping what data-pick marks (a
 * letter to find, a card front or word, the card's check).
 */
export async function writeToEnd(page: Page, kind: string, maxLines = 120): Promise<void> {
  const game = page.locator('#game');
  let last = '';
  let same = 0;
  for (let i = 0; i < maxLines; i++) {
    if ((await game.getAttribute('data-activity')) !== `${kind}:play`) break;
    const pick = (await game.getAttribute('data-pick')) ?? '';
    if (pick) {
      const [x, y] = pick.split(',').map(Number);
      await tapDesign(page, x, y);
      await page.waitForTimeout(900);
      continue;
    }
    const trace = (await game.getAttribute('data-trace')) ?? '';
    // The same mark again means the last line was not taken yet (a show, a lead or speech): give it a moment.
    if (!trace || (trace === last && same++ < 3)) {
      await page.waitForTimeout(500);
      continue;
    }
    if (trace !== last) same = 0;
    last = trace;
    for (const stroke of trace.split('|')) await drag(page, parse(stroke));
    await page.waitForTimeout(600);
  }
  await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(20_000) });
}
