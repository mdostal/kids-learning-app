import { expect, test, type Page, waitFor } from './test';
import { readFileSync } from 'node:fs';
import { expectScene, mapSpot, openMap, passGate, recordSpeech, spoken, SPOTS, tapDesign, tapSpot } from './helpers';

/** Seed kla.progress (v2) before the page loads; only on the first load, so reloads keep what the game saved. */
async function seed(page: Page, data: unknown): Promise<void> {
  await page.addInitScript((json) => {
    if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', json);
  }, JSON.stringify(data));
}

const TWO_CHILDREN = {
  v: 2,
  current: 'c1',
  children: [
    { id: 'c1', badge: 'fox', done: [] },
    { id: 'c2', badge: 'owl', name: 'Sam', done: ['letters/find-letter'] },
  ],
};

const game = (page: Page) => page.locator('#game');

test.describe('the guide', () => {
  test('a tap on Nubbin says hello, also when he stands in front of a door (the tap is not for the door)', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-10T10:00:00'));
    await recordSpeech(page);
    await page.goto('./');
    await expectScene(page, 'hub');
    // Walk him to where he stands to use the Kwanzaa door (src/core/places.ts: doorX 230, doorStand 40 px below the door's foot).
    await expect(async () => {
      await tapDesign(page, 230, 640);
      await expect(game(page)).toHaveAttribute('data-guide-rest', '230,640', { timeout: waitFor(15_000) });
    }).toPass({ timeout: waitFor(60_000) });
    // His chest is now over the lower part of the door. A tap there is for him.
    await tapDesign(page, 230, 560);
    const hello = Object.entries(JSON.parse(readFileSync('content/lines/guide.json', 'utf8')).lines as Record<string, { text: string }>)
      .filter(([key]) => key.startsWith('hello.'))
      .map(([, l]) => l.text);
    await expect.poll(async () => (await spoken(page)).some((t) => hello.includes(t)), { timeout: waitFor(10_000) }).toBe(true);
    await page.waitForTimeout(1200);
    await expectScene(page, 'hub');
    await expect(game(page)).toHaveAttribute('data-leaving', 'no');
    expect(await game(page).getAttribute('data-tap-passed')).toBeNull();
  });
});

test.describe('seasons', () => {
  test('in December the hub shows winter and Nubbin starts on Winter Lane', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-10T10:00:00'));
    await page.goto('./');
    await expectScene(page, 'hub');
    await expect(game(page)).toHaveAttribute('data-season', 'winter');
    expect(Number(await game(page).getAttribute('data-scroll'))).toBeLessThan(300);
  });

  test('in June there is no snow and Nubbin starts on Learning Lane', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
    await page.goto('./');
    await expectScene(page, 'hub');
    await expect(game(page)).toHaveAttribute('data-season', 'none');
    expect(Number(await game(page).getAttribute('data-scroll'))).toBeGreaterThan(800);
    // Every open door shows its place's own picture (ten places, none closed).
    await expect(game(page)).toHaveAttribute('data-door-pictures', '10');
  });

  test('Jan 6 is still winter, Jan 7 is not', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-01-06T18:00:00'));
    await page.goto('./');
    await expectScene(page, 'hub');
    await expect(game(page)).toHaveAttribute('data-season', 'winter');
    await page.clock.setFixedTime(new Date('2027-01-07T08:00:00'));
    await page.reload();
    await expectScene(page, 'hub');
    await expect(game(page)).toHaveAttribute('data-season', 'none');
  });
});

test.describe('picture map', () => {
  test.setTimeout(waitFor(90_000));

  test('opens from the top bar and closes with the X', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await openMap(page);
    // Each place shows its own picture (a sticker of that place), not ten of the same door.
    await expect(page.locator('#game')).toHaveAttribute('data-map-pictures', 'stickers');
    await tapSpot(page, SPOTS.mapClose);
    await expect(game(page)).toHaveAttribute('data-map', '0');
    await expectScene(page, 'hub');
  });

  test('tapping a place in the hub walks Nubbin there and in', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-10T10:00:00'));
    await page.goto('./');
    await expectScene(page, 'hub');
    await openMap(page);
    const at = mapSpot('christmas');
    await tapDesign(page, at.x, at.y);
    await expect(game(page)).toHaveAttribute('data-map', '0');
    await expectScene(page, 'world:christmas');
  });

  test('a place more than a screen away is a jump, and from a world the map jumps too', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-10T10:00:00'));
    await page.goto('./');
    await expectScene(page, 'hub');
    // Nubbin is on Winter Lane; the Letter Garden is on Learning Lane, a screen away.
    await openMap(page);
    let at = mapSpot('letters');
    await tapDesign(page, at.x, at.y);
    await expectScene(page, 'world:letters');

    await openMap(page);
    at = mapSpot('kwanzaa');
    await tapDesign(page, at.x, at.y);
    await expectScene(page, 'world:kwanzaa');
  });

  test('the map opens the Maker Barn, the last place to open (K16)', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-06-15T10:00:00'));
    await page.goto('./');
    await expectScene(page, 'hub');
    await openMap(page);
    const at = mapSpot('maker');
    await tapDesign(page, at.x, at.y);
    await expectScene(page, 'world:maker');
  });
});

test.describe('who is playing', () => {
  test('one child: no picker', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await page.waitForTimeout(800);
    expect(await game(page).getAttribute('data-who')).not.toBe('1');
  });

  test('two children: the picker shows their badges and a tap picks who plays', async ({ page }) => {
    await seed(page, TWO_CHILDREN);
    await page.goto('./');
    await expect(game(page)).toHaveAttribute('data-who', '1', { timeout: waitFor(10_000) });
    await expect(game(page)).toHaveAttribute('data-stars', '0');
    // Badges sit in one row, 240 px apart, centred: the owl (second child) is right of centre.
    await tapDesign(page, 590 + 120, 550);
    await expect(game(page)).toHaveAttribute('data-who', '0');
    await expectScene(page, 'hub');
    await expect(game(page)).toHaveAttribute('data-stars', '1');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.current).toBe('c2');
  });
});

test.describe('grown-ups: children and the Progress page', () => {
  test.setTimeout(waitFor(90_000));

  test('the Progress page shows the current child per place and per skill', async ({ page }) => {
    await seed(page, {
      v: 2,
      current: 'c1',
      children: [
        {
          id: 'c1',
          badge: 'bear',
          name: 'Ada',
          done: ['letters/find-letter'],
          skills: { 'letters/find-letter': { level: 1, best: 1, rounds: ['first', 'first'], since: 0, day: '2026-12-01' } },
        },
        { id: 'c2', badge: 'duck', done: [] },
      ],
    });
    await page.goto('./');
    await expect(game(page)).toHaveAttribute('data-who', '1', { timeout: waitFor(10_000) });
    await tapDesign(page, 590 - 120, 550); // Ada's bear
    await expect(game(page)).toHaveAttribute('data-who', '0');

    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await expect(page.locator('#parent .p-stars')).toHaveText('Ada: 1 star earned so far.');
    await page.locator('#parent [data-view="progress"]').click();
    await expect(game(page)).toHaveAttribute('data-parent', 'progress');
    const row = page.locator('#parent tr[data-area="letters"]');
    await expect(row).toContainText(/1 of \d+/);
    await expect(row).toContainText('Dec 1, 2026');
    await expect(page.locator('#parent li[data-skill="letter-names"]')).toContainText('Find the letter');

    // The other child: nothing played yet.
    await page.locator('#parent .p-child[data-child="c2"]').click();
    await expect(game(page)).toHaveAttribute('data-parent', 'progress');
    await expect(page.locator('#parent')).toContainText('Nothing played yet');
    await expect(page.locator('#parent li[data-skill]')).toHaveCount(0);
    await page.locator('#parent [data-view="settings"]').click();
    await expect(game(page)).toHaveAttribute('data-parent', 'settings');
  });

  test('a grown-up adds a child, who then appears on the picker', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent .p-add').click();
    await expect(page.locator('#parent .p-child')).toHaveCount(2);
    await page.locator('#parent .p-name').fill('Lee');
    await page.locator('#parent .p-name').dispatchEvent('change');
    await page.getByRole('button', { name: 'Back to play' }).click();
    await expect(game(page)).toHaveAttribute('data-parent', 'closed');

    await page.reload();
    await expectScene(page, 'hub');
    await expect(game(page)).toHaveAttribute('data-who', '1');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children.map((c: { badge: string; name?: string }) => [c.badge, c.name ?? ''])).toEqual([
      ['fox', ''],
      ['owl', 'Lee'],
    ]);
  });
});
