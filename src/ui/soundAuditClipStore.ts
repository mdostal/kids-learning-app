/**
 * The Sound Audit's recorded phoneme clips, saved in this browser's IndexedDB the moment each
 * recording stops (never uploaded). Before this, clips lived only in the open page and a reload
 * lost them. Database `kla-sound-audit`, store `clips` keyed by the phoneme row id (one clip per row).
 */

export const CLIP_DB_NAME = 'kla-sound-audit';
const CLIP_DB_VERSION = 1;
const CLIPS = 'clips';

export interface StoredClip {
  readonly id: string;
  readonly blob: Blob;
  readonly mime: string;
  readonly ext: string;
  readonly durationMs: number;
  readonly recordedAt: string;
}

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

export class ClipStore {
  private constructor(private readonly db: IDBDatabase) {}

  /** Opens (and on first use creates) the database. Null where IndexedDB is missing or refused. */
  static async open(factory: IDBFactory | undefined = globalThis.indexedDB): Promise<ClipStore | null> {
    if (!factory) return null;
    try {
      const open = factory.open(CLIP_DB_NAME, CLIP_DB_VERSION);
      open.onupgradeneeded = () => {
        const db = open.result;
        if (!db.objectStoreNames.contains(CLIPS)) db.createObjectStore(CLIPS, { keyPath: 'id' });
      };
      return new ClipStore(await req(open));
    } catch {
      return null;
    }
  }

  async all(): Promise<StoredClip[]> {
    return req(this.db.transaction(CLIPS).objectStore(CLIPS).getAll() as IDBRequest<StoredClip[]>);
  }

  /** Saves a clip, replacing the row's older clip. */
  async put(clip: StoredClip): Promise<void> {
    const tx = this.db.transaction(CLIPS, 'readwrite');
    tx.objectStore(CLIPS).put({ id: clip.id, blob: clip.blob, mime: clip.mime, ext: clip.ext, durationMs: clip.durationMs, recordedAt: clip.recordedAt });
    await done(tx);
  }

  async delete(id: string): Promise<void> {
    const tx = this.db.transaction(CLIPS, 'readwrite');
    tx.objectStore(CLIPS).delete(id);
    await done(tx);
  }

  close(): void {
    this.db.close();
  }
}

/** Asks the browser to keep this site's storage (so it is not cleared when the disk is low). */
export async function askToKeepStorage(): Promise<boolean> {
  try {
    const s = globalThis.navigator?.storage;
    if (!s?.persist) return false;
    if (await s.persisted?.()) return true;
    return await s.persist();
  } catch {
    return false;
  }
}
