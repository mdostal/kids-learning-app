import { expect, test, waitFor, type Page } from './test';
import { CLOUD_MEADOW_SKY } from '../../src/core/lantern/places';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace, walkToZone } from './helpers';
import { answerCard } from './lantern-helpers';

/*
 * PANT-2833 (docs/plan/band-jam.md): the Music Box & Forest Band Jam Studio opens from the
 * Chime Bridge Pavilion sign on the far bank of the Music Pond. Guided Light (high/low,
 * fast/slow, instrument names), Guided Deeper (echo, then a rhythm under a melody), then a
 * free jam that is kept for the child.
 */
test.use({ viewport: { width: 1024, height: 768 } });

async function openBand(page: Page) {
  const game = page.locator('#game');
  await expectScene(page, 'home');
  await openMap(page);
  await tapMapPlace(page, 'calm');
  await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(30_000) });
  await answerCard(page, 'go');
  await expectScene(page, 'world:calm');
  await expect(game).toHaveAttribute('data-place', CLOUD_MEADOW_SKY.id);
  await walkToZone(page, 'world:calm:music-pond', CLOUD_MEADOW_SKY.wayOn!);
  await expect(game).toHaveAttribute('data-place', 'music-pond');
  await tapDesign(page, 600, 300);
  const band = page.getByRole('dialog', { name: 'Chime Bridge Pavilion' });
  await expect(band).toBeVisible({ timeout: waitFor(15_000) });
  return band;
}

test('hear high, low, fast and slow, echo the pins, lay a beat, then jam freely', async ({ page }) => {
  test.slow();
  await recordSpeech(page);
  await page.goto('./?look=lantern');
  const band = await openBand(page);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-studio', 'band');
  const button = (name: string) => band.getByRole('button', { name, exact: true });
  const heard = async (words: string) => expect.poll(async () => (await spoken(page)).join(' '), { timeout: waitFor(15_000) }).toContain(words);
  await heard('high like a bird');
  await expect(band).toHaveAttribute('data-stage', 'light');

  // Guided Light: a wrong answer only repeats the cue.
  await button('low').tap();
  await expect(band).toHaveAttribute('data-step', '0');
  await heard('Listen once more');
  for (const answer of ['high', 'low', 'fast', 'slow']) await button(answer).tap();
  await expect(band).toHaveAttribute('data-lesson', 'name');
  await band.evaluate(el => {
    el.addEventListener('click', () => {
      el.dataset.demo = String(el.querySelector('[aria-label="xylophone"]')!.getAnimations().length);
    }, { once: true });
  });
  await button('Help').tap();
  await expect(band).toHaveAttribute('data-demo', '1');
  for (const name of ['xylophone', 'bell', 'flute', 'drum']) await button(name).tap();
  await expect(band).toHaveAttribute('data-stage', 'free');
  await heard('Now make your own lullaby');

  // Guided Deeper: echo three melodies, then a drum on each glowing beat.
  await button('Guided play').tap();
  await expect(band).toHaveAttribute('data-stage', 'deeper');
  await expect(band).toHaveAttribute('data-lesson', 'echo');
  for (const pin of ['red', 'yellow', 'teal', 'yellow', 'teal', 'green', 'yellow', 'red', 'red', 'teal', 'pink', 'teal'])
    await button(pin + ' pin').tap();
  await expect(band).toHaveAttribute('data-lesson', 'layer');
  await button('beat 2').tap();
  await expect(button('beat 2')).toHaveAttribute('data-beat', '');
  await button('drum').dragTo(button('beat 1'));
  for (const beat of [3, 5, 7]) await button('beat ' + beat).tap();
  await expect(band).toHaveAttribute('data-stage', 'free');
  await heard('Melody and rhythm together');

  // Free play: every button fits the tablet and is big enough for a small finger.
  expect(await band.locator('button:not([hidden])').evaluateAll(bs => bs.every(b => {
    const r = b.getBoundingClientRect();
    return r.width >= 88 && r.height >= 88 && r.bottom <= innerHeight && r.right <= innerWidth;
  }))).toBe(true);
  await button('kalimba').tap();
  await button('blue pin').tap();
  await button('note 1').tap();
  await expect(button('note 1')).toHaveAttribute('data-degree', '5');
  await button('pink pin').dragTo(button('note 3'));
  await expect(button('note 3')).toHaveAttribute('data-degree', '7');
  await button('maracas').tap();
  await button('beat 2').tap();
  await expect(button('beat 2')).toHaveAttribute('data-beat', 'maracas');
  await button('Tempo').tap();
  if (await band.getAttribute('data-playing') !== 'true') await button('Play').tap();
  await expect(band).toHaveAttribute('data-playing', 'true');
  await button('Stop').tap();
  await button('Back').tap();
  await expect(band).toBeHidden();
  await expect(game).toHaveAttribute('data-studio', 'none');

  // The jam is kept for this child.
  await page.reload();
  const again = await openBand(page);
  await expect(again).toHaveAttribute('data-stage', 'free');
  await expect(again.getByRole('button', { name: 'note 1', exact: true })).toHaveAttribute('data-degree', '5');
  await expect(again.getByRole('button', { name: 'beat 2', exact: true })).toHaveAttribute('data-beat', 'maracas');
});
