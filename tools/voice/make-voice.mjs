#!/usr/bin/env node
/**
 * Make a voice set with a speech model (the way the Leda voice was made), for the founder to audition
 * clip by clip in the Voice Studio before anything reaches a child.
 *
 *   node tools/voice/make-voice.mjs --engine gemini|chirp --speaker <Kore|Aoede|Leda…> --out <dir>
 *        [--phonics N | --only <regex on line ids> | --all | --missing] [--limit N] [--model <gemini tts model>]
 *        [--repo .] [--no-directions] [--dry-run]
 *
 * --missing makes only the lines the device speaks today (no clip in the default voice:
 * tools/voice/missing-lines.mjs); with --only as well, the ones of those whose id matches. That is how
 * Leda is topped up after new lines are written: make (chirp, Leda), check (tools/voice/check-clips.mjs),
 * then add them to the set (`python3 tools/voice/pack.py <dir> leda --add --later`).
 *
 * Then put the clips in the game as a voice set (not confirmed, so only heard in the studio and with
 * `?voice=<set>` on the dev preview):
 *
 *   python3 tools/voice/pack.py <dir> <set> --label "Kore" [--only <same regex>]
 *
 * Engines (keys come from Portunus, never typed in; nothing is printed of them):
 *   gemini  Gemini speech models through the Gemini API, with the line's direction from
 *           content/voice-directions.json + src/core/phoneticGuide.ts sent as director's notes (so a
 *           bare sound gets "no 'uh'" spelled out). Key: GEMINI_API_KEY.
 *             PATH=/pantheon/bin:$PATH dostal-tools-internal with-keys gemini -- node tools/voice/make-voice.mjs --engine gemini …
 *   chirp   Cloud Text-to-Speech Chirp 3 HD voices, as Leda was made (2026-12-05; plain text, no notes).
 *           Cloud TTS refuses API keys: it needs an OAuth access token from a gcloud login and a
 *           project with the API on, as GCLOUD_TOKEN and GCLOUD_PROJECT.
 *
 * Writes <dir>/<file>/<key>.ogg and <dir>/index.json `{ voice, lines: { id: { text, file, seconds } } }`
 * (the layout tools/voice/pack.py reads). Lines with the same words share one request; a clip already
 * in <dir> is kept, so running again only fills gaps. Each clip is trimmed, set to the Leda clips'
 * loudness and encoded like them (tools/voice/import-takes.mjs encodeTake). Lines with a {slot} are
 * never made (the device says the child's name).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clipSeconds, encodeTake } from './import-takes.mjs';
import { missingLines } from './missing-lines.mjs';

export const GEMINI_MODEL = 'gemini-3.1-flash-tts-preview';
const GEMINI_URL = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const CHIRP_URL = 'https://texttospeech.googleapis.com/v1/text:synthesize';

/** Every line in content/lines: id -> text. */
export function readLines(repo) {
  const dir = join(repo, 'content', 'lines');
  const out = new Map();
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const lines = JSON.parse(readFileSync(join(dir, f), 'utf8')).lines ?? {};
    for (const [key, v] of Object.entries(lines)) {
      const text = String(v?.text ?? '').trim();
      if (text) out.set(`${f.replace(/\.json$/, '')}.${key}`, text);
    }
  }
  return out;
}

/** The studio's own rules (directions, the phonics order), loaded from src/ through Vite. */
async function studioCore(repo) {
  const { runnerImport } = await import('vite');
  const load = async (path) => (await runnerImport(join(repo, path), { configFile: false, root: repo, logLevel: 'silent' })).module;
  const [dirs, sections, lines] = await Promise.all([load('src/core/voiceDirections.ts'), load('src/core/voiceSections.ts'), load('src/core/lines.ts')]);
  const files = {};
  for (const f of readdirSync(join(repo, 'content', 'lines')).filter((f) => f.endsWith('.json'))) files[`content/lines/${f}`] = JSON.parse(readFileSync(join(repo, 'content', 'lines', f), 'utf8'));
  const catalog = lines.buildCatalog(files);
  return { directionFor: dirs.directionFor, directionText: dirs.directionText, phonics: sections.phonicsSection(catalog) };
}

/** A bare sound between slashes ("/h/"): src/core/lines.ts isBareSoundText, which only a person says. */
const BARE_SOUND = /(^|[\s(])\/[^/\s]+\/(?=$|[\s.,!?)])/;

/** Which line ids to make: the first N phonics lines in teaching order, ids matching a pattern, or all. */
export function pickIds(all, { phonics = null, only = null, every = false, limit = Infinity, phonicsOrder = [], missing = null }) {
  let ids;
  if (phonics !== null) ids = phonicsOrder.filter((id) => all.has(id)).slice(0, phonics);
  else if (missing) ids = [...all.keys()].filter((id) => missing.has(id) && (!only || only.test(id)));
  else if (only) ids = [...all.keys()].filter((id) => only.test(id));
  else if (every) ids = [...all.keys()];
  else throw new Error('say which lines: --phonics N, --only <regex>, --missing or --all');
  // A {name} line is the device's; a bare-sound line ("/h/", content/lines/hints.json) is only ever a person's.
  return ids.filter((id) => !all.get(id).includes('{') && !BARE_SOUND.test(all.get(id))).slice(0, limit);
}

/** The director's notes the Gemini engine reads (never spoken). */
export function notesFor(direction) {
  return [
    '# AUDIO PROFILE: a voice in a picture game for children aged 3 to 7.',
    "## DIRECTOR'S NOTES",
    direction,
    'Read only the transcript below, exactly as written. Do not read these notes.',
  ].join('\n');
}

async function post(url, body, headers) {
  for (let attempt = 0; attempt < 6; attempt++) {
    let res;
    try {
      res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
    } catch {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    if (res.ok) return res.json();
    if ([429, 500, 503].includes(res.status)) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    // The error text only, never the request (the key or token is in a header).
    throw new Error(`${res.status} ${(await res.text()).slice(0, 240)}`);
  }
  throw new Error('gave up after retries');
}

/** 16-bit mono PCM -> WAV. */
function wav(pcm, rate) {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

async function speakGemini(text, { speaker, model, notes }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set (run through: dostal-tools-internal with-keys gemini -- …)');
  const j = await post(
    GEMINI_URL(model),
    {
      contents: [{ parts: [{ text: notes ? `${notes}\n\n#### TRANSCRIPT\n${text}` : text }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: speaker } } } },
    },
    { 'x-goog-api-key': key },
  );
  const data = j?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
  if (!data?.data) throw new Error('no audio in the answer');
  const rate = Number(/rate=(\d+)/.exec(data.mimeType ?? '')?.[1] ?? 24000);
  return wav(Buffer.from(data.data, 'base64'), rate);
}

async function speakChirp(text, { speaker }) {
  const token = process.env.GCLOUD_TOKEN;
  const project = process.env.GCLOUD_PROJECT;
  if (!token || !project) throw new Error('chirp needs GCLOUD_TOKEN (a gcloud OAuth access token) and GCLOUD_PROJECT: Cloud TTS refuses API keys');
  const j = await post(
    CHIRP_URL,
    { input: { text }, voice: { languageCode: 'en-US', name: `en-US-Chirp3-HD-${speaker}` }, audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000 } },
    { Authorization: `Bearer ${token}`, 'x-goog-user-project': project },
  );
  return Buffer.from(j.audioContent, 'base64'); // LINEAR16 comes as a WAV file
}

export async function makeVoice({ engine, speaker, out, ids, lines, model = GEMINI_MODEL, directions = null, dryRun = false, ffmpegBin = '/usr/bin/ffmpeg', log = () => {} }) {
  const byText = new Map();
  for (const id of ids) {
    const text = lines.get(id);
    const e = byText.get(text) ?? [];
    e.push(id);
    byText.set(text, e);
  }
  const indexPath = join(out, 'index.json');
  const index = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : { voice: '', lines: {} };
  index.voice = engine === 'chirp' ? `en-US-Chirp3-HD-${speaker}` : `${model}:${speaker}`;
  const fails = [];
  const work = join(out, '.work');
  mkdirSync(work, { recursive: true });
  let made = 0;
  try {
    for (const [text, group] of byText) {
      const targets = group.map((id) => {
        const dot = id.indexOf('.');
        return { id, rel: join(id.slice(0, dot), `${id.slice(dot + 1)}.ogg`) };
      });
      const first = join(out, targets[0].rel);
      try {
        if (!existsSync(first)) {
          if (dryRun) {
            log(`would make ${group.join(', ')}: "${text}"${directions ? `\n    notes: ${directions(group[0])}` : ''}`);
            continue;
          }
          const notes = engine === 'gemini' && directions ? notesFor(directions(group[0])) : null;
          const audio = engine === 'chirp' ? await speakChirp(text, { speaker }) : await speakGemini(text, { speaker, model, notes });
          const raw = join(work, `${made}.wav`);
          writeFileSync(raw, audio);
          mkdirSync(dirname(first), { recursive: true });
          encodeTake(ffmpegBin, raw, first);
          made++;
          log(`  ${group.join(', ')}: "${text}"`);
        }
        const secs = clipSeconds(first);
        for (const t of targets) {
          const p = join(out, t.rel);
          if (!existsSync(p)) {
            mkdirSync(dirname(p), { recursive: true });
            writeFileSync(p, readFileSync(first));
          }
          index.lines[t.id] = { text, file: t.rel, seconds: secs };
        }
      } catch (err) {
        fails.push({ ids: group, text, error: String(err?.message ?? err).slice(0, 240) });
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  if (!dryRun) writeFileSync(indexPath, `${JSON.stringify({ ...index, fails }, null, 1)}\n`);
  return { made, lines: Object.keys(index.lines).length, fails };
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
  const repo = resolve(opt('--repo', fileURLToPath(new URL('../..', import.meta.url))));
  const engine = opt('--engine', 'gemini');
  const speaker = opt('--speaker', null);
  const out = opt('--out', null);
  const phonics = opt('--phonics', null);
  const only = opt('--only', null);
  const limit = Number(opt('--limit', 'Infinity'));
  const model = opt('--model', GEMINI_MODEL);
  const every = flag('--all');
  const onlyMissing = flag('--missing');
  const noDirections = flag('--no-directions');
  const dryRun = flag('--dry-run');
  if (!['gemini', 'chirp'].includes(engine) || !speaker || !out) {
    console.error('usage: node tools/voice/make-voice.mjs --engine gemini|chirp --speaker <name> --out <dir> (--phonics N | --only <regex> | --all | --missing) [--limit N] [--model m] [--no-directions] [--dry-run]');
    process.exit(2);
  }
  const lines = readLines(repo);
  const core = await studioCore(repo);
  const missing = onlyMissing ? new Set((await missingLines(repo)).map((l) => l.id)) : null;
  const ids = pickIds(lines, { phonics: phonics === null ? null : Number(phonics), only: only ? new RegExp(only) : null, every, limit, phonicsOrder: core.phonics.items.map((i) => i.id), missing });
  const directions = noDirections ? null : (id) => core.directionText(core.directionFor(id));
  console.log(`${engine} ${speaker}: ${ids.length} line(s) into ${out}`);
  const r = await makeVoice({ engine, speaker, out: resolve(out), ids, lines, model, directions, dryRun, log: (s) => console.log(s) });
  console.log(`${dryRun ? 'would make' : 'made'} ${r.made} clip(s); ${r.lines} line(s) in the index; ${r.fails.length} failed`);
  for (const f of r.fails) console.log(`  FAILED ${f.ids.join(', ')}: ${f.error}`);
  if (!dryRun) console.log(`next: python3 tools/voice/pack.py ${out} <set> --label "${speaker}"${only ? ` --only '${only}'` : ''}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
