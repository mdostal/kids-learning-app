/*
 * The finger part of the table check (docs/dev.md "The table check"): the real screen in a real
 * browser, pressed with real touches. It asks what the other two parts cannot: does a press that
 * stays down do what a tap does, is a finger that slides a little still a press, does a second
 * finger work, can every square be reached and is it big enough, and can a child always leave:
 * after sixty presses, in the wait after a finished task, and while something is moving.
 *
 * One call asks one state at one window size. Nothing here knows a game: a game's FingerTable
 * (tools/table/<game>/finger.ts) opens its screen and reads it.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { makeChild } from './children';
import { finger, reach, restingPlace, type Finger, type Point } from './finger';
import { sameSquares } from './judge';
import { mixSeed, pick, seeded } from './rng';
import type { Numbers } from './rules';
import type { Failure, Note, PressActs, Square, TableState, Thing } from './types';

/** A thing she can press, with where its middle is on the screen and how big it is. */
export interface Placed extends Thing {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Seen {
  things: Placed[];
  state: TableState;
  /** The screen as one string, for telling whether two presses left it the same. Nothing in it changes by the clock alone. */
  look: string;
}

/** A square worth pressing in a state, and what to call it in a failing line. */
export interface Aim {
  id: string;
  as: string;
}

export interface FingerTable {
  name: string;
  numbers: Numbers;
  /** The open screen, and the groups of buttons on it, as CSS selectors (rules 4 and 5). */
  root: string;
  groups: Record<string, string>;
  /** When a press on this screen acts: when the finger lands, or when it lifts (rule 14 is asked in that order). */
  pressActs: PressActs;
  /** Something that may lie over the thing it stands on (rule 4's one exception). */
  mayCover?: string;
  /** Written words on the buttons, left off the name-it sheet: a small child cannot read them. */
  words?: string;
  /** Load the page and open the screen in a state. */
  open(page: Page, start: string): Promise<void>;
  /** The same state again without loading the page, for the many presses that each need a fresh table. */
  again(page: Page, start: string): Promise<void>;
  /** Load the page again and say what it kept of the table she builds as she likes (rule 27); null when that cannot be shown. */
  kept(page: Page): Promise<Square[] | null>;
  see(page: Page): Promise<Seen>;
  /** What she would have in hand before she presses a square (where the game asks for a piece: that piece). */
  ready(page: Page, start: string): Promise<void>;
  /**
   * Squares worth pressing: first one where a press shows, then another of the same sort (for the
   * second finger), then one of each other sort. Held presses are asked of the first and of the others.
   */
  aims(page: Page, start: string): Promise<Aim[]>;
  /** The tool to drag onto the first aim. */
  drag(page: Page, start: string): Promise<string | null>;
  /** What a button is called in the words of a failing line. */
  label(thing: Thing): string;
  /** The sort of thing it is ("a top button"): the things of one sort share one line of the known list, which names them. */
  sort(thing: Thing): string;
}

export interface FingerOpts {
  /** The window, as the lines of the known list say it ("1180x820"). */
  size: string;
  seed?: number;
  /** How many presses the blind child makes before she is taken home. */
  presses?: number;
  /** How much longer than usual to wait on a busy machine. */
  patience?: number;
  /** Errors the page has reported so far (the caller listens for them). */
  errors: () => string[];
}

export interface FingerResult {
  where: string;
  failures: Failure[];
  notes: Note[];
  /** How many real touches were made. */
  touches: number;
  ms: number;
}

/** One way of pressing. A one-frame tap is what the others are compared with. */
interface Way {
  name: string;
  rule: 12 | 13;
  /** Asked of every thing, or once for each sort of thing. */
  every: boolean;
  press(f: Finger, at: Point): Promise<void>;
}

/** The longest a screen is watched for a press to show, before the machine's patience. */
const SHOWS_WITHIN_MS = 2000;
/** How long a screen that showed nothing is given before "nothing happened" is believed. */
const NOTHING_MS = 120;
/** How many things she is asked for, at most, before the child who does what is asked gives up. */
const FOLLOW_PRESSES = 40;

/**
 * Rule 14, one finger resting on `rest` while a second taps `tap` and lifts, and then the first
 * lifts: the order the two presses take effect in. On a screen that acts when the finger lands the
 * resting finger's press is first; on one that acts on the lift the tap is first, because it is
 * lifted first. The order is known, so only that order passes: a screen that slid from one to the
 * other is seen wherever the order shows.
 */
export const restingOrder = <T>(acts: PressActs, rest: T, tap: T): [T, T] => (acts === 'land' ? [rest, tap] : [tap, rest]);

/** Two frames of the page: what a touch set going has been drawn. */
const frames = (page: Page): Promise<void> => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/** Rules 4 and 5 of the screen as it stands: can every square and button be reached, and is it big enough. */
async function reachOf(page: Page, table: FingerTable, where: string): Promise<Failure[]> {
  const N = table.numbers;
  const out: Failure[] = [];
  const fail = (rule: number, what: string, found: string, worst?: Record<string, number>) => out.push({ part: 'finger', rule, who: 'measure', where, what, found, ...(worst ? { worst, slack: 0 } : {}) });
  const reached = await reach(page, table.root, table.groups, table.mayCover);
  for (const r of reached) {
    if (!r.missed.length) continue;
    const m = r.missed[0];
    fail(4, `${r.group} ${r.group === 'square' ? r.n : r.name}`, `"${r.name}": ${r.missed.length} of its 5 points belong to something else; the point ${m.x},${m.y} belongs to "${m.hit}"`, { 'points lost': r.missed.length });
  }
  for (const group of Object.keys(table.groups)) {
    const bad = reached.filter((r) => r.group === group && (r.w < N.smallest || r.h < N.smallest || !r.inside));
    if (!bad.length) continue;
    const small = bad.reduce((a, b) => (Math.min(b.w, b.h) < Math.min(a.w, a.h) ? b : a));
    const outside = bad.filter((r) => !r.inside).length;
    const said = `the smallest is "${small.name}" at ${small.w} by ${small.h} px` + (outside ? `; ${outside} not wholly inside the window` : '');
    // The squares are all one size: one line for them, and one line for each button.
    if (group === 'square') fail(5, 'the squares', `${bad.length} of ${reached.filter((r) => r.group === group).length} squares: ${said}`, { squares: bad.length });
    else for (const r of bad) fail(5, `${group} ${r.name}`, `${r.w} by ${r.h} px` + (r.inside ? '' : ', not wholly inside the window'));
  }
  return out;
}

/**
 * Rules 4 and 5 alone, in each of the states, on one page: for a second window size, where only
 * what depends on the size is asked again.
 */
export async function runReach(page: Page, table: FingerTable, starts: readonly string[], opts: { size: string }): Promise<FingerResult[]> {
  const out: FingerResult[] = [];
  for (const [i, start] of starts.entries()) {
    const began = Date.now();
    const where = `${opts.size} ${start}`;
    if (i === 0) await table.open(page, start);
    else await table.again(page, start);
    await frames(page);
    out.push({ where, failures: await reachOf(page, table, where), notes: [], touches: 0, ms: Date.now() - began });
  }
  return out;
}

export async function runFingerPart(page: Page, table: FingerTable, start: string, opts: FingerOpts): Promise<FingerResult> {
  const began = Date.now();
  const where = `${opts.size} ${start}`;
  const N = table.numbers;
  const patience = opts.patience ?? 1;
  const failures: Failure[] = [];
  const notes: Note[] = [];
  let touches = 0;
  const fail = (rule: number, who: string, what: string | undefined, found: string, things?: string[]) => failures.push({ part: 'finger', rule, who, where, ...(what === undefined ? {} : { what }), ...(things ? { things } : {}), found });
  const note = (rule: number, text: string) => notes.push({ part: 'finger', rule, where, text });

  await table.open(page, start);
  const f = await finger(page);
  await frames(page);
  const first = await table.see(page);

  // Rules 4 and 5: every square and button, as it stands when the screen opens.
  failures.push(...(await reachOf(page, table, where)));

  /**
   * Read the screen once a press has shown. It waits for the thing itself: the page draws, then
   * the screen is read until two readings are the same. Only a screen that still looks as it did
   * before the press is given a short fixed wait, to believe that nothing happened.
   */
  const settled = async (was?: string): Promise<Seen> => {
    await frames(page);
    let seen = await table.see(page);
    const until = Date.now() + SHOWS_WITHIN_MS * patience;
    while (Date.now() < until) {
      await frames(page);
      const next = await table.see(page);
      const same = next.look === seen.look;
      seen = next;
      if (same) break;
    }
    if (was !== undefined && seen.look === was) {
      await page.waitForTimeout(NOTHING_MS * patience);
      seen = await table.see(page);
    }
    return seen;
  };
  /**
   * A fresh table for the next press. A press that left the screen as a fresh table shows it needs
   * no new one (most buttons on an empty table), which saves most of the openings.
   */
  let clean: boolean | null = null;
  const fresh = async (hand: boolean) => {
    if (clean === hand) return;
    await table.again(page, start);
    if (hand) await table.ready(page, start);
    clean = hand;
  };
  const base = new Map<boolean, string>();
  for (const hand of [false, true]) {
    clean = null;
    await fresh(hand);
    base.set(hand, (await settled()).look);
  }
  /** The screen after a press, on a fresh table. */
  const after = async (hand: boolean, act: () => Promise<void>): Promise<string> => {
    await fresh(hand);
    await act();
    const look = (await settled(base.get(hand))).look;
    clean = look === base.get(hand) ? hand : null;
    return look;
  };
  const at = (id: string): Placed | undefined => first.things.find((t) => t.id === id);

  // Rules 12 and 13: each way of pressing, on a fresh table each time, against the one-frame tap.
  // A press that slides a little is asked of every thing; the held presses once for each sort of thing.
  const ways: Way[] = [
    ...N.holdsMs.map((ms): Way => ({ name: `a press held ${ms} ms`, rule: 12, every: false, press: (g, p) => g.hold(p, ms) })),
    ...N.slidesPx.filter((px) => px < N.slideIsPressPx).map((px): Way => ({ name: `a press that slides ${px} px`, rule: 13, every: true, press: (g, p) => g.slide(p, { x: p.x + px, y: p.y }) })),
  ];
  const aims = await table.aims(page, start);
  const tried: { thing: Placed; as: string; sort: string; hand: boolean; held: boolean }[] = [];
  const sorts = new Set<string>();
  for (const thing of first.things.filter((t) => t.role !== 'square' && !t.off)) {
    const sort = table.sort(thing);
    tried.push({ thing, as: table.label(thing), sort, hand: false, held: !sorts.has(sort) });
    sorts.add(sort);
  }
  // The second aim is another square of the first one's sort.
  for (const [i, a] of aims.entries()) if (at(a.id)) tried.push({ thing: at(a.id)!, as: a.as, sort: 'a square', hand: true, held: i !== 1 });
  const tapLook = new Map<string, string>();
  /** The things of one sort that one way of pressing failed on, and whether it did nothing at all on every one. */
  const lost = new Map<string, { rule: number; way: string; sort: string; on: string[]; nothing: boolean }>();
  for (const { thing, as, sort, hand, held } of tried) {
    const tap = await after(hand, () => f.tap(thing));
    touches++;
    tapLook.set(thing.id, tap);
    for (const way of ways) {
      if (!way.every && !held) continue;
      const look = await after(hand, () => way.press(f, thing));
      touches++;
      if (look === tap) continue;
      const line = lost.get(way.name + sort) ?? { rule: way.rule, way: way.name, sort, on: [], nothing: true };
      line.on.push(as);
      line.nothing &&= look === base.get(hand);
      lost.set(way.name + sort, line);
    }
  }
  // One line a sort, and the line names the things: a thing that fails and is not named on the list is a new failure.
  for (const { rule, way, sort, on, nothing } of lost.values()) fail(rule, 'finger', `${way} on ${sort}`, 'it did not leave the screen as a one-frame tap does' + (nothing ? ': it did nothing' : ''), [...on].sort());

  // Rule 13: a slide across squares does one clear thing; a piece dragged from the tools lands.
  const [aim, other] = aims.map((a) => at(a.id));
  if (aim) {
    const squares = first.things.filter((t) => t.role === 'square');
    const middle = squares.reduce((sum, s) => sum + s.x, 0) / squares.length;
    for (const px of N.slidesPx.filter((p) => p >= N.slideIsPressPx)) {
      const look = await after(true, () => f.slide(aim, { x: aim.x + (aim.x < middle ? px : -px), y: aim.y }));
      touches++;
      if (look === base.get(true)) fail(13, 'finger', `a ${px} px slide across squares`, `it began on ${aims[0].as}, crossed into the next ${px > aim.w * 1.5 ? 'squares' : 'square'} and did nothing`);
    }
    const dragId = await table.drag(page, start);
    const piece = dragId ? at(dragId) : undefined;
    if (piece) {
      const look = await after(false, () => f.slide(piece, aim, { stepPx: 24 }));
      touches++;
      if (look === base.get(false)) fail(13, 'finger', 'a piece dragged onto a square', `${table.label(piece)} dragged onto ${aims[0].as} did nothing`);
    }

    // Rule 14: every finger is its own. Each case must leave the screen as the same presses made one after the other.
    const taps = (...points: Point[]) => async () => {
      for (const p of points) {
        const was = (await table.see(page)).look;
        await f.tap(p);
        await settled(was);
      }
    };
    const two = async (what: string, hand: boolean, act: () => Promise<void>, ...orders: Point[][]) => {
      const got = await after(hand, act);
      touches += 2;
      const wanted: string[] = [];
      for (const order of orders) wanted.push(await after(hand, taps(...order)));
      if (!wanted.includes(got)) fail(14, 'finger', what, `it did not leave the screen as the same presses made one after the other do${orders.length === 1 ? `, in the order they ${table.pressActs === 'land' ? 'landed' : 'lifted'}` : ''}` + (got === base.get(hand) ? ': both were lost' : ''));
    };
    if (other) {
      // The order of these two is known (restingOrder); of two fingers that land together it is not, so either passes.
      await two('a finger rests on a square, a second taps a square', true, () => f.second(other, aim), restingOrder<Point>(table.pressActs, other, aim));
      if (piece) await two('a finger rests on a square, a second taps a tool', false, () => f.second(other, piece), restingOrder<Point>(table.pressActs, other, piece));
      await two('two fingers land on two squares together', true, () => f.together(aim, other, 150), [aim, other], [other, aim]);
    }
    const rest = await restingPlace(page, table.root);
    if (rest) await two('a hand rests beside the table, a finger taps a square', true, () => f.second(rest, aim), [aim]);
    else note(14, 'no place beside the table to rest a hand: every point of its edge is a button');

    // Rule 15: two taps are one tap.
    for (const gap of N.doubleTapMs) {
      const got = await after(true, () => f.doubleTap(aim, gap));
      touches += 2;
      if (got !== tapLook.get(aim.id)) fail(15, 'finger', `two taps ${gap ? gap + ' ms apart' : 'with no wait between'} on ${aims[0].as}`, 'the second tap changed the screen again');
    }
  } else note(13, 'no square worth pressing in this state: rules 13, 14 and 15 were not asked');

  /** Rule 2: one press of the button that leaves, as a finger presses it. True when the screen closed. */
  const leaves = async (who: string, when: string): Promise<boolean> => {
    const seen = await table.see(page);
    const leave = seen.things.find((t) => t.role === 'leave');
    if (!leave) {
      fail(2, who, undefined, `${when} there is no button that leaves`);
      return false;
    }
    await f.hold(leave, 150);
    touches++;
    const until = Date.now() + N.leaveWithinMs * patience;
    let open = true;
    while (open && Date.now() < until) {
      await frames(page);
      open = (await table.see(page)).state.open;
    }
    if (open) fail(2, who, undefined, `${when}, one press of ${table.label(leave)} did not close it within ${N.leaveWithinMs / 1000} s`);
    return !open;
  };

  // Rule 2, in a wait: she does what the screen asks, and when the screen then makes her wait, she leaves.
  clean = null;
  await fresh(false);
  let seen = await table.see(page);
  if (seen.state.guided) {
    let followed = 0;
    while (seen.state.open && !seen.state.busy && followed < FOLLOW_PRESSES) {
      const next = seen.things.find((x) => x.asked && x.role === 'tool' && x.id !== seen.state.tool) ?? seen.things.find((x) => x.asked && x.role === 'square') ?? seen.things.find((x) => x.asked && x.id !== seen.state.tool);
      if (!next) break;
      const was = seen.look;
      await f.hold(next, 150);
      followed++;
      seen = await settled(was);
    }
    touches += followed;
    if (seen.state.busy) {
      if (await leaves('leave-in-a-wait', `in the wait after what was asked was done (${followed} presses)`)) note(2, `asked in the wait after what was asked was done (${followed} presses): the button that leaves closed the screen`);
    }
    else if (followed >= FOLLOW_PRESSES) fail(2, 'leave-in-a-wait', undefined, `doing what the screen asks never came to an end (${followed} presses), so leaving in the wait after it could not be tried`);
    else note(2, `leaving in a wait was not asked: after ${followed} presses the screen asked for nothing more and did not wait`);
  }
  // Rule 2, while something moves: the button that sets it going, then at once the button that leaves.
  clean = null;
  await fresh(false);
  seen = await table.see(page);
  const go = seen.things.find((t) => t.tags.includes('go') && !t.off);
  if (go) {
    await f.tap(go);
    touches++;
    await frames(page);
    if ((await table.see(page)).state.moving) {
      if (await leaves('leave-while-moving', `just after ${table.label(go)}, while it was still moving`)) note(2, `asked just after ${table.label(go)}, while it was still moving: the button that leaves closed the screen`);
    }
    else note(2, `leaving while something moves was not asked: nothing was moving just after ${table.label(go)}`);
  }

  // Rules 2, 26 and 27: the blind child with real fingers, then home.
  const presses = opts.presses ?? N.leaveAfter;
  const rng = seeded(mixSeed(opts.seed ?? 1, where));
  const she = makeChild('blind', rng, presses);
  const how: ((g: Finger, p: Point) => Promise<void>)[] = [(g, p) => g.tap(p), (g, p) => g.tap(p), (g, p) => g.hold(p, 30), (g, p) => g.hold(p, 150), (g, p) => g.slide(p, { x: p.x + 8, y: p.y + 4 })];
  clean = null;
  await fresh(false);
  seen = await table.see(page);
  let made = 0;
  /** The table she builds as she likes, as it was last seen (she may end where the game asks for things, which shows another table). */
  let built: Square[] | undefined;
  while (seen.state.open) {
    if (!seen.state.guided) built = seen.state.squares;
    const id = she.next(seen.things, seen.state);
    const thing = id ? seen.things.find((t) => t.id === id) : undefined;
    if (!thing) break;
    await pick(rng, how)(f, thing);
    made++;
    await frames(page);
    seen = await table.see(page);
  }
  touches += made;
  if (seen.state.open) {
    const last = (await settled()).state;
    if (!last.guided) built = last.squares;
    if ((await leaves('blind', `after ${made} presses`)) && built) {
      const kept = await table.kept(page);
      if (!kept) note(27, 'not asked: the table she builds as she likes could not be shown after the page was loaded again');
      else if (!sameSquares(built, kept)) {
        const differ = built.filter((q, i) => !sameSquares([q], [kept[i] ?? { kind: '?', rot: 0, marks: [] }])).length;
        fail(27, 'blind', undefined, `after ${made} presses, the button that leaves and a new load of the page, ${differ} of ${built.length} squares are not as she left them`);
      } else note(27, `kept: ${built.filter((q) => q.kind).length} pieces came back after a new load of the page`);
    } else if (!built) note(27, 'not asked: she never saw the table she builds as she likes');
  } else fail(2, 'blind', undefined, `the screen closed by itself after ${made} presses, none of them on the button that leaves`);

  const errors = opts.errors();
  if (errors.length) fail(26, 'finger', undefined, `${errors.length} page error(s); the first: ${errors[0].slice(0, 200)}`);
  note(26, `${touches} real touches in ${Math.round((Date.now() - began) / 1000)} s; ${errors.length} page errors`);
  await f.done();
  return { where, failures, notes, touches, ms: Date.now() - began };
}

/**
 * Report 24, "name it": a picture of each button with a number and no name (sheet.html), and the
 * names kept apart (key.json), for a reader who is not told them. Never fails the check. The
 * screen must be open.
 */
export async function nameSheet(page: Page, table: FingerTable, dir: string): Promise<void> {
  mkdirSync(dir, { recursive: true });
  const seen = await table.see(page);
  const buttons = seen.things.filter((t) => t.role !== 'square');
  const key: Record<string, string> = {};
  const show = (shown: boolean) =>
    page.evaluate(
      ({ selector, shown }) => {
        if (selector) for (const el of document.querySelectorAll<HTMLElement>(selector)) el.style.visibility = shown ? '' : 'hidden';
      },
      { selector: table.words ? `${table.root} ${table.words}` : '', shown },
    );
  await show(false);
  for (const [i, b] of buttons.entries()) {
    const file = `${i + 1}.png`;
    await page.screenshot({ path: `${dir}/${file}`, clip: { x: b.x - b.w / 2, y: b.y - b.h / 2, width: b.w, height: b.h } });
    key[file] = b.name;
  }
  await show(true);
  await page.screenshot({ path: `${dir}/whole.png` });
  writeFileSync(`${dir}/key.json`, JSON.stringify(key, null, 2) + '\n');
  const cards = buttons.map((_, i) => `<figure><img src="${i + 1}.png" alt=""><figcaption>${i + 1}</figcaption></figure>`).join('\n');
  writeFileSync(
    `${dir}/sheet.html`,
    `<!doctype html><meta charset="utf-8"><title>Name it: ${table.name}</title>\n<style>body{font:16px sans-serif;margin:24px}main{display:flex;flex-wrap:wrap;gap:16px}figure{margin:0;text-align:center}img{display:block;border:1px solid #ccc}</style>\n<h1>Name it</h1><p>What does each button do? Write a name for each number, then compare with key.json. Four in five right is the mark (rule 24).</p>\n<main>\n${cards}\n</main>\n`,
  );
}
