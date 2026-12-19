import { describe, expect, it } from 'vitest';
import letters from '../../content/lines/letters.json';
import { SOUNDS } from '../../src/core/activities/letters/phonemeLadder';
import { SOUND_STONES } from '../../src/core/activities/letters/readingPath';

/*
 * Pure sounds (epic reading-path, design section 10; docs/sources.md "Reading path").
 * A stop said with a vowel after it ("Tuh.") teaches blending wrong: "tuh-a-puh" is not "tap".
 * The founder's recordings (docs/plan/phonics-voiceover-script.md) replace these clips through each
 * line's "audio" field. This test is a ratchet: no new vowel-tailed sound line may be added, and a
 * line that gets a pure recording must come off the list, so the list only gets shorter.
 */

type Line = { text: string; audio?: string };
const LINES = letters.lines as Record<string, Line>;

/** Today's vowel-tailed sound lines (2026-12-19). Remove a line here once its pure take is in. */
const STILL_TAILED = [
  'phoneme.b',
  'phoneme.c',
  'phoneme.d',
  'phoneme.g',
  'phoneme.h',
  'phoneme.j',
  'phoneme.k',
  'phoneme.p',
  'phoneme.q',
  'phoneme.t',
  'phoneme.w',
  'phoneme.y',
  'phoneme.ch',
  'phoneme.b.bounce',
  'phoneme.ch.bounce',
];

/** A consonant sound with a vowel after it ("Buh", "Hah", "Kwuh", "Chuh, chuh"), still on the made voice (no recorded take). */
function vowelTailed(line: Line): boolean {
  const recorded = !!line.audio && !line.audio.includes('/leda/');
  return !recorded && /^[^aeiou\s,.]+(uh|ah)\b/i.test(line.text.trim());
}

const soundLines = Object.entries(LINES).filter(([id]) => id.startsWith('phoneme.'));

describe('pure sounds', () => {
  it('no new sound line adds a vowel to a consonant', () => {
    const tailed = soundLines.filter(([, l]) => vowelTailed(l)).map(([id]) => id);
    expect(tailed.filter((id) => !STILL_TAILED.includes(id)), 'a new "uh" sound line: record it pure instead').toEqual([]);
  });

  it('the list only gets shorter: a line recorded pure must come off it', () => {
    for (const id of STILL_TAILED) {
      expect(LINES[id], `${id} is gone: take it off the list`).toBeDefined();
      expect(vowelTailed(LINES[id]), `${id} is pure now: take it off STILL_TAILED`).toBe(true);
    }
  });

  it('every sound on a reading path stone has its own line, or shares its letter on purpose', () => {
    // ck is /k/ like c, ff ll ss are f l s, wh is /w/, qu is the q line: they say their letter's sound.
    const sharesLetter = new Set(['ck', 'ff', 'll', 'ss', 'wh', 'qu']);
    const onPath = Object.values(SOUND_STONES).flat(2);
    for (const id of onPath) {
      if (sharesLetter.has(id)) {
        expect(LINES[`phoneme.${id[0]}`], id).toBeDefined();
        continue;
      }
      expect(LINES[`phoneme.${id.replace('_', '')}`], `phoneme line for ${id}`).toBeDefined();
    }
    expect(onPath.every((id) => SOUNDS.some((s) => s.id === id))).toBe(true);
  });
});
