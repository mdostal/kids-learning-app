/*
 * The train table's real dialog (src/ui/train.ts) in a bare page, for the dialog part of the table
 * check. Speech goes through the game's own line player, with a speech log round it (speechLog.ts)
 * and a voice that takes as long as each line's recorded clip; sounds and saves are counted; time is a clock that moves only when
 * told. Nothing is modelled twice: a press here is a click on the dialog's own button.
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

/** Pieces that look the same however they are turned. */
const SAME_ALL_ROUND = new Set(['cottage']);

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
  // The page cannot draw: without this every square's picture is an error in the page's log, forty to a press.
  lend(HTMLCanvasElement.prototype, 'getContext', () => null, true);
  let moves = 0;
  lend(HTMLElement.prototype as Stubbed, 'animate', () => (moves++, { cancel() {} }));
  // The dialog writes its state for tools only where a tool is driving the page.
  const wasDriven = Object.getOwnPropertyDescriptor(navigator, 'webdriver');
  Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });

  const clock = fakeClock();
  const t0 = clock.now();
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
  const engine = dialog.querySelector<HTMLElement>('.engine')!;
  const isOpen = () => dialog.isConnected && dialog.open;
  // The bar and the rack are built once; the squares are built again when the table changes size.
  const barButtons = [...dialog.querySelectorAll<HTMLButtonElement>('header button')];
  const rackButtons = [...dialog.querySelectorAll<HTMLButtonElement>('.train-rack button')];
  const bar = () => barButtons;
  const rack = () => rackButtons;
  let squareButtons: HTMLButtonElement[] = [];
  const cells = () => (squareButtons[0]?.isConnected ? squareButtons : (squareButtons = [...dialog.querySelectorAll<HTMLButtonElement>('button.cell')]));
  const cols = () => Number(track.style.getPropertyValue('--cols')) || 1;

  /**
   * The screen read once: the things on it, its state, and everything a child could see change as
   * one line of text (two looks that differ are a change on screen). It is read again only after a
   * press or after a timer of the page has run.
   */
  interface Seen { stamp: string; things: Thing[]; state: TrainState; look: string }
  let pressed = 0;
  let seen: Seen | undefined;
  let last: TrainState | undefined;
  const at = (el: Element, name: string) => el.getAttribute(name) ?? '';
  const see = (): Seen => {
    const stamp = pressed + ' ' + clock.ran() + ' ' + isOpen();
    if (seen?.stamp === stamp) return seen;
    if (!isOpen()) {
      const state: TrainState = { ...(last ?? { mode: '', guided: false, tool: '', busy: false, moving: false, squares: [], train: 'hidden' as const }), open: false };
      return (seen = { stamp, things: [], state, look: 'closed' });
    }
    const things: Thing[] = [];
    const looks: string[] = [];
    bar().forEach((el, i) => {
      if (el.hidden) return void looks.push('-');
      const name = nameOf(el);
      const tags = name === 'Go' ? ['go'] : name === 'Clear' ? ['sweep'] : name === 'Undo' ? ['undo'] : [];
      things.push({ id: 'bar ' + (i + 1), role: name === 'Back' ? 'leave' : 'control', tags, name, picture: at(el, 'data-pic'), off: el.disabled });
      looks.push(name + '~' + at(el, 'data-pic') + '~' + el.className);
    });
    for (const el of rack()) {
      if (el.hidden) {
        looks.push('-');
        continue;
      }
      const name = nameOf(el);
      things.push({ id: 'rack ' + name, role: 'tool', tags: rackTags(name), name, picture: at(el, 'data-pic'), off: el.disabled, asked: el.classList.contains('hint') });
      looks.push(name + '~' + at(el, 'aria-pressed') + '~' + el.className);
    }
    const n = cols();
    const squares = cells().map((el, i): Square => {
      const [kind, rot, to, mark] = [at(el, 'data-kind'), at(el, 'data-rot'), el.getAttribute('data-to'), at(el, 'data-mark')];
      const name = nameOf(el);
      things.push({ id: 'square ' + i, role: 'square', tags: [], name, off: el.disabled, asked: el.classList.contains('hint'), at: i, col: i % n, row: Math.floor(i / n) });
      looks.push(name + '~' + (SAME_ALL_ROUND.has(kind) ? '' : rot) + '~' + (to ?? '') + '~' + el.className);
      return { kind, rot: Number(rot || 0), to: to === null ? undefined : Number(to), marks: mark ? mark.split(' ') : [] };
    });
    looks.push(engine.hidden ? 'no train' : engine.style.left + '~' + engine.style.top + '~' + engine.textContent);
    const d = (name: string) => dialog.getAttribute('data-' + name);
    const path = d('ride-path');
    const trainAt = d('train-at');
    const running = (d('train') as TrainState['train']) ?? 'hidden';
    last = {
      open: true,
      mode: modeWords(d('mode') === 'free'),
      guided: d('mode') !== 'free',
      tool: d('tool') ? 'rack ' + d('tool') : '',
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
    if (role === 'bar') return bar()[Number(name) - 1];
    return rack().find((el) => !el.hidden && nameOf(el) === name);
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
