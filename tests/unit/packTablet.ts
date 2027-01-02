import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Pack, PackHost } from '../../src/core/packs';

/*
 * A stand-in tablet for the background packs (ow-07): one site, one Cache Storage, and the real
 * public/sw-update.js running on them. The page side (src/core/packs.ts) talks to that worker through
 * `link`, so the tests watch what a family would meet (what is asked from the server, what is on the
 * tablet, what the map may show) and not the messages in between.
 */
export const SCOPE = 'https://game.test/app/';
/** Where the painted art is on the site (LANTERN_ASSET_ROOT). */
export const ART = 'assets/lantern/';

export const hashOf = (body: Uint8Array): string => createHash('sha256').update(body).digest('hex').slice(0, 16);

/** A made-up picture: its bytes follow from its name. */
export const picture = (name: string, size = 400): Uint8Array<ArrayBuffer> => {
  const seed = createHash('sha256').update(name).digest();
  return Uint8Array.from({ length: size }, (_, i) => seed[i % 32]! ^ (i >> 5 & 255));
};

export const fileName = (tile: string): string => `worlds/tiles2x/${tile}.webp`;

/** A normal tile of the land pack. */
export const landName = (tile: string): string => `worlds/tiles/${tile}.webp`;

/** The land pack a build made of these pictures would name. */
export function landOf(pictures: Readonly<Record<string, Uint8Array>>): Pack {
  return { id: 'land', files: Object.entries(pictures).map(([tile, body]) => ({ path: landName(tile), size: body.length, hash: hashOf(body) })) };
}

/** The pack a build made of these pictures would name. */
export function packOf(pictures: Readonly<Record<string, Uint8Array>>): Pack {
  return { id: 'sharp', files: Object.entries(pictures).map(([tile, body]) => ({ path: fileName(tile), size: body.length, hash: hashOf(body) })) };
}

export interface Asked {
  readonly url: string;
  /** The tile's name, `c0r0`. */
  readonly tile: string;
  readonly request: Request;
}

/** The site. `pictures` is what it holds now, by tile name. */
export class Site {
  readonly asked: Asked[] = [];
  offline = false;
  /** Runs before an answer; hold it to keep a file on its way. */
  before: (tile: string) => Promise<void> | void = () => undefined;
  /** What really comes over the line (a cut or damaged file). */
  onTheLine: (tile: string, body: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer> = (_, body) => body;
  open = 0;
  /** The most files that were on their way at one time. */
  mostAtOnce = 0;

  constructor(public pictures: Record<string, Uint8Array<ArrayBuffer>>) {}

  readonly fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(typeof input === 'string' ? new URL(input, SCOPE) : input, init);
    const tile = /([^/]+)\.webp$/.exec(new URL(request.url).pathname)?.[1] ?? '';
    this.asked.push({ url: request.url, tile, request });
    this.mostAtOnce = Math.max(this.mostAtOnce, ++this.open);
    try {
      await this.before(tile);
      if (this.offline) throw new TypeError('Failed to fetch');
      const body = this.pictures[tile];
      return body ? new Response(this.onTheLine(tile, body), { status: 200, headers: { 'Content-Type': 'image/webp' } }) : new Response('not found', { status: 404 });
    } finally {
      this.open--;
    }
  };

  tiles(): string[] {
    return this.asked.map((a) => a.tile);
  }
}

type Key = RequestInfo | URL;
const at = (key: Key): string => new URL(typeof key === 'string' ? key : key instanceof URL ? key.href : key.url, SCOPE).href;
const bare = (url: string): string => url.split('?')[0]!;

class FakeCache {
  readonly held = new Map<string, Uint8Array<ArrayBuffer>>();
  constructor(private readonly full: () => boolean = () => false) {}
  async match(key: Key, opts?: CacheQueryOptions): Promise<Response | undefined> {
    const url = at(key);
    const hit = this.held.get(url) ?? (opts?.ignoreSearch ? [...this.held].find(([k]) => bare(k) === bare(url))?.[1] : undefined);
    return hit && new Response(hit, { headers: { 'Content-Type': 'image/webp' } });
  }
  async put(key: Key, res: Response): Promise<void> {
    if (this.full()) throw new DOMException('no room', 'QuotaExceededError');
    this.held.set(at(key), new Uint8Array(await res.arrayBuffer()));
  }
  async delete(key: Key): Promise<boolean> {
    return this.held.delete(at(key));
  }
  async keys(): Promise<Request[]> {
    return [...this.held.keys()].map((url) => new Request(url));
  }
}

export class FakeCaches {
  /** A full tablet: nothing more can be written. */
  full = false;
  readonly all = new Map<string, FakeCache>();
  async open(name: string): Promise<FakeCache> {
    if (!this.all.has(name)) this.all.set(name, new FakeCache(() => this.full));
    return this.all.get(name)!;
  }
  async match(key: Key, opts?: CacheQueryOptions): Promise<Response | undefined> {
    for (const cache of this.all.values()) {
      const hit = await cache.match(key, opts);
      if (hit) return hit;
    }
    return undefined;
  }
  async keys(): Promise<string[]> {
    return [...this.all.keys()];
  }
  async has(name: string): Promise<boolean> {
    return this.all.has(name);
  }
  async delete(name: string): Promise<boolean> {
    return this.all.delete(name);
  }
}

export interface Worker {
  postMessage(message: unknown, transfer?: Transferable[] | StructuredSerializeOptions): void;
  /** The page asks for an address; null when the worker leaves it to the browser (which goes to the server). */
  answer(address: string): Promise<Response | null>;
}

/** Starts the real worker file on this storage and this site (again: a browser stops and starts workers). */
export function startWorker(caches: FakeCaches, site: Site): Worker {
  const listeners = new Map<string, ((e: unknown) => void)[]>();
  const self = {
    registration: { scope: SCOPE, active: null },
    location: { origin: new URL(SCOPE).origin, href: `${SCOPE}sw.js` },
    clients: { matchAll: async () => [], claim: async () => undefined },
    skipWaiting: async () => undefined,
    addEventListener: (type: string, fn: (e: unknown) => void) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
  };
  const src = readFileSync('public/sw-update.js', 'utf8');
  new Function('self', 'caches', 'fetch', src)(self, caches, site.fetch);
  const send = (type: string, event: object) => listeners.get(type)?.forEach((fn) => fn(event));
  return {
    postMessage(message, transfer) {
      const ports = (Array.isArray(transfer) ? transfer : (transfer?.transfer ?? [])) as MessagePort[];
      const data: unknown = structuredClone(message);
      queueMicrotask(() => send('message', { data, ports, origin: self.location.origin, waitUntil: (p: Promise<unknown>) => void Promise.resolve(p).catch(() => undefined) }));
    },
    async answer(address) {
      let given: Promise<Response> | null = null;
      send('fetch', { request: new Request(new URL(address, SCOPE)), respondWith: (p: Promise<Response>) => (given ??= Promise.resolve(p)), waitUntil: () => undefined });
      return given;
    },
  };
}

/** The page's `navigator.serviceWorker`, as far as packs need it. */
export class Link extends EventTarget {
  constructor(public controller: Worker | null) {
    super();
  }
  get ready(): Promise<{ active: Worker | null }> {
    return Promise.resolve({ active: this.controller });
  }
  takeCharge(worker: Worker): void {
    this.controller = worker;
    this.dispatchEvent(new Event('controllerchange'));
  }
}

export class Tablet {
  readonly caches = new FakeCaches();
  readonly saved = new Map<string, string>();
  worker: Worker;
  link: Link;
  constructor(readonly site: Site) {
    this.worker = startWorker(this.caches, site);
    this.link = new Link(this.worker);
  }
  readonly store = {
    getItem: (key: string): string | null => this.saved.get(key) ?? null,
    setItem: (key: string, value: string): void => void this.saved.set(key, value),
  };
  /** What a page on this tablet is given. */
  host(pack: Pack, over: Partial<PackHost> = {}): PackHost {
    return { link: this.link, store: this.store, draws: () => true, free: async () => 4000 * MB, packs: [pack], ...over };
  }
  /** Every pack picture on the tablet: `<tile>?h=<hash>`. */
  held(): string[] {
    return [...this.caches.all]
      .filter(([name]) => name === 'kla-v2-packs')
      .flatMap(([, cache]) => [...cache.held.keys()])
      .map((url) => url.replace(/^.*\/worlds\/tiles(2x)?\//, '').replace('.webp', ''))
      .sort();
  }
  heldTiles(): string[] {
    return this.held().map((k) => k.split('?')[0]!);
  }
}

export const MB = 1024 * 1024;

const turn = () => new Promise<void>((r) => setImmediate(r));

/** Waits until something has happened. Real turns of the event loop; the fake clock does not move. */
export async function until(done: () => boolean, what: string): Promise<void> {
  const end = performance.now() + 5_000;
  while (!done()) {
    if (performance.now() > end) throw new Error(`it never happened: ${what}`);
    await turn();
  }
}

/** Waits until the site and the tablet have been still for a good while (many turns with no change). */
export async function still(tablet: Tablet): Promise<void> {
  const look = () => `${tablet.site.asked.length} ${tablet.site.open} ${tablet.held().join()}`;
  let last = look();
  let since = performance.now();
  for (let same = 0; same < 300 || performance.now() - since < 40; same++) {
    await turn();
    const now = look();
    if (now !== last) [last, since, same] = [now, performance.now(), 0];
  }
}
