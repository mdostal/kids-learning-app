import { expect, type Page } from '@playwright/test';

export const DESIGN = { width: 1180, height: 820 };

/** Tap a point given in game design pixels, whatever size the canvas is scaled to. */
export async function tapDesign(page: Page, x: number, y: number): Promise<void> {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('canvas not found');
  await page.touchscreen.tap(box.x + (x / DESIGN.width) * box.width, box.y + (y / DESIGN.height) * box.height);
}

/** Counts AudioContext constructions so tests can prove there is no sound before the first tap. */
export async function countAudioContexts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __audioContexts: number; AudioContext: typeof AudioContext };
    w.__audioContexts = 0;
    const Real = w.AudioContext;
    w.AudioContext = class extends Real {
      constructor(opts?: AudioContextOptions) {
        super(opts);
        w.__audioContexts++;
      }
    };
  });
}

export async function audioContexts(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __audioContexts: number }).__audioContexts);
}

export async function expectScene(page: Page, scene: string): Promise<void> {
  await expect(page.locator('#game')).toHaveAttribute('data-scene', scene, { timeout: 10_000 });
}

/**
 * Replaces speech synthesis with a recorder so tests can check what the guide says, and when.
 * Each utterance ends after 300 ms, or with `hold` it lasts until the test calls `endSpeech`
 * (a timed end can pass before a check on a loaded machine sees the guide speaking).
 */
export async function recordSpeech(page: Page, opts: { hold?: boolean } = {}): Promise<void> {
  await page.addInitScript((hold) => {
    const w = window as unknown as { __spoken: string[]; __held: SpeechSynthesisUtterance[] };
    w.__spoken = [];
    w.__held = [];
    const synth = {
      speak(u: SpeechSynthesisUtterance) {
        w.__spoken.push(u.text);
        if (hold) w.__held.push(u);
        else setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 300);
      },
      cancel() {},
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  }, opts.hold ?? false);
}

/** Ends every utterance held by `recordSpeech(page, { hold: true })`. */
export async function endSpeech(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __held: SpeechSynthesisUtterance[] };
    w.__held.splice(0).forEach((u) => u.onend?.(new Event('end') as SpeechSynthesisEvent));
  });
}

export async function spoken(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);
}

/** Design-pixel spots used by several tests (see src/core/layout.ts HUD and src/core/worlds.ts). */
export const SPOTS = {
  homeDoor: { x: 140, y: 540 },
  /** The Letter Garden's find-the-letter flower and missing-letter bubbles: quick activities that earn a star. */
  star1: { x: 190, y: 690 },
  star2: { x: 930, y: 700 },
  book: { x: 72, y: 70 },
  bookClose: { x: 1070, y: 130 },
  map: { x: 350, y: 70 },
  mapClose: { x: 1066, y: 134 },
  grownUp: { x: 1010, y: 64 },
  mute: { x: 1116, y: 64 },
} as const;

export async function tapSpot(page: Page, spot: { x: number; y: number }): Promise<void> {
  await tapDesign(page, spot.x, spot.y);
}

/** Pass the grown-up gate like a parent would: hold the button 3 seconds, then answer the sum. */
export async function passGate(page: Page): Promise<void> {
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-parent', 'gate');
  const hold = page.locator('#parent .p-hold');
  const box = (await hold.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.locator('#parent .p-sum')).toBeVisible({ timeout: 6_000 });
  await page.mouse.up();
  const text = (await page.locator('#parent .p-sum').textContent())!;
  const [, a, b] = /What is (\d+) \+ (\d+)\?/.exec(text)!;
  await page.locator('#parent .p-choice', { hasText: new RegExp(`^${Number(a) + Number(b)}$`) }).click();
  await expect(game).toHaveAttribute('data-parent', 'settings');
}

/** Play an open activity to the end by tapping the right answer the game marks in data-target. */
export async function playToEnd(page: Page, kind: string, maxTaps = 120): Promise<void> {
  const game = page.locator('#game');
  for (let i = 0; i < maxTaps; i++) {
    if ((await game.getAttribute('data-activity')) !== `${kind}:play`) break;
    const target = await game.getAttribute('data-target');
    if (target) {
      const [x, y] = target.split(',').map(Number);
      await tapDesign(page, x, y);
    }
    await page.waitForTimeout(450);
  }
  await expect(game).toHaveAttribute('data-activity', 'none', { timeout: 15_000 });
}

/** Open an activity spot in a world and wait for it to start. */
export async function openActivity(page: Page, spot: { x: number; y: number }, kind: string): Promise<void> {
  await tapSpot(page, spot);
  await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 10_000 });
}

/** Earn a Letter Garden star by playing a quick activity (star1: find the letter, star2: missing letter). */
export async function earnStar(page: Page, spot: typeof SPOTS.star1 | typeof SPOTS.star2): Promise<void> {
  await openActivity(page, spot, spot === SPOTS.star1 ? 'find-letter' : 'missing-letter');
  await playToEnd(page, spot === SPOTS.star1 ? 'find-letter' : 'missing-letter');
}

/**
 * Each place's spot on the picture map (src/core/places.ts MAP and mapSpot, copied: places.ts
 * pulls in modules that read JSON Playwright can't import). Winter Lane on the top row, Learning Lane below.
 */
const WINTER = ['kwanzaa', 'christmas', 'hanukkah'] as const;
const LEARNING = ['letters', 'writing', 'numbers', 'woods', 'shore', 'maker', 'calm'] as const;
export type PlaceId = (typeof WINTER)[number] | (typeof LEARNING)[number];
export function mapSpot(id: PlaceId): { x: number; y: number } {
  const w = WINTER.indexOf(id as (typeof WINTER)[number]);
  if (w >= 0) return { x: 590 + (w - 1) * 200, y: 300 };
  const l = LEARNING.indexOf(id as (typeof LEARNING)[number]);
  return { x: 590 + (l - 3) * 135, y: 570 };
}

/** Open the picture map from the top bar. */
export async function openMap(page: Page): Promise<void> {
  await tapSpot(page, SPOTS.map);
  await expect(page.locator('#game')).toHaveAttribute('data-map', '1');
}

/**
 * Go into a world the way a child would from anywhere (the hub is two screens wide and Nubbin
 * starts in a different lane in winter): open the map and tap the place.
 */
export async function enterPlace(page: Page, id: PlaceId): Promise<void> {
  await openMap(page);
  await tapDesign(page, mapSpot(id).x, mapSpot(id).y);
  await expect(page.locator('#game')).toHaveAttribute('data-map', '0');
  await expectScene(page, `world:${id}`);
}
