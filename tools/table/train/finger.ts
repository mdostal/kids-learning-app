/*
 * The train table for the finger part of the table check (docs/dev.md "The table check"): how the
 * real dialog is opened in a browser in each state, and how it is read. Everything read here is on
 * the page for the tools only (src/ui/train.ts tell(), src/main.ts __klaOpenStudio).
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
  name: string;
  pic: string;
  cls: string;
  pressed: string;
  off: boolean;
  hidden: boolean;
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
  cells: Raw[];
  cols: number;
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
      return { name: a('aria-label'), pic: a('data-pic'), cls: el.className, pressed: a('aria-pressed'), off: el.disabled, hidden: !!el.hidden, x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, kind: a('data-kind'), ground: a('data-ground'), rot: a('data-rot'), to: el.getAttribute('data-to'), mark: a('data-mark') };
    };
    const all = (selector: string) => [...d.querySelectorAll<HTMLButtonElement>(selector)].map(one);
    return { bar: all('header button'), rack: all('.train-rack button'), cells: all('button.cell'), cols: Number(getComputedStyle(d.querySelector('.track')!).getPropertyValue('--cols')) || 1, data: { ...d.dataset } as Record<string, string> };
  }, ROOT);

/** A cottage looks the same whichever way it is turned. */
const SAME_ALL_ROUND = new Set(['cottage']);
let last: TrainState = { open: false, mode: '', guided: false, tool: '', busy: false, moving: false, squares: [], train: 'hidden' };

async function see(page: Page): Promise<Seen> {
  const p = await raw(page);
  if (!p) return { things: [], state: { ...last, open: false }, look: 'closed' };
  const things: Placed[] = [];
  const looks: string[] = [];
  const box = ({ x, y, w, h }: Raw) => ({ x, y, w, h });
  p.bar.forEach((b, i) => {
    if (b.hidden) return void looks.push('-');
    const tags = b.name === 'Go' ? ['go'] : b.name === 'Clear' ? ['sweep'] : b.name === 'Undo' ? ['undo'] : [];
    things.push({ id: 'bar ' + (i + 1), role: b.name === 'Back' ? 'leave' : 'control', tags, name: b.name, picture: b.pic, off: b.off, ...box(b) });
    looks.push(b.name + '~' + b.pic + '~' + b.cls);
  });
  for (const r of p.rack) {
    if (r.hidden) {
      looks.push('-');
      continue;
    }
    things.push({ id: 'rack ' + r.name, role: 'tool', tags: rackTags(r.name), name: r.name, picture: r.pic, off: r.off, asked: /\bhint\b/.test(r.cls), ...box(r) });
    looks.push(r.name + '~' + r.pressed + '~' + r.cls);
  }
  const squares = p.cells.map((c, i): Square => {
    things.push({ id: 'square ' + i, role: 'square', tags: [], name: c.name, off: c.off, asked: /\bhint\b/.test(c.cls), at: i, col: i % p.cols, row: Math.floor(i / p.cols), ...box(c) });
    looks.push(c.name + '~' + (SAME_ALL_ROUND.has(c.kind) ? '' : c.rot) + '~' + (c.to ?? '') + '~' + c.cls);
    return { kind: c.kind, rot: Number(c.rot || 0), to: c.to === null ? undefined : Number(c.to), marks: c.mark ? c.mark.split(' ') : [] };
  });
  const d = p.data;
  // Nothing the clock alone changes: whether a train is out and where it was sent, not where it is now.
  looks.push([d.mode, d.level, d.step, d.tool, d.undo, d.riders, d.train === 'hidden' ? 'no train' : 'train', d.ridePath].join('~'));
  const running = (d.train as TrainState['train']) ?? 'hidden';
  last = {
    open: true,
    mode: modeWords(d.mode === 'free'),
    guided: d.mode !== 'free',
    tool: d.tool ? 'rack ' + d.tool : '',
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

async function again(page: Page, start: string): Promise<void> {
  await page.evaluate((root) => document.querySelector<HTMLDialogElement>(root + '[open]')?.close(), ROOT);
  // The game takes the place back a moment after the dialog closes; the next opening waits for that.
  await page.waitForFunction(() => document.querySelector('#game')?.getAttribute('data-studio') !== 'train', null, { timeout: waitFor(15_000) });
  await page.evaluate((save) => (window as unknown as Hooks).__klaGame.registry.get('services').progress.setTrain(save), saveFor(start) ?? null);
  await byHook(page);
}

const game = (page: Page) => page.locator('#game');
const inLesson = (start: string) => !!STARTS.find((s) => s.id === start)?.guided;

export const fingerTable: FingerTable = {
  name: NAME,
  numbers: TRAIN_NUMBERS,
  root: ROOT,
  groups: { square: 'button.cell', bar: 'header button', rack: '.train-rack button' },
  mayCover: '.engine',
  words: 'header .word',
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
    await byHook(page);
    // A child still in her lessons is shown the lesson first: Build shows the table she builds freely.
    if ((await see(page)).state.guided) await page.evaluate((root) => document.querySelector<HTMLButtonElement>(root + ' header button[aria-label="Build"]')?.click(), ROOT);
    const now = await see(page);
    return now.state.guided ? null : now.state.squares;
  },
  see,
  async ready(page, start) {
    // A lesson asks for one piece: she has it in hand. Free play opens with the straight piece in hand.
    if (inLesson(start)) await page.evaluate((root) => document.querySelector<HTMLButtonElement>(root + ' .train-rack button.hint')?.click(), ROOT);
  },
  async aims(page, start): Promise<Aim[]> {
    const p = await raw(page);
    if (!p) return [];
    const empty = p.cells.flatMap((c, i) => (!c.kind && c.ground === 'grass' && !/\bhint\b/.test(c.cls) ? [i] : []));
    const id = (i: number) => 'square ' + i;
    if (inLesson(start)) {
      const asked = p.cells.findIndex((c) => /\bhint\b/.test(c.cls));
      // A step that asks for no square (a switch to set) has nothing for a finger to lay.
      return asked < 0 || p.cells[asked].kind ? [] : [{ id: id(asked), as: 'the square the lesson asks for' }, { id: id(empty[Math.floor(empty.length / 2)]), as: 'another square' }];
    }
    const laid = p.cells.findIndex((c) => c.kind === 'straight');
    return [{ id: id(empty[Math.floor(empty.length / 3)]), as: 'an empty square' }, { id: id(empty[Math.floor((empty.length * 2) / 3)]), as: 'another empty square' }, ...(laid < 0 ? [] : [{ id: id(laid), as: 'a square with a piece' }])];
  },
  async drag(page, start) {
    if (!inLesson(start)) return 'rack curve';
    const asked = (await raw(page))?.rack.find((r) => /\bhint\b/.test(r.cls));
    return asked ? 'rack ' + asked.name : null;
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
