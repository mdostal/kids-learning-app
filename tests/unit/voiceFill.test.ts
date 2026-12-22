// @vitest-environment node
/**
 * Topping the Leda voice up after new lines are written: which lines have no clip
 * (tools/voice/missing-lines.mjs), checking a run (tools/voice/check-clips.mjs) and adding it to the
 * set as clips that arrive after the install (tools/voice/pack.py --add --later).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { textHash } from '../../src/core/voicePack';
// @ts-expect-error plain scripts, no types
import { checkWords, LENGTH, machineProblems, sameWordsKey } from '../../tools/voice/check-clips.mjs';
// @ts-expect-error a plain script, no types
import { pickIds } from '../../tools/voice/make-voice.mjs';
// @ts-expect-error a plain script, no types
import { countByFile, whereFor } from '../../tools/voice/missing-lines.mjs';

describe('which lines have no clip (tools/voice/missing-lines.mjs)', () => {
  it('says where a line is heard, by its id', () => {
    expect(whereFor('shop.hello')).toMatchObject({ area: 'shop' });
    expect(whereFor('stickers.name.shore-scallop')).toMatchObject({ area: 'stickers' });
    expect(whereFor('lantern.sled.cocoa-go')).toEqual({ area: 'map', where: 'Home map: the cocoa sled errand' });
    expect(whereFor('lantern.welcome')).toEqual({ area: 'map', where: 'Home map (the village)' });
    expect(whereFor('games.do.find-letter').area).toBe('games');
    // A lines file nobody described yet still gets an area.
    expect(whereFor('brandnew.hello')).toEqual({ area: 'brandnew', where: 'brandnew lines' });
  });

  it('counts each lines file by what speaks its lines', () => {
    const counts = countByFile([
      { id: 'shop.hello', kind: 'missing' },
      { id: 'shop.bye', kind: 'clip' },
      { id: 'shop.name', kind: 'slot' },
      { id: 'hints.h', kind: 'bareSound' },
    ]);
    expect(counts).toEqual({ shop: { lines: 3, clip: 1, slot: 1, bareSound: 0, missing: 1 }, hints: { lines: 1, clip: 0, slot: 0, bareSound: 1, missing: 0 } });
  });

  it('make-voice --missing makes only those lines, never one with a slot or a bare sound', () => {
    const all = new Map([
      ['shop.hello', 'Welcome to my shop!'],
      ['shop.bye', 'Bye bye!'],
      ['shop.name', 'Hello, {name}!'],
      ['hints.h', 'This letter makes the /h/ sound.'],
    ]);
    const missing = new Set(['shop.hello', 'shop.name', 'hints.h']);
    expect(pickIds(all, { missing })).toEqual(['shop.hello']);
    expect(pickIds(all, { missing, only: /^shop\.bye$/ })).toEqual([]);
    expect(pickIds(all, { only: /^shop\./ })).toEqual(['shop.hello', 'shop.bye']);
  });
});

describe('checking a run (tools/voice/check-clips.mjs)', () => {
  it('compares words, not punctuation, case or how a number is written', () => {
    expect(sameWordsKey('One, two, three. Warm and cozy!')).toBe(sameWordsKey('1, 2, 3 warm and cozy'));
    expect(sameWordsKey("We're home again!")).toBe(sameWordsKey('Were home again'));
    expect(sameWordsKey('Peek-a-boo friends.')).toBe(sameWordsKey('Peek a boo friends'));
    expect(sameWordsKey('Tap a sign.')).not.toBe(sameWordsKey('Tap the sign.'));
  });

  it('finds a silent, clipped, cut-off, slow or wrongly loud clip', () => {
    const fine = { text: 'Welcome to my Cozy Shop! Tap a thing you like.', seconds: 3.1, stats: { peak: 0.4, rmsDb: -24 }, loud: { I: -23.4, TP: -6 } };
    expect(machineProblems(fine)).toEqual([]);
    expect(machineProblems({ ...fine, stats: null })[0]).toMatch(/^silent/);
    expect(machineProblems({ ...fine, stats: { peak: 0.001, rmsDb: -70 } })[0]).toMatch(/^silent/);
    expect(machineProblems({ ...fine, stats: { peak: 1, rmsDb: -20 } })[0]).toMatch(/^clipped/);
    expect(machineProblems({ ...fine, loud: { I: -23.4, TP: -0.2 } })[0]).toMatch(/^clipped/);
    expect(machineProblems({ ...fine, seconds: 1.2 })[0]).toMatch(/too short/);
    expect(machineProblems({ ...fine, seconds: 12 })[0]).toMatch(/too long/);
    expect(machineProblems({ ...fine, loud: { I: -17, TP: -6 } })[0]).toMatch(/^loudness/);
    // A one-word clip is too short to measure: its loudness is not judged.
    expect(machineProblems({ text: 'Sap.', seconds: 0.5, stats: { peak: 0.3, rmsDb: -26 }, loud: { I: NaN, TP: NaN } })).toEqual([]);
    expect(LENGTH.min(36)).toBeLessThan(36 * 0.048);
    expect(LENGTH.max(36)).toBeGreaterThan(36 * 0.173);
  });

  it('passes a clip only when a listener who was not told the line writes it down, or picks it over what was heard', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'checkwords-'));
    try {
      const clip = join(dir, 'a.ogg');
      writeFileSync(clip, Buffer.from('not really audio'));
      const asked: string[] = [];
      const answers = (list: string[]) => async (model: string, parts: { text?: string }[]) => {
        asked.push(`${model}: ${parts[0].text!.slice(0, 20)}`);
        return list.shift()!;
      };
      const opts = (list: string[]) => ({ model: 'quick', judgeModel: 'strong', key: 'k', ask: answers(list) });

      expect(await checkWords(clip, 'Sap.', opts(['sap']))).toEqual({ words: 'heard', heard: 'sap' });
      // The first listener misheard a single word; the second, also not told the line, wrote it down.
      expect(await checkWords(clip, 'Sap.', opts(['Sep.', 'Sap.']))).toMatchObject({ words: 'heard', heard: 'Sep.', heard2: 'Sap.' });
      // Neither wrote the line: it passes only if the line is picked over what was written down.
      const lineIsA = textHash('Sap.').charCodeAt(7) % 2 === 0;
      expect(await checkWords(clip, 'Sap.', opts(['Sep.', 'Zap.', lineIsA ? 'A' : 'B']))).toMatchObject({ words: 'judged' });
      expect(await checkWords(clip, 'Sap.', opts(['Sep.', 'Zap.', lineIsA ? 'B' : 'A']))).toMatchObject({ words: 'failed' });
      expect(await checkWords(clip, 'Sap.', opts(['Sep.', '[nothing]', 'NEITHER']))).toMatchObject({ words: 'failed' });
      // Another spelling of the same sounds is the same words: one word or two at once, the rest by the choice.
      expect(await checkWords(clip, 'A pufferfish.', opts(['a puffer fish']))).toMatchObject({ words: 'heard' });
      expect(await checkWords(clip, 'By the harbour.', opts(['By the harbor.', 'By the harbor', 'SAME']))).toMatchObject({ words: 'judged', judge: 'SAME' });
      // The line itself is only ever shown beside what was heard, never as a yes/no question.
      expect(asked.filter((a) => a.startsWith('quick'))).toHaveLength(7);
      expect(asked.some((a) => /should say|does (it|this) say/i.test(a))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

const hasPython = spawnSync('python3', ['--version']).status === 0;

describe.skipIf(!hasPython)('adding a run to a set (tools/voice/pack.py --add --later)', () => {
  function repo() {
    const root = mkdtempSync(join(tmpdir(), 'packadd-'));
    const texts = { old: 'An old line.', fresh: 'A new line!', again: 'An old line.', named: 'Hello, {name}!', gone: 'Not a line any more.' };
    mkdirSync(join(root, 'content', 'lines'), { recursive: true });
    mkdirSync(join(root, 'content', 'voice'), { recursive: true });
    mkdirSync(join(root, 'public', 'audio', 'voice', 'leda'), { recursive: true });
    writeFileSync(join(root, 'content', 'lines', 'shop.json'), JSON.stringify({ lines: { old: { text: texts.old }, fresh: { text: texts.fresh }, again: { text: texts.again }, named: { text: texts.named } } }));
    // The set has the old line's clip, and one whose words are no longer a line.
    const have = [textHash(texts.old), textHash(texts.gone)].sort();
    writeFileSync(join(root, 'content', 'voice', 'leda.json'), JSON.stringify({ voice: 'en-US-Chirp3-HD-Leda', hashes: have }));
    for (const h of have) writeFileSync(join(root, 'public', 'audio', 'voice', 'leda', `${h}.ogg`), `first ${h}`);
    // A run with a clip for every line.
    const run = join(root, 'run');
    mkdirSync(join(run, 'shop'), { recursive: true });
    const lines: Record<string, { text: string; file: string; seconds: number }> = {};
    for (const [key, text] of Object.entries(texts)) {
      if (key === 'gone') continue;
      writeFileSync(join(run, 'shop', `${key}.ogg`), `run ${key}`);
      lines[`shop.${key}`] = { text, file: `shop/${key}.ogg`, seconds: 1 };
    }
    writeFileSync(join(run, 'index.json'), JSON.stringify({ voice: 'en-US-Chirp3-HD-Leda', lines }));
    return { root, run, texts };
  }
  const pack = (root: string, ...args: string[]) => spawnSync('python3', ['tools/voice/pack.py', ...args, '--repo', root], { encoding: 'utf8' });
  const read = (root: string, path: string) => JSON.parse(readFileSync(join(root, path), 'utf8')) as Record<string, unknown>;

  it('keeps every clip the set has, adds the new words only, and lists them as later clips', () => {
    const { root, run, texts } = repo();
    try {
      const r = pack(root, run, 'leda', '--add', '--later');
      expect(r.status, r.stderr).toBe(0);
      const fresh = textHash(texts.fresh);
      const all = [textHash(texts.old), textHash(texts.gone), fresh].sort();
      expect(read(root, 'content/voice/leda.json')).toEqual({ voice: 'en-US-Chirp3-HD-Leda', hashes: all });
      expect(readdirSync(join(root, 'public', 'audio', 'voice', 'leda')).sort()).toEqual(all.map((h) => `${h}.ogg`));
      // The clip that was there is not replaced by the run's; the {name} line is never a clip.
      expect(readFileSync(join(root, 'public', 'audio', 'voice', 'leda', `${textHash(texts.old)}.ogg`), 'utf8')).toBe(`first ${textHash(texts.old)}`);
      expect(readFileSync(join(root, 'public', 'audio', 'voice', 'leda', `${fresh}.ogg`), 'utf8')).toBe('run fresh');
      expect(read(root, 'content/voice-later.json').leda).toEqual([fresh]);
      expect(r.stdout).toContain('added 1 clips');

      // Running it again adds nothing and keeps the list.
      expect(pack(root, run, 'leda', '--add', '--later').stdout).toContain('added 0 clips');
      expect(read(root, 'content/voice-later.json').leda).toEqual([fresh]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('without --later the added clips go into the install, and the flags are checked', () => {
    const { root, run } = repo();
    try {
      expect(pack(root, run, 'leda', '--add').status).toBe(0);
      expect(existsSync(join(root, 'content', 'voice-later.json'))).toBe(false);
      expect(pack(root, run, 'leda', '--later').status).not.toBe(0);
      expect(pack(root, run, 'leda', '--add', '--only', 'shop').status).not.toBe(0);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
