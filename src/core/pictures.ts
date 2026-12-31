/**
 * My pictures (plan sections 1 and 3): decorated scenes saved on this device
 * only, in IndexedDB. Nothing ever leaves the device. A picture is the list
 * of pieces and a few scene settings (which background, which menorah), so
 * it reopens exactly as it was; no image file is stored.
 *
 * At most MAX_PICTURES per child. When the shelf is full the child is told
 * that a grown-up can make room, and the grown-up area lists the pictures
 * with a remove button each. The app never deletes a picture by itself.
 *
 * Beside the shelf, each child has one slot for the last free drawing: it hangs
 * on the easel in the orchard (ow-11), also when the shelf had no room for it.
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

/** The game whose pictures hang on the easel. */
export const EASEL_ACTIVITY = 'calm/free-draw';
/** A slot's key in the store. An older build skips such a row: it is not a picture of the shelf. */
const SLOT = 'last-drawing:';

/** A child's last free drawing, a row of its own in the same store. */
interface SlotRow {
  id: string;
  /** The child it hangs for (a child's id, `Progress`). */
  owner: string;
  /** The picture's own id: the shelf's when it is there too. */
  picture: string;
  marks: PaintMark[];
  /** The guide has said "Look, your picture!". */
  told?: true;
}

export interface LastDrawing {
  id: string;
  marks: PaintMark[];
  told: boolean;
}

export type SaveResult = { ok: true; picture: SavedPicture } | { ok: false; reason: 'full' };

/** Where pictures are kept. IndexedDB in the app, memory in tests (and when IndexedDB is missing). */
export interface PictureBackend {
  all(): Promise<unknown[]>;
  /** One row by its id, or undefined. `all` copies every drawing on the shelf, which can take seconds on a slow tablet. */
  get(id: string): Promise<unknown>;
  put(row: { id: string }): Promise<void>;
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

const isSlot = (v: unknown): v is { id: string } => typeof (v as SlotRow | null)?.id === 'string' && (v as SlotRow).id.startsWith(SLOT);

/** A damaged slot (a broken write, another version) counts as empty. */
function validSlot(v: unknown): v is SlotRow {
  const s = v as SlotRow;
  return isSlot(v) && typeof s.owner === 'string' && typeof s.picture === 'string' && s.picture !== '' && Array.isArray(s.marks) && s.marks.length > 0 && s.marks.every(validMark);
}

export class Pictures {
  private seq = 0;
  private readonly slotListeners = new Set<() => void>();
  /** Slot changes run one after another, so none writes back what another just emptied. */
  private slotTurn: Promise<unknown> = Promise.resolve();
  /** Drawings the guide has spoken about in this visit, for a device that would not keep it. */
  private readonly spokenOf = new Set<string>();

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

  /**
   * Save a scene. A full shelf saves nothing (a grown-up chooses what to remove). A free drawing also goes
   * into the slot of the child who made it (`by`), shelf or no shelf; the answer is about the shelf.
   */
  async save(activity: string, scene: Record<string, string | number>, pieces: readonly Piece[], paint?: Painting, by?: string): Promise<SaveResult> {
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
    const marks = activity === EASEL_ACTIVITY && by ? picture.paint?.marks : undefined;
    try {
      if (await this.isFull()) return { ok: false, reason: 'full' };
      await this.backend.put(picture);
      return { ok: true, picture };
    } finally {
      // A slot that cannot be written leaves the easel as it was; what was said about the shelf stays true.
      if (marks?.length) await this.changeSlots(() => this.backend.put({ id: SLOT + by, owner: by, picture: picture.id, marks } as SlotRow)).catch(() => undefined);
    }
  }

  /** Remove a picture from the shelf, and from the easel when it hangs there. */
  async remove(id: string): Promise<void> {
    await this.backend.delete(id);
    await this.changeSlots(async () => {
      for (const slot of await this.slots()) if (slot.picture === id) await this.backend.delete(slot.id);
    });
  }

  // The last drawing of each child, for the easel ------------------------------

  /** The child's last free drawing, or null: none yet, damaged, or a device that will not read. */
  async last(child: string): Promise<LastDrawing | null> {
    await this.slotTurn;
    const slot = await this.slot(child);
    return slot && { id: slot.picture, marks: slot.marks, told: slot.told === true || this.spokenOf.has(slot.picture) };
  }

  /** The guide has spoken about this drawing: he does not again, also after a restart. */
  async told(child: string, id: string): Promise<void> {
    this.spokenOf.add(id);
    await this.inTurn(async () => {
      const slot = await this.slot(child);
      if (slot?.picture === id && !slot.told) await this.backend.put({ ...slot, told: true } as SlotRow);
    });
  }

  /** Drawings that hang on an easel but are not on the shelf (it was full): the grown-ups' page lists them too. */
  async offShelf(): Promise<{ child: string; id: string }[]> {
    await this.slotTurn;
    const onShelf = new Set((await this.list()).map((p) => p.id));
    return (await this.slots()).filter((s) => !onShelf.has(s.picture)).map((s) => ({ child: s.owner, id: s.picture }));
  }

  /** Empty a child's slot (the child was removed; the next one may get the same id). The shelf is left as it is. */
  async forget(child: string): Promise<void> {
    await this.changeSlots(() => this.backend.delete(SLOT + child));
  }

  /** Empty every child's slot, damaged ones too. The shelf is left as it is. */
  async forgetAll(): Promise<void> {
    await this.changeSlots(async () => {
      for (const row of await this.backend.all()) if (isSlot(row)) await this.backend.delete(row.id);
    });
  }

  /** Hear that a slot was written or emptied. Returns the unsubscribe. */
  onSlotChange(fn: () => void): () => void {
    this.slotListeners.add(fn);
    return () => this.slotListeners.delete(fn);
  }

  /** One child's slot, read without the shelf beside it. */
  private async slot(child: string): Promise<SlotRow | null> {
    try {
      const row = await this.backend.get(SLOT + child);
      return validSlot(row) ? row : null;
    } catch {
      return null;
    }
  }

  private async slots(): Promise<SlotRow[]> {
    try {
      return (await this.backend.all()).filter(validSlot);
    } catch {
      return [];
    }
  }

  private inTurn(change: () => Promise<void>): Promise<void> {
    const done = this.slotTurn.then(change);
    this.slotTurn = done.catch(() => undefined);
    return done;
  }

  private async changeSlots(change: () => Promise<void>): Promise<void> {
    try {
      await this.inTurn(change);
    } finally {
      this.slotListeners.forEach((fn) => fn());
    }
  }
}

export function memoryBackend(): PictureBackend {
  const rows = new Map<string, { id: string }>();
  return {
    all: async () => [...rows.values()].map((p) => structuredClone(p)),
    get: async (id) => structuredClone(rows.get(id)),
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
    get: async (id) => request<unknown>((await store('readonly')).get(id)),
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
