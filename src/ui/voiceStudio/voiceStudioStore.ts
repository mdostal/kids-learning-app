/**
 * The Voice Studio's takes and marks, saved in this browser's IndexedDB (never uploaded).
 * Database `kla-voice-studio`: `takes` keyed by src/core/voiceStudio.ts takeKey (the voice set, the
 * line id and the words hash), `voiceMarks` keyed by markKey (the voice set and the line id).
 *
 * Version 1 (before voice sets) kept takes keyed `<line id>#<words hash>` with no voice, and marks by
 * line id alone in `marks`. Version 2 reads both as the founder's: founder take keys are still
 * `<line id>#<words hash>` (takeKey), and the v1 marks are copied into `voiceMarks`. Nothing from
 * version 1 is ever deleted: the old `marks` store stays as it was, as a backup.
 *
 * Opening never fails quietly: `openTakeStore` says why it could not open (another tab holds the old
 * version open, a newer version is on this device, the upgrade threw…) and `rescueTakes` reads the
 * data at whatever version it is, so the page can offer an export instead of an empty studio.
 */
import { FOUNDER_VOICE, markKey, voiceOf, type LineMark, type TakeRecord } from '../../core/voiceStudio';

export const DB_NAME = 'kla-voice-studio';
export const DB_VERSION = 2;
const TAKES = 'takes';
const OLD_MARKS = 'marks';
const MARKS = 'voiceMarks';

type StoredMark = LineMark & { key: string };

/**
 * Every write is flushed to disk before it counts as saved (the save bar says so only then): a take is
 * in the browser profile's IndexedDB files the moment recording stops, readable even without an export.
 */
const STRICT: IDBTransactionOptions = { durability: 'strict' };

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('IndexedDB request failed'));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

/** Why the store did not open: no IndexedDB here at all, or it is there and opening it failed. */
export type OpenResult = { store: TakeStore; error: null } | { store: null; error: null; missing: true } | { store: null; error: Error; missing: false };

export interface OpenOptions {
  /** Another tab holds an older version open: the open waits until it closes (say so meanwhile). */
  onBlocked?: () => void;
}

/** The v1 → v2 upgrade, inside the versionchange transaction. Throws abort the upgrade (and the open). */
function upgrade(db: IDBDatabase, tx: IDBTransaction): void {
  if (!db.objectStoreNames.contains(TAKES)) db.createObjectStore(TAKES, { keyPath: 'key' }).createIndex('id', 'id');
  if (db.objectStoreNames.contains(MARKS)) return;
  const marks = db.createObjectStore(MARKS, { keyPath: 'key' });
  // Marks from version 1 were the founder's (there was one voice). Copied, never moved.
  if (!db.objectStoreNames.contains(OLD_MARKS)) return;
  const cursor = tx.objectStore(OLD_MARKS).openCursor();
  cursor.onsuccess = () => {
    const c = cursor.result;
    if (!c) return;
    const m = c.value as LineMark;
    if (typeof m?.id === 'string') marks.put({ ...m, voice: FOUNDER_VOICE, key: markKey(m.id, FOUNDER_VOICE) } satisfies StoredMark);
    c.continue();
  };
}

/** Opens (and on first use creates, or upgrades from version 1) the database, and says why when it cannot. */
export async function openTakeStore(factory: IDBFactory | undefined = globalThis.indexedDB, opts: OpenOptions = {}): Promise<OpenResult> {
  if (!factory) return { store: null, error: null, missing: true };
  try {
    const open = factory.open(DB_NAME, DB_VERSION);
    open.onupgradeneeded = () => upgrade(open.result, open.transaction!);
    open.onblocked = () => opts.onBlocked?.();
    const db = await req(open);
    // A later version in another tab: let it upgrade instead of blocking it.
    db.onversionchange = () => db.close();
    return { store: new TakeStore(db), error: null };
  } catch (err) {
    return { store: null, error: err instanceof Error ? err : new Error(String(err)), missing: false };
  }
}

/** Everything saved, read at whatever version the database is (no upgrade): for an export when it will not open. */
export interface Rescued {
  readonly version: number;
  readonly takes: TakeRecord[];
  readonly marks: LineMark[];
}

export async function rescueTakes(factory: IDBFactory | undefined = globalThis.indexedDB): Promise<Rescued | null> {
  if (!factory) return null;
  let db: IDBDatabase;
  try {
    const open = factory.open(DB_NAME);
    // No database at all: do not make one.
    open.onupgradeneeded = () => open.transaction?.abort();
    db = await req(open);
  } catch {
    return null;
  }
  try {
    const names = [...db.objectStoreNames];
    const all = async <T>(name: string): Promise<T[]> => (names.includes(name) ? ((await req(db.transaction(name).objectStore(name).getAll())) as T[]) : []);
    const takes = (await all<TakeRecord>(TAKES)).filter((t) => t && typeof t.id === 'string' && t.blob instanceof Blob);
    // Version 2 marks first; version 1 marks fill in the founder's lines the copy missed.
    const marks: LineMark[] = (await all<StoredMark>(MARKS)).map((m) => ({ id: m.id, voice: voiceOf(m), verdict: m.verdict, note: m.note, direction: m.direction, updatedAt: m.updatedAt }));
    const have = new Set(marks.map((m) => markKey(m.id, voiceOf(m))));
    for (const m of await all<LineMark>(OLD_MARKS)) if (typeof m?.id === 'string' && !have.has(markKey(m.id, FOUNDER_VOICE))) marks.push({ ...m, voice: FOUNDER_VOICE });
    return { version: db.version, takes, marks };
  } finally {
    db.close();
  }
}

export class TakeStore {
  constructor(private readonly db: IDBDatabase) {}

  /** Opens the database; null where IndexedDB is missing or the open failed (the game: it just has no takes). */
  static async open(factory: IDBFactory | undefined = globalThis.indexedDB): Promise<TakeStore | null> {
    return (await openTakeStore(factory)).store;
  }

  async allTakes(): Promise<TakeRecord[]> {
    return req(this.db.transaction(TAKES).objectStore(TAKES).getAll() as IDBRequest<TakeRecord[]>);
  }

  /** How many takes are saved (counted in the database, without reading them). */
  async countTakes(): Promise<number> {
    return req(this.db.transaction(TAKES).objectStore(TAKES).count());
  }

  /** Every mark of every voice set (each with its `voice`). */
  async allMarks(): Promise<LineMark[]> {
    const all = await req(this.db.transaction(MARKS).objectStore(MARKS).getAll() as IDBRequest<StoredMark[]>);
    return all.map((m) => ({ id: m.id, voice: voiceOf(m), verdict: m.verdict, note: m.note, direction: m.direction, updatedAt: m.updatedAt }));
  }

  /** Saves a take, replacing every older take of the same line id in the same voice set (one take per line per voice). */
  async putTake(take: TakeRecord): Promise<void> {
    const tx = this.db.transaction(TAKES, 'readwrite', STRICT);
    const store = tx.objectStore(TAKES);
    const old = (await req(store.index('id').getAll(take.id))) as TakeRecord[];
    for (const t of old) if (t.key !== take.key && voiceOf(t) === voiceOf(take)) store.delete(t.key);
    store.put(take);
    await done(tx);
  }

  /** Saves several takes in one transaction (each replacing its line's older take in its voice set). */
  async putTakes(takes: readonly TakeRecord[]): Promise<void> {
    if (!takes.length) return;
    const tx = this.db.transaction(TAKES, 'readwrite', STRICT);
    const store = tx.objectStore(TAKES);
    for (const take of takes) {
      const old = (await req(store.index('id').getAll(take.id))) as TakeRecord[];
      for (const t of old) if (t.key !== take.key && voiceOf(t) === voiceOf(take)) store.delete(t.key);
      store.put(take);
    }
    await done(tx);
  }

  async deleteTake(key: string): Promise<void> {
    const tx = this.db.transaction(TAKES, 'readwrite', STRICT);
    tx.objectStore(TAKES).delete(key);
    await done(tx);
  }

  async putMark(mark: LineMark): Promise<void> {
    const tx = this.db.transaction(MARKS, 'readwrite', STRICT);
    const key = markKey(mark.id, voiceOf(mark));
    if (!mark.verdict && !mark.note?.trim() && !mark.direction?.trim()) tx.objectStore(MARKS).delete(key);
    else tx.objectStore(MARKS).put({ ...mark, voice: voiceOf(mark), key } satisfies StoredMark);
    await done(tx);
  }

  close(): void {
    this.db.close();
  }
}

// ── The Sound Audit's clips (read only) ─────────────────────────────────────

/** src/ui/soundAuditClipStore.ts: database `kla-sound-audit`, store `clips`, keyed by the phoneme row id. */
export const SOUND_AUDIT_DB = 'kla-sound-audit';
const SOUND_AUDIT_CLIPS = 'clips';

export interface SoundAuditClip {
  readonly id: string;
  readonly blob: Blob;
  readonly mime: string;
  readonly ext: string;
  readonly durationMs: number;
  readonly recordedAt: string;
}

/**
 * The phoneme clips recorded in the Sound Audit (?soundAudit=1), read without changing anything: if
 * that database is not there, it is not made (the Sound Audit makes it at its own version).
 */
export async function readSoundAuditClips(factory: IDBFactory | undefined = globalThis.indexedDB): Promise<SoundAuditClip[]> {
  if (!factory) return [];
  let db: IDBDatabase;
  try {
    const open = factory.open(SOUND_AUDIT_DB);
    open.onupgradeneeded = () => open.transaction?.abort();
    db = await req(open);
  } catch {
    return [];
  }
  try {
    if (!db.objectStoreNames.contains(SOUND_AUDIT_CLIPS)) return [];
    const all = (await req(db.transaction(SOUND_AUDIT_CLIPS).objectStore(SOUND_AUDIT_CLIPS).getAll())) as SoundAuditClip[];
    return all.filter((c) => c && typeof c.id === 'string' && c.blob instanceof Blob && c.blob.size > 0);
  } catch {
    return [];
  } finally {
    db.close();
  }
}
