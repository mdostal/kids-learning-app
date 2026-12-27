/*
 * Pictures of the real train table (tools/look/README.md, "Pictures of the game"): opens the game in a
 * headless browser, opens the train table in each state at each window size, and saves a PNG of each.
 * The stills of shoot.mjs are drawings of what the table should look like; these are the table itself,
 * to hold beside them.
 *
 *   LOOK_OUT=<folder> [GAME_URL=http://localhost:4400/] [LOOK_ONLY=<state>,<state>] [LOOK_SIZES=1180x820,960x600]
 *     node tools/look/shootGame.mjs
 *
 * The game must be served already (the built game: `npx vite preview --port <port> --strictPort`).
 * Nothing is written outside LOOK_OUT. Each state is set by the child's own save, written to the page's
 * storage before the game loads; nothing is sent anywhere.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const out = process.env.LOOK_OUT;
if (!out) {
  console.error('Set LOOK_OUT to the folder the pictures go in.');
  process.exit(2);
}
const url = process.env.GAME_URL ?? 'http://localhost:4400/';
const only = process.env.LOOK_ONLY?.split(',');
const SIZES = (process.env.LOOK_SIZES ?? '1180x820,1024x768,960x600,844x390').split(',').map((s) => s.split('x').map(Number));

/** A railway with a ring, a switch on it, a spur over the river, a cottage and a chime. */
const RAILWAY = [
  { at: 4, kind: 'curve', rot: 1 }, { at: 5, kind: 'chime', rot: 0 }, { at: 6, kind: 'curve', rot: 2 },
  { at: 12, kind: 'straight', rot: 1 }, { at: 13, kind: 'cottage', rot: 0 }, { at: 14, kind: 'straight', rot: 1 },
  { at: 20, kind: 'curve', rot: 0 }, { at: 21, kind: 'switch', rot: 2, to: 0 }, { at: 22, kind: 'curve', rot: 3 },
  { at: 29, kind: 'straight', rot: 1 }, { at: 37, kind: 'curve', rot: 3 }, { at: 36, kind: 'straight', rot: 0 },
  { at: 35, kind: 'straight', rot: 0 }, { at: 34, kind: 'straight', rot: 0 }, { at: 33, kind: 'straight', rot: 0 },
];

const ROOT = 'dialog.train';
const click = (page, selector) => page.evaluate((s) => document.querySelector(s)?.click(), selector);
const square = (n) => `${ROOT} .track .cell:nth-of-type(${n + 1})`;

/** Each state: the child's settings and save, and what is pressed after the table opens. */
const STATES = {
  // A first visit: the empty mat, the engine on its home mark, the dot on Cards.
  empty: { child: {} },
  // Her railway, with the words on the bar.
  railway: { child: { signWords: true, train: { done: 0, table: RAILWAY } } },
  // Lesson 1, two steps in: the bridge is asked for.
  lesson: {
    child: { signWords: true },
    async then(page) {
      await click(page, `${ROOT} [data-bar="cards"]`);
      await click(page, `${ROOT} [data-card="lesson-1"]`);
      await click(page, square(2));
      await click(page, square(5));
    },
  },
  'lesson-2': {
    child: { train: { done: 1, table: [] } },
    async then(page) {
      await click(page, `${ROOT} [data-bar="cards"]`);
      await click(page, `${ROOT} [data-card="lesson-2"]`);
      await click(page, square(7));
    },
  },
  // The card tray, with Lesson 2 still locked.
  cards: {
    child: { signWords: true, train: { done: 0, table: RAILWAY } },
    async then(page) {
      await click(page, `${ROOT} [data-bar="cards"]`);
    },
  },
  // Calm Mode: a press on laid track is a ring that shows and goes, and the Rubber on an empty square shows its picture.
  calm: {
    child: { calm: true, train: { done: 2, table: RAILWAY } },
    async then(page) {
      await click(page, square(12));
      await click(page, `${ROOT} [data-item="rubber"]`);
      await click(page, square(26));
    },
    soon: true,
  },
  // A left-handed child: the rack is on the left, the bar is the same.
  left: { child: { hand: 'left', signWords: true, train: { done: 2, table: RAILWAY } } },
  // Captions on: the words being said, under the table (over the mat's bottom edge at 960 by 600).
  captions: { child: { captions: true, signWords: true, train: { done: 2, table: RAILWAY } }, soon: true },
  // The train on its way.
  ride: {
    child: { train: { done: 2, table: RAILWAY } },
    async then(page) {
      await click(page, `${ROOT} [data-bar="friends"]`);
      await click(page, `${ROOT} [data-bar="friends"]`);
      await click(page, `${ROOT} [data-bar="go"]`);
      await page.waitForTimeout(1500);
    },
    soon: true,
  },
};

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--disable-gpu', '--mute-audio'] });
const errors = [];
const sizes = [];
try {
  for (const [name, state] of Object.entries(STATES)) {
    if (only && !only.includes(name)) continue;
    for (const [w, h] of SIZES) {
      const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true });
      const page = await context.newPage();
      page.on('pageerror', (e) => errors.push(`${name} ${w}x${h}: ${e.message}`));
      await page.addInitScript((child) => {
        localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], ...child }] }));
      }, state.child);
      await page.goto(url + '?look=lantern', { timeout: 180_000 });
      await page.waitForSelector('#game[data-scene="home"]', { timeout: 180_000 });
      await page.waitForFunction(() => window.__klaOpenStudio?.('train') ?? false, null, { timeout: 60_000 });
      await page.waitForSelector(ROOT + '[open][data-mode]', { timeout: 30_000 });
      await state.then?.(page);
      // The short answers to a press (a ring, a wobble) show for a moment: `soon` catches them, else they are let go by.
      await page.waitForTimeout(state.soon ? 150 : 900);
      const file = join(out, `${name}-${w}.png`);
      await page.screenshot({ path: file });
      const d = await page.evaluate((root) => ({ ...document.querySelector(root).dataset }), ROOT);
      sizes.push(`${name} ${w} by ${h}: ${d.form}, square ${d.square}, ${d.mode}`);
      console.log(file + '  ' + sizes[sizes.length - 1]);
      await context.close();
    }
  }
  writeFileSync(join(out, 'sizes.txt'), sizes.join('\n') + '\n');
} finally {
  await browser.close();
}
if (errors.length) {
  console.error('PAGE ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}
