import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { freshRecord, parseLadders, sound, UNITS } from '../../src/core/activities/letters/phonemeLadder';
import {
  awardWordStars,
  CLUSTERS_FROM,
  decodableAt,
  EXTRA_WORDS,
  hasCluster,
  PathWordsGame,
  pictureOf,
  planBlend,
  planWords,
  stoneWords,
  taughtSounds,
  taughtTricky,
  TRICKY_WORDS,
  wordSounds,
  WORD_SITTING,
  type WordRound,
} from '../../src/core/activities/letters/pathWords';
import { PATH, stepById, type PathStep } from '../../src/core/activities/letters/readingPath';
import { artSize } from '../../src/scenes/textures';
import { LINES } from '../../src/content';

const SEEDS = [1, 2, 3, 42, 1234, 99999];
const MODES = ['easy', 'hard'] as const;
const WORD_STONES = PATH.filter((s) => s.stage === 'blend' || s.stage === 'words');
const step = (id: string) => stepById(id)!;

/** Every word a sitting on this stone can show or say, across seeds, modes and sittings. */
function wordsShown(st: PathStep): { decode: Set<string>; tricky: Set<string> } {
  const decode = new Set<string>();
  const tricky = new Set<string>();
  for (const seed of SEEDS) {
    for (const mode of MODES) {
      for (let sitting = 1; sitting <= 4; sitting++) {
        const rounds: WordRound[] = st.stage === 'blend' ? planBlend(seededRng(seed), st, mode) : planWords(seededRng(seed + sitting), st, mode, sitting - 1);
        for (const r of rounds) {
          if (r.kind === 'tricky') {
            tricky.add(r.word);
            // Word cards are tricky words taught by now, or words that decode here.
            r.choices.forEach((c) => (taughtTricky(st).includes(c) ? tricky : decode).add(c));
          } else {
            decode.add(r.word);
            r.choices.forEach((c) => decode.add(c));
          }
        }
      }
    }
  }
  return { decode, tricky };
}

/** A word's spelling back from its sounds (a split vowel's e goes after the next consonant). */
function spell(sounds: readonly string[]): string {
  let out = '';
  for (let i = 0; i < sounds.length; i++) {
    const g = sounds[i];
    if (g.includes('_')) {
      const next = sounds[i + 1] ?? '';
      out += g[0] + next + (next.endsWith('e') ? '' : 'e'); // cage: a_e + ge share the e
      i++;
    } else out += g;
  }
  return out;
}

describe('reading path word stones: decodable only', () => {
  it('every word on a Blend or Words stone uses only sounds taught by then; tricky words only from their own Words stone', () => {
    for (const st of WORD_STONES) {
      const taught = taughtSounds(st);
      const tricky = new Set(taughtTricky(st));
      const { decode, tricky: asked } = wordsShown(st);
      expect(decode.size, st.id).toBeGreaterThan(0);
      for (const w of decode) {
        if (st.unit.unit < CLUSTERS_FROM) expect(hasCluster(w), `${st.id}: "${w}" starts or ends on two consonants`).toBe(false);
        const bad = wordSounds(w).filter((id) => !taught.has(id));
        expect(bad, `${st.id}: "${w}" uses sounds not taught yet`).toEqual([]);
      }
      for (const w of asked) expect(tricky.has(w), `${st.id}: tricky "${w}" not taught yet`).toBe(true);
    }
  });

  it('splits spell their words, and every split sound is a ladder sound', () => {
    for (const st of WORD_STONES) {
      for (const w of stoneWords(st)) {
        const sounds = wordSounds(w);
        expect(spell(sounds), w).toBe(w);
        sounds.forEach((id) => expect(() => sound(id), `${w}: ${id}`).not.toThrow());
      }
    }
  });

  it('every extra word belongs to its unit: it decodes at the Blend stone and needs a sound new in that unit', () => {
    for (const [unitId, words] of Object.entries(EXTRA_WORDS)) {
      const unit = UNITS.find((u) => u.id === unitId)!;
      const blend = step(`${unitId}-blend`);
      const earlier = PATH.filter((s) => s.stage === 'blend' && s.index < blend.index).at(-1);
      for (const w of words) {
        expect(decodableAt(w, blend), w).toBe(true);
        expect(pictureOf(w), w).toBeTruthy();
        if (earlier && unit.id !== 'u8') expect(decodableAt(w, earlier), `${w} could be read a unit sooner`).toBe(false);
      }
    }
  });

  it('every picture a word stone shows is real art', () => {
    for (const st of WORD_STONES) {
      for (const w of wordsShown(st).decode) {
        const pic = pictureOf(w);
        if (pic) expect(() => artSize(pic), `${w}: ${pic}`).not.toThrow();
      }
    }
  });

  it('every word on a stone can be said (a words line), and every tricky word too (a sight line)', () => {
    for (const st of WORD_STONES) for (const w of wordsShown(st).decode) expect(LINES.has(`words.${w}`), `words.${w}`).toBe(true);
    for (const w of Object.values(TRICKY_WORDS).flat()) expect(LINES.has(`words.sight.${w.toLowerCase()}`), w).toBe(true);
  });

  it('tricky words: P1 as refined (she waits for sh in u7), each taught once, never asked as a word to sound out', () => {
    expect(Object.keys(TRICKY_WORDS)).toEqual(['u5', 'u6', 'u7']);
    const all = Object.values(TRICKY_WORDS).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(TRICKY_WORDS.u7).toContain('she');
    expect(TRICKY_WORDS.u6).not.toContain('she');
    // "the", "he" look letter by letter decodable, but their sounds are not the letters' sounds: never a Blend or read word.
    const lower = new Set(all.map((w) => w.toLowerCase()));
    for (const st of WORD_STONES) for (const w of stoneWords(st)) expect(lower.has(w), `${st.id}: ${w}`).toBe(false);
  });
});

describe('reading path word stones: sittings', () => {
  it('a Blend stone is 4 rounds, at least 2 with pictures to tap, distractors with other pictures', () => {
    for (const st of PATH.filter((s) => s.stage === 'blend')) {
      for (const seed of SEEDS) {
        for (const mode of MODES) {
          const rounds = planBlend(seededRng(seed), st, mode);
          expect(rounds, st.id).toHaveLength(WORD_SITTING.blend);
          expect(rounds.filter((r) => r.choices.length > 0).length, st.id).toBeGreaterThanOrEqual(2);
          expect(new Set(rounds.map((r) => r.word)).size, st.id).toBe(rounds.length);
          for (const r of rounds) {
            if (r.choices.length === 0) continue;
            expect(r.choices, `${st.id} ${r.word}`).toHaveLength(mode === 'hard' ? 3 : 2);
            expect(r.choices).toContain(r.word);
            expect(new Set(r.choices.map((c) => pictureOf(c))).size).toBe(r.choices.length);
            if (mode === 'easy') expect(r.choices.filter((c) => c[0] === r.word[0])).toEqual([r.word]);
          }
        }
      }
    }
  });

  it('a Words stone opens on a word to read, teaches up to 3 new tricky words (all of them come round), and reviews one', () => {
    const u6 = step('u6-words');
    const seen = new Set<string>();
    for (let plays = 0; plays < 4; plays++) {
      const rounds = planWords(seededRng(plays), u6, 'easy', plays);
      expect(rounds[0].kind).toBe('read');
      const tricky = rounds.filter((r) => r.kind === 'tricky').map((r) => r.word);
      const fresh = tricky.filter((w) => TRICKY_WORDS.u6.includes(w));
      expect(fresh.length).toBe(3);
      expect(tricky.filter((w) => TRICKY_WORDS.u5.includes(w))).toHaveLength(1);
      expect(rounds.filter((r) => r.kind === 'read').length).toBeGreaterThanOrEqual(2);
      fresh.forEach((w) => seen.add(w));
    }
    expect([...seen].sort()).toEqual([...TRICKY_WORDS.u6].sort());
    // No tricky words before u5: four words to read.
    const u1 = planWords(seededRng(1), step('u1-words'), 'easy', 0);
    expect(u1.map((r) => r.kind)).toEqual(['read', 'read', 'read', 'read']);
  });
});

describe('reading path word stones: stars', () => {
  it('one star finished, two with at most one help, three with a second clean finish in a later sitting', () => {
    const rec = freshRecord();
    const st = step('u1-blend');
    rec.sittings = 1;
    expect(awardWordStars(rec, st, 3)).toBe(1);
    rec.sittings = 2;
    expect(awardWordStars(rec, st, 1)).toBe(2);
    expect(awardWordStars(rec, st, 0)).toBe(2); // same sitting: not yet three
    rec.sittings = 3;
    expect(awardWordStars(rec, st, 5)).toBe(2); // never goes down
    rec.sittings = 4;
    expect(awardWordStars(rec, st, 0)).toBe(3);
  });

  it('a game counts its sitting, plays every round, and earns its stars from the helps', () => {
    for (const id of ['u1-blend', 'u1-words', 'u6-words']) {
      const rec = freshRecord();
      const g = new PathWordsGame('easy', seededRng(7), rec, step(id));
      expect(rec.sittings).toBe(1);
      let wrongOnce = true;
      for (let guard = 0; !g.done && guard < 50; guard++) {
        const r = g.current!;
        if (r.kind === 'blend') {
          r.sounds.forEach((_, i) => g.slide(i));
          if (r.choices.length === 0) {
            expect(g.slideDone().verdict).toBe('right');
            continue;
          }
        }
        if (wrongOnce && r.choices.length > 1) {
          wrongOnce = false;
          expect(g.answer(r.choices.find((c) => c !== r.word)!).verdict).toBe('wrong');
        }
        expect(g.answer(r.word).verdict).toBe('right');
      }
      expect(g.done, id).toBe(true);
      expect(g.helped).toBe(1);
      expect(g.stars).toBe(2);
      expect(rec.path?.[id]).toBe(2);
    }
  });

  it('a picture before the slide is ignored; help counts once per round', () => {
    const rec = freshRecord();
    const b = new PathWordsGame('easy', seededRng(3), rec, step('u1-blend'));
    const r = b.current!;
    if (r.choices.length > 0) expect(b.answer(r.word).verdict).toBe('ignored');
    const w = new PathWordsGame('easy', seededRng(3), rec, step('u1-words'));
    expect(w.help().length).toBeGreaterThan(0);
    w.help();
    expect(w.helped).toBe(1);
  });

  it('a Words stone takes its tricky words in turn by its own plays, whatever else was played in between', () => {
    const rec = freshRecord();
    const seen = new Set<string>();
    for (let k = 0; k < 2; k++) {
      rec.sittings += 3; // Sounds and Blend sittings in between (any number)
      const g = new PathWordsGame('easy', seededRng(k), rec, step('u5-words'));
      g.rounds.filter((r) => r.kind === 'tricky').forEach((r) => seen.add(r.word));
    }
    expect(rec.pathPlays?.['u5-words']).toBe(2);
    expect([...seen].sort()).toEqual([...TRICKY_WORDS.u5].sort());
    // Saved and read back.
    const back = parseLadders(JSON.stringify({ v: 1, children: { c: rec } })).children.c!;
    expect(back.pathPlays).toEqual({ 'u5-words': 2 });
  });

  it('refuses a stone that is not a word stone', () => {
    expect(() => new PathWordsGame('easy', seededRng(1), freshRecord(), step('u1-sounds-s-a'))).toThrow();
  });
});
