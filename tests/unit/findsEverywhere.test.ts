import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { CollectGame, type CollectSetup } from '../../src/core/activities/finds/collect';
import { FIELD_START, FINDS_FIELD, MIN_FIND_GAP } from '../../src/core/activities/finds/daily';
import { FIREFLY_LEVELS, fireflyNumbers, fireflySetup, LEAF_LEVELS, leafOf, leafSetup } from '../../src/core/activities/finds/woods';
import { COLOR_MARK, HUNT_COLORS, HUNT_LEVELS, huntSetup, MostPool, POOL_SPOTS, PRIMARY_COLORS, poolCounts, poolOf, SECONDARY_COLORS, SHELL_LEVELS, shellScale, shellSetup, TIDE_LEVELS, TIDE_POOL, TIDE_POOLS, tideSetup } from '../../src/core/activities/finds/shore';
import {
  CRITTER_GAP,
  critterSpots,
  DAILY_ITEMS,
  DAILY_LEVELS,
  DAILY_PER_DAY,
  DailyHunt,
  dailyFinds,
  HUB_FIND_SPOTS,
  Peekaboo,
} from '../../src/core/activities/finds/everywhere';
import { CRITTER_SHELF, DAILY_SHELF, FIND_IDS, isFindId, SHELF, shelfItem } from '../../src/core/finds';
import { HUB_WIDTH } from '../../src/core/places';
import { WALK_AREA } from '../../src/core/layout';
import { WORLDS, zonesOf } from '../../src/core/worlds';

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** Play a game to the end the right way; returns every outcome. */
function solve<K extends string>(g: CollectGame<K>) {
  const outs = [];
  for (let n = 0; n < 100 && !g.done; n++) {
    const step = g.next();
    if (!step) break;
    if (g.style === 'in-turn') outs.push(g.collect((step as { find: { id: number } }).find.id));
    else if ('find' in step) g.pick(step.find.id);
    else outs.push(g.drop(step.bin));
  }
  return outs;
}

/** A setup is playable: every level's game ends done, exactly once, and its items lie inside the field, far enough apart. */
function checkPlayable<K extends string>(setup: CollectSetup<K>, seed = 3) {
  const g = new CollectGame('easy', setup, seededRng(seed));
  for (const f of g.finds) {
    expect(f.at.x - 46).toBeGreaterThanOrEqual(FINDS_FIELD.left);
    expect(f.at.x + 46).toBeLessThanOrEqual(FINDS_FIELD.right);
    expect(f.at.y - 46).toBeGreaterThanOrEqual(FINDS_FIELD.top);
    expect(f.at.y + 46).toBeLessThanOrEqual(FINDS_FIELD.bottom);
    for (const o of g.finds) if (o !== f) expect(dist(o.at, f.at)).toBeGreaterThanOrEqual(MIN_FIND_GAP);
  }
  const outs = solve(g);
  expect(g.done).toBe(true);
  expect(outs.filter((o) => o.done)).toHaveLength(1);
  expect(outs.at(-1)).toMatchObject({ verdict: 'right', done: true });
  return g;
}

describe('CO-10 firefly numbers', () => {
  it('levels count 1 to 5, 1 to 10, 1 to 20, then by 2s', () => {
    expect(fireflyNumbers(0)).toEqual([1, 2, 3, 4, 5]);
    expect(fireflyNumbers(1)).toHaveLength(10);
    expect(fireflyNumbers(2).at(-1)).toBe(20);
    expect(fireflyNumbers(3)).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
  });

  it('every level is playable, with its fireflies spread over the glen', () => {
    FIREFLY_LEVELS.forEach((_, level) => checkPlayable(fireflySetup(level), level));
  });

  it('only the next number goes in the jar: a wrong one hints twice, then glows on the third; done comes once', () => {
    const g = new CollectGame('easy', fireflySetup(0), seededRng(1));
    const id = (n: number) => g.finds.find((f) => f.kind === String(n))!.id;
    expect(g.collect(id(2))).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.collect(id(3))).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.collect(id(4))).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.points).toBe(0);
    expect(g.next()).toEqual({ find: g.finds[id(1)] });
    for (const n of [1, 2, 3, 4]) expect(g.collect(id(n))).toMatchObject({ verdict: 'right', done: false });
    expect(g.collect(id(5))).toMatchObject({ verdict: 'right', done: true });
    expect(g.collect(id(5)).verdict).toBe('ignored');
    expect(g.done).toBe(true);
  });
});

describe('CO-11 leaf collector', () => {
  it('L1 two baskets by shape, L2 three, L3 by shape and color', () => {
    expect(leafSetup(0, seededRng(1)).bins).toHaveLength(2);
    expect(leafSetup(1, seededRng(1)).bins.map((b) => b.kind).sort()).toEqual(['pointy', 'round', 'three']);
    const l3 = leafSetup(2, seededRng(1));
    expect(l3.bins).toHaveLength(4);
    for (const b of l3.bins) expect(b.kind).toMatch(/^(round|pointy|three)-(green|orange)$/);
  });

  it('shape-only baskets take both colors; L3 leaves show their basket\'s color', () => {
    const l1 = leafSetup(0, seededRng(2));
    expect(new Set(l1.finds.map((f) => leafOf(f.kind, f.look).color)).size).toBe(2);
    const l3 = leafSetup(2, seededRng(2));
    for (const f of l3.finds) expect(f.kind.endsWith(leafOf(f.kind, f.look).color)).toBe(true);
  });

  it('every level is playable, and a seed gives the same baskets', () => {
    LEAF_LEVELS.forEach((_, level) => {
      checkPlayable(leafSetup(level, seededRng(level)));
      expect(leafSetup(level, seededRng(9))).toEqual(leafSetup(level, seededRng(9)));
    });
  });

  it('the wrong basket hints twice, then glows on the third, and the leaf stays in hand', () => {
    const g = new CollectGame('easy', leafSetup(0, seededRng(4)), seededRng(4));
    const leaf = g.finds[0];
    expect(g.pick(leaf.id)).toBe(true);
    const wrongBin = g.bins.findIndex((b) => b.kind !== leaf.kind);
    expect(g.drop(wrongBin)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.drop(wrongBin)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.drop(wrongBin)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(g.held).toBe(leaf);
    expect(g.drop(g.binFor(leaf.kind))).toMatchObject({ verdict: 'right' });
  });
});

describe('CO-12 shell sizes', () => {
  it('L1 small and large, L2 three sizes, L3 five in order smallest first', () => {
    expect(shellSetup(0).bins.map((b) => b.kind)).toEqual(['small', 'large']);
    expect(shellSetup(1).bins.map((b) => b.kind)).toEqual(['small', 'medium', 'large']);
    expect(shellSetup(2)).toMatchObject({ style: 'in-turn' });
    const scales = shellSetup(2).bins.map((b) => shellScale(b.kind));
    expect([...scales].sort((a, b) => a - b)).toEqual(scales);
    expect(shellScale('small')).toBeLessThan(shellScale('medium'));
  });

  it('every level is playable', () => {
    SHELL_LEVELS.forEach((_, level) => checkPlayable(shellSetup(level), level + 1));
  });

  it('out of order hints twice, then glows on the third; done once', () => {
    const g = new CollectGame('easy', shellSetup(2), seededRng(2));
    const id = (k: string) => g.finds.find((f) => f.kind === k)!.id;
    expect(g.collect(id('s3'))).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.collect(id('s5'))).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.collect(id('s2'))).toMatchObject({ verdict: 'wrong', hint: 'show' });
    const outs = ['s1', 's2', 's3', 's4', 's5'].map((k) => g.collect(id(k)));
    expect(outs.filter((o) => o.done)).toHaveLength(1);
    expect(g.collect(id('s1')).verdict).toBe('ignored');
  });
});

describe('CO-13 tide pool count', () => {
  it('L1 one kind, L2 two, L3 three and the "most" question', () => {
    TIDE_LEVELS.forEach((l, level) => {
      const s = tideSetup(level, seededRng(level + 5));
      expect(s.bins).toHaveLength(l.kinds);
      expect(s.most).toBe(l.most);
      for (const b of s.bins) {
        expect(b.need).toBeGreaterThanOrEqual(l.min);
        expect(b.need).toBeLessThanOrEqual(l.max);
      }
    });
  });

  it('creatures sit in the pools, each one easy to tap, and every level is playable', () => {
    for (let seed = 1; seed < 30; seed++) {
      TIDE_LEVELS.forEach((_, level) => checkPlayable(tideSetup(level, seededRng(seed * 7 + level)), seed));
    }
  });

  it('the pools, rims and all, sit inside the field, apart from each other and clear of where the guide starts', () => {
    const rim = { w: TIDE_POOL.w + TIDE_POOL.rim, h: TIDE_POOL.h + TIDE_POOL.rim };
    const edge = 8;
    TIDE_POOLS.forEach((p, i) => {
      const y = p.y + TIDE_POOL.rimDrop;
      expect(p.x - rim.w / 2).toBeGreaterThanOrEqual(FINDS_FIELD.left + edge);
      expect(p.x + rim.w / 2).toBeLessThanOrEqual(FINDS_FIELD.right - edge);
      expect(y - rim.h / 2).toBeGreaterThanOrEqual(FINDS_FIELD.top + edge);
      // The guide (about 100 px tall) waits on the field's bottom edge.
      expect(y + rim.h / 2).toBeLessThanOrEqual(FIELD_START.y - 100);
      const next = TIDE_POOLS[i + 1];
      if (next) expect(next.x - p.x - rim.w).toBeGreaterThanOrEqual(12);
    });
  });

  it('every creature spot is in the water of its own pool', () => {
    // A creature is drawn up to 78 px across; its middle half has to be over water.
    const half = 39;
    TIDE_POOLS.forEach((p, i) => {
      for (const s of POOL_SPOTS) {
        expect(poolOf({ x: p.x + s.dx, y: p.y + s.dy })).toBe(i);
        for (const side of [-1, 1]) {
          const x = (s.dx + side * half) / (TIDE_POOL.w / 2);
          const y = s.dy / (TIDE_POOL.h / 2);
          expect(x * x + y * y).toBeLessThan(1);
        }
      }
    });
  });

  it('on the "most" level one pool always wins', () => {
    for (let seed = 1; seed < 60; seed++) {
      const counts = poolCounts(tideSetup(2, seededRng(seed)).finds);
      const top = Math.max(...counts);
      expect(counts.filter((n) => n === top)).toHaveLength(1);
    }
  });

  it('the same seed places the same creatures', () => {
    expect(tideSetup(2, seededRng(4))).toEqual(tideSetup(2, seededRng(4)));
  });

  it('"which pool had the most": wrong hints twice, then glows on the third; right is done once', () => {
    const q = new MostPool('easy', [2, 4, 1]);
    expect(q.answer).toBe(1);
    expect(q.pick(0)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(q.pick(2)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(q.pick(0)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(q.pick(1)).toMatchObject({ verdict: 'right', done: true });
    expect(q.pick(1).verdict).toBe('ignored');
  });
});

describe('CO-18 color hunt', () => {
  it('L1 a primary color, L2 a secondary one, L3 two colors in two buckets', () => {
    for (let seed = 1; seed < 10; seed++) {
      expect(PRIMARY_COLORS).toContain(huntSetup(0, seededRng(seed)).bins[0].kind);
      expect(SECONDARY_COLORS).toContain(huntSetup(1, seededRng(seed)).bins[0].kind);
      const l3 = huntSetup(2, seededRng(seed));
      expect(l3.style).toBe('sort');
      expect(new Set(l3.bins.map((b) => b.kind)).size).toBe(2);
    }
  });

  it('there are things of other colors to leave, and every level is playable', () => {
    HUNT_LEVELS.forEach((l, level) => {
      const s = huntSetup(level, seededRng(level));
      expect(s.finds.filter((f) => !s.bins.some((b) => b.kind === f.kind))).toHaveLength(l.others);
      checkPlayable(s);
    });
  });

  it('every color has its own pattern mark', () => {
    expect(new Set(HUNT_COLORS.map((c) => COLOR_MARK[c])).size).toBe(HUNT_COLORS.length);
  });

  it('another color hints twice, then glows on the third; done once', () => {
    const g = new CollectGame('easy', huntSetup(0, seededRng(3)), seededRng(3));
    const other = g.finds.find((f) => f.kind !== g.bins[0].kind)!;
    expect(g.collect(other.id)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.collect(other.id)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(g.collect(other.id)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    const outs = solve(g);
    expect(outs.filter((o) => o.done)).toHaveLength(1);
  });
});

describe('CO-07 daily finds', () => {
  const day = (d: number) => dailyFinds(`2026-12-${String(d).padStart(2, '0')}`, 'child-1');

  it('three different things a day, the same all day for the same child, new the next day', () => {
    expect(day(10)).toHaveLength(DAILY_PER_DAY);
    expect(new Set(day(10).map((f) => f.item)).size).toBe(DAILY_PER_DAY);
    expect(day(10)).toEqual(day(10));
    expect(dailyFinds('2026-12-10', 'child-2')).not.toEqual(day(10));
    const week = new Set([10, 11, 12, 13, 14, 15, 16].map((d) => day(d).map((f) => f.item).join()));
    expect(week.size).toBeGreaterThan(5);
  });

  it('there are 30 things, each with a shelf place', () => {
    expect(new Set(DAILY_ITEMS).size).toBe(30);
    expect(DAILY_SHELF).toHaveLength(30);
    for (const id of DAILY_SHELF) expect(isFindId(id)).toBe(true);
  });

  it('L1 in plain sight, L2 one tucked away, L3 all tucked away with a clue', () => {
    expect(dailyFinds('2026-12-10', 'child-1', 0).filter((f) => f.hidden)).toHaveLength(0);
    expect(dailyFinds('2026-12-10', 'child-1', 1).filter((f) => f.hidden)).toHaveLength(1);
    expect(dailyFinds('2026-12-10', 'child-1', 2).filter((f) => f.hidden)).toHaveLength(3);
    expect(DAILY_LEVELS[2].clue).toBe(true);
  });

  it('things lie in the hub where Nubbin can walk, far apart', () => {
    for (const p of HUB_FIND_SPOTS) {
      expect(p.x).toBeGreaterThan(WALK_AREA.x);
      expect(p.x).toBeLessThan(HUB_WIDTH - WALK_AREA.x);
      expect(p.y).toBeGreaterThanOrEqual(WALK_AREA.y);
      expect(p.y).toBeLessThanOrEqual(WALK_AREA.y + WALK_AREA.height);
      for (const q of HUB_FIND_SPOTS) if (p !== q) expect(dist(p, q)).toBeGreaterThanOrEqual(MIN_FIND_GAP);
    }
  });

  it('finding all three is done once; things found on another day already count', () => {
    const today = day(10);
    const hunt = new DailyHunt('easy', today);
    expect(hunt.find(today[0].item)).toMatchObject({ verdict: 'right', done: false });
    expect(hunt.find(today[0].item).verdict).toBe('ignored');
    expect(hunt.find(today[1].item).done).toBe(false);
    expect(hunt.find(today[2].item)).toMatchObject({ verdict: 'right', done: true });
    expect(hunt.find(today[2].item).verdict).toBe('ignored');

    const half = new DailyHunt('easy', today, (item) => item === today[1].item);
    expect(half.left).toHaveLength(2);
    expect(new DailyHunt('easy', today, () => true).done).toBe(true);
  });

  it('a thing that is not today\'s is ignored', () => {
    const today = day(10);
    const other = DAILY_ITEMS.find((i) => !today.some((f) => f.item === i))!;
    expect(new DailyHunt('easy', today).find(other).verdict).toBe('ignored');
  });
});

describe('CO-08 peek-a-boo critters', () => {
  const critters = critterSpots(WORLDS);

  it('one critter in every zone of every world, each with a shelf place', () => {
    expect(critters).toHaveLength(WORLDS.reduce((n, w) => n + zonesOf(w).length, 0));
    expect(CRITTER_SHELF).toEqual(critters.map((c) => c.id));
    expect(new Set(CRITTER_SHELF).size).toBe(CRITTER_SHELF.length);
    for (const id of CRITTER_SHELF) expect(isFindId(id)).toBe(true);
  });

  it('a critter keeps clear of every star and start spot in its zone, and of the bottom corners', () => {
    for (const c of critters) {
      const zone = zonesOf(WORLDS.find((w) => w.id === c.worldId)!).find((z) => z.id === c.zoneId)!;
      for (const a of zone.activities) {
        expect(dist(c.at, a)).toBeGreaterThanOrEqual(CRITTER_GAP);
        expect(dist(c.at, a.standAt)).toBeGreaterThanOrEqual(CRITTER_GAP);
      }
      expect(c.at.x).toBeGreaterThanOrEqual(160);
      expect(c.at.x).toBeLessThanOrEqual(1020);
      expect(c.at.y).toBeLessThanOrEqual(720);
    }
  });

  it('critters stay put from day to day', () => {
    expect(critterSpots(WORLDS)).toEqual(critters);
  });

  it('finding the last one still hiding is done once; a new world adds critters without undoing a find', () => {
    const few = critters.slice(0, 3);
    const p = new Peekaboo('easy', few);
    expect(p.find(few[0].id)).toMatchObject({ verdict: 'right', done: false });
    expect(p.find(few[0].id).verdict).toBe('ignored');
    expect(p.find('critter-nowhere-main').verdict).toBe('ignored');
    p.find(few[1].id);
    expect(p.find(few[2].id)).toMatchObject({ verdict: 'right', done: true });
    const more = new Peekaboo('easy', critters.slice(0, 4), (id) => few.some((c) => c.id === id));
    expect(more.left).toEqual([critters[3]]);
    expect(more.done).toBe(false);
  });
});

describe('the shelf (K14)', () => {
  it('every new activity\'s finds have a shelf place', () => {
    const cases: [string, string, number][] = [
      ['firefly-numbers', '3', 0],
      ['leaf-sort', 'round', 1],
      ['leaf-sort', 'three-orange', 1],
      ['shell-sort', 'medium', 0],
      ['shell-sort', 's5', 0],
      ['tide-pool-count', 'snail', 0],
      ['color-hunt', 'red', 2],
    ];
    for (const [a, k, look] of cases) expect(FIND_IDS).toContain(shelfItem(a, k, look));
    expect(shelfItem('leaf-sort', 'three-orange')).toBe('leaf-three');
    expect(shelfItem('shell-sort', 's1')).toBe('shell-small');
  });

  it('shelf ids are unique', () => {
    expect(new Set(FIND_IDS).size).toBe(FIND_IDS.length);
    expect(SHELF.some((r) => r.worldId === 'woods')).toBe(true);
  });
});
