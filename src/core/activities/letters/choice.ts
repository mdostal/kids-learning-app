/**
 * The choice engine: each round asks for one answer among a few choices
 * (find the letter, the missing letter). A right choice moves on to the next
 * round; a wrong one climbs the hint ladder and never takes anything away.
 */

import { Activity, IGNORED, type Outcome } from "../rules";

export interface ChoiceRound {
  answer: string;
  /** In the order they are shown; one of them is the answer. */
  choices: string[];
}

export abstract class ChoiceGame<
  R extends ChoiceRound = ChoiceRound,
> extends Activity {
  rounds: R[] = [];
  round = 0;

  get current(): R | undefined {
    return this.rounds[this.round];
  }

  answer(choice: string): Outcome {
    const r = this.current;
    if (this.done || !r || !r.choices.includes(choice)) return IGNORED;
    if (choice !== r.answer) return this.wrong();
    this.round++;
    return this.right(true, this.round >= this.rounds.length);
  }
}
