/**
 * "On this tablet" in the grown-ups area (triage t-025): is Ramble Hollow installed as an app,
 * is it saved for offline play, and how to put it on the home screen of the device in hand.
 *
 * Founder, t-025: "just have them do a direct download onto the tablet, and it pulls up as a
 * little app ... available, downloadable, consistent, and it works on and offline". The app
 * already installs (the manifest in vite.config.ts) and saves itself (the service worker); this
 * is the plain-words help and an honest status for the grown-up.
 *
 * Everything here is pure: the browser facts come in, words and steps go out. The page side
 * (src/pwa.ts reads the facts, src/parent/parentArea.ts draws them) asks nothing of any server.
 */

/** Which install steps fit the device and browser. */
export type Platform =
  /** iPad, iPhone or iPod (an iPad on iPadOS 13+ says "Macintosh" but has a touch screen). */
  | 'ios'
  /** An Android phone or tablet. */
  | 'android'
  /** Chrome or Edge on a computer: an install button in the address bar. */
  | 'desktop'
  /** Safari on a Mac (Sonoma and later): File, Add to Dock. */
  | 'mac-safari'
  /** Anything else (Firefox on a computer, say): no install button to point at. */
  | 'other';

/** What the browser tells us about the device. */
export interface DeviceFacts {
  readonly userAgent: string;
  /** navigator.maxTouchPoints: tells an iPad (which says "Macintosh") from a Mac. */
  readonly maxTouchPoints: number;
}

export function detectPlatform({ userAgent: ua, maxTouchPoints }: DeviceFacts): Platform {
  if (/iPad|iPhone|iPod/.test(ua)) return 'ios';
  if (/Macintosh/.test(ua) && maxTouchPoints > 1) return 'ios';
  if (/Android/.test(ua)) return 'android';
  // Edge says "Edg/", Chrome "Chrome/"; Opera, Brave and the rest of Chromium say "Chrome/" too.
  if (/\b(?:Chrome|Chromium|Edg)\//.test(ua) && !/Mobile/.test(ua)) return 'desktop';
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && /Version\//.test(ua)) return 'mac-safari';
  return 'other';
}

/** Ways the browser says the page is running as an installed app. */
export interface StandaloneFacts {
  /** matchMedia('(display-mode: standalone)'), or fullscreen / minimal-ui: what the manifest asks for. */
  readonly displayModeApp: boolean;
  /** Safari's own flag (navigator.standalone) for a page opened from the home screen. */
  readonly iosStandalone: boolean;
  /** The tablet apps (Capacitor): the files are already on the device. */
  readonly nativeApp: boolean;
}

export const isInstalled = (f: StandaloneFacts): boolean => f.nativeApp || f.displayModeApp || f.iosStandalone;

/**
 * Is the game saved on this device for play with no connection?
 *
 * - ready: a service worker is in charge of the app and its precache is there. Workbox saves
 *   every file of the game while the worker installs and only lets it become active once all of
 *   them are saved (one failed file and the worker is thrown away), so an active worker plus its
 *   cache means the whole game is on the device.
 * - saving: a worker is installing: the files are being saved right now.
 * - off: this copy does not save itself (a developer's preview build).
 * - unavailable: this browser can't save it (no service workers: a private window, an old browser),
 *   or the save could not start.
 */
export type OfflineState = 'ready' | 'saving' | 'off' | 'unavailable';

export interface OfflineFacts {
  /** The tablet apps: everything is already on the device. */
  readonly nativeApp: boolean;
  /** This build registers a service worker (production builds only). */
  readonly enabled: boolean;
  /** 'serviceWorker' in navigator. */
  readonly supported: boolean;
  /** registration.active: a worker that finished installing (so finished saving). */
  readonly active: boolean;
  /** registration.installing (or waiting with none active): saving right now. */
  readonly installing: boolean;
  /** A Cache Storage bucket of this app's precache is there (`kla-v2-precache-…`). */
  readonly precached: boolean;
}

/** The prefix of this app's precache bucket (vite.config.ts workbox.cacheId + Workbox's "-precache"). */
export const PRECACHE_PREFIX = 'kla-v2-precache';

export function offlineState(f: OfflineFacts): OfflineState {
  if (f.nativeApp) return 'ready';
  if (!f.enabled) return 'off';
  if (!f.supported) return 'unavailable';
  if (f.active && f.precached) return 'ready';
  // A worker installing, or one just registered whose save hasn't shown yet: being saved.
  if (f.installing || f.active) return 'saving';
  return 'unavailable';
}

/** The plain-words lines at the top of the section. */
export const INSTALLED_WORDS = { yes: 'Installed as an app', no: 'Open in the browser' } as const;
export const OFFLINE_WORDS: Record<OfflineState, string> = {
  ready: 'Ready to play offline',
  saving: 'Saving for offline… (keep this page open)',
  off: 'Not saved for offline in this preview build',
  unavailable: "This browser can't save it for offline play",
};

/** How the map tiles outside the first download stand on this device (src/core/packs.ts). */
export interface SharpFacts {
  readonly saved: number;
  readonly total: number;
  /** All of them together. */
  readonly bytes: number;
  /** "Keep the download small" is on. */
  readonly small: boolean;
  /** Too little free space for them. */
  readonly noRoom: boolean;
  /** A newer version of the game is on its way or waits for its tap: they come after it. */
  readonly updating: boolean;
}

/** The line about the map tiles outside the first download. They arrive by themselves, or not, and the game is whole without them. */
export function sharpWords(f: SharpFacts): string {
  if (f.saved === f.total) return `Sharper pictures: saved on this tablet (${Math.round(f.bytes / 1048576)} MB).`;
  if (f.small) return f.saved > 0 ? `Sharper pictures: ${f.saved} of ${f.total} saved, no more are downloaded.` : 'Sharper pictures: not downloaded.';
  if (f.noRoom) return 'Sharper pictures: this tablet has too little free space.';
  if (f.updating) return `Sharper pictures: ${f.saved} of ${f.total} saved. The rest arrive after the game's update.`;
  return `Sharper pictures: ${f.saved} of ${f.total} saved. The rest arrive while the game is open.`;
}

/** The small drawn pictures next to a step (inline SVG in the parent area; no image files). */
export type StepIcon = 'share' | 'add' | 'menu' | 'install' | 'dock' | 'home';

export interface InstallStep {
  readonly icon: StepIcon;
  readonly text: string;
}

export interface InstallHelp {
  /**
   * Show the Install button. A browser that can install the game (Chrome and Edge, on Android and on a
   * computer) always gets it: a grown-up looks for a button, not for an icon in the address bar.
   */
  readonly button: boolean;
  /** The button opens the browser's own install box (it offered one: `beforeinstallprompt`). */
  readonly offered: boolean;
  /** What to say when the button is tapped and the browser has offered nothing (see NO_OFFER). */
  readonly noOffer?: string;
  /** One short line above the steps. */
  readonly lead: string;
  readonly steps: readonly InstallStep[];
}

export interface InstallNow {
  /** Running as the installed app right now: no steps at all. */
  readonly installed: boolean;
  /** The browser fired `beforeinstallprompt` and the event is kept (Android and computer Chrome/Edge). */
  readonly canPrompt: boolean;
  /** Installed from this page a moment ago (`appinstalled`), while the page itself is still in the browser. */
  readonly justInstalled?: boolean;
}

/**
 * Said when Install is tapped and the browser has no install box to show. A page cannot install itself:
 * only the browser can, and a managed browser (a child's supervised profile on a family tablet, a school
 * or work device) does not offer it and has no install entry in its menu either. Found on 12-22 on the
 * founder's Pixel Tablet kid's profile. It says so plainly instead of leaving a grown-up hunting.
 */
export const NO_OFFER =
  'This browser is not offering to install the game right now. Try the menu steps above. If the menu has no "Install app" or "Add to Home screen" either, this browser is managed (a child’s supervised profile, or a school or work device) and does not allow web apps to be installed. The game still plays right here in the browser, and it works with no internet once it says "Ready to play offline" above.';

/** What to tell a grown-up to put the game on this device, or null when it's already running as the app. */
export function installHelp(platform: Platform, now: InstallNow): InstallHelp | null {
  if (now.installed) return null;
  if (now.justInstalled) {
    return { button: false, offered: false, lead: 'Installed. Open Ramble Hollow from its new icon; it works there with no internet too.', steps: [] };
  }
  if (now.canPrompt) {
    return {
      button: true,
      offered: true,
      lead: 'Put Ramble Hollow on this device as an app. It opens full screen from its own icon.',
      steps: [{ icon: 'install', text: 'Tap Install below, then Install again.' }],
    };
  }
  switch (platform) {
    case 'ios':
      return {
        button: false,
        offered: false,
        lead: 'In Safari, put Ramble Hollow on the Home Screen. It opens full screen from its own icon.',
        steps: [
          { icon: 'share', text: 'Tap the Share button (a box with an arrow pointing up).' },
          { icon: 'add', text: 'Scroll down and tap "Add to Home Screen", then Add.' },
          { icon: 'home', text: 'Open Ramble Hollow from its new icon.' },
        ],
      };
    case 'android':
      return {
        button: true,
        offered: false,
        noOffer: NO_OFFER,
        lead: 'In Chrome, put Ramble Hollow on the home screen. It opens full screen from its own icon.',
        steps: [
          { icon: 'menu', text: 'Tap the menu ⋮ at the top right.' },
          { icon: 'add', text: 'Tap "Install app" (or "Add to Home screen"), then Install.' },
          { icon: 'home', text: 'Open Ramble Hollow from its new icon.' },
          { icon: 'install', text: 'Or tap Install below.' },
        ],
      };
    case 'desktop':
      return {
        button: true,
        offered: false,
        noOffer: NO_OFFER,
        lead: 'Install Ramble Hollow as an app on this computer.',
        steps: [
          { icon: 'install', text: 'Click the install icon at the right end of the address bar.' },
          { icon: 'menu', text: 'No icon? Open the menu ⋮ and choose "Install Ramble Hollow" (on a tablet: "Install app" or "Add to Home screen").' },
          { icon: 'install', text: 'Or use Install below.' },
        ],
      };
    case 'mac-safari':
      return {
        button: false,
        offered: false,
        lead: 'Add Ramble Hollow to the Dock as an app.',
        steps: [{ icon: 'dock', text: 'In the File menu, choose "Add to Dock", then Add.' }],
      };
    case 'other':
      return {
        button: false,
        offered: false,
        lead: 'This browser has no install button. Open this page in Safari on an iPad, or in Chrome on an Android tablet, to put it on the home screen.',
        steps: [],
      };
  }
}

/** What the grown-ups area asks the page (src/pwa.ts `installSource`; a fake in tests). */
export interface InstallSource {
  platform(): Platform;
  installed(): boolean;
  /** Read fresh each time: the save can finish while the page is open. */
  offline(): Promise<OfflineState>;
  /** The browser's install offer is kept and can be shown. */
  canPrompt(): boolean;
  /** The app was installed from this page (`appinstalled`) since it was opened. */
  justInstalled(): boolean;
  /** Show the browser's own install box; true when the grown-up chose Install. */
  prompt(): Promise<boolean>;
  /** Called when the offer comes or goes, or the app was installed; returns a function that stops it. */
  onChange(fn: () => void): () => void;
}
