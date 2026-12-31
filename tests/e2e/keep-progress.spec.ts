import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, waitFor, type Page } from './test';
import { expectScene, passGate, SPOTS, tapDesign, tapSpot } from './helpers';

/**
 * "Keep the progress" in the grown-ups' area (src/core/progressCopy.ts): a grown-up saves a copy
 * of the progress as a file and brings it back. This is how a family moves stars from the
 * browser version to the tablet app, so it is played here the way they would: a real download,
 * a wiped device, the device's own file picker.
 */

const PROGRESS_KEY = 'kla.progress';
const PHONICS_KEY = 'kla.phonics';

const FAMILY = {
  v: 2,
  current: 'c1',
  children: [
    { id: 'c1', badge: 'fox', name: 'Mia', done: ['letters/find-letter', 'letters/letter-pairs', 'numbers/count-tap'] },
    { id: 'c2', badge: 'owl', done: ['letters/find-letter'] },
  ],
};
const READING_PATH = { v: 1, children: { c1: { sittings: 3, sounds: {}, path: { 'u1-s': 2 } } } };

const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);

/**
 * With two children the game opens on "who is playing?": tap the first badge (Mia's fox). The
 * badges sit in one row, 240 px apart, centred (tests/e2e/foundation.spec.ts).
 */
async function pickFirstOfTwo(page: Page): Promise<void> {
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-who', '1', { timeout: waitFor(10_000) });
  await tapDesign(page, 590 - 120, 550);
  await expect(game).toHaveAttribute('data-who', '0');
}

/** Put a save on the device as if it had been played, then start the game with it. */
async function playedDevice(page: Page, progress: unknown, phonics?: unknown): Promise<void> {
  await page.goto('./');
  await expectScene(page, 'hub');
  await page.evaluate(
    ([p, ph]) => {
      localStorage.setItem('kla.progress', p as string);
      if (ph) localStorage.setItem('kla.phonics', ph as string);
    },
    [JSON.stringify(progress), phonics ? JSON.stringify(phonics) : null],
  );
  await page.reload();
  await expectScene(page, 'hub');
}

/** Through the gate to the grown-ups' Device page, where "Keep the progress" is. */
async function openKeep(page: Page): Promise<void> {
  await tapSpot(page, SPOTS.grownUp);
  await passGate(page);
  await page.locator('#parent [data-tab="device"]').click();
  await expect(page.locator('#parent .p-copy h2')).toHaveText('Keep the progress');
}

async function backToPlay(page: Page): Promise<void> {
  await page.locator('#parent .p-close', { hasText: 'Back to play' }).click();
  await expect(page.locator('#game')).toHaveAttribute('data-parent', 'closed');
}

/** Pick a file in "Bring back a copy" through the browser's own file chooser. */
async function bringBack(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#parent .p-copy-bring').click();
  await (await chooser).setFiles(file);
}

test.describe('grown-ups: keep the progress', () => {
  test.setTimeout(waitFor(150_000));

  test('a saved copy brings the stars back to a wiped device, without a reload', async ({ page }, info) => {
    await playedDevice(page, FAMILY, READING_PATH);
    await pickFirstOfTwo(page);
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-stars', '3');

    // Save a copy: the browser's own download, named for the day.
    await openKeep(page);
    const downloading = page.waitForEvent('download');
    await page.locator('#parent .p-copy-save').click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^ramble-hollow-progress-\d{4}-\d{2}-\d{2}\.json$/);
    await expect(page.locator('#parent .p-copy-note')).toHaveText(`The copy is named ${download.suggestedFilename()}. Look for it in this device’s downloads.`);
    const file = info.outputPath(download.suggestedFilename());
    await download.saveAs(file);
    const text = readFileSync(file, 'utf8');
    const copy = JSON.parse(text);
    expect(copy).toMatchObject({ app: 'ramble-hollow', kind: 'progress', version: 1 });
    expect(Number.isNaN(Date.parse(copy.savedAt))).toBe(false);
    expect(copy.progress.children.map((c: { name?: string; done: string[] }) => [c.name, c.done.length])).toEqual([
      ['Mia', 3],
      [undefined, 1],
    ]);
    expect(copy.phonics).toEqual(READING_PATH);
    // Only the three records (the learning trail when the game has saved one): no PIN, no lock, no other setting.
    expect(Object.keys(copy).filter((k) => k !== 'learning').sort()).toEqual(['app', 'kind', 'phonics', 'progress', 'savedAt', 'version']);
    expect(text).not.toContain('kla.');
    // Saving changed nothing on the device.
    await backToPlay(page);
    await expect(game).toHaveAttribute('data-stars', '3');

    // The device is wiped (a new tablet, the store app): a fresh start.
    await page.evaluate(() => {
      localStorage.removeItem('kla.progress');
      localStorage.removeItem('kla.phonics');
    });
    await page.reload();
    await expectScene(page, 'hub');
    await expect(game).toHaveAttribute('data-stars', '0');

    // Bring back a copy: it says what the file holds and what it replaces, and waits for a yes.
    await openKeep(page);
    await bringBack(page, file);
    await expect(page.locator('#parent .p-copy-holds')).toContainText('It holds 2 children and 4 stars (Mia 3, Owl 1).');
    await expect(page.locator('#parent .p-copy-replaces')).toHaveText('This replaces what is on this device: 1 child and 0 stars.');
    expect(await stored(page, PROGRESS_KEY)).toBeNull();
    await page.locator('#parent .p-copy-replace').click();
    await expect(page.locator('#parent .p-copy-note')).toHaveText('The copy is on this device now. You can undo this until you leave the grown-ups’ area.');
    await expect(page.locator('#parent .p-copy-undo')).toBeVisible();

    // The game shows the stars again as soon as the grown-up goes back to play: no reload.
    await backToPlay(page);
    await expectScene(page, 'hub');
    await expect(game).toHaveAttribute('data-stars', '3', { timeout: waitFor(10_000) });
    expect(JSON.parse((await stored(page, PROGRESS_KEY))!).children.map((c: { done: string[] }) => c.done.length)).toEqual([3, 1]);
    expect(JSON.parse((await stored(page, PHONICS_KEY))!)).toEqual(READING_PATH);

    // And they are still there after a reload (two children again, so the game asks who is playing).
    await page.reload();
    await pickFirstOfTwo(page);
    await expectScene(page, 'hub');
    await expect(game).toHaveAttribute('data-stars', '3');
  });

  test('a file that is not a copy is refused in plain words and the save is untouched', async ({ page }, info) => {
    await playedDevice(page, FAMILY, READING_PATH);
    await pickFirstOfTwo(page);
    const game = page.locator('#game');
    const before = await stored(page, PROGRESS_KEY);
    const note = page.locator('#parent .p-copy-note');
    await openKeep(page);

    // Junk: a photo picked by mistake, say.
    await bringBack(page, { name: 'holiday.json', mimeType: 'application/json', buffer: Buffer.from('\u0089PNG not a copy at all') });
    await expect(note).toHaveText('That file is not a Ramble Hollow copy. Nothing was changed.');
    await expect(note).toHaveAttribute('data-bad', 'yes');
    await expect(page.locator('#parent .p-copy-replace')).toHaveCount(0);
    expect(await stored(page, PROGRESS_KEY)).toBe(before);

    // An empty file.
    await bringBack(page, { name: 'empty.json', mimeType: 'application/json', buffer: Buffer.alloc(0) });
    await expect(note).toHaveText('That file is empty. Nothing was changed.');

    // A copy whose progress would load as a fresh start: refused, never a wipe.
    const wipe = info.outputPath('wipe.json');
    writeFileSync(wipe, JSON.stringify({ app: 'ramble-hollow', kind: 'progress', version: 1, savedAt: new Date().toISOString(), progress: { v: 2, children: [] } }));
    await bringBack(page, wipe);
    await expect(note).toHaveText('That copy is damaged and can’t be read. Nothing was changed.');

    // A copy from a newer version of the game.
    const newer = info.outputPath('newer.json');
    writeFileSync(newer, JSON.stringify({ app: 'ramble-hollow', kind: 'progress', version: 2, savedAt: new Date().toISOString(), progress: FAMILY }));
    await bringBack(page, newer);
    await expect(note).toContainText('made by a newer version of Ramble Hollow');

    expect(await stored(page, PROGRESS_KEY)).toBe(before);
    expect(JSON.parse((await stored(page, PHONICS_KEY))!)).toEqual(READING_PATH);
    await backToPlay(page);
    await expect(game).toHaveAttribute('data-stars', '3');
  });

  test('Cancel changes nothing, and Undo brings back what a copy replaced', async ({ page }, info) => {
    const here = { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'cat', done: ['woods/leaf-sort'] }] };
    await playedDevice(page, here);
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-stars', '1');
    const before = await stored(page, PROGRESS_KEY);

    const file = info.outputPath('ramble-hollow-progress-2026-12-20.json');
    writeFileSync(file, JSON.stringify({ app: 'ramble-hollow', kind: 'progress', version: 1, savedAt: '2026-12-20T18:00:00.000Z', progress: FAMILY, phonics: READING_PATH }));

    await openKeep(page);
    await bringBack(page, file);
    await expect(page.locator('#parent .p-copy-replaces')).toHaveText('This replaces what is on this device: 1 child and 1 star.');
    await page.locator('#parent .p-copy-cancel').click();
    await expect(page.locator('#parent .p-copy-note')).toHaveText('Nothing was changed.');
    expect(await stored(page, PROGRESS_KEY)).toBe(before);

    await bringBack(page, file);
    await page.locator('#parent .p-copy-replace').click();
    await expect(page.locator('#parent .p-copy-undo')).toBeVisible();
    expect(JSON.parse((await stored(page, PROGRESS_KEY))!).children).toHaveLength(2);
    expect(await stored(page, PHONICS_KEY)).not.toBeNull();

    await page.locator('#parent .p-copy-undo').click();
    await expect(page.locator('#parent .p-copy-note')).toHaveText('What was on this device before is back, except the drawings on the easel. My pictures still has them, unless it was full.');
    await expect(page.locator('#parent .p-copy-undo')).toHaveCount(0);
    expect(await stored(page, PROGRESS_KEY)).toBe(before);
    // The reading path came with the copy and goes with it: this device had none.
    expect(await stored(page, PHONICS_KEY)).toBeNull();

    await backToPlay(page);
    await expectScene(page, 'hub');
    await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(10_000) });
  });
});
