/*
 * The screens the tap sweep visits, and how a child reaches each one (tools/taps/sweep.mjs).
 *
 * Every `reach(h)` starts from a fresh visit (no saved progress) and gets there with taps only, the way a
 * child does, reading the game's own data-* markers to know when it has arrived. It returns true, or a string
 * saying why it could not. Spots are in design px (1180 x 820) and come from src/core/layout.ts: HUD, BOOK,
 * and PATH_LANTERN. When those move, move them here too. The picture map says where its own pins are.
 */

/** src/core/layout.ts HUD (top bar) and PATH_LANTERN. */
export const HUD = { book: { x: 72, y: 70 }, map: { x: 214, y: 70 }, grownUp: { x: 1010, y: 64 }, pathLantern: { x: 1038, y: 754 } };
/** The signs that have a pin on the picture map (src/core/lantern/mapPins.ts), and the house. */
export const PIN_IDS = ['christmas', 'hanukkah', 'kwanzaa', 'letters', 'sounds', 'words', 'writing', 'mail', 'numbers', 'shapes', 'woods', 'shore', 'maker', 'calm', 'painting', 'house'];
/** Where a pin is on the open map: the game says (`data-map-pins`, "id:x,y ..."). */
async function pinAt(h, id) {
  const entry = ((await h.data('mapPins')) ?? '').split(' ').find((p) => p.startsWith(`${id}:`));
  const [x, y] = (entry?.split(':')[1] ?? '').split(',').map(Number);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}
/** src/core/layout.ts BOOK: the tab strip (slot i at x 74 + 86 i, y 188) and the play pages' column. */
const BOOK = {
  slot: (i) => ({ x: 74 + 86 * i, y: 188 }),
  mineTab: { x: 74, y: 532 },
  column: (i) => ({ x: 74, y: 188 + 86 * i }),
};

/** The home map's signs and where they are in map px (`data-signs`: "id:x,y ..."). */
async function signs(h) {
  const raw = (await h.data('signs')) ?? '';
  return Object.fromEntries(
    raw
      .split(' ')
      .filter(Boolean)
      .map((e) => {
        const [id, at] = e.split(':');
        const [x, y] = (at ?? '').split(',').map(Number);
        return [id, { x, y }];
      }),
  );
}

/** Where a map point is on the page now (camera at data-cam-x/y; the home map is drawn 1:1 in design px). */
async function onScreen(h, pt) {
  const camX = Number(await h.data('camX'));
  const camY = Number(await h.data('camY'));
  const box = await h.canvasBox();
  const k = box.width / 1180;
  return { x: (pt.x - camX) * k, y: (pt.y - camY) * k, k };
}

/**
 * Walk the guide until map point `pt` is well inside the screen: tap open snow toward it (never on
 * something tappable, never under the top bar or today's path's lantern), a few times.
 */
async function walkUntilShown(h, pt, tries = 12) {
  for (let i = 0; i < tries; i++) {
    const s = await onScreen(h, pt);
    if (s.x > 300 * s.k && s.x < 880 * s.k && s.y > 220 * s.k && s.y < 640 * s.k) return true;
    let x = Math.min(1080, Math.max(100, s.x / s.k));
    let y = Math.min(660, Math.max(190, s.y / s.k));
    // A spot nothing interactive takes, near the wanted one.
    const free = await h.page.evaluate(
      ([x0, y0, k]) => {
        for (let r = 0; r <= 160; r += 20) {
          for (let a = 0; a < 8; a++) {
            const x = x0 + Math.cos((a * Math.PI) / 4) * r;
            const y = y0 + Math.sin((a * Math.PI) / 4) * r;
            if (x < 90 || x > 1090 || y < 180 || y > 680) continue;
            if (!window.__tapProbe.receiverAt(x * k, y * k)) return { x, y };
            if (r === 0) break;
          }
        }
        return null;
      },
      [x, y, s.k],
    );
    if (free) ({ x, y } = free);
    await h.tapDesign(x, y);
    await h.wait(900);
    await h.waitData('walkTarget', (v) => v === null || v === 'none', 12_000);
    await h.settled(4000);
  }
  const s = await onScreen(h, pt);
  return s.x > 60 * s.k && s.x < 1120 * s.k && s.y > 140 * s.k && s.y < 760 * s.k;
}

async function home(h) {
  await h.load();
  if ((await h.data('scene')) !== 'home') return `opened on ${await h.data('scene')}, not the home map`;
  await h.unlock();
  return true;
}

/** Where the camera was when the home screen was reached: a tap that walks the guide far away means a fresh visit. */
let startCam = null;
async function homeStart(h) {
  const ok = await home(h);
  if (ok === true) startCam = { x: Number(await h.data('camX')), y: Number(await h.data('camY')) };
  return ok;
}
async function nearStart(h) {
  if (!startCam) return true;
  const x = Number(await h.data('camX'));
  const y = Number(await h.data('camY'));
  return Math.hypot(x - startCam.x, y - startCam.y) < 200;
}

async function openMap(h) {
  const ok = await home(h);
  if (ok !== true) return ok;
  await h.tapDesign(HUD.map.x, HUD.map.y);
  if ((await h.waitData('map', (v) => v === '1', 8000)) === null) return 'the map button did not open the map';
  if ((await h.waitData('mapSheet', (v) => v === 'open', 8000)) === null) return 'the map did not finish opening';
  await h.wait(800);
  return true;
}

async function openMapCard(h, id) {
  const ok = await openMap(h);
  if (ok !== true) return ok;
  const pin = await pinAt(h, id);
  if (!pin) return `no ${id} pin on the map`;
  await h.tapDesign(pin.x, pin.y);
  if ((await h.waitData('mapCardSheet', (v) => v === 'open', 8000)) === null) return `the ${id} pin did not raise its card`;
  await h.wait(600);
  return true;
}

/** A place: its pin on the map, the card's go button, then the "go in?" card at the place on the home map. */
async function openPlace(h, id) {
  const ok = await openMapCard(h, id);
  if (ok !== true) return ok;
  const go = await h.waitData('mapPeekGo', (v) => !!v && v.includes(','), 5000);
  if (!go) return 'the place card has no go button';
  const [gx, gy] = go.split(',').map(Number);
  await h.tapDesign(gx, gy);
  const scene = await h.waitData('scene', (v) => !!v && v.startsWith('world:'), 6000);
  if (!scene) {
    await h.waitData('map', (v) => v !== '1', 8000);
    const card = await h.waitData('card', (v) => v === id, 30_000);
    if (!card) {
      if (((await h.data('homeGames')) ?? '').includes(`${id}/`)) return `its games are on the home map (swept with home:${id})`;
      return `no "go in?" card at ${id}`;
    }
    await h.wait(500);
    const [cx, cy] = ((await h.data('cardGo')) ?? '').split(',').map(Number);
    await h.tapDesign(cx, cy);
    if (!(await h.waitData('scene', (v) => !!v && v.startsWith('world:'), 20_000))) return `the card's go did not open ${id}`;
  }
  await h.wait(3000);
  await h.waitData('welcome', (v) => v !== 'pending', 15_000);
  return true;
}

/** Which book page shows: the page, its place, the finds page and the play page together. */
async function bookAt(h) {
  return `${await h.data('bookPage')}|${await h.data('bookPlace')}|${await h.data('bookSub')}|${await h.data('playPage')}`;
}

/** The sticker book, then each tab in `tabs` in turn (each must turn the page). */
async function openBook(h, ...tabs) {
  const ok = await home(h);
  if (ok !== true) return ok;
  await h.tapDesign(HUD.book.x, HUD.book.y);
  if ((await h.waitData('book', (v) => v === 'open', 8000)) === null) return 'the book button did not open the book';
  await h.waitData('playReady', (v) => v === 'yes', 8000);
  await h.wait(600);
  for (const tab of tabs) {
    const before = await bookAt(h);
    await h.tapDesign(tab.x, tab.y);
    const end = Date.now() + 6000;
    while (Date.now() < end && (await bookAt(h)) === before) await h.wait(200);
    if ((await bookAt(h)) === before) return `the tab at ${tab.x},${tab.y} did not turn the page`;
    await h.wait(800);
  }
  return true;
}

/**
 * A home stop: the home map with one place's sign on screen. The guide gets there the way the picture map
 * takes a child (the place's pin, the card's go: the guide is set down at the place and its "go in?" card asks;
 * "stay" puts the card away), or, for a place the map does not walk to, by walking.
 */
function homeStop(id) {
  let target = null;
  const shown = async (h) => {
    if (!target) return false;
    const s = await onScreen(h, target);
    return s.x > 40 * s.k && s.x < 1140 * s.k && s.y > 40 * s.k && s.y < 790 * s.k;
  };
  return {
    id: `home:${id}`,
    title: `Home map, at ${id}'s sign`,
    home: true,
    reach: async (h) => {
      const ok = await home(h);
      if (ok !== true) return ok;
      target = (await signs(h))[id];
      if (!target) return `no ${id} sign on the home map`;
      if (id !== 'house') {
        await h.tapDesign(HUD.map.x, HUD.map.y);
        const open = (await h.waitData('mapSheet', (v) => v === 'open', 10_000)) !== null;
        const pin = open ? await pinAt(h, id) : null;
        if (pin) {
          await h.tapDesign(pin.x, pin.y);
          const go = await h.waitData('mapPeekGo', (v) => !!v && v.includes(','), 8000);
          if (go) {
            await h.wait(400);
            const [gx, gy] = go.split(',').map(Number);
            await h.tapDesign(gx, gy);
            await h.waitData('map', (v) => v !== '1', 8000);
            // A place with an inside asks "go in?": stay. A place whose games are on the map just shows them.
            const card = await h.waitData('card', (v) => v === id, 20_000);
            if (card) {
              await h.wait(500);
              const [sx, sy] = ((await h.data('cardStay')) ?? '').split(',').map(Number);
              await h.tapDesign(sx, sy);
              await h.waitData('card', (v) => v === 'none', 5000);
            }
            await h.settled();
            await h.wait(800);
          }
        }
      }
      if (await shown(h)) return true;
      return (await walkUntilShown(h, target)) ? true : `could not get to ${id}`;
    },
    /** Still at the stop? (A tap may have walked the guide away; then the stop is reached again.) */
    atStop: (h) => shown(h),
    collectGames,
  };
}

/** After a tap: if a game's card opened, remember how to open that game from this screen. */
async function collectGames(h, thing, entry, found) {
  const card = (await h.data('gameCard')) ?? 'none';
  if (card === 'none' || found.games.some((g) => g.card === card)) return;
  found.games.push({ card, from: this?.id ?? entry.from, thingKey: entry.key, thing: { type: thing.type, name: thing.name, texture: thing.texture, box: thing.box } });
}

function screen(id, title, reach, extra = {}) {
  return { id, title, reach, ...extra };
}

/** The signs with a room to go into: not the house (a wardrobe, no games), nor the painting orchard (its games stand on the map). */
const PLACES = PIN_IDS.filter((id) => id !== 'house' && id !== 'painting');
const HOME_STOPS = PIN_IDS;

export const SCREENS = [
  screen('home', 'Home map, where a visit starts', homeStart, { home: true, collectGames, atStop: nearStart }),
  ...HOME_STOPS.map(homeStop),
  screen('map', 'The picture map', openMap),
  screen('map-card:letters', "A place's card on the map (Letter Garden)", (h) => openMapCard(h, 'letters')),
  screen('map-card:house', "The house's card on the map", (h) => openMapCard(h, 'house')),
  ...PLACES.map((id) => screen(`place:${id}`, `Inside ${id}`, (h) => openPlace(h, id), { collectGames })),
  screen('book:play', 'Sticker book: play pages', (h) => openBook(h)),
  screen('book:page2', 'Sticker book: second play page', (h) => openBook(h, BOOK.column(2))),
  screen('book:stickers', 'Sticker book: my stickers', (h) => openBook(h, BOOK.mineTab)),
  screen('book:place', "Sticker book: a place's page", (h) => openBook(h, BOOK.mineTab, BOOK.slot(2))),
  screen('book:home', "Sticker book: home's page", (h) => openBook(h, BOOK.mineTab, BOOK.slot(11))),
  screen('book:finds', 'Sticker book: the finds basket', (h) => openBook(h, BOOK.mineTab, BOOK.slot(12))),
  screen('path', "Today's path", async (h) => {
    const ok = await home(h);
    if (ok !== true) return ok;
    await h.tapDesign(HUD.pathLantern.x, HUD.pathLantern.y);
    if ((await h.waitData('trail', (v) => v === 'open', 8000)) === null) return "today's path did not open";
    await h.wait(1500);
    return true;
  }),
  screen('gate', "The grown-ups' gate", async (h) => {
    const ok = await home(h);
    if (ok !== true) return ok;
    await h.tapDesign(HUD.grownUp.x, HUD.grownUp.y);
    if ((await h.waitData('parent', (v) => v === 'gate', 8000)) === null) return 'the padlock did not open the gate';
    await h.wait(1000);
    return true;
  }),
  // Every game whose card opened during the sweep above, opened from where it was found.
  {
    id: 'game:*',
    expand: (found) =>
      found.games.map((g) => {
        const parent = SCREENS.find((s) => s.id === g.from);
        return screen(`game:${g.card}`, `Game start screen: ${g.card}`, async (h) => {
          if (!parent) return `no screen ${g.from}`;
          const ok = await parent.reach(h, found);
          if (ok !== true) return ok;
          await h.settled();
          const list = await h.page.evaluate(() => window.__tapProbe.list());
          const t = g.thing;
          const sign = list.targets.find((x) => x.type === t.type && x.name === t.name && x.texture === t.texture && Math.abs(x.box.x - t.box.x) < 80 && Math.abs(x.box.y - t.box.y) < 80);
          if (!sign) return 'its sign was not found again';
          await h.tapPage(sign.tapAt.x, sign.tapAt.y);
          if (!(await h.waitData('gameCard', (v) => v === g.card, 25_000))) return 'its card did not open again';
          await h.wait(500);
          const [gx, gy] = ((await h.data('gameCardGo')) ?? '').split(',').map(Number);
          await h.tapDesign(gx, gy);
          if (!(await h.waitData('activity', (v) => !!v && v !== 'none', 25_000))) return 'the game did not open';
          await h.wait(2500);
          return true;
        });
      }),
  },
];

/** How the screens get places, for other sweeps (tools/layout/screens.mjs). */
export { home, openMap, openMapCard, openPlace, openBook, BOOK };

/** Bind collectGames' `this` to its screen, so a game remembers where it was found. */
for (const s of SCREENS) if (s.collectGames) s.collectGames = collectGames.bind(s);

export function screenIds() {
  return SCREENS.map((s) => s.id);
}
