import { readFileSync } from 'node:fs';
import { expect, test, waitFor, type Page } from './test';
import { JIGSAW_BOARD, JIGSAW_LEVELS, JIGSAW_PEEK, JIGSAW_REST } from '../../src/core/activities/calm/jigsaw';
import { CANNOT_LOAD } from '../../src/core/activities/rules';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { DESIGN, endSpeech, expectScene, holdDesign, openSign, playToEnd, recordSpeech, spoken, tapDesign } from './helpers';

/*
 * The jigsaw is a true jigsaw (founder, 2026-12-26: "you made the jigsaw puzzle harder than any true
 * jigsaw puzzle ... by not having them actually have puzzle pieces ... the hint should be a little
 * hint thing somewhere where you can see and pop up what the image is supposed to look like, so
 * that they can see: hey, this is what the full thing together looks like, and then they can go
 * back to actually trying to do the puzzle").
 *
 * The cut itself is held by tests/unit/jigsaw-cut.test.ts. Here the built game is asked: are the
 * pieces on screen those shapes and the right parts of the picture, does a finger on a knob pick
 * the piece up, do placed pieces meet, does a piece stay with the finger that holds it, does the
 * third miss glow in the piece's shape, and does the small framed picture show the finished one:
 * for a finger that rests on it, as often as she likes, at no cost, whoever is talking. And the
 * second review's four: a carried piece is never left hanging, a piece is judged where it comes
 * to rest, a picture of hers that cannot be painted never throws her out, and every press the
 * game ignores on purpose still answers.
 *
 * Waits are for the state itself or on the game's own clock and frames, never a guess in wall
 * time: this machine is shared and slow at times. (The short waits inside `fingerDrag` and
 * `finger` pace the touches as a hand does; nothing is judged by them.)
 */

type Pt = { x: number; y: number };
type Hooks = {
  __klaOpenGame(world: string, id: string): boolean;
  __peekLog: { v: string; t: number; frame: number }[];
  /** The game's frame at every lift of a finger. */
  __lifts: number[];
  __said: string[];
  __cannot: { t: number }[];
  __blankPictures: boolean;
  __klaGame: {
    renderer: { gl?: WebGLRenderingContext };
    loop: { frame: number };
    textures: { getTextureKeys(): string[]; get(key: string): Tex; addDynamicTexture(...args: unknown[]): { snapshot: unknown } | null };
    scene: {
      getScene(k: string): {
        svc: {
          progress: { setLevel(w: string, a: string, k: string, l: number): void };
          pictures: { save(activity: string, scene: Record<string, string>, pieces: unknown[]): Promise<unknown>; list: () => Promise<unknown[]> };
          lines: { speaking: { id: string } | null; say(id: string, speaker?: string): boolean };
          areaLock: { set(lock: unknown): unknown };
        };
        children: { list: Thing[] };
        tweens: { getTweens(): { isPlaying(): boolean; targets: { name?: string }[] }[] };
        time: { now: number };
        view: {
          peeking: { openedAt: number; due: boolean } | null;
          selected: { piece: { id: number } } | null;
          pressed: { pv: { piece: { id: number } } } | null;
          game: {
            looseScale: number;
            cut: { edge(id: number, side: string): Pt[]; box(id: number): { left: number; top: number; right: number; bottom: number } };
          };
        };
      };
    };
  };
};
type Tex = { getSourceImage(): HTMLCanvasElement; get(frame: string): { cutX: number; cutY: number; width: number; height: number } };
/** The parts of a Phaser game object these tests read. */
type Thing = {
  name: string;
  type: string;
  x: number;
  y: number;
  width: number;
  scaleX: number;
  alpha: number;
  visible: boolean;
  displayWidth: number;
  input?: { enabled: boolean; hitArea: unknown; hitAreaCallback(area: unknown, x: number, y: number, o: Thing): boolean };
  texture?: { key: string; getSourceImage(): HTMLCanvasElement };
  frame?: { name: string };
  list?: Thing[];
};
type Side = 'flat' | 'tab' | 'blank';
interface PieceSeen {
  id: number;
  x: number;
  y: number;
  scale: number;
  live: boolean;
  /** North, east, south, west: what Phaser's own hit test says the side is. */
  sides: Side[];
  /** A point on one of its knobs, on screen, when it has one. */
  knob: Pt | null;
  face: string;
  frame: string;
  shadow: boolean;
}
interface Seen {
  cell: number;
  pieces: PieceSeen[];
  /** The share of each quarter of the board (top left, top right, bottom left, bottom right) that is not plain cream. */
  board: number[];
  glow: { type: string; x: number; y: number } | null;
  big: { x: number; y: number; width: number; key: string; alpha: number } | null;
  thumb: { key: string; width: number } | null;
}

/** The how-to card's controls (TUTORIAL_CARD in src/core/tutorials.ts, which a unit test holds to these). */
const CARD = { y: 712, next: 481, play: 795 };
/** The board's own color (docs/art/palette.json), as red, green and blue. */
const CREAM = ((hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)))((JSON.parse(readFileSync('docs/art/palette.json', 'utf8')) as { cream: string }).cream);

const thrown = new WeakMap<Page, string[]>();

async function start(page: Page, speech: { hold?: boolean } = {}): Promise<void> {
  const errors: string[] = [];
  thrown.set(page, errors);
  page.on('pageerror', (e) => errors.push(e.message));
  await recordSpeech(page, speech);
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).__klaTapSweep = true;
  });
  await page.goto('./');
  await expectScene(page, 'hub');
  // When the finished picture went up and went away, on the page's own clock.
  await page.evaluate(() => {
    const w = window as unknown as Hooks;
    w.__peekLog = [];
    w.__lifts = [];
    const game = document.getElementById('game')!;
    let last = game.getAttribute('data-jigsaw-peek');
    new MutationObserver(() => {
      const v = game.getAttribute('data-jigsaw-peek');
      if (v === last || v === null) return;
      last = v;
      w.__peekLog.push({ v, t: performance.now(), frame: w.__klaGame.loop.frame });
    }).observe(game, { attributes: true, attributeFilter: ['data-jigsaw-peek'] });
    // Heard before the game hears it, so the frame is the one the lift arrives in.
    window.addEventListener('touchend', () => w.__lifts.push(w.__klaGame.loop.frame), true);
  });
}

/**
 * Open the jigsaw over the home map and wait for its pieces. Every built puzzle has its own key
 * (`data-jigsaw-key`), so the wait is for this puzzle, never for the marks the last one left.
 */
async function open(page: Page): Promise<void> {
  const game = page.locator('#game');
  const last = await game.getAttribute('data-jigsaw-key');
  expect(await page.evaluate(() => (window as unknown as Hooks).__klaOpenGame('calm', 'jigsaw'))).toBe(true);
  await expect
    .poll(
      async () => {
        const key = await game.getAttribute('data-jigsaw-key');
        return key !== null && key !== last;
      },
      { timeout: waitFor(20_000) },
    )
    .toBe(true);
  await expect(game).toHaveAttribute('data-activity', 'jigsaw:play');
  await expect(game).toHaveAttribute('data-jigsaw', /^(world|mine)$/);
}

/** Open the jigsaw on a level (counted from 0). */
async function openAt(page: Page, level: number): Promise<void> {
  await open(page);
  const game = page.locator('#game');
  if ((await game.getAttribute('data-level')) === String(level + 1)) return;
  await page.evaluate((l) => (window as unknown as Hooks).__klaGame.scene.getScene('activity').svc.progress.setLevel('calm', 'jigsaw', 'jigsaw', l), level);
  await open(page);
  await expect(game).toHaveAttribute('data-level', String(level + 1));
}

/** What the jigsaw shows now, read from the game's own objects and Phaser's own hit test. */
const see = (page: Page): Promise<Seen> =>
  page.evaluate((cream) => {
    const list = (window as unknown as Hooks).__klaGame.scene.getScene('activity').children.list;
    const named = (name: string): Thing | undefined => list.find((o) => o.name === name);
    const within = (name: string): Thing | undefined => {
      for (const o of list) {
        const inner = o.list?.find((c) => c.name === name);
        if (inner) return inner;
      }
      return undefined;
    };
    const pieces = list
      .filter((o) => /^jigsaw-piece-\d+$/.test(o.name))
      .map((o) => {
        const id = Number(o.name.slice('jigsaw-piece-'.length));
        const cell = o.width;
        const half = cell / 2;
        const hit = (x: number, y: number): boolean => o.input!.hitAreaCallback(o.input!.hitArea, x + half, y + half, o);
        let knob: Pt | null = null;
        const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([ox, oy]) => {
          let side: Side = 'flat';
          const on: Pt[] = [];
          for (let t = -0.2; t <= 0.2001; t += 0.02) {
            // A little way out from the cell's edge (on a knob, if there is one) and a little way in (in a hollow).
            const along = { x: -oy * t * cell, y: ox * t * cell };
            const out = { x: ox * (half + 0.12 * cell) + along.x, y: oy * (half + 0.12 * cell) + along.y };
            const inside = { x: ox * (half - 0.12 * cell) + along.x, y: oy * (half - 0.12 * cell) + along.y };
            if (hit(out.x, out.y)) {
              side = 'tab';
              on.push({ x: o.x + out.x * o.scaleX, y: o.y + out.y * o.scaleX });
            } else if (!hit(inside.x, inside.y) && side === 'flat') side = 'blank';
          }
          // The middle of the knob: the points at its rim answer a finger only by the slack a finger gets.
          if (on.length > 0) knob ??= on[Math.floor(on.length / 2)];
          return side;
        });
        const face = o.list![0];
        return { id, x: o.x, y: o.y, scale: o.scaleX, live: !!o.input?.enabled, sides, knob, face: face.texture!.key, frame: face.frame!.name, shadow: named(`jigsaw-under-${id}`)?.visible ?? false };
      })
      .sort((a, b) => a.id - b.id);
    const boardPicture = named('jigsaw-board-picture');
    const board: number[] = [];
    if (boardPicture) {
      const canvas = boardPicture.texture!.getSourceImage();
      const w = canvas.width;
      const data = canvas.getContext('2d')!.getImageData(0, 0, w, w).data;
      for (const [qx, qy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        let other = 0;
        let all = 0;
        for (let y = (qy * w) / 2; y < ((qy + 1) * w) / 2; y += 2)
          for (let x = (qx * w) / 2; x < ((qx + 1) * w) / 2; x += 2) {
            const i = (Math.floor(y) * w + Math.floor(x)) * 4;
            all++;
            if (Math.abs(data[i] - cream[0]) + Math.abs(data[i + 1] - cream[1]) + Math.abs(data[i + 2] - cream[2]) > 6) other++;
          }
        board.push(other / all);
      }
    }
    const glow = named('glow-shape');
    const big = named('jigsaw-peek-big');
    const thumb = within('jigsaw-peek-picture');
    return {
      cell: list.find((o) => /^jigsaw-piece-/.test(o.name))?.width ?? 0,
      pieces,
      board,
      glow: glow ? { type: glow.type, x: glow.x, y: glow.y } : null,
      big: big ? { x: big.x, y: big.y, width: big.list![1].displayWidth, key: big.list![1].texture!.key, alpha: big.alpha } : null,
      thumb: thumb ? { key: thumb.texture!.key, width: thumb.displayWidth } : null,
    };
  }, CREAM);

/** Which piece is picked (its ring is on) and which is under a finger, from the game itself. */
const hand = (page: Page): Promise<{ picked: number | null; held: number | null }> =>
  page.evaluate(() => {
    const view = (window as unknown as Hooks).__klaGame.scene.getScene('activity').view;
    return { picked: view.selected?.piece.id ?? null, held: view.pressed?.pv.piece.id ?? null };
  });

const home = (grid: number, id: number): Pt => {
  const cell = JIGSAW_BOARD.size / grid;
  return { x: JIGSAW_BOARD.x + ((id % grid) + 0.5) * cell, y: JIGSAW_BOARD.y + (Math.floor(id / grid) + 0.5) * cell };
};
const BOARD_MIDDLE = { x: JIGSAW_BOARD.x + JIGSAW_BOARD.size / 2, y: JIGSAW_BOARD.y + JIGSAW_BOARD.size / 2 };

async function onPage(page: Page, p: Pt): Promise<Pt> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  return { x: box.x + (p.x / DESIGN.width) * box.width, y: box.y + (p.y / DESIGN.height) * box.height };
}

/** A finger pressed at one place, slid to another and lifted (Chrome's touch events), as on a tablet. */
async function fingerDrag(page: Page, from: Pt, to: Pt): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await onPage(page, from)] });
  await page.waitForTimeout(80);
  for (let k = 1; k <= 12; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [await onPage(page, { x: from.x + ((to.x - from.x) * k) / 12, y: from.y + ((to.y - from.y) * k) / 12 })] });
    await page.waitForTimeout(20);
  }
  await page.waitForTimeout(80);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/**
 * One finger of several does one thing: `id` is the finger, `others` the fingers that stay down
 * where they are. Touch events made on the canvas, because Chrome's own touch input cannot lift one
 * finger of two.
 */
async function finger(page: Page, type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel', id: number, at: Pt, others: { id: number; at: Pt }[] = []): Promise<void> {
  const mine = await onPage(page, at);
  const rest: { id: number; x: number; y: number }[] = [];
  for (const o of others) rest.push({ id: o.id, ...(await onPage(page, o.at)) });
  await page.evaluate(
    ({ type, id, mine, rest }) => {
      const canvas = document.querySelector('#game canvas')!;
      const make = (i: number, q: Pt) => new Touch({ identifier: i, target: canvas, clientX: q.x, clientY: q.y, pageX: q.x, pageY: q.y, screenX: q.x, screenY: q.y });
      const touch = make(id, mine);
      const others = rest.map((o) => make(o.id, o));
      const touches = type === 'touchend' || type === 'touchcancel' ? others : [touch, ...others];
      canvas.dispatchEvent(new TouchEvent(type, { changedTouches: [touch], touches, targetTouches: touches, bubbles: true, cancelable: true }));
    },
    { type, id, mine, rest },
  );
  await page.waitForTimeout(40);
}

/**
 * How light the screen is at each of some design points (0 black to 255 white): the one pixel the
 * point is in, from a picture of the page as a child sees it. (The pixels beside it are the soft
 * edge of a 3 px line: a block of four reaches them and reads light about one run in ten.)
 */
async function lightAt(page: Page, pts: Pt[]): Promise<number[]> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const shot = (await page.screenshot()).toString('base64');
  return page.evaluate(
    async ({ shot, box, pts, design }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${shot}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const k = img.width / window.innerWidth;
      return pts.map((p) => {
        const x = Math.floor((box.x + (p.x / design.width) * box.width) * k);
        const y = Math.floor((box.y + (p.y / design.height) * box.height) * k);
        const d = ctx.getImageData(x, y, 1, 1).data;
        return 0.299 * d[0] + 0.587 * d[1] + 0.114 * d[2];
      });
    },
    { shot, box, pts, design: DESIGN },
  );
}

const skill = (page: Page): Promise<{ level: number; rounds: string[] } | undefined> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress') ?? 'null')?.children?.[0]?.skills?.['calm/jigsaw'] ?? undefined);

const mirrorOf = (page: Page, label: string): Promise<{ pressed: string | null; width: number; height: number } | null> =>
  page.evaluate((l) => {
    const b = [...document.querySelectorAll<HTMLButtonElement>('#a11y-mirrors button')].find((el) => !el.hidden && el.getAttribute('aria-label') === l);
    return b ? { pressed: b.getAttribute('aria-pressed'), width: b.offsetWidth, height: b.offsetHeight } : null;
  }, label);

/** How long each showing of the finished picture lasted so far, in ms on the page's clock; one still up is left out. */
const showings = (page: Page): Promise<number[]> =>
  page.evaluate(() => {
    const log = (window as unknown as Hooks).__peekLog;
    const out: number[] = [];
    for (let i = 0; i + 1 < log.length; i++) if (log[i].v === 'open' && log[i + 1].v === 'closed') out.push(log[i + 1].t - log[i].t);
    return out;
  });

/** Jigsaw things that are on their way somewhere: nothing may be, where nothing may glide or bounce. */
const moving = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const scene = (window as unknown as Hooks).__klaGame.scene.getScene('activity');
    return scene.tweens.getTweens().filter((t) => t.isPlaying() && t.targets.some((o) => /^jigsaw-/.test(o.name ?? ''))).length;
  });

/** Nothing of the jigsaw is in a hand or on its way: what was let go has come to rest, and what was placed has had its pop. */
const settled = (page: Page) =>
  expect
    .poll(async () => ((await hand(page)).held === null ? moving(page) : -1), { timeout: waitFor(15_000), intervals: [50] })
    .toBe(0);

/** The game's own clock, which a busy machine runs slower than the wall's. */
const gameClock = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as Hooks).__klaGame.scene.getScene('activity').time.now);

/** Wait until the game has drawn `count` more frames. */
async function frames(page: Page, count: number): Promise<void> {
  const from = await page.evaluate(() => (window as unknown as Hooks).__klaGame.loop.frame);
  await expect.poll(() => page.evaluate(() => (window as unknown as Hooks).__klaGame.loop.frame), { timeout: waitFor(15_000), intervals: [50] }).toBeGreaterThanOrEqual(from + count);
}

/** The guide's soft bobs so far (tapNudge's mark, "listen:<count>"): one for every press the game ignores on purpose. */
const bobs = async (page: Page): Promise<number> => Number(/^listen:(\d+)$/.exec((await page.locator('#game').getAttribute('data-tap-nudge')) ?? '')?.[1] ?? 0);

/** A piece's box on the screen, knobs included. */
const boxOf = (page: Page, id: number): Promise<{ left: number; top: number; right: number; bottom: number }> =>
  page.evaluate((id) => {
    const scene = (window as unknown as Hooks).__klaGame.scene.getScene('activity');
    const view = scene.children.list.find((o) => o.name === `jigsaw-piece-${id}`)!;
    const box = scene.view.game.cut.box(id);
    return { left: view.x + box.left * view.scaleX, top: view.y + box.top * view.scaleX, right: view.x + box.right * view.scaleX, bottom: view.y + box.bottom * view.scaleX };
  }, id);

/** A piece has come to rest, loose, with its whole outline in the resting area. */
async function restsInside(page: Page, id: number): Promise<void> {
  await settled(page);
  const box = await boxOf(page, id);
  expect(box.top, `piece ${id}`).toBeGreaterThanOrEqual(JIGSAW_REST.top);
  expect(box.left, `piece ${id}`).toBeGreaterThanOrEqual(JIGSAW_REST.left);
  expect(box.right, `piece ${id}`).toBeLessThanOrEqual(JIGSAW_REST.right);
  expect(box.bottom, `piece ${id}`).toBeLessThanOrEqual(JIGSAW_REST.bottom);
}

/**
 * Open the jigsaw and say how it went: built (its pieces are there), or ended as a game that
 * cannot load. The mark is set to "asked" first, so one left by the opening before is never read.
 */
async function tryOpen(page: Page): Promise<'built' | 'cannot'> {
  const game = page.locator('#game');
  const last = await game.getAttribute('data-jigsaw-key');
  await page.evaluate(() => {
    document.getElementById('game')!.setAttribute('data-cannot-load', 'asked');
    (window as unknown as Hooks).__klaOpenGame('calm', 'jigsaw');
  });
  let how: 'built' | 'cannot' | null = null;
  await expect
    .poll(
      async () => {
        const cannot = await game.getAttribute('data-cannot-load');
        const key = await game.getAttribute('data-jigsaw-key');
        how = cannot === 'jigsaw' ? 'cannot' : cannot === 'none' && key !== null && key !== last ? 'built' : null;
        return how;
      },
      { timeout: waitFor(30_000), intervals: [50] },
    )
    .not.toBeNull();
  return how!;
}

/**
 * The jigsaw's own console warnings, as a grown-up with the browser's tools open would read them.
 * (Phaser writes one of its own each time these tests open a game over a game: not the jigsaw's.)
 */
function warningsOf(page: Page): string[] {
  const warnings: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'warning' && m.text().startsWith('Jigsaw:')) warnings.push(m.text());
  });
  return warnings;
}

/**
 * Every picture the jigsaw paints is read back empty from now on, as it is while the screen's GPU
 * context is lost, for as long as `__blankPictures` is true.
 */
const BLANK_PICTURES = (): void => {
  const w = window as unknown as Hooks;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 4;
  const blank = new Image();
  blank.src = canvas.toDataURL();
  w.__blankPictures = true;
  const wrap = (game: Hooks['__klaGame']): void => {
    const make = game.textures.addDynamicTexture.bind(game.textures);
    game.textures.addDynamicTexture = (...args: unknown[]) => {
      const tex = make(...args);
      if (tex && w.__blankPictures)
        tex.snapshot = (done: (shot: HTMLImageElement) => void) => {
          setTimeout(() => done(blank), 0);
          return tex;
        };
      return tex;
    };
  };
  // The game is there already, or (set before the page's own scripts ran) it is wrapped the moment it is made.
  if (w.__klaGame) return wrap(w.__klaGame);
  let made: Hooks['__klaGame'] | undefined;
  Object.defineProperty(window, '__klaGame', {
    configurable: true,
    get: () => made,
    set: (game: Hooks['__klaGame']) => {
      made = game;
      wrap(game);
    },
  });
};

/** Note every time the game ends as one that cannot load, with the page's clock. */
const COUNT_CANNOT_LOAD = (): void => {
  const w = window as unknown as Hooks;
  w.__cannot = [];
  const watch = (): void => {
    // This script also runs in documents that are not the game (a deployed preview adds a frame of
    // its own): nothing to count there.
    const game = document.getElementById('game');
    if (!game) return;
    let last = game.getAttribute('data-cannot-load');
    new MutationObserver(() => {
      const v = game.getAttribute('data-cannot-load');
      if (v === last) return;
      last = v;
      if (v === 'jigsaw') w.__cannot.push({ t: performance.now() });
    }).observe(game, { attributes: true, attributeFilter: ['data-cannot-load'] });
  };
  if (document.getElementById('game')) watch();
  else document.addEventListener('DOMContentLoaded', watch);
};

/**
 * The picture's first moment is over (a tap does not put it away before): by the game's own clock,
 * which a busy machine runs slower than the wall's.
 */
const pastGrace = (page: Page) =>
  expect
    .poll(
      () =>
        page.evaluate((ms) => {
          const scene = (window as unknown as Hooks).__klaGame.scene.getScene('activity');
          const up = scene.view.peeking;
          return !up || scene.time.now - up.openedAt >= ms;
        }, JIGSAW_PEEK.graceMs + 50),
      { timeout: waitFor(15_000), intervals: [100] },
    )
    .toBe(true);

const peekIsUp = (page: Page) => expect(page.locator('#game')).toHaveAttribute('data-jigsaw-peek', 'open');
const peekIsAway = (page: Page, timeout = 5_000) => expect(page.locator('#game')).toHaveAttribute('data-jigsaw-peek', 'closed', { timeout: waitFor(timeout) });

test.describe('the jigsaw is a true jigsaw', () => {
  test.setTimeout(waitFor(240_000));

  test('every level deals real pieces: knobs and hollows inside, flat sides on the border, no two alike; the board shows the cut, and the whole faint picture on levels 1 and 2', async ({ page }) => {
    await start(page);
    for (const [level, { grid, outline }] of JIGSAW_LEVELS.entries()) {
      await openAt(page, level);
      const seen = await see(page);
      const label = `level ${level + 1}`;
      expect(seen.pieces, label).toHaveLength(grid * grid);
      for (const p of seen.pieces) {
        const r = Math.floor(p.id / grid);
        const c = p.id % grid;
        const border = [r === 0, c === grid - 1, r === grid - 1, c === 0];
        // Each piece is its own frame of the cut picture, with its shadow under it while it is loose.
        expect(p.face, label).toMatch(/^jigsaw-\d+-face$/);
        expect(p.frame, label).toBe(`p${p.id}`);
        expect(p.shadow, label).toBe(true);
        expect(p.live, label).toBe(true);
        p.sides.forEach((side, i) => {
          if (border[i]) expect(side, `${label} piece ${p.id} side ${i}`).toBe('flat');
          else expect(side, `${label} piece ${p.id} side ${i}`).not.toBe('flat');
        });
        // Its right-hand neighbour's left side is the other half of the same cut; the same going down.
        if (c < grid - 1) expect([p.sides[1], seen.pieces[p.id + 1].sides[3]].sort(), `${label} pieces ${p.id} and ${p.id + 1}`).toEqual(['blank', 'tab']);
        if (r < grid - 1) expect([p.sides[2], seen.pieces[p.id + grid].sides[0]].sort(), `${label} pieces ${p.id} and ${p.id + grid}`).toEqual(['blank', 'tab']);
      }
      // No coin flips: no two pieces have the same flat, knob and hollow sides in the same order, as a finger finds them.
      expect(new Set(seen.pieces.map((p) => p.sides.join())).size, label).toBe(grid * grid);
      // The board: with the faint picture every quarter is mostly drawn on (it used to show the first
      // piece's part only); without it there is only the cut, a few thin lines in every quarter.
      expect(seen.board, label).toHaveLength(4);
      for (const share of seen.board) {
        if (outline) expect(share, label).toBeGreaterThan(0.4);
        else {
          expect(share, label).toBeGreaterThan(0.01);
          expect(share, label).toBeLessThan(0.15);
        }
      }
    }
    expect(thrown.get(page)).toEqual([]);
  });

  test("a loose piece's picture is its own part of the finished picture", async ({ page }) => {
    await start(page);
    await openAt(page, 1);
    const grid = 3;
    // A few points well inside each piece (clear of its hollows and its outline), on the piece's own
    // picture and on the finished picture at the piece's place and at every other place.
    const result = await page.evaluate((grid) => {
      const game = (window as unknown as Hooks).__klaGame;
      const list = game.scene.getScene('activity').children.list;
      const key = list.find((o) => /^jigsaw-piece-/.test(o.name))!.list![0].texture!.key.replace(/-face$/, '');
      const picture = game.textures.get(key).getSourceImage();
      const face = game.textures.get(`${key}-face`);
      const pic = picture.getContext('2d')!;
      const faces = face.getSourceImage().getContext('2d')!;
      const res = picture.height / 480;
      const cell = (480 / grid) * res;
      const spots = [[0, 0], [-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2], [0.1, -0.05]];
      const px = (ctx: CanvasRenderingContext2D, x: number, y: number): number[] => [...ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data];
      const same = (a: number[], b: number[]): boolean => a.every((v, i) => Math.abs(v - b[i]) <= 3);
      let own = 0;
      let all = 0;
      let elsewhere = 0;
      for (let id = 0; id < grid * grid; id++) {
        const f = face.get(`p${id}`);
        const mid = { x: f.cutX + f.width / 2, y: f.cutY + f.height / 2 };
        for (let place = 0; place < grid * grid; place++) {
          const at = { x: ((place % grid) + 0.5) * cell, y: (Math.floor(place / grid) + 0.5) * cell };
          const matches = spots.every(([dx, dy]) => same(px(faces, mid.x + dx * cell, mid.y + dy * cell), px(pic, at.x + dx * cell, at.y + dy * cell)));
          if (place === id) {
            all++;
            if (matches) own++;
          } else if (matches) elsewhere++;
        }
      }
      return { own, all, elsewhere, res };
    }, grid);
    // Every piece shows the picture at its own place, and (the pictures are busy enough) at no other.
    expect(result.own).toBe(result.all);
    expect(result.all).toBe(grid * grid);
    expect(result.elsewhere).toBeLessThanOrEqual(2);
    expect(thrown.get(page)).toEqual([]);
  });

  test('a piece is picked up by its knob, snaps into its place, and placed pieces sit flush', async ({ page }) => {
    await start(page);
    await openAt(page, 0);
    const game = page.locator('#game');
    const before = await see(page);
    const piece = before.pieces.find((p) => p.knob);
    expect(piece, 'a piece with a knob').toBeTruthy();
    const knob = piece!.knob!;
    const to = home(2, piece!.id);
    // In the hand the piece is the size of its place, and the spot under the finger stays under it:
    // so the finger ends as far from the place's middle as the knob is from the piece's, at full size.
    const off = { x: (knob.x - piece!.x) / piece!.scale, y: (knob.y - piece!.y) / piece!.scale };
    await fingerDrag(page, knob, { x: to.x + off.x, y: to.y + off.y });
    await expect(game).toHaveAttribute('data-placed', '1');
    await expect(game).toHaveAttribute('data-hint', 'none');
    await settled(page); // its little pop ends
    // A neighbour goes in by a tap on the piece and a tap on its place.
    const next = piece!.id === 0 ? 1 : 0;
    const loose = (await see(page)).pieces[next];
    await tapDesign(page, loose.x, loose.y);
    await tapDesign(page, home(2, next).x, home(2, next).y);
    await expect(game).toHaveAttribute('data-placed', '2');
    await settled(page);
    const after = await see(page);
    for (const id of [piece!.id, next]) {
      const p = after.pieces[id];
      expect({ x: p.x, y: p.y }, `piece ${id}`).toEqual(home(2, id));
      // Full size, no shadow, and no longer picked up: it is part of the picture now.
      expect(p.scale).toBe(1);
      expect(p.shadow).toBe(false);
      expect(p.live).toBe(false);
    }
    // Flush: exactly one cell apart at full size, so the shared cut is one line with no gap.
    expect(Math.abs(after.pieces[piece!.id].x - after.pieces[next].x) + Math.abs(after.pieces[piece!.id].y - after.pieces[next].y)).toBe(after.cell);
    // One line where they meet, knob and all: nowhere along the cut between them does the board show
    // through (two outlines with a light thread between them read as a doubled line). The cut's two
    // ends are left out: there the line meets the frame and the places that are still empty.
    const between = await page.evaluate(() => (window as unknown as Hooks).__klaGame.scene.getScene('activity').view.game.cut.edge(0, 'e'));
    const ends = [between[0], between[between.length - 1]];
    const along = between.filter((p) => ends.every((e) => Math.hypot(p.x - e.x, p.y - e.y) > 8)).map((p) => ({ x: JIGSAW_BOARD.x + p.x, y: JIGSAW_BOARD.y + p.y }));
    expect(along.length).toBeGreaterThan(20);
    const light = await lightAt(page, along);
    expect(Math.max(...light), `the lightest point on the line between two placed pieces (dark ink is about 57): ${light.map((v) => Math.round(v)).join(' ')}`).toBeLessThan(100);
    // The rest still lie loose, smaller, with their shadows.
    for (const p of after.pieces.filter((q) => q.id !== piece!.id && q.id !== next)) {
      expect(p.scale).toBeLessThan(1);
      expect(p.shadow).toBe(true);
    }
    expect(thrown.get(page)).toEqual([]);
  });

  test('with a piece picked, a tap on its own knob as the board draws it puts it in: no wrong try', async ({ page }) => {
    await start(page);
    await openAt(page, 1);
    const game = page.locator('#game');
    const seen = await see(page);
    // A piece with a knob: the knob's place on the board lies in the next piece's square.
    const piece = seen.pieces.find((p) => p.knob)!;
    const off = { x: (piece.knob!.x - piece.x) / piece.scale, y: (piece.knob!.y - piece.y) / piece.scale };
    const at = { x: home(3, piece.id).x + off.x, y: home(3, piece.id).y + off.y };
    expect(Math.max(Math.abs(off.x), Math.abs(off.y))).toBeGreaterThan(seen.cell / 2);
    await tapDesign(page, piece.x, piece.y);
    expect((await hand(page)).picked).toBe(piece.id);
    await tapDesign(page, at.x, at.y);
    await expect(game).toHaveAttribute('data-placed', '1');
    await expect(game).toHaveAttribute('data-hint', 'none');
    expect(thrown.get(page)).toEqual([]);
  });

  test('the framed picture shows the finished picture for a resting finger, stays six seconds and while the finger rests, and costs nothing', async ({ page }) => {
    await start(page);
    await openAt(page, 1);
    const game = page.locator('#game');
    const before = await see(page);
    const target = await game.getAttribute('data-target');
    // The button is the finished picture, small, in a frame; a screen reader has its name.
    expect(before.thumb?.key).toMatch(/^jigsaw-\d+$/);
    expect(before.thumb!.width).toBeGreaterThanOrEqual(60);
    // The mirrors follow the game about ten times a second, so a just-opened puzzle's is waited for.
    await expect.poll(() => mirrorOf(page, 'See the finished picture')).toMatchObject({ pressed: 'false' });
    const mirror = await mirrorOf(page, 'See the finished picture');
    expect(Math.min(mirror!.width, mirror!.height)).toBeGreaterThanOrEqual(64);
    await peekIsAway(page);

    // A finger that rests on the button: the picture is up while it rests and stays up when it lifts.
    await holdDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y, 900);
    await peekIsUp(page);
    const up = await see(page);
    // The whole picture, the size of the board, over the board.
    expect(up.big).toEqual({ ...BOARD_MIDDLE, width: JIGSAW_BOARD.size, key: before.thumb!.key, alpha: 1 });
    await expect.poll(async () => (await mirrorOf(page, 'See the finished picture'))?.pressed).toBe('true');

    // A tap on the picture puts it away and does nothing else: nothing is picked, nothing is placed.
    await pastGrace(page);
    await tapDesign(page, BOARD_MIDDLE.x, BOARD_MIDDLE.y);
    await peekIsAway(page);
    expect((await see(page)).big).toBeNull();
    expect(await game.getAttribute('data-target')).toBe(target);
    expect(await hand(page)).toEqual({ picked: null, held: null });
    expect((await see(page)).pieces.map((p) => ({ id: p.id, x: p.x, y: p.y, live: p.live }))).toEqual(before.pieces.map((p) => ({ id: p.id, x: p.x, y: p.y, live: p.live })));

    // A double tap on the button does not flash it: the second tap, in its first moment, leaves it
    // up, and left alone it goes by itself after six seconds (timed on the page's own clock from the
    // moment it went up to the moment it went away, so a slow machine cannot make this pass or fail).
    const shown = (await showings(page)).length;
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await page.waitForTimeout(100);
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await peekIsUp(page);
    await peekIsAway(page, 30_000);
    const alone = (await showings(page))[shown];
    expect(alone).toBeGreaterThanOrEqual(JIGSAW_PEEK.ms - 100);

    // A finger that stays on the button past the six seconds keeps the picture. The wait is for the
    // game's own six seconds to have run out (the picture's time is up, and it is still there), not
    // for a guess in wall time; and it goes in the very frame the finger lifts, not some time after.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await onPage(page, JIGSAW_PEEK)] });
    await peekIsUp(page);
    await page.waitForFunction(
      () => {
        const up = (window as unknown as Hooks).__klaGame.scene.getScene('activity').view.peeking;
        return !up || up.due;
      },
      null,
      { timeout: waitFor(60_000) },
    );
    await frames(page, 10);
    expect(await page.evaluate(() => (window as unknown as Hooks).__klaGame.scene.getScene('activity').view.peeking?.due ?? null), 'its time is up and it is still shown').toBe(true);
    await peekIsUp(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    await peekIsAway(page);
    const went = await page.evaluate(() => {
      const w = window as unknown as Hooks;
      return { closed: w.__peekLog[w.__peekLog.length - 1], lift: w.__lifts[w.__lifts.length - 1] };
    });
    expect(went.closed.v).toBe('closed');
    expect(went.closed.frame, 'it goes in the frame of the lift').toBe(went.lift);
    const rested = (await showings(page))[shown + 1];
    expect(rested).toBeGreaterThanOrEqual(JIGSAW_PEEK.ms - 100);

    // A keyboard or a switch opens and closes it by its mirror.
    for (const state of ['open', 'closed']) {
      await page.evaluate(() => [...document.querySelectorAll<HTMLButtonElement>('#a11y-mirrors button')].find((b) => !b.hidden && b.getAttribute('aria-label') === 'See the finished picture')!.focus());
      await page.keyboard.press('Enter');
      await expect(game).toHaveAttribute('data-jigsaw-peek', state);
    }

    // Looking is never a wrong try: nothing placed, no hint, and the whole puzzle done after it is a clean first-time round.
    await expect(game).toHaveAttribute('data-placed', '0');
    await expect(game).toHaveAttribute('data-hint', 'none');
    await expect(game).toHaveAttribute('data-points', '0');
    await playToEnd(page, 'jigsaw', 300);
    expect((await skill(page))?.rounds).toEqual(['first']);
    expect(thrown.get(page)).toEqual([]);
  });

  test('while the picture is up, a press on a loose piece beside it puts the picture away and picks that piece up; a piece under the picture is not pressed through it; the X acts at once', async ({ page }) => {
    await start(page);
    await openAt(page, 1);
    const game = page.locator('#game');
    const pieces = (await see(page)).pieces;
    const [a, b, c] = pieces;

    // In the picture's first moment too: the press that puts it away picks the piece up.
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await peekIsUp(page);
    await tapDesign(page, a.x, a.y);
    await peekIsAway(page);
    expect((await hand(page)).picked).toBe(a.id);

    // A piece that is already picked stays picked: the press that puts the picture away does not put it back.
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await peekIsUp(page);
    await pastGrace(page);
    await tapDesign(page, a.x, a.y);
    await peekIsAway(page);
    expect((await hand(page)).picked).toBe(a.id);
    // Another piece pressed the same way becomes the picked one.
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await peekIsUp(page);
    await tapDesign(page, b.x, b.y);
    await peekIsAway(page);
    expect((await hand(page)).picked).toBe(b.id);
    await tapDesign(page, b.x, b.y); // put back
    expect((await hand(page)).picked).toBeNull();

    // A piece left lying half over the board's edge is half under the big picture. A press on that
    // half, with the picture up, only puts the picture away; with it away, the same press picks the piece.
    const edge = { x: JIGSAW_BOARD.x + JIGSAW_BOARD.size + 8, y: 520 };
    await fingerDrag(page, c, edge);
    await settled(page);
    const lying = (await see(page)).pieces[c.id];
    expect(lying.live).toBe(true);
    const under = { x: lying.x - 20, y: lying.y };
    expect(under.x).toBeLessThan(JIGSAW_BOARD.x + JIGSAW_BOARD.size + 14);
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await peekIsUp(page);
    await pastGrace(page);
    await tapDesign(page, under.x, under.y);
    await peekIsAway(page);
    expect(await hand(page)).toEqual({ picked: null, held: null });
    await tapDesign(page, under.x, under.y);
    expect((await hand(page)).picked).toBe(c.id);
    await tapDesign(page, under.x, under.y);

    // A drag that begins on a loose piece with the picture up: the picture goes and the piece goes in, in one press.
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await peekIsUp(page);
    await fingerDrag(page, a, home(3, a.id));
    await peekIsAway(page);
    await expect(game).toHaveAttribute('data-placed', '1');
    await expect(game).toHaveAttribute('data-hint', 'none');

    // The X is not behind the picture: one tap closes the game.
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await peekIsUp(page);
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(10_000) });
    expect(thrown.get(page)).toEqual([]);
  });

  test('a piece belongs to the finger that picked it up: a second finger never moves it, drops it or places it', async ({ page }) => {
    await start(page);
    await openAt(page, 1);
    const game = page.locator('#game');
    const pieces = (await see(page)).pieces;
    const a = pieces[4];
    const other = pieces[2];
    const at = async (id: number): Promise<Pt> => {
      const p = (await see(page)).pieces[id];
      return { x: Math.round(p.x), y: Math.round(p.y) };
    };

    // Finger 1 drags a piece and holds it in the air.
    await finger(page, 'touchstart', 1, a);
    let held = { x: a.x, y: a.y };
    for (let k = 1; k <= 6; k++) {
      held = { x: a.x - 10 * k, y: a.y + 4 * k };
      await finger(page, 'touchmove', 1, held);
    }
    expect((await hand(page)).held).toBe(a.id);
    const inAir = await at(a.id);
    // Finger 2 taps an empty part of the panel and lifts: the piece is still under finger 1.
    const blank = { x: 860, y: 215 };
    await finger(page, 'touchstart', 2, blank, [{ id: 1, at: held }]);
    await finger(page, 'touchend', 2, blank, [{ id: 1, at: held }]);
    expect((await hand(page)).held).toBe(a.id);
    expect(await at(a.id)).toEqual(inAir);
    // Finger 2 presses another loose piece and lifts: one piece in the air at a time, so nothing is picked.
    await finger(page, 'touchstart', 2, other, [{ id: 1, at: held }]);
    await finger(page, 'touchmove', 2, { x: other.x + 40, y: other.y + 40 }, [{ id: 1, at: held }]);
    await finger(page, 'touchend', 2, { x: other.x + 40, y: other.y + 40 }, [{ id: 1, at: held }]);
    expect(await hand(page)).toEqual({ picked: null, held: a.id });
    expect(await at(other.id)).toEqual({ x: Math.round(other.x), y: Math.round(other.y) });
    // Finger 1 moves on, and the piece goes with it.
    const on = { x: held.x - 50, y: held.y };
    await finger(page, 'touchmove', 1, on);
    expect((await at(a.id)).x).toBe(inAir.x - 50);

    // Finger 1 carries the piece over its own place; finger 2 taps another place and lifts: no wrong try, nothing dropped.
    const mine = home(3, a.id);
    for (let k = 1; k <= 8; k++) await finger(page, 'touchmove', 1, { x: on.x + ((mine.x - on.x) * k) / 8, y: on.y + ((mine.y - on.y) * k) / 8 });
    const wrong = home(3, a.id === 8 ? 0 : 8);
    await finger(page, 'touchstart', 2, wrong, [{ id: 1, at: mine }]);
    await finger(page, 'touchend', 2, wrong, [{ id: 1, at: mine }]);
    await page.waitForTimeout(300);
    await expect(game).toHaveAttribute('data-hint', 'none');
    await expect(game).toHaveAttribute('data-placed', '0');
    expect((await hand(page)).held).toBe(a.id);
    // Finger 1 lets go over the place: it goes in.
    await finger(page, 'touchend', 1, mine);
    await expect(game).toHaveAttribute('data-placed', '1');
    await expect(game).toHaveAttribute('data-hint', 'none');
    expect(thrown.get(page)).toEqual([]);
  });

  test('a carried piece is never left hanging: a lift that another part of the game takes still lets it go, where it is, and the next press is not eaten', async ({ page }) => {
    await start(page);
    await openAt(page, 1);
    const game = page.locator('#game');
    const dealt = (await see(page)).pieces;
    const a = dealt[0];

    // Carried up to the sound button in the corner of the screen and let go there: the corner
    // buttons' own scene takes that lift, and the jigsaw never hears it.
    await fingerDrag(page, a, { x: 1116, y: 64 });
    // Let go all the same, and judged as a drop there: it comes to rest under the bar row, loose.
    await restsInside(page, a.id);
    expect((await see(page)).pieces[a.id]).toMatchObject({ scale: a.scale, live: true, shadow: true });
    await expect(game).toHaveAttribute('data-placed', '0');
    await expect(game).toHaveAttribute('data-hint', 'none');
    // The other pieces these steps use: the three that lie furthest from where it came to rest, so none is under it.
    const rested = (await see(page)).pieces[a.id];
    const [b, c, d] = dealt.filter((p) => p.id !== a.id).sort((p, q) => Math.hypot(q.x - rested.x, q.y - rested.y) - Math.hypot(p.x - rested.x, p.y - rested.y));
    // The next tap on a piece picks that piece.
    await tapDesign(page, b.x, b.y);
    expect(await hand(page)).toEqual({ picked: b.id, held: null });

    // One finger carries a piece; another taps "?"; the first lifts over the how-to card, which takes every touch.
    await finger(page, 'touchstart', 1, c);
    let held = { x: c.x, y: c.y };
    for (let k = 1; k <= 4; k++) {
      held = { x: c.x + 6 * k, y: c.y + 6 * k };
      await finger(page, 'touchmove', 1, held);
    }
    expect((await hand(page)).held).toBe(c.id);
    await finger(page, 'touchstart', 2, ACTIVITY_BAR.help, [{ id: 1, at: held }]);
    await finger(page, 'touchend', 2, ACTIVITY_BAR.help, [{ id: 1, at: held }]);
    await expect(game).toHaveAttribute('data-tutorial', 'replay');
    expect((await hand(page)).held).toBe(c.id);
    await finger(page, 'touchend', 1, held);
    // Let go where it was, with the card still up.
    await restsInside(page, c.id);
    await expect(game).toHaveAttribute('data-tutorial', 'replay');
    expect((await see(page)).pieces[c.id]).toMatchObject({ scale: c.scale, live: true, shadow: true });
    await tapDesign(page, CARD.play, CARD.y);
    await expect(game).toHaveAttribute('data-tutorial', 'none');
    await tapDesign(page, d.x, d.y);
    expect(await hand(page)).toEqual({ picked: d.id, held: null });
    await expect(game).toHaveAttribute('data-placed', '0');
    await expect(game).toHaveAttribute('data-hint', 'none');
    expect(thrown.get(page)).toEqual([]);
  });

  test('a piece let go above the board is moved down into the resting area, onto its own place: it goes in, and that is no wrong try', async ({ page }) => {
    await start(page);
    const game = page.locator('#game');
    // The top right piece on level 1, and a top row piece on level 3: let go over its own column,
    // above the board. The resting area begins lower, and what is moved into it lies within the snap.
    for (const [level, id] of [
      [0, 1],
      [2, 1],
    ]) {
      await openAt(page, level);
      const grid = JIGSAW_LEVELS[level].grid;
      const piece = (await see(page)).pieces[id];
      const place = home(grid, id);
      await fingerDrag(page, piece, { x: place.x, y: 245 });
      await expect(game, `level ${level + 1}`).toHaveAttribute('data-placed', '1');
      await expect(game, `level ${level + 1}`).toHaveAttribute('data-hint', 'none');
      await settled(page);
      expect((await see(page)).pieces[id], `level ${level + 1}`).toMatchObject({ ...place, scale: 1, live: false, shadow: false });
    }
    expect(thrown.get(page)).toEqual([]);
  });

  test('every press the game ignores on purpose still answers with the soft bob: another piece or the picture button while a piece is held, and the board while a finger rests on another piece', async ({ page }) => {
    await start(page);
    await openAt(page, 1);
    const game = page.locator('#game');
    const [a, b] = (await see(page)).pieces;
    const one = [{ id: 1, at: a }];

    // Finger 1 rests on a piece. Finger 2 presses another piece: not picked, and answered.
    await finger(page, 'touchstart', 1, a);
    let count = await bobs(page);
    await finger(page, 'touchstart', 2, b, one);
    expect(await bobs(page)).toBe(count + 1);
    await finger(page, 'touchend', 2, b, one);
    expect(await hand(page)).toEqual({ picked: null, held: a.id });
    // Finger 2 presses the picture button: the picture stays closed, and the press is answered.
    count = await bobs(page);
    await finger(page, 'touchstart', 2, JIGSAW_PEEK, one);
    expect(await bobs(page)).toBe(count + 1);
    await finger(page, 'touchend', 2, JIGSAW_PEEK, one);
    await peekIsAway(page);
    expect((await showings(page)).length).toBe(0);
    // Finger 1 lifts: that was a tap, and the piece is picked.
    await finger(page, 'touchend', 1, a);
    expect(await hand(page)).toEqual({ picked: a.id, held: null });

    // Finger 1 rests on another piece. Finger 2 taps the board, on the picked piece's own place:
    // nothing is placed, nothing is a try, the picked piece stays picked, and the tap is answered.
    const other = [{ id: 1, at: b }];
    await finger(page, 'touchstart', 1, b);
    count = await bobs(page);
    const place = home(3, a.id);
    await finger(page, 'touchstart', 2, place, other);
    expect(await bobs(page)).toBe(count + 1);
    await finger(page, 'touchend', 2, place, other);
    expect(await hand(page)).toEqual({ picked: a.id, held: b.id });
    await expect(game).toHaveAttribute('data-placed', '0');
    await expect(game).toHaveAttribute('data-hint', 'none');
    await finger(page, 'touchend', 1, b);
    expect(await hand(page)).toEqual({ picked: b.id, held: null });
    // A press the game takes does not bob.
    count = await bobs(page);
    await tapDesign(page, home(3, b.id).x, home(3, b.id).y);
    await expect(game).toHaveAttribute('data-placed', '1');
    expect(await bobs(page)).toBe(count);
    expect(thrown.get(page)).toEqual([]);
  });

  test('a piece dropped on the bar row comes to rest under it: the picture button and the X keep their taps, and no piece rests off the screen', async ({ page }) => {
    await start(page);
    await openAt(page, 0);
    const game = page.locator('#game');
    const [a, b, c] = (await see(page)).pieces;
    const rests = (id: number): Promise<void> => restsInside(page, id);
    // Onto the picture button, onto the X, and off the bottom right corner of the screen.
    await fingerDrag(page, a, { x: JIGSAW_PEEK.x, y: 150 });
    await rests(a.id);
    await fingerDrag(page, b, { x: ACTIVITY_BAR.close.x, y: 150 });
    await rests(b.id);
    await fingerDrag(page, c, { x: 1175, y: 815 });
    await rests(c.id);
    // The button under where the first piece was dropped still shows the picture, and nothing was picked.
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await peekIsUp(page);
    expect((await hand(page)).picked).toBeNull();
    // And the X closes the game with one tap.
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(10_000) });
    expect(thrown.get(page)).toEqual([]);
  });

  test("the third miss makes the piece's place glow in the piece's own shape, and the piece goes back; the picture button says it is there after the opening line and after a piece's second miss", async ({ page }) => {
    await start(page);
    await openAt(page, 1);
    const game = page.locator('#game');
    // The opening line has been said: the button gives its one wiggle.
    await expect(game).toHaveAttribute('data-jigsaw-peek-hint', '1', { timeout: waitFor(15_000) });
    const piece = (await see(page)).pieces[0];
    // Piece 0 belongs top left; the bottom right place is another piece's.
    const wrong = home(3, 8);
    const hints = ['1', '2', '2'];
    for (const [i, hint] of ['say', 'say', 'show'].entries()) {
      // Carried there and let go: the piece has left where it lay, so "it goes back" is something it does.
      await fingerDrag(page, piece, wrong);
      await expect(game).toHaveAttribute('data-hint', hint);
      // Once more after the second miss with this piece, and not after the first or the third.
      await expect(game).toHaveAttribute('data-jigsaw-peek-hint', hints[i]);
      // Back where it lay, loose, at its loose size.
      await settled(page);
      expect((await see(page)).pieces[0], `after miss ${i + 1}`).toMatchObject({ x: piece.x, y: piece.y, scale: piece.scale, live: true, shadow: true });
    }
    const seen = await see(page);
    expect(seen.glow).toEqual({ type: 'Graphics', ...home(3, 0) });
    await expect(game).toHaveAttribute('data-placed', '0');
    // A wiggle, not the steady ring that Calm gets.
    expect(await page.evaluate(() => (window as unknown as Hooks).__klaGame.scene.getScene('activity').children.list.some((o) => o.name === 'jigsaw-peek-glow'))).toBe(false);
    expect(thrown.get(page)).toEqual([]);
  });

  test('a puzzle made from one of her own saved pictures is cut into real pieces too', async ({ page }) => {
    await start(page);
    await open(page);
    // A sticker picture of her own, kept on this device only.
    await page.evaluate(async () => {
      const kinds = ['kite', 'bird', 'crab', 'shell', 'bucket', 'turtle'];
      const pieces = kinds.map((k, i) => ({ uid: i + 1, kind: `sticker-${k}`, x: 290 + (i % 3) * 180, y: 380 + Math.floor(i / 3) * 250, scale: 1.3, angle: i % 2 ? 8 : -6 }));
      await (window as unknown as Hooks).__klaGame.scene.getScene('activity').svc.pictures.save('maker/sticker-scene', { backdrop: 'beach' }, pieces);
    });
    const game = page.locator('#game');
    // Half the time the puzzle is one of hers.
    await expect(async () => {
      await open(page);
      expect(await game.getAttribute('data-jigsaw')).toBe('mine');
    }).toPass({ timeout: waitFor(120_000) });
    await expect(game).toHaveAttribute('data-jigsaw-picture', 'mine');
    const seen = await see(page);
    expect(seen.pieces).toHaveLength(4);
    for (const p of seen.pieces) {
      expect(p.sides.filter((s) => s === 'flat')).toHaveLength(2);
      expect(p.sides.filter((s) => s !== 'flat')).toHaveLength(2);
      expect(p.shadow).toBe(true);
    }
    // Her picture is on the board, faint, and on the button.
    for (const share of seen.board) expect(share).toBeGreaterThan(0.4);
    expect(seen.thumb?.key).toMatch(/^jigsaw-\d+$/);
    await playToEnd(page, 'jigsaw', 60);
    expect(thrown.get(page)).toEqual([]);
  });

  test('a saved picture with a thing this build cannot draw still makes a puzzle: the thing is left out, a console warning names its kind, and she is never thrown out', async ({ page }) => {
    const warnings = warningsOf(page);
    await start(page);
    await open(page);
    // A picture of hers with a sticker and a thing no build draws any more (renamed or removed since she made it).
    await page.evaluate(async () => {
      const pieces = [
        { uid: 1, kind: 'sticker-kite', x: 300, y: 400, scale: 1.2, angle: 0 },
        { uid: 2, kind: 'old-windmill', x: 500, y: 450, scale: 1, angle: 0 },
      ];
      await (window as unknown as Hooks).__klaGame.scene.getScene('activity').svc.pictures.save('maker/sticker-scene', { backdrop: 'beach' }, pieces);
    });
    const game = page.locator('#game');
    let mine = 0;
    for (let i = 0; i < 14; i++) {
      expect(await tryOpen(page), `opening ${i + 1}`).toBe('built');
      if ((await game.getAttribute('data-jigsaw')) !== 'mine') continue;
      mine++;
      // Her picture, cut into pieces, with the rest of it painted.
      const seen = await see(page);
      expect(seen.pieces).toHaveLength(4);
      for (const share of seen.board) expect(share).toBeGreaterThan(0.4);
    }
    // Half the openings are her picture; each wrote its one warning, and the warning names the kind.
    expect(mine).toBeGreaterThan(0);
    expect(warnings.filter((text) => text.includes('old-windmill'))).toHaveLength(mine);
    // Nothing of a picture that was not used stays behind.
    const key = (await game.getAttribute('data-jigsaw-key'))!;
    expect(await page.evaluate(() => (window as unknown as Hooks).__klaGame.textures.getTextureKeys().filter((k) => /^jigsaw-\d+/.test(k)).sort())).toEqual([key, `${key}-board`, `${key}-face`, `${key}-under`]);
    expect(thrown.get(page)).toEqual([]);
  });

  test("a picture of hers that cannot be painted gives way to one of the game's own, with a console warning that names the error", async ({ page }) => {
    const warnings = warningsOf(page);
    await start(page);
    await open(page);
    // Her one saved picture holds a thing that throws when it is painted.
    await page.evaluate(() => {
      const bad = {
        uid: 1,
        kind: 'sticker-kite',
        x: 300,
        y: 400,
        angle: 0,
        get scale(): number {
          throw new Error('a thing with no size');
        },
      };
      (window as unknown as Hooks).__klaGame.scene.getScene('activity').svc.pictures.list = () => Promise.resolve([{ id: 'p1', activity: 'maker/sticker-scene', scene: { backdrop: 'beach' }, pieces: [bad], savedAt: 0 }]);
    });
    const game = page.locator('#game');
    let stoodIn = 0;
    for (let i = 0; i < 14; i++) {
      const before = warnings.length;
      expect(await tryOpen(page), `opening ${i + 1}`).toBe('built');
      // Never her picture: it cannot be painted.
      await expect(game).toHaveAttribute('data-jigsaw', 'world');
      expect(await game.getAttribute('data-jigsaw-picture')).not.toBe('mine');
      if (warnings.length === before) continue;
      stoodIn++;
      expect(warnings.slice(before)).toHaveLength(1);
      expect(warnings[before]).toContain('a thing with no size');
      expect((await see(page)).pieces).toHaveLength(4);
    }
    // Half the openings chose her picture, and one of the game's own stood in.
    expect(stoodIn).toBeGreaterThan(0);
    const key = (await game.getAttribute('data-jigsaw-key'))!;
    expect(await page.evaluate(() => (window as unknown as Hooks).__klaGame.textures.getTextureKeys().filter((k) => /^jigsaw-\d+/.test(k)).sort())).toEqual([key, `${key}-board`, `${key}-face`, `${key}-under`]);
    expect(thrown.get(page)).toEqual([]);
  });

  test('locked to the jigsaw, a picture that reads back empty is tried again three times, 2 s apart, and the opening line is said once; then the panel closes as after the X', async ({ page }) => {
    await start(page);
    await open(page);
    const game = page.locator('#game');
    await page.evaluate(BLANK_PICTURES);
    await page.evaluate(COUNT_CANNOT_LOAD);
    await page.evaluate(() => {
      const w = window as unknown as Hooks;
      const svc = w.__klaGame.scene.getScene('activity').svc;
      // A grown-up locked her to this one game.
      svc.areaLock.set({ kind: 'activity', worldId: 'calm', activityId: 'jigsaw' });
      // Every line the game asks for from here on (asked for whether or not the voice may speak yet).
      w.__said = [];
      const say = svc.lines.say.bind(svc.lines);
      svc.lines.say = (id: string, speaker?: string) => {
        w.__said.push(id);
        return say(id, speaker);
      };
      w.__klaOpenGame('calm', 'jigsaw');
    });
    // It gives up by itself after the last try: the panel closes. Setting the lock already marks no
    // game open (before this one is even built), so the tries are waited for first, then the close.
    await expect
      .poll(() => page.evaluate(() => (window as unknown as Hooks).__cannot.length), { timeout: waitFor(60_000) })
      .toBe(1 + CANNOT_LOAD.reopens);
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(10_000) });
    const { cannot, said } = await page.evaluate(() => {
      const w = window as unknown as Hooks;
      return { cannot: w.__cannot.map((c) => c.t), said: w.__said };
    });
    // The opening and three more tries, each two seconds after the last (the game's clock counts the whole
    // frame a wait began in, so on a busy machine a wait is one slow frame short: 1,885 ms was seen on GitHub).
    expect(cannot).toHaveLength(1 + CANNOT_LOAD.reopens);
    for (let i = 1; i < cannot.length; i++) expect(cannot[i] - cannot[i - 1], `try ${i + 1}`).toBeGreaterThanOrEqual(CANNOT_LOAD.waitMs - 400);
    // The opening line was asked for once, by the first opening, and nothing else was said.
    expect(said).toHaveLength(1);
    expect(await page.evaluate(() => (window as unknown as Hooks).__klaGame.textures.getTextureKeys().filter((k) => /^jigsaw-\d+/.test(k)))).toEqual([]);
    expect(thrown.get(page)).toEqual([]);
  });

  test('a puzzle that was closed or begun again before its picture was cut builds nothing and leaves no textures', async ({ page }) => {
    await start(page);
    await open(page);
    // Opened again and again with no wait between: each panel's saved pictures are still being read
    // when the next one starts.
    for (let i = 0; i < 8; i++) {
      await page.evaluate(() => {
        const w = window as unknown as Hooks;
        w.__klaOpenGame('calm', 'jigsaw');
        w.__klaOpenGame('calm', 'jigsaw');
      });
      await page.waitForTimeout(i * 15);
    }
    await open(page);
    // Anything late has had its time: a second and a half on the game's own clock.
    const from = await gameClock(page);
    await expect.poll(async () => (await gameClock(page)) - from, { timeout: waitFor(30_000), intervals: [100] }).toBeGreaterThanOrEqual(1500);
    const game = page.locator('#game');
    const key = (await game.getAttribute('data-jigsaw-key'))!;
    const found = await page.evaluate(() => {
      const w = window as unknown as Hooks;
      const list = w.__klaGame.scene.getScene('activity').children.list;
      const count = (test: (name: string) => boolean): number => list.filter((o) => test(o.name)).length;
      return {
        pieces: count((n) => /^jigsaw-piece-\d+$/.test(n)),
        boards: count((n) => n === 'jigsaw-board-picture'),
        buttons: count((n) => n === 'jigsaw-peek'),
        textures: w.__klaGame.textures.getTextureKeys().filter((k) => /^jigsaw-\d+/.test(k)).sort(),
      };
    });
    const grid = JIGSAW_LEVELS[Number(await game.getAttribute('data-level')) - 1].grid;
    expect(found).toEqual({ pieces: grid * grid, boards: 1, buttons: 1, textures: [key, `${key}-board`, `${key}-face`, `${key}-under`] });
    // Closed: none of its textures stay.
    await tapDesign(page, ACTIVITY_BAR.close.x, ACTIVITY_BAR.close.y);
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(10_000) });
    expect(await page.evaluate(() => (window as unknown as Hooks).__klaGame.textures.getTextureKeys().filter((k) => /^jigsaw-\d+/.test(k)))).toEqual([]);
    expect(thrown.get(page)).toEqual([]);
  });

  test('with Calm on nothing glides or bounces: the finished picture is up at once, a piece is put in its place, and the button shows a steady ring where it would wiggle', async ({ page }) => {
    // Calm, saved the way the grown-ups' page saves it, before the game starts.
    await page.addInitScript(() => {
      if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], calm: true }] }));
    });
    await start(page);
    await expect(page.locator('html')).toHaveAttribute('data-calm', '1');
    await openAt(page, 0);
    const game = page.locator('#game');
    // The button's hint after the opening line: a ring that stands still, for a moment.
    await expect(game).toHaveAttribute('data-jigsaw-peek-hint', '1', { timeout: waitFor(15_000) });
    expect(await moving(page)).toBe(0);
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await peekIsUp(page);
    expect((await see(page)).big?.alpha).toBe(1);
    expect(await moving(page)).toBe(0);
    await pastGrace(page);
    await tapDesign(page, BOARD_MIDDLE.x, BOARD_MIDDLE.y);
    await peekIsAway(page);
    const piece = (await see(page)).pieces[0];
    await tapDesign(page, piece.x, piece.y);
    await tapDesign(page, home(2, 0).x, home(2, 0).y);
    await expect(game).toHaveAttribute('data-placed', '1');
    expect(await moving(page)).toBe(0);
    expect((await see(page)).pieces[0]).toMatchObject({ ...home(2, 0), scale: 1, shadow: false });
    expect(thrown.get(page)).toEqual([]);
  });

  test('the how-to card shows the real game: cut pieces, their shadows, the cut on the board, and a step that presses the framed picture and shows it big', async ({ page }) => {
    await start(page);
    await openAt(page, 0);
    const game = page.locator('#game');
    await tapDesign(page, ACTIVITY_BAR.help.x, ACTIVITY_BAR.help.y);
    await expect(game).toHaveAttribute('data-tutorial', 'replay');
    const keys = (): Promise<string[]> =>
      page.evaluate(() => {
        const list = (window as unknown as Hooks).__klaGame.scene.getScene('activity').children.list;
        const find = (things: Thing[], name: string): Thing | null => {
          for (const o of things) {
            if (o.name === name) return o;
            const inner = o.list ? find(o.list, name) : null;
            if (inner) return inner;
          }
          return null;
        };
        const out: string[] = [];
        const walk = (things: Thing[]): void => {
          for (const o of things) {
            if (o.texture?.key && o.frame && o.visible) out.push(`${o.texture.key}:${o.frame.name}${o.name ? `:${o.name}` : ''}`);
            if (o.list) walk(o.list);
          }
        };
        walk(find(list, 'tutorial-stage')?.list ?? []);
        return out;
      });
    const named = async (name: string): Promise<number> => (await keys()).filter((k) => k.endsWith(`:${name}`)).length;
    const step = (n: number) => expect(game).toHaveAttribute('data-tutorial-step', String(n), { timeout: waitFor(10_000) });
    const next = () => tapDesign(page, CARD.next, CARD.y);
    // Four pieces of the game's own cut picture, the ones that wait with their shadows, on a board that shows the cut.
    await expect.poll(async () => (await keys()).filter((k) => k.startsWith('jigsaw-how-to-face:')).sort(), { timeout: waitFor(10_000) }).toEqual(['p0', 'p1', 'p2', 'p3'].map((f) => `jigsaw-how-to-face:${f}`));
    const first = await keys();
    expect(first.filter((k) => k.startsWith('jigsaw-how-to-board:'))).toHaveLength(1);
    // Piece 3 waits all through step 1; piece 0 waits until the hand has put it in.
    const waiting = first.filter((k) => k.startsWith('jigsaw-how-to-under:'));
    expect(waiting).toContain('jigsaw-how-to-under:p3');
    for (const k of waiting) expect(['jigsaw-how-to-under:p0', 'jigsaw-how-to-under:p3']).toContain(k);
    // The framed picture is on the card from the start, as it is in the game's bar; the big one is not.
    expect(first.filter((k) => k.endsWith(':how-to-peek-button'))).toEqual(['jigsaw-how-to:__BASE:how-to-peek-button']);
    // A dot for each step: four on this card.
    expect(await page.evaluate(() => (window as unknown as Hooks).__klaGame.scene.getScene('activity').children.list.find((o) => o.name === 'tutorial-overlay')!.list!.filter((o) => o.type === 'Arc').length)).toBe(4);

    // Step 2 of 4 (held there by the arrow): a finger presses the framed picture and the picture comes up big.
    await next();
    await step(2);
    await expect.poll(() => named('how-to-peek-big'), { timeout: waitFor(15_000), intervals: [100] }).toBe(1);
    expect((await keys()).filter((k) => k.endsWith(':how-to-peek-big'))).toEqual(['jigsaw-how-to:__BASE:how-to-peek-big']);
    // Step 3: the big picture has gone again, and the last piece is dragged in.
    await next();
    await step(3);
    await expect.poll(() => named('how-to-peek-big'), { timeout: waitFor(10_000), intervals: [100] }).toBe(0);
    await expect.poll(async () => (await keys()).filter((k) => k.startsWith('jigsaw-how-to-under:')), { timeout: waitFor(15_000), intervals: [100] }).toEqual([]);
    // The star is the fourth step and the last: the arrow goes no further.
    await next();
    await step(4);
    await next();
    await page.waitForTimeout(400);
    await step(4);
    // "Let's play!" puts the card away: the game is as it was.
    await tapDesign(page, CARD.play, CARD.y);
    await expect(game).toHaveAttribute('data-tutorial', 'none');
    await expect(game).toHaveAttribute('data-placed', '0');
    expect(thrown.get(page)).toEqual([]);
  });
});

test.describe('the picture button is free while the guide talks', () => {
  // Every other test here pins the wait off (tests/e2e/test.ts): with it on, the game's taps wait
  // while the guide explains the game and after a wrong try. The button is help, like "say it again".
  test.use({ pinListen: null });
  test.setTimeout(waitFor(240_000));

  /** End what is being said, line after line, until the game takes taps again. */
  async function letItFinish(page: Page): Promise<void> {
    const game = page.locator('#game');
    await expect(async () => {
      await endSpeech(page);
      expect(await game.getAttribute('data-listen')).toBe('open');
    }).toPass({ timeout: waitFor(40_000), intervals: [250] });
  }
  const saying = (page: Page): Promise<string | null> => page.evaluate(() => (window as unknown as Hooks).__klaGame.scene.getScene('activity').svc.lines.speaking?.id ?? null);

  test('a press during the opening line shows the picture and the line plays on; a press in the wait after a wrong try shows it too, and neither is a try', async ({ page }) => {
    // Speech stays "being said" until the test ends it, so "while the guide talks" is exact.
    await start(page, { hold: true });
    const game = page.locator('#game');
    // A first tap anywhere unlocks the voice, as a child's first touch does.
    await tapDesign(page, 60, 780);
    await openAt(page, 1);
    await expect(game).toHaveAttribute('data-listen', 'hold');
    const line = await saying(page);
    expect(line, 'the opening line is being said').not.toBeNull();
    const said = (await spoken(page)).length;
    const piece = (await see(page)).pieces[0];

    // A piece does not answer yet: the game's taps wait.
    await tapDesign(page, piece.x, piece.y);
    await expect(game).toHaveAttribute('data-held-taps', '1');
    expect((await hand(page)).picked).toBeNull();
    // The picture button does.
    await holdDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y, 300);
    await peekIsUp(page);
    await expect(game).toHaveAttribute('data-held-taps', '1');
    // The line is neither cut nor begun again.
    expect(await saying(page)).toBe(line);
    expect((await spoken(page)).length).toBe(said);
    await expect(game).toHaveAttribute('data-listen', 'hold');
    // A press on a piece beside the picture puts the picture away; the piece still waits for the guide.
    await pastGrace(page);
    await tapDesign(page, piece.x, piece.y);
    await peekIsAway(page);
    expect((await hand(page)).picked).toBeNull();
    expect(await saying(page)).toBe(line);

    // The line plays to its end, and the game takes taps.
    await letItFinish(page);
    await tapDesign(page, piece.x, piece.y);
    expect((await hand(page)).picked).toBe(piece.id);
    // A wrong try: the hint is said and the game's taps wait again.
    const wrong = home(3, piece.id === 8 ? 0 : 8);
    await tapDesign(page, wrong.x, wrong.y);
    await expect(game).toHaveAttribute('data-hint', 'say');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    const hint = await saying(page);
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await peekIsUp(page);
    expect(await saying(page)).toBe(hint);
    // Looking was not a try: still the first hint, nothing placed, and the next miss is the second, not the third.
    await expect(game).toHaveAttribute('data-hint', 'say');
    await expect(game).toHaveAttribute('data-placed', '0');
    await pastGrace(page);
    await tapDesign(page, BOARD_MIDDLE.x, BOARD_MIDDLE.y);
    await peekIsAway(page);
    await letItFinish(page);
    await tapDesign(page, piece.x, piece.y);
    await tapDesign(page, wrong.x, wrong.y);
    await expect(game).toHaveAttribute('data-hint', 'say');
    await letItFinish(page);
    await tapDesign(page, piece.x, piece.y);
    await tapDesign(page, wrong.x, wrong.y);
    await expect(game).toHaveAttribute('data-hint', 'show');
    expect(thrown.get(page)).toEqual([]);
  });

  test("while the guide talks, a tap on a loose piece in the picture's first moment is answered with the soft bob, and the picture stays", async ({ page }) => {
    await start(page, { hold: true });
    const game = page.locator('#game');
    await tapDesign(page, 60, 780);
    await openAt(page, 1);
    await expect(game).toHaveAttribute('data-listen', 'hold');
    const piece = (await see(page)).pieces[0];
    // The tap has to land in the picture's first 0.6 s on the game's clock: tried until one did
    // (the picture is still up after it), and that one is answered.
    await expect(async () => {
      if ((await game.getAttribute('data-jigsaw-peek')) !== 'open') await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
      await peekIsUp(page);
      const count = await bobs(page);
      await tapDesign(page, piece.x, piece.y);
      expect(await game.getAttribute('data-jigsaw-peek'), 'the tap came after the first moment and put the picture away: once more').toBe('open');
      expect(await bobs(page)).toBe(count + 1);
    }).toPass({ timeout: waitFor(60_000) });
    // Nothing was picked, and nothing was a try.
    expect(await hand(page)).toEqual({ picked: null, held: null });
    await expect(game).toHaveAttribute('data-hint', 'none');
    await expect(game).toHaveAttribute('data-listen', 'hold');
    expect(thrown.get(page)).toEqual([]);
  });
});

test.describe('a child a grown-up has locked to the jigsaw', () => {
  test.setTimeout(waitFor(240_000));

  test('when the picture cannot be read back, the game gives up after three more tries and she is in its room: no way home from there, and its sign opens the game again', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await recordSpeech(page);
    // The app starts locked, as it does on a tablet a grown-up locked to this one game.
    await page.addInitScript(() => {
      (window as unknown as Record<string, unknown>).__klaTapSweep = true;
      localStorage.setItem('kla.areaLock.v1', JSON.stringify({ kind: 'activity', worldId: 'calm', activityId: 'jigsaw' }));
    });
    await page.addInitScript(BLANK_PICTURES);
    await page.addInitScript(COUNT_CANNOT_LOAD);
    await page.goto('./');
    const game = page.locator('#game');
    // It opens the game by itself, and the game cannot load.
    await expect(game).toHaveAttribute('data-cannot-load', 'jigsaw', { timeout: waitFor(90_000) });
    // The opening and three more tries; then the panel is closed.
    await expect.poll(() => page.evaluate(() => (window as unknown as Hooks).__cannot.length), { timeout: waitFor(60_000) }).toBe(1 + CANNOT_LOAD.reopens);
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(15_000) });
    // And it stays closed.
    const from = await page.evaluate(() => (window as unknown as Hooks).__klaGame.loop.frame);
    await expect.poll(() => page.evaluate(() => (window as unknown as Hooks).__klaGame.loop.frame), { timeout: waitFor(60_000), intervals: [250] }).toBeGreaterThanOrEqual(from + 200);
    await expect(game).toHaveAttribute('data-activity', 'none');
    expect(await page.evaluate(() => (window as unknown as Hooks).__cannot.length)).toBe(1 + CANNOT_LOAD.reopens);
    // What she sees: the game's own room in its world, with no way home and no way to another room.
    await expect(game).toHaveAttribute('data-scene', /^world:calm/);
    await expect(game).toHaveAttribute('data-way-home', 'none');
    await expect(game).toHaveAttribute('data-zone-next', 'none');
    await expect(game).toHaveAttribute('data-zone-back', 'none');
    // The picture can be read again (the screen is back): a tap on the game's sign opens it.
    await page.evaluate(() => {
      (window as unknown as Hooks).__blankPictures = false;
    });
    await openSign(page, { x: 290, y: 520 }, 'jigsaw');
    await expect(game).toHaveAttribute('data-jigsaw', /^(world|mine)$/, { timeout: waitFor(20_000) });
    expect((await see(page)).pieces.length).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});

test.describe('the jigsaw when the GPU goes away', () => {
  // Losing the context on purpose makes the browser and Phaser say so, when it goes and when it is
  // back ("WebGL Context restored. Renderer running again."); that is this test's doing, not a fault.
  test.use({ gpuFaultsOk: /context[ _](lost|restored)|CONTEXT_LOST/i });
  test.setTimeout(waitFor(240_000));

  test('a lost and restored GPU context keeps the finished picture; a puzzle opened while it is lost ends as a game that cannot load', async ({ page }, info) => {
    test.skip((info.config.metadata as { renderer?: string }).renderer !== 'webgl', 'the Canvas run has no GPU context to lose: this runs with playwright.webgl.config.ts');
    await start(page);
    await openAt(page, 0);
    const game = page.locator('#game');
    const lose = () =>
      page.evaluate(() => {
        const w = window as unknown as Hooks & { __lose: { loseContext(): void; restoreContext(): void } };
        w.__lose = w.__klaGame.renderer.gl!.getExtension('WEBGL_lose_context')!;
        w.__lose.loseContext();
      });
    const restore = () => page.evaluate(() => (window as unknown as { __lose: { restoreContext(): void } }).__lose.restoreContext());
    /** Points over the big picture and over the button's small one: how many of them are not the dark ink of an empty frame. */
    const drawn = async (pts: Pt[]): Promise<number> => (await lightAt(page, pts)).filter((v) => v > 90).length;
    const grid = (mid: Pt, half: number): Pt[] => [-0.7, -0.35, 0, 0.35, 0.7].flatMap((dx) => [-0.7, -0.35, 0, 0.35, 0.7].map((dy) => ({ x: mid.x + dx * half, y: mid.y + dy * half })));

    await lose();
    await page.waitForTimeout(500);
    await restore();
    await page.waitForTimeout(1500);
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await peekIsUp(page);
    await page.waitForTimeout(400);
    // Before, both were dark squares: the picture lived in a texture the GPU had painted.
    expect(await drawn(grid(BOARD_MIDDLE, JIGSAW_BOARD.size / 2))).toBeGreaterThan(15);
    expect(await drawn(grid(JIGSAW_PEEK, 30))).toBeGreaterThan(15);
    await pastGrace(page);
    await tapDesign(page, BOARD_MIDDLE.x, BOARD_MIDDLE.y);
    await peekIsAway(page);

    // Opened while the context is lost: no picture can be made. The game says so and closes; it does not wait for ever.
    await lose();
    await page.waitForTimeout(300);
    await page.evaluate(() => (window as unknown as Hooks).__klaOpenGame('calm', 'jigsaw'));
    await expect(game).toHaveAttribute('data-cannot-load', 'jigsaw', { timeout: waitFor(15_000) });
    await expect(game).toHaveAttribute('data-activity', 'none', { timeout: waitFor(10_000) });
    await restore();
    await page.waitForTimeout(1500);
    // With the context back, it opens as ever.
    await open(page);
    expect((await see(page)).pieces.length).toBeGreaterThan(0);
    expect(thrown.get(page)).toEqual([]);
  });
});
