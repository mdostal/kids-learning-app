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
    await expect(button('Lessons')).toBeVisible({ timeout: waitFor(20_000) });
    const squares = await table.locator('button.cell').evaluateAll((bs) => {
      const rack = document.querySelector('.train-rack')!.getBoundingClientRect();
      const r = bs[0].getBoundingClientRect();
      return `Each square is ${r.width.toFixed(1)} by ${r.height.toFixed(1)} px; ${bs.filter((b) => b.getBoundingClientRect().bottom > rack.top).length} of ${bs.length} squares reach under the rack.`;
    });
    const bar = await table.locator('header button:not([hidden])').evaluateAll((bs) => bs.map((b) => {
      const pic = b.querySelector('.pic');
      return `${b.getAttribute('aria-label')} (shows ${pic?.querySelector('canvas') ? 'a drawn picture' : `"${pic?.textContent}"`}, with the word "${b.querySelector('.word')?.textContent}")`;
    }));
    const rack = await table.locator('.train-rack button:not([hidden])').evaluateAll((bs) => bs.map((b) => `${b.getAttribute('aria-label')}${b.textContent ? ` (shows "${b.textContent}")` : ''}`));
    return `Buttons along the top, left to right: ${bar.join(', ')}. Rack: ${rack.join(', ')}. ${squares}`;
  });
  await w.step('free-one', 'With no piece chosen by hand (the straight piece is in hand when free play opens), tapped one square in the middle of the table. Picture taken at once: the new piece shows a round arrow on its corner.', async () => {
    await button('grass 3 3').tap();
    return `The square now: ${(await cellNames()).filter((n) => !/^(grass|river|hill) /.test(n ?? '')).join(', ')}. Squares that show the turn mark: ${await table.locator('button.cell.turn').count()}.`;
  }, 300);
  await w.step('free-double', 'Double-tapped an empty square on the right of the table: two taps, one straight after the other.', async () => {
    const box = (await button('grass 6 3').boundingBox())!;
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const t0 = Date.now();
    await page.touchscreen.tap(at.x, at.y);
    const gap = Date.now() - t0;
    await page.touchscreen.tap(at.x, at.y);
    await expect(button('straight 6 3')).toBeVisible();
    // A lone straight piece is laid flat (turn 0). Turn 1 would mean the second tap turned it.
    return `The taps were ${gap} ms apart. The second tap turned the piece: ${(await button('straight 6 3').getAttribute('data-rot')) === '0' ? 'no' : 'yes'}.`;
  }, 300);
  await w.step('free-turn', 'A second later, with the round arrow still showing on it, tapped that piece again.', async () => {
    await page.waitForTimeout(700);
    const before = await button('straight 6 3').getAttribute('data-rot');
    await button('straight 6 3').tap();
    return `Turned: ${(await button('straight 6 3').getAttribute('data-rot')) === before ? 'no' : 'yes'}.`;
  }, 300);
  await w.step('free-mark-gone', 'Five seconds on: the round arrow has gone.', async () => {
    await page.waitForTimeout(4200);
    return `Squares that show the turn mark: ${await table.locator('button.cell.turn').count()}.`;
  }, 300);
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
  await w.step('free-whistle-full', 'Tapped the engine button (Go) with the table covered. Picture 2 s later.', async () => {
    await button('Go').tap();
    return `The train's ride, by square number (row by row from 0): ${await table.locator('.engine').getAttribute('data-path')}.`;
  }, 2000);
  await w.step('free-whistle-after', 'Six seconds on.', async () => {}, 6000);
  await w.step('rubber-three', 'Chose the sponge (the rubber) and tapped three laid pieces, one after another.', async () => {
    await button('rubber').tap();
    for (const col of [1, 2, 3]) await table.locator(`button.cell[aria-label$=" ${col} 1"]`).tap();
  }, 2500);
  await w.step('rubber-empty', 'With the rubber, tapped a square that is already empty.', () => table.locator('button.cell[aria-label$=" 1 1"]').tap());
  await w.step('rubber-row', 'With the rubber, cleared the whole of row 2, eight taps.', async () => {
    for (let col = 1; col <= 8; col++) await table.locator(`button.cell[aria-label$=" ${col} 2"]`).tap();
  }, 3000);
  await w.step('passenger', 'Tapped the teddy button (Friend) twice.', async () => {
    await button('Friend').tap();
    await page.waitForTimeout(600);
    await button('Friend').tap();
  });
  await w.step('whistle-again', 'Tapped the engine button again. Picture 2 s later.', async () => {
    await button('Go').tap();
    return `The train's ride: ${await table.locator('.engine').getAttribute('data-path')}.`;
  }, 2000);
  await w.step('whistle-hammer', 'Tapped the engine button three more times while the train was on its way.', async () => {
    for (let n = 0; n < 3; n++) await button('Go').tap();
  }, 1000);
  await w.step('whistle-again-after', 'Six seconds on.', async () => {}, 6000);
  await w.step('pieces-special', 'Laid one each of bridge, tunnel, chime, switch and cottage on empty squares of row 2.', async () => {
    const kinds = ['bridge', 'tunnel', 'chime', 'switch', 'cottage'];
    for (const [i, kind] of kinds.entries()) await lay(kind, (await cellNames()).find((n) => n?.endsWith(` ${i + 2} 2`)) ?? `grass ${i + 2} 2`);
  });
  await w.step('switch-tap', 'Chose the straight piece, then tapped the switch on the table.', async () => {
    await button('straight').tap();
    await table.locator('button.cell[aria-label^="switch "]').first().tap();
  });
  await w.step('repeat', 'Tapped the second button along the top (a speaker in free play; its name is "Again").', () => button('Again').tap(), 1500);
  await w.step('clear', 'Tapped the broom button (Clear). Picture 1.5 s later: the same button now shows an undo arrow.', () => button('Clear').tap(), 1500);
  await w.step('undo', 'Tapped that button (now named "Undo").', async () => {
    await button('Undo').tap();
    return `Pieces back on the table: ${(await cellNames()).filter((n) => !/^(grass|river|hill) /.test(n ?? '')).length}.`;
  }, 1000);
  await w.step('clear-again', 'Tapped the broom again and waited nine seconds: the undo arrow has gone.', async () => {
    await button('Clear').tap();
    await page.waitForTimeout(9000);
    return `The button's name now: ${await table.locator('header button').last().getAttribute('aria-label')}.`;
  }, 500);
  await w.step('whistle-empty', 'Tapped the engine button with nothing on the table.', () => button('Go').tap(), 1500);
  await w.step('whistle-empty-again', 'Tapped it twice more.', async () => {
    await button('Go').tap();
    await page.waitForTimeout(500);
    await button('Go').tap();
  }, 1500);
  await w.step('row-and-go', 'On the clean table, with the straight piece, tapped all eight squares of row 3 from the left edge, then tapped the engine button. Picture 2 s later.', async () => {
    await button('straight').tap();
    for (let col = 1; col <= 8; col++) await table.locator(`button.cell[aria-label$=" ${col} 3"]`).tap();
    await button('Go').tap();
    return `The train's ride: ${await table.locator('.engine').getAttribute('data-path')}.`;
  }, 2000);
  await w.step('row-and-go-after', 'Four seconds on.', async () => {}, 4000);
  await w.step('guided-again', 'Tapped the third button along the top (a clipboard in free play; its name is "Lessons").', () => button('Lessons').tap(), 2500);
  await w.step('free-again', 'Tapped the same button again (now it shows a piece of track; its name is "Build").', () => button('Build').tap(), 2500);
  await w.step('back', 'Tapped the arrow (Back): the table closes.', () => button('Back').tap(), 1500);
  await w.step('return', 'Laid nothing more. Opened the table again from the meadow sign.', async () => {
    await tapDesign(page, 200, 230);
    await expect(table).toBeVisible({ timeout: waitFor(15_000) });
    return `Opens on: ${(await button('Lessons').count()) ? 'the free table' : 'a lesson'}.`;
  }, 2000);
  w.done();
});
