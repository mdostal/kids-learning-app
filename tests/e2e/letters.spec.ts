import { expect, test, type Page, waitFor } from './test';
import { readFileSync } from 'node:fs';
import { textHash } from '../../src/core/voicePack';
import { expectScene, playToEnd, recordSpeech, spoken, SPOTS, tapDesign, tapSpot, enterPlace, walkToZone, openSign } from './helpers';

/** Design-pixel spots in the Letter Garden's zones after the Reading Cabin (src/core/worlds.ts, letters world). */
const SPROUT_PATCH = {
  'find-letter': { x: 190, y: 690 },
  'letter-pairs': { x: 560, y: 520 },
  'letter-sounds': { x: 800, y: 540 },
  'abc-train': { x: 1040, y: 580 },
  'look-find': { x: 620, y: 700 },
  'hush-song': { x: 330, y: 470 },
} as const;
const BLOCK_BRIDGE = {
  'spin-blocks': { x: 470, y: 640 },
  'letter-wheel': { x: 820, y: 620 },
  'holiday-words': { x: 640, y: 500 },
  'letter-tiles': { x: 240, y: 730 },
  'letter-dice': { x: 330, y: 520 },
  'big-blocks': { x: 940, y: 720 },
} as const;
const PICTURE_POND = {
  'picture-word': { x: 300, y: 520 },
  'missing-letter': { x: 560, y: 510 },
  'first-sound': { x: 820, y: 520 },
  'rhyme-time': { x: 380, y: 700 },
  'syllable-clap': { x: 660, y: 710 },
  'blend-it': { x: 940, y: 690 },
} as const;
const WORD_TREE = {
  'word-family': { x: 360, y: 560 },
  'sight-pop': { x: 640, y: 520 },
  'sight-memory': { x: 920, y: 560 },
  'compound-words': { x: 640, y: 720 },
} as const;
/** Word Tree's sentence and spelling games (story K9). */
const WORD_TREE_K9 = {
  'sentence-builder': { x: 260, y: 700 },
  'spelling-bee': { x: 960, y: 710 },
} as const;
const GARDEN = { ...SPROUT_PATCH, ...BLOCK_BRIDGE, ...PICTURE_POND, ...WORD_TREE, ...WORD_TREE_K9 };
type Kind = keyof typeof GARDEN;
const HARD = { x: 330, y: 178 };
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

/** Letter spots on the wheel and the spin blocks (copied from src/scenes/activities/letters/layout.ts, which reads JSON Playwright can't import). */
function wheelAt(letter: string): { x: number; y: number } {
  const i = ALPHABET.indexOf(letter);
  const outer = i < 16;
  const n = outer ? 16 : 10;
  const j = outer ? i : i - 16;
  const r = outer ? 238 : 148;
  const a = -Math.PI / 2 + (j * 2 * Math.PI) / n;
  return { x: 800 + r * Math.cos(a), y: 512 + r * Math.sin(a) };
}
function blockAt(i: number, n: number): { x: number; y: number } {
  const size = Math.min(130, (1000 - (n - 1) * 20) / n);
  return { x: 590 + (i - (n - 1) / 2) * (size + 20), y: 655 };
}
const CLOSE = { x: 1075, y: 178 };

async function enterGarden(page: Page): Promise<void> {
  await recordSpeech(page);
  await page.goto('./');
  await expectScene(page, 'hub');
  await enterPlace(page, 'letters');
  await expectScene(page, 'world:letters');
}

/** Follow the next sign to the zone (see walkToZone: never one zone too far). */
async function walkTo(page: Page, zone: 'block-bridge' | 'picture-pond' | 'word-tree'): Promise<void> {
  await walkToZone(page, `world:letters:${zone}`);
}

async function walkToWordTree(page: Page): Promise<void> {
  await walkTo(page, 'block-bridge');
  await walkTo(page, 'picture-pond');
  await walkTo(page, 'word-tree');
}

/** Open an activity, walking to its zone first (openSign walks from the Reading Cabin to the Sprout Patch). */
async function open(page: Page, kind: Kind): Promise<void> {
  if (kind in BLOCK_BRIDGE) await walkTo(page, 'block-bridge');
  if (kind in PICTURE_POND) {
    await walkTo(page, 'block-bridge');
    await walkTo(page, 'picture-pond');
  }
  if (kind in WORD_TREE || kind in WORD_TREE_K9) await walkToWordTree(page);
  await openWhenReady(page, kind);
}

/** Tap an activity's spot until it opens: a tap that lands while the walk into a zone is still running is ignored. */
async function openWhenReady(page: Page, kind: Kind): Promise<void> {
  await openSign(page, GARDEN[kind], kind);
}

/** Play every activity in one zone to its star in Easy, counting stars from `stars`. */
async function playZone(page: Page, spots: Partial<Record<Kind, unknown>>, stars: number): Promise<number> {
  const game = page.locator('#game');
  for (const kind of Object.keys(spots) as Kind[]) {
    await openWhenReady(page, kind);
    await expect(game).toHaveAttribute('data-mode', 'easy');
    await playToEnd(page, kind, 200);
    stars++;
    await expect(game).toHaveAttribute('data-stars', String(stars), { timeout: waitFor(8_000) });
  }
  return stars;
}

const heardAll = async (page: Page, words: string[]) => {
  const said = await spoken(page);
  for (const w of words) expect(said.some((s) => s.toLowerCase().includes(w.toLowerCase())), w).toBe(true);
};
const attr = async (page: Page, key: string) => (await page.locator('#game').getAttribute(`data-${key}`)) ?? '';

/** Tap the data-target spot once. */
async function tapTarget(page: Page): Promise<void> {
  const [x, y] = (await attr(page, 'target')).split(',').map(Number);
  await tapDesign(page, x, y);
}

test.describe('Letter Garden', () => {
  test('the Sprout Patch: find the letter, the three phonics games, look and find and the owlet\'s hush-song play to their star in Easy; each gives its sticker', async ({ page }) => {
    test.setTimeout(waitFor(720_000)); // six whole games in one test; the shared build box is often heavily loaded
    await enterGarden(page);
    const game = page.locator('#game');
    expect(await playZone(page, SPROUT_PATCH, 0)).toBe(6);
    await heardAll(page, ['Letter Garden', 'Letters are growing', 'busy meadow']);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].done).toHaveLength(6);
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-stickers', '6');
  });

  test('a game with one level has no Easy and Hard buttons; a game with more keeps them', async ({ page }) => {
    // Breathing buddy (hub cloud button) has one level, so Easy and Hard stay hidden while Play stays on the bar (PANT-1826).
    await page.goto('./');
    await expectScene(page, 'hub');
    const game = page.locator('#game');
    await tapDesign(page, 470, 70); // HUD.breathe
    await expect(game).toHaveAttribute('data-activity', 'breathing:play', { timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-level-buttons', 'hidden');
    await expect(game).toHaveAttribute('data-mode-buttons', 'shown');
    // A tap where Hard used to be changes nothing.
    await tapDesign(page, HARD.x, HARD.y);
    await page.waitForTimeout(600);
    await expect(game).toHaveAttribute('data-activity', 'breathing:play');
    await expect(game).toHaveAttribute('data-mode', 'easy');
    await tapDesign(page, 1075, 178); // the close button (ACTIVITY_BAR.close)
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(10_000) });
    // Now that all 26 bare phonics clips are recorded, letter-sounds has all 3 levels unlocked.
    await enterPlace(page, 'letters');
    await openSign(page, SPROUT_PATCH['letter-sounds'], 'letter-sounds');
    await expect(game).toHaveAttribute('data-level-buttons', 'shown');
    await tapDesign(page, HARD.x, HARD.y);
    await expect(game).toHaveAttribute('data-mode', 'hard', { timeout: waitFor(8_000) });
  });

  test('Block Bridge: the five spelling games and letter dice play to their star in Easy', async ({ page }) => {
    test.setTimeout(waitFor(1_250_000)); // six whole games in one test, bigger words with 4- and 5-letter words, on a shared, often loaded box
    await enterGarden(page);
    await walkTo(page, 'block-bridge');
    expect(await playZone(page, BLOCK_BRIDGE, 0)).toBe(6);
    await heardAll(page, ['Spin each block', 'You spelled it']);
  });

  test('Word Tree: word families, sight word pop, sight word memory and word puzzles play to their star in Easy; each gives its sticker', async ({ page }) => {
    test.setTimeout(waitFor(900_000)); // four whole games in one test, on a shared, often loaded box
    await enterGarden(page);
    const game = page.locator('#game');
    await walkToWordTree(page);
    expect(await playZone(page, WORD_TREE, 0)).toBe(4);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].done).toHaveLength(4);
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-stickers', '4');
  });

  test('Word Tree: sentence builder and spelling bee play to their star in Easy; each gives its sticker', async ({ page }) => {
    test.setTimeout(waitFor(600_000)); // two whole games in one test, on a shared, often loaded box
    await enterGarden(page);
    const game = page.locator('#game');
    await walkToWordTree(page);
    expect(await playZone(page, WORD_TREE_K9, 0)).toBe(2);
    const text = (id: string) => (JSON.parse(readFileSync('content/lines/letters.json', 'utf8')).lines as Record<string, { text: string }>)[id].text;
    await heardAll(page, [text('sentences.done'), text('bee.done')]);
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-stickers', '2');
  });

  test('word families: one block turns; the made word grows a fruit; the child can close early without a star', async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'word-family');
    const steps = Number(await attr(page, 'steps'));
    for (let i = 0; i < steps; i++) {
      await tapTarget(page);
      await page.waitForTimeout(300);
    }
    await expect(game).toHaveAttribute('data-fruit', '1', { timeout: waitFor(5_000) });
    await tapDesign(page, CLOSE.x, CLOSE.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await expectScene(page, 'world:letters:word-tree');
    await page.waitForTimeout(600);
    await expect(game).toHaveAttribute('data-stars', '0');
  });

  test('sight word memory: two cards that do not match flip back with no hint line', async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'sight-memory');
    const before = (await spoken(page)).length;
    // Turn the first card, then any card that is not its partner: a miss.
    await tapTarget(page);
    await expect(game).toHaveAttribute('data-open', /^\d+$/);
    const first = Number(await attr(page, 'open'));
    const partner = await attr(page, 'target');
    // Card spots, copied from memoryCardAt in src/scenes/activities/letters/layout.ts.
    const n = Number(await attr(page, 'cards'));
    const cols = n / 2;
    const big = n <= 8;
    const w = big ? 190 : 150;
    const h = big ? 220 : 210;
    const at = (i: number) => ({ x: Math.round(590 + ((i % cols) - (cols - 1) / 2) * (w + 24)), y: Math.round(510 + (Math.floor(i / cols) - 0.5) * (h + 30)) });
    const other = Array.from({ length: n }, (_, i) => i).find((i) => i !== first && `${at(i).x},${at(i).y}` !== partner)!;
    await tapDesign(page, at(other).x, at(other).y);
    await expect(game).toHaveAttribute('data-open', `${first},${other}`);
    await expect(game).toHaveAttribute('data-open', '', { timeout: 4_000 });
    await expect(game).toHaveAttribute('data-matched', '0');
    expect((await spoken(page)).slice(before).some((s) => /try|again|hmm/i.test(s))).toBe(false);
  });

  test('Picture Pond: the picture and sound games play to their star in Easy; each gives its sticker', async ({ page }) => {
    test.setTimeout(waitFor(900_000)); // six whole games in one test, on a shared, often loaded box
    await enterGarden(page);
    const game = page.locator('#game');
    await walkTo(page, 'block-bridge');
    await walkTo(page, 'picture-pond');
    expect(await playZone(page, PICTURE_POND, 0)).toBe(6);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null'));
    expect(saved.children[0].done).toHaveLength(6);
    await tapSpot(page, SPOTS.book);
    await expect(game).toHaveAttribute('data-stickers', '6');
  });

  test('spin blocks: a block turns and locks on the right letter; a finished word gives the check and a point per letter', async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'spin-blocks');
    const word = await attr(page, 'word');
    expect(word.length).toBeGreaterThanOrEqual(3);
    await expect(game).toHaveAttribute('data-ring', /^[2-4]$/); // Easy: a few letters per block
    await expect(game).toHaveAttribute('data-points', '0');
    for (let tap = 0; tap < 40; tap++) {
      if ((await attr(page, 'check')) === 'shown') break;
      const block = await attr(page, 'block');
      await tapTarget(page);
      await page.waitForTimeout(250);
      // Each lock moves the target to the next block and adds a point.
      if ((await attr(page, 'block')) !== block) expect(Number(await attr(page, 'points'))).toBeGreaterThan(0);
    }
    await expect(game).toHaveAttribute('data-check', 'shown');
    await expect(game).toHaveAttribute('data-points', String(word.length));
    // The word is said, spelled letter by letter, and said again.
    await expect.poll(async () => (await spoken(page)).filter((s) => s.toLowerCase().includes(word)).length, { timeout: waitFor(8_000) }).toBeGreaterThanOrEqual(2);
    await expect(game).toHaveAttribute('data-hint', 'none');
  });

  test('spin blocks: resting on a wrong letter gets the letter sound, then the letter glows on the sign', async ({ page }) => {
    test.setTimeout(waitFor(120_000));
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'spin-blocks');
    // Lock blocks until one is at least two turns from its letter, then turn it once and leave it.
    // Every tap here locks a block (it is one turn away), so wait until the lock shows before
    // reading the next block's steps, rather than for a fixed time.
    const state = async () => (await Promise.all(['block', 'steps', 'points', 'check'].map((k) => attr(page, k)))).join();
    for (let i = 0; i < 80; i++) {
      if (Number(await attr(page, 'steps')) >= 2) break;
      const was = await state();
      await tapTarget(page);
      await expect.poll(state, { timeout: waitFor(10_000) }).not.toBe(was);
      if ((await attr(page, 'check')) === 'shown') {
        // A word is done. The check clears when the next word comes; after the last word it never
        // does, the game ends (a couple of seconds later) and closes. Each Easy block starts one or
        // two turns from its letter, so about one game in five hundred has every block one turn away
        // and ends before the test finds its block (which is how this test once failed). Play again.
        const activity = async () => (await game.getAttribute('data-activity')) ?? 'none';
        let now = 'wait';
        const look = async () => (now = (await activity()) !== 'spin-blocks:play' ? 'over' : (await attr(page, 'check')) === 'none' ? 'next' : 'wait');
        await expect.poll(look, { timeout: waitFor(30_000) }).not.toBe('wait');
        if (now === 'over') {
          await expect.poll(activity, { timeout: waitFor(30_000) }).toMatch(/^(none)?$/);
          await openWhenReady(page, 'spin-blocks');
        }
      }
    }
    const steps = Number(await attr(page, 'steps'));
    expect(steps).toBeGreaterThanOrEqual(2);
    const before = await attr(page, 'points');
    await tapTarget(page);
    // One turn: the block now rests on a wrong letter, one turn nearer its own.
    await expect(game).toHaveAttribute('data-steps', String(steps - 1));
    // The hints wait on the game clock (2.2 s of rest for the sound, 4.4 s more for the glow). Phaser
    // caps a frame's step at 1/5 s, so when a loaded box draws fewer than 5 frames a second the game
    // clock falls behind the wall clock: about a third of real speed has been seen on the build box.
    // Wait for the game clock, not a wall-clock guess of it.
    await expect(game).toHaveAttribute('data-hint', 'say', { timeout: waitFor(30_000) });
    await expect(game).toHaveAttribute('data-points', before);
    await expect(game).toHaveAttribute('data-hint', 'show', { timeout: waitFor(45_000) });
    expect((await spoken(page)).some((s) => /sign/i.test(s))).toBe(true);
  });

  test('Hard spin blocks carry the whole alphabet; Easy carry a few letters', async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'spin-blocks');
    await expect(game).toHaveAttribute('data-ring', /^[2-4]$/);
    await tapDesign(page, HARD.x, HARD.y);
    await expect(game).toHaveAttribute('data-mode', 'hard');
    await expect(game).toHaveAttribute('data-activity', 'spin-blocks:play');
    await expect(game).toHaveAttribute('data-ring', '26');
  });

  test('letter wheel (Hard spelling): no letters shown; a wrong letter gives a hint and fills nothing; the right ones finish the word', async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'letter-wheel');
    const word = await attr(page, 'word');
    const target = await attr(page, 'target');
    const right = [...ALPHABET].find((l) => {
      const at = wheelAt(l);
      return `${Math.round(at.x)},${Math.round(at.y)}` === target;
    })!;
    expect(right).toBe(word[0]);
    const wrong = right === 'z' ? 'y' : 'z';
    await tapDesign(page, wheelAt(wrong).x, wheelAt(wrong).y);
    await expect(game).toHaveAttribute('data-hint', 'say');
    await expect(game).toHaveAttribute('data-points', '0');
    await expect(game).toHaveAttribute('data-target', target); // still the first letter
    await page.waitForTimeout(400);
    for (let i = 0; i < word.length; i++) {
      await tapTarget(page);
      await page.waitForTimeout(400);
    }
    await expect(game).toHaveAttribute('data-check', 'shown');
    await expect(game).toHaveAttribute('data-points', String(word.length));
  });

  test('a block tap in Easy turns forward only; the child can close early without a star', async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'spin-blocks');
    const n = (await attr(page, 'word')).length;
    // In Easy the target is always the lower half (forward), never the top.
    expect(await attr(page, 'target')).toBe(`${Math.round(blockAt(0, n).x)},${Math.round(blockAt(0, n).y + 30)}`);
    await tapDesign(page, CLOSE.x, CLOSE.y);
    await expect(game).toHaveAttribute('data-activity', 'none');
    await expectScene(page, 'world:letters:block-bridge');
    await page.waitForTimeout(600);
    await expect(game).toHaveAttribute('data-stars', '0');
  });
  test('letter sounds: a wrong card gets the sound again and no point; Hard jumps to level 3 now that sounds are recorded', async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'letter-sounds');
    await expect(game).toHaveAttribute('data-level', '1');
    const target = await attr(page, 'target');
    // Card spots for two or three cards (src/scenes/activities/letters/layout.ts soundCardAt); tap one that isn't the answer.
    for (const x of [610, 830, 500, 720, 940]) {
      if (target.startsWith(`${x},`)) continue;
      await tapDesign(page, x, 490);
      if ((await attr(page, 'hint')) === 'say') break;
      await page.waitForTimeout(300);
    }
    await expect(game).toHaveAttribute('data-hint', 'say');
    await expect(game).toHaveAttribute('data-target', target);
    const sound = await attr(page, 'letter');
    const phoneme = (JSON.parse(readFileSync('content/lines/letters.json', 'utf8')).lines as Record<string, { text: string }>)[`phoneme.${sound}`].text;
    await expect.poll(async () => (await spoken(page)).filter((s) => s === phoneme).length, { timeout: waitFor(8_000) }).toBeGreaterThanOrEqual(2); // asked, then again
    // Bare letter sounds are recorded (content/lines/letters.json), so Hard opens level 3.
    await tapDesign(page, HARD.x, HARD.y);
    await expect(game).toHaveAttribute('data-mode', 'hard', { timeout: waitFor(8_000) });
    await expect(game).toHaveAttribute('data-activity', 'letter-sounds:play');
    await expect(game).toHaveAttribute('data-level', '3');
  });

  test('syllable clap: one tap too many is checked when the taps stop, and the word is clapped again', async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'syllable-clap');
    const beats = Number(await attr(page, 'beats'));
    expect(beats).toBeGreaterThanOrEqual(1);
    // Back to back: the count is checked a second after the last tap, and on a loaded box a pause
    // between taps let it check the right count before the extra tap landed.
    const box = (await page.locator('#game canvas').boundingBox())!;
    const drum = { x: box.x + (590 / 1180) * box.width, y: box.y + (650 / 820) * box.height };
    for (let i = 0; i <= beats; i++) await page.touchscreen.tap(drum.x, drum.y);
    await expect(game).toHaveAttribute('data-taps', String(beats + 1));
    await expect(game).toHaveAttribute('data-hint', 'say', { timeout: waitFor(5_000) });
    await expect(game).toHaveAttribute('data-taps', '0');
    await expect(game).toHaveAttribute('data-target', '590,650'); // tap the drum again
  });

  test('blend it: the robot says the word sound by sound', async ({ page }) => {
    await enterGarden(page);
    await open(page, 'blend-it');
    await page.waitForTimeout(500);
    const before = (await spoken(page)).length;
    await tapDesign(page, 220, 480);
    // At least three bare sounds ("Kuh.", "Aah.", "Tuh.", k is "Kuh!") follow the tap.
    await expect.poll(async () => (await spoken(page)).slice(before).filter((s) => /^[A-Z][a-z]*[.!]$/.test(s)).length, { timeout: waitFor(10_000) }).toBeGreaterThanOrEqual(3);
  });

  test("hush-song: wake the owlet, find the three sounds, hear the lullaby and earn a star", async ({ page }) => {
    await enterGarden(page);
    const game = page.locator('#game');
    await open(page, 'hush-song');
    await expect(game).toHaveAttribute('data-hush', 'wake');
    await playToEnd(page, 'hush-song', 30);
    await expect(game).toHaveAttribute('data-stars', '1', { timeout: waitFor(8_000) });
  });
});

test.describe('Letter Garden, recorded voice', () => {
  test.use({ pinVoice: null });

  test("the bare sounds are the founder's recordings (his voice set above Leda), not Leda's clips", async ({ page, request }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __clips: string[]; Audio: typeof Audio };
      w.__clips = [];
      const Real = w.Audio;
      w.Audio = class extends Real {
        constructor(src?: string) {
          super(src);
          if (src) w.__clips.push(src);
        }
      };
    });
    await enterGarden(page);
    await open(page, 'letter-sounds');
    const sound = await attr(page, 'letter');
    const words = (JSON.parse(readFileSync('content/lines/letters.json', 'utf8')).lines as Record<string, { text: string }>)[`phoneme.${sound}`].text;
    const clip = `audio/voice/founder/${textHash(words)}.ogg`;
    const clips = () => page.evaluate(() => (window as unknown as { __clips: string[] }).__clips.filter((c) => c.includes('audio/voice/')));
    await expect.poll(clips, { timeout: waitFor(10_000) }).toContain(clip);
    expect((await clips()).some((c) => c.includes('audio/voice/leda/') && c.endsWith(`${textHash(words)}.ogg`))).toBe(false);
    const res = await request.get(clip);
    expect(res.ok(), clip).toBe(true);
    expect((await res.body()).subarray(0, 4).toString()).toBe('OggS');
  });
});
