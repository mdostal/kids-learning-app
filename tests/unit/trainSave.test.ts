import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseTrain, TrainTable, type TrainSave } from '../../src/core/lantern/train';
import { openTable, tablePieces } from '../../src/core/lantern/trainPress';
import type { Services } from '../../src/services';
import { openTrainTable } from '../../src/ui/train';

/*
 * The train table's save is the same field in the same form as on the released game (train table
 * redo, story tt-05, AC17): a child's railway made before the new screen opens on it, and a railway
 * made on the new screen opens on the released game. Both ways are held here against things frozen
 * from origin/main (commit b2a6fc57, 2026-12-26), so that a later change to this branch's own
 * parser cannot make the test agree with itself.
 */

/**
 * What origin/main wrote. Made once by running main's own `TrainTable` (its src/core/lantern/train.ts,
 * which imports nothing) through these presses and calling its `save()`: straight on 8, 9 and 10;
 * a curve on 12, turned once; a bridge on 19, turned once; a tunnel on 26; a chime on 24; a switch
 * on 25, flipped; a cottage on 2; a straight on 39, turned once.
 */
const MAIN_SAVE: TrainSave = {
  done: 2,
  table: [
    { at: 2, kind: 'cottage', rot: 0 },
    { at: 8, kind: 'straight', rot: 0 },
    { at: 9, kind: 'straight', rot: 0 },
    { at: 10, kind: 'straight', rot: 0 },
    { at: 12, kind: 'curve', rot: 1 },
    { at: 19, kind: 'bridge', rot: 1 },
    { at: 24, kind: 'chime', rot: 0 },
    { at: 25, kind: 'switch', rot: 0, to: 1 },
    { at: 26, kind: 'tunnel', rot: 0 },
    { at: 39, kind: 'straight', rot: 1 },
  ],
};

/** origin/main's parser, copied as it stands there. What it gives back is what the released game keeps of a save. */
function mainParseTrain(v: unknown): TrainSave | undefined {
  const pieces = ['straight', 'curve', 'bridge', 'tunnel', 'chime', 'switch', 'cottage'];
  const FREE_COLS = 8;
  const FREE_ROWS = 5;
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const done = o.done === 1 || o.done === 2 ? o.done : 0;
  const table: TrainSave['table'] = [];
  const taken = new Set<number>();
  if (Array.isArray(o.table)) {
    for (const p of o.table.slice(0, FREE_COLS * FREE_ROWS)) {
      if (!p || typeof p !== 'object') continue;
      const { at, kind, rot, to } = p as Record<string, unknown>;
      if (!Number.isInteger(at) || (at as number) < 0 || (at as number) >= FREE_COLS * FREE_ROWS || taken.has(at as number)) continue;
      if (!pieces.includes(kind as string) || !Number.isInteger(rot) || (rot as number) < 0 || (rot as number) > 3) continue;
      taken.add(at as number);
      const piece: TrainSave['table'][number] = { at: at as number, kind: kind as TrainSave['table'][number]['kind'], rot: rot as number };
      if (kind === 'switch') piece.to = to === 1 ? 1 : 0;
      table.push(piece);
    }
  }
  if (!done && !table.length) return undefined;
  return { done, table };
}

/** The new screen in a bare page, with the save going through the storage's own form (JSON) both ways. */
function open(stored: string | undefined) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  // The squares tell what lies on them only to a tool (src/ui/studioRack.ts markStudio).
  Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });
  let kept = stored;
  const svc = {
    // The child's record keeps the save as the game's parser passes it (src/core/progress.ts setTrain).
    progress: { child: { calm: true }, get train() { return kept === undefined ? undefined : parseTrain(JSON.parse(kept)); }, setTrain: (s: TrainSave) => { kept = JSON.stringify(parseTrain(s)); } },
    lines: { say: () => true, speaking: null, onSpeak: () => () => {}, stop: () => {} },
    sound: { play: () => true },
  } as unknown as Services;
  openTrainTable(svc, () => {});
  const dialog = document.querySelector('dialog.train') as HTMLDialogElement;
  const cells = () => [...dialog.querySelectorAll<HTMLButtonElement>('button.cell')];
  const rack = (id: string) => dialog.querySelector<HTMLButtonElement>(`.train-rack button[data-item="${id}"]`)!;
  return { cells, rack, stored: () => kept, laid: () => cells().flatMap((c, at) => (c.dataset.kind ? [{ at, kind: c.dataset.kind, rot: Number(c.dataset.rot), ...(c.dataset.to === undefined ? {} : { to: Number(c.dataset.to) }) }] : [])) };
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('the train save, between the released game and the new screen', () => {
  it('the fixture is a save the released game keeps whole', () => {
    expect(mainParseTrain(JSON.parse(JSON.stringify(MAIN_SAVE)))).toEqual(MAIN_SAVE);
    // This branch's parser is still the released one: it keeps the same save the same way, and refuses what main refuses.
    expect(parseTrain(MAIN_SAVE)).toEqual(MAIN_SAVE);
    for (const bad of [null, {}, { done: 0, table: [] }, { done: 3, table: [{ at: 99, kind: 'straight', rot: 0 }] }, { done: 1, table: [{ at: 1, kind: 'rocket', rot: 0 }, { at: 2, kind: 'curve', rot: 7 }] }]) {
      expect(parseTrain(bad)).toEqual(mainParseTrain(bad));
    }
  });

  it('a save from the released game opens on the new screen with every piece where it was, turned and set as it was', () => {
    const t = open(JSON.stringify(MAIN_SAVE));
    expect(t.laid()).toEqual(MAIN_SAVE.table);
    // Opening it changes nothing in the save, and the rules read it as the same table.
    expect(t.stored()).toBe(JSON.stringify(MAIN_SAVE));
    expect(tablePieces(openTable(MAIN_SAVE.table))).toEqual(MAIN_SAVE.table);
  });

  it('a save the new screen writes opens on the released game the same', () => {
    const t = open(JSON.stringify(MAIN_SAVE));
    // She plays on the new screen: a line of track, a turned piece, a flipped switch, a piece lifted.
    t.cells()[0].click();
    t.cells()[1].click();
    t.cells()[25].click();
    t.rack('turn').click();
    t.cells()[26].click();
    t.rack('rubber').click();
    t.cells()[39].click();
    t.rack('chime').click();
    t.cells()[36].click();
    const written = t.stored()!;
    const save = JSON.parse(written) as TrainSave;
    // The same field form: done, and a list of at, kind, rot (and to, on a switch only).
    expect(Object.keys(save).sort()).toEqual(['done', 'table']);
    for (const p of save.table) expect(Object.keys(p).sort()).toEqual(p.kind === 'switch' ? ['at', 'kind', 'rot', 'to'] : ['at', 'kind', 'rot']);
    expect(save.table.find((p) => p.at === 25)).toEqual({ at: 25, kind: 'switch', rot: 0, to: 0 });
    expect(save.table.some((p) => p.at === 39)).toBe(false);
    // The released game keeps all of it...
    expect(mainParseTrain(JSON.parse(written))).toEqual(save);
    // ...and its table (the same class as on main: this story does not change src/core/lantern/train.ts
    // beyond one `export`) lays every piece where the new screen showed it.
    const main = new TrainTable(mainParseTrain(JSON.parse(written)));
    expect(main.save()).toEqual(save);
    expect(t.laid()).toEqual(save.table);
  });

  it('a lesson finished on the new screen is counted as the released game counts it', () => {
    vi.useFakeTimers();
    const t = open(undefined);
    const dialog = document.querySelector('dialog.train')!;
    dialog.querySelector<HTMLButtonElement>('.train-bar button[data-bar="cards"]')!.click();
    dialog.querySelector<HTMLButtonElement>('.train-cards .card[data-card="lesson-1"]')!.click();
    for (const at of [2, 5, 15, 6]) t.cells()[at].click();
    vi.advanceTimersByTime(10_000);
    vi.useRealTimers();
    expect(mainParseTrain(JSON.parse(t.stored()!))).toEqual({ done: 1, table: [] });
    // The released game opens such a child on its second lesson.
    expect(new TrainTable(mainParseTrain(JSON.parse(t.stored()!))).lesson?.cue).toBe('cabin');
  });
});
