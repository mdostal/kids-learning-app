import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { LINES, VOICE_LAYERS } from '../../src/content';
import { withVoicePacks } from '../../src/core/voicePack';
import { PHONEME_LETTERS, phonemeId, soundsRecorded } from '../../src/core/activities/letters/phonics';

/**
 * A line's own "audio" is a person's recording (the bare letter sounds first).
 * It wins over the voice pack, so a named clip that is not in the install would
 * silently fall back to the device voice while the phoneme gate still opens the
 * sound activities' levels. These checks make a bad swap fail the build instead.
 */
describe('recordings named by lines', () => {
  it('every "audio" path is a relative file that ships in the install', () => {
    for (const line of LINES.values()) {
      if (!line.audio) continue;
      expect(line.audio.includes('://'), `${line.id}: ${line.audio} (nothing is fetched during play)`).toBe(false);
      expect(line.audio.startsWith('/'), `${line.id}: ${line.audio}`).toBe(false);
      expect(line.audio.split('/').includes('..'), `${line.id}: ${line.audio}`).toBe(false);
      expect(existsSync(`public/${line.audio}`), `${line.id}: public/${line.audio} is missing`).toBe(true);
    }
  });

  it('the phoneme gate agrees with the clips actually present', () => {
    // What the game plays: a line's own clip, else the first voice set with a clip for its words.
    const voiced = withVoicePacks(LINES, VOICE_LAYERS);
    const onDisk = PHONEME_LETTERS.every((l) => {
      const audio = voiced.get(phonemeId(l))?.audio;
      return Boolean(audio) && existsSync(`public/${audio}`);
    });
    expect(soundsRecorded()).toBe(onDisk);
  });
});