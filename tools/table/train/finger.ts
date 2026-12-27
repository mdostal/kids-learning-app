/*
 * The train table for the finger part of the table check (docs/dev.md "The table check"): how the
 * real dialog is opened in a browser in each state, and how it is read. Everything read here is on
 * the page for the tools only (src/ui/train/screen.ts tell(), src/main.ts __klaOpenStudio).
 */
import { expect, type Page } from '@playwright/test';
import { expectScene, holdDesign, openMap, tapMapPlace } from '../../../tests/e2e/helpers';
import { answerCard } from '../../../tests/e2e/lantern-helpers';
import { waitFor } from '../../../tests/e2e/test';
import { TEST_GAME_GLOBAL } from '../../../src/core/look';
import type { Aim, FingerTable, Placed, Seen } from '../core/fingerPart';
import type { Square } from '../core/types';
import { modeWords, NAME, saveFor, STARTS, TRAIN_NUMBERS, type TrainState } from './starts';
import { rackTags } from './table';

const ROOT = 'dialog.train';

/** What the page hands back about one button. */
interface Raw {
  /** Which button it is: its place on the bar, its rack item, its card. */
  id: string;
  name: string;
  pic: string;
  asked: boolean;
  pressed: string;
  current: string;
  off: boolean;
  hidden: boolean;
  /** Its dots that show (the Cards button's, until the tray has been opened). */
  dots: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: string;
  ground: string;
  rot: string;
  to: string | null;
  mark: string;
}

interface Page1 {
  bar: Raw[];
  rack: Raw[];
  cards: Raw[];
  cells: Raw[];
  cols: number;
  trayOpen: boolean;
  data: Record<string, string>;
}

/** Everything on the open dialog, as the page has it. null when it is closed. */
const raw = (page: Page): Promise<Page1 | null> =>
  page.evaluate((root) => {
    const d = document.querySelector<HTMLDialogElement>(root);
    if (!d?.open) return null;
    const one = (el: HTMLButtonElement): Raw => {
      const r = el.getBoundingClientRect();
      const a = (name: string) => el.getAttribute(name) ?? '';
      return {
        id: a('data-bar') || a('data-item') || a('data-card'),
        name: a('aria-label'),
        pic: a('data-pic'),
        asked: el.classList.contains('asked'),
        pressed: a('aria-pressed'),
        current: a('aria-current'),
        off: el.disabled || a('aria-disabled') === 'true',
        hidden: !!el.hidden,
        dots: [...el.querySelectorAll<HTMLElement>('.dot')].filter((dot) => !dot.hidden).length,
        x: r.x + r.width / 2,
        y: r.y + r.height / 2,
        w: r.width,
        h: r.height,
        kind: a('data-kind'),
        ground: a('data-ground'),
        rot: a('data-rot'),
        to: el.getAttribute('data-to'),
        mark: a('data-mark'),
      };
    };
    const all = (selector: string) => [...d.querySelectorAll<HTMLButtonElement>(selector)].map(one);
    const track = d.querySelector<HTMLElement>('.track')!;
    return {
      bar: all('.train-bar button'),
      rack: all('.train-rack button'),
      cards: all('.train-cards .card'),
      cells: all('button.cell'),
      cols: Number(track.style.getPropertyValue('--cols')) || 1,
      trayOpen: !d.querySelector<HTMLElement>('.train-cards')!.hidden,
      data: { ...d.dataset } as Record<string, string>,
    };
  }, ROOT);

/** What the bar's buttons are for, in the core's words. */
const BAR_TAGS: Record<string, readonly string[]> = { go: ['go'], new: ['sweep'], undo: ['undo'] };
let last: TrainState = { open: false, mode: '', guided: false, tool: '', busy: false, moving: false, squares: [], train: 'hidden' };

/**
 * The screen as the finger part reads it. The look holds what a press leaves behind and nothing
 * that comes and goes by the clock: not the ring a press shows for a moment, not a wobble, not
 * where the train is on its ride.
 */
async function see(page: Page): Promise<Seen> {
  const p = await raw(page);
  if (!p) return { things: [], state: { ...last, open: false }, look: 'closed' };
  const things: Placed[] = [];
  const looks: string[] = [];
  const box = ({ x, y, w, h }: Raw) => ({ x, y, w, h });
  for (const b of p.bar) {
    if (b.hidden) {
      looks.push('-');
      continue;
    }
    things.push({ id: 'bar ' + b.id, role: b.id === 'back' ? 'leave' : 'control', tags: [...(BAR_TAGS[b.id] ?? [])], name: b.name, picture: b.pic, off: b.off, ...box(b) });
    looks.push(b.id + '~' + b.off + '~' + b.dots);
  }
  // While the card tray is open it lies over the table and the rack: only the bar and the cards can be pressed.
  for (const c of p.trayOpen ? p.cards : []) {
    things.push({ id: 'card ' + c.id, role: 'control', tags: [], name: c.name, picture: c.pic, off: c.off, ...box(c) });
    looks.push(c.id + '~' + c.current + '~' + c.off);
  }
  for (const r of p.rack) {
    // A rack item goes by its picture: Track in free play and Straight in a lesson are one picture, and one thing.
    if (!p.trayOpen) things.push({ id: 'rack ' + r.pic, role: 'tool', tags: rackTags(r.id), name: r.name, picture: r.pic, off: r.off, asked: r.asked, ...box(r) });
    looks.push(r.name + '~' + r.pressed + '~' + r.asked);
  }
  const squares = p.cells.map((c, i): Square => {
    if (!p.trayOpen) things.push({ id: 'square ' + i, role: 'square', tags: [], name: c.name, off: c.off, asked: c.asked, at: i, col: i % p.cols, row: Math.floor(i / p.cols), ...box(c) });
    // The engine's square is named for the engine while it stands there: the look goes by what is laid.
    looks.push(c.kind + '~' + c.rot + '~' + (c.to ?? '') + '~' + c.asked);
    return { kind: c.kind, rot: Number(c.rot || 0), to: c.to === null ? undefined : Number(c.to), marks: c.mark ? c.mark.split(' ') : [] };
  });
  const d = p.data;
  // Nothing the clock alone changes: whether a train is out and where it was sent, not where it is now.
  looks.push([d.mode, d.level, d.step, d.tool, d.undo, d.riders, d.train === 'hidden' ? 'no train' : 'train', d.ridePath, d.tray].join('~'));
  const running = (d.train as TrainState['train']) ?? 'hidden';
  const held = p.rack.find((r) => r.id === d.tool);
  last = {
    open: true,
    mode: modeWords(d.mode === 'free'),
    guided: d.mode !== 'free',
    tool: held ? 'rack ' + held.pic : '',
    busy: !!d.busy,
    moving: running === 'running',
    squares,
    train: running,
    trainAt: d.trainAt === undefined ? undefined : Number(d.trainAt),
    ride: d.ridePath ? { path: d.ridePath.split(' ').map(Number), loop: d.rideLoop === '1', loose: d.rideLoose === '1' } : undefined,
  };
  return { things, state: last, look: looks.join('|') };
}

type Hooks = { __klaOpenStudio?: (id: string) => boolean; __klaGame: { registry: { get(key: string): { progress: { setTrain(save: unknown): void } } } } };

/** Open the table over the place showing, the way its sign opens it. */
async function byHook(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => (window as unknown as Hooks).__klaOpenStudio?.('train') ?? false), { timeout: waitFor(30_000) }).toBe(true);
  await page.locator(ROOT + '[open][data-mode]').waitFor({ timeout: waitFor(15_000) });
}

/** The card that opens each lesson. */
const LESSON_CARD: Record<string, string> = { 'lesson-1': 'lesson-1', 'lesson-2': 'lesson-2' };

async function again(page: Page, start: string): Promise<void> {
  await page.evaluate((root) => document.querySelector<HTMLDialogElement>(root + '[open]')?.close(), ROOT);
  // The game takes the place back a moment after the dialog closes; the next opening waits for that.
  await page.waitForFunction(() => document.querySelector('#game')?.getAttribute('data-studio') !== 'train', null, { timeout: waitFor(15_000) });
  await page.evaluate((save) => (window as unknown as Hooks).__klaGame.registry.get('services').progress.setTrain(save), saveFor(start) ?? null);
  await byHook(page);
  const card = LESSON_CARD[start];
  if (!card) return;
  // The table opens on her railway. A lesson is reached as a child reaches it: Cards, then the lesson's card.
  await page.evaluate(
    ({ root, card }) => {
      const d = document.querySelector<HTMLDialogElement>(root)!;
      d.querySelector<HTMLButtonElement>('.train-bar button[data-bar="cards"]')!.click();
      d.querySelector<HTMLButtonElement>(`.train-cards .card[data-card="${card}"]`)!.click();
    },
    { root: ROOT, card },
  );
  await page.locator(`${ROOT}[open][data-mode="lesson"]`).waitFor({ timeout: waitFor(15_000) });
  // The Cards button dips under that press for a moment: it is measured when it is still again.
  await page.waitForFunction((root) => !document.querySelector(root)?.getAnimations({ subtree: true }).some((a) => a.playState === 'running'), ROOT, { timeout: waitFor(15_000) });
}

const game = (page: Page) => page.locator('#game');
const inLesson = (start: string) => !!STARTS.find((s) => s.id === start)?.guided;

export const fingerTable: FingerTable = {
  name: NAME,
  numbers: TRAIN_NUMBERS,
  root: ROOT,
  // A square acts when the finger lands on it (story tt-05, AC6): a resting finger's press comes before a second finger's tap.
  pressActs: 'land',
  groups: { square: 'button.cell', bar: '.train-bar button', rack: '.train-rack button' },
  words: '.train-bar .word',
  async open(page, start) {
    // The game hands itself to a test browser that asks for it (src/main.ts), which is how her save is set between presses.
    await page.addInitScript((name) => {
      (window as unknown as Record<string, unknown>)[name] = true;
    }, TEST_GAME_GLOBAL);
    await page.goto('./?look=lantern');
    await expectScene(page, 'home');
    await again(page, start);
  },
  again,
  async kept(page) {
    await page.reload();
    await expectScene(page, 'home');
    // The table opens on her railway, whatever card she left it on.
    await byHook(page);
    const now = await see(page);
    return now.state.guided ? null : now.state.squares;
  },
  see,
  async ready(page, start) {
    // A lesson asks for one piece: she has it in hand. Free play opens with Track in hand.
    if (inLesson(start)) await page.evaluate((root) => document.querySelector<HTMLButtonElement>(root + ' .train-rack button.asked')?.click(), ROOT);
  },
  async aims(page, start): Promise<Aim[]> {
    const p = await raw(page);
    if (!p) return [];
    // Not the home mark: the engine stands there, and a press on the engine is a press on GO.
    const home = Number(p.data.trainAt ?? -1);
    const empty = p.cells.flatMap((c, i) => (!c.kind && c.ground === 'grass' && !c.asked && i !== home ? [i] : []));
    const id = (i: number) => 'square ' + i;
    if (inLesson(start)) {
      const asked = p.cells.findIndex((c) => c.asked);
      // A step that asks for no square (a switch to set) has nothing for a finger to lay.
      return asked < 0 || p.cells[asked].kind ? [] : [{ id: id(asked), as: 'the square the lesson asks for' }, { id: id(empty[Math.floor(empty.length / 2)]), as: 'another square' }];
    }
    const laid = p.cells.findIndex((c, i) => c.kind === 'straight' && i !== home);
    return [{ id: id(empty[Math.floor(empty.length / 3)]), as: 'an empty square' }, { id: id(empty[Math.floor((empty.length * 2) / 3)]), as: 'another empty square' }, ...(laid < 0 ? [] : [{ id: id(laid), as: 'a square with a piece' }])];
  },
  async drag(page, start) {
    if (!inLesson(start)) return 'rack track';
    // The piece the lesson's first step asks for: read on a fresh table, whatever the presses before have left.
    await again(page, start);
    const asked = (await raw(page))?.rack.find((r) => r.asked);
    return asked ? 'rack ' + asked.pic : null;
  },
  label: (thing) => (thing.role === 'tool' ? `the ${thing.name} in the rack` : `the ${thing.name} button`),
  sort: (thing) => (thing.role === 'tool' ? 'a rack item' : thing.role === 'leave' ? `the ${thing.name} button` : 'a top button'),
};

export { STARTS };

/**
 * Rule 1: the table opens for a child who walks to it. The way in is the game's own (the picture
 * map, the place's card), and the sign is pressed as a finger presses it: down, held 800 ms, lifted.
 */
export async function fromTheSign(page: Page): Promise<boolean> {
  await page.goto('./?look=lantern');
  await expectScene(page, 'home');
  await openMap(page);
  await tapMapPlace(page, 'calm');
  await expect(game(page)).toHaveAttribute('data-card', 'calm', { timeout: waitFor(30_000) });
  await answerCard(page, 'go');
  await expectScene(page, 'world:calm');
  await expect(game(page)).toHaveAttribute('data-place', 'cloud-meadow-sky');
  await holdDesign(page, 200, 230, 800);
  return page
    .locator(ROOT + '[open]')
    .waitFor({ timeout: waitFor(15_000) })
    .then(
      () => true,
      () => false,
    );
}
