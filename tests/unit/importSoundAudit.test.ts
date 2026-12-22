// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { textHash } from '../../src/core/voicePack';
import { encodeWav } from '../../src/core/voiceStudio';
// @ts-expect-error a plain script, no types
import { editLetters, findSound, importSoundAudit, lineKeyFor, planSounds, voiceSetJson, wordClashes } from '../../tools/voice/import-sound-audit.mjs';
// @ts-expect-error a plain script, no types
import { LEDA_LOUDNESS, loudness } from '../../tools/voice/import-takes.mjs';

type Plan = { id: string; plays: string; lines: Record<string, string>; add: Record<string, string>; hashes: string[] };

const LINES = {
  'phoneme.s': { text: 'Sss.', audio: 'audio/voice/leda/7cdfb2da.ogg' },
  'phoneme.m': { text: 'Mmm.', audio: 'audio/voice/leda/bf08f6d8.ogg' },
  'phoneme.t': { text: 'Tuh.', audio: 'audio/voice/leda/53e3e1d0.ogg' },
  'phoneme.p': { text: 'Puh.', audio: 'audio/voice/leda/c8916874.ogg' },
  'phoneme.q': { text: 'Kwuh.', audio: 'audio/voice/leda/8976e93c.ogg' },
  'phoneme.ae': { text: 'Ay!' },
  'phoneme.sh': { text: 'Shh.' },
};
const AUDIT = {
  'phoneme:s': { voiceChoice: 'leda', note: 'retry leda' },
  'phoneme:m': { voiceChoice: 'both' },
  'phoneme:p': { voiceChoice: 'mine' },
  'phoneme:t': { note: 'she says tuh' },
  'phoneme:ck': { voiceChoice: 'leda' },
};
const byId = (plan: Plan[]) => Object.fromEntries(plan.map((p) => [p.id, p]));

describe('import-sound-audit: which voice each sound plays', () => {
  it('founder policy: every recorded sound plays his clip, whatever the pick', () => {
    const p = byId(planSounds(['s', 'm', 't', 'p', 'sh'], AUDIT, LINES));
    for (const id of ['s', 'm', 't', 'p', 'sh']) expect(p[id].plays, id).toBe('founder');
    expect(p.s.lines).toEqual({ 'phoneme.s': 'Sss.' });
    expect(p.s.hashes).toEqual([textHash('Sss.')]);
  });

  it("choice policy: 'leda' and 'both' keep Leda; 'mine' or no pick (a note about Leda) take his", () => {
    const p = byId(planSounds(['s', 'm', 't', 'p', 'sh'], AUDIT, LINES, { policy: 'choice' }));
    expect(p.s.plays).toBe('leda');
    expect(p.m.plays).toBe('leda');
    expect(p.s.hashes).toEqual([]);
    expect(p.p.plays).toBe('founder');
    expect(p.t.plays).toBe('founder');
    expect(p.sh.plays).toBe('founder');
  });

  it('a sound with no line gets one (even if he picked Leda: there is no Leda line to keep)', () => {
    const p = byId(planSounds(['ck'], AUDIT, LINES, { policy: 'choice' }));
    expect(p.ck.plays).toBe('founder');
    expect(p.ck.add).toEqual({ 'phoneme.ck': 'Kk.' });
    expect(p.ck.lines).toEqual({ 'phoneme.ck': 'Kk.' });
  });

  it("names the Reading Cabin's lines: a_e is phoneme.ae, and qu also says the letter q's line", () => {
    expect(lineKeyFor('a_e')).toBe('phoneme.ae');
    expect(lineKeyFor('b.bounce')).toBe('phoneme.b.bounce');
    const p = byId(planSounds(['a_e', 'qu'], {}, LINES));
    expect(p.a_e.lines).toEqual({ 'phoneme.ae': 'Ay!' });
    expect(p.qu.lines).toEqual({ 'phoneme.qu': 'Kwuh.', 'phoneme.q': 'Kwuh.' });
    expect(p.qu.hashes).toEqual([textHash('Kwuh.')]);
  });

  it('skips a sound it has no line or words for', () => {
    const p = byId(planSounds(['zz'], {}, LINES));
    expect(p.zz.plays).toBe('none');
  });

  it('refuses words that two sounds share, or that another line says', () => {
    const lines = { ...LINES, 'phoneme.ce': { text: 'Sss.' }, 'guide.ok': { text: 'Shh.' } };
    const all = new Map<string, { text: string; ids: string[] }>();
    for (const [k, v] of Object.entries(lines)) {
      const id = k.startsWith('guide.') ? k : `letters.${k}`;
      const e = all.get(textHash(v.text)) ?? { text: v.text, ids: [] };
      e.ids.push(id);
      all.set(textHash(v.text), e);
    }
    const clashes = wordClashes(planSounds(['s', 'ce', 'sh', 'qu'], {}, lines), all) as string[];
    expect(clashes.some((c) => c.includes('both ce and s'))).toBe(true);
    expect(clashes.some((c) => c.includes('guide.ok'))).toBe(true);
    // q and qu are the same sound: sharing words is the point.
    expect(clashes.some((c) => c.includes('qu'))).toBe(false);
  });
});

describe('import-sound-audit: the files it writes', () => {
  it('takes the own clip off his sounds, keeps the layout, and adds new lines after the last phoneme', () => {
    const src = `{\n  "lines": {\n    "phoneme.a": { "text": "Aah.", "audio": "audio/voice/leda/982e7fb9.ogg" },\n    "phoneme.oo": { "text": "Oo." },\n    "pairs.intro": { "text": "Pairs." }\n  }\n}\n`;
    const out = editLetters(src, { 'phoneme.a': 'Aah.', 'phoneme.ck': 'Kk.', 'phoneme.qu': 'Kwuh.' }) as string;
    expect(out).toBe(
      `{\n  "lines": {\n    "phoneme.a": { "text": "Aah." },\n    "phoneme.oo": { "text": "Oo." },\n    "phoneme.ck": { "text": "Kk." },\n    "phoneme.qu": { "text": "Kwuh." },\n    "pairs.intro": { "text": "Pairs." }\n  }\n}\n`,
    );
  });

  it("the founder set is confirmed and default, and keeps the set's own fields", () => {
    const json = JSON.parse(voiceSetJson({ voice: 'founder', label: 'Dad', hashes: ['00000001'], confirmedAt: '2026-12-01' }, 'founder', ['00000001', '00000002'], '2026-12-19'));
    expect(json).toEqual({ voice: 'founder', label: 'Dad', confirmed: true, confirmedAt: '2026-12-01', default: true, hashes: ['00000001', '00000002'] });
    expect(JSON.parse(voiceSetJson(null, 'founder', [], '2026-12-19')).confirmedAt).toBe('2026-12-19');
  });

  it('finds the sound on the envelope: drops an early noise, counts the pulses of a bounce, sees a cut-off end', () => {
    const q = Array(40).fill(-85);
    const pulse = [-20, -15, -15, -18, -25, -35];
    const gap = Array(20).fill(-80);
    const noise = [-30, -30, -32];
    const e = [...q, ...noise, ...q, ...pulse, ...gap, ...pulse, ...gap, ...pulse, ...q];
    const f = findSound(e, 'b.bounce');
    expect(f.pulses).toBe(3);
    expect(f.start).toBe(83);
    expect(f.dropped).toHaveLength(1);
    expect(f.endsInSound).toBe(false);
    const held = findSound([...q, ...Array(50).fill(-20)], 'm');
    expect(held.endsInSound).toBe(true);
    expect(held.pulses).toBe(1);
  });
});

const FFMPEG = '/usr/bin/ffmpeg';
const hasFfmpeg = existsSync(FFMPEG) && spawnSync(FFMPEG, ['-version']).status === 0;

/** A take: quiet, a buzz of `sound` seconds at `level`, quiet. */
function fakeTake(sound: number, level: number, rate = 48000): Uint8Array {
  const quiet = 0.6;
  const n = Math.round((quiet * 2 + sound) * rate);
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const on = t >= quiet && t < quiet + sound;
    s[i] = on ? level * (0.7 * Math.sin(2 * Math.PI * 180 * t) + 0.3 * Math.sin(2 * Math.PI * 360 * t)) : 0.0003 * Math.sin(i);
  }
  return encodeWav(s, rate);
}

describe.skipIf(!hasFfmpeg)('import-sound-audit: a whole import', () => {
  it('writes his clips into the founder set by words, edits the lines, and matches Leda loudness', () => {
    const root = mkdtempSync(join(tmpdir(), 'sound-audit-test-'));
    try {
      const repo = join(root, 'repo');
      mkdirSync(join(repo, 'content', 'lines'), { recursive: true });
      mkdirSync(join(repo, 'content', 'voice'), { recursive: true });
      writeFileSync(
        join(repo, 'content', 'lines', 'letters.json'),
        `{\n  "lines": {\n    "phoneme.m": { "text": "Mmm.", "audio": "audio/voice/leda/bf08f6d8.ogg" },\n    "phoneme.t": { "text": "Tuh.", "audio": "audio/voice/leda/53e3e1d0.ogg" },\n    "other": { "text": "Hello." }\n  }\n}\n`,
      );
      writeFileSync(join(repo, 'content', 'voice', 'leda.json'), JSON.stringify({ voice: 'leda', hashes: [textHash('Mmm.'), textHash('Tuh.')] }));
      const clips = join(root, 'clips');
      mkdirSync(clips);
      writeFileSync(join(clips, 'phoneme-m.wav'), fakeTake(0.8, 0.05));
      writeFileSync(join(clips, 'phoneme-t.wav'), fakeTake(0.15, 0.4));
      writeFileSync(join(clips, 'phoneme-ck.wav'), fakeTake(0.2, 0.3));
      writeFileSync(join(root, 'audit.json'), JSON.stringify({ 'phoneme:m': { voiceChoice: 'both' } }));

      const { results } = importSoundAudit(clips, join(root, 'audit.json'), { repo, review: join(root, 'review'), today: '2026-12-19' });
      expect(results.map((r: { id: string; plays: string }) => `${r.id}:${r.plays}`)).toEqual(['ck:founder', 'm:founder', 't:founder']);

      const set = JSON.parse(readFileSync(join(repo, 'content', 'voice', 'founder.json'), 'utf8'));
      expect(set).toMatchObject({ voice: 'founder', confirmed: true, default: true, confirmedAt: '2026-12-19' });
      expect(set.hashes).toEqual([textHash('Kk.'), textHash('Mmm.'), textHash('Tuh.')].sort());
      expect(readdirSync(join(repo, 'public', 'audio', 'voice', 'founder')).sort()).toEqual(set.hashes.map((h: string) => `${h}.ogg`));

      const lines = JSON.parse(readFileSync(join(repo, 'content', 'lines', 'letters.json'), 'utf8')).lines;
      expect(lines['phoneme.m']).toEqual({ text: 'Mmm.' });
      expect(lines['phoneme.ck']).toEqual({ text: 'Kk.' });
      expect(lines.other).toEqual({ text: 'Hello.' });

      for (const h of set.hashes) {
        const out = join(repo, 'public', 'audio', 'voice', 'founder', `${h}.ogg`);
        const probe = spawnSync('/usr/bin/ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,channels,sample_rate', '-of', 'csv=p=0', out], { encoding: 'utf8' });
        expect(probe.stdout.trim()).toBe('opus,48000,1');
      }
      const m = results.find((r: { id: string }) => r.id === 'm');
      expect(Math.abs(m.lufsAfter - LEDA_LOUDNESS.I)).toBeLessThan(1);
      expect(m.seconds).toBeGreaterThan(0.8);
      expect(m.seconds).toBeLessThan(1.05); // 0.8 s of sound and about 0.08 s either side
      expect(Math.abs(loudness(FFMPEG, join(repo, 'public', 'audio', 'voice', 'founder', `${textHash('Mmm.')}.ogg`)).I - LEDA_LOUDNESS.I)).toBeLessThan(1);

      const manifest = JSON.parse(readFileSync(join(repo, 'content', 'sound-audit', 'phonemes.json'), 'utf8'));
      expect(manifest.sounds.m).toMatchObject({ plays: 'founder', choice: 'both', leda: 'audio/voice/leda/bf08f6d8.ogg', clips: [`${textHash('Mmm.')}.ogg`] });
      expect(JSON.stringify(manifest)).not.toContain('note');
      expect(readFileSync(join(root, 'review', 'review.html'), 'utf8')).toContain('<audio controls');

      // Run again with Leda kept for m ('both', choice policy): his m clip leaves the set and the folder.
      importSoundAudit(clips, join(root, 'audit.json'), { repo, policy: 'choice', today: '2026-12-20' });
      const again = JSON.parse(readFileSync(join(repo, 'content', 'voice', 'founder.json'), 'utf8'));
      expect(again.hashes).toEqual([textHash('Kk.'), textHash('Tuh.')].sort());
      expect(again.confirmedAt).toBe('2026-12-19');
      expect(existsSync(join(repo, 'public', 'audio', 'voice', 'founder', `${textHash('Mmm.')}.ogg`))).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});
