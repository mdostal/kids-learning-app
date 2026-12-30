/**
 * The saved copy of the app, and moving a device on to a newer one.
 *
 * The service worker (built by vite-plugin-pwa) saves everything so the app runs
 * offline after the first visit. A returning device therefore opens its saved
 * copy. The rule for getting it onto a newer version is in core/update.ts.
 *
 * How it works. The browser checks for a newer version at launch, whenever the
 * app comes back into view and every quarter of an hour. A newer version is
 * fetched in the background and then WAITS: it does not take over a page that is
 * being played. This file shows the bar as soon as the fetch starts, says "ready"
 * when the version is waiting, and on one tap tells it to take over and reloads
 * into it. (Before 2026-12-12 nothing told it, so it waited until every tab was
 * closed and a reload kept showing the old build. `public/sw-update.js` moves
 * pages saved from those builds on.)
 *
 * The bar is only shown on the home map and the hub. A child in the middle of a
 * game or inside a place is not interrupted, and a reload from the map loses
 * nothing: stars and stickers are saved as they are earned.
 */
import { BUILD, UpdateWatch, type UpdateState } from './core/update';
import { detectPlatform, isInstalled, offlineState, PRECACHE_PREFIX, type InstallSource, type OfflineState } from './core/installHelp';
import { askWorker, PACK_MESSAGE, roomLeft } from './core/packs';
import { markState, watchState } from './services';
import { mountUpdateBar } from './ui/updateBar';

/** How often an open app asks again (it also asks at launch and each time it comes back into view). */
const ASK_EVERY_MS = 15 * 60 * 1000;
/** A fetch of the new version that failed (a dropped connection) is tried again this often until it works. */
const RETRY_MS = 30 * 1000;
/** How long the packs may take to go before a failed fetch is tried again all the same (a worker of 1.1.6 does not know them). */
const DROP_MS = 5000;
/** With room to spare a failed fetch is most likely the line; after this many in a row the packs go all the same. */
const DROP_AFTER = 3;
/** After the tap, how long to wait for the new version to take over before reloading anyway. */
const TAKE_OVER_MS = 4000;
/** The screens the bar may show on. */
const BAR_SCENES = new Set(['home', 'hub']);
/** What a new version asks open pages while it is fetched (public/sw-update.js): "do you have the bar?" */
const HAS_BAR = 'KLA_HAS_UPDATE_BAR';

let updateState: UpdateState = 'none';
/** A newer version is coming in, waiting for its tap, or failed and about to be tried again: no pack is fetched (src/core/packs.ts). */
export const updateUnderWay = (): boolean => updateState !== 'none';

/** Escape hatch (?refresh=1): drop every saved cache and service worker, then reload clean. */
async function resetSavedApp(sw: ServiceWorkerContainer): Promise<void> {
  try {
    const regs = await sw.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map((name) => caches.delete(name)));
    }
  } catch {
    // Best-effort cleanup before reloading.
  }
  const url = new URL(window.location.href);
  url.searchParams.delete('refresh');
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  window.location.reload();
}

export function registerServiceWorker(): void {
  markState('build', BUILD);
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;

  if (new URLSearchParams(window.location.search).has('refresh')) {
    void resetSavedApp(sw);
    return;
  }

  // This page has the bar: a new version must wait for its tap (public/sw-update.js).
  sw.addEventListener('message', (event) => {
    if ((event.data as { type?: string } | null)?.type === HAS_BAR) event.ports[0]?.postMessage(true);
  });

  // What the bar shows: the state, but nothing while a child is in a game or a place.
  let scene = document.getElementById('game')?.dataset.scene ?? '';
  let activity = 'none';
  const show = mountUpdateBar(document.body, () => watch.tap());
  const paint = () => show(BAR_SCENES.has(scene) && activity === 'none' ? updateState : 'none');
  watchState((key, value) => {
    if (key === 'scene') scene = value;
    else if (key === 'activity') activity = value;
    else return;
    paint();
  });

  let registration: ServiceWorkerRegistration | null = null;
  let retry: number | null = null;
  /** The last fetch of the newer version failed, and none has worked since. */
  let failing = false;
  let failures = 0;
  let tapped = false;

  // The tap: tell the waiting version to take over; the page reloads when it has (`controllerchange`).
  const changeOver = () => {
    tapped = true;
    const waiting = registration?.waiting;
    if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' });
    // Already in charge (another tab changed over), or the word was lost: reload anyway.
    window.setTimeout(() => window.location.reload(), waiting ? TAKE_OVER_MS : 0);
  };
  const watch = new UpdateWatch(changeOver, (next) => {
    updateState = next;
    markState('update', next);
    paint();
  });
  markState('update', 'none');

  // The browser's own check: it asks the server for the service worker file and, when it has changed,
  // starts fetching the new version (`updatefound` below). No other request is made, so the rule that
  // the app's code never talks to a server holds (tests/unit/privacy.test.ts).
  const ask = () => void registration?.update().catch(() => undefined);

  const follow = (worker: ServiceWorker | null) => {
    if (!worker || !registration) return;
    // A worker found while another is already in charge of this app is a newer version. The very first
    // one (a first visit) is not. Asked of the registration, not of the page: a hard reload leaves the
    // page with no worker in charge even on a returning device.
    const newer = registration.active !== null && registration.active !== worker;
    if (!newer) return;
    watch.sawNewer();
    let fetched = false;
    const settled = () => {
      if (worker.state === 'installed' || worker.state === 'activated') {
        // Fetched: waiting for the tap (or, with no page left to ask, already in charge).
        fetched = true;
        failing = false;
        failures = 0;
        if (retry !== null) window.clearInterval(retry);
        retry = null;
        watch.fetchedNewer();
      } else if (worker.state === 'redundant' && !tapped) {
        // The fetch failed part way (2,000 or so files): keep asking until it works; what did arrive is kept.
        watch.fetchFailed();
        failing = true;
        failures++;
        // It may have found no room: the background packs give theirs back first, and come again after the update.
        const active = registration?.active;
        const giveRoom = async () => {
          if (!active || fetched) return;
          if (failures < DROP_AFTER && (await roomLeft(navigator.storage?.estimate?.bind(navigator.storage)))) return;
          await askWorker(active, { type: PACK_MESSAGE.drop }, DROP_MS);
        };
        void giveRoom().then(() => {
          if (failing) retry ??= window.setInterval(ask, RETRY_MS);
        });
      }
    };
    worker.addEventListener('statechange', settled);
    settled();
  };

  void sw
    .register('./sw.js', { scope: './', updateViaCache: 'none' })
    .then((reg) => {
      registration = reg;
      reg.addEventListener('updatefound', () => follow(reg.installing));
      follow(reg.installing);
      // Fetched during an earlier visit and still waiting: ready straight away.
      follow(reg.waiting);
      ask();
    })
    .catch(() => undefined);

  // A newer version took charge of this page. After a tap here: reload into it. Otherwise another tab
  // changed over: this page is now the old one, and its bar says ready.
  // A first visit also gets here once (nothing in charge, then the first worker); that is not an update.
  let inCharge = sw.controller !== null;
  sw.addEventListener('controllerchange', () => {
    if (tapped) window.location.reload();
    else if (inCharge) watch.fetchedNewer();
    inCharge = true;
  });

  window.setInterval(ask, ASK_EVERY_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') ask();
  });
}

/**
 * The browser's install offer (`beforeinstallprompt`, Chrome and Edge), kept for the grown-ups'
 * Install button (src/core/installHelp.ts). It is held back, so no install banner appears over a
 * child's game; the grown-up decides from behind the gate.
 */
interface InstallOffer extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let offer: InstallOffer | null = null;
/** The browser said the app was installed from this page (`appinstalled`). */
let installedHere = false;
const offerWatchers = new Set<() => void>();
const offerChanged = () => offerWatchers.forEach((fn) => fn());

/** Keep the install offer from the start (it can fire before the grown-ups area is ever opened). */
export function keepInstallOffer(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event as InstallOffer;
    offerChanged();
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    installedHere = true;
    offerChanged();
  });
}

/** Is the page running as an installed app (from its home-screen icon)? */
function runningAsApp(nativeApp: boolean): boolean {
  const mode = (m: string) => typeof window.matchMedia === 'function' && window.matchMedia(`(display-mode: ${m})`).matches;
  return isInstalled({
    nativeApp,
    displayModeApp: mode('standalone') || mode('fullscreen') || mode('minimal-ui'),
    iosStandalone: (navigator as Navigator & { standalone?: boolean }).standalone === true,
  });
}

/**
 * Is the game saved for offline play? Read from the service worker's registration and the precache
 * bucket on the device: nothing is fetched (tests/unit/privacy.test.ts).
 */
async function readOffline(nativeApp: boolean, enabled: boolean): Promise<OfflineState> {
  const supported = 'serviceWorker' in navigator;
  const facts = { nativeApp, enabled, supported, active: false, installing: false, precached: false };
  if (!nativeApp && enabled && supported) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      facts.active = !!reg?.active;
      facts.installing = !!reg?.installing || (!!reg?.waiting && !reg.active);
      if ('caches' in window) facts.precached = (await caches.keys()).some((name) => name.startsWith(PRECACHE_PREFIX));
    } catch {
      // Storage refused (a private window): reported as unable to save.
    }
  }
  return offlineState(facts);
}

/** The grown-ups area's view of this device (src/parent/parentArea.ts "On this tablet"). */
export function installSource(opts: { nativeApp: boolean; offlineEnabled: boolean }): InstallSource {
  return {
    platform: () => detectPlatform({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0 }),
    installed: () => runningAsApp(opts.nativeApp),
    offline: () => readOffline(opts.nativeApp, opts.offlineEnabled),
    canPrompt: () => offer !== null,
    justInstalled: () => installedHere,
    prompt: async () => {
      const shown = offer;
      if (!shown) return false;
      // An offer can be shown once; a new one comes if the grown-up says no.
      offer = null;
      try {
        await shown.prompt();
        const { outcome } = await shown.userChoice;
        // Chrome installs it straight after the yes (`appinstalled` follows): say so now, not the steps again.
        if (outcome === 'accepted') installedHere = true;
        return outcome === 'accepted';
      } catch {
        return false;
      } finally {
        offerChanged();
      }
    },
    onChange: (fn) => {
      offerWatchers.add(fn);
      return () => offerWatchers.delete(fn);
    },
  };
}
