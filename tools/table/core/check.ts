/*
 * The two parts of the table check that need no browser, run for one game's adapter
 * (docs/dev.md "The table check"). The command line (tools/table/check.mjs) and a game's unit
 * tests both come through here. The dialog part needs a page: a unit test has one; the command
 * line makes one (barePage.mjs).
 */
import type { TableAdapter } from './adapter';
import { runDialogPart } from './dialogPart';
import { runRulesPart, type Only, type PartResult } from './rulesPart';
import type { Failure, Note, Part } from './types';

export { comparedText, isExact, lineText, notAskedText, readKnown, settleKnown, takeFirstList } from './known';
export { allRules, ruleWords } from './rules';

export interface CheckOptions {
  /** Which parts to run (default both). */
  parts?: readonly Part[];
  /** Children of each kind on the rules alone, and on the dialog (default: the adapter's numbers). */
  children?: number;
  dialogChildren?: number;
  seed?: number;
  /** Play one sitting alone and write it down press by press. */
  only?: Only;
  trace?: (line: string) => void;
}

export interface CheckResult {
  rules?: PartResult;
  dialog?: PartResult;
  failures: Failure[];
  unasked: Failure[];
  notes: Note[];
}

export function runCheck(adapter: TableAdapter, opts: CheckOptions = {}): CheckResult {
  const parts = opts.parts ?? ['rules', 'dialog'];
  const rules = parts.includes('rules') ? runRulesPart(adapter, { children: opts.children, seed: opts.seed, only: opts.only, trace: opts.trace }) : undefined;
  const dialog = parts.includes('dialog') ? runDialogPart(adapter, { children: opts.dialogChildren, seed: opts.seed, only: opts.only, trace: opts.trace }) : undefined;
  const both = [rules, dialog].filter((r): r is PartResult => !!r);
  return { rules, dialog, failures: both.flatMap((r) => r.failures), unasked: both.flatMap((r) => r.unasked), notes: both.flatMap((r) => r.notes) };
}
