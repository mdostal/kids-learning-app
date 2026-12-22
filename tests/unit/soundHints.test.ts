import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { LINES } from '../../src/content';
import { SOUNDS } from '../../src/core/activities/letters/phonemeLadder';
import { ALTERNATE_PHONEMES, PHONETIC_GUIDE } from '../../src/core/phoneticGuide';
import { isBareSoundText, LinePlayer, NativeTtsVoice, TtsVoice, type SpeechLike } from '../../src/core/lines';
import { cleanWordTimes, HINT_GROUPS, hintFor, hintWords, isHintLine, SOUND_HINTS, wordTimesFromTaps } from '../../src/core/soundHints';
import { directionFor } from '../../src/core/voiceDirections';
import { sectionKey, sectionLabel, sectionLines, phonicsSection, type SectionContext } from '../../src/core/voiceSections';
import { planExport, TakeIndex, takeKey, type TakeRecord } from '../../src/core/voiceStudio';
import { textHash } from '../../src/core/voicePack';
// @ts-expect-error plain JS tool, no types
import { pickIds } from '../../tools/voice/make-voice.mjs';

/**
 * Sound hints (founder 12-20): content/lines/hints.json, read in the Voice Studio for the hint card.
 * One hint per sound of the phonics set, 3-4 easy picture words each, and a three-times line per sound.
 */
const RAW = JSON.parse(readFileSync('content/lines/hints.json', 'utf8')) as { lines: Record<string, { text: string; words?: string[]; sound?: string; spelling?: string; show?: string; hold?: boolean }> };

/** The phonics set: the ladder's sounds and the guide's other sounds, minus the Hush Song variants and other spellings (sameAs). */
const WANTED = [
  ...SOUNDS.map((s) => s.id),
  ...Object.values(PHONETIC_GUIDE)
    .filter((g) => g.category !== 'story-variant')
    .map((g) => g.id),
  ...ALTERNATE_PHONEMES.filter((a) => !a.sameAs).map((a) => a.id),
];

const STOPS = ['b', 'd', 'g', 'k', 'p', 't', 'c', 'ck'];
const HELD = ['m', 's', 'f', 'n', 'a', 'e', 'i', 'o', 'u', 'sh'];

describe('sound hints: content/lines/hints.json', () => {
  it('has one hint for every sound in the phonics set, and nothing else', () => {
    const have = SOUND_HINTS.map((h) => h.sound);
    expect(new Set(have).size).toBe(have.length);
    expect([...have].sort()).toEqual([...new Set(WANTED)].sort());
    expect(have).not.toContain('b.bounce');
    expect(have).not.toContain('a.long'); // same as a_e
  });

  it('every hint and three-times line is in the catalog under hints.<sound> and hints.three.<sound>, ids unique', () => {
    const ids = Object.keys(RAW.lines);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(SOUND_HINTS.length * 2);
    for (const h of SOUND_HINTS) {
      expect(h.lineId).toBe(`hints.${h.sound.replace(/_/g, '-')}`);
      expect(h.threeId).toBe(`hints.three.${h.sound.replace(/_/g, '-')}`);
      expect(LINES.has(h.lineId), h.lineId).toBe(true);
      expect(LINES.has(h.threeId), h.threeId).toBe(true);
      expect(isHintLine(h.lineId) && isHintLine(h.threeId)).toBe(true);
    }
  });

  it('each hint names the sound bare between slashes and 3 or 4 words, in the warm pattern', () => {
    for (const h of SOUND_HINTS) {
      expect(h.words.length, h.lineId).toBeGreaterThanOrEqual(3);
      expect(h.words.length, h.lineId).toBeLessThanOrEqual(4);
      expect(new Set(h.words).size, h.lineId).toBe(h.words.length);
      expect(h.show, h.lineId).toMatch(/^\/[^/\s]+\/$/);
      const letters = h.spelling.replace('-', '').length > 1 ? 'These letters make' : 'This letter makes';
      const list = `${h.words.slice(0, -1).join(', ')} and ${h.words[h.words.length - 1]}`;
      expect(LINES.get(h.lineId)!.text).toBe(`${letters} the ${h.show} sound, like in ${list}.`);
      expect(isBareSoundText(h.text), h.lineId).toBe(true);
      for (const w of h.words) expect(w, h.lineId).toMatch(/^[a-z][a-z-]*$/); // plain lowercase words, no names
    }
    expect(LINES.get('hints.h')!.text).toBe('This letter makes the /h/ sound, like in hat, happy and heart.');
    expect(LINES.get('hints.a-e')!.text).toMatch(/^These letters make the \/ā\/ sound/);
  });

  it('a word shows the spelling the child is looking at (where the word spells the sound that way)', () => {
    const spelled = (w: string, sp: string) => {
      if (sp.includes('-')) {
        const [v, e] = sp.split('-');
        return new RegExp(`${v}[^aeiou]${e}`).test(w);
      }
      return w.includes(sp);
    };
    for (const h of SOUND_HINTS) for (const w of h.words) expect(spelled(w, h.spelling), `${h.lineId}: "${w}" has no "${h.spelling}"`).toBe(true);
  });

  it('three-times lines: quick sounds three times with gaps, sounds you can hold once, held', () => {
    for (const h of SOUND_HINTS) {
      const t = LINES.get(h.threeId)!.text;
      expect(isBareSoundText(t), h.threeId).toBe(true);
      if (h.hold) expect(t, h.threeId).toMatch(/^\/[^/]+\/( buzzy)? \(hold it, once\)$/);
      else expect(t.split(' ... '), h.threeId).toHaveLength(3);
    }
    for (const s of STOPS) expect(hintFor(`hints.${s}`)?.hold, s).toBe(false);
    for (const s of HELD) expect(hintFor(`hints.${s}`)?.hold, s).toBe(true);
    expect(LINES.get('hints.three.b')!.text).toBe('/b/ ... /b/ ... /b/');
    // The voiced th is not the same words as the quiet th (one take serves lines with the same words).
    expect(LINES.get('hints.three.th.voiced')!.text).not.toBe(LINES.get('hints.three.th')!.text);
  });

  it('every hint line has a direction: say the sound bare, a pause before each word, a smile', () => {
    for (const h of SOUND_HINTS) {
      const d = directionFor(h.lineId);
      expect(d.source, h.lineId).toBe('line');
      expect(d.say, h.lineId).toContain(h.show);
      if (h.sound !== 'schwa') expect(d.say, h.lineId).toMatch(/BARE/);
      for (const w of h.words) expect(d.say, h.lineId).toContain(w);
      expect(d.pace, h.lineId).toMatch(/pause/i);
      expect(d.mood, h.lineId).toMatch(/smil/i);
      const t = directionFor(h.threeId);
      expect(t.source, h.threeId).toBe('line');
      expect(t.say, h.threeId).toMatch(h.hold ? /held/ : /three times/);
    }
    expect(directionFor('hints.h').say).toMatch(/not the letter name "H"/);
  });
});

describe('sound hints are never spoken by the device', () => {
  it('a bare sound between slashes is spotted; ordinary lines are not', () => {
    expect(isBareSoundText('This letter makes the /h/ sound, like in hat.')).toBe(true);
    expect(isBareSoundText('/b/ ... /b/ ... /b/')).toBe(true);
    expect(isBareSoundText('/ā/ (hold it, once)')).toBe(true);
    expect(isBareSoundText('Buh, buh, buh.')).toBe(false);
    expect(isBareSoundText('Half and/or whole.')).toBe(false);
    for (const l of LINES.values()) if (!isHintLine(l.id)) expect(isBareSoundText(l.text), l.id).toBe(false);
  });

  it('the device voice (web and native) stays silent for one and still ends it', () => {
    const synth: SpeechLike = { speak: vi.fn(), cancel: vi.fn() };
    const tts = new TtsVoice(synth, (text) => ({ text }) as unknown as SpeechSynthesisUtterance);
    const end = vi.fn();
    tts.speak(LINES.get('hints.h')!, end);
    expect(synth.speak).not.toHaveBeenCalled();
    expect(end).toHaveBeenCalledTimes(1);
    tts.speak(LINES.get('guide.welcome') ?? { id: 'x', text: 'Hello.' }, vi.fn());
    expect(synth.speak).toHaveBeenCalledTimes(1);

    const native = { speak: vi.fn(() => Promise.resolve()), stop: vi.fn(() => Promise.resolve()) };
    const nend = vi.fn();
    new NativeTtsVoice(native).speak(LINES.get('hints.three.b')!, nend);
    expect(native.speak).not.toHaveBeenCalled();
    expect(nend).toHaveBeenCalledTimes(1);
  });

  it('no game code says a hint line yet (the hint card comes later)', () => {
    const player = new LinePlayer(LINES, { speak: vi.fn(), cancel: vi.fn() }, { unlocked: true, muted: false, onMuteChange: () => () => undefined });
    expect(player.has('hints.h')).toBe(true); // in the catalog, so the studio lists it
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.ts') ? [`${dir}/${e.name}`] : []));
    for (const f of walk('src')) {
      if (f.includes('/voiceStudio/') || f.endsWith('soundHints.ts') || f.endsWith('voiceSections.ts')) continue;
      const src = readFileSync(f, 'utf8');
      expect(/\bline(Group)?\(\s*'hints\./.test(src), f).toBe(false);
    }
  });

  it('a made voice is never generated for them (tools/voice/make-voice.mjs)', () => {
    const all = new Map([...LINES.values()].map((l) => [l.id, l.text]));
    const ids: string[] = pickIds(all, { every: true });
    expect(ids.some((id) => id.startsWith('hints.'))).toBe(false);
    expect(ids).toContain('letters.phoneme.b');
  });
});

describe('sound hints in the Voice Studio', () => {
  const ctx = (): SectionContext => ({
    catalog: LINES,
    phonics: phonicsSection(LINES),
    stateOf: () => 'none',
    markOf: () => undefined,
    hasVoice: () => false,
    matches: () => false,
  });

  it('two groups, each in teaching order: the hints, then the three-times sounds', () => {
    expect(HINT_GROUPS.map((g) => g.label)).toEqual(['Sound hints', 'Sounds, three times']);
    const hints = sectionLines({ kind: 'hints', group: 'hint' }, ctx()).map((l) => l.id);
    expect(hints.slice(0, 6)).toEqual(['hints.s', 'hints.a', 'hints.t', 'hints.p', 'hints.i', 'hints.n']);
    expect(hints).toHaveLength(SOUND_HINTS.length);
    const three = sectionLines({ kind: 'hints', group: 'three' }, ctx()).map((l) => l.id);
    expect(three[0]).toBe('hints.three.s');
    expect(three).toHaveLength(SOUND_HINTS.length);
    expect(sectionKey({ kind: 'hints', group: 'three' })).toBe('hints:three');
    expect(sectionLabel({ kind: 'hints', group: 'hint' })).toBe('Sound hints');
  });

  it('a hint line has chips to tap; other lines none', () => {
    expect(hintWords('hints.h')).toEqual(['hat', 'happy', 'heart']);
    expect(hintWords('hints.three.h')).toEqual([]);
    expect(hintWords('letters.phoneme.h')).toEqual([]);
  });
});

describe('word timing', () => {
  const words = ['hat', 'happy', 'heart'];

  it('taps become times in the saved clip: the trimmed lead taken off, the last tap of a word wins, in word order', () => {
    const taps = [
      { index: 0, atMs: 1400 },
      { index: 2, atMs: 3000 },
      { index: 1, atMs: 2000 },
      { index: 1, atMs: 2150 },
    ];
    expect(wordTimesFromTaps(words, taps, 600, 5000)).toEqual([
      { word: 'hat', atMs: 800 },
      { word: 'happy', atMs: 1550 },
      { word: 'heart', atMs: 2400 },
    ]);
  });

  it('is optional and stays inside the clip', () => {
    expect(wordTimesFromTaps(words, [], 0, 3000)).toEqual([]);
    expect(wordTimesFromTaps(words, [{ index: 0, atMs: 100 }, { index: 2, atMs: 9000 }, { index: 7, atMs: 50 }], 300, 2500)).toEqual([
      { word: 'hat', atMs: 0 },
      { word: 'heart', atMs: 2500 },
    ]);
    expect(wordTimesFromTaps([], [{ index: 0, atMs: 100 }], 0, 3000)).toEqual([]);
  });

  it('a take keeps its word times, and the export manifest carries them', () => {
    const line = LINES.get('hints.h')!;
    const hash = textHash(line.text);
    const take: TakeRecord = {
      key: takeKey(line.id, hash, 'founder'),
      voice: 'founder',
      id: line.id,
      hash,
      text: line.text,
      blob: new Blob(['x'], { type: 'audio/wav' }),
      mime: 'audio/wav',
      ext: 'wav',
      durationMs: 4000,
      recordedAt: '2026-12-20T20:00:00.000Z',
      words: [
        { word: 'hat', atMs: 1800 },
        { word: 'happy', atMs: 2500 },
        { word: 'heart', atMs: 3200 },
      ],
    };
    const plan = planExport(LINES, TakeIndex.forVoice([take], 'founder'), new Map(), 'founder', new Date('2026-12-20T21:00:00Z'));
    const entry = plan.manifest.lines.find((l) => l.id === 'hints.h')!;
    expect(entry.words).toEqual(take.words);
    // A take with no taps has no words field.
    const plain = planExport(LINES, TakeIndex.forVoice([{ ...take, words: undefined }], 'founder'), new Map(), 'founder', new Date());
    expect('words' in plain.manifest.lines[0]!).toBe(false);
    expect(cleanWordTimes([{ word: 'a', atMs: 1 }, { word: 2 }, null, { word: 'b', atMs: Number.NaN }])).toEqual([{ word: 'a', atMs: 1 }]);
  });
});
