/*
 * The rules every table is asked (docs/dev.md "The table check"), and the numbers they are asked
 * with. `parts` says where each is asked. A report is shown and never fails the check. A game adds
 * the rules only it has, with their own numbers, through its adapter (adapter.ts `own`).
 */
import type { Part } from './types';

export interface Rule {
  n: number | string;
  asks: string;
  parts: readonly Part[];
  report?: true;
}

/** The numbers are those of the report the rules come from; the gaps are rules only one game has. */
export const RULES: readonly Rule[] = [
  { n: 1, asks: 'The table opens.', parts: ['finger'] },
  { n: 2, asks: 'A child can always leave: after any 60 presses, in a wait, and while something she set going is moving, one press of the button that leaves closes the table.', parts: ['dialog', 'finger'] },
  { n: 3, asks: 'No dead stretch: a press answers within a second, or the thing looks switched off.', parts: ['dialog'] },
  { n: 4, asks: 'A tap reaches what it aims at: the middle and four inner points of every square and button belong to it. One exception: a thing the game names that may stand on a square.', parts: ['finger'] },
  { n: 5, asks: 'Big enough: every square and button is at least 88 px each way and inside the window.', parts: ['finger'] },
  { n: 6, asks: 'No line starts more than twice in ten seconds, whatever she presses.', parts: ['dialog'] },
  { n: 7, asks: 'A thing done many times makes a sound, not a sentence: lay, lift, turn and set sound every time and say words the first time at most.', parts: ['dialog'] },
  { n: 8, asks: 'An instruction is heard in full the first time.', parts: ['dialog'] },
  { n: 9, asks: 'The game does not cut its own line: no line starts within a second of another unless she pressed something between them.', parts: ['dialog'] },
  { n: 10, asks: 'Sound off still works: no press is answered by a sound alone.', parts: ['dialog'] },
  { n: 11, asks: 'No dead press: every press changes something on screen or makes a sound.', parts: ['dialog'] },
  { n: 12, asks: 'A real finger works: a press held 30, 150 or 800 ms does what a one-frame tap does.', parts: ['finger'] },
  { n: 13, asks: 'A sliding finger is not lost: a press that slides a little is still a press, and a slide across squares does one clear thing.', parts: ['finger'] },
  { n: 14, asks: 'A second finger still works: every finger is its own.', parts: ['finger'] },
  { n: 15, asks: 'Two taps are one tap: a double tap on an empty square leaves the table as one tap would.', parts: ['dialog', 'finger'] },
  { n: 20, asks: 'One stray press does not lose her work: no press takes more than one piece, or one press brings them back.', parts: ['dialog'] },
  { n: 21, asks: 'What the game asks for can be done, and not by luck alone: how many presses the table tapper needs, pressing squares only.', parts: ['rules'], report: true },
  { n: 22, asks: 'One picture, one job: no two buttons show the same picture.', parts: ['dialog'] },
  { n: 23, asks: 'Every thing she can do is shown, not only said.', parts: ['dialog'] },
  { n: 24, asks: 'Name it: a sheet of every button, for a reader who is not told the names.', parts: ['finger'], report: true },
  { n: 25, asks: 'The reduced setting: the same child, pressing the same things, fails nothing with it on that she passes with it off.', parts: ['dialog'] },
  { n: 26, asks: 'No page errors in five minutes of blind play.', parts: ['dialog', 'finger'] },
  { n: 27, asks: 'Kept for the child: after her play, the table opened again holds the same pieces.', parts: ['rules', 'dialog', 'finger'] },
  { n: 'names', asks: 'Every thing that can be pressed has a name a screen reader says.', parts: ['dialog'] },
  { n: 'keys', asks: 'The arrow keys reach every square.', parts: ['dialog'] },
];

const order = (n: number | string): number => (typeof n === 'number' ? n : 1000);

/** The core's rules and a game's own, as one list in the order of their numbers. */
export function allRules(own: readonly Rule[] = []): Rule[] {
  return [...RULES, ...own].sort((a, b) => order(a.n) - order(b.n));
}

export const ruleWords = (rules: readonly Rule[], n: number | string): string => rules.find((r) => String(r.n) === String(n))?.asks ?? '';

/** The numbers the rules are asked with. A game's adapter may change any of them. */
export interface Numbers {
  /** Rule 2: presses before the button that leaves is tried, and how long it may take. */
  leaveAfter: number;
  leaveWithinMs: number;
  /** Rule 3: the longest a press may go unanswered while the screen is busy, and how long a wait is watched before it is called endless. */
  deadMs: number;
  lockCapMs: number;
  /** Rule 6: a line may start `speechMost` times in `speechWindowMs`. */
  speechWindowMs: number;
  speechMost: number;
  /** Rule 9: two lines closer than this need a press between them. */
  cutGapMs: number;
  /** Rule 15: the gaps of the double taps tried, how much longer the page may see one, and how many tries it gets to come that close. */
  doubleTapMs: readonly number[];
  doubleTapSlackMs: number;
  doubleTapTries: number;
  /** Rule 5: the smallest side of anything she presses, in CSS px. */
  smallest: number;
  /** Rule 12: how long the held presses last. */
  holdsMs: readonly number[];
  /** Rule 13: how far the slides go, and how far a slide may go and still be a press. */
  slidesPx: readonly number[];
  slideIsPressPx: number;
  /** How fast a made-up child presses. */
  everyMs: number;
  /** How many times the child who presses one thing over and over presses it. */
  insists: number;
  /** How many of each kind of child play each state: on the rules alone, and on the dialog. */
  children: number;
  dialogChildren: number;
}

export const NUMBERS: Numbers = {
  leaveAfter: 60,
  leaveWithinMs: 2000,
  deadMs: 1000,
  lockCapMs: 30_000,
  speechWindowMs: 10_000,
  speechMost: 2,
  cutGapMs: 1000,
  doubleTapMs: [0, 300],
  doubleTapSlackMs: 150,
  doubleTapTries: 4,
  smallest: 88,
  holdsMs: [30, 150, 800],
  slidesPx: [20, 60, 300],
  slideIsPressPx: 40,
  everyMs: 1000,
  insists: 5,
  children: 300,
  dialogChildren: 12,
};
