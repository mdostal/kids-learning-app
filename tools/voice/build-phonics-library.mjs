#!/usr/bin/env node
/**
 * Build the open phonics sound library (MIT) from the founder's Sound Audit takes.
 *
 *   node tools/voice/build-phonics-library.mjs --clips <dir> [--new <dir> ...] --out <library dir> [--version 1.0.0] [--repo .]
 *
 * --clips  a folder of Sound Audit takes, phoneme-<id>.<ogg|webm|wav|m4a> (the Sound Audit's zip, or the raw takes an
 *          import read). --new: later takes of the same rows; they replace the --clips ones and count as re-takes.
 * --out    the library checkout. Written there: audio/{wav,ogg,mp3}/<sound>.*, sounds.json, README.md, index.html
 *          (a listen page), LICENSE (MIT) and LICENSE-CC0-1.0.0.txt (version 1.0.0 was released under CC0 1.0; copies
 *          of that version stay that way). Files the build made before and no longer makes are removed.
 *
 * Which sounds: tools/voice/phonics-library-catalog.mjs (one file per English sound whatever its spelling, plus
 * blends and the Hush Song's stretched sounds). Words for each (IPA, examples, how to say it, what to avoid) come
 * from src/core/phoneticGuide.ts, without the game's own references. Each sound uses its first take that is not
 * waiting on a re-take (content/sound-audit/retakes.json `redo`), unless a --new take replaced it; a sound with only
 * such a take still ships, marked "redo", and a sound with no take is listed as still to record.
 *
 * Each take goes through the game import's processClip (import-sound-audit.mjs: find the sound, trim keeping 0.08 s,
 * mono, at most 1.5 s, flags for clipping and cut-off ends), at the library loudness (LOUDNESS: louder than the
 * game's, for phone and tablet speakers) into a 48 kHz 16-bit WAV master; Ogg Opus and MP3 are made from it.
 * ffmpeg runs with an argument list (spawnSync, no shell).
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { processClip } from './import-sound-audit.mjs';
import { LIBRARY, orderOf, publicText } from './phonics-library-catalog.mjs';

export const NAME = 'Ramble Hollow Phonics Sounds';
/** The founder, 2026-12-25: "just an MIT license and just put my sounds out there". (SPDX id.) */
export const LICENSE_ID = 'MIT';
export const LOUDNESS = { I: -18, TP: -1, LRA: 11 };
const WAV_ARGS = ['-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'wav'];
const OGG_ARGS = ['-ac', '1', '-c:a', 'libopus', '-b:a', '64k', '-vbr', 'on', '-application', 'audio', '-map_metadata', '-1', '-fflags', '+bitexact', '-f', 'ogg'];
const MP3_ARGS = ['-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '0', '-fflags', '+bitexact', '-f', 'mp3'];
const FORMATS = { wav: null, ogg: OGG_ARGS, mp3: MP3_ARGS };
const CLIP_FILE = /^phoneme-(.+)\.(ogg|webm|wav|m4a|mp4)$/;

/** Sound Audit takes in a folder: id -> path. */
export function takesIn(dir) {
  const out = new Map();
  for (const f of readdirSync(dir).sort()) {
    const m = CLIP_FILE.exec(f);
    if (m) out.set(m[1], join(dir, f));
  }
  return out;
}

/**
 * Which take each library entry uses, and its status. Pure.
 *   have   id -> { path, fresh } (fresh: a --new take)
 *   redo   ids waiting on a re-take
 *   listen ids to check by ear
 * Returns [{ entry, take: id|null, status: 'ok'|'listen'|'redo'|'missing' }].
 */
export function chooseTakes(library, have, redo, listen) {
  return library.map((entry) => {
    const usable = entry.takes.filter((t) => have.has(t));
    const good = usable.find((t) => have.get(t).fresh || !redo.has(t));
    const take = good ?? usable[0] ?? null;
    const status = !take ? 'missing' : !good ? 'redo' : !have.get(take).fresh && listen.has(take) ? 'listen' : 'ok';
    return { entry, take, status };
  });
}

/** "[a]pple" -> { word: "apple", marked: "[a]pple" }. */
const example = (w) => ({ word: w.replace(/[[\]]/g, ''), marked: w });

/** One sounds.json entry. Pure. */
export function soundRecord({ entry, take, status }, guide, measured) {
  const g = guide(entry.takes.find((t) => guide(t)) ?? entry.takes[0]);
  return {
    key: entry.key,
    kind: entry.kind,
    ipa: g?.ipa ?? null,
    name: publicText(g?.soundName),
    spellings: entry.spellings,
    examples: (g?.examples ?? []).map(example),
    howToSay: publicText(g?.howToSay),
    avoid: publicText(g?.avoid),
    order: orderOf(entry) + 1,
    status,
    files: take ? Object.fromEntries(Object.keys(FORMATS).map((f) => [f, `audio/${f}/${entry.key}.${f}`])) : null,
    seconds: measured ? Number(measured.seconds.toFixed(2)) : null,
    lufs: measured ? Number(measured.lufsAfter.toFixed(1)) : null,
    checks: measured?.flags ?? [],
  };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KIND_TITLE = { consonant: 'Consonant sounds', vowel: 'Vowel sounds', blend: 'Blends (two sounds together)', song: 'Stretched and bounced sounds' };
const marked = (m) => esc(m).replace(/\[([^\]]+)\]/g, '<b>$1</b>');
const mdMarked = (m) => m.replace(/\[([^\]]+)\]/g, '**$1**');

export function readme(lib) {
  const s = lib.sounds;
  const shipped = s.filter((x) => x.files);
  const missing = s.filter((x) => !x.files);
  const redo = s.filter((x) => x.status === 'redo');
  const table = (kind) => {
    const rows = s.filter((x) => x.kind === kind);
    return [
      `### ${KIND_TITLE[kind]} (${rows.length})`,
      '',
      '| Sound | IPA | As in | Spellings | Listen |',
      '| --- | --- | --- | --- | --- |',
      ...rows.map(
        (x) =>
          `| \`${x.key}\` | ${x.ipa ?? ''} | ${x.examples.map((e) => mdMarked(e.marked)).join(', ')} | ${x.spellings.join(', ')} | ${x.files ? `[ogg](${x.files.ogg}) · [mp3](${x.files.mp3}) · [wav](${x.files.wav})` : '_not recorded yet_'} |`,
      ),
      '',
    ].join('\n');
  };
  const core = s.filter((x) => x.kind === 'consonant' || x.kind === 'vowel').length;
  return `# ${NAME}

A free recording of every English phonics sound, said the way a reading teacher says it: the bare sound, with no "uh"
after it. **"b" is a short pop, not "buh". "m" is a hum, not "muh".** Kids blend bare sounds into words
("c-a-t" → cat); an extra "uh" turns it into "cuh-a-tuh".

- ${core} sounds (${s.filter((x) => x.kind === 'consonant').length} consonants, ${s.filter((x) => x.kind === 'vowel').length} vowels), ${s.filter((x) => x.kind === 'blend').length} blends and ${s.filter((x) => x.kind === 'song').length} stretched sounds. ${shipped.length} of ${s.length} recorded so far.
- One adult speaker, American English, recorded for Ramble Hollow, a free learning game for kids aged 3 to 7.
- **Free to use under the [MIT License](LICENSE).** Use them in anything, free or paid. Keep the license text with
  copies of the sounds; a link back is welcome. Version 1.0.0 was released into the public domain
  ([CC0 1.0](LICENSE-CC0-1.0.0.txt)); copies of that version stay that way.
- We looked for an open, human-recorded set of the phonics sounds and found none, so we made one.

Listen to them all on the [listen page](index.html).

## Files

- \`audio/ogg/<sound>.ogg\`: Ogg Opus, 64 kbit/s. Small, and plays in every current browser.
- \`audio/mp3/<sound>.mp3\`: MP3, 128 kbit/s, for older players.
- \`audio/wav/<sound>.wav\`: 48 kHz 16-bit mono masters.
- \`sounds.json\`: every sound with its IPA, spellings, example words, how to say it, what to avoid, the
  teaching order, and its files. Read it to build your own player.

Each clip is trimmed to the sound (0.08 s of quiet kept either side), mono, at most 1.5 s (2.2 s for the stretched
ones), and set to ${LOUDNESS.I} LUFS with peaks under ${LOUDNESS.TP} dBTP, so they all play at about the same loudness.

## The sounds

${['consonant', 'vowel', 'blend', 'song'].map(table).join('\n')}
${
  missing.length || redo.length
    ? `## Still to come

${missing.length ? `- Not recorded yet: ${missing.map((x) => `\`${x.key}\``).join(', ')}.\n` : ''}${redo.length ? `- To be recorded again (they work, but have a flaw: see \`status\` and \`checks\` in sounds.json): ${redo.map((x) => `\`${x.key}\``).join(', ')}.\n` : ''}`
    : ''
}
## Teaching order

\`order\` in sounds.json follows the game's phonics path: s, a, t, p, i, n first (together they make many short words),
then the other single letters, the digraphs (sh, ch, th, ng, wh), blends, then long vowels and vowel teams. The
sounds after that (r-controlled vowels, oi, ow, aw, short oo, voiced th, zh and schwa) come last.

## Version

${lib.version}. Made with the game's recording tools (\`tools/voice/build-phonics-library.mjs\`).
`;
}

export function listenPage(lib) {
  const cards = (kind) =>
    lib.sounds
      .filter((x) => x.kind === kind)
      .map(
        (x) =>
          `<button class="card${x.files ? '' : ' none'}" ${x.files ? `data-src="${esc(x.files.ogg)}" data-mp3="${esc(x.files.mp3)}"` : 'disabled'}><span class="g">${esc(x.spellings[0].replace('_', '-'))}</span><span class="ipa">${esc(x.ipa ?? '')}</span><span class="ex">${x.examples
            .slice(0, 2)
            .map((e) => marked(e.marked))
            .join(' · ')}</span>${x.files ? '' : '<span class="soon">coming soon</span>'}</button>`,
      )
      .join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(NAME)}</title>
<style>
body{font:16px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;margin:0;background:#fbf6ea;color:#26304a}
main{max-width:1000px;margin:0 auto;padding:24px 18px 60px}h1{margin:0 0 6px;font-size:28px}h2{margin:28px 0 10px;font-size:19px}
p{margin:6px 0;max-width:720px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px}
.card{display:flex;flex-direction:column;align-items:center;gap:3px;padding:14px 8px;border:2px solid #e5d8b8;border-radius:14px;background:#fff;cursor:pointer;font:inherit;color:inherit}
.card:hover,.card:focus-visible{border-color:#d9a43b;outline:none}.card.on{background:#ffe9b0;border-color:#d9a43b}.card.none{opacity:.5;cursor:default}
.g{font-size:30px;font-weight:800}.ipa{font-family:ui-monospace,monospace;color:#6a5a2e}.ex{font-size:14px;color:#555}.ex b{color:#b0491e}.soon{font-size:12px;color:#777}
a{color:#2f5fa8}
</style></head><body><main>
<h1>${esc(NAME)}</h1>
<p>Every English phonics sound, said the bare way a reading teacher says it: no "uh" after it. Tap a sound to hear it.</p>
<p>Free to use for anything, under the <a href="LICENSE">MIT License</a>. Files and details: <a href="README.md">README</a> · <a href="sounds.json">sounds.json</a></p>
${['consonant', 'vowel', 'blend', 'song'].map((k) => `<h2>${esc(KIND_TITLE[k])}</h2>\n<div class="grid">\n${cards(k)}\n</div>`).join('\n')}
</main>
<script>
const a=new Audio();let on=null;
const ogg=a.canPlayType('audio/ogg; codecs=opus')!=='';
document.querySelectorAll('.card[data-src]').forEach(b=>b.addEventListener('click',()=>{
if(on)on.classList.remove('on');on=b;b.classList.add('on');a.src=ogg?b.dataset.src:b.dataset.mp3;a.currentTime=0;a.play().catch(()=>{});}));
a.addEventListener('ended',()=>{if(on)on.classList.remove('on');on=null;});
</script>
</body></html>
`;
}

function ffmpeg(bin, args) {
  const r = spawnSync(bin, ['-hide_banner', '-nostats', '-y', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${String(r.stderr).slice(-600)}`);
}

export async function buildLibrary({ clips, fresh = [], out, repo = '.', version = '1.0.0', ffmpegBin = '/usr/bin/ffmpeg', log = () => {} }) {
  const { getPhoneticGuide } = await import(join(resolve(repo), 'src', 'core', 'phoneticGuide.ts'));
  const retakes = JSON.parse(readFileSync(join(repo, 'content', 'sound-audit', 'retakes.json'), 'utf8'));
  const have = new Map();
  for (const d of clips) for (const [id, path] of takesIn(d)) have.set(id, { path, fresh: false });
  for (const d of fresh) for (const [id, path] of takesIn(d)) have.set(id, { path, fresh: true });
  const picks = chooseTakes(LIBRARY, have, new Set(Object.keys(retakes.redo)), new Set(Object.keys(retakes.listen)));

  for (const f of Object.keys(FORMATS)) mkdirSync(join(out, 'audio', f), { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'phonics-library-'));
  const sounds = [];
  try {
    for (const p of picks) {
      let measured = null;
      if (p.take) {
        const wav = join(out, 'audio', 'wav', `${p.entry.key}.wav`);
        measured = processClip(ffmpegBin, p.take, have.get(p.take).path, wav, work, { target: LOUDNESS, encode: WAV_ARGS });
        for (const [f, args] of Object.entries(FORMATS)) if (args) ffmpeg(ffmpegBin, ['-i', wav, ...args, join(out, 'audio', f, `${p.entry.key}.${f}`)]);
      }
      sounds.push(soundRecord(p, getPhoneticGuide, measured));
      log(`  ${p.entry.key.padEnd(16)} ${(p.take ?? '-').padEnd(10)} ${p.status}${measured?.flags.length ? `  ! ${measured.flags.join('; ')}` : ''}`);
    }
    sounds.sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));
    // Files of sounds this build did not make (a sound renamed, or no take any more).
    const made = new Set(sounds.filter((s) => s.files).map((s) => s.key));
    for (const f of Object.keys(FORMATS)) {
      for (const file of readdirSync(join(out, 'audio', f))) if (!made.has(file.replace(/\.[^.]+$/, ''))) rmSync(join(out, 'audio', f, file));
    }
    const lib = { name: NAME, version, license: LICENSE_ID, language: 'en-US', loudness: { lufs: LOUDNESS.I, truePeakDb: LOUDNESS.TP }, sounds };
    writeFileSync(join(out, 'sounds.json'), `${JSON.stringify(lib, null, 1)}\n`);
    writeFileSync(join(out, 'README.md'), readme(lib));
    writeFileSync(join(out, 'index.html'), listenPage(lib));
    const texts = join(dirname(fileURLToPath(import.meta.url)), 'phonics-library');
    copyFileSync(join(texts, 'LICENSE-MIT.txt'), join(out, 'LICENSE'));
    // Version 1.0.0 went out under CC0 1.0, which cannot be taken back: its text stays beside the new license.
    copyFileSync(join(texts, 'LICENSE-CC0-1.0.0.txt'), join(out, 'LICENSE-CC0-1.0.0.txt'));
    return lib;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const all = (name) => argv.flatMap((a, i) => (argv[i - 1] === name ? [resolve(a)] : []));
  const one = (name, fallback) => all(name)[0] ?? fallback;
  const clips = all('--clips');
  const out = one('--out');
  if (!clips.length || !out || !existsSync(clips[0])) {
    console.error('usage: node tools/voice/build-phonics-library.mjs --clips <dir> [--new <dir> ...] --out <library dir> [--version 1.0.0] [--repo .]');
    process.exit(2);
  }
  const versionAt = argv.indexOf('--version');
  const lib = await buildLibrary({
    clips,
    fresh: all('--new'),
    out,
    repo: one('--repo', fileURLToPath(new URL('../..', import.meta.url))),
    version: versionAt >= 0 ? argv[versionAt + 1] : '1.0.0',
    log: (s) => console.log(s),
  });
  const n = (st) => lib.sounds.filter((s) => s.status === st).length;
  console.log(`${lib.sounds.length} sounds in ${out}: ${n('ok')} ok, ${n('listen')} to listen to, ${n('redo')} waiting on a re-take, ${n('missing')} not recorded`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
