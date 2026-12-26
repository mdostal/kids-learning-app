import { expect, test, waitFor } from '../../tests/e2e/test';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace } from '../../tests/e2e/helpers';
import { answerCard } from '../../tests/e2e/lantern-helpers';
import { walk } from './walk';

/*
 * The Meadow Overlook train table, walked start to end: the loop lesson, the route lesson, then the free
 * table used the way a small child and a puzzled grown-up use it (cover it in track, tap pieces again,
 * rub things out, send the train). Pictures and the spoken lines go to DIVE_OUT.
 */
const OUT = process.env.DIVE_OUT ?? 'test-results/dive-train';

test('walk the train table', async ({ page }) => {
  await recordSpeech(page);
  await page.goto('./?look=lantern');
  const game = page.locator('#game');
  const w = walk(page, OUT, 'Meadow Overlook train table: walk-through');
  const table = page.getByRole('dialog', { name: 'Meadow Overlook Train Table' });
  const button = (name: string) => table.getByRole('button', { name, exact: true });
  const heard = (words: string) => expect.poll(async () => (await spoken(page)).join(' '), { timeout: waitFor(20_000) }).toContain(words);
  const lay = async (piece: string, cell: string) => {
    await button(piece).tap();
    await button(cell).tap();
  };
  const cellNames = () => table.locator('button.cell').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')));
  const count = async (kind: string) => (await cellNames()).filter((n) => n?.startsWith(kind + ' ')).length;

  await w.step('meadow', 'Went to Cloud Meadow from the map. The train table opens from a sign at the top left of this picture.', async () => {
    await expectScene(page, 'home');
    await openMap(page);
    await tapMapPlace(page, 'calm');
    await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(30_000) });
    await answerCard(page, 'go');
    await expectScene(page, 'world:calm');
    await expect(game).toHaveAttribute('data-place', 'cloud-meadow-sky');
  }, 2500);

  await w.step('open', 'Tapped the sign: the train table opens on its first lesson (close a loop with four gaps).', async () => {
    await tapDesign(page, 200, 230);
    await expect(table).toBeVisible({ timeout: waitFor(15_000) });
    await heard('straight piece');
  });
  await w.step('wrong-piece', 'Lesson 1. Tapped the curve piece, then the gap that needs a straight piece.', () => lay('curve', 'grass 3 1'));
  await w.step('straight', 'Tapped the straight piece, then the gap.', async () => {
    await lay('straight', 'grass 3 1');
    await heard('turns right');
  });
  await w.step('help', 'Tapped the "?" (Help) button. Picture taken half a second later.', () => button('Help').tap(), 500);
  await w.step('curve-drag', 'Dragged the curve piece from the rack onto its gap.', async () => {
    await button('curve').dragTo(button('grass 6 1'));
    await heard('over the water');
  });
  await w.step('bridge', 'Laid the bridge over the river.', async () => {
    await lay('bridge', 'river 4 3');
    await heard('through the hill');
  });
  await w.step('tunnel', 'Laid the tunnel: the loop closes. Picture taken 1.5 s later, as the train starts.', async () => {
    await lay('tunnel', 'hill 1 2');
    await heard('loop is closed');
  }, 1500);
  await w.step('loop-ride', 'Three seconds on: the train on its way round the loop.', async () => {}, 3000);

  await w.step('route-start', 'Lesson 2 begins by itself: lay track from the Bakery to the Reading Cabin.', async () => {
    await heard('Reading Cabin');
    await expect(button('bakery 1 2')).toBeVisible({ timeout: waitFor(20_000) });
  });
  await w.step('route-straights', 'Laid two straight pieces.', async () => {
    await lay('straight', 'grass 2 2');
    await lay('straight', 'grass 3 2');
    await heard('dead end');
  });
  await w.step('switch', 'Tapped the switch on the table, as asked.', async () => {
    await button('switch 5 2').tap();
    await heard('turns to Shell Shore');
  });
  await w.step('route-done', 'Laid the last curve: the route is done. Picture 1.5 s later.', async () => {
    await lay('curve', 'grass 5 1');
    await heard('no dead ends');
  }, 1500);
  await w.step('route-ride', 'Three seconds on.', async () => {}, 3000);

  await w.step('free-start', 'Free play opens by itself: an empty 8 by 5 table, the rack of pieces below, seven buttons above.', async () => {
    await heard('Build your own railway');
    await expect(button('Guided play')).toBeVisible({ timeout: waitFor(20_000) });
    return `Buttons along the top, left to right: ${(await table.locator('header button:not([hidden])').evaluateAll((bs) => bs.map((b) => `${b.getAttribute('aria-label')} (shows "${b.textContent}")`))).join(', ')}. Rack: ${(await table.locator('.train-rack button:not([hidden])').evaluateAll((bs) => bs.map((b) => `${b.getAttribute('aria-label')}${b.textContent ? ` (shows "${b.textContent}")` : ''}`))).join(', ')}.`;
  });
  await w.step('free-one', 'Tapped the straight piece, then one square in the middle of the table.', () => lay('straight', 'grass 3 3'));
  await w.step('free-turn', 'With the straight piece still chosen, tapped that same piece on the table again.', async () => {
    await button('straight 3 3').tap();
    return 'Tapping a placed piece again with the same piece chosen turns it a quarter turn. Nothing on screen says so.';
  });
  await w.step('free-other-tool', 'Chose the curve, then tapped the straight piece on the table.', async () => {
    await button('curve').tap();
    await button('straight 3 3').tap();
    return `Squares now: ${(await cellNames()).filter((n) => !/^(grass|river|hill) /.test(n ?? '')).join(', ') || 'none laid'}.`;
  });
  await w.step('free-row', 'As a small child does: chose the straight piece and tapped every square of two rows, one after another.', async () => {
    await button('straight').tap();
    for (const row of [2, 4]) for (let col = 1; col <= 8; col++) await table.locator(`button.cell[aria-label$=" ${col} ${row}"]`).tap();
    return `${await count('straight')} straight pieces on the table.`;
  });
  await w.step('free-cover', 'Then covered the rest of the table: curves on rows 1 and 5, straights on what was left of row 3.', async () => {
    await button('curve').tap();
    for (const row of [1, 5]) for (let col = 1; col <= 8; col++) await table.locator(`button.cell[aria-label$=" ${col} ${row}"]`).tap();
    await button('straight').tap();
    for (let col = 1; col <= 8; col++) if (col !== 3) await table.locator(`button.cell[aria-label$=" ${col} 3"]`).tap();
    return `On the table: ${await count('straight')} straight, ${await count('curve')} curve.`;
  });
  await w.step('free-whistle-full', 'Tapped the engine button (Whistle) with the table covered. Picture 2 s later.', () => button('Whistle').tap(), 2000);
  await w.step('free-whistle-after', 'Six seconds on.', async () => {}, 6000);
  await w.step('rubber-three', 'Chose the sponge (the rubber) and tapped three laid pieces, one after another.', async () => {
    await button('rubber').tap();
    for (const col of [1, 2, 3]) await table.locator(`button.cell[aria-label$=" ${col} 1"]`).tap();
  }, 2500);
  await w.step('rubber-empty', 'With the rubber, tapped a square that is already empty.', () => table.locator('button.cell[aria-label$=" 1 1"]').tap());
  await w.step('rubber-row', 'With the rubber, cleared the whole of row 2, eight taps.', async () => {
    for (let col = 1; col <= 8; col++) await table.locator(`button.cell[aria-label$=" ${col} 2"]`).tap();
  }, 3000);
  await w.step('passenger', 'Tapped the teddy button (Passenger) twice.', async () => {
    await button('Passenger').tap();
    await page.waitForTimeout(600);
    await button('Passenger').tap();
  });
  await w.step('whistle-again', 'Tapped the engine button again. Picture 2 s later.', () => button('Whistle').tap(), 2000);
  await w.step('whistle-again-after', 'Six seconds on.', async () => {}, 6000);
  await w.step('pieces-special', 'Laid one each of bridge, tunnel, chime, switch and cottage on empty squares of row 2.', async () => {
    const kinds = ['bridge', 'tunnel', 'chime', 'switch', 'cottage'];
    for (const [i, kind] of kinds.entries()) await lay(kind, (await cellNames()).find((n) => n?.endsWith(` ${i + 2} 2`)) ?? `grass ${i + 2} 2`);
  });
  await w.step('switch-tap', 'Chose the straight piece, then tapped the switch on the table.', async () => {
    await button('straight').tap();
    await table.locator('button.cell[aria-label^="switch "]').first().tap();
  });
  await w.step('repeat', 'Tapped the second button along the top (it shows a rainbow in free play; its name for a screen reader is "Repeat").', () => button('Repeat').tap(), 1500);
  await w.step('clear', 'Tapped the broom button (Clear).', () => button('Clear').tap(), 1500);
  await w.step('whistle-empty', 'Tapped the engine button with nothing on the table.', () => button('Whistle').tap(), 1500);
  await w.step('guided-again', 'Tapped the third button along the top (a clipboard in free play; its name is "Guided play").', () => button('Guided play').tap(), 2500);
  await w.step('free-again', 'Tapped the same button again (now it shows a rainbow; its name is "Free play").', () => button('Free play').tap(), 2500);
  await w.step('back', 'Tapped the arrow (Back): the table closes.', () => button('Back').tap(), 1500);
  w.done();
});
