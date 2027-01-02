import { expect, test, waitFor } from './test';
import { answerGameCard, DESIGN, expectScene, openSign, mapSpot, openMap, passGate, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, tapMapPlace, tapSpot, toMyStickers } from './helpers';
import * as homeMap from '../../src/core/lantern/homeMap';
import { gameNode, HOME_MAP, HOME_PLAYS, HOME_SPOTS, nearestTrailPoint, toScreen, TRAIL_EDGES, TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { answerCard, expectGuideAtOrBeside, gameOnScreen, mapSettled, openHomeGame, signOnScreen, tapSign, walkTrail } from './lantern-helpers';
import { packArrives, sharpShown, watchSharp } from './pack-helpers';
import { readFileSync } from 'node:fs';
import { paintedPlace } from '../../src/core/lantern/places';
import { friendsAtHome, nearFriend } from '../../src/core/lantern/friends';
import { SLED, WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { WORLD_TREASURES } from '../../src/core/lantern/worldTreasures';
import { ACTIVITY_BAR, BOOK, WALKER_SWITCH, walkerTraySpot } from '../../src/core/layout';
import { writeToEnd } from './trace';
import { walkChoices } from '../../src/core/lantern/walker';
import { FIRST_FRIEND_ID } from '../../src/core/lantern/cast';

test.describe('which look opens', () => {
  test.use({ pinLook: null });

  test('every device opens in the painted look: ?look=classic shows the flat screens for one launch and is not remembered, and a device an earlier build left in the flat look comes back', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'home');
    await expect(page.locator('#game')).toHaveAttribute('data-look', 'lantern');

    await page.goto('./?look=classic');
    await expectScene(page, 'hub');
    await page.goto('./');
    await expectScene(page, 'home');
    await expect(page.locator('#game')).toHaveAttribute('data-look', 'lantern');

    // What an earlier build saved when a device opened ?look=classic.
    await page.evaluate(() => localStorage.setItem('kla.look.v1', 'classic'));
    await page.goto('./');
    await expectScene(page, 'home');
    await expect(page.locator('#game')).toHaveAttribute('data-look', 'lantern');
    expect(await page.evaluate(() => localStorage.getItem('kla.look.v1'))).toBeNull();
  });
});

test.describe('map tiles in two sizes', () => {
  test.use({ pinLook: null });

  test('once the large pictures are on the device they replace the small ones, never more than four; small on request; a large one that is lost leaves the small one', async ({ page, context }) => {
    test.setTimeout(waitFor(180_000));
    const game = page.locator('#game');
    await page.clock.install();
    await page.goto('./?look=lantern&tiles=large&swoop=0');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-tiles', 'large');
    await packArrives(page); // ow-07: they are not in the install
    await page.goto('./?look=lantern&tiles=large&swoop=0');
    await expectScene(page, 'home');
    // the village tile is in view: its large picture is drawn
    await expect.poll(() => sharpShown(page), { timeout: waitFor(30_000) }).toContain('home');
    // and while the rest are drawn there are never more than four
    for (let i = 0; i < 12; i++) {
      const n = (await sharpShown(page)).length;
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(4);
      await page.waitForTimeout(250);
    }

    await page.goto('./?look=lantern&tiles=small&swoop=0');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-tiles', 'small');
    await page.clock.runFor(1500);
    expect(await sharpShown(page)).toEqual([]);

    // Gone from the device (the browser cleared them): the map is whole, small, and the server is not asked.
    await page.evaluate(() => caches.delete('kla-v2-packs'));
    const asked = watchSharp(context);
    await page.goto('./?look=lantern&tiles=large&swoop=0');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-tiles', 'large');
    await page.clock.runFor(1500);
    expect(await sharpShown(page)).toEqual([]);
    expect(asked.filter((a) => !a.worker)).toEqual([]);
    expect((await game.getAttribute('data-world-tiles')) ?? '').toContain('home');
  });
});

test.describe('the lantern look', () => {
  // These specs reload and reopen the bare address, as a child's device does: no pin, so it is the painted look.
  test.use({ pinLook: null });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'speechSynthesis', { value: { speak() {}, cancel() {} }, configurable: true });
    });
  });

  test('tap a sign: the guide walks there and asks; stay keeps you home, go takes you in, home brings you back', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const start = await page.locator('#game').getAttribute('data-guide-at');

    await tapSign(page, 'hanukkah');
    expect(await page.locator('#game').getAttribute('data-guide-at')).not.toBe(start); // it walked
    await answerCard(page, 'stay');
    await expectScene(page, 'home');

    await tapSign(page, 'hanukkah');
    await answerCard(page, 'go');
    await expectScene(page, 'world:hanukkah');
    expect(errors).toEqual([]); // leaving home must not break the frame it happens in

    await page.waitForTimeout(600); // the place fades in
    await tapSpot(page, SPOTS.homeDoor);
    await expect(page.locator('#game')).toHaveAttribute('data-scene', 'home', { timeout: waitFor(30_000) });
    await expect(page.locator('#game')).toHaveAttribute('data-card', 'none');
    expect(errors).toEqual([]);
  });

  test('the Writing board opens again after leaving the cabin and after reloading the saved junction', async ({ page }) => {
    await page.goto('./');
    await expectScene(page, 'home');
    await openMap(page);
    await tapMapPlace(page, 'writing');
    await expect(page.locator('#game')).toHaveAttribute('data-card', 'writing');
    await answerCard(page, 'go');
    await expectScene(page, 'world:writing');
    await page.waitForTimeout(600);
    const door = paintedPlace('writing', 'main')!.wayBack;
    await tapDesign(page, door.x, door.y);
    await expectScene(page, 'home');
    await tapSign(page, 'writing');
    await answerCard(page, 'stay');
    await page.reload();
    await expectScene(page, 'home');
    await tapSign(page, 'writing');
  });

  test('a place with no painted inside yet: the painted guide stands at its normal size, not three times it (founder, 2026-12-12)', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await tapSign(page, 'christmas');
    await answerCard(page, 'go');
    await expectScene(page, 'world:christmas');
    await expect(page.locator('#game')).toHaveAttribute('data-guide-picture', 'lantern');
    // GUIDE.height is 170. The height is marked again at the top of each breath (1.4 s), so wait for two.
    await page.waitForTimeout(3200);
    const tall = Number(await page.locator('#game').getAttribute('data-guide-height'));
    expect(tall).toBeGreaterThan(160);
    expect(tall).toBeLessThanOrEqual(170);
  });

  test('skill labels (C7): every signpost and every game on the map says what it teaches, and so does every game in a place', async ({ page }) => {
    // The words a grown-up reads (core/places.ts `skill`, core/skills.ts `tag`). Spelled out here, because the
    // e2e runner cannot load the modules that read the content JSON; tests/unit/skillLabels.test.ts ties them to the data.
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const ids = (list: string | null) => (list ?? '').split('|').map((e) => e.split('=')[0]);
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute(
      'data-place-labels',
      'christmas=Colors and counting|hanukkah=Counting and letters|kwanzaa=Sorting and patterns|letters=Letters|sounds=Sounds and reading|words=Words and spelling|writing=Learning to write|' +
        'mail=Joined writing and cards|numbers=Counting and numbers|shapes=Shapes|woods=Finding and sorting|shore=Looking and finding|maker=Building and making|calm=Calm and music|painting=Drawing and painting|huts=Hearing and building words|pier=Number order and counting on',
    );
    expect(ids(await game.getAttribute('data-place-labels'))).toEqual(HOME_SPOTS.flatMap((s) => (s.placeId || s.doors ? [s.id] : [])));
    await expect(game).toHaveAttribute(
      'data-game-labels',
      'maker/build-house=Shapes|maker/my-room=Making|maker/pattern-quilt=Patterns|shore/shell-sort=Big and small|shore/color-hunt=Colors|' +
        'shore/rhyme-basket=Rhyming|shore/tide-pool-count=Counting|shore/treasure-map=Maps and directions|' +
        'calm/free-draw=Making|calm/coloring=Making|calm/dot-to-dot=Putting in order|' +
        'letters/first-sound=First sounds|letters/rhyme-time=Rhyming|letters/picture-word=Reading words|' +
        'letters/blend-it=Blending sounds|letters/missing-letter=Spelling|letters/syllable-clap=Word beats|' +
        'numbers/number-line=Number line|numbers/order-numbers=Putting in order|numbers/missing-number=Putting in order|numbers/hungry-fish=Bigger number|numbers/skip-count=Skip counting',
    );
    expect(ids(await game.getAttribute('data-game-labels'))).toEqual([...HOME_PLAYS.flatMap((p) => p.games.map((g) => `${p.placeId}/${g.activityId}`)), ...homeMap.HOME_DOORS.map((d) => `${d.placeId}/${d.activityId}`)]);
    // No label sits on another (playtest 2026-12-11).
    await expect(game).toHaveAttribute('data-label-overlaps', '0');
    // Nor does a place's label cover the round picture of a game (Word Beach, ow-18).
    await expect(game).toHaveAttribute('data-labels-on-signs', 'none');

    // Inside Doodle Path's cabin, every game (a thing in the room) wears its label.
    await openMap(page);
    await tapMapPlace(page, 'writing');
    await expect(game).toHaveAttribute('data-card', 'writing', { timeout: waitFor(30_000) });
    await answerCard(page, 'go');
    await expectScene(page, 'world:writing');
    await expect(game).toHaveAttribute(
      'data-game-labels',
      'warm-up-lines=Learning to write|trace-shapes=Learning to write|print-upper-lines=Writing capitals|print-upper-slants=Writing capitals|' +
        'print-upper-curves=Writing capitals|trace-numbers=Writing numbers',
    );

    // The first look's hub: a label over every door.
    await page.goto('./?look=classic');
    await expectScene(page, 'hub');
    await expect(game).toHaveAttribute(
      'data-place-labels',
      'kwanzaa=Sorting and patterns|christmas=Colors and counting|hanukkah=Counting and letters|letters=Letters and reading|writing=Learning to write|' +
        'numbers=Counting and numbers|woods=Finding and sorting|shore=Looking and finding|maker=Building and making|calm=Calm and music',
    );
    expect(errors).toEqual([]);
  });

  test('a far place: the map button walks the guide there, and the card still works after the map has scrolled', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    // The camera is marked a frame after the scene: on a slow frame (a 2x screen on a busy box) the sign read as at camera 0,0.
    await expect(page.locator('#game')).toHaveAttribute('data-cam-x', /\d/);
    await mapSettled(page);
    expect(await signOnScreen(page, 'calm')).toBeNull(); // too far west to see from the plaza
    const startCamX = Number(await page.locator('#game').getAttribute('data-cam-x'));

    await openMap(page);
    // In this look the map shows each place's signpost picture, the same symbol as on the home map.
    await expect(page.locator('#game')).toHaveAttribute('data-map-pictures', 'signs');
    await tapMapPlace(page, 'calm');
    await expect(page.locator('#game')).toHaveAttribute('data-card', 'calm', { timeout: waitFor(30_000) });
    expect(Number(await page.locator('#game').getAttribute('data-cam-x'))).toBeLessThan(startCamX - 200);
    // Stay must mean stay wherever the camera is (the buttons once drifted with the map).
    await answerCard(page, 'stay');
    await expectScene(page, 'home');

    await tapSign(page, 'calm');
    await answerCard(page, 'go');
    await expectScene(page, 'world:calm');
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
    await expect.poll(async () => Math.abs(await yaw()), { timeout: waitFor(15_000) }).toBe(0.5);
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
    await expect.poll(offTrail, { timeout: waitFor(20_000) }).toBeLessThanOrEqual(14); // a walk counts as arrived within 14 px
    await mapSettled(page);
    // Camera follow while carrying south scrolls further at 60 fps than on a slow box,
    // so the settled view may be near `plazaS` (kwanzaa visible) or `numbers`. Tap any on-screen sign.
    const signIds = ((await game.getAttribute('data-signs')) ?? '').split(' ').map((s) => s.split(':')[0]!).filter(Boolean);
    let visible: string | undefined;
    const findSign = async (): Promise<boolean> => {
      for (const id of signIds) {
        if (await signOnScreen(page, id)) {
          visible = id;
          return true;
        }
      }
      return false;
    };
    // The founder's drawn paths (Dev Map 12-19) put walk points between the signs south-west of the plaza: landing
    // there, the nearest sign can be just off screen. Walk on toward the plaza until one is in view.
    if (!(await findSign())) await walkTrail(page, 'plaza', findSign);
    expect(visible, 'at least one place sign is on screen after landing').toBeDefined();
    await tapSign(page, visible!);
    await answerCard(page, 'stay');
    await expectScene(page, 'home');
  });

  test('drag the guide and it lifts off and flies across the map; released, it glides down and lands gently on the nearest trail (PANT-2046)', async ({ page }) => {
    await recordSpeech(page);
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

    // Hold the guide and lift it off the ground: it rises into the air instead of hanging at its ground line.
    const hold = { x: start.x - camX, y: start.y - camY - 70 };
    await page.mouse.move(...toPage(hold.x, hold.y));
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(...toPage(hold.x, hold.y - i * 16));
      await page.waitForTimeout(60);
    }
    const up = await at();
    expect(up.y).toBeLessThan(start.y - 80); // it lifted off

    // Fly it across the map, still in the air.
    for (let i = 1; i <= 10; i++) {
      await page.mouse.move(...toPage(hold.x + i * 16, hold.y - 128));
      await page.waitForTimeout(60);
    }
    const across = await at();
    expect(Math.abs(across.x - start.x)).toBeGreaterThan(120); // it flew somewhere else
    expect(across.y).toBeLessThan(start.y - 80); // and it never came down while held
    await page.mouse.up();

    // It glides down and lands on the nearest walkable trail, near where it was let go.
    const segs = TRAIL_EDGES.map(([a, b]) => {
      const A = toScreen(TRAIL_NODES[a]);
      const B = toScreen(TRAIL_NODES[b]);
      return { A, B };
    });
    const offTrail = async (): Promise<number> => {
      const g = await at();
      return Math.round(Math.min(...segs.map(({ A, B }) => {
        const len2 = (B.x - A.x) ** 2 + (B.y - A.y) ** 2;
        const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((g.x - A.x) * (B.x - A.x) + (g.y - A.y) * (B.y - A.y)) / len2));
        return Math.hypot(g.x - (A.x + (B.x - A.x) * t), g.y - (A.y + (B.y - A.y) * t));
      })));
    };
    await expect.poll(offTrail, { timeout: waitFor(20_000) }).toBeLessThanOrEqual(14); // a landing counts as arrived within 14 px
    const landed = await at();
    // It landed on the trail point nearest to where it was let go. (Which point that is depends on how far it
    // flew, and that depends on the frame rate, so it is worked out from the release point, not assumed.)
    const want = toScreen(nearestTrailPoint({ x: across.x / HOME_MAP.scale, y: across.y / HOME_MAP.scale }));
    expect(Math.hypot(landed.x - want.x, landed.y - want.y)).toBeLessThan(60);
    await mapSettled(page);

    // The map still works after the flight: tap the guide and it says hello again.
    const home = await at();
    const camX2 = Number(await game.getAttribute('data-cam-x'));
    const camY2 = Number(await game.getAttribute('data-cam-y'));
    await tapDesign(page, home.x - camX2, home.y - camY2 - 70);
    await expect.poll(async () => (await spoken(page)).length, { timeout: waitFor(15_000) }).toBeGreaterThan(0);
  });

  test('the home map has no coming-soon canyon sign (PANT-2163)', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const signs = (await page.locator('#game').getAttribute('data-signs')) ?? '';
    expect(signs.length).toBeGreaterThan(0);
    expect(signs.split(' ').some((s) => s.startsWith('canyon:'))).toBe(false);
  });

  test('Doodle Path is places: each game is a thing in the cabin, the star lands on it, the archway leads on to the garden room, the letter box to the porch and attic, and the ways out lead home', async ({ page }) => {
    test.setTimeout(waitFor(240_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const game = page.locator('#game');
    const place = paintedPlace('writing', 'main')!;
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await openMap(page);
    await tapMapPlace(page, 'writing');
    await expect(game).toHaveAttribute('data-card', 'writing', { timeout: waitFor(30_000) });
    await answerCard(page, 'go');
    await expectScene(page, 'world:writing');
    await expect(game).toHaveAttribute('data-place', 'big-letters-cabin');
    await page.waitForTimeout(600); // the place fades in

    // Open floor: the guide walks there.
    const start = await game.getAttribute('data-guide-at');
    await tapDesign(page, 900, 740);
    await expect.poll(async () => game.getAttribute('data-guide-at'), { timeout: waitFor(15_000) }).toBe('900,740');
    expect(start).not.toBe('900,740');

    // The ladybug on the sill is the warm-up game: the guide walks over, its name card asks, and Play opens it.
    const bug = place.spots['warm-up-lines']!;
    await tapDesign(page, bug.x, bug.y);
    expect(await answerGameCard(page, 'go')).toBe('Warm-up lines');
    await expect(game).toHaveAttribute('data-activity', 'warm-up-lines:play', { timeout: waitFor(30_000) });
    await expect(game).toHaveAttribute('data-game', 'warm-up-lines');
    await expect(game).toHaveAttribute('data-guide-at', `${bug.standAt.x},${bug.standAt.y}`);
    await writeToEnd(page, 'warm-up-lines');
    await expect(game).toHaveAttribute('data-earned', 'warm-up-lines', { timeout: waitFor(30_000) });

    // Every other thing in the room opens its own game.
    for (const [id, at] of Object.entries(place.spots)) {
      if (id === 'warm-up-lines') continue;
      await openSign(page, at, id);
      await page.waitForTimeout(400);
      await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
      await expect(game, id).toHaveAttribute('data-activity', 'none');
    }
    await expect(game).toHaveAttribute('data-earned', 'warm-up-lines'); // closing early gave no star

    // The shy critter peeks up from under the floor: tap it and it is found.
    const [cx, cy] = ((await game.getAttribute('data-critter-at')) ?? '').split(',').map(Number);
    await tapDesign(page, cx!, cy! - 20);
    await expect(game).toHaveAttribute('data-critter', 'none', { timeout: waitFor(30_000) });

    // The archway leads on to the garden room, and back to the cabin.
    const playAll = async (zone: string, id: string) => {
      await expectScene(page, `world:writing:${zone}`);
      await expect(game).toHaveAttribute('data-place', id);
      await page.waitForTimeout(600);
      const here = paintedPlace('writing', zone)!;
      for (const [spot, at] of Object.entries(here.spots)) {
        await openSign(page, at, spot);
        await page.waitForTimeout(400);
        await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
        await expect(game, spot).toHaveAttribute('data-activity', 'none');
      }
    };
    await tapDesign(page, place.wayOn!.x, place.wayOn!.y);
    await playAll('little-letters', 'little-letters-garden-room');
    const garden = paintedPlace('writing', 'little-letters')!;
    await tapDesign(page, garden.wayOn!.x, garden.wayOn!.y); // the arch with the cabin in it; the door leads outside (ow-06)
    await expectScene(page, 'world:writing');
    await page.waitForTimeout(600);
    await expect(game).toHaveAttribute('data-place', 'big-letters-cabin');
    await expect(game).toHaveAttribute('data-earned', 'warm-up-lines'); // the star is still on the ladybug
    await page.waitForTimeout(600);

    // The door is the way home.
    await tapDesign(page, place.wayBack.x, place.wayBack.y);
    await expect(game).toHaveAttribute('data-scene', 'home', { timeout: waitFor(30_000) });

    // The porch is behind the red letter box, with the attic through its small arch; the attic's door leads outside.
    await openMap(page);
    await tapMapPlace(page, 'mail');
    await expect(game).toHaveAttribute('data-card', 'mail', { timeout: waitFor(30_000) });
    await answerCard(page, 'go');
    await playAll('paper-porch', 'paper-porch');
    expect(paintedPlace('writing', 'paper-porch')!.wayOn).toBeUndefined();
    const porch = paintedPlace('writing', 'paper-porch')!.arch!;
    await tapDesign(page, porch.x, porch.y);
    await playAll('loop-lane', 'loop-lane-attic');
    const attic = paintedPlace('writing', 'loop-lane')!.wayOn!;
    await tapDesign(page, attic.x, attic.y);
    await expect(game).toHaveAttribute('data-scene', 'home', { timeout: waitFor(30_000) });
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
    await expect(page.locator('#game')).toHaveAttribute('data-guide-at', `${Math.round(makerAt.x)},${Math.round(makerAt.y)}`, { timeout: waitFor(30_000) });
  };

  /** From the village, walk the guide east over the bridge to the coast junction (Kwanzaa, then shore, coastGate, beachPath and coast). */
  const walkToCoast = async (page: import('@playwright/test').Page): Promise<void> => {
    const game = page.locator('#game');
    // Hop to the east edge of the village (Kwanzaa) so the east coast tile is in view.
    await openMap(page);
    await tapMapPlace(page, 'kwanzaa');
    await expect(game).toHaveAttribute('data-card', 'kwanzaa', { timeout: waitFor(20_000) });
    await answerCard(page, 'stay');
    await mapSettled(page);

    // Walk across the east border along the trail to the coast junction (the Dev Map drew this walk, so
    // follow the graph rather than a fixed list of junctions).
    await walkTrail(page, 'coast');
    await mapSettled(page);
  };

  test('a small place is played on the map: no card at its sign, a game opens over the map, and its star lands on the sign', async ({ page }) => {
    test.setTimeout(waitFor(180_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await recordSpeech(page); // no fixed clock here: Phaser's tweens run on Date.now, and the card fades in with one
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const games = ((await game.getAttribute('data-home-games')) ?? '').split(' ').map((g) => g.split(':')[0]);
    const makerGames = ['maker/build-house', 'maker/my-room', 'maker/pattern-quilt'];
    expect(games.filter((g) => g?.startsWith('maker/'))).toEqual(makerGames);
    await expect(game).toHaveAttribute('data-home-earned', '');

    // The map button walks the guide to the Making signpost; it says the games are right here and asks nothing.
    await openMap(page);
    await tapMapPlace(page, 'maker');
    await atMaker(page);
    await page.waitForTimeout(400);
    await expect(game).toHaveAttribute('data-card', 'none');
    await expectScene(page, 'home');
    expect(await spoken(page)).toContain(lanternLine('here.maker'));
    // All three signs are on screen from where the guide stands.
    await mapSettled(page);
    for (const id of makerGames) expect(await gameOnScreen(page, id), id).not.toBeNull();

    // A game opens over the map: still the home scene, no flat screen. Closing early gives no star.
    await openHomeGame(page, 'maker/my-room', 'my-room');
    await expectScene(page, 'home');
    // Inside the game the guide's picture is the painted character the child walks the map as, not the flat drawing.
    await expect(game).toHaveAttribute('data-guide-picture', 'lantern');
    if (process.env.GUIDE_SHOT) await page.screenshot({ path: process.env.GUIDE_SHOT });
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
    await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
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
    await tapSign(page, 'hanukkah');
    await answerCard(page, 'go');
    await expectScene(page, 'world:hanukkah');
    await page.waitForTimeout(600);

    await openMap(page);
    await tapMapPlace(page, 'maker');
    await expect(page.locator('#game')).toHaveAttribute('data-scene', 'home', { timeout: waitFor(30_000) });
    await atMaker(page);
    await mapSettled(page);
    expect(await gameOnScreen(page, 'maker/build-house')).not.toBeNull();
    await openHomeGame(page, 'maker/build-house', 'build-house');
    await expectScene(page, 'home');
  });

  test('from inside another place, the picture map brings the child home onto the sands for Shell Shore, with the coast already drawn', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await recordSpeech(page);
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await tapSign(page, 'hanukkah');
    await answerCard(page, 'go');
    await expectScene(page, 'world:hanukkah');
    await page.waitForTimeout(600);

    await openMap(page);
    await tapMapPlace(page, 'shore');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-scene', 'home', { timeout: waitFor(30_000) });
    // No walk from the village: the guide is on the sands at once, on the coast tile, with no card.
    const sands = toScreen(TRAIL_NODES.sands);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(sands.x)},${Math.round(sands.y)}`, { timeout: 1_500 });
    await expect(game).toHaveAttribute('data-world-tile', 'c1r0');
    await expect(game).toHaveAttribute('data-world-tiles', /c1r0/, { timeout: waitFor(15_000) });
    await expect.poll(() => spoken(page), { timeout: waitFor(5_000) }).toContain(lanternLine('here.shore'));
    await expect(game).toHaveAttribute('data-card', 'none');
    await mapSettled(page);
    // The games that stand on the sands are in view (the founder's 12-19 layout put the others up the beach).
    const shore = HOME_PLAYS.find((p) => p.placeId === 'shore')!;
    const onSands = shore.games.filter((g) => gameNode(shore, g) === 'sands');
    expect(onSands.length).toBeGreaterThan(0);
    for (const g of onSands) expect(await gameOnScreen(page, `shore/${g.activityId}`), g.activityId).not.toBeNull();
    await openHomeGame(page, 'shore/color-hunt', 'color-hunt');
    await expectScene(page, 'home');
    expect(errors).toEqual([]);
  });

  test('the picture map works while a game is open over the home map: the game is put away and the guide walks on', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await openMap(page);
    await tapMapPlace(page, 'maker');
    await atMaker(page);
    await openHomeGame(page, 'maker/build-house', 'build-house');

    await openMap(page);
    await tapMapPlace(page, 'letters');
    await expect(game).toHaveAttribute('data-activity', 'none');
    await expect(game).toHaveAttribute('data-home-game', 'none');
    await expect(game).toHaveAttribute('data-card', 'letters', { timeout: waitFor(40_000) }); // the whole map away
    await expectScene(page, 'home');
    await answerCard(page, 'stay');
    await expect(game).toHaveAttribute('data-stars', '0');
  });

  test('a finger held on the picture map picks that place only: the release does not land on the signpost underneath', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await openMap(page);
    await tapMapPlace(page, 'maker');
    await atMaker(page);
    await mapSettled(page);

    // From Making, the map's Letters picture lies over the Counting signpost on the map behind.
    // A child's finger stays down for a moment: the press must not close the map under it.
    const box = (await page.locator('#game canvas').boundingBox())!;
    await openMap(page);
    const at = await mapSpot(page, 'letters');
    const px = box.x + (at.x / DESIGN.width) * box.width;
    const py = box.y + (at.y / DESIGN.height) * box.height;
    await page.mouse.move(px, py);
    await page.mouse.down();
    await page.waitForTimeout(300);
    await expect(game).toHaveAttribute('data-map', '1'); // still open while the finger is down
    await expect(game).toHaveAttribute('data-map-rooms', '0');
    await page.mouse.up();
    await expect(game).toHaveAttribute('data-map-rooms', /^letters:/);
    await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) }); // the card has risen
    const visit = (await game.getAttribute('data-map-peek-visit')) ?? '';
    const [vx, vy] = visit.split(',').map(Number);
    await tapDesign(page, vx!, vy!);
    await expect(game).toHaveAttribute('data-map', '0');
    await expect(game).toHaveAttribute('data-card', 'letters', { timeout: waitFor(40_000) });
    await answerCard(page, 'stay');

    // Pressing on one picture and letting go somewhere else picks nothing, and closes nothing.
    await openMap(page);
    await page.mouse.move(px, py);
    await page.mouse.down();
    const other = await mapSpot(page, 'calm');
    await page.mouse.move(box.x + (other.x / DESIGN.width) * box.width, box.y + (other.y / DESIGN.height) * box.height, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    await expect(game).toHaveAttribute('data-map', '1');
    await expect(game).toHaveAttribute('data-map-rooms', '0');
    await expect(game).toHaveAttribute('data-card', 'none');
  });

  test('the name card before a game on the map (W21c): it says the name and waits, even under the picture map; Not now stays, Play opens', async ({ page }) => {
    await recordSpeech(page);
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await openMap(page);
    await tapMapPlace(page, 'maker');
    await atMaker(page);
    await mapSettled(page);

    const at = (await gameOnScreen(page, 'maker/build-house'))!;
    const before = (await spoken(page)).length;
    await tapDesign(page, at.x, at.y);
    const stand = toScreen(HOME_PLAYS[0]!.games[0]!.stand);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(stand.x)},${Math.round(stand.y)}`, { timeout: waitFor(20_000) });
    await expect(game).toHaveAttribute('data-game-card', 'maker/build-house', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-game-card-name', 'Build a house');
    await expect.poll(async () => (await spoken(page)).slice(before), { timeout: waitFor(8_000) }).toContain('Build a house.');
    // The card is kept off the guide, like the card before a place.
    const cardX = Number(((await game.getAttribute('data-game-card-go')) ?? '').split(',')[0]) - 62;
    await expect
      .poll(async () => {
        const guideX = Number(((await game.getAttribute('data-guide-at')) ?? '').split(',')[0]);
        return Math.abs(cardX - (guideX - Number(await game.getAttribute('data-cam-x'))));
      }, { timeout: waitFor(5_000) })
      .toBeGreaterThan(230);

    // The picture map opens over it and the game does not open underneath; the card waits.
    await tapSpot(page, SPOTS.map);
    await expect(game).toHaveAttribute('data-map', '1');
    await page.waitForTimeout(800);
    await expect(game).not.toHaveAttribute('data-activity', /:play$/);
    await tapSpot(page, SPOTS.mapClose);
    await expect(game).toHaveAttribute('data-map', '0');
    await expect(game).toHaveAttribute('data-game-card', 'maker/build-house');

    // Not now: no game.
    await answerGameCard(page, 'stay');
    await page.waitForTimeout(500);
    await expect(game).not.toHaveAttribute('data-activity', /:play$/);
    await expect(game).toHaveAttribute('data-home-game', 'none');

    // Asked again, Play opens it over the map.
    await openHomeGame(page, 'maker/build-house', 'build-house');
    await expect(game).toHaveAttribute('data-home-game', 'maker/build-house');
  });

  test('picking a place on the picture map while a game card waits puts the card away and walks there', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await openMap(page);
    await tapMapPlace(page, 'maker');
    await atMaker(page);
    await mapSettled(page);
    const at = (await gameOnScreen(page, 'maker/build-house'))!;
    await tapDesign(page, at.x, at.y);
    await expect(game).toHaveAttribute('data-game-card', 'maker/build-house', { timeout: waitFor(20_000) });
    await openMap(page);
    await tapMapPlace(page, 'letters');
    await expect(game).toHaveAttribute('data-game-card', 'none');
    await expect(game).not.toHaveAttribute('data-activity', /:play$/);
  });

  test('the small place keeps its shy critter: it peeks out on the map and a tap puts it in the parade', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const marks = ((await game.getAttribute('data-home-critter')) ?? '').split(' ');
    const mark = marks.find((m) => m.startsWith('critter-maker-')) ?? '';
    expect(mark).toMatch(/^critter-maker-\S+:\d+,\d+$/);
    const [id, where] = mark.split(':');
    await openMap(page);
    await tapMapPlace(page, 'maker');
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
    await expect(game).not.toHaveAttribute('data-home-critter', new RegExp(id!), { timeout: waitFor(30_000) });
    const me = (await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'))).children[0];
    expect(me.finds).toContain(id);
    // Found is found: it does not come back on the next visit.
    await page.goto('./');
    await expectScene(page, 'home');
    await expect(game).not.toHaveAttribute('data-home-critter', new RegExp(id!));
  });

  test('a treasure lies across the world: a tap walks the guide over, keeps it on the device, and it stays found (W12, PANT-1781)', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const t = WORLD_TREASURES[0]!; // a coin by the meadow trail
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    // Start with the guide resting at the treasure's junction, where it is in view.
    await page.evaluate((node) => {
      const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      saved.children[0].homeAt = node;
      localStorage.setItem('kla.progress', JSON.stringify(saved));
    }, t.node);
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const node = toScreen(TRAIL_NODES[t.node]);
    // At market the guide pauses beside Pipkin before stepping aside. The camera
    // looks settled during that pause, then moves by more than the coin's touch radius.
    await expectGuideAtOrBeside(page, node, waitFor(5_000));
    if (friendsAtHome().some((friend) => nearFriend(node, toScreen(friend.at)))) {
      await expect(game).not.toHaveAttribute('data-guide-at', `${Math.round(node.x)},${Math.round(node.y)}`, { timeout: waitFor(5_000) });
      await expect(game).toHaveAttribute('data-walk-target', 'none', { timeout: waitFor(5_000) });
    }
    await mapSettled(page);
    await expect(game).toHaveAttribute('data-treasures', '0');

    const mark = ((await game.getAttribute('data-home-treasure')) ?? '').split(' ').find((m) => m.startsWith(`${t.id}:`)) ?? '';
    expect(mark, 'the treasure is listed').toMatch(new RegExp(`^${t.id}:\\d+,\\d+$`));
    const [wx, wy] = mark.split(':')[1]!.split(',').map(Number);
    const x = wx! - Number(await game.getAttribute('data-cam-x'));
    const y = wy! - Number(await game.getAttribute('data-cam-y'));
    expect(x).toBeGreaterThan(40);
    expect(x).toBeLessThan(1140);
    expect(y).toBeGreaterThan(130);
    expect(y).toBeLessThan(790);

    // A tap picks it up: the guide walks over, the count goes up, and it is saved.
    await tapDesign(page, x, y);
    await expect(game).not.toHaveAttribute('data-home-treasure', new RegExp(t.id), { timeout: waitFor(30_000) });
    await expect(game).toHaveAttribute('data-treasures', '1');
    const me = (await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'))).children[0];
    expect(me.treasures).toContain(t.id);

    // Found is found: it does not come back on the next visit.
    await page.goto('./');
    await expectScene(page, 'home');
    await expect(game).not.toHaveAttribute('data-home-treasure', new RegExp(t.id));
    await expect(game).toHaveAttribute('data-treasures', '1');

    // The Treasures page of the sticker book shows what was picked up.
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-book', 'open', { timeout: waitFor(10_000) });
    await toMyStickers(page);
    await tapDesign(page, BOOK.findsTab.x, BOOK.findsTab.y);
    await expect(game).toHaveAttribute('data-book-page', 'finds', { timeout: waitFor(5_000) });
    for (let i = 0; i < 10 && (await game.getAttribute('data-book-kind')) !== 'treasures'; i++) {
      await tapDesign(page, BOOK.next.x, BOOK.next.y);
    }
    await expect(game).toHaveAttribute('data-book-kind', 'treasures');
    await expect(game).toHaveAttribute('data-treasure-page', new RegExp(t.id));
    expect(errors).toEqual([]);
  });

  test('the farm garden answers a tap: a vegetable pops out, the next tap picks its neighbour, and both grow back (C8, PANT-2048)', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    // Start with the guide resting by the farm, where the garden is in view.
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      saved.children[0].homeAt = 'farm';
      localStorage.setItem('kla.progress', JSON.stringify(saved));
    });
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const farm = toScreen(TRAIL_NODES.farm);
    const atFarm = `${Math.round(farm.x)},${Math.round(farm.y)}`;
    await expect(game).toHaveAttribute('data-guide-at', atFarm, { timeout: waitFor(5_000) });
    await mapSettled(page);
    await expect(game).toHaveAttribute('data-picked', 'none');

    const ripe = async (): Promise<Map<string, { x: number; y: number }>> => {
      const camX = Number(await game.getAttribute('data-cam-x'));
      const camY = Number(await game.getAttribute('data-cam-y'));
      const all = ((await game.getAttribute('data-world-things')) ?? '').split(' ').filter(Boolean);
      return new Map(
        all.map((e) => {
          const [id, xy] = e.split(':');
          const [x, y] = xy!.split(',').map(Number);
          return [id!, { x: x! - camX, y: y! - camY }];
        }),
      );
    };
    const before = await ripe();
    const tomato = before.get('garden/tomato');
    expect(tomato, 'the tomato is listed').toBeDefined();
    expect(tomato!.x, 'tomato on screen').toBeGreaterThan(40);
    expect(tomato!.x, 'tomato on screen').toBeLessThan(1140);
    expect(tomato!.y, 'tomato on screen').toBeGreaterThan(130);
    expect(tomato!.y, 'tomato on screen').toBeLessThan(790);

    // A tap on the tomato picks it; the guide does not walk off and no card opens.
    await tapDesign(page, tomato!.x, tomato!.y);
    await expect(game).toHaveAttribute('data-picked', 'garden/tomato');
    expect((await ripe()).has('garden/tomato')).toBe(false);
    // Tapping the same spot again reaches the nearest vegetable still in the ground.
    await tapDesign(page, tomato!.x, tomato!.y);
    await expect(game).toHaveAttribute('data-picked', /^garden\/\S+ garden\/\S+$/);
    await expect(game).toHaveAttribute('data-guide-at', atFarm);
    await expect(game).toHaveAttribute('data-card', 'none');

    // A few seconds later both have grown back and can be picked again.
    await expect(game).toHaveAttribute('data-picked', 'none', { timeout: waitFor(15_000) });
    expect([...(await ripe()).keys()].sort()).toEqual([...before.keys()].sort());
    expect(errors).toEqual([]);
  });

  // The ice pond (spin) has its own test: the guide walks onto the ice, so it does not stay in place.
  // The musical props and the dusk bell (note, dusk) have theirs in twilight-toys.spec.ts.
  const moving = WORLD_THINGS.filter((t) => t.tap !== 'pick' && t.tap !== 'spin' && t.tap !== 'note' && t.tap !== 'dusk');
  const nodes = [...new Set(moving.map((t) => t.node))];
  // Each junction opens the app again, so they are shared out: with more land there are more parts, not a longer test.
  const PER_PART = 10;
  for (let i = 0; i * PER_PART < nodes.length; i++) {
    test(`every snowy fir, lantern, chimney and door answers a tap from where the guide stands, part ${i + 1} (C8, PANT-2050)`, async ({ page }) => {
      test.setTimeout(waitFor(240_000));
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const game = page.locator('#game');
      const tapped: string[] = [];
      await page.goto('./?look=lantern');
      await expectScene(page, 'home');
      for (const node of nodes.slice(i * PER_PART, (i + 1) * PER_PART)) {
        // Start with the guide resting at the junction these things are seen from.
        await page.evaluate((at) => {
          const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
          saved.children[0].homeAt = at;
          localStorage.setItem('kla.progress', JSON.stringify(saved));
        }, node);
        await page.goto('./');
        await expectScene(page, 'home');
        const at = toScreen(TRAIL_NODES[node]);
        await expectGuideAtOrBeside(page, { x: Math.round(at.x), y: Math.round(at.y) }, waitFor(5_000));
        await mapSettled(page);
        for (const thing of moving.filter((t) => t.node === node)) {
          for (const part of thing.parts) {
            const key = `${thing.id}/${part.id}`;
            const camX = Number(await game.getAttribute('data-cam-x'));
            const camY = Number(await game.getAttribute('data-cam-y'));
            const entry = ((await game.getAttribute('data-world-things')) ?? '').split(' ').find((e) => e.startsWith(`${key}:`));
            expect(entry, `${key} is listed`).toBeDefined();
            const [x, y] = entry!.split(':')[1]!.split(',').map(Number);
            const p = { x: x! - camX, y: y! - camY };
            // Some things stand at the top edge of the land: they show, and are touched, between the top bar's buttons.
            const top = p.x > 290 && p.x < 950 ? 40 : 130;
            expect(p.x > 40 && p.x < 1140 && p.y > top && p.y < 790, `${key} on screen at ${p.x},${p.y}`).toBe(true);
            const guide = await game.getAttribute('data-guide-at');

            await tapDesign(page, p.x, p.y);
            await expect(game, key).toHaveAttribute('data-things-moving', new RegExp(`(^| )${key}( |$)`));
            tapped.push(key);
            await expect(game).toHaveAttribute('data-things-tapped', [...new Set(tapped)].sort().join(' '));
            if (thing.house) {
              // A door or a chimney belongs to its house: after the reaction the house asks, as a tap on the house does.
              await expect(game, key).toHaveAttribute('data-card', thing.house, { timeout: waitFor(30_000) });
              await answerCard(page, 'stay');
              await mapSettled(page);
            } else if (thing.tap === 'ride') {
              // Sledding takes the guide down the hill and back; no card opens.
              await expect(game, key).toHaveAttribute('data-card', 'none');
              await expect(game, key).toHaveAttribute('data-things-moving', 'none', { timeout: waitFor(10_000) });
              await expect(game, key).toHaveAttribute('data-guide-at', guide ?? '', { timeout: waitFor(5_000) });
            } else {
              // Shaking a fir or swinging a lantern is just for fun: the guide stays and no card opens.
              await expect(game, key).toHaveAttribute('data-card', 'none');
              await expect(game, key).toHaveAttribute('data-guide-at', guide ?? '');
            }
            await expect(game, key).toHaveAttribute('data-things-moving', 'none', { timeout: waitFor(10_000) });
          }
        }
        tapped.length = 0; // the map reopens fresh at the next junction
      }
      expect(errors).toEqual([]);
    });
  }

  test('tapping the sled takes the guide on a joyful ride down Sled Hill, and it walks back to where it was (C8, PANT-2047)', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await page.evaluate((node) => {
      const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      saved.children[0].homeAt = node;
      localStorage.setItem('kla.progress', JSON.stringify(saved));
    }, SLED.node);
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const calm = toScreen(TRAIL_NODES[SLED.node]);
    const atCalm = `${Math.round(calm.x)},${Math.round(calm.y)}`;
    await expect(game).toHaveAttribute('data-guide-at', atCalm, { timeout: waitFor(5_000) });
    await mapSettled(page);

    const camX = Number(await game.getAttribute('data-cam-x'));
    const camY = Number(await game.getAttribute('data-cam-y'));
    const entry = ((await game.getAttribute('data-world-things')) ?? '').split(' ').find((e) => e.startsWith('sled/sled:'));
    expect(entry, 'sled/sled is listed').toBeDefined();
    const [x, y] = entry!.split(':')[1]!.split(',').map(Number);
    const p = { x: x! - camX, y: y! - camY };
    expect(p.x > 40 && p.x < 1140 && p.y > 130 && p.y < 790, `sled on screen at ${p.x},${p.y}`).toBe(true);

    await tapDesign(page, p.x, p.y);
    await expect(game).toHaveAttribute('data-things-moving', /(^| )sled\/sled( |$)/);
    await expect(game).toHaveAttribute('data-things-tapped', /(^| )sled\/sled( |$)/);
    // During the ride the guide moves down the hill, and no card opens.
    await expect(game).not.toHaveAttribute('data-guide-at', atCalm, { timeout: waitFor(3_000) });
    await expect(game).toHaveAttribute('data-card', 'none');
    // When the ride finishes the sled is back at the crest by itself and can be tapped again, and the guide
    // walks from the bottom to the junction it stood at.
    await expect(game).toHaveAttribute('data-things-moving', 'none', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-guide-at', atCalm, { timeout: waitFor(10_000) });
    expect(errors).toEqual([]);
  });

  test('the guide is where the child left it: a fresh start opens the map where the guide last rested (PANT-1901)', async ({ page }) => {
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const homeAt = () => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children[0].homeAt as string | undefined);
    const plaza = toScreen(TRAIL_NODES.plaza);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(plaza.x)},${Math.round(plaza.y)}`);

    // Walk to the far west and stay: where the guide comes to rest is saved on the device.
    await openMap(page);
    await tapMapPlace(page, 'calm');
    await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(30_000) });
    await answerCard(page, 'stay');
    await expect.poll(homeAt, { timeout: waitFor(10_000) }).toBe('calm');

    // A fresh start: the guide is by the Clouds sign and the camera is already on it (no walk from the plaza).
    await page.goto('./');
    await expectScene(page, 'home');
    const calm = toScreen(TRAIL_NODES.calm);
    const atCalm = `${Math.round(calm.x)},${Math.round(calm.y)}`;
    // Within a second and a half: a walk from the plaza would take more than three.
    await expect(game).toHaveAttribute('data-guide-at', atCalm, { timeout: 1_500 });
    await mapSettled(page);
    expect(await signOnScreen(page, 'calm')).not.toBeNull();
    expect(Number(await game.getAttribute('data-cam-x'))).toBeLessThan(0); // the map's west end (the plaza is near 590)

    // Out of a place, the guide is by that place, and that is the new saved spot, even for a
    // place the guide never stood by on the map (reached here with the picture map from inside another).
    await openMap(page);
    await tapMapPlace(page, 'letters');
    await expect(game).toHaveAttribute('data-card', 'letters', { timeout: waitFor(40_000) });
    await answerCard(page, 'go');
    await expectScene(page, 'world:letters:sprout-patch');
    await page.waitForTimeout(600);
    await openMap(page);
    await tapMapPlace(page, 'numbers');
    await expectScene(page, 'world:numbers');
    await page.waitForTimeout(600);
    await tapSpot(page, SPOTS.homeDoor);
    await expect(game).toHaveAttribute('data-scene', 'home', { timeout: waitFor(30_000) });
    // By the Counting sign: beside it, not behind it (verify 12-20), so a step off the junction.
    const numbers = toScreen(TRAIL_NODES.numbers);
    const fromNumbers = async () => {
      const [x, y] = ((await game.getAttribute('data-guide-at')) ?? '').split(',').map(Number);
      return Number.isFinite(y) ? Math.hypot(x - numbers.x, y - numbers.y) : Infinity;
    };
    await expect.poll(fromNumbers).toBeLessThan(260);
    expect(await homeAt()).toBe('numbers');

    // Walk on and rest somewhere else. A change in the grown-up area redraws the map: the guide is
    // still where this child left it, not back by the place it last came out of.
    await openMap(page);
    await tapMapPlace(page, 'calm');
    await expect(game).toHaveAttribute('data-card', 'calm', { timeout: waitFor(40_000) });
    await answerCard(page, 'stay');
    await expect.poll(homeAt, { timeout: waitFor(10_000) }).toBe('calm');
    await tapSpot(page, SPOTS.grownUp);
    await passGate(page);
    await page.locator('#parent [data-mode="hard"]').click();
    await page.getByRole('button', { name: 'Back to play' }).click();
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-guide-at', atCalm);
    await page.waitForTimeout(1_000);
    expect(await homeAt()).toBe('calm');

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

  test('view tools (?tools=1): a corner button opens zoom and tilt buttons; the world zooms, the panel is remembered, and ?tools=0 hides it', async ({ page }) => {
    // View tools are playtest-only: release builds (the default e2e server) never mount them.
    test.skip(process.env.VITE_PLAYTEST_TOOLS !== '1', 'View tools require VITE_PLAYTEST_TOOLS=1');
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await expect(page.locator('#view-tools')).toHaveCount(0);

    await page.goto('./?look=lantern&tools=1');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const panel = page.locator('#view-tools .vt-panel');
    await expect(panel).toBeHidden();
    await page.locator('[data-vt="open"]').click();
    await expect(panel).toBeVisible();
    await page.locator('[data-vt="zoom-out"]').click();
    await page.locator('[data-vt="zoom-out"]').click();
    await expect(game).toHaveAttribute('data-view', '0.8,1');
    await page.locator('[data-vt="steeper"]').click();
    await expect(game).toHaveAttribute('data-view', '0.8,1.1');
    // Taps on the panel never walk the guide.
    const before = await game.getAttribute('data-guide-at');
    await page.waitForTimeout(600);
    expect(await game.getAttribute('data-guide-at')).toBe(before);

    // Remembered on this device: a reload keeps the panel and the view.
    await page.goto('./');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-view', '0.8,1.1');

    // With the panel off the world is shown normally, whatever view was saved (a device handed to a child).
    await page.goto('./?tools=0');
    await expectScene(page, 'home');
    await expect(page.locator('#view-tools')).toHaveCount(0);
    await page.waitForTimeout(500);
    await expect(game).not.toHaveAttribute('data-view', /./);

    // Turned back on, the saved view comes back, and the reset button goes back to normal.
    await page.goto('./?tools=1');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-view', '0.8,1.1');
    await page.locator('[data-vt="open"]').click();
    await page.locator('[data-vt="reset"]').click();
    await expect(game).toHaveAttribute('data-view', '1,1');
    expect(errors).toEqual([]);
  });

  test('?world=all opens the whole painted map for building it: the village window loads first, the coast loads the column past it, and walking back west lets it go', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern&world=all');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-world-tile', 'home');
    const round = ['c-1r-1', 'c-1r0', 'c-1r1', 'c0r-1', 'c0r1', 'c1r-1', 'c1r0', 'c1r1', 'home'].join(' ');
    await expect(game).toHaveAttribute('data-world-tiles', round, { timeout: waitFor(15_000) });

    // On the coast tile the column past it comes in.
    await walkToCoast(page);
    await expect(game).toHaveAttribute('data-world-tile', 'c1r0');
    await expect(game).toHaveAttribute('data-world-tiles', /c2r-1 c2r0 c2r1/, { timeout: waitFor(15_000) });

    // Return west to the village (Christmas sign on home tile): the far column by the sea is let go.
    await openMap(page);
    await tapMapPlace(page, 'christmas');
    await expect(game).toHaveAttribute('data-card', 'christmas', { timeout: waitFor(60_000) });
    await answerCard(page, 'stay');
    await expect(game).toHaveAttribute('data-world-tile', 'home');
    // The far column is let go. The walk back follows the founder's south path (12-19), so the row below the
    // village may still be held (its middle is under two tiles away); the village window is all there.
    await expect(game).not.toHaveAttribute('data-world-tiles', /c2r/, { timeout: waitFor(15_000) });
    const held = ((await game.getAttribute('data-world-tiles')) ?? '').split(' ');
    expect(held).toEqual(expect.arrayContaining(round.split(' ')));
    expect(errors).toEqual([]);
  });

  test('at launch the village and its eight tiles are held: walking east to the coast brings the next column in, with no scene change or card, and a reload opens on the coast tile', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-world-tile', 'home');
    // The village and the eight tiles round it come with the scene, and nothing farther.
    const round = ['c-1r-1', 'c-1r0', 'c-1r1', 'c0r-1', 'c0r1', 'c1r-1', 'c1r0', 'c1r1', 'home'].join(' ');
    await expect(game).toHaveAttribute('data-world-tiles', round, { timeout: waitFor(15_000) });

    await walkToCoast(page);
    const walked = [...round.split(' '), 'c0r2', 'c1r2', 'c2r-1', 'c2r0', 'c2r1', 'c2r2'].sort().join(' ');
    const coast = toScreen(TRAIL_NODES.coast);

    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-card', 'none');
    await expect(game).toHaveAttribute('data-world-tile', 'c1r0');
    // The column past it has come in (ow-18), and not the one after that. The west column is still held
    // (a tile is let go only once its middle is more than two tiles away, and the coast is just short of that). The walk's middle part is on the row of tiles south of the village, so the
    // tiles of the south under it have come in too (ow-04).
    await mapSettled(page);
    await expect(game).toHaveAttribute('data-world-tiles', walked, { timeout: waitFor(15_000) });

    // Wait for the resting junction to save, then reload: the guide is still on the east tile.
    const homeAt = () => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children[0].homeAt as string | undefined);
    await expect.poll(homeAt, { timeout: waitFor(10_000) }).toBe('coast');

    await page.goto('./');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(coast.x)},${Math.round(coast.y)}`, { timeout: 1_500 });
    await expect(game).toHaveAttribute('data-world-tile', 'c1r0');
    // Starting on the coast loads only the window round it: the village, coast and sea columns.
    const atCoast = ['c0r-1', 'c0r1', 'c1r-1', 'c1r0', 'c1r1', 'c2r-1', 'c2r0', 'c2r1', 'home'].join(' ');
    await expect(game).toHaveAttribute('data-world-tiles', atCoast, { timeout: waitFor(15_000) });

    // Back west at Christmas sign on the village tile, the village and its eight tiles are held again,
    // and nothing else: the map puts the guide there at once, so no tile of the south comes in on the way.
    await openMap(page);
    await tapMapPlace(page, 'christmas');
    await expect(game).toHaveAttribute('data-card', 'christmas', { timeout: waitFor(60_000) });
    await answerCard(page, 'stay');
    await expect(game).toHaveAttribute('data-world-tile', 'home');
    await expect(game).toHaveAttribute('data-world-tiles', round, { timeout: waitFor(15_000) });
    expect(errors).toEqual([]);
  });

  test('Shell Shore stands on the coast tile: the picture map walks to the sand with no card, its games open over the map, and reload stays on the coast', async ({ page }) => {
    test.setTimeout(waitFor(240_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await recordSpeech(page);
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    await expect(game).toHaveAttribute('data-snowfall', '10');
    const shoreGames = ['shore/shell-sort', 'shore/color-hunt', 'shore/rhyme-basket', 'shore/tide-pool-count', 'shore/treasure-map'];
    const games = ((await game.getAttribute('data-home-games')) ?? '').split(' ').map((g) => g.split(':')[0]);
    expect(games.filter((g) => g?.startsWith('shore/'))).toEqual(shoreGames);

    // From a fresh start, picking Shore on the picture map walks the guide onto the sands, behind the row of games, with no card.
    const sands = toScreen(TRAIL_NODES.sands);
    const atSands = `${Math.round(sands.x)},${Math.round(sands.y)}`;
    await openMap(page);
    await tapMapPlace(page, 'shore');
    await expect(game).toHaveAttribute('data-guide-at', atSands, { timeout: waitFor(60_000) });
    await page.waitForTimeout(400);
    await expect(game).toHaveAttribute('data-card', 'none');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-world-tile', 'c1r0');
    expect(await spoken(page)).toContain(lanternLine('here.shore'));
    // Snow falls over the snowy village, not over the sand.
    await expect(game).toHaveAttribute('data-snowfall', '0');

    // The Shore games that stand on the sand are on screen (the founder's 12-19 layout put Shells, Rhyming and
    // Treasure Map up the beach, each at its own stop); Colors opens over the map with the scene still home.
    await mapSettled(page);
    const shore = HOME_PLAYS.find((p) => p.placeId === 'shore')!;
    const onSands = shore.games.filter((g) => gameNode(shore, g) === 'sands').map((g) => `shore/${g.activityId}`);
    expect(onSands).toEqual(['shore/color-hunt', 'shore/tide-pool-count']);
    for (const id of onSands) expect(await gameOnScreen(page, id), id).not.toBeNull();
    await openHomeGame(page, 'shore/color-hunt', 'color-hunt');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-home-game', 'shore/color-hunt');

    // Closing it returns to the map on the coast tile.
    await page.waitForTimeout(500);
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await expect(game).toHaveAttribute('data-home-game', 'none');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-world-tile', 'c1r0');

    // Shell Shore had two screens, so two shy critters peek out here: one by the rocks, in view from the
    // first game, and one by the tide pool past the last game. A tap finds each; neither is lost in this look.
    const findCritter = async (zone: string): Promise<string> => {
      const mark = ((await game.getAttribute('data-home-critter')) ?? '').split(' ').find((m) => m.startsWith(`critter-shore-${zone}:`));
      expect(mark, zone).toBeDefined();
      const [id, where] = mark!.split(':');
      await mapSettled(page);
      const [wx, wy] = where!.split(',').map(Number);
      const x = wx! - Number(await game.getAttribute('data-cam-x'));
      const y = wy! - Number(await game.getAttribute('data-cam-y'));
      expect(x, `${zone} critter x`).toBeGreaterThan(60);
      expect(x, `${zone} critter x`).toBeLessThan(1120);
      expect(y, `${zone} critter y`).toBeGreaterThan(140);
      expect(y, `${zone} critter y`).toBeLessThan(780);
      await tapDesign(page, x, y);
      await expect(game).not.toHaveAttribute('data-home-critter', new RegExp(id!), { timeout: waitFor(30_000) });
      return id!;
    };
    const rocks = await findCritter('main');
    // Resting by the first game is remembered as the sands, not the trail's end behind it.
    await expect.poll(async () => (await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children[0].homeAt as string | undefined)), { timeout: waitFor(10_000) }).toBe('sands');
    // Open the east game on the sand (Tide Pool) so the far-east tide rocks come into view.
    await openHomeGame(page, 'shore/tide-pool-count', 'tide-pool-count');
    await page.waitForTimeout(500);
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-home-game', 'none');
    const pool = await findCritter('tide-rocks');
    await expect(game).not.toHaveAttribute('data-home-critter', /critter-shore-/);
    const me = () => page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children[0] as { homeAt?: string; finds: string[] });
    expect((await me()).finds).toEqual(expect.arrayContaining([rocks, pool]));

    // The guide rests among the games, and a reload starts back at the coast.
    await expect.poll(async () => (await me()).homeAt, { timeout: waitFor(10_000) }).toBe('sands');
    await page.goto('./');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-guide-at', atSands, { timeout: 1_500 });
    await expect(game).toHaveAttribute('data-world-tile', 'c1r0');
    await expect(game).not.toHaveAttribute('data-home-critter', /critter-shore-/);
    expect(errors).toEqual([]);
  });

  test('the ice pond answers a tap: the guide walks onto the ice and does a spinning pirouette with sparkles (C8, PANT-2049)', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    // Start with the guide resting at the plaza (the ring's north point), where the ice pond is in view.
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      saved.children[0].homeAt = 'plaza';
      localStorage.setItem('kla.progress', JSON.stringify(saved));
    });
    await page.goto('./');
    await expectScene(page, 'home');
    const game = page.locator('#game');
    const plaza = toScreen(TRAIL_NODES.plaza);
    await expect(game).toHaveAttribute('data-guide-at', `${Math.round(plaza.x)},${Math.round(plaza.y)}`, { timeout: waitFor(5_000) });
    await mapSettled(page);

    // The ice pond is listed among the world things.
    const entry = ((await game.getAttribute('data-world-things')) ?? '').split(' ').find((e) => e.startsWith('ice-pond/ice:'));
    expect(entry, 'the ice pond is listed').toBeDefined();
    const camX = Number(await game.getAttribute('data-cam-x'));
    const camY = Number(await game.getAttribute('data-cam-y'));
    const [x, y] = entry!.split(':')[1]!.split(',').map(Number);
    const p = { x: x! - camX, y: y! - camY };
    expect(p.x > 40 && p.x < 1140 && p.y > 130 && p.y < 790, `ice pond on screen at ${p.x},${p.y}`).toBe(true);

    // A tap on the ice pond triggers the spin reaction.
    await tapDesign(page, p.x, p.y);
    await expect(game).toHaveAttribute('data-things-moving', /ice-pond\/ice/);
    await expect(game).toHaveAttribute('data-things-tapped', /ice-pond\/ice/);

    // The guide walks to the pond (it moves from the plaza's north point).
    await expect.poll(async () => game.getAttribute('data-guide-at'), { timeout: waitFor(10_000) }).not.toBe(`${Math.round(plaza.x)},${Math.round(plaza.y)}`);

    // No card opens: the pirouette is just for fun.
    await expect(game).toHaveAttribute('data-card', 'none');

    // After the reaction is over, the ice pond can be tapped again.
    await expect(game).toHaveAttribute('data-things-moving', 'none', { timeout: waitFor(10_000) });
    expect(errors).toEqual([]);
  });

  test('the Dress-up House opens from its cottage, the guide walks in, and the door leads home', async ({ page }) => {
    test.setTimeout(waitFor(180_000));
    const errors: string[] = [];
    const outside: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (u.protocol === 'data:' || u.protocol === 'blob:') return;
      const here = new URL(page.url());
      if (here.href !== 'about:blank' && u.origin !== here.origin) outside.push(u.href);
    });
    const game = page.locator('#game');
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      saved.children[0].homeAt = 'house';
      localStorage.setItem('kla.progress', JSON.stringify(saved));
    });
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    const houseAt = toScreen(TRAIL_NODES.house);
    await expectGuideAtOrBeside(page, { x: Math.round(houseAt.x), y: Math.round(houseAt.y) });
    await mapSettled(page);
    await tapSign(page, 'house');
    await answerCard(page, 'go');
    await expectScene(page, 'world:house');
    await expect(game).toHaveAttribute('data-place', 'dress-up-house');
    const place = paintedPlace('house', 'main')!;
    await page.waitForTimeout(600);
    await tapDesign(page, 900, 740);
    await expect.poll(async () => game.getAttribute('data-guide-at'), { timeout: waitFor(15_000) }).toBe('900,740');
    await tapDesign(page, place.wayBack.x, place.wayBack.y);
    await expect(game).toHaveAttribute('data-scene', 'home', { timeout: waitFor(30_000) });
    expect(outside).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('in the Dress-up House each walker wears its own saved outfit: no mittens on Lantern, Nubbin keeps its winter mittens', async ({ page }) => {
    test.setTimeout(waitFor(180_000));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const game = page.locator('#game');
    const full = { hat: true, scarf: true, mittens: true };
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await page.evaluate((full) => {
      const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      saved.children[0].homeAt = 'house';
      saved.children[0].outfits = { lantern: full, nubbin: full };
      localStorage.setItem('kla.progress', JSON.stringify(saved));
    }, full);
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await mapSettled(page);
    await tapSign(page, 'house');
    await answerCard(page, 'go');
    await expectScene(page, 'world:house');
    // Lantern has no mitten art: its December outfit shows as the hat and scarf.
    await expect(game).toHaveAttribute('data-walker', 'lantern');
    await expect(game).toHaveAttribute('data-outfit', 'hat,scarf', { timeout: waitFor(10_000) });
    // Switching to Nubbin dresses Nubbin from its own save, mittens included (the old walker's layers do not carry over).
    const at = walkerTraySpot(walkChoices([FIRST_FRIEND_ID, 'wick', 'bramble', 'panda', 'ember']).indexOf('nubbin'));
    await page.waitForTimeout(600);
    await tapDesign(page, WALKER_SWITCH.main.x, WALKER_SWITCH.main.y);
    await expect(game).toHaveAttribute('data-walker-tray', /^open:/);
    await page.waitForTimeout(400);
    await tapDesign(page, at.x, at.y);
    await expect(game).toHaveAttribute('data-walker', 'nubbin', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-outfit', 'hat,scarf,mittens', { timeout: waitFor(10_000) });
    expect(errors).toEqual([]);
  });

  test('meeting Nubbin makes them a travel buddy saved on the device and restored on a fresh session (PANT-2143)', async ({ page }) => {
    const errors: string[] = [];
    const outside: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (req) => {
      const url = new URL(req.url());
      if ((url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') outside.push(req.url());
    });
    const game = page.locator('#game');
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await mapSettled(page);
    await expect(game).toHaveAttribute('data-buddy', '');
    await expect(game).toHaveAttribute('data-met-friends', '');

    const nubbin = friendsAtHome().find((f) => f.id === 'nubbin')!;
    const pos = toScreen(nubbin.at);
    const camX = Number(await game.getAttribute('data-cam-x'));
    const camY = Number(await game.getAttribute('data-cam-y'));
    // Tap Nubbin's body (slightly above feet y)
    await tapDesign(page, pos.x - camX, pos.y - camY - 40);

    await expect(game).toHaveAttribute('data-met-friends', 'nubbin', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-buddy', 'nubbin', { timeout: waitFor(10_000) });

    // Reload: fresh session restores the saved buddy and met friend from the device
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await expect(game).toHaveAttribute('data-met-friends', 'nubbin', { timeout: waitFor(10_000) });
    await expect(game).toHaveAttribute('data-buddy', 'nubbin', { timeout: waitFor(10_000) });

    expect(outside).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('the bottom-left walker switcher medallion opens on tap, switches the walker, and updates the guide portrait in other worlds', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const game = page.locator('#game');
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await mapSettled(page);
    await expect(game).toHaveAttribute('data-walker', 'lantern');
    await expect(game).toHaveAttribute('data-guide-picture', 'lantern');

    // Tap the bottom-left walker medallion and pick Nubbin (the second choice in the tray above it).
    await tapDesign(page, WALKER_SWITCH.main.x, WALKER_SWITCH.main.y);
    await expect(game).toHaveAttribute('data-walker-tray', /^open:/);
    await page.waitForTimeout(400); // the tray's pop-in
    await tapDesign(page, walkerTraySpot(1).x, walkerTraySpot(1).y);
    await expect(game).toHaveAttribute('data-walker-tray', 'closed');
    await expect(game).toHaveAttribute('data-walker', 'nubbin');
    await expect(game).toHaveAttribute('data-guide-picture', 'nubbin');

    // Entering an unpainted world keeps the chosen walker portrait instead of reverting to Lantern or the flat guide.
    await openMap(page);
    await tapMapPlace(page, 'letters');
    await expect(game).toHaveAttribute('data-map', '0');
    await expect(game).toHaveAttribute('data-card', 'letters', { timeout: waitFor(30_000) });
    await answerCard(page, 'go');
    await expectScene(page, 'world:letters:sprout-patch');
    await expect(game).toHaveAttribute('data-guide-picture', 'nubbin');
    expect(errors).toEqual([]);
  });
});

