import { expect, test } from './test';
import { DESIGN, expectScene, mapSpot, openMap, passGate, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, tapSpot } from './helpers';
import { HOME_PLAYS, toScreen, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { answerCard, gameOnScreen, mapSettled, openHomeGame, signOnScreen, tapSign } from './lantern-helpers';
import { readFileSync } from 'node:fs';
import { paintedPlace } from '../../src/core/lantern/places';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { writeToEnd } from './trace';

test.describe('the lantern look (behind ?look=lantern)', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'speechSynthesis', { value: { speak() {}, cancel() {} }, configurable: true });
    });
  });

  test('the classic look is still what opens, and the switch is remembered on the device', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'hub');

    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await expect(page.locator('#game')).toHaveAttribute('data-look', 'lantern');
    await page.goto('./');
    await expectScene(page, 'home');

    await page.goto('./?look=classic');
    await expectScene(page, 'hub');
    await page.goto('./');
    await expectScene(page, 'hub');
  });

  test('tap a sign: the guide walks there and asks; stay keeps you home, go takes you in, home brings you back', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const start = await page.locator('#game').getAttribute('data-guide-at');

    await tapSign(page, 'letters');
    expect(await page.locator('#game').getAttribute('data-guide-at')).not.toBe(start); // it walked
    await answerCard(page, 'stay');
    await expectScene(page, 'home');

    await tapSign(page, 'letters');
    await answerCard(page, 'go');
    await expectScene(page, 'world:letters');
    expect(errors).toEqual([]); // leaving home must not break the frame it happens in

    await page.waitForTimeout(600); // the place fades in
    await tapSpot(page, SPOTS.homeDoor);
    await expect(page.locator('#game')).toHaveAttribute('data-scene', 'home', { timeout: 30_000 });
    await expect(page.locator('#game')).toHaveAttribute('data-card', 'none');
    expect(errors).toEqual([]);
  });

  test('a far place: the map button walks the guide there, and the card still works after the map has scrolled', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    expect(await signOnScreen(page, 'shore')).toBeNull(); // too far east to see from the plaza

    await openMap(page);
    // In this look the map shows each place's signpost picture, the same symbol as on the home map.
    await expect(page.locator('#game')).toHaveAttribute('data-map-pictures', 'signs');
    await tapSpot(page, mapSpot('shore'));
    await expect(page.locator('#game')).toHaveAttribute('data-card', 'shore', { timeout: 30_000 });
    expect(Number(await page.locator('#game').getAttribute('data-cam-x'))).toBeGreaterThan(0);
    // Stay must mean stay wherever the camera is (the buttons once drifted with the map).
    await answerCard(page, 'stay');
    await expectScene(page, 'home');

    await tapSign(page, 'shore');
    await answerCard(page, 'go');
    await expectScene(page, 'world:shore');
  });

  test('the guide turns its body the way it walks, part way back when it stops, and never flips over', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await mapSettled(page);
    const game = page.locator('#game');
    const yaw = async () => Number(await game.getAttribute('data-guide-yaw'));
    const onScreen = async () => {
      const [x, y] = ((await game.getAttribute('data-guide-at')) ?? '').split(',').map(Number);
      return { x: x! - Number(await game.getAttribute('data-cam-x')), y: y! - Number(await game.getAttribute('data-cam-y')) };
    };
    // Standing, it half looks at the child.
    expect(Math.abs(await yaw())).toBe(0.5);
    const seen = new Set<number>();
    const watch = async (until: (v: number) => boolean) => {
      for (let i = 0; i < 80; i++) {
        const v = await yaw();
        seen.add(v);
        if (until(v)) return;
        await page.waitForTimeout(25);
      }
      throw new Error(`the guide never turned that far (saw ${[...seen].join(' ')})`);
    };
    const start = await onScreen();
    await tapDesign(page, start.x + 330, start.y + 10);
    await watch((v) => v >= 0.9);
    const mid = await onScreen();
    await tapDesign(page, mid.x - 420, mid.y);
    await watch((v) => v <= -0.9);
    // It passed through facing the child on the way round: the yaw went through the middle values, it did not jump.
    expect([...seen].some((v) => Math.abs(v) < 0.5)).toBe(true);
    // When it stops it eases part way back.
    await expect.poll(async () => Math.abs(await yaw()), { timeout: 15_000 }).toBe(0.5);
  });

  test('pick the guide up and carry it down the map: it comes along, lands, and walks back to a trail', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await mapSettled(page);
    const game = page.locator('#game');
    const at = async (): Promise<{ x: number; y: number }> => {
      const [x, y] = ((await game.getAttribute('data-guide-at')) ?? '').split(',').map(Number);
      return { x: x!, y: y! };
    };
    const start = await at();
    const camX = Number(await game.getAttribute('data-cam-x'));
    const camY = Number(await game.getAttribute('data-cam-y'));
    // Design px to page px (the canvas is letterboxed in the window).
    const box = (await page.locator('#game canvas').boundingBox())!;
    const k = box.width / DESIGN.width;
    const toPage = (x: number, y: number): [number, number] => [box.x + x * k, box.y + y * k];

    // Hold the guide by its middle and carry it straight down the screen.
    const hold = { x: start.x - camX, y: start.y - camY - 70 };
    await page.mouse.move(...toPage(hold.x, hold.y));
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) {
      await page.mouse.move(...toPage(hold.x, hold.y + i * 16));
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(500);
    const carried = await at();
    expect(carried.y).toBeGreaterThan(start.y + 80); // it came down with the finger; it used to stop at its ground line
    await page.mouse.up();

    // It lands, then strolls back to a trail junction by itself, and the map still works.
    const junctions = Object.values(TRAIL_NODES).map(toScreen);
    const offTrail = async (): Promise<number> => {
      const g = await at();
      return Math.round(Math.min(...junctions.map((n) => Math.hypot(n.x - g.x, n.y - g.y))));
    };
    await expect.poll(offTrail, { timeout: 20_000 }).toBeLessThanOrEqual(14); // a walk counts as arrived within 14 px
    await mapSettled(page);
    await tapSign(page, 'letters');
    await answerCard(page, 'stay');
    await expectScene(page, 'home');
  });

  test('a path that is not open yet says so and stays home', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    // Walk north first so the canyon sign comes into view.
    await openMap(page);
    await tapSpot(page, mapSpot('hanukkah'));
    await expect(page.locator('#game')).toHaveAttribute('data-card', 'hanukkah', { timeout: 30_000 });
    await answerCard(page, 'stay');
    await mapSettled(page);
    const canyon = await signOnScreen(page, 'canyon');
    expect(canyon).not.toBeNull();
    await tapDesign(page, canyon!.x, canyon!.y);
    await page.waitForTimeout(6000);
    await expect(page.locator('#game')).toHaveAttribute('data-card', 'none');
    await expectScene(page, 'home');
  });

  test('Big Letters is a place: each game is a thing in the cabin, the star lands on it, and the archway and the door lead on and home', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const game = page.locator('#game');
    const place = paintedPlace('writing', 'main')!;
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await openMap(page);
    await tapSpot(page, mapSpot('writing'));
    await expect(game).toHaveAttribute('data-card', 'writing', { timeout: 30_000 });
    await answerCard(page, 'go');
    await expectScene(page, 'world:writing');
    await expect(game).toHaveAttribute('data-place', 'big-letters-cabin');
    await page.waitForTimeout(600); // the place fades in

    // Open floor: the guide walks there.
    const start = await game.getAttribute('data-guide-at');
    await tapDesign(page, 900, 740);
    await expect.poll(async () => game.getAttribute('data-guide-at'), { timeout: 15_000 }).toBe('900,740');
    expect(start).not.toBe('900,740');

    // The ladybug on the sill is the warm-up game: the guide walks over and it opens, with its name on it.
    const bug = place.spots['warm-up-lines']!;
    await tapDesign(page, bug.x, bug.y);
    await expect(game).toHaveAttribute('data-activity', 'warm-up-lines:play', { timeout: 30_000 });
    await expect(game).toHaveAttribute('data-game', 'warm-up-lines');
    await expect(game).toHaveAttribute('data-guide-at', `${bug.standAt.x},${bug.standAt.y}`);
    await writeToEnd(page, 'warm-up-lines');
    await expect(game).toHaveAttribute('data-earned', 'warm-up-lines', { timeout: 30_000 });

    // Every other thing in the room opens its own game.
    for (const [id, at] of Object.entries(place.spots)) {
      if (id === 'warm-up-lines') continue;
      await tapDesign(page, at.x, at.y);
      await expect(game, id).toHaveAttribute('data-activity', `${id}:play`, { timeout: 30_000 });
      await page.waitForTimeout(400);
      await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
      await expect(game, id).toHaveAttribute('data-activity', 'none');
    }
    await expect(game).toHaveAttribute('data-earned', 'warm-up-lines'); // closing early gave no star

    // The shy critter peeks up from under the floor: tap it and it is found.
    const [cx, cy] = ((await game.getAttribute('data-critter-at')) ?? '').split(',').map(Number);
    await tapDesign(page, cx!, cy! - 20);
    await expect(game).toHaveAttribute('data-critter', 'none', { timeout: 30_000 });

    // The archway leads on to the next zone (still the flat view), and its arrow leads back to the cabin.
    await tapDesign(page, place.wayOn!.x, place.wayOn!.y);
    await expectScene(page, 'world:writing:little-letters');
    await expect(game).toHaveAttribute('data-place', 'none');
    await page.waitForTimeout(600);
    await tapDesign(page, 70, 760); // the back arrow sign
    await expectScene(page, 'world:writing');
    await expect(game).toHaveAttribute('data-place', 'big-letters-cabin');
    await expect(game).toHaveAttribute('data-earned', 'warm-up-lines'); // the star is still on the ladybug
    await page.waitForTimeout(600);

    // The door is the way home.
    await tapDesign(page, place.wayBack.x, place.wayBack.y);
    await expect(game).toHaveAttribute('data-scene', 'home', { timeout: 30_000 });
    expect(errors).toEqual([]);
  });

  /*
   * PANT-1835: a small place is played on the map itself. Maker Barn's three
   * games stand beside its signpost; there is no "go in?" card and no flat
   * screen between the child and a game.
   */
  const lanternLine = (id: string): string => (JSON.parse(readFileSync('content/lines/lantern.json', 'utf8')).lines as Record<string, { text: string }>)[id]!.text;
  const makerAt = toScreen(TRAIL_NODES.maker);
  const atMaker = async (page: import('@playwright/test').Page): Promise<void> => {
    await expect(page.locator('#game')).toHaveAttribute('data-guide-at', `${Math.round(makerAt.x)},${Math.round(makerAt.y)}`, { timeout: 30_000 });
  };

  test('a small place is played on the map: no card at its sign, a game opens over the map, and its star lands on the sign', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await recordSpeech(page); // no fixed clock here: Phaser's tweens run on Date.now, and the card fades in with one
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const games = ((await game.getAttribute('data-home-games')) ?? '').split(' ').map((g) => g.split(':')[0]);
    expect(games).toEqual(['maker/build-house', 'maker/my-room', 'maker/pattern-quilt']);
    await expect(game).toHaveAttribute('data-home-earned', '');

    // The map button walks the guide to the Making signpost; it says the games are right here and asks nothing.
    await openMap(page);
    await tapSpot(page, mapSpot('maker'));
    await atMaker(page);
    await page.waitForTimeout(400);
    await expect(game).toHaveAttribute('data-card', 'none');
    await expectScene(page, 'home');
    expect(await spoken(page)).toContain(lanternLine('here.maker'));
    // All three signs are on screen from where the guide stands.
    await mapSettled(page);
    for (const id of games) expect(await gameOnScreen(page, id!), id).not.toBeNull();

    // A game opens over the map: still the home scene, no flat screen. Closing early gives no star.
    await openHomeGame(page, 'maker/my-room', 'my-room');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-home-game', 'maker/my-room');
    await expect(game).toHaveAttribute('data-mode', 'easy');
    await page.waitForTimeout(500);
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await expect(game).toHaveAttribute('data-home-game', 'none');
    await page.waitForTimeout(500);
    await expect(game).toHaveAttribute('data-stars', '0');
    await expect(game).toHaveAttribute('data-home-earned', '');

    // Played to the end: the star is earned on the map and saved under the same place and game as before.
    await openHomeGame(page, 'maker/my-room', 'my-room');
    await playToEnd(page, 'my-room');
    await expect(game).toHaveAttribute('data-stars', '1', { timeout: 8_000 });
    await expect(game).toHaveAttribute('data-home-earned', 'maker/my-room');
    await expectScene(page, 'home');
    const me = (await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'))).children[0];
    expect(me.done).toContain('maker/my-room');
    expect(me.skills['maker/my-room'].rounds.length).toBeGreaterThan(0);
    expect(errors).toEqual([]);

    // The earned star is still on the sign after a fresh start, and the map can be walked again.
    await page.goto('./');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-home-earned', 'maker/my-room');
    await tapSign(page, 'numbers');
    await answerCard(page, 'stay');
    expect(errors).toEqual([]);
  });

  test('from inside another place, the picture map brings the child home beside the small place, never to a flat screen', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await tapSign(page, 'letters');
    await answerCard(page, 'go');
    await expectScene(page, 'world:letters');
    await page.waitForTimeout(600);

    await openMap(page);
    await tapSpot(page, mapSpot('maker'));
    await expect(page.locator('#game')).toHaveAttribute('data-scene', 'home', { timeout: 30_000 });
    await atMaker(page);
    await mapSettled(page);
    expect(await gameOnScreen(page, 'maker/build-house')).not.toBeNull();
    await openHomeGame(page, 'maker/build-house', 'build-house');
    await expectScene(page, 'home');
  });

  test('the picture map works while a game is open over the home map: the game is put away and the guide walks on', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await openMap(page);
    await tapSpot(page, mapSpot('maker'));
    await atMaker(page);
    await openHomeGame(page, 'maker/build-house', 'build-house');

    await openMap(page);
    await tapSpot(page, mapSpot('letters'));
    await expect(game).toHaveAttribute('data-activity', 'none');
    await expect(game).toHaveAttribute('data-home-game', 'none');
    await expect(game).toHaveAttribute('data-card', 'letters', { timeout: 40_000 }); // the whole map away
    await expectScene(page, 'home');
    await answerCard(page, 'stay');
    await expect(game).toHaveAttribute('data-stars', '0');
  });

  test('a game never opens underneath the picture map: its name cut off by the map button waits for the map to close', async ({ page }) => {
    await recordSpeech(page, { hold: true }); // a spoken line lasts until the test ends it, so the name is still being said
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await openMap(page);
    await tapSpot(page, mapSpot('maker'));
    await atMaker(page);
    await mapSettled(page);

    const at = (await gameOnScreen(page, 'maker/build-house'))!;
    await tapDesign(page, at.x, at.y);
    const stand = toScreen(HOME_PLAYS[0]!.games[0]!.stand);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(stand.x)},${Math.round(stand.y)}`, { timeout: 20_000 });
    // The guide has arrived and the name is still being said: the map button cuts it off.
    await tapSpot(page, SPOTS.map);
    await expect(game).toHaveAttribute('data-map', '1');
    await page.waitForTimeout(800);
    await expect(game).not.toHaveAttribute('data-activity', 'build-house:play');
    await expect(game).toHaveAttribute('data-home-game', 'none');

    // Nothing else was picked, so the game the child asked for opens once the map is closed.
    await tapSpot(page, SPOTS.mapClose);
    await expect(game).toHaveAttribute('data-map', '0');
    await expect(game).toHaveAttribute('data-activity', 'build-house:play', { timeout: 15_000 });
    await expect(game).toHaveAttribute('data-home-game', 'maker/build-house');
  });

  test('the small place keeps its shy critter: it peeks out on the map and a tap puts it in the parade', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const mark = (await game.getAttribute('data-home-critter')) ?? '';
    expect(mark).toMatch(/^critter-maker-\S+:\d+,\d+$/);
    const [id, where] = mark.split(':');
    await openMap(page);
    await tapSpot(page, mapSpot('maker'));
    await atMaker(page);
    await mapSettled(page);
    const [wx, wy] = where!.split(',').map(Number);
    const x = wx! - Number(await game.getAttribute('data-cam-x'));
    const y = wy! - Number(await game.getAttribute('data-cam-y'));
    expect(x).toBeGreaterThan(60);
    expect(x).toBeLessThan(1120);
    expect(y).toBeGreaterThan(140);
    expect(y).toBeLessThan(780);

    await tapDesign(page, x, y);
    await expect(game).toHaveAttribute('data-home-critter', 'none', { timeout: 30_000 });
    const me = (await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'))).children[0];
    expect(me.finds).toContain(id);
    // Found is found: it does not come back on the next visit.
    await page.goto('./');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-home-critter', 'none');
  });

  test('the guide is where the child left it: a fresh start opens the map where the guide last rested (PANT-1901)', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const homeAt = () => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children[0].homeAt as string | undefined);
    const plaza = toScreen(TRAIL_NODES.plaza);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(plaza.x)},${Math.round(plaza.y)}`);

    // Walk to the far east and stay: where the guide comes to rest is saved on the device.
    await openMap(page);
    await tapSpot(page, mapSpot('shore'));
    await expect(game).toHaveAttribute('data-card', 'shore', { timeout: 30_000 });
    await answerCard(page, 'stay');
    await expect.poll(homeAt, { timeout: 10_000 }).toBe('shore');

    // A fresh start: the guide is by the shore sign and the camera is already on it (no walk from the plaza).
    await page.goto('./');
    await expectScene(page, 'home');
    const shore = toScreen(TRAIL_NODES.shore);
    const atShore = `${Math.round(shore.x)},${Math.round(shore.y)}`;
    // Within a second and a half: a walk from the plaza would take more than three.
    await expect(game).toHaveAttribute('data-guide-at', atShore, { timeout: 1_500 });
    await mapSettled(page);
    expect(await signOnScreen(page, 'shore')).not.toBeNull();
    expect(Number(await game.getAttribute('data-cam-x'))).toBeGreaterThan(900); // the map's east end (the plaza is near 590)

    // Out of a place, the guide is by that place, and that is the new saved spot, even for a
    // place the guide never stood by on the map (reached here with the picture map from inside another).
    await openMap(page);
    await tapSpot(page, mapSpot('letters'));
    await expect(game).toHaveAttribute('data-card', 'letters', { timeout: 40_000 });
    await answerCard(page, 'go');
    await expectScene(page, 'world:letters');
    await page.waitForTimeout(600);
    await openMap(page);
    await tapSpot(page, mapSpot('numbers'));
    await expectScene(page, 'world:numbers');
    await page.waitForTimeout(600);
    await tapSpot(page, SPOTS.homeDoor);
    await expect(game).toHaveAttribute('data-scene', 'home', { timeout: 30_000 });
    const numbers = toScreen(TRAIL_NODES.numbers);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(numbers.x)},${Math.round(numbers.y)}`);
    expect(await homeAt()).toBe('numbers');

    // Walk on and rest somewhere else. A change in the grown-up area redraws the map: the guide is
    // still where this child left it, not back by the place it last came out of.
    await openMap(page);
    await tapSpot(page, mapSpot('shore'));
    await expect(game).toHaveAttribute('data-card', 'shore', { timeout: 40_000 });
    await answerCard(page, 'stay');
    await expect.poll(homeAt, { timeout: 10_000 }).toBe('shore');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-mode="hard"]').click();
    await page.getByRole('button', { name: 'Back to play' }).click();
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-guide-at', atShore);
    await page.waitForTimeout(1_000);
    expect(await homeAt()).toBe('shore');

    // "Reset progress" forgets the spot: the guide is back on the plaza and nothing is saved.
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.getByRole('button', { name: 'Reset progress' }).click();
    await page.getByRole('button', { name: /Tap again/ }).click();
    await page.getByRole('button', { name: 'Back to play' }).click();
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(plaza.x)},${Math.round(plaza.y)}`);
    await page.waitForTimeout(1_000);
    expect(await homeAt()).toBeUndefined();
  });

  test('world tiles load as the guide walks east with no scene change or card, a reload opens on the coast tile, and far tiles are let go on the walk back', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-world-tile', 'home');
    // The village and the eight tiles round it come with the scene, and nothing farther.
    const round = ['c-1r-1', 'c-1r0', 'c-1r1', 'c0r-1', 'c0r1', 'c1r-1', 'c1r0', 'c1r1', 'home'].join(' ');
    await expect(game).toHaveAttribute('data-world-tiles', round, { timeout: 15_000 });

    // Walk to the shore sign and stay.
    await openMap(page);
    await tapSpot(page, mapSpot('shore'));
    await expect(game).toHaveAttribute('data-card', 'shore', { timeout: 30_000 });
    await answerCard(page, 'stay');
    await mapSettled(page);

    // Tap the snow on the east tile to cross onto coastGate, then walk on to coast.
    const gate = toScreen(TRAIL_NODES.coastGate);
    const camX1 = Number(await game.getAttribute('data-cam-x'));
    const camY1 = Number(await game.getAttribute('data-cam-y'));
    await tapDesign(page, Math.round(gate.x - camX1), Math.round(gate.y - camY1));
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(gate.x)},${Math.round(gate.y)}`, { timeout: 20_000 });
    await mapSettled(page);

    // The trail runs on to the sand in two short walks (each junction is on screen from the one before).
    const coast = toScreen(TRAIL_NODES.coast);
    for (const stop of [toScreen(TRAIL_NODES.beachPath), coast]) {
      const camX = Number(await game.getAttribute('data-cam-x'));
      const camY = Number(await game.getAttribute('data-cam-y'));
      await tapDesign(page, Math.round(stop.x - camX), Math.round(stop.y - camY));
      await expect(game).toHaveAttribute('data-guide-at', `${Math.round(stop.x)},${Math.round(stop.y)}`, { timeout: 20_000 });
      await mapSettled(page);
    }

    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-card', 'none');
    await expect(game).toHaveAttribute('data-world-tile', 'c1r0');
    // The window has moved one tile east: the column beyond the coast is in, and the village's own ring is still held.
    await expect(game).toHaveAttribute('data-world-tiles', /c2r-1 c2r0 c2r1/, { timeout: 15_000 });
    await expect(game).toHaveAttribute('data-world-tiles', /c-1r0/);

    // Wait for the resting junction to save, then reload: the guide is still on the east tile.
    const homeAt = () => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children[0].homeAt as string | undefined);
    await expect.poll(homeAt, { timeout: 10_000 }).toBe('coast');

    await page.goto('./');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(coast.x)},${Math.round(coast.y)}`, { timeout: 1_500 });
    await expect(game).toHaveAttribute('data-world-tile', 'c1r0');
    await expect(game).toHaveAttribute('data-world-tiles', /c1r0 .*c2r0/, { timeout: 15_000 });

    // A long walk west (the picture map sends the guide to Cloud sign): the far column by the sea is let go on the way.
    await openMap(page);
    await tapSpot(page, mapSpot('calm'));
    await expect(game).toHaveAttribute('data-card', 'calm', { timeout: 60_000 });
    await answerCard(page, 'stay');
    await expect(game).toHaveAttribute('data-world-tile', 'home');
    await expect(game).not.toHaveAttribute('data-world-tiles', /c2r0/);
    await expect(game).toHaveAttribute('data-world-tiles', /c-1r0 .*home/);
    expect(errors).toEqual([]);
  });
});
