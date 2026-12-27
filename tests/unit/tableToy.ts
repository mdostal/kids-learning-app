/*
 * A toy table for the unit tests of the table check's core (tests/unit/tableCheck.test.ts): a
 * second game, so the core is tested on something that is not the train table. It has four
 * squares, a dot to lay and a wiper to lift it, a button that sets a marker moving, and a button
 * that leaves. With no faults switched on it breaks no rule; each fault breaks one.
 */
import type { DialogTable, RulesTable, TableAdapter } from '../../tools/table/core/adapter';
import { NUMBERS } from '../../tools/table/core/rules';
import { WORDS, type Answer, type PressActs, type Said, type Square, type TableState, type Thing } from '../../tools/table/core/types';

export interface ToyFaults {
  /** After what was asked is done the screen waits this long, and no press is answered. */
  lockMs?: number;
  /** The button that leaves does nothing in that wait, or while the marker moves. */
  noLeaveInWait?: boolean;
  noLeaveWhileMoving?: boolean;
  /** Go does nothing at all, with the reduced setting on only. */
  deadGoWhenReduced?: boolean;
  /** The wiper says its line every time. */
  chattyWiper?: boolean;
  /** The table opened again is empty. */
  forgets?: boolean;
  /** One square in a hundred presses or so answers with a sound alone: only a made-up child meets it. */
  rareSoundOnly?: boolean;
}

const SIZE = 4;
const empty = (): Square => ({ kind: '', rot: 0, marks: [] });
const dot = (): Square => ({ kind: 'dot', rot: 0, marks: [] });

function open(start: string, reduced: boolean, faults: ToyFaults, clocked: boolean): DialogTable & RulesTable {
  const squares = start === 'full' ? Array.from({ length: SIZE }, dot) : Array.from({ length: SIZE }, empty);
  let guided = start === 'task';
  let hand = guided ? '' : 'dot';
  let isOpen = true;
  let [now, busyUntil, movingUntil, presses] = [0, 0, 0, 0];
  let last: { at: number; time: number } | undefined;
  const said: Said[] = [];
  const state = (): TableState => ({ open: isOpen, mode: guided ? 'a task' : 'play', guided, tool: hand, busy: now < busyUntil, moving: now < movingUntil, squares: squares.map((q) => ({ ...q })) });
  const things = (): Thing[] =>
    !isOpen
      ? []
      : [
          { id: 'home', role: 'leave', tags: [], name: 'Home', picture: 'house' },
          { id: 'go', role: 'control', tags: ['go'], name: 'Go', picture: 'arrow' },
          { id: 'dot', role: 'tool', tags: ['line', 'path'], name: 'dot', picture: 'dot', asked: guided && hand !== 'dot' },
          { id: 'wipe', role: 'tool', tags: ['eraser'], name: 'wipe', picture: 'cloth' },
          ...squares.map((q, at): Thing => ({ id: 'square ' + at, role: 'square', tags: [], name: `${q.kind || 'bare'} ${at}`, asked: guided && at === 3, at, col: at % 2, row: Math.floor(at / 2) })),
        ];
  const answer = (seen: boolean, tone: boolean, words: string[] = []): Answer => {
    for (const id of words) said.push({ id, text: id, spoken: true, startedAt: now, endedAt: now + 500 });
    return { seen, tone, words };
  };
  const none = answer(false, false);
  return {
    things,
    read: state,
    press(id) {
      presses++;
      if (!isOpen) return none;
      const st = state();
      if (id === 'home') {
        if ((faults.noLeaveInWait && st.busy) || (faults.noLeaveWhileMoving && st.moving)) return none;
        isOpen = false;
        return answer(true, false);
      }
      if (st.busy) return none;
      if (id === 'go') {
        if (faults.deadGoWhenReduced && reduced) return none;
        movingUntil = now + (reduced || !clocked ? 0 : 2000);
        return answer(true, true);
      }
      if (id === 'dot' || id === 'wipe') {
        hand = id;
        return answer(true, true, id === 'wipe' && faults.chattyWiper ? ['toy.wipe'] : []);
      }
      const at = Number(id.split(' ')[1]);
      // The second tap of a double tap is the first tap again.
      if (clocked && last?.at === at && now - last.time < 600) return answer(true, true);
      last = { at, time: now };
      if (faults.rareSoundOnly && presses % 97 === 0) return answer(false, true);
      const tool = hand || (guided && at === 3 ? 'dot' : '');
      if (tool === 'wipe') squares[at] = empty();
      else if (tool === 'dot') squares[at] = squares[at].kind ? { ...squares[at], rot: (squares[at].rot + 1) % 4 } : dot();
      if (guided && at === 3 && squares[3].kind) {
        guided = false;
        hand = 'dot';
        busyUntil = now + (clocked ? (faults.lockMs ?? 0) : 0);
      }
      return answer(true, true);
    },
    wait: (ms) => void (now += ms),
    now: () => now,
    speech: () => said.map((l) => ({ ...l })),
    errors: () => [],
    kept: () => (guided ? null : faults.forgets ? Array.from({ length: SIZE }, empty) : squares.map((q) => ({ ...q }))),
    finished: () => !guided,
    arrowReach: () => ({ reached: SIZE, of: SIZE }),
    dispose: () => {},
  };
}

/**
 * The toy under real fingers, as far as rule 14 needs it: squares that remember the order their
 * presses took effect in, on a screen that acts when a finger lands or when it lifts. Two squares
 * pressed in another order look different, as two pieces laid beside one loose end do.
 */
export function toyFingers(acts: PressActs) {
  const order: string[] = [];
  const down = new Set<string>();
  const toy = {
    land(square: string) {
      down.add(square);
      if (acts === 'land') order.push(square);
    },
    lift(square: string) {
      if (down.delete(square) && acts === 'lift') order.push(square);
    },
    tap(square: string) {
      toy.land(square);
      toy.lift(square);
    },
    /** One finger rests on `rest`, a second taps `tap` and lifts, then the first lifts (finger.ts second()). */
    second(rest: string, tap: string) {
      toy.land(rest);
      toy.land(tap);
      toy.lift(tap);
      toy.lift(rest);
    },
    look: () => order.join(' then '),
  };
  return toy;
}

export function toy(faults: ToyFaults = {}): TableAdapter {
  return {
    name: 'toy',
    starts: [
      { id: 'task', guided: true, empty: false },
      { id: 'empty', guided: false, empty: true },
      { id: 'full', guided: false, empty: false },
    ],
    numbers: { ...NUMBERS, children: 20, dialogChildren: 4 },
    words: { ...WORDS, reduced: 'Quiet Mode' },
    instructions: [],
    actions: [],
    // The rules alone have no clock.
    seat: (start) => ({ ...open(start, false, faults, false), wait: undefined, now: undefined }),
    screen: (start, { reduced }) => open(start, reduced, faults, true),
  };
}
