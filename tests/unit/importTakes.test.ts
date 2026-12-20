// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { textHash } from '../../src/core/voicePack';
import { encodeWav } from '../../src/core/voiceStudio';
import { zipBytes } from '../../src/core/zip';
// @ts-expect-error a plain script, no types
import { applyMeta, importTakes, LEDA_LOUDNESS, loudness, readMeta, setVoiceFlags, voiceJson } from '../../tools/voice/import-takes.mjs';

const FFMPEG = '/usr/bin/ffmpeg';
const hasFfmpeg = existsSync(FFMPEG) && spawnSync(FFMPEG, ['-version']).status === 0;

/** A take: `quiet` s of near-silence, a voiced 220 Hz buzz with a little vibrato, then more silence. */
function fakeTake(quiet: number, sound: number, level: number, rate = 32000): Uint8Array {
  const n = Math.round((quiet * 2 + sound) * rate);
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const on = t >= quiet && t < quiet + sound;
    const f = 220 + 8 * Math.sin(2 * Math.PI * 5 * t);
    s[i] = on ? level * (0.6 * Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t) + 0.1 * Math.sin(6 * Math.PI * f * t)) : 0.0005 * Math.sin(i);
  }
  return encodeWav(s, rate);
}

function fixtureRepo(): string {
  const repo = mkdtempSync(join(tmpdir(), 'import-takes-test-'));
  mkdirSync(join(repo, 'content', 'lines'), { recursive: true });
  mkdirSync(join(repo, 'content', 'voice'), { recursive: true });
  writeFileSync(
    join(repo, 'content', 'lines', 'guide.json'),
    JSON.stringify({ lines: { welcome: { text: 'Welcome to Ramble Hollow!' }, cheer: { text: 'Great job!' }, name: { text: 'Hi {name}!' }, redo: { text: 'Say it again.' } } }),
  );
  return repo;
}

describe.skipIf(!hasFfmpeg)('tools/voice/import-takes.mjs', () => {
  it('imports current takes as trimmed, mono Ogg Opus at Leda’s loudness, and reports the rest', () => {
    const repo = fixtureRepo();
    try {
      const welcome = textHash('Welcome to Ramble Hollow!');
      const cheer = textHash('Great job!');
      const gone = textHash('Words that are not in the game any more.');
      const redo = textHash('Say it again.');
      const lines = [
        { id: 'guide.welcome', hash: welcome, text: 'Welcome to Ramble Hollow!', file: `${welcome}.wav`, recordedAt: '2026-12-19T09:00:00Z', verdict: 'keep', note: null },
        { id: 'guide.cheer', hash: cheer, text: 'Great job!', file: `${cheer}.wav`, recordedAt: '2026-12-19T09:01:00Z', verdict: null, note: 'warmer' },
        { id: 'guide.old', hash: gone, text: 'Words that are not in the game any more.', file: `${gone}.wav`, recordedAt: '2026-12-19T09:02:00Z', verdict: null, note: null },
        { id: 'guide.redo', hash: redo, text: 'Say it again.', file: `${redo}.wav`, recordedAt: '2026-12-19T09:03:00Z', verdict: 'redo', note: null },
      ];
      const zip = join(repo, 'takes.zip');
      writeFileSync(
        zip,
        zipBytes([
          { name: `${welcome}.wav`, data: fakeTake(0.6, 1.6, 0.05) }, // quiet: must come up
          { name: `${cheer}.wav`, data: fakeTake(0.4, 1.2, 0.8) }, // loud: must come down
          { name: `${gone}.wav`, data: fakeTake(0.2, 0.8, 0.3) },
          { name: `${redo}.wav`, data: fakeTake(0.2, 0.8, 0.3) },
          { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify({ voice: 'founder', exportedAt: '2026-12-19T10:00:00Z', lines })) },
        ]),
      );

      const r = importTakes(zip, { repo, voice: 'founder' });
      expect(r.imported.map((i: { hash: string }) => i.hash).sort()).toEqual([cheer, welcome].sort());
      expect(r.stale.map((i: { hash: string }) => i.hash)).toEqual([gone]);
      expect(r.redo.map((i: { hash: string }) => i.hash)).toEqual([redo]);
      expect(readFileSync(join(repo, 'content', 'voice', 'founder.json'), 'utf8')).toBe(voiceJson('founder', [cheer, welcome].sort()));
      expect(JSON.parse(readFileSync(join(repo, 'content', 'voice', 'founder.json'), 'utf8'))).toEqual({ voice: 'founder', hashes: [cheer, welcome].sort() });

      for (const [h, sound] of [[welcome, 1.6], [cheer, 1.2]] as const) {
        const file = join(repo, 'public', 'audio', 'voice', 'founder', `${h}.ogg`);
        expect(readFileSync(file).subarray(0, 4).toString()).toBe('OggS');
        const probe = spawnSync('/usr/bin/ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,sample_rate,channels:format=duration', '-of', 'json', file], { encoding: 'utf8' });
        const info = JSON.parse(probe.stdout);
        expect(info.streams[0]).toMatchObject({ codec_name: 'opus', sample_rate: '48000', channels: 1 });
        // Silence trimmed to about 0.1 s each side.
        expect(Number(info.format.duration)).toBeGreaterThan(sound - 0.05);
        expect(Number(info.format.duration)).toBeLessThan(sound + 0.45);
        const l = loudness(FFMPEG, file);
        expect(Math.abs(l.I - LEDA_LOUDNESS.I)).toBeLessThan(1.5);
        expect(l.TP).toBeLessThan(LEDA_LOUDNESS.TP + 1);
      }
      expect(existsSync(join(repo, 'public', 'audio', 'voice', 'founder', `${gone}.ogg`))).toBe(false);

      // A second import adds to the first; a clip whose line has gone is removed.
      writeFileSync(join(repo, 'content', 'lines', 'guide.json'), JSON.stringify({ lines: { welcome: { text: 'Welcome to Ramble Hollow!' }, redo: { text: 'Say it again.' } } }));
      const r2 = importTakes(zip, { repo, voice: 'founder', includeRedo: true });
      expect(r2.imported.map((i: { hash: string }) => i.hash).sort()).toEqual([redo, welcome].sort());
      expect(r2.pruned).toEqual([cheer]);
      expect(JSON.parse(readFileSync(join(repo, 'content', 'voice', 'founder.json'), 'utf8')).hashes).toEqual([redo, welcome].sort());
      expect(existsSync(join(repo, 'public', 'audio', 'voice', 'founder', `${cheer}.ogg`))).toBe(false);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  }, 120_000);

  it('never writes over Leda', () => {
    expect(() => importTakes('x.zip', { voice: 'leda' })).toThrow(/Leda/);
  });
});

describe('tools/voice/import-takes.mjs: what a voice set is for (--confirm, --default, --install, --label)', () => {
  const now = new Date('2026-12-20T12:00:00.000Z');

  it('confirming stamps the date; unconfirming drops it; the rest stay until changed', () => {
    let m = applyMeta({}, { confirm: true, label: ' Dad ' }, now);
    expect(m).toEqual({ confirmed: true, confirmedAt: now.toISOString(), label: 'Dad' });
    m = applyMeta(m, { default: true }, now);
    expect(m.default).toBe(true);
    expect(m.label).toBe('Dad');
    m = applyMeta(m, { confirm: false, default: false, label: '' }, now);
    expect(m).toEqual({});
  });

  it('the file keeps its hashes and gains the flags; with no flags it is exactly as before', () => {
    expect(voiceJson('founder', ['a'])).toBe('{\n"voice": "founder",\n"hashes": [\n"a"\n]\n}\n');
    const withFlags = JSON.parse(voiceJson('founder', ['a', 'b'], { confirmed: true, install: true }));
    expect(withFlags).toEqual({ voice: 'founder', confirmed: true, install: true, hashes: ['a', 'b'] });
  });

  it('flags alone (no zip) rewrite content/voice/<set>.json, and refuse Leda or a set with no file', () => {
    const repo = fixtureRepo();
    try {
      const path = join(repo, 'content', 'voice', 'grandma.json');
      writeFileSync(path, voiceJson('grandma', ['00000001']));
      setVoiceFlags('grandma', { repo, change: { confirm: true, label: 'Grandma' }, now });
      expect(readMeta(path)).toEqual({ label: 'Grandma', confirmed: true, confirmedAt: now.toISOString() });
      expect(JSON.parse(readFileSync(path, 'utf8')).hashes).toEqual(['00000001']);
      expect(() => setVoiceFlags('leda', { repo, change: { confirm: true } })).toThrow(/Leda/);
      expect(() => setVoiceFlags('nobody', { repo, change: { confirm: true } })).toThrow(/import its takes first/);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
