/*
 * The list of known failures, held exactly (docs/dev.md "The table check").
 *
 * The check passes only when what it finds is the list, line for line: a failure that is not
 * listed fails it, and so does a listed line that now passes. What was seen (`found`) and the seed
 * are for the reader and are never compared.
 */
import { keyOf, type Failure, type Part } from './types';

export interface KnownFile {
  about: string;
  failures: Failure[];
}

export interface Compared {
  /** Found now and not on the list: something broke. */
  fresh: Failure[];
  /** On the list and not found now: it passes, so the line comes off the list. */
  gone: Failure[];
}

/**
 * What was found against the list. `inRun` says whether a listed line was looked at by this run
 * (a run of the rules and dialog parts says nothing about the finger part's lines).
 */
export function compare(found: readonly Failure[], known: readonly Failure[], inRun: (line: Failure) => boolean): Compared {
  const have = new Set(found.map(keyOf));
  const listed = new Set(known.map(keyOf));
  return { fresh: found.filter((f) => !listed.has(keyOf(f))), gone: known.filter((f) => inRun(f) && !have.has(keyOf(f))) };
}

const PARTS: Part[] = ['rules', 'dialog', 'finger'];
const ruleOrder = (rule: number | string): number => (typeof rule === 'number' ? rule : 100);

/** The list in one order, whatever order the failures were found in. */
export function sortFailures(lines: readonly Failure[]): Failure[] {
  return [...lines].sort((a, b) => PARTS.indexOf(a.part) - PARTS.indexOf(b.part) || ruleOrder(a.rule) - ruleOrder(b.rule) || (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0));
}

/** The file's text: one line a failure, so a change to the list reads as lines added and lines gone. */
export function knownText(about: string, lines: readonly Failure[]): string {
  // Every line has its fields in the same order, so two lists can be read side by side.
  const tidy = ({ part, rule, who, where, what, seed, found }: Failure): Failure => ({ part, rule, who, where, ...(what === undefined ? {} : { what }), ...(seed === undefined ? {} : { seed }), found });
  return `{\n  "about": ${JSON.stringify(about)},\n  "failures": [\n${sortFailures(lines)
    .map((f) => '    ' + JSON.stringify(tidy(f)))
    .join(',\n')}\n  ]\n}\n`;
}

/** The lines a new run of some parts leaves on the list: its own findings, and the other parts' lines as they were. */
export function rewritten(known: readonly Failure[], found: readonly Failure[], inRun: (line: Failure) => boolean): Failure[] {
  return sortFailures([...known.filter((f) => !inRun(f)), ...found]);
}
