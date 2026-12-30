#!/usr/bin/env node
/*
 * Add pictures that already exist (screenshots from the time, mockups, review shots) to the build
 * story: each file is saved as a story JPG (about 1280 wide, at most 250 KB) and listed on a
 * timeline entry, which is created if it does not exist yet.
 *
 *   npm run story:add -- --entry <id> --date YYYY-MM-DD --source archive|mockup|art|capture|rebuilt
 *        [--era <era-id>] [--kind archive|mockup|milestone] [--title <text>] [--what <text>]
 *        [--folder <shots sub-folder>] <file>[=<caption>] ...
 *
 * A file can carry its caption after `=`; without one the file name is used. Pictures already on
 * the entry with the same name are replaced. Keep the story small: pick the few pictures that show
 * the change, not every screenshot.
 */
import { existsSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { writePage } from './page.mjs';
import { addEntry, eraForDate, isoDay, parseArgs, readTimeline, saveStoryJpg, SHOTS_DIR, slug, writeTimeline } from './lib.mjs';

const args = parseArgs(process.argv.slice(2));
if (!args.entry || !args.date || !args._.length) {
  console.error('usage: npm run story:add -- --entry <id> --date YYYY-MM-DD --source archive <file>[=<caption>] ...');
  process.exit(2);
}
const source = typeof args.source === 'string' ? args.source : 'archive';
const timeline = readTimeline();
const existing = timeline.entries.find((e) => e.id === args.entry);
const date = String(args.date);
const folder = typeof args.folder === 'string' ? args.folder : `${date}-${slug(String(args.entry).replace(/^(archive|mockup)-/, '').replace(/^\d{4}-\d{2}-\d{2}-/, ''))}`;

const missing = args._.map((a) => (a.indexOf('=') > 0 ? a.slice(0, a.indexOf('=')) : a)).filter((f) => !existsSync(f));
if (missing.length) {
  console.error(`missing: ${missing.join(', ')}; nothing was added`);
  process.exit(1);
}

const pictures = [...(existing?.pictures ?? [])];
for (const arg of args._) {
  const eq = arg.indexOf('=');
  const file = eq > 0 ? arg.slice(0, eq) : arg;
  const caption = eq > 0 ? arg.slice(eq + 1) : basename(file, extname(file)).replace(/[-_]+/g, ' ');
  const name = `${slug(basename(file, extname(file)))}.jpg`;
  const bytes = await saveStoryJpg(file, join(SHOTS_DIR, folder, name));
  const src = `shots/${folder}/${name}`;
  const at = pictures.findIndex((p) => p.src === src);
  const pic = { src, caption, source };
  if (at >= 0) pictures[at] = pic;
  else pictures.push(pic);
  console.log(`  ${src} (${Math.round(bytes / 1024)} KB)`);
}

const entry = {
  ...(existing ?? {
    id: String(args.entry),
    date,
    era: typeof args.era === 'string' ? args.era : eraForDate(timeline, date),
    kind: typeof args.kind === 'string' ? args.kind : source === 'mockup' ? 'mockup' : 'archive',
    title: typeof args.title === 'string' ? args.title : String(args.entry),
    what: typeof args.what === 'string' ? args.what : 'Pictures from the time.',
    prs: [],
    commits: [],
  }),
  pictures,
};
writeTimeline(addEntry(timeline, entry, isoDay(new Date())));
writePage();
console.log(`${existing ? 'updated' : 'added'} ${entry.id}: ${pictures.length} pictures`);
