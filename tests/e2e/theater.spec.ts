import { expect, test, waitFor, type Page } from './test';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace, welcomed } from './helpers';
import { answerCard } from './lantern-helpers';
import { studioOpen } from '../../src/core/lantern/studios';

/*
 * PANT-2841 (docs/plan/puppet-theater.md): the Shadow Puppet & Storybook Theater opens from
 * the little theater sign above the Reading Cabin's left window. Guided Light (setting,
 * character, prop; beginning, middle, end; closer to the light is a bigger shadow), Guided
 * Deeper (a three-beat fable: weather backdrops and feeling props), then free play with a
 * recorded show that replays and is kept for the child.
 */
// Closed until its hands-on revamp (src/core/lantern/studios.ts): this spec runs again when the studio opens.
test.skip(!studioOpen('theater'), 'studio closed until its hands-on revamp');
test.use({ viewport: { width: 1024, height: 768 } });

async function openTheater(page: Page) {
  const game = page.locator('#game');
  await expectScene(page, 'home');
  await openMap(page);
  await tapMapPlace(page, 'letters');
  await expect(game).toHaveAttribute('data-card', 'letters', { timeout: waitFor(30_000) });
  await answerCard(page, 'go');
  await expectScene(page, 'world:letters');
  await welcomed(page);
  await expect(game).toHaveAttribute('data-place', 'reading-cabin');
  const theater = page.getByRole('dialog', { name: 'Puppet Theater' });
  // A tap that lands while the guide is still walking in is ignored: tap until the theater opens.
  await expect(async () => {
    if (!(await theater.isVisible())) await tapDesign(page, 420, 165);
    await expect(theater).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: waitFor(20_000) });
  return theater;
}

test('name the story words, order a story, grow a shadow, tell a fable, then record and replay a show', async ({ page }) => {
  test.slow();
  await recordSpeech(page);
  await page.goto('./?look=lantern');
  const theater = await openTheater(page);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-studio', 'theater');
  const button = (name: string) => theater.getByRole('button', { name, exact: true });
  const heard = async (words: string) => expect.poll(async () => (await spoken(page)).join(' '), { timeout: waitFor(15_000) }).toContain(words);
  await heard('The setting is where a story happens');
  await expect(theater).toHaveAttribute('data-lesson', 'words');

  // Guided Light: setting, character, prop.
  await button('Backdrop').tap();
  await button('place 2').tap();
  await button('prop 2').tap();
  await expect(theater).toHaveAttribute('data-lesson', 'order');
  // Beginning, middle, end, twice (the cards lie end, beginning, middle).
  for (let i = 0; i < 2; i++) for (const c of ['card 2', 'card 3', 'card 1']) await button(c).tap();
  await heard('Beginning, middle, end. What a story!');
  await expect(theater).toHaveAttribute('data-lesson', 'shadow');
  for (let i = 0; i < 2; i++) await button('Closer to the light').tap();
  await heard('Closer to the light, bigger shadow!');
  for (let i = 0; i < 3; i++) await button('Back to the sheet').tap();
  await heard('The theater is yours');
  await expect(theater).toHaveAttribute('data-lesson', 'free');

  // Guided Deeper: Pip's fable, a weather backdrop and a feeling prop for each beat.
  await button('Guided play').tap();
  await expect(theater).toHaveAttribute('data-lesson', 'pip');
  await heard('Which backdrop is sunny?');
  for (const [weather, prop] of [['sunny', 'balloon'], ['rainy', 'teddy'], ['night', 'bed']]) {
    await button(weather).tap();
    await button(prop).tap();
  }
  await heard('Everybody takes a bow');
  await expect(theater).toHaveAttribute('data-lesson', 'bramble');

  // Free play: every button fits the tablet and is big enough for a small finger.
  await button('Free play').tap();
  expect(await theater.locator('button:not([hidden])').evaluateAll(bs => bs.filter(b => b.checkVisibility()).every(b => {
    const r = b.getBoundingClientRect();
    return r.width >= 88 && r.height >= 88 && r.bottom <= innerHeight && r.right <= innerWidth;
  }))).toBe(true);
  await button('fox').dragTo(button('place 1'));
  await expect(button('place 1')).toHaveText('🦊');
  await button('Record').tap();
  await heard('Recording!');
  await button('place 1').tap();
  await heard("I'm a bouncy fox");
  await button('drum').tap();
  await button('Curtain').tap();
  await expect(theater.locator('.stage')).toHaveAttribute('data-open', 'false');
  await button('Record').tap();
  await heard("That's a wrap!");
  await button('Play').tap();
  await expect(theater).toHaveAttribute('data-replay', 'true');
  await expect(theater.locator('.stage')).toHaveAttribute('data-open', 'true');
  await expect(theater).toHaveAttribute('data-replay', 'false', { timeout: waitFor(10_000) });
  await button('Back').tap();
  await expect(theater).toBeHidden();
  await expect(game).toHaveAttribute('data-studio', 'none');

  // The stage and the show are kept for this child.
  await page.reload();
  const again = await openTheater(page);
  await expect(again).toHaveAttribute('data-lesson', 'bramble');
  await again.getByRole('button', { name: 'Free play', exact: true }).tap();
  await expect(again.getByRole('button', { name: 'place 1', exact: true })).toHaveText('🦊');
});
