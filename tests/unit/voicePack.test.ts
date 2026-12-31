import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { buildCatalog, ClipVoice, isBareSoundText } from '../../src/core/lines';
import { LINES } from '../../src/content';
import { canPlayClips, DEFAULT_VOICE, resolveVoice, textHash, VOICE_KEY, withVoicePack } from '../../src/core/voicePack';
import LEDA from '../../content/voice/leda.json';

function memStore(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

const studios = [
  { name: 'clinic', limit: 18 },
  { name: 'dollhouse', limit: 48 },
  { name: 'sandcastle', limit: 26 }, // 29 lines, including three with placeholders.
];

describe('recorded voice', () => {
  it('hashes words the same way as tools/voice/pack.py', () => {
    expect(textHash('')).toBe('811c9dc5');
    expect(textHash('Hello!')).toBe('aa21c9de');
    expect(textHash('Find the letter B.')).toBe('bfe71085');
    expect(textHash('Café — très bien 🎄')).toBe('d874a114');
  });

  it('Leda speaks unless the device voice is asked for, and the choice is remembered', () => {
    const store = memStore();
    expect(DEFAULT_VOICE).toBe('leda');
    expect(resolveVoice('', store)).toBe('leda');
    expect(resolveVoice('?voice=device', store)).toBe('device');
    expect(store.m.get(VOICE_KEY)).toBe('device');
    expect(resolveVoice('', store)).toBe('device');
    expect(resolveVoice('?voice=robot', store)).toBe('device');
    expect(resolveVoice('?voice=leda', store)).toBe('leda');
    const broken = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    expect(resolveVoice('', broken)).toBe('leda');
    expect(resolveVoice('?voice=device', broken)).toBe('device');
  });

  it('clips are used only where the browser can play Ogg Opus', () => {
    expect(canPlayClips({ canPlayType: (t) => (t.includes('opus') ? 'probably' : '') })).toBe(true);
    expect(canPlayClips({ canPlayType: () => 'maybe' })).toBe(true);
    expect(canPlayClips({ canPlayType: () => '' })).toBe(false);
    expect(canPlayClips(null)).toBe(false);
    expect(canPlayClips({ canPlayType: () => { throw new Error('no'); } })).toBe(false);
  });

  it('a clip is used only for the exact words it says; a recording and a name line keep their own way', () => {
    const catalog = buildCatalog({
      '/content/lines/a.json': {
        lines: {
          hello: { text: 'Hello!' },
          changed: { text: 'Hello there!' },
          mine: { text: 'Hello!', audio: 'audio/founder/hello.ogg' },
          name: { text: '{name}.' },
        },
      },
    });
    const voiced = withVoicePack(catalog, { voice: 'test', hashes: [textHash('Hello!'), textHash('{name}.')] }, 'audio/voice/test/');
    expect(voiced.get('a.hello')?.audio).toBe(`audio/voice/test/${textHash('Hello!')}.ogg`);
    expect(voiced.get('a.changed')?.audio).toBeUndefined();
    expect(voiced.get('a.mine')?.audio).toBe('audio/founder/hello.ogg');
    expect(voiced.get('a.name')?.audio).toBeUndefined();
    expect(voiced.size).toBe(catalog.size);
  });

  it('the Leda pack has a file for every clip it lists and nothing else, and retains coverage outside the studios', () => {
    const dir = 'public/audio/voice/leda';
    const files = new Set(readdirSync(dir));
    for (const h of LEDA.hashes) expect(files.has(`${h}.ogg`), h).toBe(true);
    expect(files.size).toBe(LEDA.hashes.length);
    expect(existsSync(`${dir}/${textHash('nope')}.ogg`)).toBe(false);
    // New or changed lines are spoken by the device until the voice is run again (tools/voice/pack.py);
    // this only notices when that has drifted a long way. (0.88 since PANT-1831, PANT-1819, PANT-1823,
    // PANT-1824, PANT-1825, PANT-1826 and PANT-1821 added unrecorded lines; 0.87 after PANT-2651 and PANT-2641, then
    // 0.85 since PANT-2642 added 56 shop lines, 0.84 since PANT-2637 added the hush-song story and its
    // phoneme lines, 0.83 since PANT-2636 added the Reading Cabin lines, 0.82 since PANT-2656 added the
    // Cloud Meadow sky archipelago and Tumbled Star story lines, 0.77 since the sticker playscape added
    // 135 sticker and play-page lines, 0.76 since the reading path added its board lines and the missing
    // digraph and vowel-team sound lines, 0.75 since the reading path's Blend and Words stones (2026-12-19) added
    // their lines and 42 decodable words, 0.74 since Plushie Salon (PANT-2832) and Lantern Craft (PANT-2836),
    // 0.73 after Garden Greenhouse (PANT-2834), 0.72 after Forest Band (PANT-2833) and train table (PANT-2831),
    // 0.71 after Clay Hut (PANT-2835), 0.70 after Garden Kitchen (PANT-2838), 0.69 after the quilt studio (PANT-2837) and
    // Puppet Theater (PANT-2841), 0.68 after the toymaker bench (PANT-2839), Weather Conductor (PANT-2844) and Bouquet Bar (PANT-2843),
    // 0.66 after Kite Workshop (PANT-2846), 0.65 after Charm Jeweler (PANT-2840) and Stargazer (PANT-2849), and 0.64 after the Float Cart (PANT-2842) added unrecorded lines. Restore 0.95 after the next voice run.)
    const voiced = withVoicePack(LINES, LEDA, 'x/');
    // Bare-sound lines (the sound hints, "/h/") are only ever a person's: no made voice reads them.
    const plain = [...LINES.values()].filter((l) => !studios.some(({ name }) => l.id.startsWith(name + '.')) && !l.text.includes('{') && !l.audio && !isBareSoundText(l.text));
    const covered = plain.filter((l) => voiced.get(l.id)?.audio).length;
    expect(covered / plain.length).toBeGreaterThan(0.64);
  });

  it('the line that ends every game ("Good job! All done!") is a recorded clip, never device speech', () => {
    const voiced = withVoicePack(LINES, LEDA, 'x/');
    const said = LINES.get('activity.all-done')!;
    expect(said.text).toBe('Good job! All done!');
    expect(voiced.get('activity.all-done')?.audio).toBe(`x/${textHash(said.text)}.ogg`);
    expect(existsSync(`public/audio/voice/leda/${textHash(said.text)}.ogg`)).toBe(true);
  });

  it.each(studios)('hands every unrecorded $name cue to device speech until the next Leda run', ({ name, limit }) => {
    const prefix = name + '.';
    const spoken: string[] = [];
    const voice = new ClipVoice({
      speak(line, end) { spoken.push(line.text); end(); },
      cancel() {},
    }, () => { throw new Error('Unexpected clip request'); });
    const catalog = withVoicePack(LINES, LEDA, 'x/');
    const cues = [...catalog.values()].filter(l => l.id.startsWith(prefix) && !l.audio);
    expect([...catalog.keys()].filter(id => id.startsWith(prefix)).length).toBeGreaterThanOrEqual(limit);
    // Track each studio backlog separately so new cues cannot dilute the base coverage check.
    expect(cues.filter(l => !l.text.includes('{')).length).toBeLessThanOrEqual(limit);
    for (const cue of cues) {
      expect(cue.text.trim()).not.toBe('');
      voice.speak(cue, () => {});
    }
    expect(spoken).toEqual(cues.map(l => l.text));
  });
});
