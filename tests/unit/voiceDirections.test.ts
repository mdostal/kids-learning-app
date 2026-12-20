import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/content';
import { DIRECTIONS, directionFor, directionText, phonicsGuideFor, soundVariant } from '../../src/core/voiceDirections';
import { phonicsSection } from '../../src/core/voiceSections';

/**
 * "What it should be" (founder, 2026-12-20): every clip shows how to say it in the Voice Studio.
 * content/voice-directions.json + src/core/phoneticGuide.ts.
 */
const phonemes = [...LINES.keys()].filter((id) => id.startsWith('letters.phoneme.'));
const phonics = phonicsSection(LINES);

describe('voice directions', () => {
  it('every phonics sound line has a pure-sound direction: the sound, how to make it, and an example word', () => {
    expect(phonemes.length).toBeGreaterThan(40);
    const missing = phonemes.filter((id) => {
      const d = directionFor(id);
      return !(d.source === 'phonics' || d.source === 'line') || d.say.length < 20 || !d.example;
    });
    expect(missing, 'add the sound to src/core/phoneticGuide.ts or a "lines" entry in content/voice-directions.json').toEqual([]);
    for (const id of phonemes) expect(phonicsGuideFor(id), id).toBeDefined();
  });

  it('a stop sound says plainly: no "uh", and gives its example', () => {
    const t = directionFor('letters.phoneme.t');
    expect(t.ipa).toBe('/t/');
    expect(t.say).toMatch(/tuh/i);
    expect(t.say).toContain('"tap"');
    expect(directionFor('letters.phoneme.b').say).toMatch(/buh/i);
    expect(directionFor('letters.phoneme.p').avoid).toMatch(/puh/i);
  });

  it('held and bounced takes get their own pace (the slide and the three taps)', () => {
    expect(soundVariant('letters.phoneme.sh.long')).toBe('long');
    expect(soundVariant('letters.phoneme.b.bounce')).toBe('bounce');
    expect(soundVariant('letters.phoneme.b')).toBeNull();
    expect(directionFor('letters.phoneme.sh.long').pace).toBe(DIRECTIONS.variants.long);
    expect(directionFor('letters.phoneme.ch.bounce').say).toContain(DIRECTIONS.variants.bounce);
  });

  it('digraphs and patterns find their guide entry (ae is a_e, q says qu)', () => {
    expect(phonicsGuideFor('letters.phoneme.ae')?.id).toBe('a_e');
    expect(phonicsGuideFor('letters.phoneme.q')?.id).toBe('qu');
    expect(directionFor('letters.phoneme.x').source).toBe('line');
  });

  it('every line in the Phonics section, and every line at all, has who, mood and pace', () => {
    for (const { id } of phonics.items) {
      const d = directionFor(id);
      expect(d.who && d.mood && d.pace, id).toBeTruthy();
    }
    for (const id of LINES.keys()) {
      const d = directionFor(id);
      expect(d.who && d.mood && d.pace, id).toBeTruthy();
      expect(directionText(d)).not.toMatch(/: \./);
    }
  });

  it('the most specific entry wins, field by field', () => {
    const owlet = directionFor('hush.owlet.yawn');
    expect(owlet.who).toMatch(/Owlet/);
    expect(owlet.pace).toBe(DIRECTIONS.files.hush!.pace);
    expect(directionFor('words.sight.the').say).toMatch(/not sound it out/i);
    expect(directionFor('guide.welcome').who).toMatch(/Nubbin/);
  });

  it('every entry in content/voice-directions.json is about a line or file that exists', () => {
    const files = new Set([...LINES.keys()].map((id) => id.slice(0, id.indexOf('.'))));
    expect(Object.keys(DIRECTIONS.files).filter((f) => !files.has(f))).toEqual([]);
    expect(Object.keys(DIRECTIONS.prefixes).filter((p) => ![...LINES.keys()].some((id) => id.startsWith(p)))).toEqual([]);
    expect(Object.keys(DIRECTIONS.lines).filter((id) => !LINES.has(id))).toEqual([]);
  });
});
