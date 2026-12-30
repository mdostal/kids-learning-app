/*
 * The screens the layout sweep measures (tools/layout/sweep.mjs).
 *
 * Every screen the tap sweep reaches (tools/taps/screens.mjs: the home map at each place's sign, the picture map
 * and its cards, each place, the sticker book's pages, today's path, the grown-ups' gate), reached the same way,
 * and the screens a layout check needs beside them:
 *   - grownups:<tab>    the grown-ups area past the gate, each tab, and the progress page;
 *   - captions          the caption bubble (the sound off, a line spoken: the map card's question);
 *   - update-bar        the "new version" bar, shown with its longest words (src/ui/updateBar.ts);
 *   - game:<place>/<id> every game on the picture map's place cards (each room's tiles), opened from its tile.
 *                       Measured again after its tutorial (game:...+play) when one shows first.
 * The games are found by opening each place's card once (`discoverGames`), so a new game is measured without
 * a change here.
 */
import { home, HUD, openMapCard, PIN_IDS, SCREENS as TAP_SCREENS } from '../taps/screens.mjs';

/** Pass the grown-ups' gate the way a parent does: hold the button, then type the sum (tests/e2e/helpers.ts passGate). */
async function passGate(h) {
  const { page } = h;
  const hold = page.locator('#parent .p-hold');
  const box = await hold.boundingBox();
  if (!box) return 'no hold button on the gate';
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const sum = await page
    .locator('#parent .p-sum')
    .waitFor({ state: 'visible', timeout: 15_000 })
    .then(
      () => true,
      () => false,
    );
  await page.mouse.up();
  if (!sum) return 'holding the gate button did not ask the sum';
  const text = (await page.locator('#parent .p-sum').textContent()) ?? '';
  const m = text.match(/What is (\d+) \+ (\d+) \+ (\d+)\?/);
  if (!m) return `the gate asked "${text}"`;
  for (const d of String(Number(m[1]) + Number(m[2]) + Number(m[3]))) await page.locator('#parent .p-num-key', { hasText: new RegExp(`^${d}$`) }).click();
  if ((await h.waitData('parent', (v) => v === 'settings', 8000)) === null) return 'the sum did not open the grown-ups area';
  await h.wait(600);
  return true;
}

function grownUps(tab) {
  return {
    id: `grownups:${tab}`,
    title: tab === 'progress' ? 'Grown-ups area: progress' : `Grown-ups area: the ${tab} tab`,
    reach: async (h) => {
      const gate = TAP_SCREENS.find((s) => s.id === 'gate');
      const ok = await gate.reach(h);
      if (ok !== true) return ok;
      const passed = await passGate(h);
      if (passed !== true) return passed;
      if (tab === 'progress') {
        await h.page.locator('#parent [data-tab="kids"]').click();
        await h.page.locator('#parent [data-view="progress"]').click();
        if ((await h.waitData('parent', (v) => v === 'progress', 8000)) === null) return 'See progress did not open';
      } else {
        const btn = h.page.locator(`#parent [data-tab="${tab}"]`);
        if (!(await btn.count())) return `no ${tab} tab`;
        await btn.click();
        if ((await h.waitData('parentTab', (v) => v === tab, 8000)) === null) return `the ${tab} tab did not open`;
      }
      await h.wait(600);
      return true;
    },
  };
}

const captions = {
  id: 'captions',
  title: 'Caption bubble (sound off, a line spoken)',
  reach: async (h) => {
    const ok = await home(h);
    if (ok !== true) return ok;
    await h.tapDesign(1116, 64); // src/core/layout.ts HUD.mute
    if ((await h.waitData('muted', (v) => v === '1', 6000)) === null) return 'the sound button did not turn the sound off';
    const card = await openMapCard(h, 'letters');
    if (card !== true) return card;
    if ((await h.waitData('caption', (v) => !!v && v !== 'none', 10_000)) === null) return 'no caption showed';
    await h.wait(400);
    return true;
  },
};

const updateBar = {
  id: 'update-bar',
  title: 'The "new version" bar',
  reach: async (h) => {
    const ok = await home(h);
    if (ok !== true) return ok;
    // The bar shows only when a new version waits; here it is shown with its longest words (src/ui/updateBar.ts).
    const shown = await h.page.evaluate(() => {
      let bar = document.getElementById('update-bar');
      // With the service worker blocked (as every sweep runs) src/pwa.ts does not put the bar on the page: the same
      // markup is put there, so the bar is measured with the page's own styles.
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'update-bar';
        bar.setAttribute('role', 'status');
        bar.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2-5"/><path d="M5 4v4h4"/></svg><span class="ub-say"></span><button type="button" class="ub-btn"></button>';
        document.body.append(bar);
      }
      bar.dataset.state = 'getting';
      bar.hidden = false;
      const say = bar.querySelector('.ub-say');
      const btn = bar.querySelector('.ub-btn');
      if (say) say.textContent = 'New version on its way';
      if (btn) btn.textContent = 'Update';
      return true;
    });
    if (!shown) return 'could not show the update bar';
    await h.wait(300);
    return true;
  },
};

/** The picture map's place pins (the house's card has one tile, its wardrobe: not a game). */
const PLACES = PIN_IDS.filter((id) => id !== 'house');
/** The world behind a sign, which its card's rooms and tiles are named after (`HOME_SPOTS` placeId): four signs open a room of another place, and the painting orchard's games are Cloud Meadow's. */
const worldOf = (sign) => ({ sounds: 'letters', words: 'letters', mail: 'writing', shapes: 'numbers', painting: 'calm' })[sign] ?? sign;

/** Named things on the page now: { name, x, y } (page px, where a finger taps it) for names matching `re`. */
async function named(h, re) {
  const list = await h.page.evaluate(() => window.__tapProbe.list());
  return (list.targets || []).filter((t) => re.test(t.name)).map((t) => ({ name: t.name, x: t.tapAt.x, y: t.tapAt.y }));
}

/** Open place `place`'s card on the map, then its room `zone` (when the card has rooms). */
async function openRoom(h, place, zone) {
  const ok = await openMapCard(h, place);
  if (ok !== true) return ok;
  if (zone && (await h.data('mapRooms')) !== `${place}:${zone}`) {
    const [room] = await named(h, new RegExp(`^map-room-${worldOf(place)}-${zone}$`));
    if (!room) return `no ${zone} room on the ${place} card`;
    await h.tapPage(room.x, room.y);
    if ((await h.waitData('mapRooms', (v) => v === `${place}:${zone}`, 8000)) === null) return `the ${zone} room did not open`;
    await h.wait(600);
  }
  return true;
}

/**
 * Find every game on the map's place cards: for each place, its rooms and each room's tiles.
 * Returns [{ place, zone, id }].
 */
export async function discoverGames(h, places = PLACES, log = () => undefined) {
  const games = [];
  for (const place of places) {
    const ok = await openMapCard(h, place);
    if (ok !== true) {
      log(`  ${place}: ${ok}`);
      continue;
    }
    const rooms = (await named(h, new RegExp(`^map-room-${worldOf(place)}-`))).map((r) => r.name.slice(`map-room-${worldOf(place)}-`.length));
    const openNow = () => h.data('mapRooms').then((v) => (v ?? '').split(':')[1] ?? null);
    const order = rooms.length ? rooms : [await openNow()];
    for (const zone of order) {
      if (rooms.length && zone !== (await openNow())) {
        const r = await openRoom(h, place, zone);
        if (r !== true) {
          log(`  ${place}/${zone}: ${r}`);
          continue;
        }
      }
      const tiles = ((await h.data('mapTiles')) ?? '').split(' ').filter((t) => t && t !== 'house');
      for (const id of tiles) games.push({ place, zone: rooms.length ? zone : null, id });
    }
    log(`  ${place}: ${order.length} room(s), ${games.filter((g) => g.place === place).length} game(s)`);
  }
  return games;
}

export function gameScreen(g) {
  return {
    id: `game:${g.place}/${g.id}`,
    title: `Game: ${g.place}/${g.id}${g.zone ? ` (${g.zone})` : ''}`,
    game: true,
    reach: async (h) => {
      const ok = await openRoom(h, g.place, g.zone);
      if (ok !== true) return ok;
      const [tile] = await named(h, new RegExp(`^map-activity-${worldOf(g.place)}-${g.id}$`));
      if (!tile) return 'its tile is not on the card';
      await h.tapPage(tile.x, tile.y);
      if (!(await h.waitData('activity', (v) => !!v && v !== 'none', 25_000))) return 'the game did not open';
      // A first visit's tutorial (TutorialOverlay, mode auto) puts itself away a few seconds after its demo, so it is
      // measured as soon as it shows, without the usual wait for the screen to settle; the game is measured next.
      h.sawTutorial = await h.waitData('tutorial', (v) => !!v && v !== 'none', 4_000);
      if (h.sawTutorial) {
        h.measureNow = true;
        await h.wait(600);
      } else await h.wait(2500);
      return true;
    },
    /** After the first look: when a tutorial showed first, it is put away (a tap, if it is still up) and the game itself is measured. */
    next: async (h) => {
      if (!h.sawTutorial) return null;
      const tut = await h.data('tutorial');
      // Its "Let's play!" (TUTORIAL_CARD.controls.play in src/core/tutorials.ts): a tap on the card itself closes nothing.
      if (tut && tut !== 'none') await h.tapDesign(795, 712);
      await h.waitData('tutorial', (v) => !v || v === 'none', 15_000);
      await h.settled(4000);
      await h.wait(1000);
      return 'play';
    },
  };
}

export const SCREENS = [...TAP_SCREENS.filter((s) => !s.expand), ...['kids', 'learning', 'jump', 'lock', 'device', 'progress'].map(grownUps), captions, updateBar];

export { HUD };

/** Screen groups, to split a long sweep into runs (`--screens <group>`). */
export const GROUPS = {
  home: (id) => id === 'home' || id.startsWith('home:'),
  sheets: (id) => /^(map|map-card|book|path|gate|grownups|captions|update-bar)/.test(id),
  places: (id) => id.startsWith('place:'),
  games: (id) => id.startsWith('game:'),
  /** The page overlays over the game: what changes with the window's size. */
  overlays: (id) => /^(path|gate|grownups|captions|update-bar)/.test(id),
};
