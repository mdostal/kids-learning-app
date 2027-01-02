// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CORE_BLOCK, inBlock } from '../../src/core/lantern/tileBlocks';
import { blockCells, largeTile, OPEN_BLOCK, tileId } from '../../src/core/lantern/worldMap';
import { PACKS } from '../../src/core/packList';
import { fetchLaterClips } from '../../src/core/voiceDownload';
import { askWorker, PACK_MESSAGE, packStart, Packs, type Pack, type PackDevice, type PackHost } from '../../src/core/packs';
import { ART, fileName, hashOf, landName, landOf, Link, MB, packOf, picture, SCOPE, Site, startWorker, still, Tablet, until, type Worker } from './packTablet';

/*
 * The sharp map tiles arrive in the background (ow-07, .pHive/epics/open-world/docs/packs-design.md).
 *
 * The contract these tests are written to:
 *
 *   src/core/packList.ts   written by `node scripts/packs.mjs` before the build, and kept in git
 *     export const PACKS: readonly Pack[]      two packs: 'land' (ow-25), then 'sharp'
 *
 *   src/core/packs.ts      no Phaser, no `window`, no JSON import; it never calls `fetch` (privacy.test.ts)
 *     interface PackFile { path: string; size: number; hash: string }
 *         path is under assets/lantern/ ('worlds/tiles2x/c0r0.webp'); hash is the first 16 hex digits of the file's sha256
 *     interface Pack { id: string; files: readonly PackFile[] }
 *     interface PackHost {
 *       link: { controller: { postMessage(message, transfer) } | null; ready; addEventListener } | null
 *                                    navigator.serviceWorker; null in the tablet apps and on a dev server
 *       store: Pick<Storage, 'getItem' | 'setItem'> | null
 *       draws(): boolean             this device draws sharp tiles now (wantLargeTiles and the rich tier; ?tiles= decides, as in HomeScene)
 *       saveData?: boolean           the browser's data saver
 *       free?(): Promise<number | null>    bytes free on the tablet; null when the browser does not say
 *       after?: Promise<unknown>     the voice's later clips: packs wait for it, however it ends
 *       updating?(): boolean         an app update is on its way, waits for its tap, or failed and will be tried again: no file is fetched
 *       packs?: readonly Pack[]      PACKS when left out
 *     }
 *     class Packs {
 *       constructor(host: PackHost)  asks the worker at once what it has (it fetches nothing)
 *       ask(file): string | null     where the map may ask for this picture (under assets/lantern/), or null:
 *                                    keep the normal tile. With no `link`: the plain file, as in 1.1.6.
 *                                    Null too until the worker's first answer is in: at a launch the map must not take
 *                                    that for "not on this tablet" (packs.spec.ts opens the map offline)
 *       mapShown() / mapHidden()     the map came on screen / left it; the 10 s are a plain `setTimeout`
 *       setting(): PackSetting | null    for the grown-ups' area; null: no line and no switch
 *     }
 *     interface PackSetting { small: boolean; setSmall(on: boolean): void; line(): Promise<string | null> }
 *         `small` is the switch "Keep the download small", kept in the store under 'kla.small-download.v1' as '1' or '0'
 *
 *   public/sw-update.js    keeps the pictures in the cache 'kla-v2-packs' under '<scope>assets/lantern/<path>?h=<hash>'.
 *                          How the page and the worker talk is free: the real worker file runs in these tests.
 *                          Keep one 'fetch' and one 'message' listener: the stand-in in voicePacks.test.ts holds one of each.
 */

const TEN_SECONDS = 10_000;
const NO_ANSWER = 30_000;
const TILES = ['c0r0', 'c0r1', 'c1r0', 'c1r1', 'c0r2'];
const pictures = (names: readonly string[] = TILES, size?: number) => Object.fromEntries(names.map((n) => [n, picture(n, size)]));
const address = (tile: string, body: Uint8Array) => `${fileName(tile)}?h=${hashOf(body)}`;

beforeEach(() => {
  // Only the clock is driven: message channels and hashing run for real.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

/** A tablet with the installed game, and the page open on it. */
function setUp(over: Partial<PackHost> = {}, body = pictures()) {
  const site = new Site({ ...body });
  const tablet = new Tablet(site);
  const pack = packOf(body);
  const open = (more: Partial<PackHost> = {}, p: Pack = pack) => new Packs(tablet.host(p, { ...over, ...more }));
  return { site, tablet, pack, body, open };
}

/** The child is on the map for as long as it takes a download to start. */
async function onTheMap(packs: Packs): Promise<void> {
  packs.mapShown();
  await vi.advanceTimersByTimeAsync(TEN_SECONDS);
}
async function allSaved(tablet: Tablet, names: readonly string[] = TILES): Promise<void> {
  await until(() => names.every((n) => tablet.heldTiles().includes(n)), `saved ${names.join(' ')} (have ${tablet.heldTiles().join(' ')})`);
  await still(tablet);
}
const SHARP = PACKS.find((p) => p.id === 'sharp')!;
const LAND = PACKS.find((p) => p.id === 'land')!;
const line = async (packs: Packs) => packs.setting()!.line();

describe('the list this build knows', () => {
  it('is the thirty-six sharp tiles, each with the size and hash of the picture in the repo', () => {
    const dir = `public/${ART}worlds/tiles2x`;
    const files = readdirSync(dir).sort();
    expect(PACKS.map((p) => p.id), 'the land comes first').toEqual(['land', 'sharp']);
    expect([...SHARP.files].sort((a, b) => (a.path < b.path ? -1 : 1))).toEqual(
      files.map((f) => {
        const body = readFileSync(`${dir}/${f}`);
        return { path: `worlds/tiles2x/${f}`, size: body.length, hash: hashOf(body) };
      }).sort((a, b) => (a.path < b.path ? -1 : 1)),
    );
    // And they are the tiles of the open block, by the names the map asks for.
    expect(SHARP.files.map((f) => f.path).sort()).toEqual(blockCells(OPEN_BLOCK).map((c) => largeTile(c)!.file).sort());
    expect(SHARP.files).toHaveLength(36);
  });

  it('is the normal tiles of the open land outside the core, each with the size and hash of the picture in the repo (ow-25)', () => {
    const outside = blockCells(OPEN_BLOCK).filter((c) => !inBlock(CORE_BLOCK, c.col, c.row)).map((c) => landName(tileId(c.col, c.row)));
    expect(outside).toHaveLength(16);
    expect([...LAND.files].map((f) => f.path).sort()).toEqual(outside.sort());
    for (const f of LAND.files) {
      const body = readFileSync(`public/${ART}${f.path}`);
      expect({ size: f.size, hash: f.hash }, f.path).toEqual({ size: body.length, hash: hashOf(body) });
    }
  });

  it('is written before the build that puts it in the code', () => {
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
    expect(scripts.build).toMatch(/node scripts\/packs\.mjs\b.*\bvite build\b/);
  });
});

describe('the pack arrives by itself (AC2)', () => {
  it('after 10 s on the map and not before, one file at a time, and then the map may show each one', async () => {
    const { site, tablet, open, body } = setUp();
    const packs = open();
    packs.mapShown();
    await vi.advanceTimersByTimeAsync(TEN_SECONDS - 100);
    await still(tablet);
    expect(site.asked).toEqual([]);
    for (const t of TILES) expect(packs.ask(fileName(t)), t).toBeNull();

    await vi.advanceTimersByTimeAsync(100);
    await allSaved(tablet);
    expect(site.tiles().sort()).toEqual([...TILES].sort());
    expect(site.mostAtOnce).toBe(1);
    site.offline = true;
    for (const t of TILES) {
      expect(packs.ask(fileName(t))).toBe(address(t, body[t]!));
      const res = await tablet.worker.answer(ART + packs.ask(fileName(t))!);
      expect(new Uint8Array(await res!.arrayBuffer()), t).toEqual(body[t]);
    }
  });

  it('a map left before the 10 s are up starts nothing; the next visit counts from the start', async () => {
    const { site, tablet, open } = setUp();
    const packs = open();
    packs.mapShown();
    await vi.advanceTimersByTimeAsync(6_000);
    packs.mapHidden();
    await vi.advanceTimersByTimeAsync(60_000);
    packs.mapShown();
    await vi.advanceTimersByTimeAsync(6_000);
    await still(tablet);
    expect(site.asked).toEqual([]);
    await vi.advanceTimersByTimeAsync(4_000);
    await allSaved(tablet);
  });

  it('on a first visit it starts once the worker is in charge, with no new visit to the map', async () => {
    const { site, tablet, open } = setUp();
    const link = new Link(null);
    const packs = open({ link });
    await onTheMap(packs);
    await vi.advanceTimersByTimeAsync(50_000); // the install is still coming in
    expect(site.asked).toEqual([]);
    link.takeCharge(tablet.worker);
    await vi.advanceTimersByTimeAsync(TEN_SECONDS);
    await allSaved(tablet);
  });

  it.each(['arrived', 'failed'])('waits for the voice\'s later clips, until they have %s', async (how) => {
    let end = () => undefined as void;
    const after = new Promise<void>((done, fail) => (end = how === 'arrived' ? done : () => fail(new Error('offline'))));
    const { site, tablet, open } = setUp({ after });
    const packs = open();
    await onTheMap(packs);
    await still(tablet);
    expect(site.asked).toEqual([]);
    end();
    await vi.advanceTimersByTimeAsync(TEN_SECONDS);
    await allSaved(tablet);
  });

  it('with some of them saved, those show', async () => {
    const { site, tablet, open, body } = setUp();
    site.before = (t) => (t === TILES[2] ? new Promise(() => undefined) : undefined);
    const packs = open();
    await onTheMap(packs);
    await until(() => site.tiles().length === 3, 'the third file is on its way');
    expect(TILES.map((t) => packs.ask(fileName(t)))).toEqual([address(TILES[0]!, body[TILES[0]!]!), address(TILES[1]!, body[TILES[1]!]!), null, null, null]);
    // The same after the game is opened again.
    const again = open();
    await until(() => again.ask(fileName(TILES[0]!)) !== null, 'the saved ones are known again');
    expect(again.ask(fileName(TILES[2]!))).toBeNull();
    expect(tablet.heldTiles()).toHaveLength(2);
  });
});

describe('a file that is not right (AC4)', () => {
  it.each([
    ['cut short', (b: Uint8Array<ArrayBuffer>) => b.slice(0, 150)],
    ['a newer picture, of the same size', (b: Uint8Array<ArrayBuffer>) => b.map((v) => v ^ 1)],
    ['a newer picture, of another size', () => picture('repainted', 500)],
  ])('%s: it is not kept and never shown; the others are', async (_, spoil) => {
    const { site, tablet, open } = setUp();
    const bad = TILES[1]!;
    const good = TILES.filter((t) => t !== bad);
    site.onTheLine = (t, b) => (t === bad ? spoil(b) : b);
    const packs = open();
    await onTheMap(packs);
    await allSaved(tablet, good);
    expect(tablet.heldTiles()).toEqual([...good].sort());
    expect(packs.ask(fileName(bad))).toBeNull();
    // The line is sound again: the next visit to the map gets it, and only it.
    site.onTheLine = (_t, b) => b;
    site.asked.length = 0;
    packs.mapHidden();
    await onTheMap(packs);
    await allSaved(tablet);
    expect(site.tiles()).toEqual([bad]);
  });

  it('a picture that cannot be written down is not shown as saved, and is not fetched again at every visit', async () => {
    const { site, tablet, open } = setUp();
    tablet.caches.full = true;
    const packs = open();
    for (let visit = 0; visit < 5; visit++) {
      await onTheMap(packs);
      await still(tablet);
      packs.mapHidden();
    }
    for (const t of TILES) expect(packs.ask(fileName(t))).toBeNull();
    expect(site.asked).toHaveLength(2);
  });

  it('an error page is not kept', async () => {
    const { site, tablet, open } = setUp();
    delete site.pictures[TILES[0]!];
    await onTheMap(open());
    await allSaved(tablet, TILES.slice(1));
    expect(tablet.heldTiles()).not.toContain(TILES[0]);
  });

  it('two tabs at once: each file is fetched once', async () => {
    const { site, tablet, open } = setUp();
    let release = () => undefined as void;
    const held = new Promise<void>((r) => (release = r));
    site.before = () => held; // both tabs have asked for the first file before it arrives
    const [one, two] = [open(), open()];
    one.mapShown();
    two.mapShown();
    await vi.advanceTimersByTimeAsync(TEN_SECONDS);
    await still(tablet);
    release();
    await allSaved(tablet);
    expect(site.tiles().sort()).toEqual([...TILES].sort());
    for (const t of TILES) for (const tab of [one, two]) expect(tab.ask(fileName(t)), t).not.toBeNull();
  });

  it('a stopped download goes on with the next missing file when the game is opened again', async () => {
    const { site, tablet, open } = setUp();
    site.before = (t) => {
      if (t === TILES[2]) site.offline = true;
    };
    await onTheMap(open());
    await allSaved(tablet, TILES.slice(0, 2));
    expect(tablet.heldTiles()).toEqual(TILES.slice(0, 2).sort());

    site.before = () => undefined;
    site.offline = false;
    site.asked.length = 0;
    // The browser has stopped the worker in between, too.
    tablet.link.takeCharge(startWorker(tablet.caches, site));
    await onTheMap(open());
    await allSaved(tablet);
    expect(site.tiles().sort()).toEqual(TILES.slice(2).sort());
  });

  it('a worker that never answers (1.1.6) is left alone for this visit, and asked again at the next', async () => {
    const { site, tablet, open } = setUp();
    let heard = 0;
    const deaf: Worker = { postMessage: () => void heard++, answer: async () => null };
    const link = new Link(deaf);
    const packs = open({ link });
    await onTheMap(packs);
    await vi.advanceTimersByTimeAsync(NO_ANSWER);
    const before = heard;
    expect(before).toBeGreaterThan(0);
    await vi.advanceTimersByTimeAsync(10 * NO_ANSWER);
    expect(heard).toBe(before);
    expect(site.asked).toEqual([]);

    packs.mapHidden();
    link.controller = tablet.worker;
    await onTheMap(packs);
    await allSaved(tablet);
  });
});

describe('after an update (AC5)', () => {
  /** A tablet with the whole old pack, and a new build with one tile repainted, one gone and one added. */
  async function updated() {
    const old = setUp();
    const oldGame = old.open();
    await onTheMap(oldGame);
    await allSaved(old.tablet);
    oldGame.mapHidden();
    const next: Record<string, Uint8Array<ArrayBuffer>> = { ...old.body, c0r1: picture('c0r1 repainted'), c2r0: picture('c2r0') };
    delete next.c1r1;
    old.site.pictures = { ...next };
    old.site.asked.length = 0;
    return { ...old, oldGame, next, newPack: packOf(next) };
  }

  it('only pictures with a new hash are fetched, and what no build names goes once the new ones are all there', async () => {
    const { site, tablet, open, body, next, newPack, oldGame } = await updated();
    let release = () => undefined as void;
    const held = new Promise<void>((r) => (release = r));
    let started = 0;
    site.before = () => (++started === 2 ? held : undefined); // the second of the two is on its way
    const packs = open({}, newPack);
    await onTheMap(packs);
    await until(() => started === 2, 'the second new file is on its way');
    // Not all there yet: everything the old game shows is still on the tablet.
    for (const [t, b] of Object.entries(body)) {
      expect(tablet.held(), t).toContain(`${t}?h=${hashOf(b)}`);
      expect(oldGame.ask(fileName(t)), t).toBe(address(t, b));
    }
    release();
    const want = Object.entries(next).map(([t, b]) => `${t}?h=${hashOf(b)}`).sort();
    await until(() => tablet.held().join() === want.join(), 'only the new build\'s files are left');
    expect(site.tiles().sort()).toEqual(['c0r1', 'c2r0']);
  });

  it('new land opens (ow-18, ow-22): a tablet with the tiles before it fetches the new ones and the repainted one, not all thirty-six', async () => {
    const now = SHARP.files.map((f) => /([^/]+)\.webp$/.exec(f.path)![1]!);
    const coast = [2, 3].flatMap((c) => [-1, 0, 1, 2].map((r) => `c${c}r${r}`));
    const old = setUp({}, pictures(now.filter((t) => !coast.includes(t))));
    const oldGame = old.open();
    await onTheMap(oldGame);
    await allSaved(old.tablet, now.filter((t) => !coast.includes(t)));
    oldGame.mapHidden();
    old.site.pictures = { ...pictures(now), 'c1r0': picture('c1r0 repainted') };
    old.site.asked.length = 0;
    const packs = old.open({}, packOf(old.site.pictures));
    await onTheMap(packs);
    await allSaved(old.tablet, now);
    await until(() => old.site.asked.length >= 9 && old.site.open === 0, 'the new files are in');
    await still(old.tablet);
    expect(old.site.tiles().sort()).toEqual([...coast, 'c1r0'].sort());
  });

  it('a download that stops half way leaves the old build\'s files alone', async () => {
    const { site, tablet, open, body, newPack } = await updated();
    site.before = () => {
      site.offline = site.asked.length === 2; // the first new file comes, the second does not
    };
    await onTheMap(open({}, newPack));
    await until(() => site.asked.length === 2, 'the line drops');
    await still(tablet);
    for (const [t, b] of Object.entries(body)) expect(tablet.held(), t).toContain(`${t}?h=${hashOf(b)}`);
  });

  it('with too little room the old build\'s files go too', async () => {
    const { site, tablet, open, newPack } = await updated();
    await onTheMap(open({ free: async () => 149 * MB }, newPack));
    await until(() => !tablet.heldTiles().includes('c1r1'), 'the old files are gone');
    expect(tablet.heldTiles().sort()).toEqual(['c0r0', 'c0r2', 'c1r0']);
    expect(site.asked).toEqual([]);
  });

  it('an update that is found during a download leaves the old build\'s files alone', async () => {
    const { site, tablet, open, body, newPack } = await updated();
    let updating = false;
    site.before = () => {
      if (site.asked.length === 2) updating = true; // the last new file is on its way
    };
    await onTheMap(open({ updating: () => updating }, newPack));
    await until(() => site.asked.length === 2, 'the last new file');
    await still(tablet);
    for (const [t, b] of Object.entries(body)) expect(tablet.held(), t).toContain(`${t}?h=${hashOf(b)}`);
  });

  it('a tile made for another version is never shown: the repainted one stays normal until its own has come', async () => {
    const { site, tablet, open, next, newPack } = await updated();
    site.offline = true;
    const packs = open({}, newPack);
    await until(() => packs.ask(fileName('c0r0')) !== null, 'the unchanged ones are known');
    expect(packs.ask(fileName('c0r1'))).toBeNull();
    await onTheMap(packs);
    await still(tablet);
    expect(packs.ask(fileName('c0r1'))).toBeNull();
    site.offline = false;
    packs.mapHidden();
    await onTheMap(packs);
    await until(() => packs.ask(fileName('c0r1')) !== null, 'the repainted one has come');
    expect(packs.ask(fileName('c0r1'))).toBe(address('c0r1', next.c0r1!));
  });

  it('an old game open after the site has moved on keeps nothing of the newer release', async () => {
    const { site, tablet, open, body } = setUp();
    site.pictures = pictures(TILES.map((t) => t)); // same names...
    site.pictures.c0r1 = picture('c0r1 repainted'); // ...one new picture
    await onTheMap(open());
    await allSaved(tablet, TILES.filter((t) => t !== 'c0r1'));
    expect(tablet.held().every((k) => TILES.some((t) => k === `${t}?h=${hashOf(body[t]!)}`))).toBe(true);
  });

  it('with the switch on, the old build\'s files go too, though the new ones never come', async () => {
    const { site, tablet, open, newPack } = await updated();
    tablet.saved.set('kla.small-download.v1', '1');
    await onTheMap(open({}, newPack));
    await until(() => !tablet.heldTiles().includes('c0r1') && !tablet.heldTiles().includes('c1r1'), 'the old files are gone');
    expect(tablet.heldTiles().sort()).toEqual(['c0r0', 'c0r2', 'c1r0']);
    expect(site.asked).toEqual([]);
  });
});

describe('"Keep the download small" (AC6)', () => {
  it('on from the start: nothing is fetched, and the map is given no address to ask the server at', async () => {
    const { site, tablet, open } = setUp();
    tablet.saved.set('kla.small-download.v1', '1');
    const packs = open();
    expect(packs.setting()!.small).toBe(true);
    await onTheMap(packs);
    await vi.advanceTimersByTimeAsync(10 * NO_ANSWER);
    await still(tablet);
    expect(site.asked).toEqual([]);
    for (const t of TILES) expect(packs.ask(fileName(t)), t).toBeNull();
  });

  it('switched on while a file is on its way: that one is kept and shown, and it was the last', async () => {
    const { site, tablet, open } = setUp();
    let release = () => undefined as void;
    const held = new Promise<void>((r) => (release = r));
    site.before = (t) => (t === TILES[1] ? held : undefined);
    const packs = open();
    await onTheMap(packs);
    await until(() => site.tiles().length === 2, 'the second file is on its way');
    packs.setting()!.setSmall(true);
    release();
    await allSaved(tablet, TILES.slice(0, 2));
    packs.mapHidden();
    await onTheMap(packs);
    await still(tablet);
    expect(site.tiles()).toEqual(TILES.slice(0, 2));
    expect(packs.ask(fileName(TILES[1]!))).not.toBeNull();
    expect(await line(packs)).toBe('Sharper pictures: 2 of 5 saved, no more are downloaded.');

    packs.setting()!.setSmall(false);
    packs.mapHidden();
    await onTheMap(packs);
    await allSaved(tablet);
  });

  it('switched on with all of them saved: they stay, and the line says they are saved', async () => {
    const { site, tablet, open } = setUp({}, pictures(TILES, 1_000_000));
    const packs = open();
    await onTheMap(packs);
    await allSaved(tablet);
    packs.setting()!.setSmall(true);
    packs.mapHidden();
    await onTheMap(packs);
    await still(tablet);
    expect(tablet.heldTiles().sort()).toEqual([...TILES].sort());
    expect(site.asked).toHaveLength(TILES.length);
    expect(await line(packs)).toBe('Sharper pictures: saved on this tablet (5 MB).');
  });

  it('the browser\'s data saver sets where the switch starts; a grown-up\'s choice wins from then on', () => {
    const { open } = setUp();
    expect(open().setting()!.small).toBe(false);
    const saver = open({ saveData: true });
    expect(saver.setting()!.small).toBe(true);
    saver.setting()!.setSmall(false);
    expect(saver.setting()!.small).toBe(false);
    expect(open({ saveData: true }).setting()!.small).toBe(false);
    open().setting()!.setSmall(true);
    expect(open({ saveData: false }).setting()!.small).toBe(true);
  });

  it('a picture that has gone from the tablet is not asked from the server instead', async () => {
    const { site, tablet, open } = setUp();
    const packs = open();
    await onTheMap(packs);
    await allSaved(tablet);
    const where = ART + packs.ask(fileName('c0r0'))!;
    await tablet.caches.delete('kla-v2-packs');
    site.asked.length = 0;
    const res = await tablet.worker.answer(where).catch(() => Response.error());
    expect(res, 'the worker answers itself').not.toBeNull();
    expect(res!.ok).toBe(false);
    expect(site.asked).toEqual([]);
  });
});

describe('the words in the grown-ups\' area (AC6, the table in decision 12)', () => {
  const twelve = [-1, 0, 1, 2].flatMap((r) => [-1, 0, 1].map((c) => `c${c}r${r}`));
  /** Twelve pictures that make 8 MB together. */
  const big = () => setUp({}, pictures(twelve, 700_000));

  it('none, some and all saved', async () => {
    const { site, tablet, open } = big();
    const packs = open();
    expect(await line(packs)).toBe('Sharper pictures: 0 of 12 saved. The rest arrive while the game is open.');
    let release = () => undefined as void;
    const held = new Promise<void>((r) => (release = r));
    site.before = () => (site.asked.length > 5 ? held : undefined);
    await onTheMap(packs);
    await until(() => site.asked.length === 6, 'the sixth is on its way');
    expect(await line(packs)).toBe('Sharper pictures: 5 of 12 saved. The rest arrive while the game is open.');
    release();
    await allSaved(tablet, twelve);
    expect(await line(packs)).toBe('Sharper pictures: saved on this tablet (8 MB).');
  });

  it('switched to a small download', async () => {
    const { open } = big();
    const packs = open();
    packs.setting()!.setSmall(true);
    expect(await line(packs)).toBe('Sharper pictures: not downloaded.');
  });

  it('too little free space', async () => {
    const { open } = big();
    expect(await line(open({ free: async () => 149 * MB }))).toBe('Sharper pictures: this tablet has too little free space.');
  });

  it('while an update is on its way or waits for its tap', async () => {
    const { open } = big();
    expect(await line(open({ updating: () => true }))).toBe("Sharper pictures: 0 of 12 saved. The rest arrive after the game's update.");
  });

  it('no line while no worker is in charge; the switch is there', async () => {
    const { open } = big();
    const packs = open({ link: new Link(null) });
    expect(packs.setting()).not.toBeNull();
    expect(await line(packs)).toBeNull();
  });

  it('no line when the worker does not answer', async () => {
    const { open } = big();
    const packs = open({ link: new Link({ postMessage: () => undefined, answer: async () => null }) });
    let said: string | null | undefined;
    void line(packs).then((l) => (said = l));
    await vi.advanceTimersByTimeAsync(2 * NO_ANSWER);
    expect(said).toBeNull();
  });
});

describe('what is asked, and by whom (AC7)', () => {
  it('only our own site, and the address holds nothing but the picture\'s hash', async () => {
    const { site, tablet, open, body } = setUp();
    await onTheMap(open());
    await allSaved(tablet);
    expect(site.asked.map((a) => a.url).sort()).toEqual(TILES.map((t) => SCOPE + ART + address(t, body[t]!)).sort());
    for (const { request } of site.asked) {
      expect(request.method).toBe('GET');
      expect(request.body).toBeNull();
      expect([...request.headers.keys()]).toEqual([]);
    }
  });

  it('the tablet apps and a dev server (no worker) ask for the plain picture as before, with no line and no switch', async () => {
    const { site, tablet, open } = setUp({ link: null });
    const packs = open();
    for (const t of TILES) expect(packs.ask(fileName(t))).toBe(fileName(t));
    expect(packs.setting()).toBeNull();
    await onTheMap(packs);
    await still(tablet);
    expect(site.asked).toEqual([]);
  });

  it('a device that does not draw sharp tiles fetches none, and shows no line and no switch', async () => {
    const { site, tablet, open } = setUp({ draws: () => false });
    const packs = open();
    await onTheMap(packs);
    await vi.advanceTimersByTimeAsync(10 * NO_ANSWER);
    await still(tablet);
    expect(site.asked).toEqual([]);
    expect(packs.setting()).toBeNull();
  });
});

describe('the land pack (ow-25)', () => {
  const FAR = ['c3r0', 'c4r1'];
  function withLand(over: Partial<PackHost> = {}) {
    const [sharp, far] = [pictures(), pictures(FAR)];
    const site = new Site({ ...sharp, ...far });
    const tablet = new Tablet(site);
    const open = (more: Partial<PackHost> = {}) => new Packs(tablet.host(packOf(sharp), { packs: [landOf(far), packOf(sharp)], ...over, ...more }));
    const at = (t: string) => `${landName(t)}?h=${hashOf(far[t]!)}`;
    return { site, tablet, open, at };
  }

  it('arrives before the sharp tiles, and the map may then ask for it', async () => {
    const { site, tablet, open, at } = withLand();
    const packs = open();
    await until(() => packs.known, 'the worker said what it has');
    for (const t of FAR) expect(packs.ask(landName(t)), 'not here yet: cut from the sheet').toBeNull();
    expect(FAR.some((t) => packs.holds(landName(t)))).toBe(false);
    await onTheMap(packs);
    await allSaved(tablet, [...FAR, ...TILES]);
    expect(site.asked.map((a) => a.tile).slice(0, 2)).toEqual(FAR);
    for (const t of FAR) expect(packs.ask(landName(t))).toBe(at(t));
    expect(FAR.every((t) => packs.holds(landName(t)))).toBe(true);
  });

  it('before the worker has said what it has, land is asked for by its hash, which never reaches the server; a sharp tile is not', () => {
    const { open, at } = withLand();
    const packs = open();
    expect(packs.known).toBe(false);
    expect(packs.ask(landName('c3r0'))).toBe(at('c3r0'));
    expect(packs.ask(fileName('c0r0'))).toBeNull();
  });

  it('a device that draws no sharp tiles fetches the land and no more, and its line counts only that', async () => {
    const { site, tablet, open } = withLand({ draws: () => false });
    const packs = open();
    await onTheMap(packs);
    await allSaved(tablet, FAR);
    expect(site.asked.map((a) => a.tile)).toEqual(FAR);
    expect(await line(packs)).toMatch(/^Sharper pictures: saved on this tablet/);
  });

  it('with the small download no land is fetched, and the line says so', async () => {
    const { site, tablet, open } = withLand({ draws: () => false });
    const packs = open();
    packs.setting()!.setSmall(true);
    await onTheMap(packs);
    await still(tablet);
    expect(site.asked).toEqual([]);
    expect(await line(packs)).toBe('Sharper pictures: not downloaded.');
  });

  it('a page with no worker in charge takes the land straight from the server, and no sharp tile', () => {
    const { open } = withLand({ link: new Link(null) });
    const packs = open();
    expect(packs.ask(landName('c3r0'))).toBe(landName('c3r0'));
    expect(packs.holds(landName('c3r0')), 'the server is not the tablet').toBe(false);
    expect(packs.ask(fileName('c0r0'))).toBeNull();
  });

  it('a saved picture the browser let go counts as missing, and the next time on the map brings it back', async () => {
    const { site, tablet, open, at } = withLand({ draws: () => false });
    const packs = open();
    await onTheMap(packs);
    await allSaved(tablet, FAR);
    packs.mapHidden();
    for (const [name, cache] of tablet.caches.all) if (name === 'kla-v2-packs') for (const url of [...cache.held.keys()]) if (url.includes('c4r1')) cache.held.delete(url);
    packs.lost(landName('c4r1'));
    expect(packs.ask(landName('c4r1'))).toBeNull();
    expect(packs.ask(landName('c3r0')), 'only that one').toBe(at('c3r0'));
    site.asked.length = 0;
    await onTheMap(packs);
    await allSaved(tablet, FAR);
    expect(site.asked.map((a) => a.tile)).toEqual(['c4r1']);
    expect(packs.ask(landName('c4r1'))).toBe(at('c4r1'));
  });

  it('a land tile repainted for this version is not shown in its old form', async () => {
    const { site, tablet, open } = withLand({ draws: () => false });
    const old = open();
    await onTheMap(old);
    await allSaved(tablet, FAR);
    old.mapHidden();
    const next = { ...pictures(FAR), c4r1: picture('c4r1 repainted') };
    site.pictures = { ...site.pictures, ...next };
    const packs = open({ packs: [landOf(next), packOf(pictures())] });
    await until(() => packs.known, 'the worker said what it has');
    expect(packs.ask(landName('c3r0'))).not.toBeNull();
    expect(packs.ask(landName('c4r1'))).toBeNull();
  });
});

describe('room on the tablet (AC9)', () => {
  it.each([
    ['under 150 MB: nothing is fetched', 150 * MB - 1, 0],
    ['150 MB: the pack is fetched', 150 * MB, 5],
    ['a browser that does not say: the pack is fetched', null, 5],
  ])('%s', async (_, free, files) => {
    const { site, tablet, open } = setUp({ free: async () => free });
    await onTheMap(open());
    if (files) await allSaved(tablet);
    else await still(tablet);
    expect(site.asked).toHaveLength(files);
  });

  it('room that runs out during the download stops it', async () => {
    let free = 151 * MB;
    const { site, tablet, open } = setUp({ free: async () => free });
    site.before = () => {
      if (site.asked.length === 2) free = 149 * MB;
    };
    await onTheMap(open());
    await allSaved(tablet, TILES.slice(0, 2));
    expect(site.asked).toHaveLength(2);
  });
});

describe('an app update goes first', () => {
  it('while one is on its way, or failed and will be tried again, no file is fetched; the pack goes on once it is in', async () => {
    let updating = true;
    const { site, tablet, open } = setUp({ updating: () => updating });
    const packs = open();
    await onTheMap(packs);
    await still(tablet);
    expect(site.asked).toEqual([]);

    // The update is in: its page opens.
    updating = false;
    await onTheMap(open());
    await allSaved(tablet);
  });

  it('one that is found during a download stops it at the file it is on', async () => {
    let updating = false;
    const { site, tablet, open } = setUp({ updating: () => updating });
    site.before = () => {
      if (site.asked.length === 2) updating = true;
    };
    await onTheMap(open());
    await allSaved(tablet, TILES.slice(0, 2));
    expect(site.asked).toHaveLength(2);
  });

  it('a file on its way when the packs give up their room is not kept', async () => {
    const { site, tablet, open } = setUp();
    let release = () => undefined as void;
    const held = new Promise<void>((r) => (release = r));
    site.before = (t) => (t === TILES[1] ? held : undefined);
    await onTheMap(open());
    await until(() => site.tiles().length === 2, 'the second file is on its way');
    await askWorker(tablet.worker, { type: PACK_MESSAGE.drop }, NO_ANSWER);
    release();
    await still(tablet);
    expect(tablet.held()).toEqual([]);
    expect(site.asked).toHaveLength(2);
  });
});

/* What main.ts hands over: the device's facts in, whether packs are fetched and what they wait for out. */
describe('packStart: whether and when', () => {
  const worker = new Link(null);
  const voice = Promise.resolve();
  const device = (over: Partial<PackDevice> = {}): PackDevice => ({ web: true, worker, store: null, draws: () => true, saveData: undefined, estimate: undefined, voice, updating: () => false, ...over });

  it('the website: with its worker, after the voice\'s later clips, and never beside an update', () => {
    const updating = () => true;
    const host = packStart(device({ saveData: true, updating }));
    expect(host.link).toBe(worker);
    expect(host.after).toBe(voice);
    expect(host.updating).toBe(updating);
    expect(host.saveData).toBe(true);
    expect(host.draws()).toBe(true);
    expect(packStart(device({ draws: () => false })).draws()).toBe(false);
  });

  it('the tablet apps and a dev server: no pack, the plain pictures', () => {
    const packs = new Packs(packStart(device({ web: false })));
    expect(packs.ask(fileName('c0r0'))).toBe(fileName('c0r0'));
    expect(packs.setting()).toBeNull();
  });

  it('a browser with no service worker: no pack, no switch, and the server is not asked for a sharp tile', () => {
    const packs = new Packs(packStart(device({ worker: undefined })));
    expect(packs.ask(fileName('c0r0'))).toBeNull();
    expect(packs.known).toBe(true);
    expect(packs.setting()).toBeNull();
  });

  it('main.ts hands over the device as it is', () => {
    // main.ts starts the whole game, so its few lines of wiring are read, not run.
    const wiring = /new Packs\(packStart\(\{([\s\S]*?)\n\}\)\)/.exec(readFileSync('src/main.ts', 'utf8'))?.[1] ?? '';
    for (const part of ['web: import.meta.env.PROD && !isNativeApp(),', 'updating: updateUnderWay,', 'estimate: (navigator.storage as StorageManager | undefined)?.estimate?.bind(navigator.storage),', "draws: () => look === 'lantern' && drawsLargeTiles(game),"]) expect(wiring).toContain(part);
  });

  it('the free room is what the browser allows less what is used; null when it does not say', async () => {
    expect(await packStart(device({ estimate: async () => ({ quota: 500, usage: 200 }) })).free!()).toBe(300);
    expect(await packStart(device({ estimate: async () => ({}) })).free!()).toBeNull();
    expect(await packStart(device()).free!()).toBeNull();
  });
});

describe('the voice\'s later clips say when they are over', () => {
  /** A worker that says these things back at once. */
  const says = (...messages: object[]) => ({ ready: Promise.resolve({ active: { postMessage: (_: unknown, [port]: Transferable[]) => messages.forEach((m) => (port as MessagePort).postMessage(m)) } }) });

  it.each([[true], [false]])('done, ok %s', async (ok) => {
    let over = 0;
    await fetchLaterClips(says({ type: 'progress', done: 1, total: 2 }, { type: 'done', ok }), 'leda', () => void over++);
    await until(() => over === 1, 'over');
  });

  it('a worker that falls silent, and no worker at all', async () => {
    let over = 0;
    await fetchLaterClips(says(), 'leda', () => void over++);
    await vi.advanceTimersByTimeAsync(119_000);
    expect(over).toBe(0);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(over).toBe(1);
    await fetchLaterClips(null, 'leda', () => void over++);
    expect(over).toBe(2);
  });
});
