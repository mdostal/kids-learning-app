import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeCaches, Site, startWorker, type Worker } from './packTablet';

/*
 * An update that fails to save gives the packs' room back before the next try (ow-07 AC9).
 * registerServiceWorker (src/pwa.ts) runs for real against a stand-in registration whose worker in charge is
 * the real public/sw-update.js. The contract: when a newer worker ends as 'redundant', the page has the worker
 * in charge delete the cache 'kla-v2-packs', and only then asks for the update again. With 150 MB free or more
 * a failure is most likely the line, so the packs stay until the third in a row. A worker that does not
 * answer (1.1.6) must not keep the update from being tried.
 */
class Installing extends EventTarget {
  state: ServiceWorkerState = 'installing';
  becomes(state: ServiceWorkerState): void {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

let caches: FakeCaches;
beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  document.body.innerHTML = '<div id="game"></div>';
  caches = new FakeCaches();
  for (const name of ['kla-v2-packs', 'kla-v2-precache-v2', 'kla-v2-voice-leda-later']) await (await caches.open(name)).put('x', new Response('saved'));
});
afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, 'serviceWorker');
  Reflect.deleteProperty(navigator, 'storage');
});

const MB = 1024 * 1024;
/** What the browser says is free. */
const room = (free: number) => Object.defineProperty(navigator, 'storage', { value: { estimate: async () => ({ quota: free + 60 * MB, usage: 60 * MB }) }, configurable: true });

/** The page is open on the old version; the new one starts to come in. `tries` is what was saved at each look for an update. */
async function updating(active: Worker) {
  const tries: string[][] = [];
  const reg = Object.assign(new EventTarget(), {
    active,
    waiting: null,
    installing: null as Installing | null,
    update: async () => void tries.push([...caches.all.keys()]),
  });
  const container = Object.assign(new EventTarget(), { controller: active, ready: Promise.resolve(reg), register: async () => reg, getRegistration: async () => reg });
  Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true });
  const { registerServiceWorker, updateUnderWay } = await import('../../src/pwa');
  registerServiceWorker();
  await vi.advanceTimersByTimeAsync(0);
  tries.length = 0;
  const comes = () => {
    reg.installing = new Installing();
    reg.dispatchEvent(new Event('updatefound'));
    return reg.installing;
  };
  return { tries, comes, updateUnderWay };
}

/** Lets time pass a second at a time, with real turns for the messages between page and worker. */
async function seconds(n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    await vi.advanceTimersByTimeAsync(1000);
    for (let k = 0; k < 20; k++) await new Promise((r) => setImmediate(r));
  }
}

describe('an update that could not be saved (AC9)', () => {
  it('the packs are gone before the next try, and nothing else is', async () => {
    const { tries, comes } = await updating(startWorker(caches, new Site({})));
    comes().becomes('redundant');
    await seconds(65);
    expect(tries.length).toBeGreaterThan(0);
    expect(tries[0]).toEqual(['kla-v2-precache-v2', 'kla-v2-voice-leda-later']);
  });

  it('with little room they go at the first failure', async () => {
    room(149 * MB);
    const { comes } = await updating(startWorker(caches, new Site({})));
    comes().becomes('redundant');
    await seconds(10);
    expect([...caches.all.keys()]).not.toContain('kla-v2-packs');
  });

  it('with room to spare a dropped line costs no pictures; a third failure in a row does', async () => {
    room(10_000 * MB);
    const { tries, comes } = await updating(startWorker(caches, new Site({})));
    for (const failure of [1, 2]) {
      comes().becomes('redundant');
      await seconds(35);
      expect(tries.length, `failure ${failure} is tried again`).toBeGreaterThanOrEqual(failure);
      expect([...caches.all.keys()], `after failure ${failure}`).toContain('kla-v2-packs');
    }
    comes().becomes('redundant');
    await seconds(10);
    expect([...caches.all.keys()]).not.toContain('kla-v2-packs');
  });

  it('no pack is fetched from the moment an update is found: while it comes in, after it failed, and while it waits for its tap', async () => {
    const { comes, updateUnderWay } = await updating(startWorker(caches, new Site({})));
    expect(updateUnderWay()).toBe(false);
    const first = comes();
    expect(updateUnderWay()).toBe(true);
    first.becomes('redundant');
    await seconds(10);
    expect(updateUnderWay()).toBe(true);
    comes().becomes('installed');
    expect(updateUnderWay()).toBe(true);
  });

  it('an update that is saved leaves the packs alone', async () => {
    const { comes } = await updating(startWorker(caches, new Site({})));
    comes().becomes('installed');
    await seconds(65);
    expect([...caches.all.keys()]).toContain('kla-v2-packs');
  });

  it('a worker that never answers does not stop the next try', async () => {
    const { tries, comes } = await updating({ postMessage: () => undefined, answer: async () => null });
    comes().becomes('redundant');
    await seconds(95);
    expect(tries.length).toBeGreaterThan(0);
  });
});
