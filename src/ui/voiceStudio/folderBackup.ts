/**
 * "Back up to a folder" (Chrome and Edge: the File System Access API). He picks a folder once; from
 * then on every take he saves is also written there, as `<voice set>/<words hash>.wav` with that
 * set's manifest.json: the same files as "Export takes", so the folder imports like an unzipped
 * export (tools/voice/import-takes.mjs). The folder handle is kept in IndexedDB
 * `kla-voice-studio-backup` so the next visit only needs one click to allow it again.
 * Nothing is sent anywhere: the files go to a folder on this computer.
 */

type Mode = { mode: 'readwrite' };
interface PermissionedDir extends FileSystemDirectoryHandle {
  queryPermission?(d: Mode): Promise<PermissionState>;
  requestPermission?(d: Mode): Promise<PermissionState>;
}
type DirPicker = (opts?: { id?: string; mode?: 'readwrite'; startIn?: string }) => Promise<FileSystemDirectoryHandle>;

const DB = 'kla-voice-studio-backup';
const STORE = 'handles';
const KEY = 'folder';
const RW: Mode = { mode: 'readwrite' };

/** Chrome / Edge on a computer: there is a folder picker. */
export const folderBackupSupported = (w: unknown = globalThis): boolean => typeof (w as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('IndexedDB request failed'));
  });
}

async function handles(): Promise<IDBDatabase | null> {
  try {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains(STORE)) open.result.createObjectStore(STORE);
    };
    return await req(open);
  } catch {
    return null;
  }
}

export class FolderBackup {
  private constructor(private readonly dir: PermissionedDir) {}

  get name(): string {
    return this.dir.name;
  }

  /** The folder picked on an earlier visit, if any (it may need `allow()` again). */
  static async load(): Promise<FolderBackup | null> {
    if (!folderBackupSupported()) return null;
    const db = await handles();
    if (!db) return null;
    try {
      const h = (await req(db.transaction(STORE).objectStore(STORE).get(KEY))) as PermissionedDir | undefined;
      return h ? new FolderBackup(h) : null;
    } catch {
      return null;
    } finally {
      db.close();
    }
  }

  /** Asks for a folder (needs a click). Null if he cancels. */
  static async pick(): Promise<FolderBackup | null> {
    const picker = (globalThis as unknown as { showDirectoryPicker?: DirPicker }).showDirectoryPicker;
    if (!picker) return null;
    let dir: FileSystemDirectoryHandle;
    try {
      dir = await picker({ id: 'kla-voice-takes', mode: 'readwrite', startIn: 'documents' });
    } catch {
      return null;
    }
    const db = await handles();
    if (db) {
      try {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(dir, KEY);
        await new Promise<void>((resolve) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        });
      } finally {
        db.close();
      }
    }
    return new FolderBackup(dir as PermissionedDir);
  }

  /** Forgets the folder (the files in it stay). */
  static async forget(): Promise<void> {
    const db = await handles();
    if (!db) return;
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(KEY);
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  }

  /** Writing is allowed now (no click needed). */
  async allowed(): Promise<boolean> {
    try {
      return (await this.dir.queryPermission?.(RW)) === 'granted';
    } catch {
      return false;
    }
  }

  /** Asks to write again (needs a click; the browser forgets between visits). */
  async allow(): Promise<boolean> {
    try {
      if (await this.allowed()) return true;
      return (await this.dir.requestPermission?.(RW)) === 'granted';
    } catch {
      return false;
    }
  }

  /** Writes files into the voice set's folder. Throws if the folder cannot be written. */
  async write(voice: string, files: readonly { name: string; data: Blob | string }[]): Promise<void> {
    const sub = await this.dir.getDirectoryHandle(voice, { create: true });
    for (const f of files) {
      const fh = await sub.getFileHandle(f.name, { create: true });
      const w = await fh.createWritable();
      try {
        await w.write(f.data);
      } finally {
        await w.close();
      }
    }
  }
}
