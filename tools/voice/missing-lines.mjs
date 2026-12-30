#!/usr/bin/env node
/**
 * Which spoken lines have no clip, so a child hears the device's own speech for them.
 *
 *   node tools/voice/missing-lines.mjs [--repo .] [--out missing.json] [--only <regex on line ids>]
 *
 * It asks the game's own code (src/core/lines.ts buildCatalog, src/core/voicePack.ts defaultLayers and
 * withVoicePacks, loaded through Vite like tools/voice/make-voice.mjs does): a line plays a clip when it has
 * its own `audio`, or the default voice (the founder's set, then Leda) has a clip for its exact words.
 * Every other line is one of:
 *   slot       it has a {slot} (the child's name): only the device can say it, never made;
 *   bareSound  a bare sound between slashes ("/h/"): only a person records it, never a speech model,
 *              and the device never says it either (src/core/lines.ts isBareSoundText);
 *   missing    the device speaks it today: these are the lines to make
 *              (`node tools/voice/make-voice.mjs --engine chirp --speaker Leda --missing --out <dir>`).
 *
 * Prints a count per lines file. With --out it also writes
 * `{ counts: { <file>: { lines, clip, slot, bareSound, missing } }, missing: [{ id, text, hash, area, where }] }`;
 * `where` says where a child hears the line (WHERE below, by lines file and key).
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const COUNTRIES = { china: 'China', finland: 'Finland', greece: 'Greece', italy: 'Italy', japan: 'Japan', korea: 'Korea', norway: 'Norway' };

/** Where a line is heard: the first pattern that matches its id gives [area, where]. */
export const WHERE = [
  [/^shop\./, 'shop', "Pip's Cozy Shop (hearts and stars shop on the home map)"],
  [/^greenhouse\./, 'greenhouse', 'Greenhouse studio'],
  [/^salon\./, 'salon', 'Salon studio'],
  [/^craft\./, 'craft', 'Lantern workshop studio'],
  [/^band\./, 'band', 'Chime Bridge Pavilion (band studio)'],
  [/^clay\./, 'clay', 'Riverbank Clay Hut studio'],
  [/^clinic\./, 'clinic', 'Care Cottage studio'],
  [/^train\./, 'train', 'Meadow Overlook train table studio'],
  [/^picnic\./, 'picnic', 'Tea picnic at Pine Needle Glade (a secret spot on the home map)'],
  [/^stickers\.name\./, 'stickers', 'Sticker book play pages: the name of a sticker when it is placed or tapped'],
  [/^stickers\./, 'stickers', 'Sticker book play pages'],
  [/^finds\./, 'stickers', 'Sticker book: the name of a home sticker'],
  [/^games\.name\./, 'games', "A game's name, said by the guide on the way to it and when its name plate is tapped"],
  [/^games\.ask\./, 'games', "What a game asks (the name plate's second line)"],
  [/^games\.do\./, 'games', "What you do in a game, said when its name plate or name card is tapped"],
  [/^activity\./, 'games', 'Every game panel (shared lines)'],
  [/^lantern\.sled\./, 'map', 'Home map: the cocoa sled errand'],
  [/^lantern\.story\./, 'map', 'Home map: the little stories with the friends'],
  [/^lantern\.treasure\./, 'map', 'Home map: finding a treasure'],
  [/^lantern\.secret\./, 'map', 'Home map: the secret trail'],
  [/^lantern\.dusk\./, 'map', 'Home map: dusk and goodnight'],
  [/^lantern\.(ask\.house|house\.)/, 'map', 'Home map: the dress-up house'],
  [/^lantern\./, 'map', 'Home map (the village)'],
  [/^worlds\./, 'map', 'Arriving at a place'],
  [/^hush\.owlet\./, 'letters', "Sleepy Owlet's Hush-Song (Letter Garden): the owlet's own lines"],
  [/^hush\./, 'letters', "Sleepy Owlet's Hush-Song (Letter Garden)"],
  [/^letters\.path\./, 'letters', 'Letter Garden: the reading path'],
  [/^letters\.bench\./, 'letters', 'Letter Garden: the Sound Bench'],
  [/^letters\.(sled|book|tiles|dice|lookfind)\./, 'letters', 'Letter Garden games (Slide Sled, Story Book, letter tiles, letter dice, look and find)'],
  [/^letters\./, 'letters', 'Letter Garden'],
  [/^words\./, 'words', 'A word said on its own (reading path, spelling and word games)'],
  [/^guide\.geo\./, 'countries', 'The real-world map'],
  [/^diwali\./, 'countries', 'The Diwali place (outside the launch map; reached from the real-world map)'],
  ...Object.entries(COUNTRIES).map(([id, name]) => [new RegExp(`^${id}\\.`), 'countries', `The ${name} village (outside the launch map; reached from the real-world map)`]),
  [/^hints\./, 'hints', 'Sound hint cards (not spoken in play yet)'],
];

export function whereFor(id) {
  const hit = WHERE.find(([re]) => re.test(id));
  return hit ? { area: hit[1], where: hit[2] } : { area: id.slice(0, id.indexOf('.')), where: `${id.slice(0, id.indexOf('.'))} lines` };
}

const readJsonDir = (dir, prefix) =>
  Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => [`${prefix}/${f}`, JSON.parse(readFileSync(join(dir, f), 'utf8'))]));

/** A module of the game's own code, loaded through Vite (the tools are plain scripts; the game is TypeScript). */
export async function loadGameModule(repo, path) {
  const { runnerImport } = await import('vite');
  return (await runnerImport(join(repo, path), { configFile: false, root: repo, logLevel: 'silent' })).module;
}

/**
 * Every line of the game with what speaks it: [{ id, text, hash, kind, area, where }], `kind` one of
 * 'clip' | 'slot' | 'bareSound' | 'missing' (see the top of this file). `mods` are the game's modules
 * `{ lines, voicePack }` when the caller has them already (a unit test); otherwise they are loaded.
 */
export async function lineVoices(repo, mods) {
  const [lines, voicePack] = mods ? [mods.lines, mods.voicePack] : await Promise.all([loadGameModule(repo, 'src/core/lines.ts'), loadGameModule(repo, 'src/core/voicePack.ts')]);
  const catalog = lines.buildCatalog(readJsonDir(join(repo, 'content', 'lines'), 'content/lines'));
  const layers = voicePack.defaultLayers(voicePack.voiceLayers(readJsonDir(join(repo, 'content', 'voice'), 'content/voice')));
  const voiced = voicePack.withVoicePacks(catalog, layers);
  return [...voiced.values()].map((line) => {
    const kind = line.audio ? 'clip' : line.text.includes('{') ? 'slot' : lines.isBareSoundText(line.text) ? 'bareSound' : 'missing';
    return { id: line.id, text: line.text, hash: voicePack.textHash(line.text), kind, ...whereFor(line.id) };
  });
}

const onlyMissing = (all) => all.filter((l) => l.kind === 'missing').map((l) => ({ id: l.id, text: l.text, hash: l.hash, area: l.area, where: l.where }));

/** The lines the device speaks today: [{ id, text, hash, area, where }]. */
export async function missingLines(repo) {
  return onlyMissing(await lineVoices(repo));
}

/** Per lines file: how many lines, and how many of each kind. */
export function countByFile(all) {
  const counts = {};
  for (const l of all) {
    const file = l.id.slice(0, l.id.indexOf('.'));
    const c = (counts[file] ??= { lines: 0, clip: 0, slot: 0, bareSound: 0, missing: 0 });
    c.lines++;
    c[l.kind]++;
  }
  return counts;
}

async function main() {
  const argv = process.argv.slice(2);
  const opt = (name, fallback) => {
    const i = argv.indexOf(name);
    return i < 0 ? fallback : argv[i + 1];
  };
  const repo = resolve(opt('--repo', fileURLToPath(new URL('../..', import.meta.url))));
  const only = opt('--only', null);
  const out = opt('--out', null);
  let all = await lineVoices(repo);
  if (only) all = all.filter((l) => new RegExp(only).test(l.id));
  const counts = countByFile(all);
  for (const [file, c] of Object.entries(counts)) {
    console.log(`${file.padEnd(12)} ${String(c.lines).padStart(4)} lines: ${String(c.clip).padStart(4)} clip, ${String(c.missing).padStart(3)} device speech, ${c.slot} with a slot, ${c.bareSound} bare sounds`);
  }
  const missing = onlyMissing(all);
  console.log(`${missing.length} line(s) are spoken by the device (${new Set(missing.map((l) => l.text)).size} different words)`);
  if (out) writeFileSync(out, `${JSON.stringify({ counts, missing }, null, 1)}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(new URL(import.meta.url))) await main();
