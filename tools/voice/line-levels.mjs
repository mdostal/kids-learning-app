#!/usr/bin/env node
/**
 * Every spoken line with the lowest level at which a game can say it, and how much of the recorded
 * voice is only heard above a first level.
 *
 *   node tools/voice/line-levels.mjs [--repo .] [--out levels.json] [--list] [--above]
 *
 * The first download has a size limit (scripts/budget.mjs). A line no first level can say may come
 * with the later download instead (content/voice-later.json), so this tool says which lines those
 * are and what their clips weigh. The levels come from the games' own rules and level tables
 * (src/core/lineLevels.ts plays every game at every level with fixed seeds), never from a list kept
 * by hand. Where it cannot tell, a line counts as a first-level line.
 *
 * A clip is found by the hash of a line's words, so lines with the same words share one clip. A
 * clip's level is the lowest level of any line that uses it.
 *
 * Prints the report. --above also prints each clip used only above a first level, --list every line.
 * --out writes `{ summary, clips: [...], lines: [...] }` as JSON. It changes nothing: to send a clip
 * with the later download, add its hash to content/voice-later.json (docs/dev.md, "Later clips").
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lineVoices, loadGameModule } from './missing-lines.mjs';

const LINE = /\bline\(\s*'([a-z0-9][a-z0-9.-]*)'\s*\)/g;
const GROUPS = [/\blineGroup\(\s*'([a-z0-9][a-z0-9.-]*)'\s*\)/g, /\bstudioVoice\(\s*\w+,\s*'([a-z0-9][a-z0-9.-]*)'/g];
/** A game's screen lives here; anything else in src/ is the map, the opening, a card, a place or a studio. */
const GAMES_DIR = ['src', 'scenes', 'activities'].join(sep);

/**
 * Where src/ names lines: one by one with line('...'), or as a group with lineGroup('...') (and
 * studioVoice(lines, '...')), in a game's screen or anywhere else. The same reading as
 * tests/unit/lines.test.ts ("every line id the app says exists").
 */
export function namedInSource(repo) {
  const named = { games: new Set(), elsewhere: new Set(), groupsInGames: [], groupsElsewhere: [] };
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (p.endsWith('.ts')) {
        const inGame = relative(repo, p).startsWith(GAMES_DIR + sep);
        const src = readFileSync(p, 'utf8');
        for (const m of src.matchAll(LINE)) (inGame ? named.games : named.elsewhere).add(m[1]);
        for (const re of GROUPS) for (const m of src.matchAll(re)) (inGame ? named.groupsInGames : named.groupsElsewhere).push(m[1]);
      }
    }
  };
  walk(join(repo, 'src'));
  return named;
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/**
 * Every clip of the default voice with its level:
 * `{ hash, voice, bytes, where: 'first' | 'later', level, game, lines: [id...] }`, and every line:
 * `{ id, text, hash, kind, level, game, source }` (`kind` as tools/voice/missing-lines.mjs gives it).
 * `dead` are base-voice clips whose words are in no line. `mods` are the game's modules
 * `{ model, lines, voicePack }` when the caller has them already (a unit test); otherwise they are loaded.
 */
export async function clipLevels(repo, mods) {
  const model = mods?.model ?? (await loadGameModule(repo, 'src/core/lineLevels.ts'));
  const voices = await lineVoices(repo, mods);
  const levels = new Map(model.lineLevels(voices.map((l) => l.id), namedInSource(repo)).map((l) => [l.id, l]));
  const lines = voices.map((l) => ({ id: l.id, text: l.text, hash: l.hash, kind: l.kind, ...levels.get(l.id) }));

  const later = new Set(readJson(join(repo, 'content', 'voice-later.json')).leda ?? []);
  const sets = readdirSync(join(repo, 'content', 'voice'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ voice: f.replace(/\.json$/, ''), pack: readJson(join(repo, 'content', 'voice', f)) }));
  const base = sets.find((s) => s.voice === 'leda');
  // A confirmed default set (the founder's sounds) speaks over the base voice: its clip is the one that plays.
  const over = sets.filter((s) => s.voice !== 'leda' && s.pack.confirmed === true && s.pack.default === true);
  const size = (voice, hash) => {
    const file = join(repo, 'public', 'audio', 'voice', voice, `${hash}.ogg`);
    return existsSync(file) ? statSync(file).size : 0;
  };
  const byHash = new Map();
  for (const l of lines) {
    if (l.kind !== 'clip') continue;
    const c = byHash.get(l.hash) ?? { hash: l.hash, level: Infinity, game: '', lines: [] };
    c.lines.push(l.id);
    if (l.level < c.level) Object.assign(c, { level: l.level, game: l.game });
    byHash.set(l.hash, c);
  }
  const clips = [];
  for (const c of byHash.values()) {
    const voice = over.find((s) => s.pack.hashes.includes(c.hash))?.voice ?? (base.pack.hashes.includes(c.hash) ? 'leda' : null);
    // A line with its own recording (an `audio` path that is not a voice set's clip) is not a pack clip.
    if (!voice) continue;
    clips.push({ ...c, voice, bytes: size(voice, c.hash), where: voice === 'leda' && later.has(c.hash) ? 'later' : 'first' });
  }
  const used = new Set(lines.map((l) => l.hash));
  const dead = base.pack.hashes.filter((h) => !used.has(h)).map((hash) => ({ hash, bytes: size('leda', hash), where: later.has(hash) ? 'later' : 'first' }));
  return { lines, clips, dead };
}

/**
 * The later clips that are not known to be above a first level, and are in the later download all the
 * same: the founder sent them there on 2026-12-22 (docs/decisions.md), before the rule that a line a
 * first level can need is in the first download. The list may only get shorter.
 */
export const KEPT_FILE = 'content/voice-later-kept.json';
export const readKept = (repo) => new Set(readJson(join(repo, KEPT_FILE)).leda ?? []);

/**
 * What breaks the rule "a line a first level, the opening, the map or a card can say is in the first
 * download": every later clip must be used only above a first level, or be on the kept list.
 */
export function laterProblems(clips, kept) {
  return clips
    .filter((c) => c.where === 'later' && c.level < 2 && !kept.has(c.hash))
    .map((c) => `${c.hash} (${c.lines.join(', ')}) can be said ${c.level === 0 ? 'outside the games' : 'at a first level'}: it belongs in the first download`);
}

const mb = (bytes) => `${(bytes / 1048576).toFixed(2)} MB`;
const sum = (list) => list.reduce((n, c) => n + c.bytes, 0);

/** The figures of the report, from clipLevels' answer. */
export function summarize({ lines, clips, dead }) {
  const first = clips.filter((c) => c.where === 'first');
  const later = clips.filter((c) => c.where === 'later');
  const above = (list) => list.filter((c) => c.level >= 2);
  const count = (list) => ({ clips: list.length, bytes: sum(list) });
  const byGame = {};
  for (const c of above(first)) {
    const g = (byGame[c.game] ??= { clips: 0, bytes: 0, level: c.level });
    g.clips++;
    g.bytes += c.bytes;
    g.level = Math.min(g.level, c.level);
  }
  const bySource = {};
  for (const l of lines) bySource[l.source] = (bySource[l.source] ?? 0) + 1;
  // What counts as first-level without being worked out: a clip all of whose lines are such lines.
  const sourceOf = new Map(lines.map((l) => [l.id, l.source]));
  const assumed = (source) => count(first.filter((c) => c.level === 1 && c.lines.every((id) => sourceOf.get(id) === source)));
  return {
    lines: lines.length,
    linesBySource: bySource,
    firstDownload: {
      ...count(first),
      aboveFirstLevel: count(above(first)),
      aboveByGame: byGame,
      countedFirst: { namedInGame: assumed('named-in-game'), familyNotWorkedOut: assumed('family-not-worked-out'), notDealt: assumed('not-dealt') },
    },
    laterDownload: { ...count(later), aboveFirstLevel: count(above(later)), notAbove: count(later.filter((c) => c.level < 2)) },
    dead: { clips: dead.length, bytes: sum(dead), hashes: dead.map((d) => d.hash) },
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const opt = (name, fallback) => {
    const i = argv.indexOf(name);
    return i < 0 ? fallback : argv[i + 1];
  };
  const repo = resolve(opt('--repo', fileURLToPath(new URL('../..', import.meta.url))));
  const all = await clipLevels(repo);
  const s = summarize(all);
  const f = s.firstDownload;
  console.log(`${s.lines} lines: ${Object.entries(s.linesBySource).map(([k, n]) => `${n} ${k}`).join(', ')}`);
  console.log(`first download: ${f.clips} clips, ${mb(f.bytes)}`);
  console.log(`  used only above a first level: ${f.aboveFirstLevel.clips} clips, ${mb(f.aboveFirstLevel.bytes)}`);
  for (const [game, g] of Object.entries(f.aboveByGame).sort((a, b) => b[1].bytes - a[1].bytes)) {
    console.log(`    ${game.padEnd(20)} ${String(g.clips).padStart(4)} clips ${mb(g.bytes).padStart(8)}  first said at level ${g.level} or higher`);
  }
  const cf = f.countedFirst;
  console.log('  counted as first-level without being worked out (so the figure above is the least it can be):');
  console.log(`    named one by one in a game's code: ${cf.namedInGame.clips} clips, ${mb(cf.namedInGame.bytes)}`);
  console.log(`    families not worked out (letter names, numbers, colors, goals): ${cf.familyNotWorkedOut.clips} clips, ${mb(cf.familyNotWorkedOut.bytes)}`);
  console.log(`    family lines no play dealt: ${cf.notDealt.clips} clips, ${mb(cf.notDealt.bytes)}`);
  const l = s.laterDownload;
  console.log(`later download: ${l.clips} clips, ${mb(l.bytes)}`);
  console.log(`  used only above a first level: ${l.aboveFirstLevel.clips} clips, ${mb(l.aboveFirstLevel.bytes)}`);
  console.log(`  not known to be above a first level (the map, places, studios, far villages; sent later on 2026-12-22): ${l.notAbove.clips} clips, ${mb(l.notAbove.bytes)}`);
  console.log(`clips whose words are in no line: ${s.dead.clips}, ${mb(s.dead.bytes)}${s.dead.clips ? ` (${s.dead.hashes.join(' ')})` : ''}`);
  if (argv.includes('--above')) {
    for (const c of all.clips.filter((c) => c.where === 'first' && c.level >= 2).sort((a, b) => a.game.localeCompare(b.game) || a.level - b.level || a.lines[0].localeCompare(b.lines[0]))) {
      console.log(`${c.hash}\t${c.bytes}\t${c.game} L${c.level}\t${c.lines.join(' ')}`);
    }
  }
  if (argv.includes('--list')) for (const x of all.lines) console.log(`${x.id}\t${x.level}\t${x.game || '-'}\t${x.source}\t${x.kind}\t${x.hash}`);
  const out = opt('--out', null);
  if (out) writeFileSync(out, `${JSON.stringify({ summary: s, clips: all.clips, lines: all.lines }, null, 1)}\n`);
  const problems = laterProblems(all.clips, readKept(repo));
  for (const p of problems) console.error(`later download: ${p}`);
  if (problems.length) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(new URL(import.meta.url))) await main();
