#!/usr/bin/env node
/**
 * Put the founder's Voice Studio takes into the game, for everyone.
 *
 *   node tools/voice/import-takes.mjs <takes.zip> [--voice founder] [--repo .] [--include-redo] [--dry-run]
 *
 * <takes.zip> is the studio's "Export takes" download (`?voiceStudio=1`): one file per words hash
 * (`<hash>.wav`, or the raw recording) and manifest.json
 * `{ voice, exportedAt, lines: [{ id, hash, text, file, recordedAt, verdict, note }] }`.
 *
 * For each take whose words are still a line in content/lines (same FNV-1a hash as
 * src/core/voicePack.ts and tools/voice/pack.py), ffmpeg (no shell; arguments are passed as a list):
 *   - trims the silence at both ends (keeping 0.1 s),
 *   - mixes to mono,
 *   - sets the loudness to match the Leda clips (EBU R128, two passes, linear gain). LEDA_LOUDNESS
 *     below was measured on 2026-12-18 over 62 Leda clips (every 30th): integrated loudness median
 *     -23.5 LUFS (mean -23.8, range -30.1 to -19.7), true peak median -7.6 dBTP;
 *   - encodes Ogg Opus the way the Leda clips are (ffprobe: Opus, 48 kHz, mono, libopus, about
 *     31 kbit/s on average): libopus 32 kbit/s VBR. tools/voice/pack.py only copies clips (the
 *     encoding was done when the Leda voice was made), so the settings are matched from the clips.
 *
 * It writes public/audio/voice/<voice>/<hash>.ogg and content/voice/<voice>.json (the hashes), adding
 * to what an earlier import left. The game layers every voice above Leda (src/core/voicePack.ts
 * voiceLayers): per line his recording wins, and Leda speaks the rest. A take whose words are no
 * longer in the game is skipped and listed; so is a take marked "redo" unless --include-redo.
 * Clips from an earlier import whose words are gone are removed (they could never play).
 *
 * Afterwards run `npm run build`: it packs the new voice folder (scripts/pack-voice.mjs) and checks
 * the 55 MB install budget (scripts/budget.mjs).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

/** What the Leda clips measure (see above): the loudness target for his takes. */
export const LEDA_LOUDNESS = { I: -23.5, TP: -3, LRA: 11 };
/** The Leda clips' format. */
export const OPUS_ARGS = ['-ar', '48000', '-ac', '1', '-c:a', 'libopus', '-b:a', '32k', '-vbr', 'on', '-application', 'audio', '-map_metadata', '-1'];
const TRIM =
  'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.1:detection=rms,' +
  'areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.1:detection=rms,areverse';
const LOUDNORM = `loudnorm=I=${LEDA_LOUDNESS.I}:TP=${LEDA_LOUDNESS.TP}:LRA=${LEDA_LOUDNESS.LRA}`;

/** FNV-1a 32 of the UTF-8 bytes, 8 hex digits (src/core/voicePack.ts textHash). */
export function textHash(text) {
  let h = 0x811c9dc5;
  for (const b of Buffer.from(text, 'utf8')) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** The files in a zip (stored or deflated), by name. */
export function readZip(buf) {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error('not a zip file (no end record)');
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error('bad zip central directory');
    const method = buf.readUInt16LE(at + 10);
    const size = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const extraLen = buf.readUInt16LE(at + 30);
    const commentLen = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.subarray(at + 46, at + 46 + nameLen).toString('utf8');
    const dataAt = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(dataAt, dataAt + size);
    if (method === 0) files.set(name, Buffer.from(raw));
    else if (method === 8) files.set(name, inflateRawSync(raw));
    else throw new Error(`${name}: zip method ${method} is not supported`);
    at += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

/** Every current line: hash -> { text, ids }, leaving out {slot} lines (the device speaks those). */
export function currentLines(repo) {
  const dir = join(repo, 'content', 'lines');
  const byHash = new Map();
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const lines = JSON.parse(readFileSync(join(dir, f), 'utf8')).lines ?? {};
    for (const [key, v] of Object.entries(lines)) {
      const text = String(v?.text ?? '').trim();
      if (!text || text.includes('{')) continue;
      const h = textHash(text);
      const e = byHash.get(h) ?? { text, ids: [] };
      e.ids.push(`${f.replace(/\.json$/, '')}.${key}`);
      byHash.set(h, e);
    }
  }
  return byHash;
}

/** Runs ffmpeg with an argument list (no shell). Returns its stderr; throws with the end of it on failure. */
function ffmpeg(bin, args) {
  const r = spawnSync(bin, ['-hide_banner', '-nostats', '-y', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${String(r.stderr).slice(-800)}`);
  return r.stderr ?? '';
}

function loudnormJson(stderr) {
  const m = /\{[^{}]*"input_i"[^{}]*\}/s.exec(stderr);
  return m ? JSON.parse(m[0]) : null;
}

/** Integrated loudness (LUFS) and true peak (dBTP) of an audio file, EBU R128 via ffmpeg's loudnorm. */
export function loudness(bin, file) {
  const j = loudnormJson(ffmpeg(bin, ['-i', file, '-af', `${LOUDNORM}:print_format=json`, '-f', 'null', '-']));
  return { I: Number(j?.input_i), TP: Number(j?.input_tp) };
}

/** Trim, mono, Leda's loudness, Ogg Opus: `input` (any format ffmpeg reads) to `output`. Returns the take's loudness before. */
export function encodeTake(bin, input, output) {
  const chain = `${TRIM},aformat=channel_layouts=mono`;
  const first = loudnormJson(ffmpeg(bin, ['-i', input, '-af', `${chain},${LOUDNORM}:print_format=json`, '-f', 'null', '-']));
  const measured = !!first && Number.isFinite(Number(first.input_i)) && Number.isFinite(Number(first.input_tp));
  // Two-pass linear gain keeps the voice's own dynamics; a clip too short to measure gets the one-pass filter.
  const norm = measured
    ? `${LOUDNORM}:measured_I=${first.input_i}:measured_TP=${first.input_tp}:measured_LRA=${first.input_lra}:measured_thresh=${first.input_thresh}:offset=${first.target_offset}:linear=true`
    : LOUDNORM;
  ffmpeg(bin, ['-i', input, '-af', `${chain},${norm}`, ...OPUS_ARGS, '-f', 'ogg', output]);
  return { inputI: measured ? Number(first.input_i) : null };
}

/** content/voice/<voice>.json in the same layout tools/voice/pack.py writes. */
export function voiceJson(voice, hashes) {
  const list = hashes.length ? `[\n${hashes.map((h) => JSON.stringify(h)).join(',\n')}\n]` : '[]';
  return `{\n"voice": ${JSON.stringify(voice)},\n"hashes": ${list}\n}\n`;
}

/**
 * Imports the takes in `zipPath` into `repo` as `voice`. Returns a report:
 * { imported, stale, redo, missing, mismatched: [{ hash, ids, text }], pruned: [hash], clips, bytes }.
 */
export function importTakes(zipPath, { voice = 'founder', repo = '.', includeRedo = false, dryRun = false, ffmpegBin = '/usr/bin/ffmpeg', log = () => {} } = {}) {
  if (!/^[a-z0-9_-]+$/.test(voice)) throw new Error(`voice "${voice}": use lowercase letters, digits, - or _`);
  if (voice === 'leda') throw new Error('refusing to overwrite the Leda voice; pick another --voice');
  const files = readZip(readFileSync(zipPath));
  const manifestBytes = files.get('manifest.json');
  if (!manifestBytes) throw new Error('the zip has no manifest.json (is it a Voice Studio export?)');
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  if (!Array.isArray(manifest.lines)) throw new Error('manifest.json has no "lines" list');

  const current = currentLines(repo);
  const byHash = new Map();
  for (const l of manifest.lines) {
    const e = byHash.get(l.hash) ?? { hash: String(l.hash), file: String(l.file), text: String(l.text ?? ''), ids: [], verdicts: [] };
    e.ids.push(String(l.id));
    e.verdicts.push(l.verdict ?? null);
    byHash.set(l.hash, e);
  }

  const report = { voice, imported: [], stale: [], redo: [], missing: [], mismatched: [], pruned: [], clips: 0, bytes: 0 };
  const outDir = join(repo, 'public', 'audio', 'voice', voice);
  const jsonPath = join(repo, 'content', 'voice', `${voice}.json`);
  const before = existsSync(jsonPath) ? (JSON.parse(readFileSync(jsonPath, 'utf8')).hashes ?? []) : [];
  const keep = new Set(before.filter((h) => current.has(h) && existsSync(join(outDir, `${h}.ogg`))));
  report.pruned = before.filter((h) => !keep.has(h));

  const work = mkdtempSync(join(tmpdir(), 'import-takes-'));
  try {
    if (!dryRun) mkdirSync(outDir, { recursive: true });
    for (const e of byHash.values()) {
      const item = { hash: e.hash, ids: e.ids, text: e.text };
      if (!/^[0-9a-f]{8}$/.test(e.hash) || textHash(e.text.trim()) !== e.hash) {
        report.mismatched.push(item);
        continue;
      }
      if (!current.has(e.hash)) {
        report.stale.push(item);
        continue;
      }
      if (!includeRedo && e.verdicts.every((v) => v === 'redo')) {
        report.redo.push(item);
        continue;
      }
      const body = files.get(e.file);
      if (!body) {
        report.missing.push(item);
        continue;
      }
      if (!dryRun) {
        const src = join(work, `take-${e.hash}`);
        writeFileSync(src, body);
        const { inputI } = encodeTake(ffmpegBin, src, join(outDir, `${e.hash}.ogg`));
        log(`  ${e.hash} ${e.ids.join(', ')}${inputI === null ? '' : ` (${inputI} LUFS before)`}`);
        keep.add(e.hash);
      }
      report.imported.push(item);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }

  if (!dryRun) {
    for (const h of report.pruned) rmSync(join(outDir, `${h}.ogg`), { force: true });
    const hashes = [...keep].sort();
    mkdirSync(join(repo, 'content', 'voice'), { recursive: true });
    writeFileSync(jsonPath, voiceJson(voice, hashes));
    report.clips = hashes.length;
    report.bytes = hashes.reduce((n, h) => n + statSync(join(outDir, `${h}.ogg`)).size, 0);
  }
  return report;
}

function main() {
  const argv = process.argv.slice(2);
  const opt = (name, fallback) => {
    const i = argv.indexOf(name);
    if (i < 0) return fallback;
    const v = argv[i + 1];
    argv.splice(i, 2);
    return v;
  };
  const flag = (name) => {
    const i = argv.indexOf(name);
    if (i >= 0) argv.splice(i, 1);
    return i >= 0;
  };
  const voice = opt('--voice', 'founder');
  const repo = resolve(opt('--repo', fileURLToPath(new URL('../..', import.meta.url))));
  const ffmpegBin = opt('--ffmpeg', '/usr/bin/ffmpeg');
  const includeRedo = flag('--include-redo');
  const dryRun = flag('--dry-run');
  const zip = argv[0];
  if (!zip) {
    console.error('usage: node tools/voice/import-takes.mjs <takes.zip> [--voice founder] [--repo .] [--include-redo] [--dry-run]');
    process.exit(2);
  }
  const r = importTakes(resolve(zip), { voice, repo, includeRedo, dryRun, ffmpegBin, log: (s) => console.log(s) });
  const list = (label, items) => {
    if (!items.length) return;
    console.log(`${label} (${items.length}):`);
    for (const i of items) console.log(`  ${i.hash} ${i.ids.join(', ')}: "${i.text}"`);
  };
  console.log(`${dryRun ? 'would import' : 'imported'} ${r.imported.length} take(s) into voice "${voice}"`);
  list('skipped: the words are no longer a line in the game', r.stale);
  list('skipped: marked redo (add --include-redo to take them)', r.redo);
  list('skipped: file missing from the zip', r.missing);
  list('skipped: manifest text does not match its hash', r.mismatched);
  if (r.pruned.length) console.log(`${dryRun ? 'would remove' : 'removed'} ${r.pruned.length} older clip(s) whose words are gone: ${r.pruned.join(', ')}`);
  if (!dryRun) {
    console.log(`voice ${voice}: ${r.clips} clips, ${(r.bytes / 1e6).toFixed(2)} MB in public/audio/voice/${voice}/ (content/voice/${voice}.json)`);
    console.log('next: npm run build (packs the voice and checks the 55 MB install budget), then hear it in the game');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
