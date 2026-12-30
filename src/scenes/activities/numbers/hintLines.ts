import { line } from '../../../content';

/*
 * What the comparing games say after a wrong try: one line per word asked.
 *
 * Each game had a single hint, written for "more", "longer" and "heavier", and said it whatever the
 * question was. With the other word asked it sent the child to the wrong answer: "Which side has fish
 * left over?" is the net with more when fewer is wanted, "Which one goes farther?" the longer ribbon
 * when the shorter is, "Which would pull your hand down more?" the heavier thing when the lighter is
 * (games deep dive, story 04). The plants, the blocks, the order level and the number weights keep the
 * line they have; their own lines come with the numbers family.
 */

/** More or less. */
export function moreAgainLine(ask: 'more' | 'fewer'): string {
  return ask === 'fewer' ? line('cove.more-or-less.again.fewer') : line('cove.more-or-less.again');
}

/** Measuring: the two ribbons. */
export function measureAgainLine(ask: 'longer' | 'shorter' | 'taller'): string {
  return ask === 'shorter' ? line('cove.measure.again.shorter') : line('cove.measure.again');
}

/** Heavier or lighter: only the two-pan question is asked both ways. */
export function balanceAgainLine(r: { task: 'heavier' | 'order' | 'weights'; ask: 'heavier' | 'lighter' }): string {
  return r.task === 'heavier' && r.ask === 'lighter' ? line('cove.balance.again.lighter') : line('cove.balance.again');
}
