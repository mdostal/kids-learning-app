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

/** Replaces speech synthesis with a recorder so tests can check what the guide says, and when. */
export async function recordSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __spoken: string[] };
    w.__spoken = [];
    const synth = {
      speak(u: SpeechSynthesisUtterance) {
        w.__spoken.push(u.text);
        setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 300);
      },
      cancel() {},
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  });
}

export async function spoken(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);
}
