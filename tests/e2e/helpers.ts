import { waitFor } from './test';
import { expect, type Page } from '@playwright/test';
import { BOOK, HUD, PATH_LANTERN } from '../../src/core/layout';
import { whoRow } from '../../src/core/whoLayout';

export const DESIGN = { width: 1180, height: 820 };

/** Tap a point given in game design pixels, whatever size the canvas is scaled to. */
export async function tapDesign(page: Page, x: number, y: number): Promise<void> {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('canvas not found');
  await page.touchscreen.tap(box.x + (x / DESIGN.width) * box.width, box.y + (y / DESIGN.height) * box.height);
}

/** On "Who is playing?" with this many children: tap the badge of child `i` (0 is the first). */
export async function tapWho(page: Page, children: number, i: number): Promise<void> {
  const { x, y } = whoRow(children).at[i];
  await tapDesign(page, x, y);
}

/**
 * Press a point and lift after `holdMs`, as a finger does: the press and the lift reach the page
 * as two events with time between them. `tapDesign` sends both at once, usually inside one frame,
 * so it cannot show what a lift does to something the press opened. Given a step in place of a
 * time, the finger stays down until the step is done (a finger resting while a wait ends).
 */
export async function holdDesign(page: Page, x: number, y: number, holdMs: number | (() => Promise<void>) = 150): Promise<void> {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('canvas not found');
  const at = { x: box.x + (x / DESIGN.width) * box.width, y: box.y + (y / DESIGN.height) * box.height };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  try {
    if (typeof holdMs === 'number') await page.waitForTimeout(holdMs);
    else await holdMs();
  } finally {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  }
}

/**
 * The sticker book opens on its play pages (sticker-playscape); this taps the column's "my stickers"
 * tab, which leads to the place pages and the finds basket. Does nothing when they already show.
 */
export async function toMyStickers(page: Page): Promise<void> {
  const game = page.locator('#game');
  if ((await game.getAttribute('data-book-page')) !== 'play') return;
  await expect(game).toHaveAttribute('data-play-ready', 'yes', { timeout: waitFor(10_000) });
  await tapDesign(page, BOOK.mineTab.x, BOOK.mineTab.y);
  await expect(game).toHaveAttribute('data-book-page', 'stickers', { timeout: waitFor(5_000) });
}

/** Keeps the pitch of every note the page plays, from before it loads; `notes` reads them. */
export async function recordNotes(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __notes: number[]; AudioContext: typeof AudioContext };
    w.__notes = [];
    const Real = w.AudioContext;
    w.AudioContext = class extends Real {
      createOscillator(): OscillatorNode {
        const osc = super.createOscillator();
        const set = osc.frequency.setValueAtTime.bind(osc.frequency);
        osc.frequency.setValueAtTime = (v: number, t: number) => (w.__notes.push(v), set(v, t));
        return osc;
      }
    };
  });
}
export const notes = (page: Page): Promise<number[]> => page.evaluate(() => (window as unknown as { __notes: number[] }).__notes);

/** Counts AudioContext constructions so tests can prove there is no sound before the first tap. */
export async function countAudioContexts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __audioContexts: number; AudioContext: typeof AudioContext };
    w.__audioContexts = 0;
    const Real = w.AudioContext;
    w.AudioContext = class extends Real {
      constructor(opts?: AudioContextOptions) {
        super(opts);
        w.__audioContexts++;
      }
    };
  });
}

export async function audioContexts(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __audioContexts: number }).__audioContexts);
}

export async function expectScene(page: Page, scene: string): Promise<void> {
  await expect(page.locator('#game')).toHaveAttribute('data-scene', scene, { timeout: waitFor(45_000) });
}

/** The arrow sign to the next zone, at the bottom right of every zone that has one. */
export const SIGN_NEXT = { x: 1110, y: 795 };

/** The Letter Garden's zones in walking order: the Reading Cabin first since PANT-2636, then the Sprout Patch. */
const LETTER_ZONES = ['world:letters', 'world:letters:sprout-patch', 'world:letters:block-bridge', 'world:letters:picture-pond', 'world:letters:word-tree'];
/** The Sprout Patch's games, opened from the Reading Cabin by walking one zone on first. */
const SPROUT_PATCH_KINDS = new Set(['find-letter', 'letter-pairs', 'letter-sounds', 'abc-train', 'look-find', 'hush-song']);

/**
 * Follow the next arrow sign (or a painted exit) one zone along, to `scene` (or to whichever zone is next when
 * `scene` is null). The sign is tapped again only while the old zone is still showing and
 * Nubbin hasn't reached the sign: a retap that landed once the new zone was up would walk
 * straight on to the zone after it.
 */
export async function walkToZone(page: Page, scene: string | null, exit = SIGN_NEXT): Promise<void> {
  const game = page.locator('#game');
  const from = await game.getAttribute('data-scene');
  if (from === scene) return;
  // In the Letter Garden, a zone further on is reached one sign at a time.
  const a = LETTER_ZONES.indexOf(from ?? '');
  const b = LETTER_ZONES.indexOf(scene ?? '');
  if (a >= 0 && b > a + 1) {
    await walkToZone(page, LETTER_ZONES[b - 1]);
    await walkToZone(page, scene);
    return;
  }
  await expect(async () => {
    const now = await game.getAttribute('data-scene');
    if (now === from && (await game.getAttribute('data-leaving')) !== 'yes') await tapDesign(page, exit.x, exit.y);
    if (scene) await expect(game).toHaveAttribute('data-scene', scene, { timeout: 3_000 });
    else await expect(game).not.toHaveAttribute('data-scene', from ?? '', { timeout: 3_000 });
  }).toPass({ timeout: waitFor(20_000) });
  await welcomed(page);
}

/**
 * Wait until a world's welcome line has had its turn (said a moment after arriving, on the game
 * clock). A sign tapped before that has its game's name said instead, and the welcome is skipped:
 * right for a child in a hurry, but a test that checks the welcome must not race it.
 */
export async function welcomed(page: Page): Promise<void> {
  await expect(page.locator('#game')).not.toHaveAttribute('data-welcome', 'pending', { timeout: waitFor(15_000) });
}

/**
 * Replaces speech synthesis with a recorder so tests can check what the guide says, and when.
 * Each utterance ends after 300 ms, or with `hold` it lasts until the test calls `endSpeech`
 * (a timed end can pass before a check on a loaded machine sees the guide speaking).
 */
export async function recordSpeech(page: Page, opts: { hold?: boolean } = {}): Promise<void> {
  await page.addInitScript((hold) => {
    const w = window as unknown as { __spoken: string[]; __held: SpeechSynthesisUtterance[] };
    w.__spoken = [];
    w.__held = [];
    const synth = {
      speak(u: SpeechSynthesisUtterance) {
        w.__spoken.push(u.text);
        if (hold) w.__held.push(u);
        else setTimeout(() => u.onend?.(new Event('end') as SpeechSynthesisEvent), 300);
      },
      cancel() {},
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  }, opts.hold ?? false);
}

/** Ends every utterance held by `recordSpeech(page, { hold: true })`. */
export async function endSpeech(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __held: SpeechSynthesisUtterance[] };
    w.__held.splice(0).forEach((u) => u.onend?.(new Event('end') as SpeechSynthesisEvent));
  });
}

export async function spoken(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);
}

/** Design-pixel spots used by several tests. The top bar's come from src/core/layout.ts HUD, so a layout change moves the taps with it. */
export const SPOTS = {
  homeDoor: { x: 140, y: 540 },
  /** The Letter Garden's find-the-letter flower and letter pairs, in the Sprout Patch (openSign walks there): quick activities that earn a star. */
  star1: { x: 190, y: 690 },
  star2: { x: 560, y: 520 },
  book: HUD.book,
  /** The book's "put it away" chevron, on a right-handed child's side (the default). */
  bookClose: BOOK.close.right,
  map: HUD.map,
  /** The map's "put it away" chevron: the book's spot, on a right-handed child's side (ui-redo slice 3). */
  mapClose: BOOK.close.right,
  /** Today's path's lantern, bottom right of the home map. */
  pathLantern: PATH_LANTERN,
  grownUp: HUD.grownUp,
  mute: HUD.mute,
} as const;

/**
 * Turn on the grown-ups' "Words on signs" (off by default, triage t-008) for the child playing, before
 * every load of the page, for a test about the home map's word labels.
 */
export async function signWordsOn(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('kla.progress') ?? 'null') ?? { v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [] }] };
      const child = saved.children.find((c: { id: string }) => c.id === saved.current) ?? saved.children[0];
      child.signWords = true;
      localStorage.setItem('kla.progress', JSON.stringify(saved));
    } catch {
      // No storage: the words stay off and the test says so.
    }
  });
}

export async function tapSpot(page: Page, spot: { x: number; y: number }): Promise<void> {
  await tapDesign(page, spot.x, spot.y);
}

/** Pass the grown-up gate like a parent would: hold the button 3 seconds, then type the sum's answer. */
export async function passGate(page: Page): Promise<void> {
  const game = page.locator('#game');
  await expect(game).toHaveAttribute('data-parent', 'gate');
  const hold = page.locator('#parent .p-hold');
  const box = (await hold.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.locator('#parent .p-sum')).toBeVisible({ timeout: waitFor(6_000) });
  await page.mouse.up();
  const text = (await page.locator('#parent .p-sum').textContent())!;
  const [, a, b, c] = /What is (\d+) \+ (\d+) \+ (\d+)\?/.exec(text)!;
  for (const d of String(Number(a) + Number(b) + Number(c))) {
    await page.locator('#parent .p-num-key', { hasText: new RegExp(`^${d}$`) }).click();
  }
  await expect(game).toHaveAttribute('data-parent', 'settings');
}

/** Play an open activity to the end by tapping the right answer the game marks in data-target. */
export async function playToEnd(page: Page, kind: string, maxTaps = 120): Promise<void> {
  const game = page.locator('#game');
  for (let i = 0; i < maxTaps; i++) {
    if ((await game.getAttribute('data-activity')) !== `${kind}:play`) break;
    if (kind === 'syllable-clap') {
      await clapOnce(page);
      continue;
    }
    const target = await game.getAttribute('data-target');
    if (target) {
      const [x, y] = target.split(',').map(Number);
      await tapDesign(page, x, y);
    }
    await page.waitForTimeout(450);
  }
  // A finished activity closes after its done line, or at the latest 12 s later on the game clock,
  // which on a loaded box runs about 2.5 times slower than the wall clock.
  await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(35_000) });
}

/**
 * One try of syllable clap: tap the drum once per beat, back to back, then wait for the check.
 * The game checks the count a second after the last tap, so the taps go out without the usual
 * pause between them: on a loaded box, a pause plus a slow tap passed that second and every
 * try was checked as one tap, so the game never ended.
 */
async function clapOnce(page: Page): Promise<void> {
  const game = page.locator('#game');
  const target = await game.getAttribute('data-target');
  const beats = Number(await game.getAttribute('data-beats'));
  const taps = Number((await game.getAttribute('data-taps')) ?? 0); // unset until the first tap
  if (!target || !(beats > 0) || taps !== 0) {
    await page.waitForTimeout(450); // between words, or a check still to come
    return;
  }
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('canvas not found');
  const [x, y] = target.split(',').map(Number);
  const at = { x: box.x + (x / DESIGN.width) * box.width, y: box.y + (y / DESIGN.height) * box.height };
  for (let b = 0; b < beats; b++) await page.touchscreen.tap(at.x, at.y);
  // Wait for the check: the taps go back to 0, or the game moves on.
  await expect
    .poll(async () => Number((await game.getAttribute('data-taps')) ?? 0) === 0 || (await game.getAttribute('data-activity')) !== 'syllable-clap:play', { timeout: waitFor(10_000) })
    .toBe(true)
    .catch(() => undefined);
}

/** Open an activity spot in a world and wait for it to start. */
export async function openActivity(page: Page, spot: { x: number; y: number }, kind: string): Promise<void> {
  await openSign(page, spot, kind);
}

/**
 * Open a game from its sign: tap the sign until its name card shows (a tap that lands while
 * the guide is still walking in is ignored), then tap Play on the card.
 */
export async function openSign(page: Page, at: { x: number; y: number }, kind: string): Promise<void> {
  const game = page.locator('#game');
  if (SPROUT_PATCH_KINDS.has(kind) && (await game.getAttribute('data-scene')) === 'world:letters') await walkToZone(page, 'world:letters:sprout-patch');
  await expect(async () => {
    const card = (await game.getAttribute('data-game-card')) ?? 'none';
    const now = (await game.getAttribute('data-activity')) ?? 'none';
    // Tap only while nothing is open: a tap on the card's shade means Not now.
    if ((card === 'none' || card === '') && (now === 'none' || now === '')) await tapDesign(page, at.x, at.y);
    await expect(game).not.toHaveAttribute('data-game-card', /^(none)?$/, { timeout: 3_000 });
  }).toPass({ timeout: waitFor(30_000) });
  await answerGameCard(page, 'go');
  await expect(game).toHaveAttribute('data-activity', `${kind}:play`, { timeout: waitFor(10_000) });
}

/**
 * Wait for a game sign's name card (W21c, PANT-1832: the guide walks over first) and tap
 * Play ('go') or Not now ('stay'). Returns the name the card showed.
 */
export async function answerGameCard(page: Page, answer: 'go' | 'stay'): Promise<string> {
  const game = page.locator('#game');
  await expect(game).not.toHaveAttribute('data-game-card', /^(none)?$/, { timeout: waitFor(30_000) });
  await page.waitForTimeout(250); // the card fades in
  const name = (await game.getAttribute('data-game-card-name')) ?? '';
  const at = (await game.getAttribute(answer === 'go' ? 'data-game-card-go' : 'data-game-card-stay')) ?? '';
  const [x, y] = at.split(',').map(Number);
  if (x === undefined || y === undefined || Number.isNaN(x) || Number.isNaN(y)) throw new Error('the game card is not open');
  await tapDesign(page, x, y);
  await expect(game).toHaveAttribute('data-game-card', 'none');
  return name;
}

/** Earn a Letter Garden star by playing a quick activity (star1: find the letter, star2: letter pairs). */
export async function earnStar(page: Page, spot: typeof SPOTS.star1 | typeof SPOTS.star2): Promise<void> {
  const kind = spot === SPOTS.star1 ? 'find-letter' : 'letter-pairs';
  await openActivity(page, spot, kind);
  await playToEnd(page, kind);
}

export type PlaceId = 'kwanzaa' | 'christmas' | 'hanukkah' | 'letters' | 'writing' | 'numbers' | 'woods' | 'shore' | 'maker' | 'calm';
/** A sign on the painted map: one per place, one each for the Reading Cabin (`sounds`) and Paper Porch (`mail`), and the two that lead to no room, the orchard's (`painting`) and Word Beach's (`huts`). */
export type SignId = PlaceId | 'sounds' | 'mail' | 'words' | 'shapes' | 'painting' | 'huts' | 'pier';
/** A pin on the picture map, which must be open. The map says where its pins are (`data-map-pins`): the painted map has one per sign, the first look one per place. */
export async function mapSpot(page: Page, id: SignId | 'house'): Promise<{ x: number; y: number }> {
  const pins = (await page.locator('#game').getAttribute('data-map-pins')) ?? '';
  const [x, y] = (pins.split(' ').find((p) => p.startsWith(`${id}:`))?.split(':')[1] ?? '').split(',').map(Number);
  if (x === undefined || y === undefined || Number.isNaN(x) || Number.isNaN(y)) throw new Error(`no "${id}" pin on the picture map (${pins})`);
  return { x, y };
}

/** Open the picture map from the top bar. */
export async function openMap(page: Page): Promise<void> {
  await tapSpot(page, SPOTS.map);
  await expect(page.locator('#game')).toHaveAttribute('data-map', '1');
  // The sheet slides up; its pins are where they say once it has settled.
  await expect(page.locator('#game')).toHaveAttribute('data-map-sheet', 'open', { timeout: waitFor(10_000) });
}

/**
 * Tap a place pin on the picture map to raise its place card, then tap the
 * card's green go button (`data-map-peek-visit`) to close the map and head there.
 * A place on the land beside this one is reached the way a child does: by the map's arrow first.
 */
export async function tapMapPlace(page: Page, id: SignId): Promise<void> {
  const game = page.locator('#game');
  const pins = ` ${(await game.getAttribute('data-map-pins')) ?? ''}`;
  const arrow = /:(\d+),(\d+)/.exec((await game.getAttribute('data-map-arrows')) ?? '');
  if (!pins.includes(` ${id}:`) && arrow) {
    const from = (await game.getAttribute('data-map-stop')) ?? '';
    await holdDesign(page, Number(arrow[1]), Number(arrow[2]));
    await expect(game).not.toHaveAttribute('data-map-stop', from);
    await expect(game).toHaveAttribute('data-map-slide', 'still', { timeout: waitFor(5_000) });
    await page.waitForTimeout(450); // a tap right after the land has come to rest is left unanswered
  }
  await tapSpot(page, await mapSpot(page, id));
  await expect(game).toHaveAttribute('data-map-rooms', new RegExp(`^${id}:`));
  await expect(game).toHaveAttribute('data-map-card-sheet', 'open', { timeout: waitFor(10_000) }); // the card has risen
  const visit = (await game.getAttribute('data-map-peek-visit')) ?? '';
  const [vx, vy] = visit.split(',').map(Number);
  if (vx === undefined || vy === undefined || Number.isNaN(vx) || Number.isNaN(vy)) {
    throw new Error(`map mini interior for "${id}" has no visit button (${visit})`);
  }
  await tapDesign(page, vx, vy);
}

/**
 * Go into a world the way a child would from anywhere (the hub is two screens wide and Nubbin
 * starts in a different lane in winter): open the map, peek inside the place, and enter.
 */
export async function enterPlace(page: Page, id: PlaceId): Promise<void> {
  await openMap(page);
  await tapMapPlace(page, id);
  await expect(page.locator('#game')).toHaveAttribute('data-map', '0');
  await expectScene(page, `world:${id}`);
  await welcomed(page);
}
