/**
 * SP-01 Find the letter: capital letters grow on flowers; Nubbin asks for one
 * and the child taps its flower.
 *
 * L1: 3 flowers, and the letter is shown on Nubbin's sign to match by shape.
 * L2: 4 flowers, voice only. L3: 6 flowers, with look-alikes (E/F, O/Q, M/W).
 * Never the same letter twice in a row; look-alikes only from L3.
 */

import type { Mode } from "../../progress";
import { UPPER } from "../../letters/strokes";
import { shuffle, type Rng } from "../rules";
import { ChoiceGame } from "./choice";
import { levelFor } from "./words";

/** Capitals that are easy to mix up, in pairs. */
export const LOOK_ALIKE: Readonly<Record<string, string>> = {
  E: "F",
  F: "E",
  O: "Q",
  Q: "O",
  M: "W",
  W: "M",
};

export class FindLetter extends ChoiceGame {
  readonly config: ReturnType<typeof levelFor<"find-letter">>;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor("find-letter", mode, level));
    // Look-alike letters are asked about in Hard, so the pair actually shows up.
    const pairs = c.lookAlikes
      ? shuffle(rng, ["E", "O", "M"])
          .slice(0, Math.min(2, c.rounds))
          .map((l) => (rng() < 0.5 ? l : LOOK_ALIKE[l]))
      : [];
    const rest = shuffle(
      rng,
      UPPER.filter((l) => !pairs.includes(l)),
    ).slice(0, c.rounds - pairs.length);
    // All different, so never the same letter twice in a row.
    const targets = shuffle(rng, [...pairs, ...rest]);
    this.rounds = targets.map((answer) => {
      const partner = LOOK_ALIKE[answer];
      const others = shuffle(
        rng,
        UPPER.filter((l) => l !== answer && l !== partner),
      ).slice(0, c.flowers - 1);
      if (c.lookAlikes && partner) others[0] = partner;
      return { answer, choices: shuffle(rng, [answer, ...others]) };
    });
  }

  /** Easy shows the letter on Nubbin's sign; harder levels only say it. */
  get showSign(): boolean {
    return this.config.sign;
  }
}
