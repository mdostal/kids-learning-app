import { expect, test, type Page } from './test';
import { expectScene, tapDesign, recordSpeech, spoken } from './helpers';
import { answerCard, tapSign } from './lantern-helpers';
import { PAINTED_PLACES } from '../../src/core/lantern/places';
test.use({ pinLook: null });
/** Where the atelier's sign hangs in the house, read from the room itself: it has been moved before. */
const SIGN = PAINTED_PLACES.find((p) => p.id === 'dress-up-house')!.props!.runway!;
const KEY = 'kla.progress';
/** A fresh device with `hearts` in the jar, saved in the Dress-up House, then into the house. */
async function intoHouse(page: Page, hearts: number): Promise<void> {
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await page.evaluate(
    ({ k, hearts }) => {
      const saved = JSON.parse(localStorage.getItem(k) ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      saved.children[0].homeAt = 'house';
      saved.children[0].wallet = { hearts, bonusStars: 0, starsSpent: 0, owned: [] };
      localStorage.setItem(k, JSON.stringify(saved));
    },
    { k: KEY, hearts },
  );
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await tapSign(page, 'house');
  await answerCard(page, 'go');
  await expectScene(page, 'world:house');
  await expect(page.locator('#game')).toHaveAttribute('data-place', 'dress-up-house');
}

test('style Puff in the Runway Atelier and wear the outfit home', async ({page},info) => {
  test.setTimeout(240000);
  await recordSpeech(page);
  await intoHouse(page,0);
  await page.screenshot({path:info.outputPath('house.png')});
  const dialog = page.getByRole('dialog',{ name:'Runway Atelier' });
  const b = (name:string) => dialog.getByRole('button',{name,exact:true});
  await expect(async () => {
    if (!await dialog.isVisible()) await tapDesign(page,SIGN.x,SIGN.y);
    await expect(dialog).toBeVisible({timeout:4000});
  }).toPass({timeout:45000});
  await b('help').tap();
  await expect(b('shirt')).toHaveClass(/hint/);
  await expect.poll(() => spoken(page)).toContain('Dress Mallow the Cloud Puff. Find the shirt.');
  await page.screenshot({path:info.outputPath('guided.png')});
  await b('shirt').dragTo(dialog.locator('.mirror'));
  await b('pants').tap();
  await b('learn').tap();
  for (const key of ['dress','mint','blouse','pleated skirt','cardigan']) await b(key).tap();
  await b('free play').tap();
  await page.setViewportSize({width:1024,height:768});
  await b('paint').tap();
  await b('hearts').tap();
  await b('vanity').tap();
  await b('bow').tap();
  await b('paw polish').tap();
  expect(await dialog.locator('button').evaluateAll(bs=>bs.every(b=>b.getBoundingClientRect().width>=88 && b.getBoundingClientRect().height>=88))).toBe(true);
  await page.screenshot({path:info.outputPath('vanity.png')});
  await b('twirl').tap();
  await b('walk home').tap();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expectScene(page,'home');
  await expect(page.locator('#game')).toHaveAttribute('data-walker','puff');
  await page.screenshot({path:info.outputPath('village.png')});
});
