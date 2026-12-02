/**
 * My pictures (plan sections 1 and 3): decorated scenes saved on this device
 * only, in IndexedDB. Nothing ever leaves the device. A picture is the list
 * of pieces and a few scene settings (which background, which menorah), so
 * it reopens exactly as it was; no image file is stored.
 *
 * At most MAX_PICTURES per child. When the shelf is full the child is told
 * that a grown-up can make room, and the grown-up area lists the pictures
 * with a remove button each. The app never deletes a picture by itself.
 */

import type { Piece } from './activities/maker/board';

/** One free-draw mark: a brush stroke (points as a flat x, y list) or a stamp. */
export interface PaintMark {
  kind: 'stroke' | 'stamp';
  /** Brush (crayon, marker, glitter, eraser) or stamp name. */
  tool: string;
  color: string;
  /** Stroke width at each point (a pen's pressure can change it), or the stamp size. */
  widths: number[];
  points: number[];
}

/** A coloring page's fills, or a drawing's marks (Cloud Meadow, PANT-1550). */
export interface Painting {
  page?: string;
  fills?: Record<string, string>;
  marks?: PaintMark[];
}

export const MAX_PICTURES = 30;
/** One child per device until child profiles arrive (plan section 3, K4). */
export const CHILD = 'child-1';

export interface SavedPicture {
  id: string;
  child: string;
  /** "world/activity", e.g. "christmas/trim-the-tree". */
  activity: string;
  /** Scene settings the view needs to redraw it (background, menorah look, night). */
  scene: Record<string, string | number>;
  pieces: Piece[];
  /** A coloring page or a drawing (pictures from the paint engine). */
  paint?: Painting;
  /** Milliseconds since 1970 (for the order; never shown with a time). */
  createdAt: number;
}

export type SaveResult = { ok: true; picture: SavedPicture } | { ok: false; reason: 'full' };

/** Where pictures are kept. IndexedDB in the app, memory in tests (and when IndexedDB is missing). */
export interface PictureBackend {
  all(): Promise<unknown[]>;
  put(p: SavedPicture): Promise<void>;
  delete(id: string): Promise<void>;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function validPiece(v: unknown): v is Piece {
  const p = v as Piece;
  return !!p && isNum(p.uid) && typeof p.kind === 'string' && isNum(p.x) && isNum(p.y) && isNum(p.scale) && isNum(p.angle);
}

function validMark(v: unknown): v is PaintMark {
  const m = v as PaintMark;
  return (
    !!m &&
    (m.kind === 'stroke' || m.kind === 'stamp') &&
    typeof m.tool === 'string' &&
    typeof m.color === 'string' &&
    Array.isArray(m.points) &&
    m.points.length >= 2 &&
    m.points.length % 2 === 0 &&
    m.points.every(isNum) &&
    Array.isArray(m.widths) &&
    m.widths.length >= 1 &&
    m.widths.every(isNum)
  );
}

function validPaint(v: unknown): v is Painting {
  const p = v as Painting;
  if (!p || typeof p !== 'object') return false;
  if (p.page !== undefined && typeof p.page !== 'string') return false;
  if (p.fills !== undefined && (typeof p.fills !== 'object' || !p.fills || !Object.values(p.fills).every((c) => typeof c === 'string'))) return false;
  return p.marks === undefined || (Array.isArray(p.marks) && p.marks.every(validMark));
}

/** Bad records (an old version, a broken write) are skipped, never shown half-drawn. */
export function validPicture(v: unknown): v is SavedPicture {
  const p = v as SavedPicture;
  return (
    !!p &&
    typeof p.id === 'string' &&
    typeof p.child === 'string' &&
    typeof p.activity === 'string' &&
    isNum(p.createdAt) &&
    !!p.scene &&
    typeof p.scene === 'object' &&
    Object.values(p.scene).every((s) => typeof s === 'string' || isNum(s)) &&
    Array.isArray(p.pieces) &&
    p.pieces.every(validPiece) &&
    (p.paint === undefined || validPaint(p.paint))
  );
}

export class Pictures {
  private seq = 0;

  constructor(
    private readonly backend: PictureBackend,
    private readonly now: () => number = Date.now,
    readonly child = CHILD,
  ) {}

  /** This child's pictures, newest first; `activity` narrows to one activity. */
  async list(activity?: string): Promise<SavedPicture[]> {
    let raw: unknown[];
    try {
      raw = await this.backend.all();
    } catch {
      return [];
    }
    return raw
      .filter(validPicture)
      .filter((p) => p.child === this.child && (!activity || p.activity === activity))
      .sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1));
  }

  async count(): Promise<number> {
    return (await this.list()).length;
  }

  async isFull(): Promise<boolean> {
    return (await this.count()) >= MAX_PICTURES;
  }

  /** Save a scene. A full shelf saves nothing (a grown-up chooses what to remove). */
  async save(activity: string, scene: Record<string, string | number>, pieces: readonly Piece[], paint?: Painting): Promise<SaveResult> {
    if (await this.isFull()) return { ok: false, reason: 'full' };
    const createdAt = this.now();
    const picture: SavedPicture = {
      id: `${this.child}-${createdAt.toString(36)}-${(this.seq++).toString(36)}`,
      child: this.child,
      activity,
      scene: { ...scene },
      pieces: pieces.map((p) => ({ ...p })),
      ...(paint ? { paint: structuredClone(paint) } : {}),
      createdAt,
    };
    await this.backend.put(picture);
    return { ok: true, picture };
  }

  async remove(id: string): Promise<void> {
    await this.backend.delete(id);
  }
}

export function memoryBackend(): PictureBackend {
  const rows = new Map<string, SavedPicture>();
  return {
    all: async () => [...rows.values()].map((p) => structuredClone(p)),
    put: async (p) => {
      rows.set(p.id, structuredClone(p));
    },
    delete: async (id) => {
      rows.delete(id);
    },
  };
}

const DB = 'kla-pictures';
const STORE = 'pictures';

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** IndexedDB on this device. Returns null when the browser has none (then pictures live in memory for the visit). */
export function indexedDbBackend(factory: IDBFactory | undefined = globalThis.indexedDB): PictureBackend | null {
  if (!factory) return null;
  let opened: Promise<IDBDatabase> | null = null;
  const db = (): Promise<IDBDatabase> => {
    opened ??= new Promise((resolve, reject) => {
      const r = factory.open(DB, 1);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id' });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    return opened;
  };
  const store = async (mode: IDBTransactionMode) => (await db()).transaction(STORE, mode).objectStore(STORE);
  return {
    all: async () => request((await store('readonly')).getAll()),
    put: async (p) => {
      await request((await store('readwrite')).put(p));
    },
    delete: async (id) => {
      await request((await store('readwrite')).delete(id));
    },
  };
}

/** The device's picture shelf: IndexedDB when there is one, otherwise memory. */
export function devicePictures(): Pictures {
  return new Pictures(indexedDbBackend() ?? memoryBackend());
}
