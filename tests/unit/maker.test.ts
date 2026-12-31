import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { Board, MAX_PIECES, MAX_SCALE, MIN_PIECES, MIN_SCALE, rectArea, TURN_STEP, UNDO_DEPTH, type Piece } from '../../src/core/activities/maker/board';
import { HOUSE_STEPS, KWANZAA_SYMBOLS, ShapeBuild, SNOW_LEVELS, SnowStack, SymbolOrder } from '../../src/core/activities/maker/steps';
import {
  cardGoal,
  GARLANDS,
  garlandPattern,
  HOUSE_LEVELS,
  houseArea,
  houseCard,
  levelFor,
  TABLE_LEVELS,
  TREE,
  TREE_LEVELS,
  treeArea,
  treeTray,
  WINDOW_LEVELS,
  WINDOW_PIECES,
  windowNight,
} from '../../src/core/activities/maker/levels';
import { Menorah } from '../../src/core/hanukkah/menorah';
import { MAX_PICTURES, memoryBackend, Pictures, validPicture, type PictureBackend } from '../../src/core/pictures';

const box = rectArea(0, 0, 100, 100);
const fill = (b: Board, n: number) => Array.from({ length: n }, (_, i) => b.place(`p${i}`, 10 + i, 10 + i));
const piece = (kind: string, x: number, y: number): Piece => ({ uid: x * 1000 + y, kind, x, y, scale: 1, angle: 0 });

describe('decorate board', () => {
  it('places pieces only inside the area', () => {
    const b = new Board('easy', box);
    expect(b.place('star', 50, 50)).toMatchObject({ kind: 'star', x: 50, y: 50, scale: 1, angle: 0 });
    expect(b.place('star', 150, 50)).toBeNull();
    expect(b.count).toBe(1);
  });

  it('moves a piece, but never off the scene', () => {
    const b = new Board('easy', box);
    const p = b.place('star', 50, 50)!;
    expect(b.move(p.uid, 60, 70)).toBe(true);
    expect(b.move(p.uid, 200, 70)).toBe(false);
    expect(b.piece(p.uid)).toMatchObject({ x: 60, y: 70 });
  });

  it('grows, shrinks and turns within limits', () => {
    const b = new Board('easy', box);
    const p = b.place('star', 50, 50)!;
    for (let i = 0; i < 10; i++) b.grow(p.uid);
    expect(b.piece(p.uid)!.scale).toBe(MAX_SCALE);
    expect(b.grow(p.uid)).toBe(false);
    for (let i = 0; i < 10; i++) b.shrink(p.uid);
    expect(b.piece(p.uid)!.scale).toBe(MIN_SCALE);
    b.turn(p.uid);
    expect(b.piece(p.uid)!.angle).toBe(TURN_STEP);
    b.turn(p.uid, -1);
    b.turn(p.uid, -1);
    expect(b.piece(p.uid)!.angle).toBe(360 - TURN_STEP);
  });

  it('pinch sets size and angle without an undo step per move', () => {
    const b = new Board('easy', box);
    const p = b.place('star', 50, 50)!;
    b.checkpoint();
    b.setTransform(p.uid, 1.3, 20);
    b.setTransform(p.uid, 5, 400);
    expect(b.piece(p.uid)).toMatchObject({ scale: MAX_SCALE, angle: 40 });
    b.undo();
    expect(b.piece(p.uid)).toMatchObject({ scale: 1, angle: 0 });
  });

  it('undo steps back through place, move, resize, turn and remove', () => {
    const b = new Board('easy', box);
    const p = b.place('star', 50, 50)!;
    b.move(p.uid, 20, 20);
    b.grow(p.uid);
    b.turn(p.uid);
    b.remove(p.uid);
    expect(b.count).toBe(0);
    b.undo();
    expect(b.piece(p.uid)).toMatchObject({ x: 20, y: 20, angle: TURN_STEP });
    b.undo();
    expect(b.piece(p.uid)!.angle).toBe(0);
    b.undo();
    expect(b.piece(p.uid)!.scale).toBe(1);
    b.undo();
    expect(b.piece(p.uid)).toMatchObject({ x: 50, y: 50 });
    b.undo();
    expect(b.count).toBe(0);
    expect(b.undo()).toBe(false);
  });

  it(`remembers the last ${UNDO_DEPTH} steps`, () => {
    const b = new Board('easy', box);
    fill(b, UNDO_DEPTH + 5);
    let steps = 0;
    while (b.undo()) steps++;
    expect(steps).toBe(UNDO_DEPTH);
    expect(b.count).toBe(5);
  });

  it(`gives the star on done only after ${MIN_PIECES} pieces, once`, () => {
    const b = new Board('easy', box);
    fill(b, MIN_PIECES - 1);
    expect(b.canFinish).toBe(false);
    expect(b.finish().verdict).toBe('ignored');
    b.place('last', 90, 90);
    expect(b.canFinish).toBe(true);
    const out = b.finish();
    expect(out).toMatchObject({ verdict: 'right', done: true });
    expect(b.points).toBe(1);
    expect(b.finish().verdict).toBe('ignored');
    expect(b.place('more', 40, 40)).toBeNull();
  });

  it(`holds at most ${MAX_PIECES} pieces`, () => {
    const b = new Board('easy', rectArea(0, 0, 1000, 1000));
    fill(b, MAX_PIECES + 3);
    expect(b.count).toBe(MAX_PIECES);
  });

  it('reopens a snapshot with the same pieces in place, dropping any off the scene', () => {
    const a = new Board('easy', box);
    const p = a.place('star', 30, 40)!;
    a.grow(p.uid);
    a.turn(p.uid);
    a.place('bell', 70, 80);
    const saved = a.snapshot();
    const b = new Board('easy', box);
    b.restore([...saved, piece('lost', 500, 500)]);
    expect(b.snapshot()).toEqual(saved);
    expect(b.place('new', 10, 10)!.uid).toBeGreaterThan(Math.max(...saved.map((s) => s.uid)));
  });

  it('praises each goal once, and goals never block the star', () => {
    const b = new Board('easy', box, [{ id: 'two', met: (ps) => ps.length >= 2 }]);
    b.place('a', 10, 10);
    expect(b.newlyMet()).toEqual([]);
    b.place('b', 20, 20);
    expect(b.newlyMet().map((g) => g.id)).toEqual(['two']);
    expect(b.newlyMet()).toEqual([]);
    expect(b.isMet('two')).toBe(true);
  });
});

describe('levels: Easy starts at L1, Hard at the last', () => {
  it('maps the modes', () => {
    expect(levelFor('easy', 3)).toBe(0);
    expect(levelFor('hard', 3)).toBe(2);
    expect(TREE_LEVELS).toHaveLength(3);
    expect(HOUSE_LEVELS).toHaveLength(3);
    expect(WINDOW_LEVELS).toHaveLength(3);
    expect(TABLE_LEVELS).toHaveLength(3);
    expect(SNOW_LEVELS).toHaveLength(3);
  });
});

describe('BD-01 trim the big tree', () => {
  it('pieces snap only to the tree', () => {
    expect(treeArea(TREE.cx, 500)).toBe(true);
    expect(treeArea(TREE.cx, TREE.top - 20)).toBe(true); // the topper above the tip
    expect(treeArea(TREE.cx + 250, 300)).toBe(false); // beside the tip
    expect(treeArea(TREE.cx, TREE.bottom + 40)).toBe(false); // the trunk and floor
  });

  it('collected ornaments come first in the tray', () => {
    const tray = treeTray((c) => c === 'purple' || c === 'orange');
    expect(tray.slice(0, 2).map((t) => t.kind)).toEqual(['ornament-purple', 'ornament-orange']);
    expect(tray.filter((t) => t.collected)).toHaveLength(2);
    expect(tray.map((t) => t.kind)).toContain('topper-star');
  });

  it('L2: the star on top and a red one at the bottom', () => {
    const [star, red] = TREE_LEVELS[1];
    expect(star.met([piece('topper-star', TREE.cx, TREE.top + 10)])).toBe(true);
    expect(star.met([piece('topper-star', TREE.cx, 600)])).toBe(false);
    expect(red.met([piece('ornament-red', TREE.cx, TREE.bottom - 20)])).toBe(true);
    expect(red.met([piece('ornament-blue', TREE.cx, TREE.bottom - 20)])).toBe(false);
  });

  it('L3: a pattern of two colors along a garland', () => {
    const y = GARLANDS[1];
    const row = (...kinds: string[]) => kinds.map((k, i) => piece(`ornament-${k}`, 300 + i * 60, y + (i % 2) * 20));
    expect(garlandPattern(row('red', 'blue', 'red', 'blue'))).toBe(true);
    expect(garlandPattern(row('yellow', 'red', 'blue', 'red', 'blue'))).toBe(true);
    expect(garlandPattern(row('red', 'blue', 'blue', 'red'))).toBe(false);
    expect(garlandPattern(row('red', 'red', 'red', 'red'))).toBe(false);
    expect(garlandPattern(row('red', 'blue', 'red'))).toBe(false);
    // Off the garland does not count.
    expect(garlandPattern(row('red', 'blue', 'red', 'blue').map((p) => ({ ...p, y: y + 200 })))).toBe(false);
  });
});

describe('BD-02 gingerbread house', () => {
  it('builds walls, roof, then door; a wrong shape gets a hint twice, then the glow on the third', () => {
    const g = new ShapeBuild('hard', seededRng(1));
    expect(g.tray).toHaveLength(4);
    expect(g.choose('circle')).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.choose('triangle')).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.choose('circle')).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.points).toBe(0);
    for (const [i, shape] of HOUSE_STEPS.entries()) expect(g.choose(shape)).toMatchObject({ verdict: 'right', done: i === HOUSE_STEPS.length - 1 });
    expect(g.built).toBe(true);
    expect(g.points).toBe(3);
    expect(g.choose('square').verdict).toBe('ignored');
  });

  it('L1 decorates a built house, L2 builds it, L3 also has a card of three sweets', () => {
    expect(HOUSE_LEVELS.map((l) => l.build)).toEqual([false, true, true]);
    const card = houseCard(HOUSE_LEVELS[2], seededRng(4));
    expect(new Set(card).size).toBe(3);
    expect(houseCard(HOUSE_LEVELS[0], seededRng(4))).toEqual([]);
    const [goal] = cardGoal(card);
    expect(goal.met(card.map((k, i) => piece(k, 400 + i, 600)))).toBe(true);
    expect(goal.met(card.slice(1).map((k, i) => piece(k, 400 + i, 600)))).toBe(false);
  });

  it('sweets go on the house, not the snow around it', () => {
    expect(houseArea(470, 600)).toBe(true);
    expect(houseArea(470, 300)).toBe(true); // the roof
    expect(houseArea(120, 300)).toBe(false);
  });
});

describe('BD-03 Hanukkah window', () => {
  it('only Hanukkah things in the tray', () => {
    expect(WINDOW_PIECES.some((k) => /tree|ornament|kinara|present|snowman/.test(k))).toBe(false);
  });

  it('nights per level', () => {
    const rng = seededRng(9);
    for (const level of WINDOW_LEVELS)
      for (let i = 0; i < 30; i++) {
        const n = windowNight(level, rng);
        expect(n).toBeGreaterThanOrEqual(level.nights[0]);
        expect(n).toBeLessThanOrEqual(level.nights[1]);
      }
  });

  it('L2: set the candles for the night in any order, then the shamash, then light them', () => {
    const m = new Menorah('easy', seededRng(1), { nights: [3], place: true, ordered: false });
    expect(m.phase).toBe('place');
    expect(m.tapShamash()).toMatchObject({ kind: 'wrong', hint: 'place-first' });
    expect(m.tapHolder(2).kind).toBe('right');
    expect(m.tapHolder(6).kind).toBe('right');
    expect(m.nextHolder).toBe(7);
    expect(m.tapHolder(7).kind).toBe('right');
    expect(m.phase).toBe('shamash');
    expect(m.tapShamash().kind).toBe('right');
    expect(m.tapHolder(7).kind).toBe('right');
    expect(m.tapHolder(2).kind).toBe('right');
    expect(m.tapHolder(6).kind).toBe('done');
  });

  it('L3: in from the right and lit from the left, as in the menorah activity', () => {
    const m = new Menorah('easy', seededRng(1), { nights: [4], place: true, ordered: true });
    expect(m.tapHolder(3)).toMatchObject({ kind: 'wrong', hint: 'from-right' });
    for (const h of [7, 6, 5, 4]) expect(m.tapHolder(h).kind).toBe('right');
    m.tapShamash();
    expect(m.tapHolder(7)).toMatchObject({ kind: 'wrong', hint: 'from-left' });
    for (const h of [4, 5, 6]) expect(m.tapHolder(h).kind).toBe('right');
    expect(m.tapHolder(7).kind).toBe('done');
  });

  it('without options the menorah plays as before', () => {
    expect(new Menorah('easy', seededRng(1)).nights).toEqual([1, 2, 3]);
    expect(new Menorah('hard', seededRng(1)).phase).toBe('place');
    expect(() => new Menorah('easy', seededRng(1), { nights: [9] })).toThrow();
  });
});

describe('BD-04 Kwanzaa table', () => {
  it('L3: the mat first, then each symbol Nubbin names', () => {
    const g = new SymbolOrder('hard', seededRng(3));
    expect(g.order[0]).toBe('mkeka');
    expect([...g.order].sort()).toEqual([...KWANZAA_SYMBOLS].sort());
    expect(g.choose('kinara')).toMatchObject({ verdict: 'wrong', hint: 'say' });
    for (const [i, s] of [...g.order].entries()) expect(g.choose(s)).toMatchObject({ verdict: 'right', done: i === 6 });
    expect(g.complete).toBe(true);
    expect(g.points).toBe(7);
  });

  it('L2 asks for the unity cup (optional)', () => {
    const [goal] = TABLE_LEVELS[1].goals;
    expect(goal.met([piece('kikombe', 400, 600)])).toBe(true);
    expect(goal.met([piece('kinara', 400, 600)])).toBe(false);
    expect(TABLE_LEVELS.map((l) => l.named)).toEqual([false, false, true]);
  });
});

describe('BD-08 snow friend', () => {
  it('stacks biggest to smallest; a wrong ball gets a hint twice, then the glow on the third', () => {
    const s = new SnowStack('easy', SNOW_LEVELS[0], seededRng(1));
    const [big, middle, small] = s.balls;
    expect(s.stack(small.id)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(s.stack(middle.id)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(s.stack(small.id)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(s.stack(big.id)).toMatchObject({ verdict: 'right', done: false });
    expect(s.stack(big.id).verdict).toBe('ignored');
    expect(s.stack(middle.id).verdict).toBe('right');
    expect(s.stack(small.id)).toMatchObject({ verdict: 'right', done: true });
    expect(s.phase).toBe('built');
  });

  it('L1 glows, L2 does not', () => {
    expect(SNOW_LEVELS.map((l) => l.glow)).toEqual([true, false, false]);
  });

  it('L3: two friends of different heights, then tap the taller one', () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = new SnowStack('hard', SNOW_LEVELS[2], seededRng(seed));
      expect([...s.friends].sort()).toEqual([2, 3]);
      while (s.next) expect(s.stack(s.next.id).verdict).toBe('right');
      expect(s.phase).toBe('taller');
      expect(s.height(0) + s.height(1)).toBe(5);
      const short = 1 - s.taller;
      expect(s.pickTaller(short)).toMatchObject({ verdict: 'wrong' });
      expect(s.pickTaller(s.taller)).toMatchObject({ verdict: 'right', done: true });
    }
  });
});

describe('My pictures', () => {
  const pieces = [piece('star', 10, 20)];

  it('saves and lists newest first, per activity', async () => {
    let t = 1000;
    const pics = new Pictures(memoryBackend(), () => t++);
    const a = await pics.save('christmas/trim-the-tree', { look: 'x' }, pieces);
    await pics.save('hanukkah/window', { night: 3 }, pieces);
    const c = await pics.save('christmas/trim-the-tree', {}, []);
    expect(a.ok && c.ok).toBe(true);
    const tree = await pics.list('christmas/trim-the-tree');
    expect(tree.map((p) => p.createdAt)).toEqual([1002, 1000]);
    expect(tree[1].pieces).toEqual(pieces);
    expect(await pics.count()).toBe(3);
  });

  it(`keeps at most ${MAX_PICTURES}; when full nothing is removed by itself`, async () => {
    const pics = new Pictures(memoryBackend());
    for (let i = 0; i < MAX_PICTURES; i++) expect((await pics.save('maker/snow-friend', {}, pieces)).ok).toBe(true);
    expect(await pics.isFull()).toBe(true);
    expect(await pics.save('maker/snow-friend', {}, pieces)).toEqual({ ok: false, reason: 'full' });
    expect(await pics.count()).toBe(MAX_PICTURES);
    const [first] = await pics.list();
    await pics.remove(first.id);
    expect((await pics.save('maker/snow-friend', {}, pieces)).ok).toBe(true);
  });

  it('skips broken records and other children, and survives a failing store', async () => {
    const good = { id: 'a', child: 'child-1', activity: 'x/y', scene: {}, pieces, createdAt: 1 };
    const rows: unknown[] = [good, { ...good, id: 'b', pieces: [{ kind: 1 }] }, { ...good, id: 'c', child: 'child-2' }, null, 'junk'];
    const backend: PictureBackend = { all: async () => rows, get: async () => undefined, put: async () => {}, delete: async () => {} };
    expect((await new Pictures(backend).list()).map((p) => p.id)).toEqual(['a']);
    expect(validPicture({ ...good, scene: { bad: {} } })).toBe(false);
    const broken: PictureBackend = { all: async () => Promise.reject(new Error('no')), get: async () => undefined, put: async () => {}, delete: async () => {} };
    expect(await new Pictures(broken).list()).toEqual([]);
  });
});
