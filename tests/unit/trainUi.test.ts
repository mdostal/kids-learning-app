import { afterEach, describe, expect, it, vi } from 'vitest';
import { openTrainTable } from '../../src/ui/train';
import { journey, type TrainSave } from '../../src/core/lantern/train';
import { openTable } from '../../src/core/lantern/trainPress';
import { MAX_FRIENDS } from '../../src/core/lantern/trainRide';
import { Tones } from '../../src/core/sound';
import type { Services } from '../../src/services';
import { lookLayout } from '../../src/ui/train/look';
import { TABLE_TONES } from '../../src/ui/train/sounds';
import { ENTER_ACROSS, ENTER_ALONG, SLIDE_PX } from '../../src/ui/train/table';
import { STEP_MS } from '../../src/ui/train/train';

/*
 * The train table's screen (src/ui/train/) in a bare page. The page lays nothing out, so the
 * screen stands where its own size table puts it for the page's window (1024 by 768: squares of
 * 100), and a finger is a pointer event at a point of that layout. What needs a real browser (the
 * sizes as drawn, real touches, the picture) is in tests/e2e/train.spec.ts.
 *
 * Speech is modelled as the game's line player does it: one line at a time, a new line stops the
 * one before, and a line lasts until `quiet()` ends it. Sounds and saves are written down.
 */
interface Opts {
  calm?: boolean;
  hand?: 'left' | 'right';
  signWords?: boolean;
  captions?: boolean;
}

function open(save?: TrainSave, { calm = true, hand = 'right', signWords = false, captions = false }: Opts = {}) {
  /** `off`: the sound is off, so nothing is said. */
  const voice = { off: false };
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  // The page cannot draw; the screen must work all the same.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  // The screen writes its state on the dialog only where a tool drives the page.
  Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });
  const moves: Element[] = [];
  (HTMLElement.prototype as unknown as { animate: unknown }).animate = function (this: Element) {
    moves.push(this);
    return { cancel() {} };
  };
  interface Said { id: string; text: string }
  const said: string[] = [];
  const saves: TrainSave[] = [];
  const tones: unknown[] = [];
  const speakers = new Set<(line: Said, speaking: boolean) => void>();
  const captioners = new Set<(line: Said, spoken: boolean) => void>();
  let current: Said | null = null;
  const endSpeech = () => {
    const line = current;
    if (!line) return;
    current = null;
    speakers.forEach((fn) => fn(line, false));
  };
  let kept = save;
  const svc = {
    progress: { child: { calm, hand, signWords, captions }, get train() { return kept; }, setTrain: (s: TrainSave) => { kept = s; saves.push(s); } },
    lines: {
      say(id: string) {
        if (voice.off) return false;
        endSpeech();
        current = { id, text: 'the words of ' + id };
        said.push(id);
        captioners.forEach((fn) => fn(current!, true));
        speakers.forEach((fn) => fn(current!, true));
        return true;
      },
      get speaking() { return current; },
      onSpeak(fn: (line: Said, speaking: boolean) => void) { speakers.add(fn); return () => speakers.delete(fn); },
      onCaption(fn: (line: Said, spoken: boolean) => void) { captioners.add(fn); return () => captioners.delete(fn); },
      stop: endSpeech,
    },
    sound: { muted: false, play: (t: unknown) => { tones.push(t); return true; } },
  } as unknown as Services;
  const resume = vi.fn();
  const dismiss = openTrainTable(svc, resume);
  const dialog = document.querySelector('dialog.train') as HTMLDialogElement;
  const track = dialog.querySelector<HTMLElement>('.track')!;
  const all = <T extends Element = HTMLButtonElement>(selector: string) => [...dialog.querySelectorAll<T>(selector)];
  const cells = () => all('button.cell');
  const cell = (at: number) => cells()[at];
  const bar = (id: string) => dialog.querySelector<HTMLButtonElement>(`.train-bar button[data-bar="${id}"]`)!;
  const rack = (id: string) => dialog.querySelector<HTMLButtonElement>(`.train-rack button[data-item="${id}"]`)!;
  const card = (id: string) => dialog.querySelector<HTMLButtonElement>(`.train-cards .card[data-card="${id}"]`)!;
  const data = (name: string) => dialog.getAttribute('data-' + name);
  /** A key's press, or a tool's: a landing and a lift at once. */
  const tap = (at: number) => cell(at).click();
  /** Take an item from the rack, then press squares. */
  const lay = (item: string, ...ats: number[]) => { rack(item).click(); ats.forEach(tap); };
  /** The squares that hold a piece, as "at kind". */
  const laid = () => cells().flatMap((c, at) => (c.dataset.kind ? [`${at} ${c.dataset.kind}`] : []));
  /** The line being said ends, and what was waiting for that happens. */
  const quiet = () => { endSpeech(); vi.advanceTimersByTime(0); };
  /** A finished lesson's celebration: the track is shown its three seconds, and the line ends. */
  const cheer = () => { vi.advanceTimersByTime(3000); quiet(); };
  /** Go to a card by the tray. */
  const go = (id: string) => { bar('cards').click(); card(id).click(); };

  // Fingers: pointer events at points of the layout, counted in squares from the mat's top left corner.
  const size = () => ({ cols: Number(track.style.getPropertyValue('--cols')), rows: Number(track.style.getPropertyValue('--rows')) });
  const where = (col: number, row: number) => {
    const { cols, rows } = size();
    const L = lookLayout(window.innerWidth, window.innerHeight, { hand, cols, rows, lesson: data('mode') === 'lesson' ? ['straight'] : undefined });
    const s = Number(data('square'));
    return { clientX: L.grid.x + col * s, clientY: L.grid.y + row * s };
  };
  const fire = (on: Element, type: string, pointerId: number, at: { clientX: number; clientY: number }) =>
    on.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId, button: 0, isPrimary: pointerId === 1, ...at }));
  const finger = (pointerId: number) => {
    let at = { col: 0, row: 0 };
    const f = {
      /** Land on a point (in squares; 2.5, 1.5 is the middle of column 3, row 2). */
      down(col: number, row: number) {
        at = { col, row };
        const { cols } = size();
        fire(cell(Math.floor(row) * cols + Math.floor(col)), 'pointerdown', pointerId, where(col, row));
        return f;
      },
      /** Slide to a point in steps of a tenth of a square, as a finger's moves arrive. */
      to(col: number, row: number) {
        const n = Math.max(1, Math.ceil(Math.hypot(col - at.col, row - at.row) * 10));
        const from = at;
        for (let i = 1; i <= n; i++) fire(track, 'pointermove', pointerId, where(from.col + ((col - from.col) * i) / n, from.row + ((row - from.row) * i) / n));
        at = { col, row };
        return f;
      },
      up() {
        fire(track, 'pointerup', pointerId, where(at.col, at.row));
        return f;
      },
    };
    return f;
  };
  return { dialog, track, all, cells, cell, bar, rack, card, data, tap, lay, laid, go, said, saves, tones, moves, resume, dismiss, quiet, cheer, voice, finger, fire, where, endSpeech };
}

/** A straight line of `n` pieces along row 2 of her railway, as saved. */
const line = (n: number): TrainSave => ({ done: 2, table: Array.from({ length: n }, (_, x) => ({ at: 8 + x, kind: 'straight' as const, rot: 0 })) });
/** A ring of four bends at the top left, as saved. */
const RING: TrainSave = { done: 2, table: [{ at: 0, kind: 'curve', rot: 1 }, { at: 1, kind: 'curve', rot: 2 }, { at: 9, kind: 'curve', rot: 3 }, { at: 8, kind: 'curve', rot: 0 }] };
const EMPTY: TrainSave = { done: 2, table: [] };
/** The pieces of the last save, in the order of their squares. */
const last = (saves: TrainSave[]) => [...(saves.at(-1)?.table ?? [])].sort((a, b) => a.at - b.at);
/** The longest ride on a saved table. */
const ride = (saves: TrainSave[]) => journey(openTable(saves.at(-1)?.table).board)?.path.length ?? 0;
const names = (els: Element[]) => els.map((el) => el.getAttribute('aria-label'));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('the table as it opens', () => {
  it('opens on her railway: an empty mat on a first visit, the engine on its home mark, Track in her hand', () => {
    const t = open();
    expect(t.said).toEqual(['train.free']);
    expect(t.data('mode')).toBe('free');
    expect(t.cells()).toHaveLength(40);
    expect(t.laid()).toEqual([]);
    expect(t.cell(16).ariaLabel).toBe('row 3, column 1: the engine, on its home mark');
    expect(t.data('train-at')).toBe('16');
    expect(t.rack('track').ariaPressed).toBe('true');
    expect(t.all('.train-rack button[aria-pressed="true"]')).toHaveLength(1);
  });

  it('opens on her railway whatever she has finished, with what she built', () => {
    for (const done of [0, 1, 2]) {
      const t = open({ done, table: [{ at: 12, kind: 'straight', rot: 0 }] });
      expect(t.said).toEqual(['train.free']);
      expect(t.laid()).toEqual(['12 straight']);
      document.body.replaceChildren();
    }
  });

  it('the bar holds Back, Say again, Cards, Friends, Whistle, Undo, New table and GO, each a real button with its name', () => {
    const t = open();
    expect(names(t.all('.train-bar button'))).toEqual(['Back', 'Say again', 'Cards', 'Friends', 'Whistle', 'Undo', 'New table', 'GO']);
    expect(t.all('.train-bar button').every((b) => b.tagName === 'BUTTON' && !b.hidden)).toBe(true);
    // Five on the left, then Undo, New table and GO at the right end, the same for both hands.
    const x = (id: string) => parseFloat(t.bar(id).style.left);
    expect(['back', 'say', 'cards', 'friends', 'whistle', 'undo', 'new', 'go'].map(x)).toEqual([...['back', 'say', 'cards', 'friends', 'whistle', 'undo', 'new', 'go'].map(x)].sort((a, b) => a - b));
    document.body.replaceChildren();
    const left = open(undefined, { hand: 'left' });
    expect(['back', 'undo', 'new', 'go'].map((id) => left.bar(id).style.left)).toEqual(['back', 'undo', 'new', 'go'].map((id) => t.bar(id).style.left));
  });

  it('the rack holds two columns of four: Track, Switch, Bridge, Tunnel, Chime, Cottage, Turn, Rubber', () => {
    const t = open();
    const items = t.all('.train-rack button');
    expect(names(items)).toEqual(['Track', 'Switch', 'Bridge', 'Tunnel', 'Chime', 'Cottage', 'Turn', 'Rubber']);
    expect(new Set(items.map((b) => b.style.left)).size).toBe(2);
    expect(new Set(items.map((b) => b.style.top)).size).toBe(4);
    expect(items.every((b) => b.style.width === '88px' && b.style.height === '88px')).toBe(true);
  });

  it('the rack is on the side of the hand she set: right of the table, or left of it', () => {
    const right = open();
    expect(parseFloat(right.dialog.querySelector<HTMLElement>('.train-rack')!.style.left)).toBeGreaterThan(parseFloat(right.track.style.left));
    document.body.replaceChildren();
    const left = open(undefined, { hand: 'left' });
    expect(left.dialog.classList.contains('left')).toBe(true);
    expect(parseFloat(left.dialog.querySelector<HTMLElement>('.train-rack')!.style.left)).toBeLessThan(parseFloat(left.track.style.left));
  });

  it('the table is one element of its own, apart from the bar, so a layer can cover it and leave the bar free', () => {
    const t = open();
    const floor = t.dialog.querySelector('.train-floor')!;
    expect(floor.contains(t.track)).toBe(true);
    expect(floor.contains(t.dialog.querySelector('.train-rack'))).toBe(true);
    expect(floor.contains(t.dialog.querySelector('.train-bar'))).toBe(false);
    expect(t.track.querySelectorAll('button.cell')).toHaveLength(40);
    expect(t.track.querySelectorAll('canvas')).toHaveLength(1);
  });

  it('shows no emoji and loads no picture file', () => {
    const t = open(line(4));
    expect(t.dialog.querySelectorAll('img, picture, svg, video')).toHaveLength(0);
    expect(t.dialog.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(t.dialog.outerHTML).not.toMatch(/url\(|\.png|\.webp|\.svg|\.jpg/);
  });

  it('the words show under the pictures only with Words on signs', () => {
    const off = open();
    expect(off.all<HTMLElement>('.train-bar .word').every((w) => w.hidden)).toBe(true);
    document.body.replaceChildren();
    const on = open(undefined, { signWords: true });
    expect(on.all<HTMLElement>('.train-bar .word').map((w) => (w.hidden ? '' : w.textContent))).toEqual(['Back', 'Say again', 'Cards', 'Friends', 'Whistle', 'Undo', 'New table', 'GO']);
    on.bar('cards').click();
    expect(on.all<HTMLElement>('.train-cards .word').map((w) => (w.hidden ? '' : w.textContent))).toEqual(['My railway', 'Lesson 1', 'Lesson 2']);
  });

  it('Back closes the table at once, from anywhere', () => {
    vi.useFakeTimers();
    const t = open();
    t.bar('back').click();
    expect(t.resume).toHaveBeenCalledOnce();
    expect(document.querySelector('dialog')).toBeNull();
    // From the card tray, in a lesson, during a ride and in the wait after a lesson.
    for (const how of ['tray', 'lesson', 'ride', 'cheer'] as const) {
      const again = open(how === 'ride' ? line(8) : undefined, { calm: false });
      if (how === 'tray') again.bar('cards').click();
      if (how === 'lesson' || how === 'cheer') again.go('lesson-1');
      if (how === 'ride') again.bar('go').click();
      if (how === 'cheer') [2, 5, 15, 6].forEach(again.tap);
      again.bar('back').click();
      expect(again.resume, how).toHaveBeenCalledOnce();
      expect(document.querySelector('dialog'), how).toBeNull();
    }
  });
});

describe('a bar button acts on a tap', () => {
  const at = { clientX: 0, clientY: 0 };

  it('a lift with no press before it does nothing: the lift of the press that opened the table is swallowed', () => {
    const t = open(line(3));
    for (const id of ['back', 'cards', 'friends', 'undo', 'new', 'go']) t.fire(t.bar(id), 'pointerup', 1, at);
    expect(t.dialog.open).toBe(true);
    expect(t.data('tray')).toBe('');
    expect(t.data('riders')).toBe('0');
    expect(t.data('train')).toBe('standing');
    expect(t.laid()).toHaveLength(3);
    expect(t.tones).toEqual([]);
    // The same finger pressing and lifting on the button is a tap.
    t.fire(t.bar('friends'), 'pointerdown', 1, at);
    expect(t.data('riders')).toBe('0');
    t.fire(t.bar('friends'), 'pointerup', 1, at);
    expect(t.data('riders')).toBe('1');
  });

  it('a touch on the table is refused at its landing and never at its lift alone, so the game under it is not left counting a finger as down', () => {
    // The game hears every touch on the page that is not refused. One whose landing it heard and whose
    // lift was refused it counts as still down; three such and it answers no finger once the table closes.
    const t = open(EMPTY);
    for (const el of [t.cell(4), t.bar('friends'), t.rack('track'), t.dialog]) {
      const [land, lift, gone] = ['touchstart', 'touchend', 'touchcancel'].map((type) => new Event(type, { bubbles: true, cancelable: true }));
      el.dispatchEvent(land!);
      el.dispatchEvent(lift!);
      el.dispatchEvent(gone!);
      expect(land!.defaultPrevented).toBe(true);
      expect(lift!.defaultPrevented).toBe(false);
      expect(gone!.defaultPrevented).toBe(false);
    }
  });

  it('a press that is cancelled, or whose finger the browser takes away, is no tap', () => {
    const t = open(EMPTY);
    for (const end of ['pointercancel', 'lostpointercapture']) {
      t.fire(t.bar('friends'), 'pointerdown', 1, at);
      t.fire(t.bar('friends'), end, 1, at);
      t.fire(t.bar('friends'), 'pointerup', 1, at);
    }
    expect(t.data('riders')).toBe('0');
  });

  it('two fingers that land on one button are one tap: GO starts the train and does not stop it again', () => {
    vi.useFakeTimers();
    const t = open(line(8), { calm: false });
    t.quiet();
    t.fire(t.bar('go'), 'pointerdown', 1, at);
    t.fire(t.bar('go'), 'pointerdown', 2, at);
    t.fire(t.bar('go'), 'pointerup', 1, at);
    t.fire(t.bar('go'), 'pointerup', 2, at);
    expect(t.data('train')).toBe('running');
    // A finger on each of two buttons is a tap on each.
    t.fire(t.bar('friends'), 'pointerdown', 3, at);
    t.fire(t.bar('whistle'), 'pointerdown', 4, at);
    t.fire(t.bar('friends'), 'pointerup', 3, at);
    t.fire(t.bar('whistle'), 'pointerup', 4, at);
    expect(t.data('riders')).toBe('1');
    expect(t.tones.at(-1)).toBe(TABLE_TONES.toot);
  });
});

describe('names and keys', () => {
  it('a square is named by its place and by what is there', () => {
    const t = open({ done: 2, table: [{ at: 10, kind: 'straight', rot: 0 }, { at: 0, kind: 'curve', rot: 1 }, { at: 25, kind: 'switch', rot: 0, to: 0 }] });
    expect(t.cell(10).ariaLabel).toBe('row 2, column 3: track, left to right');
    expect(t.cell(1).ariaLabel).toBe('row 1, column 2: empty');
    expect(t.cell(16).ariaLabel).toBe('row 3, column 1: the engine, on its home mark');
    expect(t.cell(0).ariaLabel).toMatch(/^row 1, column 1: track, a bend from /);
    expect(t.cell(25).ariaLabel).toMatch(/^row 4, column 2: switch, from left, set to /);
    // No two squares share a name, and no button is without one.
    const all = names(t.all('button'));
    expect(all.every(Boolean)).toBe(true);
    expect(new Set(names(t.cells())).size).toBe(40);
  });

  it('the table is one tab stop, and the arrow keys move among its squares', () => {
    expect(open(EMPTY).track.ariaLabel).toBe('Table');
    document.body.replaceChildren();
    const t = open(EMPTY);
    const stops = () => t.cells().filter((c) => c.tabIndex === 0);
    expect(stops()).toHaveLength(1);
    const key = (key: string) => (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    t.cell(0).focus();
    key('ArrowRight');
    expect(document.activeElement).toBe(t.cell(1));
    key('ArrowDown');
    expect(document.activeElement).toBe(t.cell(9));
    key('ArrowLeft');
    key('ArrowLeft');
    expect(document.activeElement).toBe(t.cell(8));
    key('ArrowUp');
    key('ArrowUp');
    expect(document.activeElement).toBe(t.cell(0));
    expect(stops()).toEqual([t.cell(0)]);
    // Every square is reached: along each row and down each column.
    for (let at = 0; at < 39; at++) {
      t.cell(at).focus();
      key(at % 8 === 7 ? 'ArrowDown' : 'ArrowRight');
      expect(document.activeElement).not.toBe(t.cell(at));
    }
  });

  it('Enter or Space on a square is a press: the browser clicks the button, and that lays', () => {
    const t = open(EMPTY);
    // A key's click carries no count (detail 0); that is what the square acts on.
    t.cell(3).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(t.laid()).toEqual(['3 straight']);
  });
});

describe('a square acts when the finger lands', () => {
  it('a landing lays at once, before any lift, and a hold of any length lays that one piece', () => {
    vi.useFakeTimers();
    const t = open(EMPTY);
    const f = t.finger(1).down(2.5, 1.5);
    expect(t.laid()).toEqual(['10 straight']);
    vi.advanceTimersByTime(800);
    expect(t.laid()).toEqual(['10 straight']);
    f.up();
    expect(t.laid()).toEqual(['10 straight']);
    expect(last(t.saves)).toEqual([{ at: 10, kind: 'straight', rot: 0 }]);
    // One sound for the one piece, and no sentence.
    expect(t.tones).toEqual([TABLE_TONES.lay]);
    expect(t.said).toEqual(['train.free']);
  });

  it('the click the browser makes after a finger tap does not press a second time', () => {
    const t = open({ done: 2, table: [{ at: 25, kind: 'switch', rot: 0, to: 0 }] });
    t.finger(1).down(1.5, 3.5).up();
    t.cell(25).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(last(t.saves)).toEqual([{ at: 25, kind: 'switch', rot: 0, to: 1 }]);
  });

  it('two fingers that land together each lay a piece', () => {
    const t = open(EMPTY);
    const a = t.finger(1).down(2.5, 0.5);
    const b = t.finger(2).down(5.5, 3.5);
    expect(t.laid()).toEqual(['2 straight', '29 straight']);
    a.up();
    b.up();
    expect(t.laid()).toEqual(['2 straight', '29 straight']);
  });

  it('a finger that rests does nothing more, and a second finger still lays', () => {
    vi.useFakeTimers();
    const t = open(EMPTY);
    const rest = t.finger(1).down(1.5, 0.5);
    vi.advanceTimersByTime(3000);
    // A resting hand trembles by a pixel or two.
    for (let n = 0; n < 20; n++) rest.to(1.5 + (n % 2) * 0.02, 0.5 + (n % 3) * 0.01);
    t.finger(2).down(6.5, 4.5).up();
    rest.up();
    expect(t.laid()).toEqual(['1 straight', '38 straight']);
  });

  it('a second landing of the same finger before its lift is not a second press', () => {
    const t = open({ done: 2, table: [{ at: 25, kind: 'switch', rot: 0, to: 0 }] });
    const f = t.finger(1).down(1.5, 3.5);
    f.down(1.5, 3.5);
    f.up();
    expect(t.cell(25).dataset.to).toBe('1');
  });
});

describe('a finger that slides', () => {
  it(`a press that slips up to ${SLIDE_PX} px is a press: one piece, the same as a tap`, () => {
    const t = open(EMPTY);
    // 0.4 of a 100 px square is the 40 px.
    t.finger(1).down(2.5, 1.5).to(2.9, 1.5).up();
    expect(t.laid()).toEqual(['10 straight']);
    document.body.replaceChildren();
    const slipped = open(EMPTY);
    // 20 px over the square's edge, well short of the quarter.
    slipped.finger(1).down(2.9, 1.5).to(3.1, 1.5).up();
    expect(slipped.laid()).toEqual(['10 straight']);
  });

  it('a slide lays track on each empty square it enters, joined into one line', () => {
    const t = open(EMPTY);
    t.finger(1).down(0.5, 1.5).to(7.5, 1.5).up();
    expect(t.laid()).toEqual([8, 9, 10, 11, 12, 13, 14, 15].map((at) => `${at} straight`));
    expect(ride(t.saves)).toBe(8);
    // The sound of laying and no other (pieces laid in the same moment share one), and no sentence.
    expect(new Set(t.tones)).toEqual(new Set([TABLE_TONES.lay]));
    expect(t.said).toEqual(['train.free']);
  });

  it(`a square is entered a quarter of a square past its edge (${ENTER_ALONG}), and not before`, () => {
    const t = open(EMPTY);
    const f = t.finger(1).down(0.5, 1.5).to(1.2, 1.5);
    expect(t.laid()).toEqual(['8 straight']);
    f.to(1.3, 1.5);
    expect(t.laid()).toEqual(['8 straight', '9 straight']);
    // A lift less than a quarter of the way into the next square has not entered it.
    f.to(2.2, 1.5).up();
    expect(t.laid()).toEqual(['8 straight', '9 straight']);
  });

  it('a slide round a corner bends the track, and the line is one line', () => {
    const t = open(EMPTY);
    t.finger(1).down(0.5, 0.5).to(3.5, 0.5).to(3.5, 3.5).up();
    expect(t.laid()).toEqual(['0 straight', '1 straight', '2 straight', '3 curve', '11 straight', '19 straight', '27 straight']);
    expect(ride(t.saves)).toBe(7);
  });

  it('a slide is one Undo step, however many squares it laid', () => {
    const t = open(EMPTY);
    t.finger(1).down(0.5, 1.5).to(7.5, 1.5).up();
    expect(t.data('undo')).toBe('1');
    t.bar('undo').click();
    expect(t.laid()).toEqual([]);
    expect(last(t.saves)).toEqual([]);
    // Two taps are two steps.
    t.tap(0);
    t.tap(20);
    expect(t.data('undo')).toBe('2');
    t.bar('undo').click();
    expect(t.laid()).toEqual(['0 straight']);
  });

  it('squares that hold a piece are left as they are', () => {
    const t = open({ done: 2, table: [{ at: 10, kind: 'cottage', rot: 0 }, { at: 12, kind: 'chime', rot: 0 }] });
    t.finger(1).down(0.5, 1.5).to(7.5, 1.5).up();
    expect(t.cell(10).dataset.kind).toBe('cottage');
    expect(t.cell(12).dataset.kind).toBe('chime');
    expect(t.laid().filter((s) => s.endsWith('straight'))).toHaveLength(6);
  });

  it('landing on the end of a line and sliding on carries the line on', () => {
    const t = open(line(3));
    // The engine is at home (square 16), not on this line: square 10 is the line's loose end.
    t.finger(1).down(2.5, 1.5).to(5.5, 1.5).up();
    expect(t.laid()).toEqual([8, 9, 10, 11, 12, 13].map((at) => `${at} straight`));
    expect(ride(t.saves)).toBe(6);
  });

  it('a slide with the Rubber lifts each piece it passes', () => {
    const t = open(line(8));
    t.rack('rubber').click();
    t.finger(1).down(1.5, 1.5).to(5.5, 1.5).up();
    expect(t.laid()).toEqual(['8 straight', '14 straight', '15 straight']);
    // One Undo step brings the five back.
    t.bar('undo').click();
    expect(t.laid()).toHaveLength(8);
  });

  it('the Rubber lifts only the squares her finger came into: not one it cut past, nor one it passed while off the mat', () => {
    // Rows 1 and 2 are full of track.
    const full: TrainSave = { done: 2, table: Array.from({ length: 16 }, (_, at) => ({ at, kind: 'straight' as const, rot: 0 })) };
    const t = open(full);
    t.rack('rubber').click();
    // Down on row 1's first square, up and off the mat, along above it, and back in on the seventh square.
    t.finger(1).down(0.5, 0.5).to(0.5, -0.5).to(6.5, -0.5).to(6.5, 0.5).up();
    expect(t.laid()).not.toContain('0 straight');
    expect(t.laid()).not.toContain('6 straight');
    expect(t.laid()).toHaveLength(14);
    // A corner cut straight across lifts the two squares her finger was in, not the one between.
    t.finger(2).down(1.5, 0.5).to(2.5, 1.5).up();
    expect(t.laid()).not.toContain('1 straight');
    expect(t.laid()).not.toContain('10 straight');
    expect(t.laid()).toHaveLength(12);
    // Each slide is one Undo step.
    t.bar('undo').click();
    expect(t.laid()).toHaveLength(14);
    t.bar('undo').click();
    expect(t.laid()).toHaveLength(16);
  });

  it('a slide with a piece that is not Track, or with Turn, lays and turns nothing on the way', () => {
    const t = open(EMPTY);
    t.rack('bridge').click();
    t.finger(1).down(0.5, 0.5).to(4.5, 0.5).up();
    expect(t.laid()).toEqual(['0 bridge']);
  });

  // The first of the two cases the story left open.
  it('a long line that sags 40 px off its row stays on its row', () => {
    const t = open(EMPTY);
    // She lands low in the square (0.7 down) and drifts 40 px lower over seven squares: 10 px inside the row below.
    t.finger(1).down(0.5, 1.7).to(7.5, 2.1).up();
    expect(t.laid()).toEqual([8, 9, 10, 11, 12, 13, 14, 15].map((at) => `${at} straight`));
    document.body.replaceChildren();
    // Half a square of sag, from the middle of the row to the very edge of the next and 30 px into it.
    const more = open(EMPTY);
    more.finger(1).down(0.5, 1.5).to(7.5, 2.3).up();
    expect(more.laid()).toEqual([8, 9, 10, 11, 12, 13, 14, 15].map((at) => `${at} straight`));
  });

  it(`a finger that means to turn does turn: ${ENTER_ACROSS} of a square into the next row is a turn`, () => {
    const t = open(EMPTY);
    t.finger(1).down(0.5, 1.5).to(3.5, 1.5).to(3.5, 2.5).up();
    expect(t.laid()).toEqual(['8 straight', '9 straight', '10 straight', '11 curve', '19 straight']);
  });

  // The second of the two cases the story left open.
  it('a rounded corner that clips less than a quarter of the corner square still lays the corner, joined', () => {
    const t = open(EMPTY);
    // Along row 1, then round and down column 4, cutting the corner: the finger is never a quarter
    // of a square inside the corner square (row 1, column 4), it only clips its lower left corner.
    t.finger(1).down(0.5, 0.5).to(2.6, 0.5).to(3.1, 0.9).to(3.5, 1.4).to(3.5, 3.5).up();
    expect(t.laid()).toEqual(['0 straight', '1 straight', '2 straight', '3 curve', '11 straight', '19 straight', '27 straight']);
    expect(ride(t.saves)).toBe(7);
  });

  it('a corner cut straight across, from one square to the one diagonally next, is joined by the square between', () => {
    const t = open(EMPTY);
    t.finger(1).down(1.5, 1.5).to(2.5, 2.5).up();
    // The rules fill in the square beside the first, along its row (walkable() in trainPress.ts).
    expect(t.laid()).toEqual(['9 straight', '10 curve', '18 straight']);
    expect(ride(t.saves)).toBe(3);
  });

  it('off the mat by more than a quarter of a square, nothing is entered until the finger comes back', () => {
    const t = open(EMPTY);
    const f = t.finger(1).down(0.5, 0.5).to(2.5, 0.5).to(2.5, -0.5).to(6.5, -0.5);
    expect(t.laid()).toEqual(['0 straight', '1 straight', '2 straight']);
    f.to(6.5, 0.5).up();
    expect(t.laid()).toContain('6 straight');
    expect(ride(t.saves)).toBe(7);
  });
});

describe('the rack', () => {
  it('a tap picks an item and the ring moves to it; her hand changes only when she picks', () => {
    const t = open(EMPTY);
    t.rack('bridge').click();
    expect(names(t.all('.train-rack button[aria-pressed="true"]'))).toEqual(['Bridge']);
    expect(t.data('tool')).toBe('bridge');
    t.tap(3);
    t.tap(5);
    t.bar('friends').click();
    t.bar('undo').click();
    t.bar('new').click();
    t.bar('go').click();
    expect(t.data('tool')).toBe('bridge');
    // Not after a visit to the cards either.
    t.go('railway');
    expect(t.data('tool')).toBe('bridge');
  });

  it('the item already in her hand says so and changes nothing', () => {
    const t = open(EMPTY);
    t.rack('track').click();
    expect(t.rack('track').classList.contains('pressed')).toBe(true);
    expect(t.tones).toEqual([TABLE_TONES.tick]);
    expect(t.data('tool')).toBe('track');
  });

  it('each piece lays its own kind', () => {
    const t = open(EMPTY);
    t.lay('switch', 0);
    t.lay('bridge', 2);
    t.lay('tunnel', 4);
    t.lay('chime', 6);
    t.lay('cottage', 20);
    t.lay('track', 22);
    expect(t.laid()).toEqual(['0 switch', '2 bridge', '4 tunnel', '6 chime', '20 cottage', '22 straight']);
  });

  it('a piece dragged from the rack is laid only when it is let go inside a square, and her hand stays as it was', () => {
    const t = open(EMPTY);
    const from = { clientX: 900, clientY: 300 };
    const drag = (item: string, to: { clientX: number; clientY: number }) => {
      t.fire(t.rack(item), 'pointerdown', 1, from);
      t.fire(t.rack(item), 'pointermove', 1, to);
      t.fire(t.rack(item), 'pointerup', 1, to);
    };
    // The page lays nothing out, so the squares have no place: the square under the lift is given to the screen directly.
    const boxes = (at: number) => t.cells().forEach((c, i) => (c.getBoundingClientRect = () => (i === at ? new DOMRect(100, 100, 100, 100) : new DOMRect(-500, -500, 100, 100))));
    boxes(12);
    drag('bridge', { clientX: 150, clientY: 150 });
    expect(t.laid()).toEqual(['12 bridge']);
    expect(t.data('tool')).toBe('track');
    // Let go a pixel outside the square: nothing is laid.
    drag('tunnel', { clientX: 201, clientY: 150 });
    expect(t.laid()).toEqual(['12 bridge']);
    // The tools are not dragged: Turn let go over a piece turns nothing and is not picked.
    t.rack('turn').getBoundingClientRect = () => new DOMRect(856, 256, 88, 88);
    drag('turn', { clientX: 150, clientY: 150 });
    expect(t.cell(12).dataset.rot).toBe('0');
    expect(t.data('tool')).toBe('track');
  });

  it('Turn or the Rubber on an empty square: the tool blinks at her finger and the Track item hops', () => {
    vi.useFakeTimers();
    const t = open(EMPTY);
    for (const tool of ['turn', 'rubber']) {
      vi.advanceTimersByTime(1000);
      expect(t.rack('track').classList.contains('hop')).toBe(false);
      t.rack(tool).click();
      const tones = t.tones.length;
      t.tap(5);
      expect(t.cell(5).classList.contains('fx-blink-' + tool)).toBe(true);
      expect(t.rack('track').classList.contains('hop')).toBe(true);
      expect(t.tones).toHaveLength(tones + 1);
      expect(t.laid()).toEqual([]);
      expect(t.saves).toEqual([]);
    }
    expect(t.said).toEqual(['train.free']);
  });

  it('Turn turns a piece a quarter, and the Rubber lifts one piece', () => {
    const t = open({ done: 2, table: [{ at: 3, kind: 'bridge', rot: 0 }, { at: 30, kind: 'tunnel', rot: 0 }] });
    t.lay('turn', 3);
    expect(t.cell(3).dataset.rot).toBe('1');
    t.lay('rubber', 3);
    expect(t.laid()).toEqual(['30 tunnel']);
  });
});

describe('Undo and New table', () => {
  it('Undo takes back the last thing she did, step by step, and says no when there is nothing', () => {
    const t = open(EMPTY);
    t.bar('undo').click();
    expect(t.bar('undo').classList.contains('no')).toBe(true);
    t.tap(0);
    t.lay('chime', 20);
    t.lay('turn', 20);
    t.bar('undo').click();
    expect(t.cell(20).dataset.rot).toBe('0');
    t.bar('undo').click();
    expect(t.laid()).toEqual(['0 straight']);
    t.bar('undo').click();
    expect(t.laid()).toEqual([]);
    expect(t.said).toEqual(['train.free']);
  });

  it('New table sweeps every piece off with the broom sound, sends the engine home, and Undo brings the table back', () => {
    vi.useFakeTimers();
    const t = open(line(8), { calm: false });
    t.quiet();
    t.bar('go').click();
    expect(t.data('train')).toBe('running');
    t.bar('new').click();
    expect(t.tones.at(-1)).toBe(TABLE_TONES.broom);
    expect(t.laid()).toEqual([]);
    // The pieces slide off the side of the mat for a moment (drawn on the canvas; the class says so).
    expect(t.track.classList.contains('sweeping')).toBe(true);
    vi.advanceTimersByTime(500);
    expect(t.track.classList.contains('sweeping')).toBe(false);
    expect(last(t.saves)).toEqual([]);
    expect(t.data('train')).toBe('standing');
    expect(t.data('train-at')).toBe('16');
    t.bar('undo').click();
    expect(t.laid()).toHaveLength(8);
    expect(last(t.saves)).toEqual(line(8).table);
    // No sentence for either: only the opening line and the first GO's "Toot toot!" were said.
    expect(t.said).toEqual(['train.free', 'train.whistle']);
  });
});

describe('the train', () => {
  it('GO runs the train along the track as a plain slide, one square each step, and it stands where the ride ends', () => {
    vi.useFakeTimers();
    const t = open(line(8), { calm: false });
    t.quiet();
    t.bar('go').click();
    expect(t.data('train')).toBe('running');
    expect(t.data('ride-path')).toBe('8 9 10 11 12 13 14 15');
    vi.advanceTimersByTime(8 * STEP_MS - 1);
    expect(t.data('train')).toBe('running');
    vi.advanceTimersByTime(1);
    expect(t.data('train')).toBe('standing');
    expect(t.data('train-at')).toBe('15');
    expect(t.cell(15).ariaLabel).toBe('row 2, column 8: the engine, on track, left to right');
  });

  it('in Calm Mode the train jumps: it is at the end at once, with a ring where it stands', () => {
    vi.useFakeTimers();
    const t = open(line(8));
    t.bar('go').click();
    vi.advanceTimersByTime(0);
    expect(t.data('train')).toBe('standing');
    expect(t.data('train-at')).toBe('15');
    expect(t.cell(15).classList.contains('fx-ring')).toBe(true);
    expect(t.moves).toEqual([]);
  });

  it('GO pressed while the train runs stops it', () => {
    vi.useFakeTimers();
    const t = open(line(8), { calm: false });
    t.bar('go').click();
    vi.advanceTimersByTime(STEP_MS);
    t.bar('go').click();
    expect(t.data('train')).toBe('standing');
    vi.advanceTimersByTime(8 * STEP_MS);
    expect(t.data('train')).toBe('standing');
  });

  it('a press on the engine is a press on GO', () => {
    vi.useFakeTimers();
    const t = open(line(8), { calm: false });
    t.bar('go').click();
    vi.advanceTimersByTime(8 * STEP_MS);
    expect(t.data('train-at')).toBe('15');
    t.tap(15);
    expect(t.data('train')).toBe('running');
    expect(t.laid()).toHaveLength(8);
  });

  it('GO with no track to run on says no: GO shakes, the Track item hops, the home mark shows a ring', () => {
    const t = open(EMPTY, { calm: false });
    t.bar('go').click();
    expect(t.bar('go').classList.contains('no')).toBe(true);
    expect(t.rack('track').classList.contains('hop')).toBe(true);
    expect(t.cell(16).classList.contains('fx-ring')).toBe(true);
    expect(t.tones).toEqual([TABLE_TONES.oops]);
    // A sound, not a sentence: "lay some track first" is no longer said.
    expect(t.said).toEqual(['train.free']);
    expect(t.data('train')).toBe('standing');
  });

  it('GO finds a train to run when loose pieces can click together', () => {
    const t = open({ done: 2, table: [{ at: 8, kind: 'straight', rot: 1 }, { at: 9, kind: 'straight', rot: 1 }] });
    t.bar('go').click();
    expect(t.data('ride-path')).toBe('8 9');
    expect(last(t.saves)).toEqual([{ at: 8, kind: 'straight', rot: 0 }, { at: 9, kind: 'straight', rot: 0 }]);
  });

  it('the engine goes home when its square loses its track', () => {
    vi.useFakeTimers();
    const t = open(EMPTY);
    t.finger(1).down(0.5, 1.5).to(7.5, 1.5).up();
    t.bar('go').click();
    vi.advanceTimersByTime(0);
    expect(t.data('train-at')).toBe('15');
    // The Rubber cannot take the square from under it: a press on the engine is GO, whatever is in her hand.
    t.lay('rubber', 15);
    vi.advanceTimersByTime(0);
    expect(t.laid()).toHaveLength(8);
    // Undo takes the line back, and the engine with nothing under it is on its home mark again.
    t.bar('undo').click();
    expect(t.laid()).toEqual([]);
    expect(t.data('train-at')).toBe('16');
  });

  it('a piece lifted from under the end of the ride while the train is on its way: the engine does not stand on bare grass', () => {
    vi.useFakeTimers();
    const t = open(line(8), { calm: false });
    t.quiet();
    t.bar('go').click();
    vi.advanceTimersByTime(2 * STEP_MS);
    t.lay('rubber', 15);
    expect(t.laid()).not.toContain('15 straight');
    vi.advanceTimersByTime(8 * STEP_MS);
    expect(t.data('train')).toBe('standing');
    expect(t.data('train-at')).toBe('16');
    expect(t.cell(15).ariaLabel).toBe('row 2, column 8: empty');
    expect(t.cell(16).ariaLabel).toBe('row 3, column 1: the engine, on its home mark');
    // The same when GO stops it on a square that was lifted from under it.
    t.rack('track').click();
    t.tap(15);
    t.bar('go').click();
    vi.advanceTimersByTime(3 * STEP_MS + 10);
    const under = Number(t.data('ride-path')!.split(' ')[3]);
    expect(t.data('train')).toBe('running');
    t.bar('go').click();
    expect(t.data('train')).toBe('standing');
    expect(t.laid()).toContain(`${under} straight`);
    expect(t.data('train-at')).toBe(String(under));
  });

  it('Friends puts a friend aboard each time, then lets them all off', () => {
    vi.useFakeTimers();
    const t = open(line(3));
    t.quiet();
    for (let n = 1; n <= MAX_FRIENDS; n++) {
      t.bar('friends').click();
      t.quiet();
      expect(t.data('riders')).toBe(String(n));
    }
    t.bar('friends').click();
    expect(t.data('riders')).toBe('0');
    expect(t.tones.at(-1)).toBe(TABLE_TONES.out);
  });

  it('Whistle toots and says nothing', () => {
    vi.useFakeTimers();
    const t = open(EMPTY);
    t.bar('whistle').click();
    vi.advanceTimersByTime(500);
    t.bar('whistle').click();
    expect(t.tones).toEqual([TABLE_TONES.toot, TABLE_TONES.toot]);
    expect(t.said).toEqual(['train.free']);
  });
});

describe('a sound, not a sentence', () => {
  it('laying, lifting, turning, flipping, undoing and sweeping never speak, and each has its sound', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [{ at: 0, kind: 'switch', rot: 0, to: 0 }] });
    t.quiet();
    const step = (act: () => void, tone: unknown) => {
      const n = t.tones.length;
      // Far enough apart that no sound is held back as a repeat.
      vi.advanceTimersByTime(200);
      act();
      expect(t.tones.slice(n)).toEqual([tone]);
    };
    step(() => t.tap(20), TABLE_TONES.lay);
    step(() => t.tap(0), TABLE_TONES.flip);
    step(() => t.lay('turn', 20), TABLE_TONES.turn);
    step(() => t.lay('rubber', 20), TABLE_TONES.lift);
    step(() => t.bar('undo').click(), TABLE_TONES.undo);
    step(() => t.bar('new').click(), TABLE_TONES.broom);
    expect(t.said).toEqual(['train.free']);
  });

  it('the sounds of laying and the rest are made by code: none is one of the game\'s recorded tones', () => {
    const own = [TABLE_TONES.lay, TABLE_TONES.lift, TABLE_TONES.turn, TABLE_TONES.flip, TABLE_TONES.tick, TABLE_TONES.broom];
    const shared = new Set<unknown>(Object.values(Tones));
    for (const tone of own) {
      expect(shared.has(tone)).toBe(false);
      expect(Array.isArray(tone) && tone.length > 0).toBe(true);
    }
    expect(new Set(own).size).toBe(own.length);
  });

  it('many pieces laid in one moment do not stack their sounds: at most four at once', () => {
    vi.useFakeTimers();
    const t = open(EMPTY);
    for (let at = 0; at < 8; at++) t.finger(at + 1).down(at + 0.5, 0.5);
    expect(t.laid()).toHaveLength(8);
    expect(t.tones.length).toBeGreaterThan(0);
    expect(t.tones.length).toBeLessThanOrEqual(4);
  });

  it('the first GO of a visit says "Toot toot!", every later GO only toots; the friend\'s line is said once', () => {
    vi.useFakeTimers();
    const t = open(RING);
    t.quiet();
    const count = (id: string) => t.said.filter((s) => s === 'train.' + id).length;
    for (let n = 0; n < 4; n++) {
      t.bar('go').click();
      t.quiet();
    }
    expect(count('whistle')).toBe(1);
    for (let n = 0; n < 3; n++) {
      t.bar('friends').click();
      t.quiet();
    }
    expect(count('rider')).toBe(1);
    // The lines of flipping, lifting, sweeping, an empty table and Help are never said.
    expect(t.said.filter((s) => /train\.(flip|lift|clear|empty|help)$/.test(s))).toEqual([]);
  });

  it('a ride that ends at a loose end says so once, and never over the line being spoken', () => {
    vi.useFakeTimers();
    const t = open(line(2));
    t.quiet();
    t.bar('go').click();
    // Calm Mode: the ride is over at once, and the whistle line is still being said.
    vi.advanceTimersByTime(100);
    expect(t.said.at(-1)).toBe('train.whistle');
    t.quiet();
    expect(t.said.slice(-2)).toEqual(['train.whistle', 'train.stuck']);
    t.quiet();
    t.tap(8);
    t.quiet();
    expect(t.said.filter((s) => s === 'train.stuck')).toHaveLength(1);
  });

  it('Say again says the free-play line once more', () => {
    vi.useFakeTimers();
    const t = open(EMPTY);
    t.quiet();
    t.bar('say').click();
    expect(t.said).toEqual(['train.free', 'train.free']);
  });
});

describe('the cards', () => {
  it('the Cards button has a dot until the tray has been opened once', () => {
    const t = open();
    const dot = t.bar('cards').querySelector<HTMLElement>('.dot')!;
    expect(dot.hidden).toBe(false);
    t.bar('cards').click();
    expect(dot.hidden).toBe(true);
    t.bar('cards').click();
    expect(dot.hidden).toBe(true);
    // A child who has finished both lessons has seen what is behind it.
    document.body.replaceChildren();
    expect(open(EMPTY).bar('cards').querySelector<HTMLElement>('.dot')!.hidden).toBe(true);
  });

  it('the tray holds My railway, Lesson 1 and Lesson 2, with a ring on the one she is on', () => {
    const t = open();
    expect(t.dialog.querySelector<HTMLElement>('.train-cards')!.hidden).toBe(true);
    t.bar('cards').click();
    expect(t.dialog.querySelector<HTMLElement>('.train-cards')!.hidden).toBe(false);
    expect(names(t.all('.train-cards .card'))).toEqual(['My railway', 'Lesson 1', 'Lesson 2']);
    expect(names(t.all('.train-cards .card[aria-current="true"]'))).toEqual(['My railway']);
    // Cards again closes it and nothing has changed.
    t.bar('cards').click();
    expect(t.dialog.querySelector<HTMLElement>('.train-cards')!.hidden).toBe(true);
    expect(t.data('mode')).toBe('free');
    expect(t.said).toEqual(['train.free']);
  });

  it('while the tray is open the table and the rack take no press, and the bar keeps Back and Cards', () => {
    const t = open(EMPTY);
    t.bar('cards').click();
    expect(t.track.inert).toBe(true);
    expect(t.dialog.querySelector<HTMLElement>('.train-rack')!.inert).toBe(true);
    t.finger(1).down(2.5, 1.5).up();
    t.tap(3);
    t.rack('bridge').click();
    expect(t.laid()).toEqual([]);
    expect(t.data('tool')).toBe('track');
    const off = t.all('.train-bar button').filter((b) => b.ariaDisabled === 'true');
    expect(names(off)).toEqual(['Say again', 'Friends', 'Whistle', 'Undo', 'New table', 'GO']);
    const tones = t.tones.length;
    off.forEach((b) => b.click());
    expect(t.tones).toHaveLength(tones);
    expect(t.said).toEqual(['train.free']);
    t.bar('cards').click();
    expect(t.all('.train-bar button').filter((b) => b.ariaDisabled === 'true')).toEqual([]);
    expect(t.track.inert).toBe(false);
  });

  it('a finger still down on the table when the tray opens is let go: its line is closed and it draws nothing more', () => {
    const t = open(EMPTY);
    const f = t.finger(1).down(0.5, 1.5).to(2.5, 1.5);
    expect(t.laid()).toEqual(['8 straight', '9 straight', '10 straight']);
    expect(t.data('undo')).toBe('1');
    t.bar('cards').click();
    f.to(5.5, 1.5);
    t.bar('cards').click();
    // The tray is shut again and the finger is still down: it is not a finger of the table any more.
    f.to(7.5, 1.5).up();
    expect(t.laid()).toEqual(['8 straight', '9 straight', '10 straight']);
    // Its line was closed when the tray opened: the next press is a step of its own.
    t.tap(30);
    expect(t.data('undo')).toBe('2');
    t.bar('undo').click();
    expect(t.laid()).toEqual(['8 straight', '9 straight', '10 straight']);
  });

  it('a card picked with a key leaves the focus on the Cards button, not on a card that is hidden', () => {
    const t = open(EMPTY);
    t.bar('cards').focus();
    t.bar('cards').click();
    t.card('lesson-1').focus();
    t.card('lesson-1').click();
    expect(t.data('mode')).toBe('lesson');
    expect(document.activeElement).toBe(t.bar('cards'));
  });

  it('Lesson 2 is locked until Lesson 1 is done: its card says no', () => {
    const t = open();
    t.bar('cards').click();
    expect(t.card('lesson-2').ariaDisabled).toBe('true');
    t.card('lesson-2').click();
    expect(t.card('lesson-2').classList.contains('no')).toBe(true);
    expect(t.data('mode')).toBe('free');
    expect(t.dialog.querySelector<HTMLElement>('.train-cards')!.hidden).toBe(false);
    document.body.replaceChildren();
    const one = open({ done: 1, table: [] });
    one.bar('cards').click();
    expect(one.card('lesson-2').ariaDisabled).toBeNull();
    one.card('lesson-2').click();
    expect(one.data('mode')).toBe('lesson');
    expect(one.data('level')).toBe('2');
    expect(one.said.at(-1)).toBe('train.cabin');
  });
});

describe('the lessons, by today\'s rules', () => {
  it('Lesson 1: its mat, its rack, its bar, the engine at its first stop and nothing in her hand', () => {
    const t = open();
    t.go('lesson-1');
    expect(t.said).toEqual(['train.free', 'train.straight']);
    expect(t.cells()).toHaveLength(24);
    expect(names(t.all('.train-rack button'))).toEqual(['Straight', 'Curve', 'Bridge', 'Tunnel']);
    expect(names(t.all('.train-bar button').filter((b) => !b.hidden))).toEqual(['Back', 'Say again', 'Cards', 'Whistle', 'GO']);
    // The engine stands on the loop's first straight, its wagon behind it.
    expect(t.data('train-at')).toBe('1');
    expect(t.cell(1).ariaLabel).toBe('row 1, column 2: the engine, on track, left to right');
    expect(t.all('.train-rack button[aria-pressed="true"]')).toEqual([]);
    expect(t.data('tool')).toBe('');
    // The gap and the piece for it are the two things that glow.
    expect(t.cells().filter((c) => c.classList.contains('asked'))).toEqual([t.cell(2)]);
    expect(names(t.all('.train-rack button.asked'))).toEqual(['Straight']);
    expect(t.cell(2).ariaLabel).toBe('row 1, column 3: empty, the gap to fill');
  });

  it('teaches the loop step by step, then the three stops, then goes back to her railway and keeps it', () => {
    vi.useFakeTimers();
    const t = open();
    t.go('lesson-1');
    // The wrong piece on the gap: nothing is laid, her hand is emptied and the cue is said again.
    t.lay('curve', 2);
    expect(t.laid()).not.toContain('2 curve');
    expect(t.said.at(-1)).toBe('train.straight');
    expect(t.data('tool')).toBe('');
    t.lay('straight', 2);
    expect(t.data('step')).toBe('1');
    t.lay('curve', 5);
    t.lay('bridge', 15);
    // A press on the glowing gap with nothing in hand lays the piece the lesson asks for, as today.
    t.tap(6);
    expect(t.said.slice(2)).toEqual(['train.straight', 'train.curve', 'train.bridge', 'train.tunnel', 'train.loop']);
    expect(t.data('busy')).toBe('cheer');
    t.cheer();
    expect(t.saves.at(-1)?.done).toBe(1);
    expect(t.data('level')).toBe('2');
    expect(t.said.at(-1)).toBe('train.cabin');
    // Lesson 2: the engine stands at the Bakery.
    expect(t.data('train-at')).toBe('6');
    expect(names(t.all('.train-rack button'))).toEqual(['Straight', 'Curve']);
    t.lay('straight', 7);
    t.lay('straight', 8);
    expect(t.said.at(-1)).toBe('train.switch');
    // The switch step: the switch glows, no rack piece does.
    expect(t.cell(10).classList.contains('asked')).toBe(true);
    expect(t.all('.train-rack button.asked')).toEqual([]);
    t.tap(10);
    t.lay('curve', 4);
    expect(t.said.slice(-2)).toEqual(['train.shore', 'train.route']);
    t.cheer();
    expect(t.saves.at(-1)?.done).toBe(2);
    expect(t.data('mode')).toBe('free');
    expect(t.said.at(-1)).toBe('train.free');
    expect(t.cells()).toHaveLength(40);
    expect(t.rack('track').ariaPressed).toBe('true');
    // Her railway is as she left it, and saved in the same form.
    t.tap(0);
    expect(t.saves.at(-1)).toEqual({ done: 2, table: [{ at: 0, kind: 'straight', rot: 0 }] });
  });

  it('a press that is not on the gap lays nothing, says nothing and keeps her hand', () => {
    vi.useFakeTimers();
    const t = open();
    t.go('lesson-1');
    t.quiet();
    t.rack('straight').click();
    const before = t.laid();
    for (const at of [0, 3, 9, 14, 20]) t.tap(at);
    t.finger(1).down(3.5, 2.5).to(5.5, 2.5).up();
    expect(t.laid()).toEqual(before);
    expect(t.said).toEqual(['train.free', 'train.straight']);
    expect(t.data('tool')).toBe('straight');
    expect(t.data('step')).toBe('0');
    expect(t.saves).toEqual([]);
  });

  it('a piece dragged from the lesson\'s rack onto the gap is laid', () => {
    const t = open();
    t.go('lesson-1');
    t.cells().forEach((c, i) => (c.getBoundingClientRect = () => (i === 2 ? new DOMRect(100, 100, 100, 100) : new DOMRect(-500, -500, 100, 100))));
    const item = t.rack('straight');
    t.fire(item, 'pointerdown', 1, { clientX: 900, clientY: 300 });
    t.fire(item, 'pointermove', 1, { clientX: 150, clientY: 150 });
    t.fire(item, 'pointerup', 1, { clientX: 150, clientY: 150 });
    expect(t.data('step')).toBe('1');
    expect(t.cell(2).dataset.kind).toBe('straight');
  });

  it('a half-done lesson is kept for the visit, and a finished one starts afresh', () => {
    vi.useFakeTimers();
    const t = open();
    t.go('lesson-1');
    t.lay('straight', 2);
    t.lay('curve', 5);
    t.go('railway');
    expect(t.data('mode')).toBe('free');
    t.go('lesson-1');
    expect(t.data('step')).toBe('2');
    expect(t.said.at(-1)).toBe('train.bridge');
    t.lay('bridge', 15);
    t.lay('tunnel', 6);
    t.cheer();
    t.go('lesson-1');
    expect(t.data('step')).toBe('0');
  });

  it('the card she is on closes the tray and says its instruction again', () => {
    const t = open();
    t.go('lesson-1');
    t.go('lesson-1');
    expect(t.said).toEqual(['train.free', 'train.straight', 'train.straight']);
    expect(t.data('step')).toBe('0');
  });

  it('Say again says the step\'s cue; with motion on, the right piece is shown going to its gap and is not laid', () => {
    const t = open(undefined, { calm: false });
    t.go('lesson-1');
    const moved = t.moves.length;
    t.bar('say').click();
    expect(t.said.at(-1)).toBe('train.straight');
    expect(t.moves.slice(moved)).toContain(t.rack('straight'));
    expect(t.cell(2).dataset.kind).toBe('');
    expect(t.data('step')).toBe('0');
  });

  it('GO in a lesson runs the train along what is laid', () => {
    const t = open();
    t.go('lesson-1');
    expect(t.data('ride-path')).toBeNull();
    t.bar('go').click();
    expect(t.data('ride-path')).not.toBeNull();
    expect(t.data('step')).toBe('0');
  });

  it('closing in the wait after a lesson still counts the lesson', () => {
    vi.useFakeTimers();
    const t = open();
    t.go('lesson-1');
    [2, 5, 15, 6].forEach(t.tap);
    expect(t.said.at(-1)).toBe('train.loop');
    t.bar('back').click();
    expect(t.saves.at(-1)?.done).toBe(1);
    expect(t.resume).toHaveBeenCalledOnce();
  });
});

describe('the wait after a lesson, as today', () => {
  const finished = (opts?: Opts) => {
    const t = open(undefined, opts);
    t.go('lesson-1');
    [2, 5, 15, 6].forEach(t.tap);
    return t;
  };

  it('lasts until the celebration line has ended, however long it is, and three seconds at least', () => {
    vi.useFakeTimers();
    const t = finished();
    vi.advanceTimersByTime(7000);
    expect(t.data('level')).toBe('1');
    t.quiet();
    expect(t.data('level')).toBe('2');
    document.body.replaceChildren();
    const early = finished();
    early.quiet();
    vi.advanceTimersByTime(2900);
    expect(early.data('level')).toBe('1');
    vi.advanceTimersByTime(100);
    expect(early.data('level')).toBe('2');
  });

  it('a line whose end is never reported still lets the game go on, after ten seconds', () => {
    vi.useFakeTimers();
    const t = finished();
    vi.advanceTimersByTime(9999);
    expect(t.data('level')).toBe('1');
    vi.advanceTimersByTime(1);
    expect(t.data('level')).toBe('2');
  });

  it('no press in the wait starts another line or lays a piece', () => {
    vi.useFakeTimers();
    const t = finished();
    const said = t.said.length;
    t.tap(9);
    t.bar('say').click();
    t.bar('go').click();
    t.bar('cards').click();
    expect(t.said).toHaveLength(said);
    expect(t.data('tray')).toBe('');
  });

  it('with motion on, the ride and the line are both waited for', () => {
    vi.useFakeTimers();
    const t = finished({ calm: false });
    expect(t.data('train')).toBe('running');
    t.quiet();
    vi.advanceTimersByTime(3000);
    // The loop is 12 squares: its ride is longer than the three seconds.
    expect(t.data('level')).toBe('1');
    vi.advanceTimersByTime(12 * STEP_MS);
    expect(t.data('level')).toBe('2');
  });
});

describe('captions inside the dialog', () => {
  it('the strip shows the words of the line being said when captions are on, and takes no press', () => {
    vi.useFakeTimers();
    const t = open(EMPTY, { captions: true });
    const strip = t.dialog.querySelector<HTMLElement>('.train-caption')!;
    expect(strip.hidden).toBe(false);
    expect(strip.textContent).toBe('the words of train.free');
    expect(strip.querySelector('button')).toBeNull();
    expect(strip.ariaHidden).toBe('true');
    // It is inside the dialog, in the table's own part of the screen.
    expect(t.dialog.querySelector('.train-floor')!.contains(strip)).toBe(true);
    t.quiet();
    vi.advanceTimersByTime(10_000);
    expect(strip.hidden).toBe(true);
  });

  it('the strip stays away when captions are off', () => {
    const t = open(EMPTY);
    const strip = t.dialog.querySelector<HTMLElement>('.train-caption')!;
    expect(strip.hidden).toBe(true);
    t.bar('say').click();
    expect(strip.hidden).toBe(true);
  });
});

describe('Calm Mode', () => {
  it('nothing bounces, shakes, hops, spins or slides: every answer is a ring or a mark that shows and goes', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [...line(8).table, { at: 30, kind: 'cottage', rot: 0 }] });
    t.tap(0);
    t.tap(30);
    t.lay('turn', 5);
    t.lay('turn', 30);
    t.lay('rubber', 5);
    t.rack('rubber').click();
    t.bar('undo').click();
    t.bar('friends').click();
    t.bar('go').click();
    t.bar('new').click();
    t.bar('go').click();
    t.go('lesson-1');
    t.lay('curve', 2);
    t.bar('say').click();
    [2, 5, 15, 6].forEach(t.tap);
    expect(t.moves).toEqual([]);
    expect(t.dialog.classList.contains('calm')).toBe(true);
  });

  it('a wobble is a ring that shows and goes', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [{ at: 30, kind: 'tunnel', rot: 0 }] });
    t.tap(30);
    expect(t.cell(30).classList.contains('fx-wobble')).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(t.cell(30).className).toBe('cell');
  });

  it('a press made again while its ring still shows is seen: the ring is drawn a second time', () => {
    vi.useFakeTimers();
    const t = open({ done: 2, table: [{ at: 30, kind: 'tunnel', rot: 0 }] });
    t.tap(30);
    const once = t.cell(30).className;
    vi.advanceTimersByTime(100);
    t.tap(30);
    expect(t.cell(30).className).not.toBe(once);
    t.bar('whistle').click();
    const first = t.bar('whistle').className;
    t.bar('whistle').click();
    expect(t.bar('whistle').className).not.toBe(first);
  });

  it('with motion on the same presses do move', () => {
    const t = open(EMPTY, { calm: false });
    t.bar('go').click();
    expect(t.moves).toContain(t.bar('go'));
    expect(t.moves).toContain(t.rack('track'));
  });
});

describe('the size table', () => {
  const at = (w: number, h: number, lesson = false) => lookLayout(w, h, { hand: 'right', cols: lesson ? 6 : 8, rows: lesson ? 4 : 5, lesson: lesson ? ['straight', 'curve'] : undefined });

  it('squares are 120, 100 and 92 at the three tablet sizes, with buttons of 88 and a GO of 120 by 88', () => {
    expect([at(1180, 820).square, at(1024, 768).square, at(960, 600).square]).toEqual([120, 100, 92]);
    for (const L of [at(1180, 820), at(1024, 768), at(960, 600)]) {
      expect(L.unit).toBe(88);
      for (const { id, box } of L.buttons) expect([box.w, box.h]).toEqual(id === 'go' ? [120, 88] : [88, 88]);
      for (const { box } of L.items) expect([box.w, box.h]).toEqual([88, 88]);
    }
  });

  it('the small form (under 600 high or 920 wide) has squares of 60 at 844 by 390', () => {
    expect(at(844, 390).square).toBe(60);
    expect(at(844, 390).unit).toBeLessThan(88);
    expect(at(919, 800).unit).toBeLessThan(88);
    expect(at(1000, 599).unit).toBeLessThan(88);
  });

  it('in a window too low for four rows of 56 px buttons they are smaller, and the whole rack is still on the screen', () => {
    expect(at(844, 390).unit).toBe(56);
    expect(at(700, 336).unit).toBe(56);
    for (const [w, h] of [[568, 320], [667, 375], [640, 300], [740, 360], [600, 280]] as const) {
      for (const hand of ['left', 'right'] as const) {
        for (const lesson of [false, true]) {
          const L = lookLayout(w, h, { hand, cols: lesson ? 6 : 8, rows: lesson ? 4 : 5, lesson: lesson ? ['straight', 'curve', 'bridge', 'tunnel'] : undefined });
          expect(L.unit, `${w}x${h}`).toBeGreaterThanOrEqual(40);
          expect(L.square, `${w}x${h}`).toBeGreaterThan(0);
          const boxes = [...L.buttons.map((b) => b.box), ...L.items.map((i) => i.box), L.grid];
          for (const [i, a] of boxes.entries()) {
            expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= w && a.y + a.h <= h, `${w}x${h} ${hand} ${lesson}: inside the window`).toBe(true);
            for (const b of boxes.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${w}x${h} ${hand} ${lesson}: no overlap`).toBe(true);
          }
        }
      }
    }
  });

  it('nothing overlaps and nothing reaches the bottom 12 px, at every size and for both hands', () => {
    for (const [w, h] of [[1180, 820], [1024, 768], [960, 600], [844, 390]] as const) {
      for (const hand of ['left', 'right'] as const) {
        for (const lesson of [false, true]) {
          const L = lookLayout(w, h, { hand, cols: lesson ? 6 : 8, rows: lesson ? 4 : 5, lesson: lesson ? ['straight', 'curve', 'bridge', 'tunnel'] : undefined });
          const boxes = [...L.buttons.map((b) => b.box), ...L.items.map((i) => i.box), L.grid];
          for (const [i, a] of boxes.entries()) {
            expect(a.x, `${w}x${h} ${hand}`).toBeGreaterThanOrEqual(12);
            expect(a.x + a.w, `${w}x${h} ${hand}`).toBeLessThanOrEqual(w - 12);
            expect(a.y + a.h, `${w}x${h} ${hand}`).toBeLessThanOrEqual(h - 12);
            for (const b of boxes.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${w}x${h} ${hand} ${lesson}`).toBe(true);
          }
        }
      }
    }
  });
});

describe('a lift the browser never sent', () => {
  const press = (el: Element, type: string, pointerId: number, isPrimary = true) =>
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId, button: 0, isPrimary }));

  it('does not leave a bar button dead: the next finger on Back closes the table', () => {
    const t = open(EMPTY);
    press(t.bar('back'), 'pointerdown', 4);
    press(t.bar('back'), 'pointerdown', 5);
    press(t.bar('back'), 'pointerup', 5);
    expect(t.resume).toHaveBeenCalledTimes(1);
  });

  it('does not leave a rack item dead: the next finger picks it', () => {
    const t = open(EMPTY);
    press(t.rack('bridge'), 'pointerdown', 4);
    press(t.rack('bridge'), 'pointerdown', 5);
    press(t.rack('bridge'), 'pointerup', 5);
    expect(t.data('tool')).toBe('bridge');
  });

  it('still counts a second finger beside the first as the same press', () => {
    const t = open(EMPTY);
    press(t.bar('friends'), 'pointerdown', 4);
    press(t.bar('friends'), 'pointerdown', 5, false);
    press(t.bar('friends'), 'pointerup', 5, false);
    press(t.bar('friends'), 'pointerup', 4);
    expect(t.data('riders')).toBe('1');
  });
});
