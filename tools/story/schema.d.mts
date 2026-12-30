/** Types for tools/story/schema.mjs (used by tests/unit/story.test.ts). */
export interface StoryPicture {
  src: string;
  caption: string;
  source: 'archive' | 'rebuilt' | 'capture' | 'mockup' | 'art';
}
export interface StoryEra {
  id: string;
  title: string;
  from: string;
  to: string | null;
  summary: string;
  track: 'main' | 'side';
  cover?: string;
  links: { label: string; url: string }[];
}
export interface StoryEntry {
  id: string;
  date: string;
  era: string;
  kind: 'milestone' | 'archive' | 'capture' | 'rebuild' | 'mockup';
  title: string;
  what: string;
  prs: number[];
  commits: string[];
  pictures: StoryPicture[];
  note?: string;
  target?: 'production' | 'preview' | 'local';
  build?: string;
}
export interface Timeline {
  version: 1;
  project: string;
  repo: string;
  updated: string;
  eras: StoryEra[];
  entries: StoryEntry[];
}

export const REPO_ROOT: string;
export const STORY_DIR: string;
export const TIMELINE_PATH: string;
export const SHOTS_DIR: string;
export const PICTURE_SOURCES: string[];
export const ENTRY_KINDS: string[];
export function parseTimeline(raw: unknown): Timeline;
export function readTimeline(path?: string): Timeline;
export function sortEntries<T extends { date: string }>(entries: T[]): T[];
export function addEntry(timeline: Timeline, entry: unknown, today?: string): Timeline;
export function writeTimeline(timeline: Timeline, path?: string): void;
export function eraForDate(timeline: Timeline, day: string): string;
export function eraPictureKinds(timeline: Timeline): Record<string, Record<string, number>>;
export function isoDay(d: Date): string;
export function slug(s: string): string;
export function parseArgs(argv: string[]): Record<string, string | boolean | string[]> & { _: string[] };
