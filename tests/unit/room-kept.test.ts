import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { ROOM_LEVELS, RoomDirections, spotFor } from '../../src/core/activities/maker/room';
import { Progress } from '../../src/core/progress';
import type { KeyValueStore } from '../../src/core/sound';

/*
 * My room: what she placed should still be there after a level change (games deep dive, story 03,
 * AC5). Today it is not. Four free visits move a child from level 1 to level 2; from then on every
 * visit starts from the bare bed and done saves over the room she made.
 *
 * This is a known failing check, not a fixed fault. The fix is to load her saved room at every level,
 * which replaces a choice made when the game was built (docs/decisions.md, 2026-12-03, PANT-1670:
 * "the L2 and L3 directions start from the bare room with just the bed"). It is more than loading:
 * a saved room may have no bed, may be full, or may already hold the asked piece. Story 18 of the
 * games deep dive does it (gdd-18-family-calm-make-sort, AC10). When it is made, this test starts to
 * pass and `it.fails` reports it: take the `.fails` off then.
 */

function memoryStore() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) } satisfies KeyValueStore;
}

/** One visit, as MyRoomView runs it: the saved room goes in, the directions are followed, done saves the room. */
function visit(progress: Progress, add: readonly { kind: string; x: number; y: number }[]): void {
  const level = progress.levelOf('maker', 'my-room', 'my-room');
  const r = new RoomDirections('easy', seededRng(3), ROOM_LEVELS[level], progress.room);
  for (const d of r.directions) {
    const at = spotFor(d, r.anchor(d)!);
    expect(r.check(d.kind, at.x, at.y).verdict).toBe('right');
    r.board.place(d.kind, at.x, at.y);
  }
  for (const p of add) r.board.place(p.kind, p.x, p.y);
  expect(r.finish()).toMatchObject({ verdict: 'right', done: true });
  progress.setRoom(r.board.pieces);
}

const HERS = [
  { kind: 'room-cat', x: 700, y: 650 },
  { kind: 'room-plant', x: 180, y: 700 },
  { kind: 'room-chair', x: 560, y: 700 },
  { kind: 'room-ball', x: 480, y: 360 },
];
const MORE = [
  { kind: 'room-dog', x: 740, y: 520 },
  { kind: 'room-shelf', x: 230, y: 360 },
  { kind: 'room-rug', x: 620, y: 560 },
  { kind: 'room-ball', x: 300, y: 700 },
];
const has = (room: readonly { kind: string; x: number; y: number }[], p: { kind: string; x: number; y: number }) => room.some((q) => q.kind === p.kind && q.x === p.x && q.y === p.y);

describe('my room after a level change', () => {
  it('level 1 keeps her room from visit to visit (as it always has)', () => {
    const progress = new Progress(memoryStore());
    visit(progress, HERS);
    visit(progress, [{ kind: 'room-dog', x: 740, y: 520 }]);
    for (const p of HERS) expect(has(progress.room, p), p.kind).toBe(true);
  });

  it.fails('what she placed is still there after she moves up a level (known fault: story 18 of the games deep dive fixes it)', () => {
    const progress = new Progress(memoryStore());
    visit(progress, HERS);
    progress.setLevel('maker', 'my-room', 'my-room', 1);
    visit(progress, MORE);
    for (const p of HERS) expect(has(progress.room, p), `${p.kind} from before the level change`).toBe(true);
  });
});
