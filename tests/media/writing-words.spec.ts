import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { rename, rm } from 'node:fs/promises';
import { enterPlace, expectScene, passGate, SIGN_NEXT, SPOTS, tapDesign, tapSpot } from '../e2e/helpers';
import { drag, parse } from '../e2e/trace';

/* PR screenshots and a recording of each zone with story K9's games (PANT-1672), at 1180x820. */

const OUT = 'docs/media';
/* From src/scenes/activities/writing/layout.ts: the card's check and the first two sticker buttons. */
const CARD_CHECK = { x: 900, y: 715 };
const STICKER_A = { x: 830, y: 320 };
const STICKER_B = { x: 970, y: 320 };
const SIZE = { width: 1180, height: 820 };

async function recorded(browser: Browser, dir: string): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport: SIZE, hasTouch: true, recordVideo: { dir, size: SIZE } });
  // Headless Chromium has no voices; a stand-in "speaks" each line for 0.9 s so lines chain.
  await context.addInitScript(() => {
    const synth = {
      speak(u: SpeechSynthesisUtterance) {
        setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 900);
      },
      cancel() {},
      getVoices: () => [],
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  });
  return context;
}

async function saveVideo(page: Page, context: BrowserContext, dir: string, name: string): Promise<void> {
  const video = page.video();
  await context.close();
  if (video) await rename(await video.path(), `${OUT}/${name}.webm`);
  await rm(dir, { recursive: true, force: true });
}

/** Walk zone by zone, tapping the sign only while still in the zone the walk started from. */
async function walkTo(page: Page, world: string, zones: string[]): Promise<void> {
  const game = page.locator('#game');
  for (const zone of zones) {
    const from = await game.getAttribute('data-scene');
    await expect(async () => {
      if ((await game.getAttribute('data-scene')) === from) await tapDesign(page, SIGN_NEXT.x, SIGN_NEXT.y);
      await expect(game).toHaveAttribute('data-scene', `world:${world}:${zone}`, { timeout: 4_000 });
    }).toPass({ timeout: 20_000 });
  }
  await page.waitForTimeout(2500);
}

async function open(page: Page, at: { x: number; y: number }, kind: string): Promise<void> {
  await expect(async () => {
    await tapDesign(page, at.x, at.y);
    await expect(page.locator('#game')).toHaveAttribute('data-activity', `${kind}:play`, { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await page.waitForTimeout(1200);
}

async function waitClosed(page: Page): Promise<void> {
  await page.locator('#game[data-activity="none"]').waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1800);
}

const playing = async (page: Page, kind: string) => (await page.locator('#game').getAttribute('data-activity')) === `${kind}:play`;

/** Tap the marked target up to n times (a tile then its slot, or a letter key). */
async function tapTargets(page: Page, kind: string, n: number, wait = 700): Promise<void> {
  const game = page.locator('#game');
  for (let i = 0; i < n && (await playing(page, kind)); i++) {
    const t = await game.getAttribute('data-target');
    if (t) {
      const [x, y] = t.split(',').map(Number);
      await tapDesign(page, x, y);
    }
    await page.waitForTimeout(wait);
  }
}

/** One move in a writing game: tap what is marked to pick, or write the marked strokes. False when nothing is marked yet. */
async function act(page: Page): Promise<boolean> {
  const game = page.locator('#game');
  const pick = (await game.getAttribute('data-pick')) ?? '';
  if (pick) {
    const [x, y] = pick.split(',').map(Number);
    await tapDesign(page, x, y);
    await page.waitForTimeout(900);
    return true;
  }
  const trace = (await game.getAttribute('data-trace')) ?? '';
  if (!trace) {
    await page.waitForTimeout(500);
    return false;
  }
  for (const stroke of trace.split('|')) await drag(page, parse(stroke));
  await page.waitForTimeout(700);
  return true;
}

/** Keep moving until the game closes or `stop` holds (checked after each move). */
async function writeUntil(page: Page, kind: string, stop: () => Promise<boolean> = async () => false, max = 160): Promise<void> {
  let last = '';
  for (let i = 0; i < max && (await playing(page, kind)); i++) {
    const mark = `${await page.locator('#game').getAttribute('data-pick')}|${await page.locator('#game').getAttribute('data-trace')}`;
    // The same mark again: the last move was not taken yet (a show, a lead or speech).
    if (mark === last) await page.waitForTimeout(900);
    last = mark;
    // Checked right before the move: the wait above can bring in the moment `stop` looks for.
    if (await stop()) return;
    await act(page);
  }
}

test('capture the Word Tree sentence builder and spelling bee at 1180x820', async ({ browser }) => {
  test.setTimeout(900_000);
  const dir = `${OUT}/tmp-word-tree-k9`;
  const context = await recorded(browser, dir);
  const page = await context.newPage();
  const shot = (name: string) => page.screenshot({ path: `${OUT}/words-k9-${name}.png` });
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);
  await enterPlace(page, 'letters');
  await expectScene(page, 'world:letters');
  await page.waitForTimeout(2200);
  await walkTo(page, 'letters', ['block-bridge', 'picture-pond', 'word-tree']);
  await shot('01-word-tree');

  // Sentence builder (SP-14): word tiles go into the slots in order; the sentence is read and acted out.
  await open(page, { x: 260, y: 700 }, 'sentence-builder');
  await page.waitForTimeout(1500);
  await shot('02-sentence-builder');
  await tapTargets(page, 'sentence-builder', 2);
  await shot('03-sentence-builder-first-word');
  // One more word finishes the sentence: it is read and the picture acts it out.
  await tapTargets(page, 'sentence-builder', 1, 300);
  await shot('04-sentence-builder-acted-out');
  await tapTargets(page, 'sentence-builder', 300, 600);
  await waitClosed(page);

  // Spelling bee (SP-18): hear the word, tap its letters on the honeycomb.
  await open(page, { x: 960, y: 710 }, 'spelling-bee');
  await page.waitForTimeout(1500);
  await shot('05-spelling-bee');
  await tapTargets(page, 'spelling-bee', 2);
  await shot('06-spelling-bee-letters');
  await tapTargets(page, 'spelling-bee', 300, 600);
  await waitClosed(page);
  await shot('07-word-tree-stars');
  await saveVideo(page, context, dir, 'words-word-tree-k9');
});

test('capture Paper Porch words, my name and a greeting card at 1180x820', async ({ browser }) => {
  test.setTimeout(900_000);
  const dir = `${OUT}/tmp-paper-porch-k9`;
  const context = await recorded(browser, dir);
  const page = await context.newPage();
  const game = page.locator('#game');
  const shot = (name: string) => page.screenshot({ path: `${OUT}/writing-k9-${name}.png` });
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.waitForTimeout(1500);
  await enterPlace(page, 'writing');
  await expectScene(page, 'world:writing');
  await page.waitForTimeout(2200);
  await walkTo(page, 'writing', ['little-letters', 'loop-lane', 'paper-porch']);
  await shot('01-paper-porch');

  // Write words (WR-18): the picture at the top, the word traced on the lines with the star leading.
  await open(page, { x: 280, y: 600 }, 'write-words');
  await expect(game).toHaveAttribute('data-trace', /\d/, { timeout: 15_000 });
  await page.waitForTimeout(600);
  await shot('02-write-words');
  for (let i = 0; i < 3; i++) await act(page);
  await page.waitForTimeout(600);
  await shot('03-write-words-writing');
  const word = await game.getAttribute('data-word');
  await writeUntil(page, 'write-words', async () => (await game.getAttribute('data-word')) !== word);
  await writeUntil(page, 'write-words');
  await waitClosed(page);

  // My name (WR-19): find the name's first letter, then trace it letter by letter; it goes up on a door sign.
  await open(page, { x: 900, y: 600 }, 'my-name');
  await expect(game).toHaveAttribute('data-pick', /\d/, { timeout: 15_000 });
  await page.waitForTimeout(600);
  await shot('04-my-name-find');
  await act(page);
  await expect(game).toHaveAttribute('data-trace', /\d/, { timeout: 15_000 });
  await page.waitForTimeout(1200);
  await shot('05-my-name-trace');
  let signed = false;
  await writeUntil(page, 'my-name', async () => {
    if (signed) return false;
    await page.waitForTimeout(800);
    // Between letters the next one is marked within 1.3 s; after the last, the page clears for the sign.
    if (!(await game.getAttribute('data-trace')) && (await playing(page, 'my-name'))) {
      await page.waitForTimeout(1000);
      if (!(await game.getAttribute('data-trace')) && (await playing(page, 'my-name'))) {
        await shot('06-my-name-door-sign');
        signed = true;
      }
    }
    return false;
  });
  await waitClosed(page);

  // Greeting card (WR-20): choose a front and a word, write it, add stickers, keep it.
  await open(page, { x: 620, y: 730 }, 'greeting-card');
  await expect(game).toHaveAttribute('data-pick', /\d/, { timeout: 15_000 });
  await page.waitForTimeout(800);
  await shot('07-card-fronts');
  await act(page);
  await page.waitForTimeout(1200);
  await shot('08-card-words');
  await act(page);
  await expect(game).toHaveAttribute('data-trace', /\d/, { timeout: 15_000 });
  await page.waitForTimeout(1200);
  await shot('09-card-writing');
  // Once the word is written the stickers come out, and the check (which keeps the card) is marked.
  await writeUntil(page, 'greeting-card', async () => (await game.getAttribute('data-pick')) === `${CARD_CHECK.x},${CARD_CHECK.y}`);
  await page.waitForTimeout(1200);
  for (const at of [STICKER_A, STICKER_B]) {
    await tapDesign(page, at.x, at.y);
    await page.waitForTimeout(900);
  }
  await expect(game).toHaveAttribute('data-card-stickers', '2');
  await shot('10-card-stickers');
  await writeUntil(page, 'greeting-card');
  await waitClosed(page);
  await shot('11-paper-porch-stars');

  // Printing or saving a card is for a grown-up: it is on the grown-up page, behind the gate.
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);
  await page.locator('#parent .p-card-save').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await shot('12-grown-up-card-print-save');
  await saveVideo(page, context, dir, 'writing-paper-porch-k9');
});
