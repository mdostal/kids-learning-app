/**
 * The Voice Studio's takes and marks, saved in this browser's IndexedDB (never uploaded).
 * Database `kla-voice-studio`: `takes` keyed by `<line id>#<words hash>` (src/core/voiceStudio.ts
 * takeKey), `marks` keyed by line id.
 */
import type { LineMark, TakeRecord } from '../../core/voiceStudio';

export const DB_NAME = 'kla-voice-studio';
const DB_VERSION = 1;
const TAKES = 'takes';
const MARKS = 'marks';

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

export class TakeStore {
  private constructor(private readonly db: IDBDatabase) {}

  /** Opens (and on first use creates) the database. Null where IndexedDB is missing or refused. */
  static async open(factory: IDBFactory | undefined = globalThis.indexedDB): Promise<TakeStore | null> {
    if (!factory) return null;
    try {
      const open = factory.open(DB_NAME, DB_VERSION);
      open.onupgradeneeded = () => {
        const db = open.result;
        if (!db.objectStoreNames.contains(TAKES)) db.createObjectStore(TAKES, { keyPath: 'key' }).createIndex('id', 'id');
        if (!db.objectStoreNames.contains(MARKS)) db.createObjectStore(MARKS, { keyPath: 'id' });
      };
      return new TakeStore(await req(open));
    } catch {
      return null;
    }
  }

  async allTakes(): Promise<TakeRecord[]> {
    return req(this.db.transaction(TAKES).objectStore(TAKES).getAll() as IDBRequest<TakeRecord[]>);
  }

  async allMarks(): Promise<LineMark[]> {
    return req(this.db.transaction(MARKS).objectStore(MARKS).getAll() as IDBRequest<LineMark[]>);
  }

  /** Saves a take, replacing every older take of the same line id (one take per line). */
  async putTake(take: TakeRecord): Promise<void> {
    const tx = this.db.transaction(TAKES, 'readwrite');
    const store = tx.objectStore(TAKES);
    const old = (await req(store.index('id').getAllKeys(take.id))) as string[];
    for (const k of old) if (k !== take.key) store.delete(k);
    store.put(take);
    await done(tx);
  }

  async deleteTake(key: string): Promise<void> {
    const tx = this.db.transaction(TAKES, 'readwrite');
    tx.objectStore(TAKES).delete(key);
    await done(tx);
  }

  async putMark(mark: LineMark): Promise<void> {
    const tx = this.db.transaction(MARKS, 'readwrite');
    if (!mark.verdict && !mark.note?.trim()) tx.objectStore(MARKS).delete(mark.id);
    else tx.objectStore(MARKS).put(mark);
    await done(tx);
  }

  close(): void {
    this.db.close();
  }
}
