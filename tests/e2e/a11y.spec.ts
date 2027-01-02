import { expect, test, type Page, waitFor } from './test';
import { readFileSync } from 'node:fs';
import { CAPTION } from '../../src/core/captions';
import { ACTIVITY_NAME } from '../../src/core/layout';
import { endSpeech, expectScene, recordSpeech, signWordsOn, spoken, SPOTS, tapSpot } from './helpers';

/*
 * The interface redo's last slice (ui-redo-5): every canvas control a child
 * can tap has a real button over it for a keyboard or a screen reader, the
 * guide's words show in the top bar when the sound is off (or the grown-ups
 * turn captions on), and nothing a child taps is smaller than 64 px.
 *
 * The mirror buttons take no pointer events (a finger goes straight to the
 * canvas), so they are pressed here the way a keyboard does: focus, then Enter.
 */

/** What the game says for a line id, as written in content/lines. */
const said = (id: string): string => {
  const [file, ...rest] = id.split('.');
  return (JSON.parse(readFileSync(`content/lines/${file}.json`, 'utf8')).lines as Record<string, { text: string }>)[rest.join('.')]!.text;
};

/** The mirror buttons showing now, in page (and so Tab) order. */
const shown = (page: Page): Promise<string[]> =>
  page.evaluate(() => [...document.querySelectorAll<HTMLButtonElement>('#a11y-mirrors button')].filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label') ?? ''));

/** The label of whatever has focus. */
const focused = (page: Page): Promise<string> =>
  page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim() ?? document.activeElement?.tagName ?? '');

/** Focus the showing mirror whose name matches and press Enter, as a keyboard would. */
async function press(page: Page, name: string | RegExp): Promise<void> {
  await expect.poll(() => shown(page), { timeout: waitFor(10_000) }).toContainEqual(typeof name === 'string' ? name : expect.stringMatching(name));
  await page.evaluate(
    ([src, flags]) => {
      const re = flags === null ? null : new RegExp(src, flags);
      const b = [...document.querySelectorAll<HTMLButtonElement>('#a11y-mirrors button')].find((el) => {
        const l = el.getAttribute('aria-label') ?? '';
        return !el.hidden && (re ? re.test(l) : l === src);
      });
      b?.focus();
    },
    typeof name === 'string' ? ([name, null] as const) : ([name.source, name.flags] as const),
  );
  await page.keyboard.press('Enter');
}

/**
 * A small axe-style check over what a child can reach now: the mirror buttons
 * and the buttons of an open DOM sheet (today's path, the grown-ups' gate).
 * Each needs a name, and a box at least 64 by 64 design px (the canvas is drawn
 * at design size in these tests, so a CSS px is a design px).
 */
async function a11yCheck(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const faults: string[] = [];
    const nameOf = (el: Element): string =>
      (el.getAttribute('aria-label') ??
        (el.getAttribute('aria-labelledby') ? document.getElementById(el.getAttribute('aria-labelledby')!)?.textContent : null) ??
        el.textContent ??
        el.getAttribute('title') ??
        '').trim();
    const mirrors = [...document.querySelectorAll<HTMLElement>('#a11y-mirrors button')].filter((b) => !b.hidden);
    for (const b of mirrors) {
      const name = nameOf(b);
      if (!name) faults.push(`mirror with no name at ${b.style.left},${b.style.top}`);
      if (b.offsetWidth < 63.5 || b.offsetHeight < 63.5) faults.push(`mirror "${name}" is ${b.offsetWidth}x${b.offsetHeight}`);
    }
    const sheets = ['#learning-trail', '#parent'].map((s) => document.querySelector<HTMLElement>(s)).filter((s): s is HTMLElement => !!s && s.offsetParent !== null);
    for (const s of sheets) {
      // Past the gate the grown-ups' own pages are for grown-ups: only the gate itself is checked there.
      if (s.id === 'parent' && !s.querySelector('.p-hold, .p-sum')) continue;
      for (const b of s.querySelectorAll<HTMLElement>('button, [role="button"], a[href]')) {
        const r = b.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || getComputedStyle(b).visibility === 'hidden') continue;
        const name = nameOf(b);
        if (!name) faults.push(`#${s.id} button with no name (${b.className})`);
        if (r.width < 63.5 || r.height < 63.5) faults.push(`#${s.id} "${name}" is ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
    }
    return faults;
  });
}

/** The check once things have finished arriving (the walker tray's choices pop in from 60% size). */
async function settledCheck(page: Page): Promise<void> {
  await expect.poll(() => a11yCheck(page), { timeout: waitFor(5_000) }).toEqual([]);
}

/**
 * The caption bubble's box, read in the page the moment it shows. Muted words
 * go after holdMs (2-9 s), so separate visible/boundingBox calls on a busy
 * machine can land after it has gone.
 */
async function shownBubble(page: Page): Promise<{ x: number; y: number; width: number; height: number; wave: boolean }> {
  const handle = await page.waitForFunction(
    () => {
      const b = document.querySelector<HTMLElement>('#a11y-captions .cap-bubble');
      if (!b || b.hidden) return null;
      const r = b.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return null;
      const svg = b.querySelector('svg')?.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, wave: !!svg && svg.width > 0 && svg.height > 0 };
    },
    undefined,
    { timeout: waitFor(5_000) },
  );
  return (await handle.jsonValue())!;
}

async function openHome(page: Page): Promise<void> {
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await expect.poll(() => shown(page), { timeout: waitFor(15_000) }).toContain('Sticker book');
}

test.describe('mirrors, captions and target sizes (ui-redo slice 5)', () => {
  test.use({ pinLook: null });
  test.setTimeout(waitFor(150_000));

  test('AC1/AC4: home has a named button over each control, in order; a finger still reaches the canvas', async ({ page }) => {
    await openHome(page);
    const game = page.locator('#game');
    await expect.poll(() => shown(page), { timeout: waitFor(15_000) }).toEqual(['Sticker book', 'Map', 'Who walks', "Today's path", 'Grown-ups', 'Sound']);
    // Tab walks them in that order: the child's own buttons first, the grown-ups' corner last.
    const order: string[] = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      order.push(await focused(page));
    }
    expect(order).toEqual(['Sticker book', 'Map', 'Who walks', "Today's path", 'Grown-ups', 'Sound']);
    await settledCheck(page);

    // The mirrors take no pointer events: the canvas is what a finger lands on, and one tap opens the book once.
    expect(await page.evaluate(() => document.elementFromPoint(72, 70)?.tagName)).toBe('CANVAS');
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
    await page.waitForTimeout(600);
    await expect(game).toHaveAttribute('data-book', 'open');
  });

  test('AC1: the book by keyboard: put a sticker on the page, move it, take it off, the place pages, and back', async ({ page }) => {
    await openHome(page);
    const game = page.locator('#game');
    await press(page, 'Sticker book');
    await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-play-ready', 'yes', { timeout: waitFor(10_000) });
    const labels = await shown(page);
    expect(labels).toContain('My stickers');
    expect(labels).toContain('Back to play');
    expect(labels.some((l) => /^Put .+ on the page$/.test(l))).toBe(true);
    // Every tray sticker is named, and none says "Put A ..." with a capital in the middle.
    expect(labels.filter((l) => /^Put (A|An|The) /.test(l))).toEqual([]);
    await settledCheck(page);

    await expect(game).toHaveAttribute('data-play-count', '0');
    await press(page, /^Put .+ on the page$/);
    await expect(game).toHaveAttribute('data-play-count', '1', { timeout: waitFor(5_000) });
    await expect(game).toHaveAttribute('data-play-last', 'placed');
    const saved = () => page.evaluate(() => (JSON.parse(localStorage.getItem('kla.progress') ?? '{}') as { children?: { playPages?: { x: number; y: number }[] }[] }).children?.[0]?.playPages ?? []);
    const before = (await saved())[0]!;

    // The placed sticker has its own button: arrows move it, Delete takes it off.
    await expect.poll(() => shown(page)).toContainEqual(expect.stringMatching(/^(?!Put ).+ on the page$/));
    await page.evaluate(() => [...document.querySelectorAll<HTMLButtonElement>('#a11y-mirrors button')].find((b) => !b.hidden && /^(?!Put ).+ on the page$/.test(b.getAttribute('aria-label') ?? ''))!.focus());
    expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-description'))).toMatch(/Arrow keys/);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(game).toHaveAttribute('data-play-last', 'moved');
    await expect.poll(async () => (await saved())[0]!.x).toBeGreaterThan(before.x + 0.05);
    await page.keyboard.press('Delete');
    await expect(game).toHaveAttribute('data-play-count', '0', { timeout: waitFor(5_000) });
    await expect(game).toHaveAttribute('data-play-last', 'removed');

    // The place pages, then the chevron home: focus goes back to the button that opened the book.
    await press(page, 'My stickers');
    await expect(game).toHaveAttribute('data-book-page', 'stickers', { timeout: waitFor(5_000) });
    await settledCheck(page);
    await press(page, 'Back to play');
    await expect(game).toHaveAttribute('data-book', 'closed', { timeout: waitFor(10_000) });
    await expect.poll(() => focused(page), { timeout: waitFor(5_000) }).toBe('Sticker book');
  });

  test('AC1: the map by keyboard: a place, its card, the hear button and the chevron', async ({ page }) => {
    await openHome(page);
    const game = page.locator('#game');
    await press(page, 'Map');
    await expect(game).toHaveAttribute('data-map-sheet', 'open', { timeout: waitFor(10_000) });
    const places = await shown(page);
    expect(places).toContain('Back to play');
    // Which place is today's goes by the date, and its pin says so.
    const garden = places.find((name) => /^Letter Garden(, today's place)?$/.test(name));
    expect(garden, places.join(' | ')).toBeDefined();
    await settledCheck(page);
    await press(page, garden!);
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) });
    const card = await shown(page);
    expect(card).toContain('Hear the name');
    expect(card).toContain('Go to Letter Garden');
    await settledCheck(page);
    // The chevron puts the card away first.
    await press(page, 'Back to play');
    await expect(game).toHaveAttribute('data-map-card-sheet', 'closed', { timeout: waitFor(10_000) });
    // The chevron is still there, so focus stays on it: pressed again, the map goes.
    expect(await focused(page)).toBe('Back to play');
    await press(page, 'Back to play');
    await expect(game).toHaveAttribute('data-map', '0', { timeout: waitFor(10_000) });
    await expect.poll(() => focused(page), { timeout: waitFor(5_000) }).toBe('Map');
  });

  test("AC1: who walks, today's path and the grown-ups' gate by keyboard", async ({ page }) => {
    await signWordsOn(page); // the word labels are off by default (sign-words.spec.ts); this test checks they hide under the tray
    await openHome(page);
    const game = page.locator('#game');

    // The walker tray: its choices get buttons, and the home labels hide under it.
    await press(page, 'Who walks');
    await expect(game).toHaveAttribute('data-walker-tray', /^open/, { timeout: waitFor(5_000) });
    await expect(game).toHaveAttribute('data-labels-shown', '0');
    await expect.poll(async () => (await shown(page)).length, { timeout: waitFor(5_000) }).toBeGreaterThan(6);
    await settledCheck(page);
    await press(page, 'Who walks');
    await expect(game).toHaveAttribute('data-walker-tray', /^closed/, { timeout: waitFor(5_000) });
    await expect(game).toHaveAttribute('data-labels-shown', '1');

    // Today's path: focus goes into the sheet, and back to the lantern's button when it closes.
    await press(page, "Today's path");
    await expect(game).toHaveAttribute('data-trail', 'open', { timeout: waitFor(10_000) });
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('#learning-trail'))).toBe(true);
    await settledCheck(page);
    await page.locator('#learning-trail').getByRole('button', { name: 'Back to play' }).focus();
    await page.keyboard.press('Enter');
    await expect(game).toHaveAttribute('data-trail', 'closed', { timeout: waitFor(5_000) });
    await expect.poll(() => focused(page), { timeout: waitFor(5_000) }).toBe("Today's path");

    // The gate: focus lands on the hold button, Space held for the count opens the sum, digits are typed on the pad.
    await press(page, 'Grown-ups');
    await expect(game).toHaveAttribute('data-gate', 'hold', { timeout: waitFor(10_000) });
    await expect.poll(() => page.evaluate(() => document.activeElement?.classList.contains('p-hold'))).toBe(true);
    await settledCheck(page);
    await page.keyboard.down('Space');
    await expect(page.locator('#parent .p-sum')).toBeVisible({ timeout: waitFor(8_000) });
    await page.keyboard.up('Space');
    await expect(game).toHaveAttribute('data-gate', 'sum');
    await settledCheck(page);
    const [, a, b, c] = (await page.locator('#parent .p-sum').textContent())!.match(/What is (\d+) \+ (\d+) \+ (\d+)\?/)!;
    for (const d of String(Number(a) + Number(b) + Number(c))) {
      await page.locator('#parent .p-num-key', { hasText: new RegExp(`^${d}$`) }).focus();
      await page.keyboard.press('Enter');
    }
    await expect(page.locator('#parent .p-settings')).toBeVisible({ timeout: waitFor(5_000) });
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('#parent'))).toBe(true);
  });

  test('AC2: no captions with the sound on; the words show in the top bar while muted, and under a game plate', async ({ page }) => {
    await recordSpeech(page);
    await openHome(page);
    const game = page.locator('#game');
    const bubble = page.locator('#a11y-captions .cap-bubble');

    await press(page, 'Map');
    await expect(game).toHaveAttribute('data-map-sheet', 'open', { timeout: waitFor(10_000) });
    await expect.poll(() => spoken(page), { timeout: waitFor(5_000) }).toContain(said('guide.map.open'));
    await expect(game).toHaveAttribute('data-caption', 'none');
    await expect(bubble).toBeHidden();
    await press(page, 'Back to play');
    await expect(game).toHaveAttribute('data-map', '0', { timeout: waitFor(10_000) });

    // Muted: the line is not spoken, but its words show, with the sound-wave mark, inside the top bar's free middle.
    await press(page, 'Sound');
    await expect(game).toHaveAttribute('data-muted', '1');
    expect(await page.evaluate(() => [...document.querySelectorAll('#a11y-mirrors button')].find((b) => b.getAttribute('aria-label') === 'Sound')?.getAttribute('aria-pressed'))).toBe('false');
    await press(page, 'Map');
    await expect(game).toHaveAttribute('data-caption', said('guide.map.open'), { timeout: waitFor(5_000) });
    await expect(game).toHaveAttribute('data-caption-place', 'bar');
    const canvas = (await page.locator('#game canvas').boundingBox())!;
    const s = canvas.width / 1180;
    // Muted, the words stay only a few seconds (holdMs): read the shown bubble in one look, not across round-trips.
    const box = await shownBubble(page);
    expect(box.wave).toBe(true);
    expect(box.x).toBeGreaterThanOrEqual(canvas.x + CAPTION.box.left * s - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(canvas.x + CAPTION.box.right * s + 1);
    expect(box.y).toBeGreaterThanOrEqual(canvas.y + CAPTION.box.top * s - 1);
    expect(box.y + box.height).toBeLessThanOrEqual(canvas.y + CAPTION.box.bottom * s + 1);
    // The bubble is words for the eyes only: a screen reader is not told them twice.
    await expect(page.locator('#a11y-captions')).toHaveAttribute('aria-hidden', 'true');
    await press(page, 'Back to play');
    await expect(game).toHaveAttribute('data-map', '0', { timeout: waitFor(10_000) });

    // A game opened from today's path: its name plate has the middle, so the words move down under it.
    await press(page, "Today's path");
    await expect(game).toHaveAttribute('data-trail', 'open', { timeout: waitFor(10_000) });
    await page.locator('#learning-trail').getByRole('button', { name: 'Play', exact: true }).click();
    await expect(game).toHaveAttribute('data-activity', /:play$/, { timeout: waitFor(30_000) });
    await expect(game).not.toHaveAttribute('data-caption', 'none', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-caption-place', 'under-plate');
    const under = await shownBubble(page);
    expect(under.y).toBeGreaterThanOrEqual(canvas.y + (ACTIVITY_NAME.y + ACTIVITY_NAME.height / 2) * s);
  });

  test("AC2: with the grown-ups' captions switch on, the words show while the guide speaks and go after", async ({ page }) => {
    await recordSpeech(page, { hold: true });
    // The switch on, saved the way the grown-ups' page saves it.
    await page.addInitScript(() => {
      if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], captions: true }] }));
    });
    await openHome(page);
    const game = page.locator('#game');
    await endSpeech(page);
    await expect(game).toHaveAttribute('data-caption', 'none', { timeout: waitFor(12_000) });

    await press(page, 'Map');
    await expect(game).toHaveAttribute('data-caption', said('guide.map.open'), { timeout: waitFor(5_000) });
    // While the voice holds the line, the words stay.
    await page.waitForTimeout(2_500);
    await expect(game).toHaveAttribute('data-caption', said('guide.map.open'));
    await endSpeech(page);
    await expect(game).toHaveAttribute('data-caption', 'none', { timeout: waitFor(5_000) });
  });

  test('slice-4 leftover: a map tap while the book is still fading out opens the map', async ({ page }) => {
    await openHome(page);
    const game = page.locator('#game');
    await press(page, 'Sticker book');
    await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
    await expect.poll(() => shown(page)).toContain('Back to play');
    // The chevron and then the map in the same moment: the book is still fading when the map is asked for.
    await page.evaluate(() => {
      const find = (l: string) => [...document.querySelectorAll<HTMLButtonElement>('#a11y-mirrors button')].find((b) => b.getAttribute('aria-label') === l)!;
      const map = find('Map');
      find('Back to play').click();
      map.click();
    });
    await expect(game).toHaveAttribute('data-map-sheet', 'open', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-book', 'closed');
  });
});
