import { describe, expect, it } from 'vitest';
import { SOUNDS } from '../../src/core/activities/letters/phonemeLadder';
import { ALTERNATE_PHONEMES, getPhoneticGuide, PHONETIC_GUIDE } from '../../src/core/phoneticGuide';
import RETAKES from '../../content/sound-audit/retakes.json';

describe('phoneticGuide completeness', () => {
  it('provides an explicit IPA, soundName, examples, howToSay, and avoid warning for every sound in SOUNDS', () => {
    for (const s of SOUNDS) {
      const entry = PHONETIC_GUIDE[s.id];
      expect(entry, `missing phonetic guide for ${s.id}`).toBeDefined();
      expect(entry!.soundName.length).toBeGreaterThan(5);
      expect(entry!.ipa.startsWith('/') && entry!.ipa.endsWith('/')).toBe(true);
      expect(entry!.examples.length).toBeGreaterThanOrEqual(2);
      expect(entry!.howToSay.length).toBeGreaterThan(10);
      expect(entry!.avoid.length).toBeGreaterThan(8);
    }
  });

  it('includes all Hush-Song variants and unique multi-sound alternates with no duplicate ids', () => {
    for (const extra of ['b.bounce', 'sh.long', 'ch.bounce']) {
      expect(getPhoneticGuide(extra)).toBeDefined();
    }
    const ids = new Set<string>(Object.keys(PHONETIC_GUIDE));
    for (const alt of ALTERNATE_PHONEMES) {
      expect(ids.has(alt.id), `duplicate alternate phoneme id ${alt.id}`).toBe(false);
      ids.add(alt.id);
      expect(alt.ipa.startsWith('/') && alt.ipa.endsWith('/')).toBe(true);
      expect(alt.examples.length).toBeGreaterThanOrEqual(2);
      expect(alt.avoid.length).toBeGreaterThan(8);
    }
    // Must explicitly cover long vowels, soft c/g, voiced th/s, short oo, vowel y, r-controlled, diphthongs
    for (const mustHave of ['a.long', 'e.long', 'i.long', 'o.long', 'u.long', 'c.soft', 'g.soft', 'th.voiced', 's.voiced', 'oo.short', 'y.long_i', 'y.long_e', 'ar', 'or', 'er', 'oi', 'ou', 'aw', 'air', 'ear', 'zh', 'schwa']) {
      expect(getPhoneticGuide(mustHave), `missing alternate ${mustHave}`).toBeDefined();
    }
  });

  it('points every other spelling at a recorded ladder sound, and names only real sounds to record again', () => {
    for (const alt of ALTERNATE_PHONEMES.filter((a) => a.sameAs)) {
      expect(PHONETIC_GUIDE[alt.sameAs!], `${alt.id} is the same sound as ${alt.sameAs}, which has no guide`).toBeDefined();
      expect(PHONETIC_GUIDE[alt.sameAs!]!.ipa, `${alt.id} and ${alt.sameAs} are not one sound`).toBe(alt.ipa);
    }
    expect(RETAKES.since).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const id of [...Object.keys(RETAKES.redo), ...Object.keys(RETAKES.listen)]) {
      expect(getPhoneticGuide(id), `retakes.json names ${id}, which is not a sound`).toBeDefined();
    }
  });
});
