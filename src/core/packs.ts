/**
 * Background packs, the page's side (.pHive/epics/open-world/docs/packs-design.md).
 *
 * Not in the first download: the map tiles of land outside the core (`land`) and the sharp map tiles (`sharp`).
 * Once the game is saved and the map has been on screen for a while, they arrive by themselves, one file at a
 * time: the page asks the service worker (public/sw-update.js) for the next missing file and waits for its
 * answer, so a grown-up's switch stops it at the file it is on.
 * Which files there are is part of the code (packList.ts, written by scripts/packs.mjs), never read from the
 * server, and each is asked for by its content, so a picture made for another version is never shown.
 *
 * On the web the map only asks for a tile the worker has; for a tile of land that is not there it cuts the picture
 * map's sheet (HomeScene), so nothing is fetched because a child walks somewhere. Only a page without a worker in
 * charge (a first visit) takes the land's tiles straight from the server. The tablet apps hold every picture
 * inside and run no worker: there the map asks for the plain file.
 *
 * Nothing is sent but the picture's own hash, to our own site, and play never waits. No code here talks to the
 * network itself, and nothing here touches Phaser or the page, so the tests drive it whole.
 */
import { sharpWords } from './installHelp';
import { PACKS } from './packList';

export interface PackFile {
  /** Under assets/lantern/. */
  readonly path: string;
  readonly size: number;
  /** The first 16 hex digits of the file's sha256. */
  readonly hash: string;
}

export interface Pack {
  readonly id: string;
  readonly files: readonly PackFile[];
}

/** The messages to the service worker; each is answered once, on the port that comes with it (public/sw-update.js). */
export const PACK_MESSAGE = {
  /** Which files are on the tablet? */
  have: 'KLA_PACK_HAVE',
  /** Fetch and keep this one. */
  get: 'KLA_PACK_GET',
  /** Delete every file but these. */
  tidy: 'KLA_PACK_TIDY',
  /** Delete them all: an update needs the room (src/pwa.ts). */
  drop: 'KLA_PACK_DROP',
} as const;

/** How long the map is on screen before a download starts. */
const MAP_UP_MS = 10_000;
/** A worker that has said nothing for this long (one of 1.1.6, or one the browser stopped) is left alone until the next map entry. */
const NO_ANSWER_MS = 30_000;
/** Room for a whole update twice over: with less, packs are not fetched. */
const MIN_FREE = 150 * 1024 * 1024;
/** After this many downloads that met a file they could not keep, no more are started until the game is opened again. */
const MAX_SPOILT = 2;
/** The switch "Keep the download small": '1' or '0'; not there until a grown-up has chosen. */
export const SMALL_DOWNLOAD_KEY = 'kla.small-download.v1';

export interface PackWorker {
  postMessage(message: unknown, transfer: Transferable[]): void;
}

/** The part of navigator.serviceWorker packs need (a stand-in in the tests). */
export interface PackLink {
  readonly controller: PackWorker | null;
  addEventListener(type: 'controllerchange', fn: () => void): void;
}

export interface PackHost {
  /** Null in the tablet apps and on a dev server: every picture is there already. */
  readonly link: PackLink | null;
  readonly store: Pick<Storage, 'getItem' | 'setItem'> | null;
  /** This device draws sharp tiles now: without that, only the land is fetched. */
  draws(): boolean;
  /** False: a browser that cannot save the game, so no pack either. */
  readonly saves?: boolean;
  /** The browser's data saver: where the switch starts. */
  readonly saveData?: boolean;
  /** Bytes free on the tablet; null when the browser does not say. */
  free?(): Promise<number | null>;
  /** The voice's later clips: packs wait for them, however that ends. */
  readonly after?: Promise<unknown>;
  /** An app update is on its way, waiting for its tap, or failed and about to be tried again: packs stay out of its way. */
  updating?(): boolean;
  readonly packs?: readonly Pack[];
}

/** For the grown-ups' area ("On this tablet"). */
export interface PackSetting {
  /** The switch "Keep the download small". */
  readonly small: boolean;
  setSmall(on: boolean): void;
  /** The line about the sharper pictures, or null when there is nothing sure to say. */
  line(): Promise<string | null>;
}

/** What main.ts knows of the device. */
export interface PackDevice {
  /** The released website or a preview of it (not a dev server), and not a tablet app. */
  readonly web: boolean;
  /** navigator.serviceWorker, where the browser has one. */
  readonly worker: PackLink | undefined;
  readonly store: PackHost['store'];
  draws(): boolean;
  readonly saveData: boolean | undefined;
  /** navigator.storage.estimate, where the browser has it. */
  readonly estimate: (() => Promise<{ quota?: number; usage?: number }>) | undefined;
  readonly voice: Promise<unknown>;
  updating(): boolean;
}

/** Whether packs are fetched on this device, and what they wait for: the voice's later clips, room, no update on its way. */
export function packStart(d: PackDevice): PackHost {
  if (!d.web) return { link: null, store: d.store, draws: d.draws };
  // A browser that cannot save the game cannot save a pack either: no sharp tiles, and nothing to say about it.
  if (!d.worker) return { link: { controller: null, addEventListener: () => undefined }, store: d.store, draws: () => false, saves: false };
  const { estimate } = d;
  return {
    link: d.worker,
    store: d.store,
    draws: d.draws,
    saveData: d.saveData,
    free: async () => {
      const e = await estimate?.();
      return e?.quota === undefined ? null : e.quota - (e.usage ?? 0);
    },
    after: d.voice,
    updating: d.updating,
  };
}

/** Whether the browser says there is room. False: it says there is too little; null: it does not say. */
export async function roomLeft(estimate: PackDevice['estimate']): Promise<boolean | null> {
  const e = await Promise.resolve(estimate?.()).catch(() => undefined);
  return e?.quota === undefined ? null : e.quota - (e.usage ?? 0) >= MIN_FREE;
}

/** One question to a worker and its answer, or null when there is none within `waitMs`. */
export function askWorker<T>(worker: PackWorker, message: unknown, waitMs: number): Promise<T | null> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const end = (said: T | null) => {
      clearTimeout(timer);
      port1.close();
      resolve(said);
    };
    const timer = setTimeout(() => end(null), waitMs);
    port1.onmessage = (e: MessageEvent<T>) => end(e.data);
    try {
      worker.postMessage(message, [port2]);
    } catch {
      end(null);
    }
  });
}

/** The pack of normal map tiles: every device that can save the game fetches it. */
const LAND = 'land';

const addressOf = (f: PackFile): string => `${f.path}?h=${f.hash}`;

export class Packs {
  private readonly files: readonly PackFile[];
  private readonly land: ReadonlySet<string>;
  /** The addresses on the tablet, as the worker last said. */
  private have = new Set<string>();
  private answered: boolean;
  private voiceOver: boolean;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private shown = false;
  /** The map has been on screen for long enough. */
  private due = false;
  private running = false;
  /** Downloads so far that met a file that could not be kept. */
  private spoilt = 0;
  /** The grown-up's choice, where the device keeps nothing. */
  private chosen: string | null = null;

  constructor(private readonly host: PackHost) {
    const packs = host.packs ?? PACKS;
    this.files = packs.flatMap((p) => p.files);
    this.land = new Set(packs.filter((p) => p.id === LAND).flatMap((p) => p.files.map((f) => f.path)));
    this.voiceOver = host.after === undefined;
    // No worker in charge (a first visit): nothing is on the tablet yet.
    this.answered = !host.link?.controller;
    if (!this.answered) void this.look().then(() => (this.answered = true));
    host.link?.addEventListener('controllerchange', () => {
      void this.look();
      this.go();
    });
    const over = () => {
      this.voiceOver = true;
      this.go();
    };
    host.after?.then(over, over);
  }

  /** The pictures come through packs here (the website). False: the app holds them, or a dev server does. */
  get saved(): boolean {
    return this.host.link !== null;
  }

  /** Whether `ask` can be trusted: the worker's first answer is in, or it is not coming. */
  get known(): boolean {
    return this.answered;
  }

  /** Where the map may ask for a picture of a pack (both under assets/lantern/), or null: it is not on this tablet. */
  ask(file: string): string | null {
    if (!this.host.link || (this.land.has(file) && !this.host.link.controller)) return file;
    const f = this.files.find((p) => p.path === file);
    if (!f) return null;
    // Before the worker has said what it has, land is asked for all the same: by its hash the worker gives it from the
    // tablet or not at all, never from the server (a worker from before packs, 1.1.6, would ask it).
    return this.have.has(addressOf(f)) || (this.land.has(file) && !this.answered) ? addressOf(f) : null;
  }

  /** Whether a picture is on the tablet for sure. */
  holds(file: string): boolean {
    if (!this.host.link) return true;
    const f = this.files.find((p) => p.path === file);
    return !!f && this.have.has(addressOf(f));
  }

  /** A saved picture did not come: the browser has let it go. It counts as missing, and the next download brings it back. */
  lost(file: string): void {
    const f = this.files.find((p) => p.path === file);
    if (f) this.have.delete(addressOf(f));
  }

  /** The files this device has a use for. */
  private get wanted(): readonly PackFile[] {
    return this.host.draws() ? this.files : this.files.filter((f) => this.land.has(f.path));
  }

  mapShown(): void {
    if (this.shown || !this.host.link) return;
    this.shown = true;
    this.timer = setTimeout(() => {
      this.due = true;
      this.go();
    }, MAP_UP_MS);
  }

  /** A download that is under way goes on. */
  mapHidden(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.shown = this.due = false;
  }

  setting(): PackSetting | null {
    if (!this.host.link || this.host.saves === false || this.wanted.length === 0) return null;
    return {
      small: this.small,
      setSmall: (on) => {
        this.chosen = on ? '1' : '0';
        try {
          this.host.store?.setItem(SMALL_DOWNLOAD_KEY, this.chosen);
        } catch {
          // Not remembered: it holds until the page closes.
        }
        this.go();
      },
      line: () => this.line(),
    };
  }

  private get small(): boolean {
    let kept: string | null = null;
    try {
      kept = this.host.store?.getItem(SMALL_DOWNLOAD_KEY) ?? null;
    } catch {
      // Storage refused: as if nothing was chosen before.
    }
    const choice = kept ?? this.chosen;
    return choice === null ? this.host.saveData === true : choice === '1';
  }

  private async line(): Promise<string | null> {
    if (!(await this.look())) return null;
    const files = this.wanted;
    return sharpWords({
      saved: files.filter((f) => this.have.has(addressOf(f))).length,
      total: files.length,
      bytes: files.reduce((n, f) => n + f.size, 0),
      small: this.small,
      noRoom: await this.noRoom(),
      updating: this.updating(),
    });
  }

  private tell<T>(message: object): Promise<T | null> {
    const worker = this.host.link?.controller;
    return worker ? askWorker<T>(worker, message, NO_ANSWER_MS) : Promise.resolve(null);
  }

  /** Asks the worker what it has. False: no answer. */
  private async look(): Promise<boolean> {
    const said = await this.tell<{ have?: string[] }>({ type: PACK_MESSAGE.have });
    if (!said?.have) return false;
    this.have = new Set(said.have);
    return true;
  }

  private async noRoom(): Promise<boolean> {
    const free = await Promise.resolve(this.host.free?.() ?? null).catch(() => null);
    return free !== null && free < MIN_FREE;
  }

  /** Starts a download if it is time for one and none is running. */
  private go(): void {
    if (!this.due || !this.voiceOver || this.running || this.spoilt >= MAX_SPOILT || !this.host.link?.controller || this.wanted.length === 0) return;
    this.running = true;
    void this.run().finally(() => (this.running = false));
  }

  private updating(): boolean {
    return this.host.updating?.() ?? false;
  }

  private async run(): Promise<void> {
    if (this.updating() || !(await this.look())) return;
    let kept = true;
    for (const f of this.files) {
      if (this.have.has(addressOf(f))) continue;
      if (!this.wanted.includes(f)) continue;
      if (this.small || (await this.noRoom()) || this.updating()) break;
      const said = await this.tell<{ ok: boolean; why?: string }>({ type: PACK_MESSAGE.get, address: addressOf(f) });
      if (!said) return;
      if (said.ok) this.have.add(addressOf(f));
      else {
        if (said.why !== 'offline') kept = false;
        // A file the server has in another version is passed over; with no connection or no room the rest would fail too.
        if (said.why !== 'wrong') break;
      }
    }
    if (!kept) this.spoilt++;
    // What this build does not name goes: once its own files are all there, or when they are not going to come.
    if (this.updating() || !(this.small || this.wanted.every((f) => this.have.has(addressOf(f))) || (await this.noRoom()))) return;
    await this.tell({ type: PACK_MESSAGE.tidy, keep: this.files.map(addressOf) });
  }
}
