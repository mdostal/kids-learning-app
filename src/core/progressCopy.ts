/**
 * A copy of the progress as a small file a grown-up can keep, and bring back on this device or
 * another one (the browser version to the tablet app, say). Nothing here talks to a network: the
 * file goes only where the grown-up puts it. This module is the file's format and its rules; the
 * buttons are in the grown-ups' area (src/parent/parentArea.ts, src/parent/copyFile.ts).
 *
 * What a copy holds: every child's saved progress (`kla.progress`), and the two small records
 * that are joined to it by the child's id, so they must travel with it: the reading path
 * (`kla.phonics`) and the learning trail (`kla.adaptive.v1`). It never holds the grown-up PIN,
 * the lock, the sound or season settings, or the saved pictures (they are in IndexedDB).
 *
 * Bringing a copy back replaces what is on the device, so the file is checked strictly first: a
 * file this build does not understand is refused with a plain message and nothing is changed.
 * `parseProgress` turns junk into a fresh start, which is right when the game loads and wrong
 * here, so the check uses `progressFrom` and also refuses a file that would lose a child.
 */

import { LADDER_KEY } from './activities/letters/phonemeLadder';
import { ADAPTIVE_STORAGE_KEY } from './learningSession';
import { BADGE_NAME, dayOf, parseProgress, PROGRESS_KEY, PROGRESS_VERSION, progressFrom, type ProgressData } from './progress';
import type { KeyValueStore } from './sound';

export const COPY_APP = 'ramble-hollow';
export const COPY_KIND = 'progress';
/** Raise only when an older build could not read the file any more. New optional parts need no raise. */
export const COPY_VERSION = 1;
/**
 * The largest file that is looked at. The browser keeps at most about 5 MB for this game, so a
 * real copy is far smaller (a full save of four children is well under 1 MB).
 */
export const COPY_MAX_BYTES = 8 * 1024 * 1024;

/** The keys a copy carries and a bring-back replaces, together. */
export const COPY_KEYS = [PROGRESS_KEY, LADDER_KEY, ADAPTIVE_STORAGE_KEY] as const;

export interface ProgressCopy {
  app: typeof COPY_APP;
  kind: typeof COPY_KIND;
  version: number;
  /** When the copy was made, as an ISO time on the device clock. */
  savedAt: string;
  /** The `kla.progress` value. */
  progress: ProgressData;
  /** The `kla.phonics` value (reading path), when the device had one. */
  phonics?: Record<string, unknown>;
  /** The `kla.adaptive.v1` value (learning trail), when the device had one. */
  learning?: Record<string, unknown>;
}

/** A device store that can also forget a key (localStorage can). */
export interface CopyStore extends KeyValueStore {
  removeItem(key: string): void;
}

const plain = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function readJson(store: KeyValueStore, key: string): Record<string, unknown> | null {
  try {
    return plain(JSON.parse(store.getItem(key) ?? 'null'));
  } catch {
    return null;
  }
}

/** "ramble-hollow-progress-2026-12-23.json", by the device's own date. */
export function copyFileName(now: Date): string {
  return `${COPY_APP}-${COPY_KIND}-${dayOf(now)}.json`;
}

/**
 * The copy of what this device has now. Only the three keys above are read, so nothing else the
 * device keeps (the grown-up PIN among it) can end up in the file.
 */
export function makeCopy(store: KeyValueStore, now: Date): ProgressCopy {
  let raw: string | null = null;
  try {
    raw = store.getItem(PROGRESS_KEY);
  } catch {
    // A blocked store: the copy is of a fresh start, as the game itself shows.
  }
  // A device that has not saved yet still gives a copy a grown-up can bring back: a fresh start.
  const progress = parseProgress(raw);
  const copy: ProgressCopy = { app: COPY_APP, kind: COPY_KIND, version: COPY_VERSION, savedAt: now.toISOString(), progress };
  const phonics = readJson(store, LADDER_KEY);
  if (phonics) copy.phonics = phonics;
  const learning = readJson(store, ADAPTIVE_STORAGE_KEY);
  if (learning) copy.learning = learning;
  return copy;
}

/** The file's text. */
export function copyText(copy: ProgressCopy): string {
  return `${JSON.stringify(copy)}\n`;
}

export type CopyRefusal = 'empty' | 'too-big' | 'not-json' | 'not-ours' | 'wrong-kind' | 'newer' | 'no-progress';

/** What a grown-up is told when a file is refused. Nothing on the device has changed. */
export const REFUSAL_WORDS: Record<CopyRefusal, string> = {
  empty: 'That file is empty. Nothing was changed.',
  'too-big': 'That file is too big to be a Ramble Hollow copy. Nothing was changed.',
  'not-json': 'That file is not a Ramble Hollow copy. Nothing was changed.',
  'not-ours': 'That file is not a Ramble Hollow copy. Nothing was changed.',
  'wrong-kind': 'That Ramble Hollow file is not a copy of the progress. Nothing was changed.',
  newer: 'That copy was made by a newer version of Ramble Hollow. Update the game on this device, then try again. Nothing was changed.',
  'no-progress': 'That copy is damaged and can’t be read. Nothing was changed.',
};

/** What a copy (or this device) holds, in words a grown-up can check before replacing anything. */
export interface CopySummary {
  children: { name: string; stars: number }[];
  stars: number;
  /** When the copy was made; null when the file's date can't be read. */
  savedAt: Date | null;
}

export function summarize(progress: ProgressData, savedAt: Date | null = null): CopySummary {
  const children = progress.children.map((c) => ({ name: c.name ?? BADGE_NAME[c.badge], stars: c.done.length }));
  return { children, stars: children.reduce((n, c) => n + c.stars, 0), savedAt };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const many = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;

/** "2 children and 37 stars (Fox 30, Mia 7)". */
export function holdsWords(s: CopySummary): string {
  const each = s.children.length > 1 ? ` (${s.children.map((c) => `${c.name} ${c.stars}`).join(', ')})` : '';
  return `${many(s.children.length, 'child', 'children')} and ${many(s.stars, 'star', 'stars')}${each}`;
}

/** "23 December 2026", by the device's own date; "" when the date can't be read. */
export function savedWords(s: CopySummary): string {
  const d = s.savedAt;
  return d ? `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : '';
}

export type CopyCheck = { ok: true; copy: ProgressCopy; summary: CopySummary } | { ok: false; reason: CopyRefusal };

/**
 * Check a file's text before anything is changed. Refused: an empty or oversized file, text that
 * is not JSON, a file that is not ours or not a progress copy, a copy from a newer build, and a
 * copy whose progress this build can't read whole (it would start fresh, or lose a child).
 */
export function checkCopy(text: string): CopyCheck {
  const no = (reason: CopyRefusal): CopyCheck => ({ ok: false, reason });
  if (text.length > COPY_MAX_BYTES) return no('too-big');
  if (!text.trim()) return no('empty');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return no('not-json');
  }
  const o = plain(json);
  if (!o || o.app !== COPY_APP) return no('not-ours');
  if (o.kind !== COPY_KIND) return no('wrong-kind');
  if (typeof o.version !== 'number' || !Number.isInteger(o.version) || o.version < 1) return no('not-ours');
  if (o.version > COPY_VERSION) return no('newer');
  const saved = plain(o.progress);
  if (!saved) return no('no-progress');
  if (typeof saved.v === 'number' && saved.v > PROGRESS_VERSION) return no('newer');
  // A copy is always written at the current progress version; an older or unversioned one is not ours to guess at.
  if (saved.v !== PROGRESS_VERSION || !Array.isArray(saved.children)) return no('no-progress');
  const progress = progressFrom(saved);
  // Every child in the file must come through: a copy that would quietly lose one is refused.
  if (!progress || progress.children.length !== saved.children.length) return no('no-progress');
  const when = typeof o.savedAt === 'string' ? new Date(o.savedAt) : null;
  const savedAt = when && !Number.isNaN(when.getTime()) ? when : null;
  const copy: ProgressCopy = { app: COPY_APP, kind: COPY_KIND, version: o.version, savedAt: savedAt ? savedAt.toISOString() : '', progress };
  // The two side records have forgiving readers of their own (parseLadders, LearningSessionStore): only their shape is checked here.
  const phonics = plain(o.phonics);
  if (phonics) copy.phonics = phonics;
  const learning = plain(o.learning);
  if (learning) copy.learning = learning;
  return { ok: true, copy, summary: summarize(progress, savedAt) };
}

/** What the device held before a bring-back, key by key (null: the key was not there). */
export type Replaced = Record<(typeof COPY_KEYS)[number], string | null>;

function put(store: CopyStore, key: string, value: string | null): void {
  if (value === null) store.removeItem(key);
  else store.setItem(key, value);
}

/**
 * Replace what the device holds with a checked copy. Returns what was there, for Undo. A side
 * record the copy does not have is removed, so one child's reading path never ends up under
 * another child's id. Throws when the device's store refuses the write (full or blocked).
 */
export function applyCopy(store: CopyStore, copy: ProgressCopy): Replaced {
  const before = {} as Replaced;
  for (const key of COPY_KEYS) before[key] = store.getItem(key);
  try {
    put(store, PROGRESS_KEY, JSON.stringify(copy.progress));
    put(store, LADDER_KEY, copy.phonics ? JSON.stringify(copy.phonics) : null);
    put(store, ADAPTIVE_STORAGE_KEY, copy.learning ? JSON.stringify(copy.learning) : null);
  } catch (err) {
    // Half a bring-back is worse than none: put back what was there.
    undoCopy(store, before);
    throw err;
  }
  return before;
}

/**
 * Put back what the device held before a bring-back. The side records go back first and the
 * progress last, the reverse of how a bring-back writes them: a store near its limit then has room
 * for the old progress again, and a child's progress is never left beside another copy's records.
 */
export function undoCopy(store: CopyStore, before: Replaced): void {
  for (const key of [...COPY_KEYS].reverse()) {
    try {
      put(store, key, before[key]);
    } catch {
      // A store that refuses now refused before too; the other keys are still put back.
    }
  }
}
