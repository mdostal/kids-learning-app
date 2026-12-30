import { expect, test, waitFor, type Page } from './test';
import { expectScene, tapDesign } from './helpers';
import { answerCard, mapSettled, tapSign } from './lantern-helpers';
import { WALKER_SWITCH, walkerTraySpot } from '../../src/core/layout';
import { FIRST_FRIEND_ID } from '../../src/core/lantern/cast';
import { friendsAtHome, friendsInPlace } from '../../src/core/lantern/friends';
import { swapLayers, wornLabel, type WornLayers } from '../../src/core/lantern/outfits';
import { paintedPlace } from '../../src/core/lantern/places';
import { plushHasMittens, wornOn } from '../../src/core/lantern/plushSprites';
import { walkChoices } from '../../src/core/lantern/walker';

/*
 * Who walks (the walker switch, bottom left) is shown once, in its own clothes (verify 12-20):
 * - t-046: picking Nubbin by the plaza left the standing Nubbin there beside the walking one;
 * - in the Dress-up House, Wick took over in Lantern's hat (its own saved outfit is a scarf), and
 *   the next peg tap went on from the saved outfit, not from what Wick had on;
 * - found on the way: by the plaza, the tray closed as the finger landed on a choice, so the lift
 *   fell on the Christmas cabin under it and opened its card (and the next pick went to the card).
 */
test.use({ pinLook: null });

/** The friends the switch offers (walkerSwitch.ts `met`), with any met ones added. */
const MET = ['nubbin', 'wick', 'puff', 'pip', 'bramble', 'panda', 'ember'];
const CHOICES = walkChoices([FIRST_FRIEND_ID, 'wick', 'bramble', 'panda', 'ember', ...MET]);

type Probe = { shown: Record<string, boolean>; hat: boolean | null; scarf: boolean | null };

/** Which named puppets of the scene are shown, and what the walking one has on. */
async function probe(page: Page, scene: 'hub' | 'world'): Promise<Probe> {
  return page.evaluate((key) => {
    type Obj = { name: string; visible: boolean; puppet?: { coverOf(slot: string): unknown } };
    const g = (window as unknown as { __klaGame: { scene: { getScene(k: string): { children: { list: Obj[] } } } } }).__klaGame;
    const list = g.scene.getScene(key).children.list;
    const shown: Record<string, boolean> = {};
    for (const o of list) if (o.name.startsWith('friend-') || o.name === 'buddy') shown[o.name] = o.visible;
    const guide = list.find((o) => o.name === 'guide')?.puppet;
    return { shown, hat: guide ? guide.coverOf('hat') !== null : null, scarf: guide ? guide.coverOf('scarf') !== null : null };
  }, scene);
}

async function seed(page: Page, child: Record<string, unknown>): Promise<void> {
  await page.addInitScript(() => ((window as unknown as Record<string, unknown>).__klaTapSweep = true));
  await page.addInitScript((child) => {
    if (!localStorage.getItem('kla.progress')) {
      localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], ...child }] }));
    }
  }, child);
}

async function pickWalker(page: Page, id: string): Promise<void> {
  const game = page.locator('#game');
  await tapDesign(page, WALKER_SWITCH.main.x, WALKER_SWITCH.main.y);
  await expect(game).toHaveAttribute('data-walker-tray', /^open:/);
  await page.waitForTimeout(500); // the tray's pop-in
  const spot = walkerTraySpot(CHOICES.indexOf(id as (typeof CHOICES)[number]));
  await tapDesign(page, spot.x, spot.y);
  await expect(game).toHaveAttribute('data-walker', id);
  await expect(game).toHaveAttribute('data-walker-tray', 'closed');
  // The tap stays on the tray: it does not fall through to a house or sign under the choice and open its card.
  await page.waitForTimeout(600);
  await expect(game).toHaveAttribute('data-card', 'none');
}

test('t-046: the walker is never also standing on the map as a friend, nor following as the buddy', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await seed(page, { homeAt: 'plaza', metFriends: MET, buddy: 'wick' });
  await page.goto('./?look=lantern&quality=rich');
  await expectScene(page, 'home');
  await mapSettled(page);
  const standing = friendsAtHome().map((f) => f.id).filter((id) => CHOICES.includes(id as (typeof CHOICES)[number]));
  expect(standing).toContain('nubbin');
  // The buddy (Wick) follows; every other friend stands at its spot.
  let now = await probe(page, 'hub');
  expect(now.shown['friend-nubbin']).toBe(true);
  expect(now.shown['buddy']).toBe(true);

  for (const id of standing) {
    await pickWalker(page, id);
    await expect.poll(async () => (await probe(page, 'hub')).shown[`friend-${id}`], `${id} walks, so it is not also standing`).toBe(false);
    now = await probe(page, 'hub');
    for (const other of standing) if (other !== id && other !== 'wick') expect(now.shown[`friend-${other}`], `${other} still stands`).toBe(true);
    // Wick is the buddy: when Wick walks, no second Wick follows.
    expect(now.shown['buddy'], `the buddy while ${id} walks`).toBe(id !== 'wick');
  }
  // Back to the guide: everyone is where they were.
  await pickWalker(page, 'lantern');
  await expect.poll(async () => (await probe(page, 'hub')).shown['friend-nubbin']).toBe(true);
  expect((await probe(page, 'hub')).shown['buddy']).toBe(true);
  expect(errors).toEqual([]);
});

test('a walker switch in the Dress-up House puts on the new walker’s own outfit, and the peg goes on from it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const lantern: WornLayers = { hat: true, scarf: true, mittens: false };
  const wick: WornLayers = { hat: false, scarf: true, mittens: false };
  await seed(page, { homeAt: 'house', metFriends: MET, outfits: { lantern, wick } });
  await page.goto('./?look=lantern&quality=rich');
  await expectScene(page, 'home');
  await tapSign(page, 'house');
  await answerCard(page, 'go');
  await expectScene(page, 'world:house');
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-place', 'dress-up-house');
  await expect(game).toHaveAttribute('data-outfit', wornLabel(lantern));
  expect(await probe(page, 'world')).toMatchObject({ hat: true, scarf: true });

  await pickWalker(page, 'wick');
  // Wick wears Wick's scarf and no hat (it kept Lantern's hat before).
  await expect(game).toHaveAttribute('data-outfit', wornLabel(wick), { timeout: waitFor(5_000) });
  expect(await probe(page, 'world')).toMatchObject({ hat: false, scarf: true });

  // The peg goes on from what Wick has on.
  const peg = paintedPlace('house', 'main')!.props!.outfits!;
  // Wick has no mitten picture, so its cycle leaves mittens out and no tap is a dead tap.
  const next = swapLayers(wick, true, plushHasMittens('wick'));
  await expect(async () => {
    if ((await game.getAttribute('data-outfit')) === wornLabel(wick)) await tapDesign(page, peg.x, peg.y);
    await expect(game).toHaveAttribute('data-outfit', wornLabel(wornOn('wick', next)), { timeout: 6_000 });
  }).toPass({ timeout: waitFor(40_000) });
  expect(await probe(page, 'world')).toMatchObject({ hat: next.hat, scarf: next.scarf });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0].outfits);
  expect(saved.wick).toMatchObject({ hat: next.hat, scarf: next.scarf, mittens: next.mittens });
  expect(saved.lantern).toMatchObject({ hat: lantern.hat, scarf: lantern.scarf, mittens: lantern.mittens });

  // A friend seated in the house who takes the walk is not also left in its seat.
  const seated = friendsInPlace('dress-up-house').map((f) => f.id).find((id) => CHOICES.includes(id as (typeof CHOICES)[number]))!;
  expect((await probe(page, 'world')).shown[`friend-${seated}`]).toBe(true);
  await pickWalker(page, seated);
  await expect.poll(async () => (await probe(page, 'world')).shown[`friend-${seated}`]).toBe(false);
  await pickWalker(page, 'lantern');
  await expect.poll(async () => (await probe(page, 'world')).shown[`friend-${seated}`]).toBe(true);
  await expect(game).toHaveAttribute('data-outfit', wornLabel(lantern));
  expect(errors).toEqual([]);
});
