import { expect, test, waitFor, type Page } from './test';
import { expectScene, openMap, recordSpeech, spoken, tapDesign, tapMapPlace } from './helpers';
import { answerCard } from './lantern-helpers';

/*
 * PANT-2831 (docs/plan/train-table.md): the Meadow Overlook train table opens from the sign at
 * the top left of Cloud Meadow. The loop lesson, the three-stop route with its switch, then a
 * free table that is kept for the child.
 */
test.use({ viewport: { width: 1024, height: 768 } });

/**
 * Counts the lines still being said (`recordSpeech` ends each after 0.3 s), so a test can wait for
 * quiet: a small action's line is only said when nothing else is being said. Call after recordSpeech.
 */
async function trackSpeech(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __talking: number };
    w.__talking = 0;
    const synth = window.speechSynthesis;
    const speak = synth.speak.bind(synth);
    synth.speak = (u: SpeechSynthesisUtterance) => {
      w.__talking++;
      const end = u.onend;
      u.onend = (e) => {
        w.__talking--;
        end?.call(u, e);
      };
      speak(u);
    };
  });
}
const quiet = (page: Page) => expect.poll(() => page.evaluate(() => (window as unknown as { __talking: number }).__talking), { timeout: waitFor(10_000) }).toBe(0);

async function openTable(page: Page) {
  const game = page.locator('#game');
  await expectScene(page, 'home');
  await openMap(page);
  await tapMapPlace(page, 'calm');
  await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(30_000) });
  await answerCard(page, 'go');
  await expectScene(page, 'world:calm');
  await expect(game).toHaveAttribute('data-place', 'cloud-meadow-sky');
  await tapDesign(page, 200, 230);
  const table = page.getByRole('dialog', { name: 'Meadow Overlook Train Table' });
  await expect(table).toBeVisible({ timeout: waitFor(15_000) });
  return table;
}

test('lay the loop, route the train through the switch, then build freely', async ({ page }) => {
  test.slow();
  await recordSpeech(page);
  await trackSpeech(page);
  await page.goto('./?look=lantern');
  const table = await openTable(page);
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-studio', 'train');
  const button = (name: string) => table.getByRole('button', { name, exact: true });
  const heard = async (words: string) => expect.poll(async () => (await spoken(page)).join(' '), { timeout: waitFor(15_000) }).toContain(words);
  await heard('straight piece');

  // The wrong piece only repeats the cue.
  await button('curve').tap();
  await button('grass 3 1').tap();
  await expect(button('grass 3 1')).toBeVisible();
  await expect(button('grass 3 1')).toHaveClass(/hint/);
  await button('straight').tap();
  await button('grass 3 1').tap();
  await expect(button('straight 3 1')).toBeVisible();
  await heard('turns right');
  await table.evaluate(el => {
    el.addEventListener('click', () => {
      // The hint also glows. Only the Help gesture moves the piece toward its gap.
      const animations = el.querySelector('[aria-label="curve"]')!.getAnimations();
      el.dataset.demo = String(animations.filter(({ effect }) =>
        effect instanceof KeyframeEffect && effect.getKeyframes().some(frame => 'translate' in frame)
      ).length);
    }, { once: true });
  });
  await button('Help').tap();
  await expect(table).toHaveAttribute('data-demo', '1');
  await button('curve').dragTo(button('grass 6 1'));
  await expect(button('curve 6 1')).toBeVisible();
  await heard('over the water');
  await button('bridge').tap();
  await button('river 4 3').tap();
  await heard('through the hill');
  await button('tunnel').tap();
  await button('hill 1 2').tap();
  await heard('loop is closed');

  // The route: Bakery to Reading Cabin, the switch, then Shell Shore.
  await heard('Reading Cabin');
  await expect(button('bakery 1 2')).toBeVisible();
  await button('straight').tap();
  await button('grass 2 2').tap();
  await button('straight').tap();
  await button('grass 3 2').tap();
  await heard('dead end');
  await button('switch 5 2').tap();
  await heard('turns to Shell Shore');
  await button('curve').tap();
  await button('grass 5 1').tap();
  await heard('no dead ends');
  await heard('Build your own railway');
  await expect(button('Lessons')).toBeVisible();

  // Free play: every control is a big target on the tablet, and no rainbow is left on it.
  expect(await table.locator('button:not([hidden])').evaluateAll(bs => bs.every(b => {
    const r = b.getBoundingClientRect();
    return r.width >= 88 && r.height >= 88 && r.bottom <= innerHeight && r.right <= innerWidth;
  }))).toBe(true);
  await expect(table).not.toContainText('🌈');
  expect(await table.locator('header button:not([hidden])').evaluateAll(bs => bs.map(b => b.querySelector('.word')!.textContent)))
    .toEqual(['Back', 'Again', 'Lessons', 'Help', 'Go', 'Friend', 'Clear']);
  await button('chime').tap();
  await button('grass 2 2').tap();
  await expect(button('chime 2 2')).toBeVisible();
  // The teddy's and the engine's lines are each said once, and neither cuts the other.
  await quiet(page);
  await button('Friend').tap();
  await heard('A friend is riding');
  await quiet(page);
  await button('Go').tap();
  await heard('Here comes the train');
  await expect(table.locator('.engine')).toContainText('🧸');
  await button('Back').tap();
  await expect(table).toBeHidden();
  await expect(game).toHaveAttribute('data-studio', 'none');
  await expect(game).toHaveAttribute('data-muted', '0');

  // The table is kept for this child.
  await page.reload();
  const again = await openTable(page);
  await expect(again.getByRole('button', { name: 'chime 2 2', exact: true })).toBeVisible();
});

test('the free table: every square can be reached, a row of track carries the train, the rubber is quiet', async ({ page }) => {
  test.slow();
  await recordSpeech(page);
  await trackSpeech(page);
  await page.goto('./?look=lantern');
  const table = await openTable(page);
  const button = (name: string) => table.getByRole('button', { name, exact: true });
  const heard = async (words: string) => expect.poll(async () => (await spoken(page)).join(' '), { timeout: waitFor(15_000) }).toContain(words);
  const cell = (col: number, row: number) => table.locator(`button.cell[aria-label$=" ${col} ${row}"]`);
  const names = () => table.locator('button.cell').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label')!));
  const pieces = async () => (await names()).filter(n => !/^(grass|river|hill) /.test(n));
  const middle = async (col: number, row: number) => {
    const r = (await cell(col, row).boundingBox())!;
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  };
  /**
   * Sweep the table, and wait out the moment in which a second tap on the broom is ignored. For 8 s
   * after a sweep the button is Undo, whatever is laid meanwhile: the tap waits until it is Clear again.
   */
  const sweep = async () => {
    await button('Clear').tap();
    await expect.poll(pieces).toEqual([]);
    await page.waitForTimeout(700);
  };
  // The lessons are not finished: the piece of track on the mode button leads to the free table.
  await heard('straight piece');
  await button('Build').tap();
  await heard('Build your own railway');
  await expect(button('straight')).toHaveAttribute('aria-pressed', 'true');

  // On a short tablet (600 to about 750 px high) the squares are under 88 px until the redo lays the
  // table out again (docs/decisions.md): there every square must still be reached, and not shrink further.
  for (const size of [{ width: 1180, height: 820, least: 88 }, { width: 1024, height: 768, least: 88 }, { width: 960, height: 600, least: 59 }]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    const squares = await table.evaluate(el => {
      const rack = el.querySelector('.train-rack')!.getBoundingClientRect();
      return [...el.querySelectorAll('button.cell')].map(b => {
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return { name: b.getAttribute('aria-label'), w: r.width, h: r.height, reached: hit?.closest('button') === b, aboveRack: r.bottom <= rack.top };
      });
    });
    expect(squares).toHaveLength(40);
    expect(squares.filter(c => !c.reached || !c.aboveRack), `squares under the rack or out of reach at ${size.width} by ${size.height}`).toEqual([]);
    const smallest = Math.min(...squares.map(c => Math.min(c.w, c.h)));
    console.log(`train table at ${size.width} by ${size.height}: squares ${squares[0].w.toFixed(1)} by ${squares[0].h.toFixed(1)} CSS px`);
    expect(smallest).toBeGreaterThanOrEqual(size.least);
    // The rack's pieces are capped at 88 px, so the squares get the room.
    expect(await table.locator('.train-rack button').evaluateAll(bs => bs.map(b => b.getBoundingClientRect().height))).toEqual(Array(8).fill(88));
    // A real tap at the middle of each of the forty squares lays a piece on that square.
    // The first tap needs no piece chosen: the straight piece is in hand.
    for (let row = 1; row <= 5; row++) {
      for (let col = 1; col <= 8; col++) {
        const at = await middle(col, row);
        await page.touchscreen.tap(at.x, at.y);
      }
    }
    await expect.poll(pieces).toHaveLength(40);
    await sweep();
  }

  // A row of eight straight pieces tapped from the edge, then Go: the train rides along all eight.
  for (let col = 1; col <= 8; col++) await cell(col, 3).tap();
  await expect.poll(pieces).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map(col => `straight ${col} 3`));
  await quiet(page);
  const engine = table.locator('.engine');
  const last = (await cell(8, 3).boundingBox())!;
  // The press and the look at the engine's slide happen in one go, so a slow machine cannot miss the ride.
  const slide = await button('Go').evaluate((go: HTMLElement) => {
    go.click();
    const effect = document.querySelector('.train .engine')!.getAnimations()[0]?.effect as KeyframeEffect | undefined;
    return effect?.getKeyframes().map(k => `${k.left} ${k.top}`);
  });
  // One stop for each of the eight squares, left to right along row 3 (the middle row of five).
  expect(slide).toEqual([6.25, 18.75, 31.25, 43.75, 56.25, 68.75, 81.25, 93.75].map(x => `${x}% 50%`));
  await expect(engine).toHaveAttribute('data-path', '16 17 18 19 20 21 22 23');
  const engineX = async () => {
    const r = (await engine.boundingBox())!;
    return r.x + r.width / 2;
  };
  // It comes to rest on the last square.
  await expect.poll(engineX, { timeout: waitFor(15_000) }).toBeGreaterThan(last.x);
  expect(await engineX()).toBeLessThan(last.x + last.width);
  await heard('Here comes the train');
  await heard('The train stopped where the track ends');
  await quiet(page);

  // Rubbing out eight pieces says nothing at all.
  const said = (await spoken(page)).length;
  await button('rubber').tap();
  for (let col = 1; col <= 8; col++) await cell(col, 3).tap();
  await expect.poll(pieces).toEqual([]);
  await page.waitForTimeout(600);
  expect(await spoken(page)).toHaveLength(said);

  // A press is a finger that stays down: a mouse held for 0.4 s on a square lays the piece.
  await button('curve').tap();
  const held = await middle(2, 2);
  await page.mouse.move(held.x, held.y);
  await page.mouse.down();
  await page.waitForTimeout(400);
  await page.mouse.up();
  await expect(cell(2, 2)).toHaveAttribute('aria-label', 'curve 2 2');
  // And a finger held for 0.4 s.
  const finger = await middle(6, 4);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] });
  await page.waitForTimeout(400);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await expect(cell(6, 4)).toHaveAttribute('aria-label', 'curve 6 4');
  // The piece just laid shows its turn mark; a tap on it (after the double-tap moment) turns it.
  await expect(cell(6, 4)).toHaveClass(/turn/);
  const turned = await cell(6, 4).getAttribute('data-rot');
  await page.waitForTimeout(700);
  await cell(6, 4).tap();
  await expect(cell(6, 4)).not.toHaveAttribute('data-rot', turned!);
  await expect(cell(6, 4)).toHaveAttribute('aria-label', 'curve 6 4');
  await expect(cell(6, 4)).toHaveClass(/turn/);

  // A double tap does not undo the game's own fit: two clicks in the same instant lay the piece and leave it.
  await button('straight').tap();
  await cell(7, 1).evaluate((b: HTMLElement) => { b.click(); b.click(); });
  await expect(cell(7, 1)).toHaveAttribute('aria-label', 'straight 7 1');
  await expect(cell(7, 1)).toHaveAttribute('data-rot', '0');

  // Clear can be taken back, and a tap on the clean table (the likeliest next move) does not end the offer:
  // the piece it laid where the curve was makes way for the curve.
  const before = await pieces();
  expect(before).toContain('curve 2 2');
  await button('Clear').tap();
  await expect.poll(pieces).toEqual([]);
  await page.waitForTimeout(700);
  await cell(2, 2).tap();
  await expect.poll(pieces).toEqual(['straight 2 2']);
  await button('Undo').tap();
  await expect.poll(pieces).toEqual(before);
  await expect(button('Clear')).toBeVisible();

  // A phone in landscape is not laid out for yet (the table still spills under the rack there),
  // but it must not get worse: the squares keep their size and the table does not shrink away.
  await page.setViewportSize({ width: 844, height: 390 });
  const phone = await table.locator('button.cell').evaluateAll(bs => bs.map(b => {
    const r = b.getBoundingClientRect();
    return { w: r.width, reached: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') === b };
  }));
  expect(phone[0].w).toBeGreaterThanOrEqual(88);
  expect(phone.filter(c => c.reached).length).toBeGreaterThanOrEqual(16);
});
