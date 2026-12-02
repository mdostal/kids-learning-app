/**
 * The child's progress, kept on this device only (README kids-safety: no
 * accounts, no network, no analytics). One JSON value in localStorage:
 * which activities are done (each gives a star and its sticker), what is on
 * the "My finds" shelf, and the Easy/Hard mode the grown-up picked. Bad or missing data loads as a fresh
 * start, never as an error screen.
 */

import type { KeyValueStore } from './sound';
import { isFindId } from './finds';

export const PROGRESS_KEY = 'kla.progress';
export const PROGRESS_VERSION = 1;

export type Mode = 'easy' | 'hard';
export const MODES: readonly Mode[] = ['easy', 'hard'];

export interface ProgressData {
  v: typeof PROGRESS_VERSION;
  mode: Mode;
  /** Finished activities as "<worldId>/<activityId>", in the order they were finished. */
  done: string[];
  /** Kinds of things collected for the "My finds" shelf (ids from SHELF in finds.ts), in the order found. */
  finds: string[];
}

export function freshProgress(): ProgressData {
  return { v: PROGRESS_VERSION, mode: 'easy', done: [], finds: [] };
}

export function activityKey(worldId: string, activityId: string): string {
  return `${worldId}/${activityId}`;
}

const KEY_RE = /^[a-z0-9-]+\/[a-z0-9-]+$/;

/** Turn whatever was stored into valid progress, keeping every part that still makes sense. */
export function parseProgress(raw: string | null): ProgressData {
  const fresh = freshProgress();
  if (!raw) return fresh;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fresh;
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return fresh;
  const o = json as Record<string, unknown>;
  if (o.v !== PROGRESS_VERSION) return fresh;
  const mode = MODES.includes(o.mode as Mode) ? (o.mode as Mode) : fresh.mode;
  const done = Array.isArray(o.done) ? o.done.filter((k): k is string => typeof k === 'string' && KEY_RE.test(k)) : [];
  // Saves from before the shelf have no finds yet; unknown ids are dropped.
  const finds = Array.isArray(o.finds) ? o.finds.filter((k): k is string => typeof k === 'string' && isFindId(k)) : [];
  return {
    v: PROGRESS_VERSION,
    mode,
    done: [...new Set(done)],
    finds: [...new Set(finds)],
  };
}

export type ProgressListener = (p: Progress) => void;

export class Progress {
  private data: ProgressData;
  private listeners = new Set<ProgressListener>();

  constructor(private readonly store: KeyValueStore | null) {
    this.data = this.load();
  }

  /** Read from the device (also used after another tab or a reset changed it). */
  load(): ProgressData {
    let raw: string | null;
    try {
      raw = this.store?.getItem(PROGRESS_KEY) ?? null;
    } catch {
      raw = null;
    }
    this.data = parseProgress(raw);
    return this.snapshot();
  }

  snapshot(): ProgressData {
    return {
      ...this.data,
      done: [...this.data.done],
      finds: [...this.data.finds],
    };
  }

  get mode(): Mode {
    return this.data.mode;
  }

  setMode(mode: Mode): void {
    if (!MODES.includes(mode) || mode === this.data.mode) return;
    this.data.mode = mode;
    this.changed();
  }

  isDone(worldId: string, activityId: string): boolean {
    return this.data.done.includes(activityKey(worldId, activityId));
  }

  /** Finish an activity: a star and its sticker. Returns true only the first time. */
  complete(worldId: string, activityId: string): boolean {
    const key = activityKey(worldId, activityId);
    if (!KEY_RE.test(key)) throw new Error(`Bad activity key "${key}"`);
    if (this.data.done.includes(key)) return false;
    this.data.done.push(key);
    this.changed();
    return true;
  }

  /** Stars earned in one world. */
  starsIn(worldId: string): number {
    return this.data.done.filter((k) => k.startsWith(`${worldId}/`)).length;
  }

  get totalStars(): number {
    return this.data.done.length;
  }

  hasFind(id: string): boolean {
    return this.data.finds.includes(id);
  }

  /** Put a kind of find on the shelf. Returns true only the first time; unknown ids are ignored. */
  addFind(id: string): boolean {
    if (!isFindId(id) || this.data.finds.includes(id)) return false;
    this.data.finds.push(id);
    this.changed();
    return true;
  }

  /** How many kinds of things are on the shelf. */
  get findCount(): number {
    return this.data.finds.length;
  }

  /** Forget stars, stickers and finds (the grown-up's "reset progress"). Mode and sound stay as they are. */
  reset(): void {
    if (this.data.done.length === 0 && this.data.finds.length === 0) return;
    this.data.done = [];
    this.data.finds = [];
    this.changed();
  }

  onChange(fn: ProgressListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private changed(): void {
    try {
      this.store?.setItem(PROGRESS_KEY, JSON.stringify(this.data));
    } catch {
      // Storage full or blocked (private mode): keep playing with progress in memory.
    }
    this.listeners.forEach((fn) => fn(this));
  }
}
