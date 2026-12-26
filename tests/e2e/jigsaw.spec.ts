import { readFileSync } from 'node:fs';
import { expect, test, waitFor, type Page } from './test';
import { JIGSAW_BOARD, JIGSAW_LEVELS, JIGSAW_PEEK } from '../../src/core/activities/calm/jigsaw';
import { ACTIVITY_BAR } from '../../src/core/layout';
import { DESIGN, expectScene, holdDesign, playToEnd, recordSpeech, tapDesign } from './helpers';

/*
 * The jigsaw is a true jigsaw (founder, 2026-12-26: "you made the jigsaw puzzle harder than any true
 * jigsaw puzzle ... by not having them actually have puzzle pieces ... the hint should be a little
 * hint thing somewhere where you can see and pop up what the image is supposed to look like").
 *
 * The cut itself is held by tests/unit/jigsaw-cut.test.ts. Here the built game is asked: are the
 * pieces on screen those shapes, does a finger on a knob pick the piece up, do placed pieces meet,
 * does the third miss glow in the piece's shape, and does the small framed picture show the finished
 * one, for a finger that rests on it, as often as she likes, at no cost.
 */

type Hooks = {
  __klaOpenGame(world: string, id: string): boolean;
  __klaGame: {
    scene: {
      getScene(k: string): {
        svc: {
          progress: { setLevel(w: string, a: string, k: string, l: number): void };
          pictures: { save(activity: string, scene: Record<string, string>, pieces: unknown[]): Promise<unknown> };
        };
        children: { list: Thing[] };
        view: { game: { cut: { edge(id: number, side: string): { x: number; y: number }[] } } };
      };
    };
  };
};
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
  knob: { x: number; y: number } | null;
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

/** The board's own color (docs/art/palette.json), as red, green and blue. */
const CREAM = ((hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)))((JSON.parse(readFileSync('docs/art/palette.json', 'utf8')) as { cream: string }).cream);

const thrown = new WeakMap<Page, string[]>();

async function start(page: Page): Promise<void> {
  const errors: string[] = [];
  thrown.set(page, errors);
  page.on('pageerror', (e) => errors.push(e.message));
  await recordSpeech(page);
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).__klaTapSweep = true;
  });
  await page.goto('./');
  await expectScene(page, 'hub');
}

/** Open the jigsaw over the home map and wait for its pieces. */
async function open(page: Page): Promise<void> {
  const game = page.locator('#game');
  expect(await page.evaluate(() => (window as unknown as Hooks).__klaOpenGame('calm', 'jigsaw'))).toBe(true);
  await expect(game).toHaveAttribute('data-activity', 'jigsaw:play', { timeout: waitFor(15_000) });
  await expect(game).toHaveAttribute('data-jigsaw', /^(world|mine)$/, { timeout: waitFor(15_000) });
}

/** Open the jigsaw on a level (counted from 0). */
async function openAt(page: Page, level: number): Promise<void> {
  await open(page);
  const game = page.locator('#game');
  // Already on that level: this puzzle is the one.
  if ((await game.getAttribute('data-level')) === String(level + 1)) return;
  await page.evaluate((l) => {
    (window as unknown as Hooks).__klaGame.scene.getScene('activity').svc.progress.setLevel('calm', 'jigsaw', 'jigsaw', l);
    // The first puzzle's marks are still on the page: this one is cleared, so the wait below is for the new puzzle's pieces.
    document.getElementById('game')!.setAttribute('data-jigsaw', 'reopening');
    (window as unknown as Hooks).__klaOpenGame('calm', 'jigsaw');
  }, level);
  await expect(game).toHaveAttribute('data-jigsaw', /^(world|mine)$/, { timeout: waitFor(15_000) });
  await expect(game).toHaveAttribute('data-level', String(level + 1));
}

/** What the jigsaw shows now, read from the game's own objects and Phaser's own hit test. */
const see = (page: Page): Promise<Seen> =>
  page.evaluate((cream) => {
    const list = (window as unknown as Hooks).__klaGame.scene.getScene('activity').children.list;
    const named = (name: string): Thing | undefined => list.find((o) => o.name === name);
    const pieces = list
      .filter((o) => /^jigsaw-piece-\d+$/.test(o.name))
      .map((o) => {
        const id = Number(o.name.slice('jigsaw-piece-'.length));
        const cell = o.width;
        const half = cell / 2;
        const hit = (x: number, y: number): boolean => o.input!.hitAreaCallback(o.input!.hitArea, x + half, y + half, o);
        let knob: { x: number; y: number } | null = null;
        const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([ox, oy]) => {
          let side: Side = 'flat';
          for (let t = -0.2; t <= 0.2001; t += 0.02) {
            // A little way out from the cell's edge (on a knob, if there is one) and a little way in (in a hollow).
            const along = { x: -oy * t * cell, y: ox * t * cell };
            const out = { x: ox * (half + 0.12 * cell) + along.x, y: oy * (half + 0.12 * cell) + along.y };
            const inside = { x: ox * (half - 0.12 * cell) + along.x, y: oy * (half - 0.12 * cell) + along.y };
            if (hit(out.x, out.y)) {
              side = 'tab';
              knob ??= { x: o.x + out.x * o.scaleX, y: o.y + out.y * o.scaleX };
            } else if (!hit(inside.x, inside.y) && side === 'flat') side = 'blank';
          }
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
    const thumb = named('jigsaw-peek-picture');
    return {
      cell: list.find((o) => /^jigsaw-piece-/.test(o.name))?.width ?? 0,
      pieces,
      board,
      glow: glow ? { type: glow.type, x: glow.x, y: glow.y } : null,
      big: big ? { x: big.x, y: big.y, width: big.list![1].displayWidth, key: big.list![1].texture!.key, alpha: big.alpha } : null,
      thumb: thumb ? { key: thumb.texture!.key, width: thumb.displayWidth } : null,
    };
  }, CREAM);

const home = (grid: number, id: number): { x: number; y: number } => {
  const cell = JIGSAW_BOARD.size / grid;
  return { x: JIGSAW_BOARD.x + ((id % grid) + 0.5) * cell, y: JIGSAW_BOARD.y + (Math.floor(id / grid) + 0.5) * cell };
};

/** A finger pressed at one place, slid to another and lifted (Chrome's touch events), as on a tablet. */
async function fingerDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = (p: { x: number; y: number }) => ({ x: box.x + (p.x / DESIGN.width) * box.width, y: box.y + (p.y / DESIGN.height) * box.height });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(from)] });
  await page.waitForTimeout(80);
  for (let k = 1; k <= 12; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at({ x: from.x + ((to.x - from.x) * k) / 12, y: from.y + ((to.y - from.y) * k) / 12 })] });
    await page.waitForTimeout(20);
  }
  await page.waitForTimeout(80);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/**
 * How light the screen is at each of some design points (0 black to 255 white): the lightest of the
 * four pixels that meet at the point, from a picture of the page as a child sees it.
 */
async function lightAt(page: Page, pts: { x: number; y: number }[]): Promise<number[]> {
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
        const x = Math.round((box.x + (p.x / design.width) * box.width) * k);
        const y = Math.round((box.y + (p.y / design.height) * box.height) * k);
        const d = ctx.getImageData(x - 1, y - 1, 2, 2).data;
        let light = 0;
        for (let i = 0; i < d.length; i += 4) light = Math.max(light, 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        return light;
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

test.describe('the jigsaw is a true jigsaw', () => {
  test.setTimeout(waitFor(240_000));

  test('every level deals real pieces: knobs and hollows inside, flat sides on the border; the board shows the cut, and the whole faint picture on levels 1 and 2', async ({ page }) => {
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
      // No two pieces have the same four sides in a 2 x 2, where each is a different corner.
      if (grid === 2) expect(new Set(seen.pieces.map((p) => p.sides.map((s) => (s === 'flat' ? 'flat' : 'cut')).join())).size).toBe(4);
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
    await page.waitForTimeout(900); // its little pop ends
    // A neighbour goes in by a tap on the piece and a tap on its place.
    const next = piece!.id === 0 ? 1 : 0;
    const loose = (await see(page)).pieces[next];
    await tapDesign(page, loose.x, loose.y);
    await tapDesign(page, home(2, next).x, home(2, next).y);
    await expect(game).toHaveAttribute('data-placed', '2');
    await page.waitForTimeout(900);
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

  test('the framed picture shows the finished picture for a resting finger, goes at the next tap or by itself, and costs nothing', async ({ page }) => {
    await start(page);
    await openAt(page, 1);
    const game = page.locator('#game');
    const before = await see(page);
    const target = await game.getAttribute('data-target');
    // The button is the finished picture, small, in a frame; a screen reader has its name.
    expect(before.thumb?.key).toMatch(/^jigsaw-\d+$/);
    expect(before.thumb!.width).toBeGreaterThanOrEqual(60);
    const mirror = await mirrorOf(page, 'See the finished picture');
    expect(mirror).toMatchObject({ pressed: 'false' });
    expect(Math.min(mirror!.width, mirror!.height)).toBeGreaterThanOrEqual(64);
    await expect(game).toHaveAttribute('data-jigsaw-peek', 'closed');

    // A finger that rests on the button: the picture is up while it rests and stays up when it lifts.
    await holdDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y, 600);
    await expect(game).toHaveAttribute('data-jigsaw-peek', 'open');
    await page.waitForTimeout(400);
    await expect(game).toHaveAttribute('data-jigsaw-peek', 'open');
    const up = await see(page);
    // The whole picture, the size of the board, over the board.
    expect(up.big).toEqual({ x: JIGSAW_BOARD.x + JIGSAW_BOARD.size / 2, y: JIGSAW_BOARD.y + JIGSAW_BOARD.size / 2, width: JIGSAW_BOARD.size, key: before.thumb!.key, alpha: 1 });
    expect((await mirrorOf(page, 'See the finished picture'))?.pressed).toBe('true');

    // The next tap anywhere puts it away and does nothing else: here it lands on a loose piece, which is not picked up.
    const loose = before.pieces[0];
    await tapDesign(page, loose.x, loose.y);
    await expect(game).toHaveAttribute('data-jigsaw-peek', 'closed');
    expect((await see(page)).big).toBeNull();
    expect(await game.getAttribute('data-target')).toBe(target);
    expect((await see(page)).pieces.map((p) => ({ id: p.id, x: p.x, y: p.y, live: p.live }))).toEqual(before.pieces.map((p) => ({ id: p.id, x: p.x, y: p.y, live: p.live })));

    // Again, with a quick tap; left alone it goes by itself after about four seconds.
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await expect(game).toHaveAttribute('data-jigsaw-peek', 'open');
    const opened = Date.now();
    await page.waitForTimeout(2500);
    await expect(game).toHaveAttribute('data-jigsaw-peek', 'open');
    await expect(game).toHaveAttribute('data-jigsaw-peek', 'closed', { timeout: waitFor(20_000) });
    expect(Date.now() - opened).toBeGreaterThanOrEqual(JIGSAW_PEEK.ms - 500);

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

  test("the third miss makes the piece's place glow in the piece's own shape, and the piece goes back", async ({ page }) => {
    await start(page);
    await openAt(page, 1);
    const game = page.locator('#game');
    const piece = (await see(page)).pieces[0];
    // Piece 0 belongs top left; the bottom right place is another piece's.
    const wrong = home(3, 8);
    for (const hint of ['say', 'say', 'show']) {
      await tapDesign(page, piece.x, piece.y);
      await tapDesign(page, wrong.x, wrong.y);
      await expect(game).toHaveAttribute('data-hint', hint);
      await page.waitForTimeout(400);
    }
    const seen = await see(page);
    expect(seen.glow).toEqual({ type: 'Graphics', ...home(3, 0) });
    // Still loose, where it lay, at its loose size.
    expect(seen.pieces[0]).toMatchObject({ x: piece.x, y: piece.y, scale: piece.scale, live: true, shadow: true });
    await expect(game).toHaveAttribute('data-placed', '0');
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
      await expect(game).toHaveAttribute('data-jigsaw', 'mine', { timeout: 1_000 });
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

  test('with Calm on nothing glides or bounces: the finished picture is up at once and a piece is put in its place', async ({ page }) => {
    // Calm, saved the way the grown-ups' page saves it, before the game starts.
    await page.addInitScript(() => {
      if (!localStorage.getItem('kla.progress')) localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [{ id: 'c1', badge: 'fox', done: [], calm: true }] }));
    });
    await start(page);
    await expect(page.locator('html')).toHaveAttribute('data-calm', '1');
    await openAt(page, 0);
    const game = page.locator('#game');
    // What moves in the game from here on: nothing may be on its way anywhere.
    const moving = (): Promise<number> =>
      page.evaluate(() => {
        const scene = (window as unknown as { __klaGame: { scene: { getScene(k: string): { tweens: { getTweens(): { isPlaying(): boolean; targets: { name?: string }[] }[] } } } } }).__klaGame.scene.getScene('activity');
        return scene.tweens.getTweens().filter((t) => t.isPlaying() && t.targets.some((o) => /^jigsaw-/.test(o.name ?? ''))).length;
      });
    await tapDesign(page, JIGSAW_PEEK.x, JIGSAW_PEEK.y);
    await expect(game).toHaveAttribute('data-jigsaw-peek', 'open');
    expect((await see(page)).big?.alpha).toBe(1);
    expect(await moving()).toBe(0);
    await tapDesign(page, 900, 500);
    await expect(game).toHaveAttribute('data-jigsaw-peek', 'closed');
    const piece = (await see(page)).pieces[0];
    await tapDesign(page, piece.x, piece.y);
    await tapDesign(page, home(2, 0).x, home(2, 0).y);
    await expect(game).toHaveAttribute('data-placed', '1');
    expect(await moving()).toBe(0);
    expect((await see(page)).pieces[0]).toMatchObject({ ...home(2, 0), scale: 1, shadow: false });
    expect(thrown.get(page)).toEqual([]);
  });

  test('the how-to card shows the real game: cut pieces, their shadows and the cut on the board', async ({ page }) => {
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
            if (o.texture?.key && o.frame) out.push(`${o.texture.key}:${o.frame.name}`);
            if (o.list) walk(o.list);
          }
        };
        walk(find(list, 'tutorial-stage')?.list ?? []);
        return out;
      });
    // Four pieces of the game's own cut picture, the two that wait with their shadows, on a board that shows the cut.
    await expect.poll(async () => (await keys()).filter((k) => k.startsWith('jigsaw-how-to-face:')).sort(), { timeout: waitFor(10_000) }).toEqual(['p0', 'p1', 'p2', 'p3'].map((f) => `jigsaw-how-to-face:${f}`));
    const first = await keys();
    expect(first.filter((k) => k.startsWith('jigsaw-how-to-board:'))).toHaveLength(1);
    expect(first.filter((k) => k.startsWith('jigsaw-how-to-under:')).sort()).toEqual(['jigsaw-how-to-under:p0', 'jigsaw-how-to-under:p3']);
    // The star at the end, then the card away: the game is as it was.
    await expect(game).toHaveAttribute('data-tutorial-step', '3', { timeout: waitFor(30_000) });
    expect(thrown.get(page)).toEqual([]);
  });
});
