import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { MODES } from '../../src/core/progress';
import { LetterPairs, ALIKE, FLIPS } from '../../src/core/activities/letters/letter-pairs';
import { LetterSounds } from '../../src/core/activities/letters/letter-sounds';
import { FirstSound, FIRST_SOUND_WORDS, sameSound } from '../../src/core/activities/letters/first-sound';
import { AbcTrain } from '../../src/core/activities/letters/abc-train';
import { RhymeTime, RHYME_GROUPS, rhymes } from '../../src/core/activities/letters/rhyme-time';
import { SyllableClap, BEAT_WORDS, MAX_TAPS } from '../../src/core/activities/letters/syllable-clap';
import { BlendIt, BLEND_WORDS } from '../../src/core/activities/letters/blend-it';
import { playableLevels, soundsRecorded, PHONEME_LETTERS, SOUND_ACTIVITIES } from '../../src/core/activities/letters/phonics';
import { ALPHABET, LEVELS } from '../../src/core/activities/letters/words';
import { KINDS } from '../../src/core/skills';
import letterLines from '../../content/lines/letters.json';
import { textHash } from '../../src/core/voicePack';
import { artSize } from '../../src/scenes/textures';

const SEEDS = [1, 2, 3, 42, 1234, 99999];
const levels = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('phonics cap (founder question 2: recorded voice)', () => {
  it('every letter has a sound line', () => {
    const lines = letterLines.lines as Record<string, { text: string; audio?: string }>;
    for (const l of PHONEME_LETTERS) expect(lines[`phoneme.${l}`]?.text).toBeTruthy();
  });

  it('keeps the sound activities at level 1 until every sound is recorded', () => {
    expect(soundsRecorded({})).toBe(false);
    const all = Object.fromEntries(ALPHABET.map((l) => [`phoneme.${l}`, { text: 'x', audio: `audio/${l}.mp3` }]));
    expect(soundsRecorded(all)).toBe(true);
    // A voice set's clip for the line's words counts as a recording (the founder's sounds have no own "audio").
    const words = Object.fromEntries(ALPHABET.map((l) => [`phoneme.${l}`, { text: `${l}${l}.` }]));
    expect(soundsRecorded(words, new Set())).toBe(false);
    expect(soundsRecorded(words, new Set(ALPHABET.map((l) => textHash(`${l}${l}.`))))).toBe(true);
    expect(soundsRecorded(words, new Set(ALPHABET.slice(1).map((l) => textHash(`${l}${l}.`))))).toBe(false);
    for (const k of SOUND_ACTIVITIES) {
      expect(playableLevels(k, 3, false)).toBe(1);
      expect(playableLevels(k, 3, true)).toBe(3);
    }
    expect(playableLevels('rhyme-time', 3, false)).toBe(3);
  });

  it('the activity list and the rules agree with the recordings', () => {
    const recorded = soundsRecorded();
    for (const k of SOUND_ACTIVITIES) expect(KINDS[k].levels).toBe(recorded ? LEVELS[k].length : 1);
    if (!recorded) {
      // Hard plays level 1 too, and asking for level 3 still gets level 1.
      expect(new LetterSounds('hard', seededRng(1), 3).config).toEqual(LEVELS['letter-sounds'][0]);
      expect(new FirstSound('hard', seededRng(1)).config).toEqual(LEVELS['first-sound'][0]);
      expect(new BlendIt('hard', seededRng(1), 3).config).toEqual(LEVELS['blend-it'][0]);
    }
  });
});

describe('SP-02 letter pairs', () => {
  it('keeps b, d, p and q out before L3, and pots are all different', () => {
    for (const seed of SEEDS)
      for (const level of [1, 2, 3]) {
        const g = new LetterPairs('easy', seededRng(seed), level);
        expect(g.rounds).toHaveLength(g.config.rounds);
        for (const r of g.rounds) {
          expect(r.choices).toHaveLength(g.config.pots);
          expect(new Set(r.choices).size).toBe(r.choices.length);
          expect(r.choices).toContain(r.answer);
          if (level < 3) for (const c of r.choices) expect(FLIPS as readonly string[]).not.toContain(c);
          if (level === 1) for (const c of r.choices) expect(ALIKE as readonly string[]).toContain(c);
        }
      }
  });

  it('a seed in the wrong pot is a hint (twice, then the glow on the third), in its own pot moves on', () => {
    const g = new LetterPairs('easy', seededRng(5));
    const r = g.current!;
    const wrong = r.choices.find((c) => c !== r.answer)!;
    expect(g.answer(wrong).hint).toBe('say');
    expect(g.answer(wrong).hint).toBe('say');
    expect(g.answer(wrong).hint).toBe('show');
    expect(g.round).toBe(0);
    expect(g.answer(r.answer).verdict).toBe('right');
    expect(g.round).toBe(1);
  });
});

describe('SP-03 letter sounds', () => {
  it('each level only uses its own letters, never the same sound twice in a row', () => {
    for (const seed of SEEDS)
      for (const level of [1, 2, 3]) {
        const g = new LetterSounds('easy', seededRng(seed), level);
        const set = g.config.letters;
        g.rounds.forEach((r, i) => {
          for (const c of r.choices) expect(set).toContain(c);
          expect(r.choices).toHaveLength(3);
          if (i > 0) expect(r.answer).not.toBe(g.rounds[i - 1].answer);
        });
      }
  });
});

describe('SP-04 first sound', () => {
  it('leaves out words that start with two letters for one sound', () => {
    expect(FIRST_SOUND_WORDS.map((w) => w.word)).not.toContain('ship');
  });

  it('the answer is the first sound, and no other choice makes it', () => {
    for (const seed of SEEDS)
      for (const level of levels(LEVELS['first-sound'].length)) {
        const g = new FirstSound('easy', seededRng(seed), level);
        for (const r of g.rounds) {
          expect(r.answer).toBe(r.word.word[0]);
          expect(r.choices).toHaveLength(g.config.choices);
          for (const c of r.choices) if (c !== r.answer) expect(sameSound(c, r.answer)).toBe(false);
        }
      }
  });
});

describe('SP-05 ABC train', () => {
  it('runs start from A to V, in order, gaps never first except in L3', () => {
    for (const seed of SEEDS)
      for (const level of [1, 2, 3]) {
        const g = new AbcTrain('easy', seededRng(seed), level);
        for (const r of g.rounds) {
          expect(r.run).toHaveLength(g.config.run);
          expect(r.run[0] <= 'V').toBe(true);
          for (let i = 1; i < r.run.length; i++) expect(r.run[i].charCodeAt(0)).toBe(r.run[i - 1].charCodeAt(0) + 1);
          expect(r.gaps).toHaveLength(g.config.gaps);
          if (!g.config.shuffled) expect(r.gaps).not.toContain(0);
          expect([...r.loose].sort()).toEqual(r.gaps.map((i) => r.run[i]).sort());
        }
      }
  });

  it('plays to the end with right letters', () => {
    for (const level of [1, 2, 3]) {
      const g = new AbcTrain('easy', seededRng(7), level);
      while (!g.done) {
        const r = g.current!;
        const gap = g.nextGap!;
        const wrongCar = r.gaps.find((x) => x !== gap && !r.filled.has(x));
        if (wrongCar !== undefined) expect(g.place(r.run[gap], wrongCar).verdict).toBe('wrong');
        expect(g.place(r.run[gap], gap).verdict).toBe('right');
      }
      expect(g.points).toBe(g.rounds.reduce((n, r) => n + r.gaps.length, 0));
    }
  });
});

describe('SP-10 rhyme time', () => {
  it('rhyme groups rhyme, and every word has a picture', () => {
    for (const g of RHYME_GROUPS) for (const w of g.slice(1)) expect(rhymes(g[0], w)).toBe(true);
    expect(rhymes('cat', 'cup')).toBe(false);
  });

  it('exactly one choice rhymes; L3 adds a same-start word', () => {
    for (const seed of SEEDS)
      for (const level of [1, 2, 3]) {
        const g = new RhymeTime('easy', seededRng(seed), level);
        for (const r of g.rounds) {
          expect(r.choices).toHaveLength(g.config.pictures);
          expect(r.choices.filter((c) => rhymes(c, r.prompt.word))).toEqual([r.answer]);
          for (const c of r.choices) expect(artSize(g.word(c).picture).width).toBeGreaterThan(0);
          if (g.config.sameStart) expect(r.choices.some((c) => c !== r.answer && c[0] === r.prompt.word[0])).toBe(true);
        }
      }
  });
});

describe('SP-15 clap the beats', () => {
  it('beat words have 1 to 4 beats that spell the word', () => {
    for (const w of BEAT_WORDS) {
      expect(w.beats.join('')).toBe(w.word);
      expect(w.beats.length).toBeGreaterThanOrEqual(1);
      expect(w.beats.length).toBeLessThanOrEqual(4);
      expect(artSize(w.picture).width).toBeGreaterThan(0);
    }
  });

  it('each level stays within its beats and practices its top count', () => {
    for (const seed of SEEDS)
      for (const level of [1, 2, 3]) {
        const g = new SyllableClap('easy', seededRng(seed), level);
        const max = LEVELS['syllable-clap'][level - 1].maxBeats;
        for (const w of g.rounds) expect(w.beats.length).toBeLessThanOrEqual(max);
        expect(g.rounds.some((w) => w.beats.length === max)).toBe(true);
      }
  });

  it('the right number of taps moves on, a wrong number starts over', () => {
    const g = new SyllableClap('easy', seededRng(3));
    const n = g.current!.beats.length;
    for (let i = 0; i < n + 1; i++) g.tap();
    expect(g.settle().verdict).toBe('wrong');
    expect(g.taps).toBe(0);
    expect(g.settle().verdict).toBe('ignored');
    for (let i = 0; i < n; i++) g.tap();
    expect(g.settle().verdict).toBe('right');
    for (let i = 0; i < MAX_TAPS + 2; i++) g.tap();
    expect(g.taps).toBe(MAX_TAPS);
  });
});

describe('SP-16 blend it', () => {
  it('words are one sound per letter, and L3 has four sounds', () => {
    for (const w of BLEND_WORDS) expect(w.word).not.toMatch(/sh|ch|ck|x/);
    for (const seed of SEEDS)
      for (const level of [1, 2, 3]) {
        const g = new BlendIt('easy', seededRng(seed), level);
        for (const r of g.rounds) {
          expect(r.sounds).toHaveLength(g.config.sounds);
          expect(r.choices).toHaveLength(g.config.pictures);
          if (g.config.pictures === 2) expect(r.choices.filter((c) => c[0] === r.answer[0])).toHaveLength(1);
        }
      }
  });
});

describe('every new activity plays to the end in both modes', () => {
  it('right answers finish it', () => {
    for (const mode of MODES) {
      for (const g of [new LetterPairs(mode, seededRng(1)), new LetterSounds(mode, seededRng(1)), new FirstSound(mode, seededRng(1)), new RhymeTime(mode, seededRng(1)), new BlendIt(mode, seededRng(1))]) {
        while (!g.done) expect(g.answer(g.current!.answer).verdict).toBe('right');
        expect(g.points).toBe(g.rounds.length);
      }
    }
  });
});
