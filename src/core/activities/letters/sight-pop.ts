/**
 * SP-12 Sight word pop (Word Tree): bubbles with words float up slowly.
 * Nubbin says one word; the child taps its bubble to pop it.
 *
 * L1: 2 bubbles, pre-primer words. L2: 4 bubbles, pre-primer words.
 * L3: 4 bubbles, primer words, and a look-alike of the word is one of them
 * (was / saw) when it has one.
 *
 * Words that sound the same (to / two / too) are never in the same round, so
 * the spoken word always has one right bubble. Bubbles never pop by themselves.
 */

import type { Mode } from '../../progress';
import { shuffle, type Rng } from '../rules';
import { ChoiceGame, type ChoiceRound } from './choice';
import { lookAlike, sightWords, soundsAlike, type SightList } from './sight';
import { levelFor } from './words';

export class SightPop extends ChoiceGame<ChoiceRound> {
  readonly config: ReturnType<typeof levelFor<'sight-pop'>>;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = levelFor('sight-pop', mode, level));
    const words = sightWords(c.list as SightList);
    this.rounds = shuffle(rng, words)
      .slice(0, c.rounds)
      .map((answer) => {
        const alike = c.lookAlikes ? lookAlike(answer) : undefined;
        const picked = alike ? [alike] : [];
        const fits = (w: string) => w !== answer && !picked.includes(w) && !soundsAlike(w, answer) && !picked.some((p) => soundsAlike(p, w));
        for (const w of shuffle(rng, words)) {
          if (picked.length >= c.bubbles - 1) break;
          if (fits(w)) picked.push(w);
        }
        return { answer, choices: shuffle(rng, [answer, ...picked]) };
      });
  }
}
