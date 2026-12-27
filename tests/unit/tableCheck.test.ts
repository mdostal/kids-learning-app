/*
 * The table check (tools/table, docs/dev.md "The table check"): its core on a toy table and on the
 * train table, and the train's two parts that need no browser against tools/table/known/train.json.
 * These tests hold the check's own promises: the core knows no game, the list is the same whichever
 * children are made up, the list is exact and only gets shorter, and a listed line hides nothing.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { LinePlayer, type Line } from '../../src/core/lines';
import { markStudio } from '../../src/ui/studioRack';
import { runCheck, type CheckResult } from '../../tools/table/core/check';
import { CHILDREN, coverers, makeChild } from '../../tools/table/core/children';
import { fakeClock } from '../../tools/table/core/clock';
import { cutsItself, heardInFull, lockOf, sit, tooOften } from '../../tools/table/core/judge';
import { restingOrder } from '../../tools/table/core/fingerPart';
import { compare, isExact, knownText, notAskedText, readKnown, settleKnown, shrunk, takeFirstList, type KnownFile } from '../../tools/table/core/known';
import { Tally } from '../../tools/table/core/rulesPart';
import { seeded } from '../../tools/table/core/rng';
import { allRules, RULES } from '../../tools/table/core/rules';
import { keyOf, type Failure, type Press, type PressActs, type Said } from '../../tools/table/core/types';
import { train } from '../../tools/table/train/adapter';
import { clipMs } from '../../tools/table/train/clips';
import { openDialog } from '../../tools/table/train/dialog';
import { RIDE, TRAIN_RULES, trainRules } from '../../tools/table/train/rules';
import { logSpeech } from '../../tools/table/train/speechLog';
import type { TrainState } from '../../tools/table/train/starts';
import { toy, toyFingers } from './tableToy';

const ROOT = resolve(__dirname, '../..');
const KNOWN_FILE = resolve(ROOT, 'tools/table/known/train.json');
const KNOWN = (JSON.parse(readFileSync(KNOWN_FILE, 'utf8')) as KnownFile).failures;
const SEEDS = [1, 2, 3, 4, 5];
// The dialog part is about 30 s a run on a quiet machine, and the machine is seldom quiet.
const SLOW = 1_800_000;
const keys = (list: readonly Failure[]) => list.map(keyOf).sort();
const of = (r: CheckResult, rule: number | string, who?: string) => r.failures.filter((f) => f.rule === rule && (!who || f.who === who));

/** The train's check for each seed, run once and kept. */
const runs = new Map<number, CheckResult>();
const trainRun = (seed: number): CheckResult => {
  if (!runs.has(seed)) runs.set(seed, runCheck(train, { seed }));
  return runs.get(seed)!;
};

describe('the table check: its core knows no game', () => {
  const dir = resolve(ROOT, 'tools/table/core');
  const files = readdirSync(dir).filter((f) => /\.(ts|mjs)$/.test(f));

  it('imports nothing from the game, and nothing from outside its own folder', () => {
    expect(files.length).toBeGreaterThan(8);
    // Node, a bare page for the dialog part, the browser driver for the finger part, and the one thing that loads TypeScript with no build.
    const tools = ['jsdom', '@playwright/test', 'vite'];
    for (const file of files) {
      const text = readFileSync(resolve(dir, file), 'utf8');
      const froms = [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
      for (const from of froms) {
        const own = /^\.\/[\w-]+(\.mjs)?$/.test(from);
        expect(own || /^node:/.test(from) || tools.includes(from), `${file} imports ${from}`).toBe(true);
      }
    }
  });

  it('says no word of the train table: no train, ride, rubber, lesson, Ramble or Calm Mode', () => {
    for (const file of [...files.map((f) => resolve(dir, f)), resolve(ROOT, 'tools/table/check.mjs')]) {
      const text = readFileSync(file, 'utf8');
      const found = text.match(/\b(trains?|rides?|rubber|lessons?|ramble)\b|calm mode|kids-learning-app/gi);
      expect(found, `${file} says ${found?.join(', ')}`).toBeNull();
    }
  });

  it('a toy table with no faults breaks no rule, in either part', () => {
    const r = runCheck(toy());
    expect(r.failures).toEqual([]);
    expect(r.rules!.sittings).toBeGreaterThan(50);
    expect(r.dialog!.sittings).toBeGreaterThan(50);
  });

  it('the list of rules is the core rules and the rules a game adds, in the order of their numbers', () => {
    const all = allRules(TRAIN_RULES);
    expect(all.filter((r) => typeof r.n === 'number').map((r) => r.n)).toEqual(Array.from({ length: 27 }, (_, i) => i + 1));
    expect(all.slice(27).map((r) => r.n)).toEqual(['names', 'keys']);
    expect(RULES.some((r) => [16, 17, 18, 19].includes(r.n as number))).toBe(false);
    expect(all.filter((r) => r.report).map((r) => r.n)).toEqual([21, 24]);
  });
});

describe('the table check: what the fixed probes catch on a toy table', () => {
  it('the wait after what was asked: a line with how long it was and how many presses it swallowed', () => {
    const [line] = of(runCheck(toy({ lockMs: 5000 }), { parts: ['dialog'] }), 3, 'follower');
    expect(line).toMatchObject({ where: 'task', worst: { 'wait s': 5, 'unanswered presses': 4 } });
    // A wait that never ends is watched for thirty seconds and no longer.
    const [endless] = of(runCheck(toy({ lockMs: 1e9 }), { parts: ['dialog'] }), 3, 'follower');
    expect(endless.worst!['wait s']).toBe(30);
    expect(endless.found).toContain('still waiting');
  });

  it('every line about a wait carries its numbers, whichever probe met it', () => {
    const waits = runCheck(toy({ lockMs: 5000 }), { parts: ['dialog'] }).failures.filter((f) => f.rule === 3);
    expect(waits.map((f) => f.who)).toContain('each-in-turn');
    for (const f of waits) expect(Object.keys(f.worst ?? {}), f.who).toEqual(['wait s', 'unanswered presses']);
  });

  it('the button that leaves is pressed in that wait, and while something is moving', () => {
    const fine = runCheck(toy({ lockMs: 5000 }), { parts: ['dialog'] });
    expect(of(fine, 2)).toEqual([]);
    const inWait = runCheck(toy({ lockMs: 5000, noLeaveInWait: true }), { parts: ['dialog'] });
    expect(keys(of(inWait, 2))).toEqual(['dialog | 2 | leave-in-a-wait | task | ']);
    const moving = runCheck(toy({ noLeaveWhileMoving: true }), { parts: ['dialog'] });
    expect(of(moving, 2, 'leave-while-moving').map((f) => f.where).sort()).toEqual(['empty', 'full', 'task']);
  });

  it('rule 25 is the same child with the reduced setting off and on: only what differs is listed', () => {
    const r = runCheck(toy({ deadGoWhenReduced: true }), { parts: ['dialog'] });
    // Go is dead with the setting on only: no line of rule 11, and lines of rule 25 that say which rule.
    expect(of(r, 11)).toEqual([]);
    const lines = of(r, 25);
    expect(new Set(lines.map((f) => f.what))).toEqual(new Set(['rule 11: Go']));
    expect(lines.every((f) => f.found.startsWith('only with Quiet Mode on'))).toBe(true);
    // A fault that is there with the setting off as well is not rule 25's.
    const both = runCheck(toy({ chattyWiper: true }), { parts: ['dialog'] });
    expect(of(both, 6, 'over-and-over').map((f) => f.what)).toEqual(['toy.wipe']);
    expect(of(both, 25)).toEqual([]);
  });

  it('what only a made-up child meets by chance is a figure, never a line', () => {
    const r = runCheck(toy({ rareSoundOnly: true }), { parts: ['dialog'] });
    expect(of(r, 10)).toEqual([]);
    expect(r.unasked.some((f) => f.rule === 10 && f.found.startsWith('met by chance'))).toBe(true);
  });

  it('what is asked of a whole sitting is a line whoever the child is: a table that is not kept', () => {
    const r = runCheck(toy({ forgets: true }));
    expect(new Set(of(r, 27).map((f) => f.part))).toEqual(new Set(['rules', 'dialog']));
  });

  it('one sitting can be played again alone, press by press', () => {
    const lines: string[] = [];
    const r = runCheck(toy({ lockMs: 5000 }), { parts: ['dialog'], only: { who: 'follower', state: 'task', child: 0 }, trace: (l) => lines.push(l) });
    expect(r.dialog!.sittings).toBe(2);
    expect(lines[0]).toBe('follower 1, on the dialog, opened in task');
    // The dot, the square it is asked on, and four presses in the wait of five seconds.
    expect(lines.filter((l) => /^ {2}press/.test(l))).toHaveLength(6);
    expect(lines[1]).toContain('dot "dot"');
    expect(lines.some((l) => l.includes('NO ANSWER'))).toBe(true);
    expect(lines.at(-1)).toContain('FAILS rule 3');
  });
});

describe('the table check: the made-up children', () => {
  const play = (kind: (typeof CHILDREN)[number], seed: number, nth = 1) => {
    const table = train.seat('free-empty');
    const she = makeChild(kind, seeded(seed), 60, nth);
    return sit(table, (things, state) => she.next(things, state), { everyMs: 0 }).map((p) => p.thing.id);
  };

  it('the same seed plays the same child, and another seed another', () => {
    for (const kind of ['table-tapper', 'row-layer', 'blind'] as const) {
      expect(play(kind, 7), kind).toEqual(play(kind, 7));
      expect(play(kind, 7), kind).not.toEqual(play(kind, 8));
    }
  });

  it('the table tapper never touches the rack; the row layer takes the line piece and lays whole rows', () => {
    expect(play('table-tapper', 3).every((id) => id.startsWith('square '))).toBe(true);
    const row = play('row-layer', 3);
    expect(row[0]).toBe('rack track');
    expect((row.length - 1) % 8).toBe(0);
  });

  it('the coverers are not left to chance: between them they take every track piece, in every order', () => {
    const n = coverers(train.seat('free-empty').things());
    // The rack's five track pieces (Track, Switch, Bridge, Tunnel, Chime), each in three orders.
    expect(n).toBe(15);
    const plays = Array.from({ length: n }, (_, i) => play('coverer', 99, i + 1));
    expect(new Set(plays.map((p) => p[0]))).toEqual(new Set(['track', 'bridge', 'tunnel', 'chime', 'switch'].map((p) => 'rack ' + p)));
    // Three orders for each piece: by rows, by columns, and back and forth.
    expect(new Set(plays.map((p) => p.slice(0, 12).join(','))).size).toBe(15);
    expect(plays.every((p) => new Set(p.filter((id) => id.startsWith('square '))).size === 40)).toBe(true);
    // The seed changes nothing she covers with.
    expect(play('coverer', 1, 5).slice(0, 41)).toEqual(play('coverer', 2, 5).slice(0, 41));
  });

  it('the blind child never presses the button that leaves', () => {
    const t = openDialog('free-empty', { calm: true });
    try {
      const she = makeChild('blind', seeded(5), 200);
      const pressed = sit(t, (things, state) => she.next(things, state), { everyMs: 1000 });
      expect(pressed).toHaveLength(200);
      expect(pressed.some((p) => p.thing.role === 'leave')).toBe(false);
      expect(pressed.some((p) => p.thing.role === 'control')).toBe(true);
    } finally {
      t.dispose();
    }
  });
});

describe('the table check on the train table: the same list whichever children are made up', () => {
  afterEach(() => document.body.replaceChildren());

  it('seeds 1 to 5 give one list, and it is the known list', () => {
    const listed = keys(KNOWN);
    for (const seed of SEEDS) {
      const r = trainRun(seed);
      const compared = compare(r.failures, KNOWN, () => true, r.unasked);
      // Nothing new, no number worse, and no listed line passes.
      expect(isExact(compared), `seed ${seed}`).toBe(true);
      // What the seed found is the list, but for the lines whose case its children did not come to.
      expect([...keys(r.failures), ...keys(compared.notAsked)].sort(), `seed ${seed}`).toEqual(listed);
    }
    // "Not asked" must not hide a dead line: every listed line is asked, and found failing, under one of the seeds at least.
    const asked = new Set(SEEDS.flatMap((seed) => keys(trainRun(seed).failures)));
    expect(listed.filter((key) => !asked.has(key)), 'listed lines that no seed asked: take them off, or make their case one a child comes to').toEqual([]);
  }, SLOW);

  it('a rule about how something she set going ends is asked only of a child who comes to that end', () => {
    // Rule 19 is about a ride that ends at a loose end. Each seed says, child by child, whether it was asked.
    const line = KNOWN.find((f) => f.part === 'dialog' && f.rule === 19 && f.who === 'row-layer');
    if (!line) return;
    for (const seed of SEEDS) {
      const r = trainRun(seed);
      const found = r.failures.find((f) => keyOf(f) === keyOf(line));
      const quiet = r.unasked.find((f) => keyOf(f) === keyOf(line));
      // One or the other, never both and never neither: asked and failing, or not asked.
      expect(!!found !== !!quiet, `seed ${seed}`).toBe(true);
      // The count is of the children it was asked of.
      if (found) expect(found.found, `seed ${seed}`).toMatch(/^\d+ of \d+ row-layers in free-empty; child \d+: the ride ended at a loose end/);
      else expect(quiet!.found, `seed ${seed}`).toContain('not asked');
    }
  }, SLOW);

  it('the rules part plays every child it says it plays', () => {
    const { rules } = trainRun(1);
    // Two lessons of 300 table tappers; an empty table of 300 tappers, 300 row layers, 15 coverers and 2000 blind children; a full one of 300 and 300.
    expect(rules!.sittings).toBe(600 + 300 + 300 + 15 + RIDE.blindChildren + 600);
    for (const f of rules!.failures) {
      expect(CHILDREN as readonly string[]).toContain(f.who);
      expect(f.seed).toBeGreaterThan(0);
    }
    // Rule 21 is a report: how the table tapper gets through each lesson.
    expect(rules!.notes.filter((n) => n.rule === 21).map((n) => n.where)).toEqual(['lesson-1', 'lesson-2']);
  }, SLOW);

  it('a covered table is asked for a whole line: eight, or a column of five in a piece that only runs straight laid by columns (ruling R25)', () => {
    const start = train.starts.find((x) => x.id === 'free-empty')!;
    const things = Array.from({ length: 40 }, (_, at) => ({ id: `square ${at}`, role: 'square', col: at % 8, row: Math.floor(at / 8), tags: [] }));
    const covered = (chose: string, how: string, ride: number) => {
      const table = { things: () => things, ride: () => Array.from({ length: ride }, (_, at) => at), joinsAlong: () => 0 };
      const played = [{ thing: things[0], after: { tool: chose } }];
      return trainRules.onRules!({ kind: 'coverer', start, table, played, chose, how } as unknown as Parameters<NonNullable<typeof trainRules.onRules>>[0]).findings;
    };
    for (const piece of ['rack bridge', 'rack tunnel', 'rack chime']) {
      expect(covered(piece, 'by columns', 5)).toEqual([]);
      // Short of its column, and in rows short of eight, it still fails. The line names the piece and the way, so another way falling short is a new line.
      expect(covered(piece, 'by columns', 4)).toMatchObject([{ rule: 17, what: `covered in ${piece}, by columns`, worst: { 'squares short': 1 } }]);
      expect(covered(piece, 'by rows', 5)).toMatchObject([{ what: `covered in ${piece}, by rows`, worst: { 'squares short': 3 } }]);
    }
    // Track bends, so its columns join: it is asked for eight either way.
    expect(covered('rack track', 'by columns', 5)).toMatchObject([{ worst: { 'squares short': 3 } }]);
    expect(covered('rack track', 'by columns', 8)).toEqual([]);
    // Today every covering has its line, whichever children are made up.
    for (const seed of SEEDS) expect(trainRun(seed).failures.filter((f) => f.rule === 17), `seed ${seed}`).toEqual([]);
  }, SLOW);

  it('rule 17 asks a whole line of eight after a covered table, and one verdict of the blind children', () => {
    expect(RIDE.afterCover).toBe(8);
    // The blind children are asked as one verdict for a state (75 in 100 with a ride of three squares). Since the
    // press rules joined what she lays (story tt-03) that verdict is met: it is a figure of the report, not a line.
    for (const seed of SEEDS) {
      const { rules } = trainRun(seed);
      expect(rules!.failures.filter((f) => f.rule === 17 && f.who === 'blind'), `seed ${seed}`).toEqual([]);
      expect(rules!.notes.filter((n) => n.rule === 17 && n.where === 'free-empty' && /blind: the ride is 3 squares or more for \d+ in 100/.test(n.text)), `seed ${seed}`).toHaveLength(1);
    }
  }, SLOW);

  it('the dialog part leaves the page as it found it', () => {
    trainRun(1);
    expect(document.querySelector('dialog')).toBeNull();
    expect(Math.abs(Date.now() - new Date().getTime())).toBeLessThan(1000);
  }, SLOW);

  it('every listed line is about a rule of the list, in a part that asks it', () => {
    expect(KNOWN.length).toBeGreaterThan(0);
    expect(new Set(KNOWN.map(keyOf)).size).toBe(KNOWN.length);
    const rules = allRules(TRAIN_RULES);
    for (const f of KNOWN) {
      const rule = rules.find((r) => String(r.n) === String(f.rule));
      expect(rule && !rule.report && rule.parts.includes(f.part), keyOf(f)).toBe(true);
      // A line about a wait says how long and how many presses, so that a longer wait cannot hide behind it.
      if (f.rule === 3) expect(Object.keys(f.worst ?? {}), keyOf(f)).toEqual(['wait s', 'unanswered presses']);
    }
  });
});

describe('the table check: the train dialog in a bare page', () => {
  afterEach(() => document.body.replaceChildren());

  it('records every line said, when it began and what cut it, through the speech log', () => {
    const t = openDialog('lesson-1', { calm: true });
    try {
      t.wait(1000);
      // Say again while the cue is being said: the cue is said again, over itself.
      t.press('bar say');
      t.wait(500);
      t.press('bar say');
      t.wait(20_000);
      const said = t.speech();
      expect(said.map((l) => l.id)).toEqual(['train.straight', 'train.straight', 'train.straight']);
      expect(said.map((l) => l.startedAt)).toEqual([0, 1000, 1500]);
      expect(said.map((l) => l.cutBy)).toEqual(['train.straight', 'train.straight', undefined]);
      expect(said[2].endedAt).toBeGreaterThan(said[2].startedAt + 3000);
      // How often: three starts within ten seconds is rule 6; the first hearing cut is rule 8.
      expect(tooOften(said, 10_000, 2)).toHaveLength(1);
      expect(heardInFull(said, ['train.straight'])).toHaveLength(1);
      expect(cutsItself(said, [1000, 1500], 1000)).toEqual([]);
    } finally {
      t.dispose();
    }
  });

  it('a line takes as long as its recorded clip, not as long as its words', () => {
    const bridge = LINES.get('train.bridge')!.text;
    // The bridge line is 78 letters and its clip runs over seven seconds; sixteen letters a second would call it five.
    expect(clipMs(bridge)).toBeGreaterThan(6500);
    expect(clipMs(bridge)).toBeLessThan(9000);
    // Words nobody recorded take about as long as they are long.
    expect(clipMs('Words that no voice has ever recorded.')).toBe(600 + 38 * 60);
    const t = openDialog('lesson-1', { calm: true });
    try {
      t.wait(30_000);
      const [first] = t.speech();
      expect(first.endedAt! - first.startedAt).toBe(clipMs(LINES.get('train.straight')!.text));
    } finally {
      t.dispose();
    }
  });

  it('reads the table from the data attributes, and a press is a click on the real button', () => {
    const t = openDialog('free-empty', { calm: true });
    const read = () => t.read() as TrainState;
    try {
      // The engine stands on its home mark (square 16) from the start, and Track is in her hand.
      expect(read()).toMatchObject({ open: true, mode: 'free play', guided: false, tool: 'rack track', busy: false, moving: false, train: 'standing', trainAt: 16 });
      const answer = t.press('square 20');
      expect(answer).toEqual({ seen: true, tone: true, words: [] });
      expect(read().squares[20]).toEqual({ kind: 'straight', rot: 0, to: undefined, marks: [] });
      t.press('square 21');
      const go = t.things().find((x) => x.tags.includes('go'))!;
      expect(go.id).toBe('bar go');
      t.press(go.id);
      // The engine stood on 21 with its wagon on 20, and rides from there; the frames run on the made-up clock.
      expect(read().ride).toEqual({ path: [21, 20], loop: false, loose: true });
      expect(read().moving).toBe(true);
      t.wait(10_000);
      expect(read()).toMatchObject({ moving: false, train: 'standing' });
      expect([20, 21]).toContain(read().trainAt);
      expect(t.kept()!.filter((q) => q.kind).length).toBe(2);
      expect(t.errors()).toEqual([]);
    } finally {
      t.dispose();
    }
  });

  it('a coverer whose press on a square got no answer did not cover the table: rule 17 is not asked of her', () => {
    const start = train.starts.find((x) => x.id === 'free-empty')!;
    // The eighth coverer takes the bridge and goes by columns.
    const cover = (dead: boolean) => {
      const t = openDialog('free-empty', { calm: true });
      try {
        // A square whose press never reaches the table.
        if (dead) document.querySelectorAll<HTMLButtonElement>('dialog.train button.cell')[12].addEventListener('click', (e) => e.stopPropagation());
        const she = makeChild('coverer', seeded(7), 400, 8);
        const played = sit(t, (things, state) => she.next(things, state), { everyMs: 1000 });
        return trainRules.onDialog!({ kind: 'coverer', start, table: t, played, chose: she.chose, how: she.how }).filter((f) => f.rule === 17);
      } finally {
        t.dispose();
      }
    };
    // Five squares, a whole column of a piece that only runs straight (ruling R25): it passes.
    expect(cover(false)).toEqual([]);
    // A square that does nothing leaves a hole, and the ride on a table with a hole says nothing about a covered one:
    // neither passed nor failed. (The dead square itself is rule 11's.)
    const [holed] = cover(true);
    expect(holed).toMatchObject({ what: 'covered in rack bridge, by columns', unasked: true });
    expect(holed.found).toContain('square 12');
  });

  it('a lesson points at what it asks for, and a ride under way says so', () => {
    const lesson = openDialog('lesson-1', { calm: false });
    try {
      const asked = lesson.things().filter((x) => x.asked);
      expect(asked.map((x) => x.role).sort()).toEqual(['square', 'tool']);
      expect(lesson.read().guided).toBe(true);
    } finally {
      lesson.dispose();
    }
    const full = openDialog('free-full', { calm: false });
    try {
      full.press(full.things().find((x) => x.tags.includes('go'))!.id);
      full.wait(500);
      expect(full.read().moving).toBe(true);
      // GO again stops it on the next square.
      full.press(full.things().find((x) => x.tags.includes('go'))!.id);
      full.wait(3000);
      expect(full.read().moving).toBe(false);
    } finally {
      full.dispose();
    }
  });
});

describe('the table check: the known list is exact and only gets shorter', () => {
  const line = (rule: number, what?: string, worst?: Record<string, number>): Failure => ({ part: 'rules', rule, who: 'blind', where: 'free-empty', what, seed: 1, found: 'x', ...(worst ? { worst } : {}) });
  const dir = mkdtempSync(join(tmpdir(), 'table-known-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('a failure that is not listed is new, and a listed line that now passes is gone', () => {
    const known = [line(16), line(17)];
    expect(isExact(compare([line(16), line(17)], known, () => true))).toBe(true);
    expect(compare([line(16), line(17), line(20)], known, () => true).fresh).toEqual([line(20)]);
    expect(compare([line(16)], known, () => true).gone).toEqual([line(17)]);
    // What was seen and the seed are not compared.
    expect(isExact(compare([{ ...line(16), seed: 9, found: 'other words' }, line(17)], known, () => true))).toBe(true);
  });

  it('a listed line that could not be asked this time is not gone', () => {
    expect(compare([], [line(17, 'covered in rack tunnel')], () => true, [line(17, 'covered in rack tunnel')]).gone).toEqual([]);
    // And what could not be asked is never new.
    expect(isExact(compare([], [], () => true, [line(17)]))).toBe(true);
  });

  it('a listed line whose case did not come up is "not asked this run": it stays, it is shown, and the run is not failed for it', () => {
    const known = [line(16), line(19)];
    const quiet = compare([line(16)], known, () => true, [line(19)]);
    expect(quiet.gone).toEqual([]);
    expect(quiet.notAsked).toEqual([line(19)]);
    expect(isExact(quiet)).toBe(true);
    expect(notAskedText(quiet)).toEqual(['  NOT ASKED THIS RUN  rules rule 19, blind, free-empty: its case did not come up, so it has not passed; the line stays']);
    // Asked and passed is gone, as before: nothing about it among what could not be asked.
    const passed = compare([line(16)], known, () => true);
    expect(passed.gone).toEqual([line(19)]);
    expect(passed.notAsked).toEqual([]);
    expect(isExact(passed)).toBe(false);
    // Writing the list shorter leaves a line that was not asked where it is.
    expect(shrunk(known, [line(16)], () => true, [line(19)])).toEqual(known);
    expect(shrunk(known, [line(16)], () => true)).toEqual([line(16)]);
  });

  it('a case some children come to and others do not is counted over those who did', () => {
    const of = () => 12;
    const child = (seed: number, found: string): Failure => ({ part: 'dialog', rule: 19, who: 'layer', where: 'empty', seed, found });
    // Nobody came to it: not asked.
    const none = new Tally();
    for (let seed = 1; seed <= 12; seed++) none.add('layers in empty', child(seed, 'not asked: it did not end there'), { sure: true, unasked: true });
    expect(none.lines(of).failures).toEqual([]);
    expect(none.lines(of).unasked).toHaveLength(1);
    // Three of twelve came to it and failed: a line about those three, whoever was first.
    const some = new Tally();
    for (let seed = 1; seed <= 12; seed++) {
      const asked = seed % 4 === 0;
      some.add('layers in empty', child(seed, asked ? 'nothing marked the square' : 'not asked: it did not end there'), { sure: true, unasked: !asked });
    }
    expect(some.lines(of).unasked).toEqual([]);
    expect(some.lines(of).failures).toEqual([{ ...child(4, ''), found: '3 of 12 layers in empty; child 4: nothing marked the square' }]);
  });

  it('a line that every asked child passes is gone, though some children could not be asked', () => {
    const of = () => 12;
    const child = (seed: number, found: string): Failure => ({ part: 'dialog', rule: 19, who: 'layer', where: 'empty', seed, found });
    const listed = [child(4, 'nothing marked the square')];
    // Whichever comes first, the child who was not asked or the one who was asked and passed.
    for (const order of [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]]) {
      const fixed = new Tally();
      for (const seed of order) {
        if (seed % 4 === 0) fixed.add('layers in empty', child(seed, 'the square was marked'), { sure: true, passed: true });
        else fixed.add('layers in empty', child(seed, 'not asked: it did not end there'), { sure: true, unasked: true });
      }
      const { failures, unasked } = fixed.lines(of);
      // Passing is never a line and never a figure, and the children not asked no longer keep the line.
      expect(failures).toEqual([]);
      expect(unasked).toEqual([]);
      const compared = compare(failures, listed, () => true, unasked);
      expect(compared.gone).toEqual(listed);
      expect(compared.notAsked).toEqual([]);
      expect(isExact(compared)).toBe(false);
    }
    // One child still fails it: the line stays a failure, counted over those who failed.
    const part = new Tally();
    for (let seed = 1; seed <= 12; seed++) {
      if (seed === 4) part.add('layers in empty', child(seed, 'nothing marked the square'), { sure: true });
      else if (seed % 4 === 0) part.add('layers in empty', child(seed, 'the square was marked'), { sure: true, passed: true });
      else part.add('layers in empty', child(seed, 'not asked: it did not end there'), { sure: true, unasked: true });
    }
    expect(part.lines(of).unasked).toEqual([]);
    expect(part.lines(of).failures).toEqual([{ ...child(4, ''), found: '1 of 12 layers in empty; child 4: nothing marked the square' }]);
    expect(isExact(compare(part.lines(of).failures, listed, () => true, part.lines(of).unasked))).toBe(true);
  });

  it('a listed line hides nothing: a number above the listed one by more than a tenth is worse', () => {
    const known = [line(3, undefined, { 'wait s': 10, 'unanswered presses': 9 })];
    const run = (wait: number, unanswered: number) => compare([line(3, undefined, { 'wait s': wait, 'unanswered presses': unanswered })], known, () => true);
    expect(isExact(run(10, 9))).toBe(true);
    expect(isExact(run(11, 9))).toBe(true);
    expect(isExact(run(4, 2))).toBe(true);
    expect(run(12, 9).worse[0].over).toEqual(['wait s: 12 now, 10 listed']);
    expect(run(30, 29).worse[0].over).toHaveLength(2);
    // A line can carry its own slack: none at all, or a few points for a share of made-up children.
    const strict = [{ ...line(22, 'a picture', { buttons: 2 }), slack: 0 }];
    expect(compare([line(22, 'a picture', { buttons: 3 })], strict, () => true).worse).toHaveLength(1);
    const loose = [{ ...line(17, undefined, { short: 2 }), slack: 5 }];
    expect(isExact(compare([line(17, undefined, { short: 7 })], loose, () => true))).toBe(true);
    expect(compare([line(17, undefined, { short: 8 })], loose, () => true).worse).toHaveLength(1);
  });

  it('a run of some parts says nothing about the other parts lines', () => {
    const finger: Failure = { part: 'finger', rule: 12, who: 'finger', where: '1180x820 free-empty', found: 'x' };
    const inRun = (f: Failure) => f.part !== 'finger';
    expect(isExact(compare([line(16)], [line(16), finger], inRun))).toBe(true);
    expect(compare([], [line(16), finger], inRun).gone).toEqual([line(16)]);
  });

  it('writing the list only takes lines off and lowers numbers: it never adds a line or raises a number', () => {
    const known = [line(3, undefined, { 'wait s': 10 }), line(16), line(17)];
    const found = [line(3, undefined, { 'wait s': 6 }), line(17), line(20), line(27)];
    const after = shrunk(known, found, () => true);
    expect(after.map(keyOf)).toEqual([line(3), line(17)].map(keyOf));
    expect(after[0].worst).toEqual({ 'wait s': 6 });
    expect(shrunk(known, [line(3, undefined, { 'wait s': 25 }), line(16), line(17)], () => true)[0].worst).toEqual({ 'wait s': 10 });

    const file = join(dir, 'shrink.json');
    takeFirstList(file, 'about', known, '2026-12-26');
    const settled = settleKnown(file, found, () => true, { shrink: true });
    expect(readKnown(file).failures.map(keyOf)).toEqual([line(3), line(17)].map(keyOf));
    // The two new failures are still new after the writing: the check fails.
    expect(settled.fresh.map(keyOf)).toEqual([line(20), line(27)].map(keyOf));
    expect(settled.gone).toEqual([]);
  });

  it('a first list is taken once: the step refuses when the file is already there', () => {
    const file = join(dir, 'first.json');
    takeFirstList(file, 'about', [line(17), line(16, 'b'), line(16, 'a')], '2026-12-26');
    expect(readKnown(file)).toMatchObject({ about: 'about', taken: '2026-12-26' });
    expect(readKnown(file).failures.map((f) => [f.rule, f.what])).toEqual([[16, 'a'], [16, 'b'], [17, undefined]]);
    const before = readFileSync(file, 'utf8');
    expect(() => takeFirstList(file, 'about', [line(20)], '2026-12-27')).toThrow(/REFUSED/);
    expect(readFileSync(file, 'utf8')).toBe(before);
    // And with no list there is nothing to hold a run against: that is said, not passed over.
    expect(() => settleKnown(join(dir, 'none.json'), [], () => true)).toThrow(/no known list/);
    expect(existsSync(join(dir, 'none.json'))).toBe(false);
  });

  it('is written one line a failure, in one order', () => {
    const text = knownText({ about: 'about' }, [line(17), line(16, 'b'), line(16, 'a')]);
    expect(text.split('\n').filter((l) => l.startsWith('    {'))).toHaveLength(3);
    expect((JSON.parse(text) as KnownFile).failures.map((f) => [f.rule, f.what])).toEqual([[16, 'a'], [16, 'b'], [17, undefined]]);
  });
});

describe('the table check: a finger that rests while a second taps', () => {
  const ways: PressActs[] = ['land', 'lift'];

  it('the order is known: the resting finger first on a screen that acts on landing, the tap first on one that acts on the lift', () => {
    expect(restingOrder('land', 'rest', 'tap')).toEqual(['rest', 'tap']);
    expect(restingOrder('lift', 'rest', 'tap')).toEqual(['tap', 'rest']);
  });

  it('a toy that acts on landing passes when it says so and fails when it says "lift", and the other way round', () => {
    for (const acts of ways) {
      for (const says of ways) {
        const under = toyFingers(acts);
        under.second('rest', 'tap');
        // What the finger part holds it to: the same two presses made one after the other, in the order the adapter's word gives.
        const wanted = toyFingers(acts);
        for (const square of restingOrder(says, 'rest', 'tap')) wanted.tap(square);
        expect(under.look() === wanted.look(), `acts on ${acts}, says ${says}`).toBe(acts === says);
      }
    }
  });

  it('a check that took either order would not notice a screen that slid back to acting on the lift', () => {
    const slid = toyFingers('lift');
    slid.second('rest', 'tap');
    const look = (order: readonly string[]) => {
      const t = toyFingers('lift');
      order.forEach(t.tap);
      return t.look();
    };
    // Either order: it passes, and so says nothing.
    expect([look(['rest', 'tap']), look(['tap', 'rest'])]).toContain(slid.look());
    // The one order of a screen that says it acts on landing: it fails, as it should.
    expect(look(restingOrder('land', 'rest', 'tap'))).not.toBe(slid.look());
  });

  it('the train table says its squares act when the finger lands', () => {
    // Read from the file: the finger adapter loads the browser driver, which a unit test does not.
    expect(readFileSync(resolve(ROOT, 'tools/table/train/finger.ts'), 'utf8')).toMatch(/^\s*pressActs: 'land',$/m);
  });
});

describe('the table check: how a wait is measured', () => {
  const press = (n: number, at: number, busy: boolean, answered: boolean, still = busy): Press => {
    const state = (b: boolean) => ({ open: true, mode: 'm', guided: true, tool: '', busy: b, moving: false, squares: [] });
    return { n, thing: { id: 's', role: 'square', tags: [], name: 's' }, at, before: state(busy), after: state(still), answer: { seen: answered, tone: false, words: [] } };
  };

  it('counts the seconds of the longest wait and the presses in it that got no answer a second or more in', () => {
    // The press at 1 s starts the wait; presses at 2 to 5 s are in it; by 6 s it is over.
    const presses = [press(1, 1000, false, true, true), press(2, 2000, true, false), press(3, 3000, true, false), press(4, 4000, true, false), press(5, 5000, true, false, false), press(6, 6000, false, true)];
    expect(lockOf(presses, 1000, 7000)).toEqual({ seconds: 4, unanswered: 4 });
    // A wait still going when the sitting ends is counted up to the end.
    expect(lockOf(presses.slice(0, 4), 1000, 30_000)).toEqual({ seconds: 29, unanswered: 3 });
    expect(lockOf([press(1, 0, false, true)], 1000, 5000)).toEqual({ seconds: 0, unanswered: 0 });
  });
});

describe('what the game gives the check, for tools only', () => {
  it('the speech log tells a line that ended by itself from one cut short, and changes nothing that is said', () => {
    const clock = fakeClock();
    try {
      const voice = {
        timer: 0,
        speak(_: Line, onEnd: () => void) { this.timer = window.setTimeout(onEnd, 2000); },
        cancel() { clearTimeout(this.timer); },
      };
      const gate = { unlocked: true, muted: false, onMuteChange: () => () => {} };
      const player = new LinePlayer(LINES, voice, gate);
      const t0 = clock.now();
      const log: Said[] = logSpeech(player, () => clock.now() - t0);
      expect(player.say('train.free')).toBe(true);
      clock.advance(2500);
      player.say('train.help');
      clock.advance(500);
      player.say('train.rider');
      clock.advance(300);
      player.stop();
      gate.muted = true;
      expect(player.say('train.clear')).toBe(false);
      expect(log.map(({ id, spoken, startedAt, endedAt, cutBy }) => ({ id, spoken, startedAt, endedAt, cutBy }))).toEqual([
        { id: 'train.free', spoken: true, startedAt: 0, endedAt: 2000, cutBy: undefined },
        { id: 'train.help', spoken: true, startedAt: 2500, endedAt: 3000, cutBy: 'train.rider' },
        { id: 'train.rider', spoken: true, startedAt: 3000, endedAt: 3300, cutBy: 'stop' },
        { id: 'train.clear', spoken: false, startedAt: 3300, endedAt: 3300, cutBy: undefined },
      ]);
      expect(log[0].text).toContain('Build your own railway');
    } finally {
      clock.uninstall();
    }
  });

  it('a studio writes its state only where a tool drives the page', () => {
    const el = document.createElement('div');
    expect(navigator.webdriver).toBeFalsy();
    markStudio(el, { mode: 'free' });
    expect(el.dataset.mode).toBeUndefined();
    Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });
    try {
      markStudio(el, { mode: 'free', step: 2, gone: undefined });
      expect({ ...el.dataset }).toEqual({ mode: 'free', step: '2' });
      markStudio(el, { mode: 'lesson', step: undefined });
      expect({ ...el.dataset }).toEqual({ mode: 'lesson' });
    } finally {
      delete (navigator as unknown as Record<string, unknown>).webdriver;
    }
  });
});

describe('the fake clock', () => {
  it('runs each timer when its time comes, in order, and gives the real timers back', () => {
    const real = globalThis.setTimeout;
    const clock = fakeClock(1000);
    const ran: string[] = [];
    try {
      setTimeout(() => ran.push('b'), 200);
      window.setTimeout(() => {
        ran.push('a');
        setTimeout(() => ran.push('c'), 50);
      }, 100);
      const gone = setTimeout(() => ran.push('never'), 120);
      clearTimeout(gone);
      clock.advance(99);
      expect(ran).toEqual([]);
      clock.advance(1);
      expect(ran).toEqual(['a']);
      clock.advance(500);
      expect(ran).toEqual(['a', 'c', 'b']);
      expect(Date.now()).toBe(1600);
      expect(clock.ran()).toBe(3);
    } finally {
      clock.uninstall();
    }
    expect(globalThis.setTimeout).toBe(real);
    expect(Date.now()).toBeGreaterThan(1_700_000_000_000);
  });
});
