import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { LINES, VOICE_LAYERS } from '../../src/content';
import { SOUNDS } from '../../src/core/activities/letters/phonemeLadder';
import { textHash, withVoicePacks } from '../../src/core/voicePack';
import FOUNDER from '../../content/voice/founder.json';
import AUDIT from '../../content/sound-audit/phonemes.json';

/**
 * The founder's Sound Audit recordings (2026-12-19, tools/voice/import-sound-audit.mjs) speak every phonics
 * sound: he recorded all 56 and asked for his voice on all of them. They are his voice set, layered above Leda by
 * the lines' words, so the sound lines carry no clip of their own (that would outrank every voice set).
 */
const HUSH = ['b.bounce', 'sh.long', 'ch.bounce'];
/** The line the Reading Cabin says for a sound (src/scenes/activities/letters/cabin.ts cabinSoundLine). */
const lineOf = (id: string) => `letters.phoneme.${id.replace('_', '')}`;
const sounds = AUDIT.sounds as Record<string, { plays: string; lines: Record<string, string>; clips: string[] }>;

describe("the founder's phonics sounds", () => {
  const played = withVoicePacks(LINES, VOICE_LAYERS);

  it('every sound of the ladder and the Hush-Song has its own line, spoken by his clip', () => {
    for (const id of [...SOUNDS.map((s) => s.id), ...HUSH]) {
      const line = played.get(lineOf(id));
      expect(line, `${lineOf(id)} is missing`).toBeTruthy();
      expect(line?.audio, `${id} plays ${line?.audio}`).toMatch(/^audio\/voice\/founder\/[0-9a-f]{8}\.ogg$/);
      expect(existsSync(`public/${line?.audio}`), `${line?.audio}`).toBe(true);
      expect(sounds[id]?.plays, id).toBe('founder');
    }
    // The letter q says the qu sound.
    expect(played.get('letters.phoneme.q')?.audio).toBe(played.get('letters.phoneme.qu')?.audio);
  });

  it('his sound lines have no own clip, so a voice set (his, or another one later) speaks them', () => {
    for (const s of Object.values(sounds)) for (const id of Object.keys(s.lines)) expect(LINES.get(id)?.audio, id).toBeUndefined();
  });

  it('no two sounds share words (a clip is found by its words)', () => {
    const owner = new Map<string, string>();
    for (const [id, s] of Object.entries(sounds)) {
      for (const words of Object.values(s.lines)) {
        const other = owner.get(words);
        expect(other === undefined || other === id, `"${words}" is ${other} and ${id}`).toBe(true);
        owner.set(words, id);
      }
    }
    for (const [words, id] of owner) {
      const said = [...LINES.values()].filter((l) => l.text === words).map((l) => l.id);
      expect(said.every((l) => Object.keys(sounds[id].lines).includes(l)), `"${words}" is also ${said.join(', ')}`).toBe(true);
    }
  });

  it('the founder set lists exactly its clips, and is confirmed and default (heard by every child)', () => {
    const files = readdirSync('public/audio/voice/founder').filter((f) => f.endsWith('.ogg'));
    expect(files.sort()).toEqual(FOUNDER.hashes.map((h) => `${h}.ogg`).sort());
    expect(FOUNDER).toMatchObject({ voice: 'founder', confirmed: true, default: true });
    for (const s of Object.values(sounds)) for (const c of s.clips) expect(FOUNDER.hashes).toContain(c.slice(0, 8));
    for (const s of Object.values(sounds)) for (const words of Object.values(s.lines)) expect(FOUNDER.hashes).toContain(textHash(words));
  });
});
