#!/usr/bin/env node
/**
 * Check a voice run's clips before they go into the game: by machine, and by their words.
 *
 *   node tools/voice/check-clips.mjs <clips_dir> [--words] [--out <report.json>] [--only <regex on line ids>]
 *                                    [--model gemini-3.8-flash] [--judge-model gemini-pro-latest] [--jobs 4] [--delete-failed]
 *
 * <clips_dir> is what tools/voice/make-voice.mjs wrote (<file>/<key>.ogg and index.json). One clip per
 * different words is checked:
 *
 *   by machine (ffmpeg, no shell)
 *     silent    it decodes, and is not silence (RMS above -45 dBFS)
 *     clipped   no sample at full scale, true peak at most -1 dBTP
 *     length    sensible for its words: LENGTH below, measured on the 1,837 Leda clips of 2026-12-22
 *               (0.048 to 0.173 s per letter for lines of 10 letters or more)
 *     loudness  within 3 LU of the Leda target (tools/voice/import-takes.mjs LEDA_LOUDNESS), when the
 *               clip is long enough to measure
 *
 *   by words (--words; the key comes through the wrapper and is never printed:
 *             PATH=/pantheon/bin:$PATH dostal-tools-internal with-keys gemini -- node tools/voice/check-clips.mjs …)
 *     A Gemini model writes down what the clip says without being told the line. The same words (case,
 *     punctuation and number spelling aside) pass as `heard`. A single word is easy to mishear ("Sap."),
 *     so when the words differ a second, stronger model writes them down too, again without the line.
 *     If that differs as well, it is asked which of two is spoken, the line or what was written down;
 *     the line, or "they sound the same" (harbour and harbor, 17 May and the 17th of May), passes as
 *     `judged`. Anything else fails. Only the clip and the line's words are sent. Read the `judged`
 *     ones yourself: a rare word ("mkeka") can pass here on a guess.
 *
 * The report `{ checked, failed, clips: { <file>: { ids, text, seconds, I, TP, problems, words, heard, heard2, judge } } }`
 * remembers each clip by its bytes, so running again only checks clips that are new or were made again.
 * To make a failed clip again: `--delete-failed` removes its files, then run make-voice.mjs again (it
 * fills the gaps), and check again. Exit code 1 while any clip fails.
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEDA_LOUDNESS, clipSeconds, loudness, textHash } from './import-takes.mjs';

export const WORDS_MODEL = 'gemini-3.8-flash';
export const JUDGE_MODEL = 'gemini-pro-latest';
/** Seconds a clip may last for `letters` letters and digits (see the top of this file). */
export const LENGTH = { min: (letters) => Math.max(0.25, 0.042 * letters), max: (letters) => 1.2 + 0.22 * letters };
export const LOUDNESS_WINDOW = 3;
const SILENT_DB = -45;

const letters = (text) => text.replace(/[^\p{L}\p{N}]/gu, '').length;

const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** Words only: lower case, no punctuation, small numbers spelled out, so "One, two!" equals "1 2". */
export function sameWordsKey(text) {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\b(\d{1,2})\b/g, (m, d) => SMALL[Number(d)] ?? m)
    .replace(/'/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Sample peak (0..1) and RMS (dBFS) of a clip, decoded by ffmpeg. */
export function pcmStats(bin, file) {
  const r = spawnSync(bin, ['-v', 'error', '-i', file, '-ac', '1', '-ar', '48000', '-f', 's16le', '-'], { maxBuffer: 1 << 28 });
  if (r.status !== 0 || !r.stdout?.length) return null;
  const pcm = new Int16Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 2));
  let peak = 0;
  let sum = 0;
  for (const s of pcm) {
    const a = Math.abs(s) / 32768;
    if (a > peak) peak = a;
    sum += a * a;
  }
  return { peak, rmsDb: 20 * Math.log10(Math.max(Math.sqrt(sum / pcm.length), 1e-9)) };
}

/** What is wrong with a clip, by machine; empty when it is fine. */
export function machineProblems({ text, seconds, stats, loud }) {
  const out = [];
  if (!stats || !(seconds > 0)) return ['silent: it does not decode'];
  if (stats.rmsDb < SILENT_DB) out.push(`silent: RMS ${stats.rmsDb.toFixed(1)} dBFS`);
  if (stats.peak >= 0.999) out.push('clipped: a sample at full scale');
  if (Number.isFinite(loud.TP) && loud.TP > -1) out.push(`clipped: true peak ${loud.TP} dBTP`);
  const n = letters(text);
  if (seconds < LENGTH.min(n)) out.push(`length: ${seconds} s is too short for ${n} letters`);
  if (seconds > LENGTH.max(n)) out.push(`length: ${seconds} s is too long for ${n} letters`);
  // A very short clip has too few blocks to measure; its level was set by the one-pass filter.
  if (Number.isFinite(loud.I) && seconds >= 1 && Math.abs(loud.I - LEDA_LOUDNESS.I) > LOUDNESS_WINDOW) out.push(`loudness: ${loud.I} LUFS, want ${LEDA_LOUDNESS.I} ± ${LOUDNESS_WINDOW}`);
  return out;
}

async function gemini(model, parts, key) {
  for (let attempt = 0; attempt < 6; attempt++) {
    let res;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0 } }),
      });
    } catch {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    if (res.ok) {
      const j = await res.json();
      return (j?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
    }
    if ([429, 500, 503].includes(res.status)) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
  }
  throw new Error('gave up after retries');
}

const BLIND = 'Write down exactly the words spoken in this short audio clip from a picture game for small children. Answer with the words only, nothing else. If there is no speech, answer [nothing].';

/**
 * The words check for one clip: { words: 'heard' | 'judged' | 'failed', heard, heard2?, judge? }.
 * The model is never asked "does it say this line?": shown the line, it says yes to a silent clip.
 */
export async function checkWords(file, text, { model = WORDS_MODEL, judgeModel = JUDGE_MODEL, key, ask = gemini } = {}) {
  const audio = { inlineData: { mimeType: 'audio/ogg', data: readFileSync(file).toString('base64') } };
  // Written as one word or two ("pufferfish", "puffer fish") is the same words.
  const same = (a) => sameWordsKey(a).replace(/ /g, '') === sameWordsKey(text).replace(/ /g, '');
  const heard = await ask(model, [{ text: BLIND }, audio], key);
  if (same(heard)) return { words: 'heard', heard };
  // A second listener, still not told the line.
  const heard2 = await ask(judgeModel, [{ text: BLIND }, audio], key);
  if (same(heard2)) return { words: 'heard', heard, heard2 };
  // Both wrote something else: which is spoken, the line or what was written down? The order changes with the words.
  const other = sameWordsKey(heard2) && !/nothing/i.test(heard2) ? heard2 : heard;
  const lineFirst = textHash(text).charCodeAt(7) % 2 === 0;
  const [a, b] = lineFirst ? [text, other] : [other, text];
  const judge = await ask(
    judgeModel,
    [
      {
        text:
          'Listen to this short audio clip. Two people wrote down what it says:\n' +
          `A: "${a}"\nB: "${b}"\n` +
          'First compare A and B as they would sound read aloud. If they sound the same, and differ only in spelling, spacing, or how a number or a date is written ' +
          '("harbour" and "harbor", "2,000" and "two thousand", "17 May" and "the 17th of May"), answer SAME. A different, missing or extra word is never the same ("a" and "the", "turnip" and "turnips", "here is" and "here\'s").\n' +
          'Otherwise: which one has exactly the words that are spoken, with no word missing, added, changed or cut off? Punctuation and capital letters do not matter. ' +
          'Answer with one word: SAME, A, B, or NEITHER (also NEITHER if there is no clear speech).',
      },
      audio,
    ],
    key,
  );
  const pick = /^\W*(SAME|A|B|NEITHER)\b/i.exec(judge)?.[1]?.toUpperCase();
  return { words: pick === 'SAME' || pick === (lineFirst ? 'A' : 'B') ? 'judged' : 'failed', heard, heard2, judge: judge.slice(0, 120) };
}

async function pool(items, jobs, fn) {
  let next = 0;
  await Promise.all(
    Array.from({ length: jobs }, async () => {
      while (next < items.length) {
        const i = next++;
        await fn(items[i], i);
      }
    }),
  );
}

export async function checkClips(dir, { words = false, only = null, model = WORDS_MODEL, judgeModel = JUDGE_MODEL, jobs = 4, reportPath = join(dir, 'check.json'), key = process.env.GEMINI_API_KEY, ffmpegBin = '/usr/bin/ffmpeg', log = () => {} } = {}) {
  const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
  const before = existsSync(reportPath) ? JSON.parse(readFileSync(reportPath, 'utf8')).clips ?? {} : {};
  // One clip per different words: the first line's file (make-voice.mjs copies it to the others).
  const byText = new Map();
  for (const [id, e] of Object.entries(index.lines)) {
    if (only && !only.test(id)) continue;
    const g = byText.get(e.text) ?? { text: e.text, file: e.file, ids: [] };
    g.ids.push(id);
    byText.set(e.text, g);
  }
  if (words && !key) throw new Error('GEMINI_API_KEY is not set (run through: dostal-tools-internal with-keys gemini -- …)');
  const clips = {};
  await pool([...byText.values()], jobs, async (g) => {
    const path = join(dir, g.file);
    if (!existsSync(path)) {
      clips[g.file] = { ids: g.ids, text: g.text, problems: ['missing: no clip file'] };
      return;
    }
    const sha = createHash('sha1').update(readFileSync(path)).digest('hex');
    const old = before[g.file]?.sha === sha && before[g.file]?.text === g.text ? before[g.file] : null;
    const seconds = clipSeconds(path);
    const entry = old?.machine ? { ...old, ids: g.ids } : { ids: g.ids, text: g.text, sha, seconds, machine: true };
    if (!old?.machine) {
      const loud = loudness(ffmpegBin, path);
      entry.I = Number.isFinite(loud.I) ? loud.I : null;
      entry.TP = Number.isFinite(loud.TP) ? loud.TP : null;
      entry.problems = machineProblems({ text: g.text, seconds, stats: pcmStats(ffmpegBin, path), loud });
    } else {
      entry.problems = entry.problems.filter((p) => !p.startsWith('words:'));
    }
    if (words) {
      if (!entry.words) {
        try {
          Object.assign(entry, await checkWords(path, g.text, { model, judgeModel, key }));
        } catch (err) {
          entry.words = 'error';
          entry.judge = String(err?.message ?? err).slice(0, 200);
        }
      }
      if (entry.words === 'failed') entry.problems.push(`words: heard "${entry.heard}"`);
      if (entry.words === 'error') {
        entry.problems.push(`words: not checked (${entry.judge})`);
        delete entry.words; // ask again next run
      }
    }
    clips[g.file] = entry;
    if (entry.problems.length) log(`  FAIL ${g.ids.join(', ')} "${g.text}": ${entry.problems.join('; ')}`);
  });
  const sorted = Object.fromEntries(Object.entries(clips).sort(([a], [b]) => a.localeCompare(b)));
  const failed = Object.values(sorted).filter((c) => c.problems.length).length;
  const report = { voice: index.voice, words, model: words ? model : undefined, checked: Object.keys(sorted).length, failed, clips: { ...before, ...sorted } };
  writeFileSync(reportPath, `${JSON.stringify(report, null, 1)}\n`);
  return { ...report, clips: sorted };
}

/** Removes the files of every failed clip (all the lines that share it) and their index entries, so make-voice.mjs makes them again. */
export function deleteFailed(dir, clips) {
  const indexPath = join(dir, 'index.json');
  const index = JSON.parse(readFileSync(indexPath, 'utf8'));
  let gone = 0;
  for (const c of Object.values(clips)) {
    if (!c.problems.length) continue;
    for (const id of c.ids) {
      const file = index.lines[id]?.file;
      if (file) rmSync(join(dir, file), { force: true });
      delete index.lines[id];
    }
    gone++;
  }
  writeFileSync(indexPath, `${JSON.stringify(index, null, 1)}\n`);
  return gone;
}

async function main() {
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
  const words = flag('--words');
  const del = flag('--delete-failed');
  const only = opt('--only', null);
  const model = opt('--model', WORDS_MODEL);
  const judgeModel = opt('--judge-model', JUDGE_MODEL);
  const jobs = Number(opt('--jobs', '4'));
  const out = opt('--out', null);
  const dir = argv[0];
  if (!dir) {
    console.error('usage: node tools/voice/check-clips.mjs <clips_dir> [--words] [--out report.json] [--only <regex>] [--model m] [--judge-model m] [--jobs N] [--delete-failed]');
    process.exit(2);
  }
  const r = await checkClips(resolve(dir), { words, only: only ? new RegExp(only) : null, model, judgeModel, jobs, ...(out ? { reportPath: resolve(out) } : {}), log: (s) => console.log(s) });
  const kinds = Object.values(r.clips).reduce((n, c) => ((n[c.words ?? 'not asked'] = (n[c.words ?? 'not asked'] ?? 0) + 1), n), {});
  console.log(`${r.checked} clip(s) checked, ${r.failed} failed${words ? `; words: ${Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(', ')}` : ''}`);
  if (del && r.failed) console.log(`removed ${deleteFailed(resolve(dir), r.clips)} failed clip(s): run make-voice.mjs again to make them`);
  process.exit(r.failed ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(new URL(import.meta.url))) await main();
