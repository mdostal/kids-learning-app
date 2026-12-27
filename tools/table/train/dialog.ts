/*
 * The train table's real dialog (src/ui/train.ts, the screen in src/ui/train/) in a bare page, for
 * the dialog part of the table check. Speech goes through the game's own line player, with a speech
 * log round it (speechLog.ts) and a voice that takes as long as each line's recorded clip; sounds
 * and saves are counted; time is a clock that moves only when told. Nothing is modelled twice: a
 * press here is a click on the dialog's own button.
 *
 * The table opens on her railway. A lesson is reached as a child reaches it: the free-play line is
 * heard out, Cards is pressed, and then the lesson's card. The check's clock and its speech log
 * start with that last press, so a lesson is judged from the moment it opens, as before.
 */
import { LINES } from '../../../src/content';
import type { TrainSave } from '../../../src/core/lantern/train';
import { LinePlayer, type Line } from '../../../src/core/lines';
import type { Services } from '../../../src/services';
import { openTrainTable } from '../../../src/ui/train';
import { fakeClock } from '../core/clock';
import { arrowReach, nameOf } from '../core/dom';
import type { Answer, Square, Thing } from '../core/types';
import { clipMs } from './clips';
import type { TrainDialogTable } from './rules';
import { logSpeech } from './speechLog';
import { modeWords, saveFor, type TrainState } from './starts';
import { boardOf, joinsAlong, keptFrom, rackTags } from './table';

/** How long the narrator takes over a line: as long as its recorded clip (clips.ts). */
const lineMs = (line: Line): number => clipMs(line.text);

/** The card that opens each lesson. */
const LESSON_CARD: Record<string, string> = { 'lesson-1': 'lesson-1', 'lesson-2': 'lesson-2' };
/** What the bar's buttons are for, in the core's words (tools/table/core/types.ts Thing.tags). */
const BAR_TAGS: Record<string, readonly string[]> = { go: ['go'], new: ['sweep'], undo: ['undo'] };

type Stubbed = { animate?: unknown };

export function openDialog(start: string, { calm }: { calm: boolean }): TrainDialogTable {
  if (document.querySelector('dialog.train')) throw new Error('a train table is already open in this page: dispose() it first');
  // A bare page has no dialog methods, no media query and no animations: stand-ins, taken away again by dispose().
  const proto = HTMLDialogElement.prototype;
  const lent: (() => void)[] = [];
  const lend = <T extends object>(on: T, key: string, value: unknown, always = false) => {
    const host = on as Record<string, unknown>;
    if (host[key] != null && !always) return;
    const was = Object.getOwnPropertyDescriptor(on, key);
    Object.defineProperty(on, key, { value, configurable: true, writable: true });
    lent.push(() => (was ? Object.defineProperty(on, key, was) : delete host[key]));
  };
  lend(proto, 'showModal', function (this: HTMLDialogElement) { this.open = true; });
  lend(proto, 'close', function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); });
  lend(window, 'matchMedia', () => ({ matches: false }));
  // The page cannot draw: without this every picture is an error in the page's log, many to a press.
  lend(HTMLCanvasElement.prototype, 'getContext', () => null, true);
  let moves = 0;
  lend(HTMLElement.prototype as Stubbed, 'animate', () => (moves++, { cancel() {} }));
  // The dialog writes its state for tools only where a tool is driving the page.
  const wasDriven = Object.getOwnPropertyDescriptor(navigator, 'webdriver');
  Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });

  const clock = fakeClock();
  let t0 = clock.now();
  const errors: string[] = [];
  const onError = (e: ErrorEvent) => errors.push(String(e.error?.message ?? e.message));
  window.addEventListener('error', onError);

  let talking = 0;
  const voice = {
    speak(line: Line, onEnd: () => void) { talking = window.setTimeout(onEnd, lineMs(line)); },
    cancel() { clearTimeout(talking); },
  };
  const lines = new LinePlayer(LINES, voice, { unlocked: true, muted: false, onMuteChange: () => () => {} });
  const said = logSpeech(lines, () => clock.now() - t0);
  let tones = 0;
  let saved: TrainSave | undefined = saveFor(start);
  const svc = {
    progress: { child: { calm }, get train() { return saved; }, setTrain(s: TrainSave) { saved = s; } },
    lines,
    sound: { play: () => (tones++, true) },
  } as unknown as Services;
  const dismiss = openTrainTable(svc, () => {});
  const dialog = document.querySelector<HTMLDialogElement>('dialog.train')!;
  const track = dialog.querySelector<HTMLElement>('.track')!;
  const isOpen = () => dialog.isConnected && dialog.open;
  // The bar is built once. The rack and the squares are built again when the table changes (her railway, a lesson).
  const barButtons = [...dialog.querySelectorAll<HTMLButtonElement>('.train-bar button')];
  const cardButtons = [...dialog.querySelectorAll<HTMLButtonElement>('.train-cards .card')];
  const tray = dialog.querySelector<HTMLElement>('.train-cards')!;
  const rack = () => [...dialog.querySelectorAll<HTMLButtonElement>('.train-rack button')];
  let squareButtons: HTMLButtonElement[] = [];
  const cells = () => (squareButtons[0]?.isConnected ? squareButtons : (squareButtons = [...dialog.querySelectorAll<HTMLButtonElement>('button.cell')]));
  const cols = () => Number(track.style.getPropertyValue('--cols')) || 1;
  const at = (el: Element, name: string) => el.getAttribute(name) ?? '';
  const off = (el: HTMLButtonElement) => el.disabled || at(el, 'aria-disabled') === 'true';

  if (LESSON_CARD[start]) {
    // The free-play line is heard out, as a child who waits hears it; then Cards, then the lesson's card.
    for (let ms = 0; ms < 20_000 && lines.speaking; ms += 250) clock.advance(250);
    barButtons.find((b) => at(b, 'data-bar') === 'cards')?.click();
    clock.advance(0);
    // The lesson is judged from here: what was said and sounded on the way in is not part of it.
    t0 = clock.now();
    said.length = 0;
    tones = moves = 0;
    cardButtons.find((b) => at(b, 'data-card') === LESSON_CARD[start])?.click();
    clock.advance(0);
  }

  /**
   * The screen read once: the things on it, its state, and everything a child could see change as
   * one line of text (two looks that differ are a change on screen). It is read again only after a
   * press or after a timer of the page has run.
   */
  interface Seen { stamp: string; things: Thing[]; state: TrainState; look: string }
  let pressed = 0;
  let seen: Seen | undefined;
  let last: TrainState | undefined;
  const see = (): Seen => {
    const stamp = pressed + ' ' + clock.ran() + ' ' + isOpen();
    if (seen?.stamp === stamp) return seen;
    if (!isOpen()) {
      const state: TrainState = { ...(last ?? { mode: '', guided: false, tool: '', busy: false, moving: false, squares: [], train: 'hidden' as const }), open: false };
      return (seen = { stamp, things: [], state, look: 'closed' });
    }
    const things: Thing[] = [];
    const looks: string[] = [];
    // While the card tray is open it lies over the table and the rack: only the bar and the cards can be pressed.
    const trayOpen = !tray.hidden;
    for (const el of barButtons) {
      if (el.hidden) {
        looks.push('-');
        continue;
      }
      const [id, name] = [at(el, 'data-bar'), nameOf(el)];
      things.push({ id: 'bar ' + id, role: id === 'back' ? 'leave' : 'control', tags: BAR_TAGS[id] ?? [], name, picture: at(el, 'data-pic'), off: off(el) });
      looks.push(id + '~' + el.className + '~' + off(el) + '~' + [...el.querySelectorAll<HTMLElement>('.dot')].map((d) => d.hidden).join());
    }
    for (const el of trayOpen ? cardButtons : []) {
      things.push({ id: 'card ' + at(el, 'data-card'), role: 'control', tags: [], name: nameOf(el), picture: at(el, 'data-pic'), off: off(el) });
      looks.push(at(el, 'data-card') + '~' + at(el, 'aria-current') + '~' + el.className + '~' + off(el));
    }
    for (const el of rack()) {
      // A rack item goes by its picture: Track in free play and Straight in a lesson are one picture, and one thing.
      const [id, name] = [at(el, 'data-pic'), nameOf(el)];
      if (!trayOpen) things.push({ id: 'rack ' + id, role: 'tool', tags: rackTags(at(el, 'data-item')), name, picture: id, off: off(el), asked: el.classList.contains('asked') });
      looks.push(name + '~' + at(el, 'aria-pressed') + '~' + el.className);
    }
    const n = cols();
    const squares = cells().map((el, i): Square => {
      const [kind, rot, to] = [at(el, 'data-kind'), at(el, 'data-rot'), el.getAttribute('data-to')];
      const name = nameOf(el);
      if (!trayOpen) things.push({ id: 'square ' + i, role: 'square', tags: [], name, off: off(el), asked: el.classList.contains('asked'), at: i, col: i % n, row: Math.floor(i / n) });
      looks.push(name + '~' + el.className);
      return { kind, rot: Number(rot || 0), to: to === null ? undefined : Number(to), marks: at(el, 'data-mark').split(' ').filter(Boolean) };
    });
    const d = (name: string) => dialog.getAttribute('data-' + name);
    looks.push([d('mode'), d('level'), d('step'), d('tool'), d('riders'), d('train'), d('train-at'), d('ride-path'), d('tray')].join('~'));
    const path = d('ride-path');
    const trainAt = d('train-at');
    const running = (d('train') as TrainState['train']) ?? 'hidden';
    const tool = rack().find((el) => at(el, 'data-item') === d('tool'));
    last = {
      open: true,
      mode: modeWords(d('mode') === 'free'),
      guided: d('mode') !== 'free',
      tool: tool ? 'rack ' + at(tool, 'data-pic') : '',
      busy: !!d('busy'),
      moving: running === 'running',
      squares,
      train: running,
      trainAt: trainAt === null ? undefined : Number(trainAt),
      ride: path ? { path: path.split(' ').map(Number), loop: d('ride-loop') === '1', loose: d('ride-loose') === '1' } : undefined,
    };
    return (seen = { stamp, things, state: last, look: looks.join('|') });
  };
  const element = (id: string): HTMLElement | undefined => {
    const [role, name] = [id.slice(0, id.indexOf(' ')), id.slice(id.indexOf(' ') + 1)];
    if (role === 'square') return cells()[Number(name)];
    if (role === 'bar') return barButtons.find((el) => !el.hidden && at(el, 'data-bar') === name);
    if (role === 'card') return cardButtons.find((el) => at(el, 'data-card') === name);
    return rack().find((el) => at(el, 'data-pic') === name);
  };

  return {
    things: () => see().things,
    read: () => see().state,
    press(id): Answer {
      const el = element(id);
      const before = see().look;
      const [was, heard, moved] = [tones, said.length, moves];
      try {
        el?.click();
        // What the press set going "at once" (a zero wait) belongs to it.
        clock.advance(0);
      } catch (e) {
        errors.push(String((e as Error)?.message ?? e));
      }
      pressed++;
      return { seen: see().look !== before || moves > moved, tone: tones > was, words: said.slice(heard).filter((l) => l.spoken).map((l) => l.id) };
    },
    wait: (ms) => clock.advance(ms),
    now: () => clock.now() - t0,
    speech: () => said.map((l) => ({ ...l })),
    errors: () => [...errors, ...clock.errors.map((e) => String((e as Error)?.message ?? e))],
    joinsAlong: (row) => joinsAlong(boardOf(see().state.squares, cols()), row),
    kept: () => (see().state.guided ? null : keptFrom(saved)),
    arrowReach: () => arrowReach(cells()),
    dispose() {
      try {
        if (isOpen()) dismiss();
        dialog.remove();
      } finally {
        window.removeEventListener('error', onError);
        clock.uninstall();
        for (const back of lent) back();
        if (wasDriven) Object.defineProperty(navigator, 'webdriver', wasDriven);
        else delete (navigator as unknown as Record<string, unknown>).webdriver;
      }
    },
  };
}
