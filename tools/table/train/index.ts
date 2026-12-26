/*
 * The train table's check, as `npm run table:check` and the unit tests run it: the rules part and
 * the dialog part, and what they find against the known list (tools/table/known/train.json).
 */
import { runDialogPart } from '../core/dialogPart';
import { compare, type Compared } from '../core/known';
import { runRulesPart, type PartResult } from '../core/rulesPart';
import type { Failure, Part } from '../core/types';
import { train } from './adapter';

export { knownText, rewritten } from '../core/known';
export { RULES, ruleWords } from '../core/rules';

export interface CheckOptions {
  /** Which parts to run (default both). */
  parts?: readonly Part[];
  /** Children of each kind on the rules (default 300). */
  children?: number;
  /** Children of each kind on the dialog (default 3). */
  dialogChildren?: number;
  seed?: number;
}

export interface CheckResult {
  rules?: PartResult;
  dialog?: PartResult;
  failures: Failure[];
}

/** Needs a page for the dialog part: the unit tests have one; the command line makes one (core/barePage.mjs). */
export function runTrainCheck(opts: CheckOptions = {}): CheckResult {
  const parts = opts.parts ?? ['rules', 'dialog'];
  const rules = parts.includes('rules') ? runRulesPart(train, { children: opts.children, seed: opts.seed }) : undefined;
  const dialog = parts.includes('dialog') ? runDialogPart(train, { children: opts.dialogChildren, seed: opts.seed }) : undefined;
  return { rules, dialog, failures: [...(rules?.failures ?? []), ...(dialog?.failures ?? [])] };
}

/** What a run found against the list; only the lines of the parts that were run are compared. */
export function againstKnown(found: readonly Failure[], known: readonly Failure[], parts: readonly Part[]): Compared {
  return compare(found, known, (line) => parts.includes(line.part));
}
