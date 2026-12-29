import { afterEach, describe, expect, it, vi } from 'vitest';
import { openTrainTable } from '../../src/ui/train';
import type { TrainSave } from '../../src/core/lantern/train';
import type { Services } from '../../src/services';

/**
 * The dialog in a bare DOM. Speech is modelled as the game's line player does it: one line at a
 * time, a new line stops the one before, and a line lasts until `endSpeech()` ends it. Sound and
 * saving are recorded. Calm by default (no motion); `{ calm: false }` gives the sliding train.
 */
function open(save?: TrainSave, { calm = true } = {}) {
  /** `off`: the sound is off, so nothing is said. `instant`: a voice that reports its end at once (no speech engine). */
  const voice = { off: false, instant: false };
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  const said: string[] = [];
  const saves: TrainSave[] = [];
  const tones: unknown[] = [];
  const listeners = new Set<(line: { id: string }, speaking: boolean) => void>();
  let current: { id: string } | null = null;
  /** The line being spoken ends (or is stopped). */
  const endSpeech = () => {
    const line = current;
    if (!line) return;
    current = null;
    listeners.forEach(fn => fn(line, false));
  };
  const svc = {
    progress: { child: { calm }, train: save, setTrain: (s: TrainSave) => saves.push(s) },
    lines: {
      say(id: string) {
        if (voice.off) return false;
        endSpeech();
        current = { id };
        said.push(id);
        listeners.forEach(fn => fn(current!, true));
        if (voice.instant) endSpeech();
        return true;
      },
      get speaking() { return current; },
      onSpeak(fn: (line: { id: string }, speaking: boolean) => void) { listeners.add(fn); return () => listeners.delete(fn); },
      setSlot: () => {},
      stop: endSpeech,
    },
    sound: { play: (t: unknown) => { tones.push(t); return true; } },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openTrainTable(svc, resume);
  const dialog = document.querySelector('dialog.train') as HTMLDialogElement;
  const button = (name: string) => {
    const b = [...dialog.querySelectorAll('button')].find(el => el.ariaLabel === name);
    if (!b) throw new Error('no button ' + name);
    return b;
  };
  const lay = (piece: string, cell: string) => { button(piece).click(); button(cell).click(); };
  /** The names of the squares that hold a piece. */
  const laid = () => [...dialog.querySelectorAll<HTMLButtonElement>('button.cell')].map(b => b.ariaLabel!).filter(n => !/^(grass|river|hill) /.test(n));
  /** The line being said ends, and what was waiting for that happens. */
  const quiet = () => { endSpeech(); vi.advanceTimersByTime(0); };
  /** A finished lesson's celebration: the track is shown its three seconds, and the line ends. */
  const cheer = () => { vi.advanceTimersByTime(3000); quiet(); };
  return { dialog, button, lay, laid, said, saves, tones, resume, dismiss, endSpeech, quiet, cheer, voice };
}

/** A straight line of `n` pieces along row 3 of the free table, as saved. */
const line = (n: number): TrainSave => ({ done: 2, table: Array.from({ length: n }, (_, x) => ({ at: 16 + x, kind: 'straight' as const, rot: 0 })) });

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('the train table dialog', () => {
  it('teaches the loop, then the route, then opens free play and keeps it', () => {
    vi.useFakeTimers();
    const { button, lay, said, saves, resume, dismiss, cheer } = open();
    expect(said).toEqual(['train.straight']);
    lay('curve', 'grass 3 1');
    expect(said.at(-1)).toBe('train.straight');
    expect(button('grass 3 1').classList.contains('hint')).toBe(true);
    lay('straight', 'grass 3 1');
    lay('curve', 'grass 6 1');
    lay('bridge', 'river 4 3');
    // Tapping the glowing gap alone lays the piece the lesson asks for.
    button('hill 1 2').click();
    expect(said.slice(2)).toEqual(['train.curve', 'train.bridge', 'train.tunnel', 'train.loop']);
    cheer();
    expect(said.at(-1)).toBe('train.cabin');
    expect(saves.at(-1)?.done).toBe(1);
    lay('straight', 'grass 2 2');
    lay('straight', 'grass 3 2');
    expect(said.at(-1)).toBe('train.switch');
    button('switch 5 2').click();
    lay('curve', 'grass 5 1');
    expect(said.slice(-2)).toEqual(['train.shore', 'train.route']);
    cheer();
    expect(said.at(-1)).toBe('train.free');
    expect(button('Lessons').hidden).toBe(false);
    // Free play opens with the straight piece in hand, so the very first tap lays track.
    expect(button('straight').ariaPressed).toBe('true');
    button('grass 1 1').click();
    expect(saves.at(-1)?.table).toEqual([{ at: 0, kind: 'straight', rot: 0 }]);
    lay('chime', 'grass 2 2');
    expect(saves.at(-1)?.table).toContainEqual({ at: 9, kind: 'chime', rot: 0 });
    dismiss();
    expect(resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('closing mid-celebration still counts the lesson', () => {
    vi.useFakeTimers();
    const t = open();
    t.lay('straight', 'grass 3 1');
    t.lay('curve', 'grass 6 1');
    t.lay('bridge', 'river 4 3');
    t.lay('tunnel', 'hill 1 2');
    t.button('Back').click();
    expect(t.saves.at(-1)?.done).toBe(1);
    expect(t.resume).toHaveBeenCalledOnce();
  });

  it('the rubber and clear only work on the free table', () => {
    const t = open({ done: 2, table: [{ at: 0, kind: 'straight', rot: 0 }] });
    expect(t.said).toEqual(['train.free']);
    t.lay('rubber', 'straight 1 1');
    expect(t.saves.at(-1)?.table).toEqual([]);
    t.button('Lessons').click();
    expect(t.button('rubber').hidden).toBe(true);
    expect(t.button('Clear').hidden).toBe(true);
    expect(t.said.at(-1)).toBe('train.straight');
  });
});

describe('a sound, not a sentence, for small actions', () => {
  it('rubbing out and flipping a switch never speak', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [...line(8).table, { at: 0, kind: 'switch', rot: 0, to: 0 }] });
    t.quiet();
    const before = t.said.length;
    // The straight piece is in hand: a tap on the switch flips it, again and again.
    for (let n = 0; n < 4; n++) t.button('switch 1 1').click();
    expect(t.saves.at(-1)?.table).toContainEqual({ at: 0, kind: 'switch', rot: 0, to: 0 });
    expect(t.saves.at(-2)?.table).toContainEqual({ at: 0, kind: 'switch', rot: 0, to: 1 });
    t.button('rubber').click();
    for (let col = 1; col <= 8; col++) t.button(`straight ${col} 3`).click();
    expect(t.laid()).toEqual(['switch 1 1']);
    expect(t.said).toHaveLength(before);
    // Each of the twelve taps had a tone of its own.
    expect(t.tones).toHaveLength(12);
  });

  it('the teddy, the engine and the "train stopped" line are each heard once in an opening', () => {
    vi.useFakeTimers();
    const t = open(line(3));
    t.quiet();
    const count = (id: string) => t.said.filter(s => s === 'train.' + id).length;
    for (let n = 0; n < 6; n++) { t.button('Friend').click(); t.quiet(); }
    expect(count('rider')).toBe(1);
    for (let n = 0; n < 4; n++) {
      t.button('Go').click();
      vi.advanceTimersByTime(0);
      t.quiet();
      t.quiet();
    }
    expect(count('whistle')).toBe(1);
    expect(count('stuck')).toBe(1);
    // A new opening of the table hears each of them once more.
    t.dismiss();
    const again = open(line(3));
    again.quiet();
    again.button('Friend').click();
    expect(again.said.at(-1)).toBe('train.rider');
  });

  it('the spoken toot is not cut by the "train stopped" line: that waits for it to end', () => {
    vi.useFakeTimers();
    const t = open(line(2));
    t.quiet();
    t.button('Go').click();
    // Calm Mode: the ride is over at once, and the whistle line is still being said.
    vi.advanceTimersByTime(100);
    expect(t.said.at(-1)).toBe('train.whistle');
    t.quiet();
    expect(t.said.slice(-2)).toEqual(['train.whistle', 'train.stuck']);
  });

  it('on an empty table the engine says "lay some track first" once, and never the toot line with it', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [] });
    t.quiet();
    for (let n = 0; n < 3; n++) { t.button('Go').click(); t.quiet(); }
    expect(t.said).toEqual(['train.free', 'train.empty']);
    expect(t.tones).toHaveLength(2);
  });

  it('a line that could not be said with the sound off is said once the sound is back', () => {
    vi.useFakeTimers();
    const t = open(line(3));
    t.quiet();
    t.voice.off = true;
    t.button('Friend').click();
    t.button('Go').click();
    vi.advanceTimersByTime(100);
    expect(t.said).toEqual(['train.free']);
    // Each had its tone instead.
    expect(t.tones).toHaveLength(2);
    t.voice.off = false;
    t.button('Friend').click();
    expect(t.said.at(-1)).toBe('train.rider');
    t.quiet();
    t.button('Go').click();
    expect(t.said.at(-1)).toBe('train.whistle');
    vi.advanceTimersByTime(100);
    t.quiet();
    expect(t.said.at(-1)).toBe('train.stuck');
  });

  it('a small action never cuts a line that is being said', () => {
    vi.useFakeTimers();
    const t = open(line(3));
    // The welcome to free play is still being said.
    t.button('Friend').click();
    t.button('Go').click();
    t.button('Clear').click();
    expect(t.said).toEqual(['train.free']);
    expect(t.tones).toHaveLength(3);
  });
});

describe('laying and turning', () => {
  it('a double tap does not undo the fit: the second tap on the square just laid does nothing', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [] });
    t.button('grass 3 3').click();
    t.button('straight 3 3').click();
    vi.advanceTimersByTime(400);
    t.button('straight 3 3').click();
    expect(t.saves).toHaveLength(1);
    expect(t.saves.at(-1)?.table).toEqual([{ at: 18, kind: 'straight', rot: 0 }]);
    // Later than a double tap, a tap on the marked piece turns it.
    vi.advanceTimersByTime(300);
    t.button('straight 3 3').click();
    expect(t.saves.at(-1)?.table).toEqual([{ at: 18, kind: 'straight', rot: 1 }]);
  });

  it('a double tap is timed by when the finger came: a busy page that hears the second tap late does not turn the piece', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [] });
    t.button('grass 3 3').click();
    t.button('straight 3 3').click();
    vi.advanceTimersByTime(400);
    // The event is stamped as it is made; the page only gets to it 300 ms later.
    const second = new MouseEvent('click', { bubbles: true });
    vi.advanceTimersByTime(300);
    t.button('straight 3 3').dispatchEvent(second);
    expect(t.saves.at(-1)?.table).toEqual([{ at: 18, kind: 'straight', rot: 0 }]);
  });

  it('the piece just laid shows the turn mark for a few seconds, and a tap on it turns it', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [] });
    t.lay('curve', 'grass 2 2');
    const cell = t.button('curve 2 2');
    expect(cell.classList.contains('turn')).toBe(true);
    vi.advanceTimersByTime(1000);
    cell.click();
    expect(t.saves.at(-1)?.table).toEqual([{ at: 9, kind: 'curve', rot: 1 }]);
    // Each turn keeps the mark for a few seconds more; then it goes.
    vi.advanceTimersByTime(3000);
    expect(cell.classList.contains('turn')).toBe(true);
    vi.advanceTimersByTime(1100);
    expect(cell.classList.contains('turn')).toBe(false);
    expect(t.dialog.querySelectorAll('.turn')).toHaveLength(0);
  });

  it('while the mark shows, a tap turns the piece whatever piece is in hand; a new piece in hand takes the mark away', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [{ at: 9, kind: 'curve', rot: 0 }] });
    // The straight piece is in hand: a tap on the curve replaces it, and the new piece shows the mark.
    t.button('curve 2 2').click();
    expect(t.button('straight 2 2').classList.contains('turn')).toBe(true);
    vi.advanceTimersByTime(700);
    t.button('straight 2 2').click();
    expect(t.saves.at(-1)?.table).toEqual([{ at: 9, kind: 'straight', rot: 1 }]);
    // Choosing another piece is a new wish: the mark goes, and the next tap lays that piece.
    t.button('bridge').click();
    expect(t.dialog.querySelectorAll('.turn')).toHaveLength(0);
    t.button('straight 2 2').click();
    expect(t.saves.at(-1)?.table).toEqual([{ at: 9, kind: 'bridge', rot: 0 }]);
  });

  it('the old rule still works: a laid piece tapped with the same piece in hand turns, and shows the mark', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [{ at: 9, kind: 'tunnel', rot: 0 }] });
    t.button('tunnel').click();
    t.button('tunnel 2 2').click();
    expect(t.saves.at(-1)?.table).toEqual([{ at: 9, kind: 'tunnel', rot: 1 }]);
    expect(t.button('tunnel 2 2').classList.contains('turn')).toBe(true);
  });

  it('a piece she turned by hand stays turned when she lays the next piece beside it', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [] });
    t.button('grass 3 3').click();
    vi.advanceTimersByTime(700);
    // A tap on the turn mark stands the piece upright.
    t.button('straight 3 3').click();
    expect(t.saves.at(-1)?.table).toEqual([{ at: 18, kind: 'straight', rot: 1 }]);
    t.button('river 4 3').click();
    expect(t.saves.at(-1)?.table).toEqual([{ at: 18, kind: 'straight', rot: 1 }, { at: 19, kind: 'straight', rot: 0 }]);
  });

  it('the rubber rubs out a marked piece, and a cottage (the same every way round) has no mark', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [] });
    t.button('grass 2 2').click();
    t.lay('rubber', 'straight 2 2');
    expect(t.laid()).toEqual([]);
    t.lay('cottage', 'grass 5 4');
    expect(t.dialog.querySelectorAll('.turn')).toHaveLength(0);
  });

  it('a lesson piece shows no turn mark, and a second tap on it does not repeat the cue', () => {
    vi.useFakeTimers();
    const t = open();
    t.lay('straight', 'grass 3 1');
    const said = t.said.length;
    t.button('straight 3 1').click();
    expect(t.said).toHaveLength(said);
    expect(t.dialog.querySelectorAll('.turn')).toHaveLength(0);
  });
});

describe('the train', () => {
  it('a row of eight straight pieces tapped from the edge carries the train along all eight', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [] });
    // Column 4 is the river: track lies on it as on grass.
    for (let col = 1; col <= 8; col++) t.button(`${col === 4 ? 'river' : 'grass'} ${col} 3`).click();
    expect(t.saves.at(-1)?.table.map(p => p.rot)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    t.quiet();
    t.button('Go').click();
    const engine = t.dialog.querySelector<HTMLElement>('.engine')!;
    expect(engine.dataset.path).toBe('16 17 18 19 20 21 22 23');
    expect(engine.hidden).toBe(false);
    // It ends on the last square of the row (column 8 of 8, row 3 of 5).
    expect(engine.style.left).toBe('93.75%');
    expect(engine.style.top).toBe('50%');
  });

  it('Go on a table she has emptied takes the engine off it', () => {
    vi.useFakeTimers();
    const t = open(line(2));
    t.quiet();
    t.button('Go').click();
    const engine = t.dialog.querySelector<HTMLElement>('.engine')!;
    expect(engine.hidden).toBe(false);
    vi.advanceTimersByTime(100);
    t.quiet();
    t.quiet();
    t.button('rubber').click();
    t.button('straight 1 3').click();
    t.button('straight 2 3').click();
    t.button('Go').click();
    expect(engine.hidden).toBe(true);
  });

  it('a press of the engine while a ride is under way does not start it again', () => {
    vi.useFakeTimers();
    const animate = vi.fn(() => ({ cancel: () => {} }));
    (HTMLElement.prototype as unknown as { animate: unknown }).animate = animate;
    try {
      const t = open(line(8), { calm: false });
      t.quiet();
      t.button('Go').click();
      vi.advanceTimersByTime(1000);
      t.button('Go').click();
      t.button('Go').click();
      expect(animate).toHaveBeenCalledOnce();
      // When the ride is over the engine can be sent again.
      vi.advanceTimersByTime(8 * 450);
      t.quiet();
      t.quiet();
      t.button('Go').click();
      expect(animate).toHaveBeenCalledTimes(2);
    } finally {
      delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
    }
  });
});

describe('the cheer waits for its line', () => {
  function closeTheLoop() {
    const t = open();
    t.lay('straight', 'grass 3 1');
    t.lay('curve', 'grass 6 1');
    t.lay('bridge', 'river 4 3');
    t.lay('tunnel', 'hill 1 2');
    expect(t.said.at(-1)).toBe('train.loop');
    return t;
  }

  it('the lock lasts until the celebration line has ended, however long it is', () => {
    vi.useFakeTimers();
    const t = closeTheLoop();
    // Longer than the old 7 second timer, and than the 7.9 second route line.
    vi.advanceTimersByTime(9000);
    expect(t.said.at(-1)).toBe('train.loop');
    expect(t.saves).toHaveLength(0);
    t.quiet();
    expect(t.said.at(-1)).toBe('train.cabin');
    expect(t.saves.at(-1)?.done).toBe(1);
  });

  it('no tap during the lock starts another line', () => {
    vi.useFakeTimers();
    const t = closeTheLoop();
    const said = t.said.length;
    for (const name of ['grass 2 2', 'straight 3 1', 'Again', 'Help', 'Build', 'Go', 'straight']) t.button(name).click();
    t.button('grass 2 2').click();
    expect(t.said).toHaveLength(said);
    // The lesson was not skipped either: it ends when its line does.
    expect(t.button('Build').hidden).toBe(false);
    t.cheer();
    expect(t.said.at(-1)).toBe('train.cabin');
  });

  it('a line whose end is never reported still lets the game go on, after 10 seconds', () => {
    vi.useFakeTimers();
    const t = closeTheLoop();
    vi.advanceTimersByTime(9900);
    expect(t.said.at(-1)).toBe('train.loop');
    vi.advanceTimersByTime(100);
    expect(t.said.at(-1)).toBe('train.cabin');
    expect(t.saves.at(-1)?.done).toBe(1);
  });

  it('a line that ends early does not cut the celebration short: the finished track is shown for 3 seconds', () => {
    vi.useFakeTimers();
    const t = closeTheLoop();
    // Calm Mode: the train jumps to the end of its ride, so the ride takes no time.
    t.quiet();
    vi.advanceTimersByTime(2900);
    expect(t.said.at(-1)).toBe('train.loop');
    expect(t.saves).toHaveLength(0);
    vi.advanceTimersByTime(100);
    expect(t.said.at(-1)).toBe('train.cabin');
  });

  it('Calm Mode with a voice that ends at once still shows the celebration for 3 seconds', () => {
    vi.useFakeTimers();
    const t = open();
    t.voice.instant = true;
    t.lay('straight', 'grass 3 1');
    t.lay('curve', 'grass 6 1');
    t.lay('bridge', 'river 4 3');
    t.lay('tunnel', 'hill 1 2');
    expect(t.said.at(-1)).toBe('train.loop');
    vi.advanceTimersByTime(2900);
    expect(t.said.at(-1)).toBe('train.loop');
    expect(t.saves).toHaveLength(0);
    // The table is locked for that time.
    t.button('Build').click();
    expect(t.button('Build').hidden).toBe(false);
    vi.advanceTimersByTime(100);
    expect(t.said.at(-1)).toBe('train.cabin');
    expect(t.saves.at(-1)?.done).toBe(1);
  });

  it('with the sound off the finished track is shown for 3 seconds, too', () => {
    vi.useFakeTimers();
    const t = open();
    t.quiet();
    t.voice.off = true;
    t.lay('straight', 'grass 3 1');
    t.lay('curve', 'grass 6 1');
    t.lay('bridge', 'river 4 3');
    t.lay('tunnel', 'hill 1 2');
    vi.advanceTimersByTime(2900);
    expect(t.saves).toHaveLength(0);
    vi.advanceTimersByTime(100);
    expect(t.saves.at(-1)?.done).toBe(1);
  });
});

describe('clear can be taken back', () => {
  const table: TrainSave = { done: 2, table: [{ at: 3, kind: 'curve', rot: 2 }, { at: 9, kind: 'switch', rot: 1, to: 1 }, { at: 30, kind: 'cottage', rot: 0 }] };

  it('after Clear the button is Undo for 8 seconds, and brings the table back exactly', () => {
    vi.useFakeTimers();
    const t = open(table);
    t.quiet();
    t.button('Clear').click();
    expect(t.saves.at(-1)?.table).toEqual([]);
    expect(t.said.at(-1)).toBe('train.clear');
    vi.advanceTimersByTime(7000);
    t.button('Undo').click();
    expect(t.saves.at(-1)).toEqual(table);
    expect(t.laid()).toEqual(['curve 4 1', 'switch 2 2', 'cottage 7 4']);
    expect(t.button('Clear').hidden).toBe(false);
  });

  it('the offer ends after 8 seconds', () => {
    vi.useFakeTimers();
    const t = open(table);
    t.button('Clear').click();
    vi.advanceTimersByTime(8100);
    expect(() => t.button('Undo')).toThrow();
    expect(t.button('Clear').hidden).toBe(false);
    expect(t.saves.at(-1)?.table).toEqual([]);
  });

  it('Clear by mistake, a tap on the table, then Undo: the old table is back', () => {
    vi.useFakeTimers();
    const t = open(table);
    t.button('Clear').click();
    vi.advanceTimersByTime(700);
    // The likeliest next move: a tap on a square, which lays the piece in hand where the curve was.
    t.button('river 4 1').click();
    expect(t.saves.at(-1)?.table).toEqual([{ at: 3, kind: 'straight', rot: 0 }]);
    expect(t.button('Undo').hidden).toBe(false);
    vi.advanceTimersByTime(700);
    t.button('Undo').click();
    expect(t.saves.at(-1)).toEqual(table);
    expect(t.laid()).toEqual(['curve 4 1', 'switch 2 2', 'cottage 7 4']);
    expect(t.button('Clear').hidden).toBe(false);
  });

  it('a turn, a switch flip and the rubber keep the offer as well, and it still ends 8 seconds after Clear', () => {
    vi.useFakeTimers();
    const t = open(table);
    t.button('Clear').click();
    vi.advanceTimersByTime(700);
    t.button('grass 1 4').click();
    vi.advanceTimersByTime(700);
    t.button('straight 1 4').click();
    t.lay('switch', 'grass 8 5');
    t.button('straight').click();
    t.button('switch 8 5').click();
    t.lay('rubber', 'switch 8 5');
    expect(t.saves.at(-1)?.table).toEqual([{ at: 24, kind: 'straight', rot: 1 }]);
    expect(t.button('Undo').hidden).toBe(false);
    vi.advanceTimersByTime(6500);
    expect(t.button('Undo').hidden).toBe(false);
    vi.advanceTimersByTime(200);
    expect(() => t.button('Undo')).toThrow();
    // What she built on the clean table is hers.
    expect(t.saves.at(-1)?.table).toEqual([{ at: 24, kind: 'straight', rot: 1 }]);
  });

  it('a piece laid since the sweep stays where the old table had an empty square', () => {
    vi.useFakeTimers();
    const t = open(table);
    t.button('Clear').click();
    vi.advanceTimersByTime(700);
    t.button('grass 1 4').click();
    t.button('grass 2 2').click();
    vi.advanceTimersByTime(700);
    t.button('Undo').click();
    expect(t.laid()).toEqual(['curve 4 1', 'switch 2 2', 'straight 1 4', 'cottage 7 4']);
    expect(t.saves.at(-1)?.table).toContainEqual({ at: 9, kind: 'switch', rot: 1, to: 1 });
  });

  it('going to the lessons ends the offer', () => {
    vi.useFakeTimers();
    const t = open(table);
    t.button('Clear').click();
    t.button('Lessons').click();
    t.button('Build').click();
    expect(() => t.button('Undo')).toThrow();
    expect(t.button('Clear').hidden).toBe(false);
  });

  it('a double tap on Clear does not take the sweep back', () => {
    vi.useFakeTimers();
    const t = open(table);
    t.button('Clear').click();
    vi.advanceTimersByTime(200);
    t.button('Undo').click();
    expect(t.saves.at(-1)?.table).toEqual([]);
    expect(t.button('Undo').hidden).toBe(false);
  });
});

describe('the top bar', () => {
  const bar = (t: ReturnType<typeof open>) => [...t.dialog.querySelectorAll<HTMLButtonElement>('header button:not([hidden])')];

  it('names each button for its job, with the word under the picture', () => {
    const t = open({ done: 2, table: [] });
    expect(bar(t).map(b => b.ariaLabel)).toEqual(['Back', 'Again', 'Lessons', 'Help', 'Go', 'Friend', 'Clear']);
    for (const b of bar(t)) expect(b.querySelector('.word')!.textContent).toBe(b.ariaLabel);
    t.button('Lessons').click();
    expect(bar(t).map(b => b.ariaLabel)).toEqual(['Back', 'Again', 'Build', 'Help', 'Go']);
  });

  it('shows no rainbow: a speaker says it again, a piece of track leads to building, a clipboard to the lessons', () => {
    const t = open({ done: 2, table: [] });
    expect(t.dialog.textContent).not.toContain('🌈');
    expect(t.button('Again').querySelector('.pic')!.textContent).toBe('🔊');
    expect(t.button('Lessons').querySelector('.pic')!.textContent).toBe('📋');
    t.button('Lessons').click();
    expect(t.dialog.textContent).not.toContain('🌈');
    expect(t.button('Build').querySelector('.pic canvas')).not.toBeNull();
    // In a lesson the wide button shows the piece the lesson wants.
    expect(t.button('Again').querySelector('.pic canvas')).not.toBeNull();
  });
});

describe('a returning child', () => {
  it('lands on her railway when the free table holds pieces, lessons finished or not', () => {
    const t = open({ done: 0, table: [{ at: 12, kind: 'straight', rot: 0 }] });
    expect(t.said).toEqual(['train.free']);
    expect(t.laid()).toEqual(['straight 5 2']);
    expect(t.button('Lessons').hidden).toBe(false);
    // The lessons are one tap away, at the one she had reached.
    t.button('Lessons').click();
    expect(t.said.at(-1)).toBe('train.straight');
  });

  it('still opens on the first lesson when she has built nothing', () => {
    expect(open().said).toEqual(['train.straight']);
    document.body.replaceChildren();
    expect(open({ done: 1, table: [] }).said).toEqual(['train.cabin']);
  });
});
