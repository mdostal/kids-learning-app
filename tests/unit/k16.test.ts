import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { STICKER_BOX } from '../../src/core/activities/maker/levels';
import { BLOCK_HOUSE_LEVELS, BlockHouse, BLOCKS, HOUSE_CARDS, POSITION_STEPS, SLOTS } from '../../src/core/activities/maker/house';
import { BED_AT, LAMP_NEXT_BED, related, ROOM_LEVELS, ROOM_ROUTES, RoomDirections, spotFor, validRoom } from '../../src/core/activities/maker/room';
import { Quilt, QUILT_COLORS, QUILT_LEVELS, QUILT_MARKS } from '../../src/core/activities/maker/quilt';
import { SEASON_LEVELS, SEASON_PIECES, seasonBadgeId, seasonOf, SEASONS, SeasonTree, seasonTreeArea } from '../../src/core/activities/maker/season';
import { Jigsaw, JIGSAW_BOARD, JIGSAW_LEVELS, LOOSE_AREA } from '../../src/core/activities/calm/jigsaw';
import { PUZZLE_CROP, PUZZLE_PICTURES, PUZZLE_SCENES, PUZZLE_SIDE, puzzlePieces } from '../../src/core/activities/calm/jigsawPictures';

describe('BD-06 build a house', () => {
  it('L1 is free: nothing to copy, straight to decorating', () => {
    const h = new BlockHouse('easy', seededRng(1), BLOCK_HOUSE_LEVELS[0]);
    expect(h.phase).toBe('decorate');
    expect(h.choose('square').verdict).toBe('ignored');
  });

  it('L2 copies the card: right blocks score, wrong ones hint twice then glow on the third, done once', () => {
    const h = new BlockHouse('easy', seededRng(2), BLOCK_HOUSE_LEVELS[1]);
    expect(HOUSE_CARDS).toContainEqual(h.card);
    const want = h.wantBlock!;
    const wrongBlock = BLOCKS.find((b) => b !== want)!;
    expect(h.choose(wrongBlock)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(h.choose(wrongBlock)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(h.choose(wrongBlock)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(h.points).toBe(0);
    const outs = h.card.map((b) => h.choose(b));
    expect(outs.map((o) => o.verdict)).toEqual(['right', 'right', 'right']);
    expect(outs.map((o) => o.done)).toEqual([false, false, true]);
    expect(h.points).toBe(3);
    expect(h.phase).toBe('decorate');
    expect(h.choose(h.card[0]).verdict).toBe('ignored');
    expect(h.points).toBe(3);
  });

  it('a right block after the glow starts the next block at the spoken hint again', () => {
    const h = new BlockHouse('easy', seededRng(5), BLOCK_HOUSE_LEVELS[1]);
    const other = BLOCKS.find((b) => b !== h.wantBlock)!;
    h.choose(other);
    h.choose(other);
    expect(h.choose(other).hint).toBe('show'); // the third wrong try is the glow
    h.choose(h.wantBlock!);
    const next = BLOCKS.find((b) => b !== h.wantBlock)!;
    expect(h.choose(next).hint).toBe('say');
  });

  it('L3 adds position steps after the card', () => {
    const h = new BlockHouse('hard', seededRng(3), BLOCK_HOUSE_LEVELS[2]);
    expect(h.steps).toHaveLength(2);
    h.card.forEach((b) => h.choose(b));
    expect(h.done).toBe(false);
    expect(h.phase).toBe('place');
    const step = h.step!;
    const wrongSlot = SLOTS.find((s) => s !== step.slot)!;
    // Position steps climb the same ladder: a hint twice, then the glow on the third wrong try.
    expect(h.put(wrongSlot)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(h.put(wrongSlot)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(h.put(wrongSlot)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(h.put(step.slot)).toMatchObject({ verdict: 'right', done: false });
    expect(h.put(h.step!.slot)).toMatchObject({ verdict: 'right', done: true });
    expect(h.points).toBe(5);
    expect(h.put('roof-top').verdict).toBe('ignored');
  });

  it('seeds the same card and steps for the same seed, different ones across seeds', () => {
    const a = new BlockHouse('hard', seededRng(9), BLOCK_HOUSE_LEVELS[2]);
    const b = new BlockHouse('hard', seededRng(9), BLOCK_HOUSE_LEVELS[2]);
    expect(b.card).toEqual(a.card);
    expect(b.steps).toEqual(a.steps);
    const cards = new Set(Array.from({ length: 30 }, (_, s) => new BlockHouse('hard', seededRng(s), BLOCK_HOUSE_LEVELS[2]).card.join()));
    expect(cards.size).toBeGreaterThan(2);
    for (const st of POSITION_STEPS) expect(SLOTS).toContain(st.slot);
  });
});

describe('BD-07 my room', () => {
  const room = (level: number, seed = 1) => new RoomDirections('easy', seededRng(seed), ROOM_LEVELS[level]);

  it('starts with the bed in the room', () => {
    const r = room(0);
    expect(r.board.pieces).toMatchObject([{ kind: 'room-bed', x: BED_AT.x, y: BED_AT.y }]);
  });

  it('L1 is free: any piece goes anywhere, five pieces finish it once', () => {
    const r = room(0);
    expect(r.check('room-cat', 600, 600).verdict).toBe('ignored');
    for (let i = 0; i < 4; i++) r.board.place('room-cat', 500 + i * 40, 600);
    expect(r.canFinish).toBe(true);
    expect(r.finish()).toMatchObject({ verdict: 'right', done: true });
    expect(r.finish().verdict).toBe('ignored');
    expect(r.points).toBe(1);
  });

  it('L2 asks for the lamp next to the bed: wrong place hints twice then glows on the third, right place scores', () => {
    const r = room(1);
    expect(r.direction).toEqual(LAMP_NEXT_BED);
    expect(r.check('room-lamp', 750, 300)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(r.check('room-lamp', 750, 300)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(r.check('room-lamp', 750, 300)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    const at = r.spot!;
    expect(related('next-to', at, BED_AT)).toBe(true);
    for (let i = 0; i < 4; i++) r.board.place('room-ball', 600 + i * 30, 700);
    expect(r.canFinish).toBe(false);
    expect(r.check('room-lamp', at.x, at.y)).toMatchObject({ verdict: 'right', done: false });
    expect(r.allFollowed).toBe(true);
    expect(r.finish()).toMatchObject({ verdict: 'right', done: true });
  });

  it('L3 follows three directions in order, each measured from a piece already in the room', () => {
    const r = room(2, 4);
    expect(r.directions).toHaveLength(3);
    expect(ROOM_ROUTES).toContainEqual(r.directions);
    for (const d of r.directions) {
      const a = r.anchor(d)!;
      expect(a).toBeDefined();
      const at = spotFor(d, a);
      expect(r.check(d.kind, at.x, at.y).verdict).toBe('right');
      r.board.place(d.kind, at.x, at.y);
    }
    expect(r.allFollowed).toBe(true);
    expect(r.points).toBe(3);
  });

  it('seeds the L3 route, and every route is followable', () => {
    expect(room(2, 7).directions).toEqual(room(2, 7).directions);
    const routes = new Set(Array.from({ length: 30 }, (_, s) => room(2, s).directions.map((d) => d.id).join()));
    expect(routes.size).toBeGreaterThan(1);
    for (const route of ROOM_ROUTES) {
      const r = new RoomDirections('hard', seededRng(1), { directions: 0 });
      for (const d of route) {
        const a = r.anchor(d);
        expect(a, `${d.id} needs ${d.to} in the room`).toBeDefined();
        const at = spotFor(d, a!);
        expect(related(d.rel, at, a!)).toBe(true);
        expect(r.board.place(d.kind, at.x, at.y)).not.toBeNull();
      }
    }
  });

  it('reopens a saved room on L1, keeping only known pieces inside the room', () => {
    const saved = [
      { uid: 1, kind: 'room-bed', x: 300, y: 560, scale: 1, angle: 0 },
      { uid: 2, kind: 'room-cat', x: 500, y: 600, scale: 1, angle: 0 },
      { uid: 3, kind: 'bomb', x: 500, y: 600, scale: 1, angle: 0 },
      { uid: 4, kind: 'room-dog', x: 5000, y: 600, scale: 1, angle: 0 },
    ];
    expect(validRoom(saved).map((p) => p.kind)).toEqual(['room-bed', 'room-cat']);
    const r = new RoomDirections('easy', seededRng(1), ROOM_LEVELS[0], saved);
    expect(r.board.pieces.map((p) => p.kind)).toEqual(['room-bed', 'room-cat']);
  });
});

describe('BD-09 pattern quilt', () => {
  it('every color has its own mark', () => {
    expect(new Set(Object.values(QUILT_MARKS)).size).toBe(QUILT_COLORS.length);
  });

  it('L1 fills a 4 x 4 quilt with any colors; done once', () => {
    const q = new Quilt('easy', seededRng(1), QUILT_LEVELS[0]);
    expect(q.cells).toHaveLength(16);
    let last;
    for (let i = 0; i < 16; i++) {
      q.pick(QUILT_COLORS[i % 4]);
      last = q.paint(i);
    }
    expect(last).toMatchObject({ verdict: 'right', done: true });
    expect(q.points).toBe(16);
    expect(q.paint(0).verdict).toBe('ignored');
    expect(q.points).toBe(16);
  });

  it('painting over a square changes it without a point', () => {
    const q = new Quilt('easy', seededRng(1), QUILT_LEVELS[0]);
    q.paint(0);
    q.pick('blue');
    expect(q.paint(0).verdict).toBe('ignored');
    expect(q.cells[0]).toBe('blue');
    expect(q.points).toBe(1);
  });

  it('L2 copies the row: a wrong color hints twice then glows on the third, and leaves the square empty', () => {
    const q = new Quilt('easy', seededRng(2), QUILT_LEVELS[1]);
    expect(q.row).toHaveLength(4);
    expect(new Set(q.row).size).toBe(2);
    const want = q.want(0)!;
    q.pick(QUILT_COLORS.find((c) => c !== want)!);
    expect(q.paint(0)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(q.paint(0)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(q.paint(0)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(q.cells[0]).toBeNull();
    let out;
    for (let i = 0; i < 16; i++) {
      q.pick(q.want(i)!);
      out = q.paint(i);
      expect(out.verdict).toBe('right');
    }
    expect(out!.done).toBe(true);
    expect(q.cells.slice(4, 8)).toEqual(q.row);
  });

  it('L2 seeds the row', () => {
    const rows = new Set(Array.from({ length: 30 }, (_, s) => new Quilt('easy', seededRng(s), QUILT_LEVELS[1]).row.join()));
    expect(rows.size).toBeGreaterThan(3);
    expect(new Quilt('easy', seededRng(4), QUILT_LEVELS[1]).row).toEqual(new Quilt('easy', seededRng(4), QUILT_LEVELS[1]).row);
  });

  it('L3 mirrors each square on a 6 x 6 quilt: half the taps fill it', () => {
    const q = new Quilt('hard', seededRng(3), QUILT_LEVELS[2]);
    expect(q.cells).toHaveLength(36);
    expect(q.mirror(0)).toBe(5);
    expect(q.mirror(8)).toBe(9);
    q.pick('green');
    q.paint(0);
    expect(q.cells[5]).toBe('green');
    let out;
    let taps = 1;
    while (q.next >= 0) {
      out = q.paint(q.next);
      taps++;
    }
    expect(taps).toBe(18);
    expect(out).toMatchObject({ verdict: 'right', done: true });
  });
});

describe('BD-10 seasonal hub tree', () => {
  it('follows the device date', () => {
    expect(seasonOf(new Date(2026, 11, 3))).toBe('winter');
    expect(seasonOf(new Date(2026, 1, 28))).toBe('winter');
    expect(seasonOf(new Date(2026, 2, 1))).toBe('spring');
    expect(seasonOf(new Date(2026, 6, 4))).toBe('summer');
    expect(seasonOf(new Date(2026, 9, 31))).toBe('autumn');
  });

  it('has one level per season with four pieces each, no piece in two seasons', () => {
    expect(SEASON_LEVELS).toEqual(SEASONS);
    const all = SEASONS.flatMap((s) => SEASON_PIECES[s]);
    expect(new Set(all).size).toBe(16);
    expect(seasonBadgeId('spring')).toBe('season-tree-spring');
  });

  it('Easy: only this season in the tray; five pieces finish it once', () => {
    const t = new SeasonTree('easy', seededRng(1), 'autumn');
    expect(t.tray).toEqual(SEASON_PIECES.autumn);
    for (let i = 0; i < 5; i++) {
      expect(t.check('acorn', 470, 430).verdict).toBe('right');
      t.board.place('acorn', 400 + i * 20, 430);
    }
    expect(t.finish()).toMatchObject({ verdict: 'right', done: true });
    expect(t.finish().verdict).toBe('ignored');
    expect(t.points).toBe(6);
  });

  it('Hard hides one piece from another season: hint twice, then glow on the third', () => {
    const t = new SeasonTree('hard', seededRng(2), 'winter');
    expect(t.tray).toHaveLength(5);
    expect(t.stray).not.toBeNull();
    expect(t.belongs(t.stray!)).toBe(false);
    expect(t.check(t.stray!, 470, 430)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(t.check(t.stray!, 470, 430)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(t.check(t.stray!, 470, 430)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(t.points).toBe(0);
    expect(t.check('snowflake', 5000, 0).verdict).toBe('ignored');
  });

  it('seeds the stray piece', () => {
    const strays = new Set(Array.from({ length: 30 }, (_, s) => new SeasonTree('hard', seededRng(s), 'summer').stray));
    expect(strays.size).toBeGreaterThan(2);
    expect(new SeasonTree('hard', seededRng(6), 'spring').tray).toEqual(new SeasonTree('hard', seededRng(6), 'spring').tray);
    expect(seasonTreeArea(470, 430)).toBe(true);
    expect(seasonTreeArea(1000, 300)).toBe(false);
  });
});

describe('CA-10 jigsaw', () => {
  it("the jigsaw's own pictures are full: sixteen different stickers, one whole sticker in every cell of the 4 x 4 puzzle", () => {
    // An empty scene made a puzzle where nine pieces were the same plain sky square.
    const cell = PUZZLE_CROP.size / PUZZLE_SIDE;
    expect(Math.max(...JIGSAW_LEVELS.map((l) => l.grid))).toBe(PUZZLE_SIDE);
    expect(PUZZLE_PICTURES.length).toBeGreaterThanOrEqual(3);
    expect(new Set(PUZZLE_PICTURES.map((p) => p.scene)).size).toBe(PUZZLE_PICTURES.length);
    expect(new Set(PUZZLE_PICTURES.map((p) => p.id)).size).toBe(PUZZLE_PICTURES.length);
    for (const p of PUZZLE_PICTURES) {
      expect(PUZZLE_SCENES, p.id).toContain(p.scene);
      expect(p.stickers, p.id).toHaveLength(PUZZLE_SIDE * PUZZLE_SIDE);
      expect(new Set(p.stickers).size, p.id).toBe(p.stickers.length);
      puzzlePieces(p).forEach((piece, i) => {
        expect(piece.kind).toBe(`sticker-${p.stickers[i]}`);
        // The sticker's box, leaning: no corner leaves its own cell (4 px to spare).
        const lean = (Math.abs(piece.angle) * Math.PI) / 180;
        const half = (STICKER_BOX * piece.scale * (Math.cos(lean) + Math.sin(lean))) / 2;
        const left = PUZZLE_CROP.left + (i % PUZZLE_SIDE) * cell;
        const top = PUZZLE_CROP.top + Math.floor(i / PUZZLE_SIDE) * cell;
        expect(piece.x - half, `${p.id} ${i}`).toBeGreaterThanOrEqual(left + 4);
        expect(piece.x + half, `${p.id} ${i}`).toBeLessThanOrEqual(left + cell - 4);
        expect(piece.y - half, `${p.id} ${i}`).toBeGreaterThanOrEqual(top + 4);
        expect(piece.y + half, `${p.id} ${i}`).toBeLessThanOrEqual(top + cell - 4);
        // And it is a good share of the piece, so the piece is easy to tell from the others.
        expect(STICKER_BOX * piece.scale).toBeGreaterThanOrEqual(cell * 0.65);
      });
    }
  });

  it('has 4, 9 and 16 pieces; only the last level has no outline', () => {
    expect(JIGSAW_LEVELS.map((l) => l.grid ** 2)).toEqual([4, 9, 16]);
    expect(JIGSAW_LEVELS.map((l) => l.outline)).toEqual([true, true, false]);
  });

  it('scatters the pieces off the board, seeded', () => {
    for (const level of JIGSAW_LEVELS) {
      const j = new Jigsaw('easy', seededRng(3), level);
      expect(j.pieces).toHaveLength(level.grid ** 2);
      for (const p of j.pieces) {
        expect(j.onBoard(p.x, p.y)).toBe(false);
        expect(p.x).toBeGreaterThanOrEqual(LOOSE_AREA.left);
        expect(p.y).toBeLessThanOrEqual(LOOSE_AREA.bottom);
      }
      expect(new Jigsaw('easy', seededRng(3), level).pieces).toEqual(j.pieces);
    }
    const orders = new Set(Array.from({ length: 20 }, (_, s) => new Jigsaw('easy', seededRng(s), JIGSAW_LEVELS[1]).pieces.map((p) => p.id).join()));
    expect(orders.size).toBeGreaterThan(5);
  });

  it('snaps a piece dropped near its place; the last one is the star, once', () => {
    const j = new Jigsaw('easy', seededRng(1), JIGSAW_LEVELS[0]);
    const outs = j.pieces.map((p) => {
      const h = j.home(p.id);
      return j.drop(p.id, h.x + 20, h.y - 20);
    });
    expect(outs.map((o) => o.verdict)).toEqual(['right', 'right', 'right', 'right']);
    expect(outs.map((o) => o.done)).toEqual([false, false, false, true]);
    expect(j.points).toBe(4);
    expect(j.drop(0, j.home(0).x, j.home(0).y).verdict).toBe('ignored');
  });

  it('another place on the board hints twice, then glows on the third; off the board is ignored and stays put', () => {
    const j = new Jigsaw('easy', seededRng(1), JIGSAW_LEVELS[1]);
    const other = j.home(8);
    expect(j.drop(0, other.x, other.y)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(j.drop(0, other.x, other.y)).toMatchObject({ verdict: 'wrong', hint: 'say' });
    expect(j.drop(0, other.x, other.y)).toMatchObject({ verdict: 'wrong', hint: 'show' });
    expect(j.piece(0)!.placed).toBe(false);
    expect(j.drop(0, 800, 500).verdict).toBe('ignored');
    expect(j.piece(0)).toMatchObject({ x: 800, y: 500 });
    expect(j.drop(0, j.home(0).x, j.home(0).y)).toMatchObject({ verdict: 'right', hint: 'none' });
    expect(j.onBoard(JIGSAW_BOARD.x + 1, JIGSAW_BOARD.y + 1)).toBe(true);
  });
});
