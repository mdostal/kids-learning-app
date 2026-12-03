import { expect, type Page } from '@playwright/test';
import { tapDesign } from './helpers';

/** Where the "go in?" card's two buttons are, in design pixels. */
export const CARD = { go: { x: 700, y: 610 }, stay: { x: 470, y: 610 } } as const;

/** A sign's centre on screen right now (the home map scrolls under the camera), or null when it is off screen. */
export async function signOnScreen(page: Page, id: string): Promise<{ x: number; y: number } | null> {
  const game = page.locator('#game');
  const signs = (await game.getAttribute('data-signs')) ?? '';
  const entry = signs.split(' ').find((s) => s.startsWith(`${id}:`));
  if (!entry) throw new Error(`no sign "${id}" on the home map`);
  const [wx, wy] = entry.split(':')[1]!.split(',').map(Number);
  const x = wx! - Number(await game.getAttribute('data-cam-x'));
  const y = wy! - Number(await game.getAttribute('data-cam-y'));
  return x > 80 && x < 1100 && y > 150 && y < 760 ? { x, y } : null;
}

/** Tap a sign that is on screen and wait for its card. */
export async function tapSign(page: Page, id: string): Promise<void> {
  const at = await signOnScreen(page, id);
  if (!at) throw new Error(`sign "${id}" is off screen`);
  await tapDesign(page, at.x, at.y);
  await expect(page.locator('#game')).toHaveAttribute('data-card', id, { timeout: 30_000 });
}

export async function answerCard(page: Page, answer: keyof typeof CARD): Promise<void> {
  await page.waitForTimeout(250); // the card fades in
  await tapDesign(page, CARD[answer].x, CARD[answer].y);
  await expect(page.locator('#game')).toHaveAttribute('data-card', 'none');
}
