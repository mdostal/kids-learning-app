/*
 * Guess sweep drivers: the letters and reading games (src/core/activities/letters).
 * Each names the rule's answers in the order the view lays them out, and passes a tap to the rule.
 */

import { AbcTrain } from '../../../src/core/activities/letters/abc-train';
import { BigBlocks } from '../../../src/core/activities/letters/big-blocks';
import { BlendIt } from '../../../src/core/activities/letters/blend-it';
import type { ChoiceGame } from '../../../src/core/activities/letters/choice';
import { CompoundWords } from '../../../src/core/activities/letters/compound-words';
import { FindLetter } from '../../../src/core/activities/letters/find-letter';
import { FirstSound } from '../../../src/core/activities/letters/first-sound';
import { HolidayWords } from '../../../src/core/activities/letters/holiday-words';
import { LetterDice } from '../../../src/core/activities/letters/letter-dice';
import { LetterPairs } from '../../../src/core/activities/letters/letter-pairs';
import { LetterSounds } from '../../../src/core/activities/letters/letter-sounds';
import { LetterTiles } from '../../../src/core/activities/letters/letter-tiles';
import { LetterWheel } from '../../../src/core/activities/letters/letter-wheel';
import { LookFindGame } from '../../../src/core/activities/letters/look-find';
import { MissingLetter } from '../../../src/core/activities/letters/missing-letter';
import { PathWordsGame } from '../../../src/core/activities/letters/pathWords';
import { freshRecord, introducedSounds, type LadderRecord } from '../../../src/core/activities/letters/phonemeLadder';
import { PictureWord } from '../../../src/core/activities/letters/picture-word';
import { glowingStep, planStepSitting, refreshStars, tileSounds } from '../../../src/core/activities/letters/readingPath';
import { RhymeTime } from '../../../src/core/activities/letters/rhyme-time';
import { SentenceBuilder } from '../../../src/core/activities/letters/sentence-builder';
import { SightMemory } from '../../../src/core/activities/letters/sight-memory';
import { SightPop } from '../../../src/core/activities/letters/sight-pop';
import { SlideBlend } from '../../../src/core/activities/letters/slide-blend';
import { SoundBench } from '../../../src/core/activities/letters/sound-bench';
import { SpellingBee } from '../../../src/core/activities/letters/spelling-bee';
import { SpinBlocks, type SpinGame } from '../../../src/core/activities/letters/spin-blocks';
import { MAX_TAPS, SyllableClap } from '../../../src/core/activities/letters/syllable-clap';
import { WordFamily } from '../../../src/core/activities/letters/word-family';
import { ALPHABET } from '../../../src/core/activities/letters/words';
import { shuffle, type Rng } from '../../../src/core/activities/rules';
import type { Mode } from '../../../src/core/progress';
import { answer, pairPicks, pairPress, row, seat, type Driver, type Kept, type Mark, type Pick } from '../types';

/** The level tables of content/letters/levels.json count from 1. */
const lv = (level: number) => level + 1;

/** A game of rounds with one answer among a few choices (src/core/activities/letters/choice.ts). */
function choice(make: (mode: Mode, rng: Rng, level: number) => ChoiceGame): Driver {
  return {
      open(level, mode, rng) {
      const g = make(mode, rng, lv(level));
      return seat(() => g.done, () => row(g.current!.choices, g.current!.answer, (c) => g.answer(c)));
    },
  };
}

export const findLetter = choice((m, r, l) => new FindLetter(m, r, l));
export const missingLetter = choice((m, r, l) => new MissingLetter(m, r, l));
export const firstSound = choice((m, r, l) => new FirstSound(m, r, l));
export const blendIt = choice((m, r, l) => new BlendIt(m, r, l));
export const rhymeTime = choice((m, r, l) => new RhymeTime(m, r, l));
export const letterSounds = choice((m, r, l) => new LetterSounds(m, r, l));
export const soundBee = choice((m, r, l) => new LetterSounds(m, r, l, 'sound-bee'));
export const letterPairs = choice((m, r, l) => new LetterPairs(m, r, l));
export const letterDice = choice((m, r, l) => new LetterDice(m, r, l));
export const compoundWords = choice((m, r, l) => new CompoundWords(m, r, l));
export const sightPop = choice((m, r, l) => new SightPop(m, r, l));

export const pictureWord: Driver = {
  open(level, mode, rng) {
    const g = new PictureWord(mode, rng, lv(level));
    return seat(() => g.done, () => {
      // She carries a word card to a picture: every card still loose, to every picture still open.
      const r = g.current!;
      const picks: Pick[] = [];
      for (const card of r.cards) {
        if (r.placed.has(card.word)) continue;
        for (const picture of r.pictures) if (!r.placed.has(picture.word)) picks.push({ right: card.word === picture.word, tap: () => answer(g.place(card.word, picture.word)) });
      }
      return picks;
    });
  },
};

export const letterWheel: Driver = {
  open(level, mode, rng) {
    const g = new LetterWheel(mode, rng, lv(level));
    return seat(() => g.done, () => row(ALPHABET, g.next, (l) => g.pick(l)));
  },
};

export const abcTrain: Driver = {
  open(level, mode, rng) {
    const g = new AbcTrain(mode, rng, lv(level));
    return seat(() => g.done, () => {
      // She carries a loose letter to an empty car.
      const r = g.current!;
      const open = r.gaps.filter((car) => !r.filled.has(car));
      const used = r.gaps.filter((car) => r.filled.has(car)).map((car) => r.run[car]);
      const picks: Pick[] = [];
      for (const letter of r.loose) {
        if (used.includes(letter)) continue;
        for (const car of open) picks.push({ right: r.run[car] === letter, tap: () => answer(g.place(letter, car)) });
      }
      return picks;
    });
  },
};

export const syllableClap: Driver = {
  open(level, mode, rng) {
    const g = new SyllableClap(mode, rng, lv(level));
    // An answer is how many claps she gives before she stops (the game waits a second, then judges).
    const claps = Array.from({ length: MAX_TAPS }, (_, i) => i + 1);
    return seat(() => g.done, () =>
      row(claps, g.current!.beats.length, (n) => {
        for (let i = 0; i < n; i++) g.tap();
        return g.settle();
      }),
    );
  },
};

export const letterTiles: Driver = {
  open(level, mode, rng) {
    const g = new LetterTiles(mode, rng, lv(level));
    // The tiles still loose, by their place in the row: a tile that went into a slot is gone.
    let round = -1;
    let gone = new Set<number>();
    return seat(() => g.done, () => {
      if (g.round !== round) {
        round = g.round;
        gone = new Set();
      }
      const r = g.current!;
      const fits = (letter: string) => r.placed.some((p, i) => p === null && r.word[i] === letter);
      return r.tiles
        .map((letter, i) => ({ letter, i }))
        .filter((t) => !gone.has(t.i))
        .map((t) => ({
          right: fits(t.letter),
          tap: () => {
            const out = g.placeLoose(t.letter);
            if (out.verdict === 'right') gone.add(t.i);
            return answer(out);
          },
        }));
    });
  },
};

export const sentenceBuilder: Driver = {
  open(level, mode, rng) {
    const g = new SentenceBuilder(mode, rng, lv(level));
    return seat(() => g.done, () => {
      const r = g.current!;
      const loose = r.tiles.map((_, i) => i).filter((i) => !r.used[i]);
      return row(loose, (i) => r.tiles[i] === g.due, (i) => g.place(i));
    });
  },
};

export const spellingBee: Driver = {
  open(level, mode, rng) {
    const g = new SpellingBee(mode, rng, lv(level));
    return seat(() => g.done, () => row(g.current!.board.flat(), g.due!, (l) => g.tap(l)));
  },
};

export const sightMemory: Driver = {
  open(level, mode, rng) {
    const g = new SightMemory(mode, rng, lv(level));
    return seat(() => g.done, () => {
      // Two cards that do not match turn back by themselves; a miss is not a wrong answer here
      // (docs/decisions.md: a sight-word memory miss is not a wrong answer), so nothing she turns is judged wrong.
      g.hideMiss();
      const down = g.cards.map((_, c) => c).filter((c) => !g.matched.has(c));
      return pairPicks(down, (c) => g.partner(c), (c) => g.board.seen.has(c), (c) => pairPress(g.press(c)));
    });
  },
};

export const lookFind: Driver = {
  open(level, mode, rng) {
    const g = new LookFindGame(mode, rng, lv(level));
    // The view shuffles where each thing is hidden (LookFindView); so does the driver, by her own seed.
    const hidden = shuffle(rng, g.finds.map((f) => f.id));
    return seat(() => g.done, () => row(hidden.filter((id) => !g.finds[id].found), g.wanted!.id, (id) => g.tap(id)));
  },
};

/**
 * The spin games. A tap turns a block to its next letter; a block left resting on a wrong letter
 * for a second is the wrong try (the game judges, nobody tapped). The made-up children tap faster
 * than that, so here a tap is one turn of a block that is still loose and nothing rests: this is
 * the child who taps on and on, and it is what the audit measured.
 */
function spin(make: (mode: Mode, rng: Rng, level: number) => SpinGame): Driver {
  return {
      open(level, mode, rng) {
      const g = make(mode, rng, lv(level));
      return seat(() => g.done, () =>
        g.current!.blocks
          .map((b, i) => ({ b, i }))
          .filter((x) => !x.b.locked)
          .map((x) => ({ right: true, tap: () => answer(g.spin(x.i).out) })),
      );
    },
  };
}
export const spinBlocks = spin((m, r, l) => new SpinBlocks(m, r, l));
export const holidayWords = spin((m, r, l) => new HolidayWords(m, r, l));
export const bigBlocks = spin((m, r, l) => new BigBlocks(m, r, l));

export const wordFamily: Driver = {
  open(level, mode, rng) {
    const g = new WordFamily(mode, rng, lv(level));
    // One block turns; as in the spin games, a tap is one turn and nothing rests.
    return seat(() => g.done, () => [{ right: true, tap: () => answer(g.spin().out) }]);
  },
};

/** The reading path's record for this child: a new child's at her first sitting. */
function ladder(kept: Kept): LadderRecord {
  return (kept.ladder ??= freshRecord()) as LadderRecord;
}

export const slideSled: Driver = {
  open(level, mode, rng, kept) {
    const g = new SlideBlend(mode, rng, ladder(kept), lv(level));
    return seat(() => g.done, () => {
      // Sliding across the sounds is free; a picture tapped before the slide only points at the slide.
      const r = g.current!;
      r.sounds.forEach((_, i) => g.slide(i));
      return row(r.choices, r.answer, (w) => g.answer(w));
    });
  },
};

/**
 * The Sound Bench is the reading path: a sitting is the stone that glows for this child
 * (SoundBenchView.startStep), a sounds stone on the bench or a Blend or Words stone. Her ladder is
 * kept from sitting to sitting, as on her device.
 */
export const soundBench: Driver = {
  open(_level, mode, rng, kept) {
    const rec = ladder(kept);
    refreshStars(rec);
    const step = glowingStep(rec);
    if (step.stage === 'blend' || step.stage === 'words') {
      const g = new PathWordsGame(mode, rng, rec, step);
      return seat(() => g.done, () => {
        const r = g.current!;
        if (r.kind === 'blend') r.sounds.forEach((_, i) => g.slide(i));
        // A word with no picture is only slid: the slide's end is the round's end.
        // The view does not hand that round to the panel (pathWordsView.afterRight): it writes nothing.
        if (r.kind === 'blend' && r.choices.length === 0) return [{ right: true, tap: (): Mark[] => (g.slideDone().done ? [{ via: 'finish' }] : []) }];
        return row(r.choices, r.word, (w) => g.answer(w));
      });
    }
    const g = new SoundBench(mode, rng, rec, {
      plan: (r, random) => planStepSitting(r, random, step),
      tiles: (r) => tileSounds(r, step, introducedSounds(r)),
    });
    return seat(() => g.done, () => {
      const r = g.current!;
      if (r.step === 'blend') r.sounds.forEach((_, i) => g.slide(i));
      return row(r.choices, r.answer, (c) => g.answer(c));
    });
  },
};
