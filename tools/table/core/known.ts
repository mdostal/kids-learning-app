/*
 * The list of known failures, held exactly (docs/dev.md "The table check").
 *
 * The check passes only when what it finds is the list, line for line: a failure that is not
 * listed fails it, so does a listed line that now passes, and so does a listed line whose numbers
 * got worse. What was seen (`found`) and the child are for the reader and are never compared.
 *
 * The list only gets shorter. Writing it (shrink) takes lines off, takes names off a line and
 * lowers numbers; it never adds a line or a name, and never raises a number. A first list is taken once, by a step of its own that refuses
 * when the file is already there.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { keyOf, sortKeyOf, type Failure, type Part } from './types';

export interface KnownFile {
  about: string;
  /** When the first list was taken. */
  taken?: string;
  failures: Failure[];
}

export interface Compared {
  /** Found now and not on the list: something broke. */
  fresh: Failure[];
  /** On the list and not found now: it passes, so the line comes off the list. */
  gone: Failure[];
  /** On the list and found, with a number above the listed one by more than its slack: it got worse. */
  worse: { found: Failure; listed: Failure; over: string[] }[];
  /** On the list for several things by name, and found for fewer of them: those pass now, so their names come off the line. */
  shorter: { found: Failure; listed: Failure; passes: string[] }[];
  /**
   * On the list, and this run did not ask its case (no child came to it, or it could not be asked):
   * the line has not passed, so it stays, and the run is not failed for it. Shown, never counted.
   */
  notAsked: Failure[];
}

/** How far above a listed number a run may go: the line's own slack, or a tenth of the number. */
export const slackOf = (listed: Failure, name: string): number => listed.slack ?? (listed.worst?.[name] ?? 0) / 10;

function over(found: Failure, listed: Failure): string[] {
  const out: string[] = [];
  for (const [name, was] of Object.entries(listed.worst ?? {})) {
    const now = found.worst?.[name];
    if (now !== undefined && now > was + slackOf(listed, name)) out.push(`${name}: ${now} now, ${was} listed`);
  }
  return out;
}

/**
 * What was found against the list. `inRun` says whether a listed line was looked at by this run
 * (a run of two parts says nothing about the third part's lines). `unasked`: what this run met
 * too seldom to call a failure, or could not ask: a listed line among them is not gone, it is
 * "not asked this run".
 */
export function compare(found: readonly Failure[], known: readonly Failure[], inRun: (line: Failure) => boolean, unasked: readonly Failure[] = []): Compared {
  const have = new Map(found.map((f) => [keyOf(f), f]));
  const listed = new Set(known.map(keyOf));
  const quiet = new Set(unasked.map(keyOf));
  const worse: Compared['worse'] = [];
  for (const line of known) {
    const now = have.get(keyOf(line));
    const numbers = now ? over(now, line) : [];
    if (now && numbers.length) worse.push({ found: now, listed: line, over: numbers });
  }
  // A line that names the things it failed on, found again with fewer names and no new one, is the listed line grown shorter.
  const named = new Map(known.filter((f) => f.things).map((f) => [sortKeyOf(f), f]));
  const fresh: Failure[] = [];
  const shorter: Compared['shorter'] = [];
  for (const f of found) {
    if (listed.has(keyOf(f))) continue;
    const was = f.things ? named.get(sortKeyOf(f)) : undefined;
    if (was && f.things!.every((name) => was.things!.includes(name))) shorter.push({ found: f, listed: was, passes: was.things!.filter((name) => !f.things!.includes(name)) });
    else fresh.push(f);
  }
  const shortened = new Set(shorter.map((s) => keyOf(s.listed)));
  const missing = known.filter((f) => inRun(f) && !have.has(keyOf(f)) && !shortened.has(keyOf(f)));
  // A line whose case was asked and passed is gone. A line whose case was not asked has not passed.
  return { fresh, gone: missing.filter((f) => !quiet.has(keyOf(f))), worse, shorter, notAsked: missing.filter((f) => quiet.has(keyOf(f))) };
}

export const isExact = (c: Compared): boolean => c.fresh.length + c.gone.length + c.worse.length + c.shorter.length === 0;

const PARTS: Part[] = ['rules', 'dialog', 'finger'];
const ruleOrder = (rule: number | string): number => (typeof rule === 'number' ? rule : 1000);

/** The list in one order, whatever order the failures were found in. */
export function sortFailures(lines: readonly Failure[]): Failure[] {
  return [...lines].sort((a, b) => PARTS.indexOf(a.part) - PARTS.indexOf(b.part) || ruleOrder(a.rule) - ruleOrder(b.rule) || (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0));
}

/** The file's text: one line a failure, so a change to the list reads as lines gone. */
export function knownText(file: Pick<KnownFile, 'about' | 'taken'>, lines: readonly Failure[]): string {
  // Every line has its fields in the same order, so two lists can be read side by side.
  const tidy = ({ part, rule, who, where, what, things, seed, worst, slack, found }: Failure): Failure => ({
    part,
    rule,
    who,
    where,
    ...(what === undefined ? {} : { what }),
    ...(things === undefined ? {} : { things }),
    ...(seed === undefined ? {} : { seed }),
    ...(worst === undefined ? {} : { worst }),
    ...(slack === undefined ? {} : { slack }),
    found,
  });
  const head = `  "about": ${JSON.stringify(file.about)},\n` + (file.taken ? `  "taken": ${JSON.stringify(file.taken)},\n` : '');
  return `{\n${head}  "failures": [\n${sortFailures(lines)
    .map((f) => '    ' + JSON.stringify(tidy(f)))
    .join(',\n')}\n  ]\n}\n`;
}

/**
 * The list after a run, made shorter: the lines that are gone come off, the names of things that
 * pass now come off their line, and a number the run found lower is lowered. Nothing is added and
 * no number is raised.
 */
export function shrunk(known: readonly Failure[], found: readonly Failure[], inRun: (line: Failure) => boolean, unasked: readonly Failure[] = []): Failure[] {
  const compared = compare(found, known, inRun, unasked);
  const gone = new Set(compared.gone.map(keyOf));
  const shorter = new Map(compared.shorter.map((s) => [keyOf(s.listed), s.found]));
  const have = new Map(found.map((f) => [keyOf(f), f]));
  return known
    .filter((line) => !gone.has(keyOf(line)))
    .map((line) => {
      const fewer = shorter.get(keyOf(line));
      if (fewer) return { ...line, things: fewer.things, found: fewer.found };
      const now = have.get(keyOf(line));
      if (!line.worst || !now?.worst) return line;
      const worst = Object.fromEntries(Object.entries(line.worst).map(([name, was]) => [name, Math.min(was, now.worst?.[name] ?? was)]));
      return { ...line, worst };
    });
}

export function readKnown(file: string): KnownFile {
  if (!existsSync(file)) throw new Error(`there is no known list at ${file}. A first list is taken once, on purpose: see "The table check" in docs/dev.md.`);
  return JSON.parse(readFileSync(file, 'utf8')) as KnownFile;
}

/**
 * Hold what a run found against the list in `file`. With `shrink` the file is written shorter
 * first (lines gone, numbers lowered); a new failure or a number that grew still fails.
 */
export function settleKnown(file: string, found: readonly Failure[], inRun: (line: Failure) => boolean, opts: { unasked?: readonly Failure[]; shrink?: boolean } = {}): Compared & { listed: number } {
  let known = readKnown(file);
  if (opts.shrink) {
    const lines = shrunk(known.failures, found, inRun, opts.unasked);
    writeFileSync(file, knownText(known, lines));
    known = { ...known, failures: lines };
  }
  return { ...compare(found, known.failures, inRun, opts.unasked), listed: known.failures.filter(inRun).length };
}

/**
 * TAKE THE FIRST LIST: write what a run found as the list. It is done once for a screen, when its
 * check is first made, and it refuses when the file is already there: after that the list only
 * gets shorter.
 */
export function takeFirstList(file: string, about: string, found: readonly Failure[], taken: string): void {
  if (existsSync(file)) throw new Error(`REFUSED: ${file} is already there. A first list is taken once. A failure that is not on the list is fixed in the game, not added to the list.`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, knownText({ about, taken }, found));
}

/** One failing line in words, for a report. */
export const lineText = (f: Failure): string => `${f.part} rule ${f.rule}, ${f.who}, ${f.where}${f.what ? `, ${f.what}` : ''}${f.things ? ` (${f.things.join(', ')})` : ''}`;

/** What a comparison says, line by line; nothing when the run is exactly the list. */
export function comparedText(c: Compared, file: string): string[] {
  return [
    ...c.fresh.map((f) => `  NEW    ${lineText(f)}: ${f.found}`),
    ...c.worse.map((w) => `  WORSE  ${lineText(w.listed)}: ${w.over.join('; ')} (${w.found.found})`),
    ...c.gone.map((f) => `  GONE   ${lineText(f)}: it passes now; take the line off ${file}`),
    ...c.shorter.map((s) => `  GONE   ${lineText(s.listed)}: ${s.passes.join(', ')} pass${s.passes.length === 1 ? 'es' : ''} now; take the name${s.passes.length === 1 ? '' : 's'} off the line in ${file}`),
  ];
}

/** The listed lines a run did not ask, in words. They do not fail the run and do not come off the list. */
export function notAskedText(c: Compared): string[] {
  return c.notAsked.map((f) => `  NOT ASKED THIS RUN  ${lineText(f)}: its case did not come up, so it has not passed; the line stays`);
}

/**
 * A first list made by several runs that each look at one piece of it (the finger part: one test a
 * state). Each run puts what it found in `dir`; when all have, the list is taken from the pieces.
 */
export function stageFirstList(dir: string, piece: string, found: readonly Failure[]): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, piece.replace(/[^\w.-]+/g, '_') + '.json'), JSON.stringify(found));
}

export function takeStagedFirstList(dir: string, file: string, about: string, taken: string): number {
  const found = (existsSync(dir) ? readdirSync(dir) : []).filter((f) => f.endsWith('.json')).flatMap((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Failure[]);
  takeFirstList(file, about, found, taken);
  return found.length;
}
