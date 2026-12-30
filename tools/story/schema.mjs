/*
 * The build story's timeline: its schema, and reading, adding to and writing docs/story/timeline.json.
 * Pure Node and zod (no browser, no sharp), so the unit tests and every story tool can use it.
 * See docs/story/README.md.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const STORY_DIR = join(REPO_ROOT, 'docs', 'story');
export const TIMELINE_PATH = join(STORY_DIR, 'timeline.json');
export const SHOTS_DIR = join(STORY_DIR, 'shots');

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const SHA = /^[0-9a-f]{7,40}$/;

/**
 * Where a picture came from:
 * - archive: a screenshot made at the time (docs/media, PR screenshots, review shots)
 * - rebuilt: captured later from an old commit built locally (tools/story/then-and-now.mjs)
 * - capture: captured from a live site at the time (tools/story/capture.mjs)
 * - mockup: a design mockup, not the running game
 * - art: a source painting, model sheet or proof page, not a game screen
 */
export const PICTURE_SOURCES = ['archive', 'rebuilt', 'capture', 'mockup', 'art'];

export const PictureSchema = z.object({
  /** Path relative to docs/story/. */
  src: z.string().regex(/^shots\/[A-Za-z0-9._/-]+\.(jpg|jpeg|png|webp)$/),
  caption: z.string().min(1),
  source: z.enum(PICTURE_SOURCES),
});

export const LinkSchema = z.object({
  label: z.string().min(1),
  url: z.string().url(),
});

export const EraSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  from: z.string().regex(DAY),
  to: z.string().regex(DAY).nullable(),
  summary: z.string().min(1),
  /** main: the app itself; side: a spin-off that left the main line (Ramble Hollow Classic). */
  track: z.enum(['main', 'side']).default('main'),
  /** A picture (a `src` used by some entry) that stands for the era on the story page. */
  cover: z.string().optional(),
  links: z.array(LinkSchema).default([]),
});

export const ENTRY_KINDS = ['milestone', 'archive', 'capture', 'rebuild', 'mockup'];

export const EntrySchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  date: z.string().regex(DAY),
  era: z.string(),
  /**
   * milestone: a change that mattered (from git, PRs and docs/decisions.md)
   * archive: pictures from the time, gathered later
   * capture: a run of the shot list on a live site
   * rebuild: a run of the shot list on an old commit built today
   * mockup: a design mockup
   */
  kind: z.enum(ENTRY_KINDS),
  title: z.string().min(1),
  /** One plain line on what changed. */
  what: z.string().min(1),
  prs: z.array(z.number().int().positive()).default([]),
  commits: z.array(z.string().regex(SHA)).default([]),
  pictures: z.array(PictureSchema).default([]),
  note: z.string().optional(),
  /** For captures and rebuilds: which kind of site the pictures came from, and the build id the app showed. */
  target: z.enum(['production', 'preview', 'local']).optional(),
  build: z.string().optional(),
});

export const TimelineSchema = z
  .object({
    version: z.literal(1),
    project: z.string(),
    repo: z.string(),
    updated: z.string().regex(DAY),
    eras: z.array(EraSchema).min(1),
    entries: z.array(EntrySchema),
  })
  .superRefine((t, ctx) => {
    const eraIds = new Set();
    t.eras.forEach((e, i) => {
      if (eraIds.has(e.id)) ctx.addIssue({ code: 'custom', path: ['eras', i, 'id'], message: `duplicate era "${e.id}"` });
      eraIds.add(e.id);
      if (e.to && e.to < e.from) ctx.addIssue({ code: 'custom', path: ['eras', i, 'to'], message: 'an era cannot end before it starts' });
      if (i > 0 && e.from < t.eras[i - 1].from) ctx.addIssue({ code: 'custom', path: ['eras', i, 'from'], message: 'eras must be in order of their start' });
    });
    const seen = new Set();
    const srcs = new Set();
    t.entries.forEach((e, i) => {
      if (!eraIds.has(e.era)) ctx.addIssue({ code: 'custom', path: ['entries', i, 'era'], message: `unknown era "${e.era}"` });
      if (seen.has(e.id)) ctx.addIssue({ code: 'custom', path: ['entries', i, 'id'], message: `duplicate id "${e.id}"` });
      seen.add(e.id);
      if (i > 0 && e.date < t.entries[i - 1].date) ctx.addIssue({ code: 'custom', path: ['entries', i, 'date'], message: 'entries must be in date order' });
      if (e.kind === 'milestone' && !e.prs.length && !e.commits.length) {
        ctx.addIssue({ code: 'custom', path: ['entries', i], message: 'a milestone names at least one PR or commit' });
      }
      for (const p of e.pictures) srcs.add(p.src);
    });
    t.eras.forEach((e, i) => {
      if (e.cover && !srcs.has(e.cover)) ctx.addIssue({ code: 'custom', path: ['eras', i, 'cover'], message: `cover "${e.cover}" is not a picture of any entry` });
    });
  });

/** Parse and check a timeline object; throws a readable error. */
export function parseTimeline(raw) {
  const r = TimelineSchema.safeParse(raw);
  if (!r.success) {
    const lines = r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`timeline.json is not valid:\n  ${lines.join('\n  ')}`);
  }
  return r.data;
}

export function readTimeline(path = TIMELINE_PATH) {
  return parseTimeline(JSON.parse(readFileSync(path, 'utf8')));
}

/** Entries sorted by date (stable), so the file reads in order. */
export function sortEntries(entries) {
  return entries
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (a.e.date === b.e.date ? a.i - b.i : a.e.date < b.e.date ? -1 : 1))
    .map(({ e }) => e);
}

/** Add an entry (or replace the one with the same id) and return the new, checked timeline. */
export function addEntry(timeline, entry, today = isoDay(new Date())) {
  const entries = timeline.entries.filter((e) => e.id !== entry.id);
  entries.push(entry);
  return parseTimeline({ ...timeline, updated: today, entries: sortEntries(entries) });
}

export function writeTimeline(timeline, path = TIMELINE_PATH) {
  writeFileSync(path, `${JSON.stringify(parseTimeline(timeline), null, 2)}\n`);
}

/** The main-line era a day falls in: the last main era that started on or before it. */
export function eraForDate(timeline, day) {
  const main = timeline.eras.filter((e) => e.track !== 'side');
  let found = main[0]?.id ?? timeline.eras[0].id;
  for (const era of main) if (era.from <= day) found = era.id;
  return found;
}

/** For each era, which kinds of pictures it has (archive, rebuilt, capture, mockup, art), from its entries. */
export function eraPictureKinds(timeline) {
  const out = Object.fromEntries(timeline.eras.map((e) => [e.id, {}]));
  for (const entry of timeline.entries) {
    const kinds = out[entry.era];
    if (!kinds) continue;
    for (const p of entry.pictures) kinds[p.source] = (kinds[p.source] ?? 0) + 1;
  }
  return out;
}

export function isoDay(d) {
  return d.toISOString().slice(0, 10);
}

export function slug(s) {
  return String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** Parse `--name value`, `--name=value` and `--flag` arguments; bare words go to `_`. */
export function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) out[a.slice(2, eq)] = a.slice(eq + 1);
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) out[a.slice(2)] = argv[++i];
      else out[a.slice(2)] = true;
    } else out._.push(a);
  }
  return out;
}
