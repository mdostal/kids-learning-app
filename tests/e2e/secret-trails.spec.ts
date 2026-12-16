import { expect, test, waitFor, type Page } from './test';
import { expectScene, tapDesign } from './helpers';
import { mapSettled } from './lantern-helpers';
import { toScreen, TRAIL_NODES } from '../../src/core/lantern/homeMap';

/** Open the home map with the guide resting at `node`, on a tier when given (plan §7, PANT-2652). */
async function openAt(page: Page, node: keyof typeof TRAIL_NODES, quality?: 'rich' | 'lite'): Promise<void> {
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await page.evaluate((at) => {
    const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
    saved.children[0].homeAt = at;
    localStorage.setItem('kla.progress', JSON.stringify(saved));
  }, node);
  await page.goto(quality ? `./?look=lantern&quality=${quality}` : './?look=lantern');
  await expectScene(page, 'home');
  const at = toScreen(TRAIL_NODES[node]);
  await expect(page.locator('#game')).toHaveAttribute('data-guide-at', `${Math.round(at.x)},${Math.round(at.y)}`, { timeout: waitFor(5_000) });
  await mapSettled(page);
}

/** Where a secret spot waiting for a tap is on screen now (`data-secret-spots`, world screen px). */
async function secretSpotOnScreen(page: Page, id: string): Promise<{ x: number; y: number }> {
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-secret-spots', new RegExp(`(^| )${id}:`), { timeout: waitFor(4_000) });
  await mapSettled(page);
  const entry = ((await game.getAttribute('data-secret-spots')) ?? '').split(' ').find((e) => e.startsWith(`${id}:`))!;
  const [x, y] = entry.split(':')[1]!.split(',').map(Number);
  const p = { x: x! - Number(await game.getAttribute('data-cam-x')), y: y! - Number(await game.getAttribute('data-cam-y')) };
  expect(p.x > 40 && p.x < 1140 && p.y > 130 && p.y < 790, `${id} on screen at ${p.x},${p.y}`).toBe(true);
  return p;
}

async function saved(page: Page, id: string): Promise<unknown> {
  return page.evaluate((errand) => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children?.[0]?.errands?.[errand] ?? null, id);
}

test.describe('secret woodland trails (PANT-2652)', () => {
  for (const quality of ['rich', 'lite'] as const) {
    test(`three lantern posts open the winding shortcut to Sled Hill (${quality})`, async ({ page }) => {
      test.setTimeout(waitFor(90_000));
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await openAt(page, 'southWestBend', quality);
      const game = page.locator('#game');
      await expect(game).toHaveAttribute('data-trail-open', 'none');
      const open: string[] = [];
      for (const [i, [id, edge]] of ([
        ['post-1', 'postsLow~southWestBend'],
        ['post-2', 'postsHigh~postsLow'],
        ['post-3', 'postsHigh~sledHill'],
      ] as const).entries()) {
        const post = await secretSpotOnScreen(page, id);
        await tapDesign(page, post.x, post.y);
        const want = i === 2 ? 'lantern-shortcut:done' : `lantern-shortcut:${i + 1}`;
        await expect(game).toHaveAttribute('data-errands', want, { timeout: waitFor(15_000) });
        open.push(edge);
        await expect(game).toHaveAttribute('data-trail-open', [...open].sort().join(' '));
      }
      expect(await saved(page, 'lantern-shortcut')).toEqual({ step: 3, done: true });
      // Back on the map later, the path stays found.
      await openAt(page, 'southWestBend', quality);
      await expect(game).toHaveAttribute('data-trail-open', [...open].sort().join(' '));
      expect(errors).toEqual([]);
    });
  }

  test('pine-needle tufts lead to the owl, and the teapot pours tea for two', async ({ page }) => {
    test.setTimeout(waitFor(120_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openAt(page, 'plazaNW', 'rich');
    const game = page.locator('#game');
    for (const [i, id] of ['tuft-1', 'tuft-2', 'tuft-3', 'stump', 'teapot'].entries()) {
      const spot = await secretSpotOnScreen(page, id);
      await tapDesign(page, spot.x, spot.y);
      const want = i === 4 ? 'tea-picnic:done' : `tea-picnic:${i + 1}`;
      await expect(game).toHaveAttribute('data-errands', want, { timeout: waitFor(20_000) });
    }
    expect(await saved(page, 'tea-picnic')).toEqual({ step: 5, done: true });
    // The picnic opens no path; on the next visit it is ready to play again.
    await expect(game).toHaveAttribute('data-trail-open', 'none');
    await openAt(page, 'plazaNW', 'rich');
    await expect(game).toHaveAttribute('data-secret-spots', /tuft-1:/);
    expect(errors).toEqual([]);
  });
});
