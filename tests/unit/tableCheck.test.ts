/*
 * The table check (tools/table, docs/dev.md "The table check"): made-up children at the train table.
 * These tests run its rules part and its dialog part against the list of known failures, and hold the
 * check's own promises: the children are seeded, the list is exact, the core knows no game, and the
 * three things the game gives the check are for tools only.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { LinePlayer, type Line } from '../../src/core/lines';
import { logSpeech } from '../../src/core/speechLog';
import { markStudio } from '../../src/ui/studioRack';
import { STUDIOS } from '../../src/ui/studios';
import { CHILDREN, makeChild } from '../../tools/table/core/children';
import { fakeClock } from '../../tools/table/core/clock';
import { cutsItself, heardInFull, sit, tooOften } from '../../tools/table/core/judge';
import { compare, knownText, rewritten, type KnownFile } from '../../tools/table/core/known';
import { seeded } from '../../tools/table/core/rng';
import { NUMBERS, RULES } from '../../tools/table/core/rules';
import { keyOf, type Failure, type Said } from '../../tools/table/core/types';
import { train } from '../../tools/table/train/adapter';
import { openDialog } from '../../tools/table/train/dialog';
import { againstKnown, runTrainCheck } from '../../tools/table/train/index';

/** The parts play hundreds of sittings; the machine they run on is shared and often busy. */
const SLOW = 180_000;

const ROOT = process.cwd();
const KNOWN = (JSON.parse(readFileSync(resolve(ROOT, 'tools/table/known/train.json'), 'utf8')) as KnownFile).failures;
const lines = (part: string) => KNOWN.filter((f) => f.part === part).map(keyOf).sort();

describe('the table check: its rules', () => {
  it('carries the 27 rules and the two added ones; 21 and 24 are reports', () => {
    expect(RULES.map((r) => r.n)).toEqual([...Array.from({ length: 27 }, (_, i) => i + 1), 'names', 'keys']);
    expect(RULES.filter((r) => r.report).map((r) => r.n)).toEqual([21, 24]);
    expect(RULES.every((r) => r.parts.length > 0 && r.asks.length > 10)).toBe(true);
  });

  it('reads rules 2, 4, 12, 14 and 16 as the design rewrote them', () => {
    const asks = (n: number) => RULES.find((r) => r.n === n)!.asks;
    expect(asks(2)).toContain('from a lesson too');
    expect(asks(4)).toContain('the square the engine stands on is the engine');
    expect(asks(12)).toContain('800 ms');
    expect(NUMBERS.holdsMs).toEqual([30, 150, 800]);
    expect(asks(14)).toContain('every finger is its own');
    expect(asks(16)).toContain('No fixed piece stands on the mat');
  });
});

describe('the table check: its core knows no game', () => {
  it('imports nothing from src/, and nothing from outside its own folder', () => {
    const dir = resolve(ROOT, 'tools/table/core');
    const files = readdirSync(dir).filter((f) => /\.(ts|mjs)$/.test(f));
    expect(files.length).toBeGreaterThan(8);
    for (const file of files) {
      const text = readFileSync(resolve(dir, file), 'utf8');
      const froms = [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
      for (const from of froms) {
        // Its own files, Node, and the two packages a tool is run with.
        const own = /^\.\/[\w-]+(\.mjs)?$/.test(from);
        expect(own || /^node:/.test(from) || ['jsdom', '@playwright/test'].includes(from), `${file} imports ${from}`).toBe(true);
      }
    }
  });
});

describe('the table check: the made-up children', () => {
  const play = (kind: (typeof CHILDREN)[number], seed: number) => {
    const table = train.rules('free-empty');
    const she = makeChild(kind, seeded(seed), 60);
    return sit(table, (things, state) => she.next(things, state), { everyMs: 0 }).map((p) => p.thing.id);
  };

  it('the same seed plays the same child, and another seed another', () => {
    for (const kind of CHILDREN) {
      expect(play(kind, 7), kind).toEqual(play(kind, 7));
      expect(play(kind, 7), kind).not.toEqual(play(kind, 8));
    }
  });

  it('the table tapper never touches the rack; the row layer takes the line piece and lays whole rows', () => {
    expect(play('table-tapper', 3).every((id) => id.startsWith('square '))).toBe(true);
    const row = play('row-layer', 3);
    expect(row[0]).toBe('rack straight');
    expect((row.length - 1) % 8).toBe(0);
  });

  it('the coverer presses every square, and the blind child never presses the button that leaves', () => {
    const cover = play('coverer', 5);
    expect(new Set(cover.filter((id) => id.startsWith('square '))).size).toBe(40);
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

describe('the table check: the rules part', () => {
  it('plays 300 of each child on the train rules in under 30 seconds, and finds exactly the known list', () => {
    const { rules } = runTrainCheck({ parts: ['rules'] });
    expect(rules!.sittings).toBe(2400);
    expect(rules!.ms).toBeLessThan(30_000);
    expect(rules!.failures.map(keyOf).sort()).toEqual(lines('rules'));
    // Each line names the rule, the child and the first seed that broke it.
    for (const f of rules!.failures) {
      expect(typeof f.rule).toBe('number');
      expect(CHILDREN as readonly string[]).toContain(f.who);
      expect(f.seed).toBeGreaterThan(0);
    }
    // Rule 21 is a report: how the table tapper gets through each lesson.
    expect(rules!.notes.filter((n) => n.rule === 21).map((n) => n.where)).toEqual(['lesson-1', 'lesson-2']);
  }, SLOW);

  it('the same seed finds the same failures', () => {
    const run = () => runTrainCheck({ parts: ['rules'], children: 40 }).rules!.failures;
    expect(run()).toEqual(run());
  }, SLOW);
});

describe('the table check: the dialog part', () => {
  afterEach(() => document.body.replaceChildren());

  it('plays the same children by clicks on the real dialog, and finds exactly the known list', () => {
    const { dialog } = runTrainCheck({ parts: ['dialog'] });
    expect(dialog!.failures.map(keyOf).sort()).toEqual(lines('dialog'));
    // The page is left as it was found: no dialog, the real clock.
    expect(document.querySelector('dialog')).toBeNull();
    expect(Math.abs(Date.now() - new Date().getTime())).toBeLessThan(1000);
  }, SLOW);

  it('records every line said, when it began and what cut it, through the speech log', () => {
    const t = openDialog('lesson-1', { calm: true });
    try {
      t.wait(1000);
      // A press on a square that is not the gap: the cue is said again, over itself.
      t.press('square 23');
      t.wait(500);
      t.press('square 23');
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

  it('reads the table from the data attributes, and a press is a click on the real button', () => {
    const t = openDialog('free-empty', { calm: true });
    try {
      expect(t.read()).toMatchObject({ open: true, mode: 'free', tool: 'rack straight', busy: false, train: 'hidden' });
      const answer = t.press('square 16');
      expect(answer).toEqual({ seen: true, tone: true, words: [] });
      expect(t.read().squares[16]).toEqual({ kind: 'straight', rot: 0, to: undefined, marks: ['turn'] });
      t.press('square 17');
      const go = t.things().find((x) => x.tags.includes('go'))!;
      t.press(go.id);
      expect(t.read().ride).toEqual({ path: [16, 17], loop: false, loose: true });
      t.wait(1000);
      expect(t.read()).toMatchObject({ train: 'standing', trainAt: 17 });
      expect(t.kept()!.filter((q) => q.kind).length).toBe(2);
      expect(t.errors()).toEqual([]);
    } finally {
      t.dispose();
    }
  });
});

describe('the table check: the known list is exact', () => {
  const line = (rule: number, what?: string): Failure => ({ part: 'rules', rule, who: 'blind', where: 'free-empty', what, seed: 1, found: 'x' });

  it('a failure that is not listed is new, and a listed line that now passes is gone', () => {
    const known = [line(16), line(17)];
    expect(compare([line(16), line(17)], known, () => true)).toEqual({ fresh: [], gone: [] });
    expect(compare([line(16), line(17), line(20)], known, () => true).fresh).toEqual([line(20)]);
    expect(compare([line(16)], known, () => true).gone).toEqual([line(17)]);
    // What was seen and the seed are not compared.
    expect(compare([{ ...line(16), seed: 9, found: 'other words' }, line(17)], known, () => true)).toEqual({ fresh: [], gone: [] });
  });

  it('a run of some parts says nothing about the other parts lines', () => {
    const finger: Failure = { part: 'finger', rule: 12, who: 'held-press', where: 'free-empty 1180x820', found: 'x' };
    expect(againstKnown([line(16)], [line(16), finger], ['rules', 'dialog'])).toEqual({ fresh: [], gone: [] });
    expect(againstKnown([], [line(16), finger], ['rules']).gone).toEqual([line(16)]);
    expect(rewritten([line(16), finger], [line(17)], (f) => f.part !== 'finger').map(keyOf)).toEqual([line(17), finger].map(keyOf));
  });

  it('is written one line a failure, in one order', () => {
    const text = knownText('about', [line(17), line(16, 'b'), line(16, 'a')]);
    expect(text.split('\n').filter((l) => l.startsWith('    {'))).toHaveLength(3);
    expect((JSON.parse(text) as KnownFile).failures.map((f) => [f.rule, f.what])).toEqual([[16, 'a'], [16, 'b'], [17, undefined]]);
  });

  it('every listed line is about a rule of the list, in a part that asks it', () => {
    expect(KNOWN.length).toBeGreaterThan(0);
    expect(new Set(KNOWN.map(keyOf)).size).toBe(KNOWN.length);
    for (const f of KNOWN) {
      const rule = RULES.find((r) => String(r.n) === String(f.rule));
      expect(rule && !rule.report && rule.parts.includes(f.part), keyOf(f)).toBe(true);
    }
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

  it('every studio can be opened by its name', () => {
    expect(Object.keys(STUDIOS)).toEqual(['band', 'clay', 'clinic', 'greenhouse', 'jeweler', 'kitchen', 'kites', 'lantern-craft', 'mailroom', 'origami', 'picnic', 'quilt', 'salon', 'theater', 'toymaker', 'train', 'weather']);
    expect(Object.values(STUDIOS).every((open) => typeof open === 'function')).toBe(true);
  });

  it('the hooks in the game are behind navigator.webdriver', () => {
    const main = readFileSync(resolve(ROOT, 'src/main.ts'), 'utf8');
    const at = main.indexOf('w.__klaSpeech');
    const gate = main.lastIndexOf('if (navigator.webdriver) {', at);
    expect(at).toBeGreaterThan(0);
    expect(gate).toBeGreaterThan(0);
    const block = main.slice(gate, main.indexOf('\n}\n', gate));
    for (const hook of ['__klaSpeech', '__klaStudios', '__klaOpenStudio']) expect(block, hook).toContain('w.' + hook);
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
