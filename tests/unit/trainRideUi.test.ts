import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_FRIENDS, SQUARES_PER_SECOND } from '../../src/core/lantern/trainRide';
import type { TrainSave } from '../../src/core/lantern/train';
import { Tones } from '../../src/core/sound';
import type { Services } from '../../src/services';
import { openTrainTable } from '../../src/ui/train';
import { lookLayout } from '../../src/ui/train/look';
import { TABLE_TONES, type TableSound } from '../../src/ui/train/sounds';
import { CALM_PLACE_MS, CARRY_MS } from '../../src/ui/train/train';

/*
 * The train on the table, as a child meets it (train table redo, story tt-06): where it stands, GO,
 * the ride, the friends, the sounds, Calm Mode and the closing of the table. The real dialog in a bare
 * page on a clock that moves only when told; the page's animation frames are on that clock too.
 * The rules of the ride have their own tests (tests/unit/trainRide.test.ts), the rest of the screen has
 * trainUi.test.ts, and what needs a real browser is in tests/e2e/train-ride.spec.ts.
 */
interface Opts { calm?: boolean; reduce?: boolean }

function open(save: TrainSave = { done: 2, table: [] }, { calm = false, reduce = false }: Opts = {}) {
  vi.useFakeTimers();
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia = (() => ({ matches: reduce })) as unknown as typeof window.matchMedia;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });
  (HTMLElement.prototype as unknown as { animate: unknown }).animate = () => ({ cancel() {} });
  interface Said { id: string; text: string }
  const said: string[] = [];
  const heard: { sound: TableSound | '?'; at: number }[] = [];
  const speakers = new Set<(line: Said, speaking: boolean) => void>();
  let current: Said | null = null;
  const quiet = () => {
    const line = current;
    current = null;
    if (line) speakers.forEach((fn) => fn(line, false));
    vi.advanceTimersByTime(0);
  };
  const names = new Map<unknown, TableSound>(Object.entries(TABLE_TONES).map(([name, tone]) => [tone, name as TableSound]));
  let kept = save;
  const svc = {
    progress: { child: { calm }, get train() { return kept; }, setTrain: (s: TrainSave) => (kept = s) },
    lines: {
      say(id: string) {
        quiet();
        current = { id, text: id };
        said.push(id);
        return true;
      },
      get speaking() { return current; },
      onSpeak(fn: (line: Said, speaking: boolean) => void) { speakers.add(fn); return () => speakers.delete(fn); },
      onCaption: () => () => {},
      stop: quiet,
    },
    sound: { muted: false, play: (t: unknown) => { heard.push({ sound: names.get(t) ?? '?', at: Date.now() }); return true; } },
  } as unknown as Services;
  openTrainTable(svc, () => {});
  const dialog = document.querySelector('dialog.train') as HTMLDialogElement;
  const track = dialog.querySelector<HTMLElement>('.track')!;
  const cell = (at: number) => dialog.querySelectorAll<HTMLButtonElement>('button.cell')[at];
  const bar = (id: string) => dialog.querySelector<HTMLButtonElement>(`.train-bar button[data-bar="${id}"]`)!;
  const rack = (id: string) => dialog.querySelector<HTMLButtonElement>(`.train-rack button[data-item="${id}"]`)!;
  const data = (name: string) => dialog.getAttribute('data-' + name);
  const wait = (ms: number) => vi.advanceTimersByTime(ms);
  const sounds = () => heard.map((h) => h.sound);
  const count = (sound: TableSound) => sounds().filter((s) => s === sound).length;
  /** Run the clock until `until` says so, and give up after `most` ms. */
  const till = (until: () => boolean, most = 60_000) => {
    let ms = 0;
    for (; ms < most && !until(); ms += 20) wait(20);
    expect(until(), 'it came to that in time').toBe(true);
    return ms;
  };
  const standing = () => data('train') === 'standing';
  const under = () => Number(data('train-on') ?? -1);
  const told = () => dialog.querySelector('.train-told')!.textContent;
  const marked = () => [...dialog.querySelectorAll('button.cell')].flatMap((c, at) => ((c as HTMLElement).dataset.mark ? [at] : []));
  const s = 100;
  const where = (col: number, row: number) => {
    const L = lookLayout(window.innerWidth, window.innerHeight, { hand: 'right', cols: 8, rows: 5 });
    return { clientX: L.grid.x + col * s, clientY: L.grid.y + row * s };
  };
  const fire = (on: Element, type: string, at: { clientX: number; clientY: number }, pointerId = 1) =>
    on.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId, button: 0, isPrimary: pointerId === 1, ...at }));
  const land = (at: number, id = 1) => fire(cell(at), 'pointerdown', where((at % 8) + 0.5, Math.floor(at / 8) + 0.5), id);
  const slide = (from: number, to: number, id = 1) => {
    const [a, b] = [from, to].map((at) => [(at % 8) + 0.5, Math.floor(at / 8) + 0.5]);
    for (let i = 1; i <= 40; i++) fire(track, 'pointermove', where(a[0] + ((b[0] - a[0]) * i) / 40, a[1] + ((b[1] - a[1]) * i) / 40), id);
  };
  const lift = (at: number, id = 1, type = 'pointerup') => fire(track, type, where((at % 8) + 0.5, Math.floor(at / 8) + 0.5), id);
  const tap = (at: number) => { land(at); lift(at); };
  const laid = () => [...dialog.querySelectorAll<HTMLElement>('button.cell')].flatMap((c, at) => (c.dataset.kind ? [at] : []));
  quiet();
  return { dialog, cell, bar, rack, data, wait, till, standing, under, told, marked, heard, sounds, count, said, quiet, land, slide, lift, tap, laid };
}

type Kind = TrainSave['table'][number];
const piece = (at: number, kind: Kind['kind'] = 'straight', rot = 0, more: Partial<Kind> = {}): Kind => ({ at, kind, rot, ...more });
const save = (...table: Kind[]): TrainSave => ({ done: 2, table });
/** A line of `n` along row 2, from its first square. */
const line = (n: number, ...more: Kind[]) => save(...Array.from({ length: n }, (_, i) => piece(8 + i)), ...more);
const RING = save(piece(0, 'curve', 1), piece(1, 'curve', 2), piece(9, 'curve', 3), piece(8, 'curve', 0));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('where the train stands', () => {
  it('on its home mark when there is no track, and on the longest track when the table opens on a railway', () => {
    expect(open().data('train-at')).toBe('16');
    document.body.replaceChildren();
    const t = open(save(piece(0), piece(1), ...[24, 25, 26, 27].map((at) => piece(at))));
    // The wagon on the line's end, the engine on the next square.
    expect(t.data('train-at')).toBe('25');
    expect(t.cell(25).ariaLabel).toMatch(/the engine, on track/);
  });

  it('comes to her track as soon as that is two squares long, and stays there while she builds on it', () => {
    const t = open();
    t.tap(10);
    expect(t.data('train-at')).toBe('16');
    t.tap(11);
    expect(t.data('train-at')).toBe('11');
    t.wait(CARRY_MS + 50);
    for (const at of [12, 13, 14]) {
      t.tap(at);
      t.wait(400);
      expect(t.data('train-at'), `after square ${at}`).toBe('11');
    }
    // It moves again when she starts another track.
    t.tap(32);
    expect(t.data('train-at')).toBe('11');
    t.tap(33);
    expect(t.data('train-at')).toBe('33');
    expect(t.standing()).toBe(true);
    expect(t.count('chuff')).toBe(0);
  });

  it('a second quick tap on the square just laid does not send the train that is on its way there', () => {
    for (const calm of [false, true]) {
      const t = open(undefined, { calm });
      t.tap(10);
      t.wait(800);
      t.tap(11);
      t.wait(120);
      t.tap(11);
      expect(t.standing(), calm ? 'Calm Mode' : '').toBe(true);
      expect(t.laid()).toEqual([10, 11]);
      document.body.replaceChildren();
    }
  });

  it('a flipped switch flips and nothing else: the train does not come to it', () => {
    const t = open(line(5, piece(33, 'switch', 0, { to: 0 }), piece(34)));
    const at = t.data('train-at');
    t.tap(33);
    expect(t.cell(33).dataset.to).toBe('1');
    expect(t.data('train-at')).toBe(at);
  });

  it('New table and the Rubber never leave it on bare grass', () => {
    const t = open(line(5));
    t.rack('rubber').click();
    t.land(12);
    t.slide(12, 8);
    t.lift(8);
    expect(t.laid()).toEqual([]);
    expect(t.data('train-at')).toBe('16');
    t.bar('undo').click();
    expect(t.laid()).toHaveLength(5);
    expect(t.data('train-at')).toBe('9');
    t.bar('new').click();
    expect(t.data('train-at')).toBe('16');
  });
});

describe('GO', () => {
  it('starts the train and stops it: a triangle, then a square, and it slows down and stands on the next square', () => {
    const t = open(line(8));
    t.bar('go').click();
    expect(t.data('train')).toBe('running');
    expect(t.data('go')).toBe('stop');
    t.till(() => t.under() === 11);
    t.bar('go').click();
    // The press is answered at once, and the train is still slowing down.
    expect(t.data('go')).toBe('start');
    expect(t.sounds().at(-1)).toBe('stop');
    expect(t.standing()).toBe(false);
    t.till(t.standing, 2000);
    expect(t.data('train-at')).toBe('12');
    expect(t.count('stop')).toBe(1);
    // And off again from there.
    t.bar('go').click();
    expect(t.data('ride-path')).toMatch(/^12 13 /);
  });

  it('pressed again while it is still slowing down, it sets off once more when it stands: no press is lost', () => {
    const t = open(line(8));
    t.bar('go').click();
    t.till(() => t.under() === 11);
    t.bar('go').click();
    t.wait(100);
    t.bar('go').click();
    expect(t.data('go')).toBe('stop');
    t.till(() => t.under() === 14, 6000);
    expect(t.data('train')).toBe('running');
  });

  it('a press on the engine\'s square starts it on the lift, whatever is in her hand, and changes nothing on the square', () => {
    for (const item of ['track', 'bridge', 'turn', 'rubber']) {
      const t = open(line(5));
      if (item !== 'track') t.rack(item).click();
      t.land(9);
      expect(t.standing()).toBe(true);
      // She sees that the press was felt before she lifts.
      expect(t.cell(9).classList.contains('fx-ring')).toBe(true);
      t.wait(800);
      t.lift(9);
      expect(t.data('train'), item).toBe('running');
      expect(t.laid()).toHaveLength(5);
      expect(t.cell(9).dataset.rot).toBe('0');
      document.body.replaceChildren();
    }
  });

  it('a finger that lands on the engine and slides on carries her line on, and the train does not go', () => {
    const t = open(save(piece(8), piece(9)));
    expect(t.data('train-at')).toBe('9');
    t.land(9);
    t.slide(9, 12);
    t.lift(12);
    expect(t.laid()).toEqual([8, 9, 10, 11, 12]);
    t.wait(3000);
    expect(t.count('chuff')).toBe(0);
    expect(t.standing()).toBe(true);
  });

  it('a finger the browser takes away from the engine sends nothing, and two fingers on it send it once', () => {
    const t = open(line(5));
    t.land(9);
    t.lift(9, 1, 'pointercancel');
    expect(t.standing()).toBe(true);
    t.land(9, 1);
    t.land(9, 2);
    t.lift(9, 1);
    t.lift(9, 2);
    expect(t.data('go')).toBe('stop');
    expect(t.count('chuff')).toBe(1);
  });

  it('a moving engine is not a button: a press on the square it is passing acts on the square', () => {
    const t = open(line(8, piece(33)));
    t.bar('go').click();
    t.till(() => t.under() === 12);
    t.tap(12);
    expect(t.data('go')).toBe('stop');
    expect(t.cell(12).classList.contains('fx-wobble')).toBe(true);
    expect(t.data('train')).toBe('running');
  });

  it('with loose pieces only, they turn one after another and then the train runs on the longest track', () => {
    // Six upright pieces side by side: no two join.
    const t = open(save(...[8, 9, 10, 11, 12, 13].map((at) => piece(at, 'straight', 1))));
    expect(t.data('train-at')).toBe('16');
    t.bar('go').click();
    expect(t.cell(8).classList.contains('fx-spin')).toBe(true);
    expect(t.data('train')).toBe('running');
    expect(t.data('ride-path')).toMatch(/13/);
    // Nothing moves off while the pieces are still turning.
    t.wait(900);
    expect(t.count('click')).toBe(0);
    t.till(t.standing);
    expect(t.count('click')).toBeGreaterThan(5);
    expect(t.said).toEqual(['train.free']);
    // It is one thing to take back.
    t.bar('undo').click();
    expect(t.cell(8).dataset.rot).toBe('1');
  });

  it('with fewer than two pieces it shakes its head, the Track item hops and the home mark shows a ring; nothing is said', () => {
    for (const table of [[], [piece(30)], [piece(30, 'cottage'), piece(3, 'cottage')]]) {
      const t = open(save(...table));
      t.bar('go').click();
      expect(t.bar('go').classList.contains('no')).toBe(true);
      expect(t.rack('track').classList.contains('hop')).toBe(true);
      expect(t.cell(16).classList.contains('fx-ring')).toBe(true);
      expect(t.sounds()).toEqual(['oops']);
      expect(t.said).toEqual(['train.free']);
      expect(t.standing()).toBe(true);
      document.body.replaceChildren();
    }
  });
});

describe('GO\'s ring', () => {
  const ring = (t: ReturnType<typeof open>) => t.bar('go').classList.contains('ready');

  it('shows when a train could run and has stood still for five seconds, and goes when the train does', () => {
    const t = open(line(4));
    t.wait(4900);
    expect(ring(t)).toBe(false);
    t.wait(200);
    expect(ring(t)).toBe(true);
    t.bar('go').click();
    expect(ring(t)).toBe(false);
    t.till(t.standing);
    t.wait(4900);
    expect(ring(t)).toBe(false);
    t.wait(200);
    expect(ring(t)).toBe(true);
  });

  it('stays away when no train could run, and comes when loose pieces could be made to meet', () => {
    const t = open(save(piece(30)));
    t.wait(8000);
    expect(ring(t)).toBe(false);
    document.body.replaceChildren();
    const loose = open(save(piece(8, 'straight', 1), piece(9, 'straight', 1)));
    loose.wait(5100);
    expect(ring(loose)).toBe(true);
    // Asking changed nothing on her table.
    expect(loose.cell(8).dataset.rot).toBe('1');
    expect(loose.data('undo')).toBe('0');
  });

  it('the train never starts by itself: a railway left alone for 30 seconds has no ride', () => {
    for (const calm of [false, true]) {
      const t = open(line(8, piece(18, 'cottage')), { calm });
      const n = t.sounds().length;
      for (let s = 0; s < 30; s++) {
        t.wait(1000);
        expect(t.standing()).toBe(true);
      }
      expect(t.data('ride')).toBe('idle');
      expect(t.sounds()).toHaveLength(n);
      document.body.replaceChildren();
    }
  });
});

describe('the ride', () => {
  it('goes to the end ahead, back to the other end, and parks there: a soft knock and a glow at each, and no words', () => {
    const t = open(line(8));
    t.bar('go').click();
    const seen = new Set<number>();
    let marks: number[] = [];
    t.till(() => {
      seen.add(t.under());
      for (const at of t.marked()) if (!marks.includes(at)) marks = [...marks, at];
      return t.standing();
    });
    expect([...seen].filter((at) => at >= 0).sort((a, b) => a - b)).toEqual([8, 9, 10, 11, 12, 13, 14, 15]);
    expect(marks).toEqual([15, 8]);
    expect(t.count('knock')).toBe(2);
    expect(t.data('ride-path')).toBe('9 10 11 12 13 14 15 14 13 12 11 10 9 8');
    // It has parked: the wagon on the end, the engine beside it, ready to go again.
    expect(t.data('train-at')).toBe('9');
    // The glow stays two seconds.
    t.wait(1900);
    expect(t.marked()).toEqual([8]);
    t.wait(200);
    expect(t.marked()).toEqual([]);
    expect(t.said).toEqual(['train.free']);
  });

  it(`runs at about ${SQUARES_PER_SECOND} squares a second, sets off gently and slows to its stop`, () => {
    const t = open(line(8));
    t.bar('go').click();
    const at = new Map<number, number>();
    const t0 = Date.now();
    t.till(() => {
      if (!at.has(t.under())) at.set(t.under(), Date.now() - t0);
      return at.has(15);
    });
    // Along the middle of the line: half a second a square.
    expect(at.get(13)! - at.get(11)!).toBeGreaterThan(900);
    expect(at.get(13)! - at.get(11)!).toBeLessThan(1100);
    t.till(() => t.count('knock') === 1);
    // The last half square takes longer than a quarter of a second.
    expect(Date.now() - t0 - at.get(15)!).toBeGreaterThan(400);
  });

  it('on a loop it laps until GO is pressed', () => {
    const t = open(RING);
    t.bar('go').click();
    t.wait(30_000);
    expect(t.data('train')).toBe('running');
    expect(t.count('knock')).toBe(0);
    t.bar('go').click();
    t.till(t.standing, 2000);
    expect(t.data('ride-loop')).toBe('1');
  });

  it('track laid ahead joins in, track lifted ahead is the end, a flipped switch changes the way', () => {
    // Laid ahead: the line grows under it.
    let t = open(line(4));
    t.bar('go').click();
    t.till(() => t.under() === 10);
    t.tap(12);
    t.tap(13);
    t.till(() => t.under() === 13, 4000);
    document.body.replaceChildren();
    // Lifted ahead: it knocks where the track now ends.
    t = open(line(8));
    t.bar('go').click();
    t.till(() => t.under() === 10);
    t.rack('rubber').click();
    t.tap(13);
    t.till(() => t.count('knock') === 1, 4000);
    expect(t.marked()).toEqual([12]);
    document.body.replaceChildren();
    // Flipped ahead: up the side branch and not straight on.
    t = open(line(3, piece(11, 'switch', 0, { to: 0 }), piece(12), piece(3, 'straight', 1)));
    t.bar('go').click();
    t.till(() => t.under() === 10);
    t.tap(11);
    t.till(() => t.under() === 3, 4000);
  });

  it('the Rubber and Turn on the square under the moving engine wobble, and the piece stays', () => {
    for (const tool of ['rubber', 'turn']) {
      const t = open(line(8));
      t.rack(tool).click();
      t.bar('go').click();
      t.till(() => t.under() === 12);
      t.tap(12);
      expect(t.cell(12).classList.contains('fx-wobble')).toBe(true);
      expect(t.cell(12).dataset.kind).toBe('straight');
      expect(t.cell(12).dataset.rot).toBe('0');
      document.body.replaceChildren();
    }
  });

  it('New table under a moving train ends the ride, and the engine is on its home mark', () => {
    const t = open(line(8));
    t.bar('go').click();
    t.wait(1500);
    t.bar('new').click();
    expect(t.standing()).toBe(true);
    expect(t.data('train-at')).toBe('16');
    expect(t.data('go')).toBe('start');
    const n = t.sounds().length;
    t.wait(5000);
    expect(t.sounds()).toHaveLength(n);
  });

  it('a slow frame or a page put away for ten minutes does not make the engine leap', () => {
    const t = open(line(8));
    t.bar('go').click();
    t.till(() => t.under() === 10);
    vi.setSystemTime(Date.now() + 600_000);
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    t.wait(60_000);
    expect(t.under()).toBe(10);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    t.wait(200);
    expect(t.under()).toBeLessThanOrEqual(11);
    t.till(t.standing);
  });
});

describe('what the ride meets', () => {
  it('has a sound for each thing, made by code: a chuff, a click for each square, a rumble, a whoosh, a chime, a bell, a knock, two falling tones', () => {
    // Along row 4: a chime, a bridge, a tunnel, and a cottage above the line.
    const t = open(save(piece(24), piece(25), piece(26, 'chime'), piece(27), piece(28, 'bridge'), piece(29), piece(30, 'tunnel'), piece(31), piece(21, 'cottage')));
    t.bar('go').click();
    t.till(t.standing);
    t.wait(1000);
    const once = [...new Set(t.sounds())];
    expect(once).toEqual(expect.arrayContaining(['chuff', 'click', 'chime', 'rumble', 'whoosh', 'bell', 'knock', 'stop']));
    expect(t.count('chuff')).toBe(1);
    expect(t.count('stop')).toBe(1);
    // There and back past each.
    for (const twice of ['chime', 'whoosh', 'bell', 'knock'] as const) expect(t.count(twice), twice).toBe(2);
    // The line crosses the river's plank deck and a bridge: two rumbles each way.
    expect(t.count('rumble')).toBe(4);
    expect(t.sounds()).not.toContain('toot');
    expect(t.sounds()).not.toContain('?');
    expect(t.said).toEqual(['train.free']);
    const stop = TABLE_TONES.stop;
    expect(stop).toHaveLength(2);
    expect(stop[1].freq).toBeLessThan(stop[0].freq);
    const shared = new Set<unknown>(Object.values(Tones));
    for (const own of ['chuff', 'click', 'stop', 'knock', 'rumble', 'whoosh', 'bell'] as const) expect(shared.has(TABLE_TONES[own])).toBe(false);
  });

  it('stops for a moment at a cottage beside the track: a bell, and the door stands open while it waits', () => {
    const t = open(line(8, piece(4, 'cottage')));
    t.bar('go').click();
    t.till(() => t.count('bell') === 1);
    expect(t.under()).toBe(12);
    expect(t.cell(4).classList.contains('fx-visit')).toBe(true);
    t.wait(1300);
    expect(t.under()).toBe(12);
    t.till(() => t.under() === 13, 1500);
    t.wait(300);
    expect(t.cell(4).classList.contains('fx-visit')).toBe(false);
  });

  it('the sounds go through the guard: never more than four at once, whatever she does while it rides', () => {
    const t = open(RING);
    t.bar('go').click();
    const long = (s: TableSound) => TABLE_TONES[s].reduce((sum, tone) => sum + tone.ms, 0);
    for (let n = 0; n < 60; n++) {
      t.bar('whistle').click();
      t.tap(30 + (n % 6));
      t.wait(40);
    }
    for (const { at } of t.heard) expect(t.heard.filter((h) => h.at <= at && h.at + long(h.sound as TableSound) > at).length).toBeLessThanOrEqual(4);
  });

  it('Friends: one more gets in up to four, then all get out; the line is said for the first only', () => {
    const t = open(line(4));
    for (let n = 1; n <= MAX_FRIENDS; n++) {
      t.bar('friends').click();
      t.quiet();
      expect(t.data('riders')).toBe(String(n));
    }
    t.bar('friends').click();
    expect(t.data('riders')).toBe('0');
    t.bar('friends').click();
    expect(t.said).toEqual(['train.free', 'train.rider']);
  });

  it('the Whistle toots and does nothing else, standing or riding', () => {
    const t = open(line(8));
    t.bar('whistle').click();
    expect(t.sounds()).toEqual(['toot']);
    t.wait(1000);
    expect(t.standing()).toBe(true);
    t.bar('go').click();
    const where = t.data('ride-path');
    t.wait(700);
    t.bar('whistle').click();
    expect(t.sounds().at(-1)).toBe('toot');
    expect(t.data('go')).toBe('stop');
    expect(t.data('ride-path')).toBe(where);
    expect(t.said).toEqual(['train.free']);
  });

  it('a spoken region tells a screen reader when it starts, comes to the end of the track, and stops', () => {
    const t = open(line(4));
    const region = t.dialog.querySelector('.train-told')!;
    expect(region.getAttribute('role')).toBe('status');
    expect(region.getAttribute('aria-live') ?? (region as HTMLElement).ariaLive).toBe('polite');
    expect(t.told()).toBe('');
    t.bar('go').click();
    expect(t.told()).toMatch(/going/);
    t.till(() => t.count('knock') === 1);
    expect(t.told()).toMatch(/end of the track/);
    t.till(t.standing);
    expect(t.told()).toMatch(/stopped/);
  });
});

describe('Calm Mode, and a device that asks for less motion', () => {
  it('shows the engine at the ends and the special pieces only, one pass there and back, with no click for each square', () => {
    for (const how of [{ calm: true }, { reduce: true }]) {
      const t = open(line(8), how);
      t.bar('go').click();
      const seen: number[] = [];
      t.till(() => {
        if (t.under() >= 0 && seen.at(-1) !== t.under()) seen.push(t.under());
        return t.standing();
      });
      // From where it stood to the far end, and then it is parked at the other end.
      expect(seen).toEqual([9, 15]);
      expect(t.data('train-at')).toBe('9');
      expect(t.count('click')).toBe(0);
      expect(t.count('knock')).toBe(2);
      document.body.replaceChildren();
    }
  });

  it('a loop is one lap, and then it stands where it began', () => {
    const t = open(RING, { calm: true });
    const at = t.data('train-at');
    t.bar('go').click();
    const ms = t.till(t.standing, 10_000);
    expect(ms).toBeGreaterThan(3 * CALM_PLACE_MS);
    expect(t.data('train-at')).toBe(at);
    expect(t.data('ride-loop')).toBe('1');
    t.wait(5000);
    expect(t.standing()).toBe(true);
  });

  it('GO stops it, New table ends it, and a cottage still rings and opens its door', () => {
    const t = open(line(8, piece(4, 'cottage')), { calm: true });
    t.bar('go').click();
    t.till(() => t.count('bell') === 1, 4000);
    expect(t.cell(4).classList.contains('fx-visit')).toBe(true);
    t.bar('go').click();
    t.till(t.standing, 500);
    t.bar('go').click();
    t.wait(200);
    t.bar('new').click();
    expect(t.standing()).toBe(true);
    expect(t.data('train-at')).toBe('16');
  });
});

describe('closing the table in the middle of a ride', () => {
  it('leaves no timer, no frame and no sound to come', () => {
    for (const calm of [false, true]) {
      for (const ms of [0, 300, 1400, 2600, 4300]) {
        const t = open(line(8, piece(4, 'cottage')), { calm });
        t.bar('friends').click();
        t.tap(30);
        t.bar('go').click();
        t.wait(ms);
        t.bar('back').click();
        const n = t.sounds().length;
        expect(document.querySelector('dialog')).toBeNull();
        expect(vi.getTimerCount(), `${ms} ms into the ride${calm ? ', Calm Mode' : ''}`).toBe(0);
        t.wait(20_000);
        expect(t.sounds()).toHaveLength(n);
      }
    }
  });
});
