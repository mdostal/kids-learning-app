#!/usr/bin/env node
/**
 * Put the founder's Sound Audit recordings (the bare phonics sounds) into the game, as his voice set.
 *
 *   node tools/voice/import-sound-audit.mjs <clips dir> <audit.json> [--policy founder|choice] [--review <dir>] [--repo .] [--dry-run]
 *
 * <clips dir> holds the Sound Audit's mic takes (`?soundAudit=1`), one per sound: phoneme-<id>.<ogg|webm|wav|m4a>,
 * where <id> is the audit row id: a sound id from SOUNDS (src/core/activities/letters/phonemeLadder.ts) or a
 * Hush-Song variant (b.bounce, sh.long, ch.bounce). <audit.json> is the audit's saved verdicts,
 * `{ "phoneme:<id>": { voiceChoice?: 'mine'|'leda'|'both', note?, verdict? } }`.
 *
 * Which voice a sound plays (`--policy`):
 *   founder (default)  every sound he recorded plays his clip (founder, 2026-12-19: "replace all sounds with mine").
 *   choice             his per-sound pick: 'leda' and 'both' keep Leda; 'mine' or no pick take his.
 *
 * How his clip wins. The clips go into the founder voice set the way tools/voice/import-takes.mjs puts Voice Studio
 * takes there: public/audio/voice/founder/<words hash>.ogg, listed in content/voice/founder.json (marked confirmed and
 * default: the founder chose these for every child). voiceLayers (src/core/voicePack.ts) speaks that set above Leda,
 * per line, by the line's words. For that to reach a sound's line, the line has no "audio" of its own (an own
 * clip outranks every layer), so the tool takes the old Leda path off; Leda's layer has the same clip by the
 * same words, so `?voice=device`, and the phonics gate (src/core/activities/letters/phonics.ts: own audio or a
 * voice set's clip for the words) work as before, and another voice set can still replace the line.
 * Since a clip is found by the words, two sounds may not share words: the tool stops if they do (or if a sound's
 * words are also some other line's, which would then speak the phoneme). Give each sound its own words in
 * content/lines/letters.json ("Kuh." for c, "Kuh!" for k); the words are only what the device says without clips.
 *
 * The sound's line is letters.phoneme.<id without "_"> (what the Reading Cabin asks for,
 * src/scenes/activities/letters/cabin.ts), plus LINE_ALIASES (the letter q says qu). A sound with no line yet
 * gets one (NEW_LINE_TEXT).
 *
 * Each clip (ffmpeg, no shell): the sound is found on a 10 ms energy envelope (stray clicks and early noises
 * are dropped and flagged), trimmed keeping 0.08 s either side, mixed to mono, held to at most 1.5 s
 * (a long hiss is faded out), set to the Leda loudness (LEDA_LOUDNESS from import-takes.mjs, one linear
 * gain, under its true-peak ceiling, corrected once after encoding) and encoded like the Leda clips (OPUS_ARGS).
 * Quality flags per clip: cut-off ends, clipping in the recording, dropped extra sounds, a trim near a soft edge,
 * the pulse count of the bounced sounds (want 3).
 *
 * Writes the clips, content/voice/founder.json, the lines in content/lines/letters.json, and
 * content/sound-audit/phonemes.json (which sound is which clip; his notes stay out of the repo). With --review
 * <dir> it also writes <dir>/review.html with his clip and Leda's side by side, and <dir>/report.json.
 * Then `npm run build` packs the voice (scripts/pack-voice.mjs) and checks the install budget.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { currentLines, LEDA_LOUDNESS, loudness, OPUS_ARGS, textHash } from './import-takes.mjs';

export const VOICE = 'founder';
export const MANIFEST_PATH = join('content', 'sound-audit', 'phonemes.json');
const LETTERS_PATH = join('content', 'lines', 'letters.json');
const RATE = 48000;
const FRAME = 480; // 10 ms
const PAD_S = 0.08;
const MAX_S = 1.5;
const MAX_LONG_S = 2.2;
/** Sounds made of repeated pulses (the Hush-Song bounces): their gaps are part of the sound. */
const isBounce = (id) => id.endsWith('.bounce');
const isLong = (id) => id.endsWith('.long');

/** The line (in content/lines/letters.json) that says a sound: the name cabinSoundLine asks for. */
export const lineKeyFor = (id) => `phoneme.${id.replace('_', '')}`;

/** Other lines that say the same sound: the letter q's line is the qu sound. */
export const LINE_ALIASES = { qu: ['phoneme.q'] };

/** Words for a sound with no line yet: what the device says when it cannot play clips. Each different from every other line's. */
export const NEW_LINE_TEXT = {
  ck: 'Kk.',
  ff: 'Ffff.',
  ll: 'Llll.',
  ss: 'Ssss.',
  qu: 'Kwuh.',
  wh: 'Whuh.',
  st: 'Sst.',
  sp: 'Ssp.',
  sn: 'Ssn.',
  tr: 'Trr.',
  bl: 'Bll.',
  gr: 'Grr.',
  fl: 'Fll.',
  cr: 'Krr.',
  'a_e': 'Ay!',
  'i_e': 'Eye.',
  'o_e': 'Oh!',
  'u_e': 'Yoo.',
};

/**
 * Which voice each recorded sound plays, and its lines. Pure.
 *   ids      the sounds that have a clip
 *   audit    { "phoneme:<id>": { voiceChoice, note } }
 *   lines    letters.json's "lines" object as it is now
 * Returns [{ id, choice, note, plays: 'founder'|'leda'|'none', lines: { key: words }, add: { key: words }, hashes }].
 */
export function planSounds(ids, audit, lines, { policy = 'founder' } = {}) {
  if (policy !== 'founder' && policy !== 'choice') throw new Error(`--policy ${policy}: use founder or choice`);
  return [...ids].sort().map((id) => {
    const a = audit[`phoneme:${id}`] ?? {};
    const choice = a.voiceChoice ?? null;
    const note = a.note ?? '';
    const keys = [lineKeyFor(id), ...(LINE_ALIASES[id] ?? [])];
    const add = {};
    if (!lines[keys[0]]) {
      if (!NEW_LINE_TEXT[id]) return { id, choice, note, plays: 'none', lines: {}, add, hashes: [], why: 'no line and no words for one in NEW_LINE_TEXT' };
      add[keys[0]] = NEW_LINE_TEXT[id];
    }
    const words = Object.fromEntries(keys.filter((k) => lines[k] || add[k]).map((k) => [k, String(lines[k]?.text ?? add[k]).trim()]));
    const keep = policy === 'choice' && (choice === 'leda' || choice === 'both') && !Object.keys(add).length;
    const hashes = [...new Set(Object.values(words).map((t) => textHash(t)))].sort();
    // A sound Leda keeps is left as it is: no lines to edit, no clip in the founder set.
    if (keep) return { id, choice, note, plays: 'leda', lines: {}, add, hashes: [] };
    return { id, choice, note, plays: 'founder', lines: words, add, hashes };
  });
}

/**
 * Words that would speak the wrong clip: two sounds sharing words, or a sound sharing words with a line that is
 * not one of its own (`all`: hash -> { text, ids } of every line, from import-takes.mjs currentLines). Pure.
 */
export function wordClashes(plan, all) {
  const out = [];
  const owner = new Map();
  for (const p of plan.filter((p) => p.plays === 'founder')) {
    const mine = new Set(Object.keys(p.lines).map((k) => `letters.${k}`));
    for (const [k, t] of Object.entries(p.lines)) {
      const h = textHash(t);
      const other = owner.get(h);
      if (other && other !== p.id) out.push(`"${t}" is the words of both ${other} and ${p.id}`);
      owner.set(h, p.id);
      const strangers = (all.get(h)?.ids ?? []).filter((i) => !mine.has(i));
      if (strangers.length) out.push(`"${t}" (letters.${k}) is also ${strangers.join(', ')}: that line would speak the ${p.id} sound`);
    }
  }
  return [...new Set(out)];
}

/** `"key": { "text": "…" }` in letters.json's one-line style. */
const entryText = (key, text) => `${JSON.stringify(key)}: { "text": ${JSON.stringify(text)} }`;

/**
 * letters.json with each `edits` key set to { text } (its own "audio" taken off, so the voice sets speak it), one
 * line per entry in the file's own layout; new lines go after the last phoneme line. Pure; throws if the result is
 * not JSON.
 */
export function editLetters(src, edits) {
  const lines = JSON.parse(src).lines;
  let out = src;
  const fresh = [];
  for (const [key, text] of Object.entries(edits)) {
    if (lines[key]) {
      const re = new RegExp(`^(\\s*)"${key.replace(/[.]/g, '\\.')}": \\{.*\\}(,?)$`, 'm');
      if (!re.test(out)) throw new Error(`${key}: not on one line in letters.json`);
      out = out.replace(re, (_, indent, comma) => `${indent}${entryText(key, text)}${comma}`);
    } else fresh.push(entryText(key, text));
  }
  if (fresh.length) {
    const all = [...out.matchAll(/^(\s*)"phoneme\.[^"]*": \{.*\}(,?)$/gm)];
    const last = all.at(-1);
    if (!last) throw new Error('no phoneme lines in letters.json to add after');
    const [whole, indent, comma] = last;
    const at = last.index + whole.length;
    const body = fresh.map((e, i) => `${indent}${e}${i < fresh.length - 1 || comma ? ',' : ''}`).join('\n');
    out = `${out.slice(0, at - comma.length)},\n${body}${out.slice(at)}`;
  }
  JSON.parse(out);
  return out;
}

/** content/voice/<voice>.json: the set's own fields kept, `hashes` set, confirmed and default (these are his chosen sounds). */
export function voiceSetJson(old, voice, hashes, confirmedAt) {
  const set = { ...(old ?? {}), voice, confirmed: true, confirmedAt: old?.confirmedAt ?? confirmedAt, default: true };
  delete set.hashes;
  const head = Object.entries(set).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  const list = hashes.length ? `[\n${hashes.map((h) => JSON.stringify(h)).join(',\n')}\n]` : '[]';
  return `{\n${[...head, `"hashes": ${list}`].join(',\n')}\n}\n`;
}

/** Mono 48 kHz float samples of any file ffmpeg reads. */
function decode(bin, file) {
  const r = spawnSync(bin, ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`ffmpeg could not read ${file}: ${String(r.stderr).slice(-300)}`);
  const b = Buffer.from(r.stdout);
  return new Float32Array(b.buffer, b.byteOffset, b.length / 4);
}

const db = (v) => 10 * Math.log10(v + 1e-12);

/** dB RMS per 10 ms frame. */
export function envelope(x) {
  const e = [];
  for (let i = 0; i + FRAME <= x.length; i += FRAME) {
    let s = 0;
    for (let k = i; k < i + FRAME; k++) s += x[k] * x[k];
    e.push(db(s / FRAME));
  }
  return e;
}

/** Runs of frames above `thr` ([start, end) frame indexes), joining runs whose gap is at most `join` frames. */
export function runs(e, thr, join = 0) {
  const out = [];
  let at = -1;
  for (let i = 0; i <= e.length; i++) {
    const on = i < e.length && e[i] > thr;
    if (on && at < 0) at = i;
    if (!on && at >= 0) {
      const prev = out.at(-1);
      if (prev && at - prev[1] <= join) prev[1] = i;
      else out.push([at, i]);
      at = -1;
    }
  }
  return out;
}

/**
 * Where the sound is in a take, from its envelope. Pure. The loudest group of runs (gaps up to 0.15 s, or 0.3 s
 * for a bounce) is the sound; anything else is dropped. Returns frames and what a listener should check.
 */
export function findSound(e, id) {
  const sorted = [...e].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)] ?? -120;
  const peak = sorted.at(-1) ?? -120;
  const thr = Math.max(floor + 15, peak - 35);
  const groups = runs(e, thr, isBounce(id) ? 30 : 15);
  const energy = ([a, b]) => e.slice(a, b).reduce((n, v) => n + 10 ** (v / 10), 0);
  const main = groups.reduce((best, g) => (energy(g) > energy(best) ? g : best), groups[0] ?? [0, e.length]);
  const dropped = groups.filter((g) => g !== main).map((g) => ({ from: g[0] / 100, to: g[1] / 100, peak: Math.max(...e.slice(g[0], g[1])) - peak }));
  // Pulses: runs inside the sound with gaps of at least 60 ms, on a threshold nearer the peak.
  const pulses = runs(e.slice(main[0], main[1]), Math.max(thr, peak - 25), 5).filter(([a, b]) => b - a >= 3).length;
  return { floor, peak, thr, start: main[0], end: main[1], dropped, pulses, endsInSound: main[1] >= e.length - 1 && e.at(-1) > thr, startsInSound: main[0] === 0 && e[0] > thr };
}

/** Quality flags for a take and its result. Pure. */
export function flagsFor(id, f) {
  const out = [];
  if (f.endsInSound) out.push('recording ends mid-sound (the take was cut off); faded out');
  if (f.startsInSound) out.push('recording starts mid-sound');
  if (f.clipped > 0) out.push(`clipped in the recording (${f.clipped} samples at full scale)`);
  for (const d of f.dropped) {
    if (d.peak > -25) out.push(`dropped an extra sound at ${d.from.toFixed(2)}-${d.to.toFixed(2)} s (${(-d.peak).toFixed(0)} dB under the sound): listen`);
  }
  if (f.shortenedFrom) out.push(`shortened from ${f.shortenedFrom.toFixed(2)} s to ${f.seconds.toFixed(2)} s (faded out)`);
  if (isBounce(id) && f.pulses !== 3) out.push(`${f.pulses} pulse(s), want 3`);
  if (isBounce(id) && (f.seconds < 1.0 || f.seconds > 2.2)) out.push(`bounce is ${f.seconds.toFixed(2)} s, want about 1.5 s`);
  if (f.peakLimited) out.push(`peak-limited: ${f.peakLimited.toFixed(1)} LU under the target loudness`);
  const cut = Math.max(f.edgeBefore ?? -120, f.edgeAfter ?? -120);
  if (cut > -30 && !f.dropped.some((d) => d.peak > -25)) out.push(`the trim may cut a soft edge (${(-cut).toFixed(0)} dB under the peak just outside it): listen`);
  if (f.seconds < 0.12) out.push(`very short (${f.seconds.toFixed(2)} s)`);
  return out;
}

function ffmpeg(bin, args) {
  const r = spawnSync(bin, ['-hide_banner', '-nostats', '-y', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${String(r.stderr).slice(-800)}`);
}

/**
 * Integrated loudness and true peak of a clip. EBU R128 needs 0.4 s blocks, so a shorter clip (a stop like /t/)
 * is measured looped to about 1.2 s: the loudness of the sound itself, said again and again.
 */
function measure(bin, file, seconds, work) {
  if (seconds >= 0.5) return loudness(bin, file);
  const looped = join(work, `loop-${basename(file)}.wav`);
  ffmpeg(bin, ['-stream_loop', String(Math.ceil(1.2 / Math.max(seconds, 0.05))), '-i', file, '-t', '1.2', '-ac', '1', '-c:a', 'pcm_f32le', looped]);
  return loudness(bin, looped);
}

/**
 * Trim, mono, at most 1.5 s, Leda's loudness, Ogg Opus. Returns the measurements and flags. `target` and `encode`
 * (ffmpeg output args) let the phonics library (build-phonics-library.mjs) make its own loudness and format.
 */
export function processClip(bin, id, input, output, work, { target = LEDA_LOUDNESS, encode: encodeArgs = [...OPUS_ARGS, '-f', 'ogg'] } = {}) {
  const x = decode(bin, input);
  const e = envelope(x);
  const found = findSound(e, id);
  let clipped = 0;
  for (const v of x) if (Math.abs(v) >= 0.98) clipped++;
  const rawSeconds = x.length / RATE;
  const start = Math.max(0, found.start / 100 - PAD_S);
  let end = Math.min(rawSeconds, found.end / 100 + PAD_S);
  const cap = isLong(id) || isBounce(id) ? MAX_LONG_S : MAX_S;
  const shortenedFrom = end - start > cap + 0.05 ? end - start : null;
  if (shortenedFrom) end = start + cap;
  const len = end - start;
  const fadeOut = found.endsInSound || shortenedFrom ? Math.min(shortenedFrom ? 0.2 : 0.03, len / 4) : 0.005;
  const shape = `atrim=start=${start.toFixed(3)}:end=${end.toFixed(3)},asetpts=N/SR/TB,aformat=channel_layouts=mono,afade=t=in:d=0.005,afade=t=out:st=${(len - fadeOut).toFixed(3)}:d=${fadeOut.toFixed(3)}`;
  const trimmed = join(work, `${id}.wav`);
  ffmpeg(bin, ['-i', input, '-af', shape, '-ar', String(RATE), '-c:a', 'pcm_f32le', trimmed]);
  const raw = loudness(bin, input);
  const before = measure(bin, trimmed, len, work);
  const want = target.I - before.I;
  const room = target.TP - before.TP;
  let gain = Number.isFinite(want) ? Math.min(want, room) : 0;
  const encode = () => ffmpeg(bin, ['-i', trimmed, '-af', `volume=${gain.toFixed(2)}dB`, ...encodeArgs, output]);
  encode();
  let after = measure(bin, output, len, work);
  // Opus at 32 kbit/s drops the top of a hiss, which the loudness weighting counts: one correction pass.
  const short = target.I - after.I;
  if (Number.isFinite(short) && Math.abs(short) > 0.5) {
    gain = Math.min(gain + short, target.TP - (after.TP - gain));
    encode();
    after = measure(bin, output, len, work);
  }
  const y = decode(bin, output);
  // What the trim left out right next to the sound: loud there means it may have cut into a soft edge.
  const edge = (a, b) => Math.max(-120, ...e.slice(Math.max(0, a), Math.max(0, Math.min(e.length, b)))) - found.peak;
  const s0 = Math.round(start * 100);
  const e0 = Math.round(end * 100);
  const f = {
    rawSeconds,
    seconds: y.length / RATE,
    trim: [Number(start.toFixed(3)), Number(end.toFixed(3))],
    lufsRaw: raw.I,
    lufsBefore: before.I,
    lufsAfter: after.I,
    peakAfter: after.TP,
    gain: Number(gain.toFixed(2)),
    peakLimited: Number.isFinite(after.I) && target.I - after.I > 1 ? target.I - after.I : 0,
    clipped,
    dropped: found.dropped,
    pulses: found.pulses,
    endsInSound: found.endsInSound,
    startsInSound: found.startsInSound,
    shortenedFrom,
    leadSilence: Number((found.start / 100 - start).toFixed(3)),
    tailSilence: Number((Math.min(end, rawSeconds) - Math.min(end, found.end / 100)).toFixed(3)),
    edgeBefore: edge(s0 - 15, s0),
    edgeAfter: shortenedFrom ? -120 : edge(e0, e0 + 15),
  };
  return { ...f, flags: flagsFor(id, f) };
}

/** The Leda clip a line said before: its own audio if Leda's, else the Leda set's clip for its words, or null. */
function ledaClipFor(repo, line) {
  if (!line) return null;
  if (line.audio && String(line.audio).startsWith('audio/voice/leda/')) return line.audio;
  const leda = JSON.parse(readFileSync(join(repo, 'content', 'voice', 'leda.json'), 'utf8')).hashes ?? [];
  const h = textHash(String(line.text).trim());
  return leda.includes(h) ? `audio/voice/leda/${h}.ogg` : null;
}

const CLIP_FILE = /^phoneme-(.+)\.(ogg|webm|wav|m4a|mp4)$/;

/** Runs the whole import. Returns { plan, results }. Throws (before writing anything) if two sounds share words. */
export function importSoundAudit(
  clipsDir,
  auditPath,
  { repo = '.', policy = 'founder', review = null, dryRun = false, ffmpegBin = '/usr/bin/ffmpeg', today = new Date().toLocaleDateString('en-CA'), log = () => {} } = {},
) {
  const audit = JSON.parse(readFileSync(auditPath, 'utf8'));
  const files = new Map();
  for (const f of readdirSync(clipsDir).sort()) {
    const m = CLIP_FILE.exec(f);
    if (m) files.set(m[1], join(clipsDir, f));
  }
  const lettersFile = join(repo, LETTERS_PATH);
  const src = readFileSync(lettersFile, 'utf8');
  const lines = JSON.parse(src).lines;
  const plan = planSounds(files.keys(), audit, lines, { policy });
  const clashes = wordClashes(plan, currentLines(repo));
  if (clashes.length) throw new Error(`these sounds' words are not their own (a clip is found by its words):\n  ${clashes.join('\n  ')}\ngive each sound its own words in ${LETTERS_PATH}`);

  const manifestFile = join(repo, MANIFEST_PATH);
  const old = existsSync(manifestFile) ? (JSON.parse(readFileSync(manifestFile, 'utf8')).sounds ?? {}) : {};
  const outDir = join(repo, 'public', 'audio', 'voice', VOICE);
  const work = mkdtempSync(join(tmpdir(), 'sound-audit-'));
  const results = [];
  try {
    if (!dryRun) mkdirSync(outDir, { recursive: true });
    for (const p of plan) {
      if (p.plays === 'none') {
        log(`  ${p.id.padEnd(10)} skipped: ${p.why}`);
        continue;
      }
      const made = join(work, `${p.id}.ogg`);
      const m = processClip(ffmpegBin, p.id, files.get(p.id), made, work);
      if (p.plays === 'founder' && !dryRun) for (const h of p.hashes) copyFileSync(made, join(outDir, `${h}.ogg`));
      const ledaLine = lines[lineKeyFor(p.id)] ?? (LINE_ALIASES[p.id] ?? []).map((k) => lines[k]).find(Boolean);
      results.push({ ...p, ...m, ledaClip: old[p.id]?.leda ?? ledaClipFor(repo, ledaLine), made });
      log(`  ${p.id.padEnd(10)} ${p.plays.padEnd(7)} ${m.seconds.toFixed(2)} s  ${m.lufsBefore.toFixed(1)} -> ${m.lufsAfter.toFixed(1)} LUFS${m.flags.length ? `  ! ${m.flags.join('; ')}` : ''}`);
    }

    const sounds = { ...old };
    for (const r of results) {
      sounds[r.id] = {
        plays: r.plays,
        choice: r.choice,
        lines: Object.fromEntries(Object.entries(r.lines).map(([k, t]) => [`letters.${k}`, t])),
        clips: r.plays === 'founder' ? r.hashes.map((h) => `${h}.ogg`) : [],
        leda: r.ledaClip,
        seconds: Number(r.seconds.toFixed(2)),
        lufs: Number(r.lufsAfter.toFixed(1)),
        flags: r.flags,
      };
    }
    if (!dryRun) {
      // His sounds' lines: their own words, no own clip (the founder set speaks them). Leda's ('choice' policy) stay.
      const edits = {};
      for (const r of results.filter((r) => r.plays === 'founder')) Object.assign(edits, r.lines);
      writeFileSync(lettersFile, editLetters(src, edits));
      // The founder set: what it had (Voice Studio takes too), plus these sounds. A clip an earlier import put there
      // that no sound plays now (its words changed, or it went back to Leda) leaves the set and the folder.
      const setFile = join(repo, 'content', 'voice', `${VOICE}.json`);
      const set = existsSync(setFile) ? JSON.parse(readFileSync(setFile, 'utf8')) : null;
      const now = new Set(Object.values(sounds).flatMap((s) => s.clips.map((c) => c.slice(0, 8))));
      const gone = new Set(Object.values(old).flatMap((s) => (s.clips ?? []).map((c) => c.slice(0, 8))).filter((h) => !now.has(h)));
      for (const h of gone) rmSync(join(outDir, `${h}.ogg`), { force: true });
      const hashes = [...new Set([...(set?.hashes ?? []).filter((h) => !gone.has(h)), ...now])].sort();
      writeFileSync(setFile, voiceSetJson(set, VOICE, hashes, today));
      mkdirSync(join(repo, 'content', 'sound-audit'), { recursive: true });
      const manifest = {
        $comment: "The founder's Sound Audit recordings in the game (tools/voice/import-sound-audit.mjs). clips are in public/audio/voice/founder/, named by the hash of the line's words; plays is whose voice the sound's lines speak; leda is the clip they spoke before.",
        voice: VOICE,
        policy,
        sounds: Object.fromEntries(Object.entries(sounds).sort(([a], [b]) => a.localeCompare(b))),
      };
      writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 1)}\n`);
    }
    if (review) writeReview(review, results, repo, policy);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return { plan, results };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** <dir>/review.html, <dir>/report.json, and copies of both voices' clips under <dir>/founder and <dir>/leda. */
function writeReview(dir, results, repo, policy) {
  mkdirSync(join(dir, 'founder'), { recursive: true });
  mkdirSync(join(dir, 'leda'), { recursive: true });
  const rows = [];
  for (const r of results) {
    const mine = join(dir, 'founder', `${r.id}.ogg`);
    copyFileSync(r.made, mine);
    let leda = null;
    if (r.ledaClip && existsSync(join(repo, 'public', r.ledaClip))) {
      leda = join(dir, 'leda', `${r.id}.ogg`);
      copyFileSync(join(repo, 'public', r.ledaClip), leda);
    }
    const a = (p, none = 'no clip') => (p ? `<audio controls preload="none" src="${esc(relative(dir, p))}"></audio>` : `<span class="none">${none}</span>`);
    const meta = `${r.seconds.toFixed(2)} s · ${r.lufsBefore.toFixed(1)} → ${r.lufsAfter.toFixed(1)} LUFS · peak ${r.peakAfter.toFixed(1)} dBTP · gain ${r.gain} dB · raw ${r.rawSeconds.toFixed(2)} s, ${r.lufsRaw.toFixed(1)} LUFS${r.id.endsWith('.bounce') ? ` · ${r.pulses} pulses` : ''}`;
    const flags = r.flags.map((f) => `<div>⚠ ${esc(f)}</div>`).join('') || '<span class="ok">ok</span>';
    rows.push(
      `<tr class="${r.flags.length ? 'flag' : ''}"><td class="id">${esc(r.id)}</td><td>${esc(r.choice ?? '(none)')}</td><td>${esc(r.note)}</td><td class="plays ${esc(r.plays)}">${esc(r.plays)}</td><td>${a(mine)}<div class="m">${meta}</div></td><td>${a(leda, 'no Leda clip: the device voice said it')}</td><td>${flags}</td></tr>`,
    );
  }
  const flagged = results.filter((r) => r.flags.length).length;
  writeFileSync(join(dir, 'report.json'), JSON.stringify(results.map((r) => ({ ...r, made: undefined })), null, 1));
  writeFileSync(
    join(dir, 'review.html'),
    `<!doctype html><meta charset="utf-8"><title>Sound Audit import: founder phonemes</title>
<style>body{font:14px system-ui,sans-serif;margin:24px;background:#faf7f0;color:#222}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:6px 8px;vertical-align:top;text-align:left}th{background:#efe7d6;position:sticky;top:0}.id{font:700 16px ui-monospace,monospace}.m{font-size:11px;color:#666;margin-top:2px}tr.flag{background:#fff4e5}.plays.founder{color:#1b6e2e;font-weight:700}.plays.leda{color:#7a3fa0;font-weight:700}.ok{color:#1b6e2e}.none{color:#999}audio{height:30px;width:220px}</style>
<h1>Founder phonemes: what the game plays now</h1>
<p>${results.length} sounds, policy <b>${esc(policy)}</b>: ${results.filter((r) => r.plays === 'founder').length} play his clip, ${results.filter((r) => r.plays === 'leda').length} play Leda. ${flagged} have flags (orange rows): listen to those first. His clips are trimmed (0.08 s kept), mono, at the Leda loudness (${LEDA_LOUDNESS.I} LUFS), Ogg Opus 32 kbit/s. Leda's clip is the one the line played before this import.</p>
<table><tr><th>sound</th><th>his pick</th><th>his note</th><th>game plays</th><th>his clip (processed)</th><th>Leda (before)</th><th>flags</th></tr>
${rows.join('\n')}
</table>`,
  );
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
  const dryRun = argv.includes('--dry-run');
  if (dryRun) argv.splice(argv.indexOf('--dry-run'), 1);
  const policy = opt('--policy', 'founder');
  const review = opt('--review', null);
  const repo = resolve(opt('--repo', fileURLToPath(new URL('../..', import.meta.url))));
  const ffmpegBin = opt('--ffmpeg', '/usr/bin/ffmpeg');
  const [clips, audit] = argv;
  if (!clips || !audit) {
    console.error('usage: node tools/voice/import-sound-audit.mjs <clips dir> <audit.json> [--policy founder|choice] [--review <dir>] [--repo .] [--dry-run]');
    process.exit(2);
  }
  const { results } = importSoundAudit(resolve(clips), resolve(audit), { repo, policy, review: review && resolve(review), dryRun, ffmpegBin, log: (s) => console.log(s) });
  const count = (p) => results.filter((r) => r.plays === p).length;
  console.log(`${dryRun ? 'would import' : 'imported'} ${results.length} sound(s) from ${basename(resolve(clips))}: ${count('founder')} play his clip, ${count('leda')} keep Leda`);
  for (const r of results.filter((r) => r.plays === 'none')) console.log(`  not used: ${r.id} (${r.why}); add it to NEW_LINE_TEXT`);
  console.log(`flags on ${results.filter((r) => r.flags.length).length} clip(s)${review ? `; review: ${join(resolve(review), 'review.html')}` : ''}`);
  if (!dryRun) {
    const dir = join(repo, 'public', 'audio', 'voice', VOICE);
    const bytes = readdirSync(dir).reduce((n, f) => n + statSync(join(dir, f)).size, 0);
    console.log(`voice ${VOICE}: ${readdirSync(dir).length} clips, ${(bytes / 1e3).toFixed(0)} kB; next: npm run build (packs it, checks the budget)`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
