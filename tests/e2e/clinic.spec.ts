import { expect, test, waitFor, type Page } from './test';
import { expectScene, recordSpeech, spoken, tapDesign } from './helpers';
import { paintedPlace } from '../../src/core/lantern/places';
import { answerCard, tapSign } from './lantern-helpers';
import { readFileSync } from 'node:fs';
import { textHash } from '../../src/core/voicePack';

test.use({ pinLook: null, viewport: { width: 1024, height: 768 } });

async function enterHouse(page: Page): Promise<void> {
  await recordSpeech(page);
  await page.addInitScript(() => {
    localStorage.setItem('kla.progress', JSON.stringify({
      v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], homeAt: 'house' }],
    }));
  });
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await tapSign(page, 'house');
  await answerCard(page, 'go');
  await expectScene(page, 'world:house');
}

test('Meadow Care Cottage speaks, accepts taps and drops, and saves a star', async ({ page }) => {
  await enterHouse(page);
  const room = page.getByRole('dialog', { name: 'Meadow Care Cottage' });
  await expect(async () => {
    if (!(await room.isVisible())) await tapDesign(page, 873, 172);
    await expect(room).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: waitFor(10000) });
  const button = (name: string) => room.getByRole('button', { name, exact: true });
  await expect.poll(async () => (await spoken(page)).join(' ')).toContain('thermometer');
  expect(await room.locator('button').evaluateAll(bs => bs.every(b => b.getBoundingClientRect().width >= 88 && b.getBoundingClientRect().height >= 88))).toBe(true);
  await button('Help').tap();
  await button('Free play').tap();
  await button('Guided play').tap();
  await button('temperature').tap();
  await expect(button('blanket')).toHaveClass(/hint/);
  await button('blanket').dragTo(button('Hear clue'));
  await expect(button('Guided play')).toBeVisible();
  await button('star').tap();
  await expect(room.locator('.patch')).toHaveText('⭐');
  await button('Guided play').tap();
  await expect(button('thread')).toHaveClass(/hint/);
  await button('Back').tap();
  await expect(room).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].clinicPatch)).toBe('star');
});

test('Care Cottage and the salon mirror both take a tap on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await enterHouse(page);
  const clinic = page.getByRole('dialog', { name: 'Meadow Care Cottage' });
  await tapDesign(page, 873, 172);
  await expect(clinic).toBeVisible();
  await clinic.getByRole('button', { name: 'Back' }).click();
  await expect(clinic).toBeHidden();
  const mirror = paintedPlace('house', 'main')!.props!.salon!;
  await tapDesign(page, mirror.x, mirror.y);
  await expect(page.getByRole('dialog', { name: 'Plushie Salon' })).toBeVisible({ timeout: waitFor(15_000) });
});

test.describe('the recorded voice', () => {
  test.use({ pinVoice: null });

  test('the Care Cottage speaks its first line as a Leda clip, not with the device voice', async ({ page }) => {
    const first = (JSON.parse(readFileSync('content/lines/clinic.json', 'utf8')) as { lines: Record<string, { text: string }> }).lines.temperature.text;
    const clip = `audio/voice/leda/${textHash(first)}.ogg`;
    await page.addInitScript(() => {
      const w = window as unknown as { __clipLog: string[]; Audio: typeof Audio };
      w.__clipLog = [];
      const Real = w.Audio;
      w.Audio = class extends Real {
        constructor(src?: string) {
          super(src);
          if (!src?.includes('audio/voice/')) return;
          for (const what of ['playing', 'error']) this.addEventListener(what, () => w.__clipLog.push(`${what} ${src}`));
        }
      };
    });
    await enterHouse(page);
    const room = page.getByRole('dialog', { name: 'Meadow Care Cottage' });
    await expect(async () => {
      if (!(await room.isVisible())) await tapDesign(page, 873, 172);
      await expect(room).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: waitFor(10000) });
    const log = () => page.evaluate(() => (window as unknown as { __clipLog: string[] }).__clipLog);
    await expect.poll(log, { timeout: waitFor(10_000) }).toContain(`playing ${clip}`);
    expect(await log()).not.toContain(`error ${clip}`);
    expect((await spoken(page)).join(' ')).not.toContain('thermometer');
  });
});
